-- La Ribambelle : à exécuter une seule fois dans un projet Supabase neuf.
-- Il faut aussi autoriser les connexions anonymes (Authentication > Sign In / Providers).

create extension if not exists pgcrypto with schema extensions;
create schema if not exists prive;
revoke all on schema prive from public;
grant usage on schema prive to authenticated;

create table prive.mots (
  role text primary key check (role in ('famille', 'gestion')),
  empreinte text not null
);
create table prive.membres (
  id uuid primary key references auth.users (id) on delete cascade,
  gestion boolean not null default false,
  depuis timestamptz not null default now()
);
create table prive.essais (quand timestamptz not null default now());

create table public.publications (
  id uuid primary key default gen_random_uuid(),
  auteur uuid not null default auth.uid(),
  prenom text not null check (char_length(prenom) between 1 and 40),
  texte text not null default '' check (char_length(texte) <= 400),
  date_photos date not null,
  montage jsonb not null default '{}' check (pg_column_size(montage) < 2000),
  photos jsonb not null default '[]'
    check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 6 and pg_column_size(photos) < 8000),
  envoye_le timestamptz,
  cree_le timestamptz not null default now(),
  check (texte <> '' or photos <> '[]'::jsonb)
);
create index on public.publications (date_photos desc);

create function prive.est_membre() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from prive.membres where id = (select auth.uid()))
$$;
create function prive.est_gestion() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from prive.membres where id = (select auth.uid()) and gestion)
$$;
revoke all on all functions in schema prive from public;
grant execute on function prive.est_membre(), prive.est_gestion() to authenticated;

-- Chacun gère ses publications ; seule la gestion marque un envoi.
create function prive.proteger_publication() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.auteur := auth.uid();
    new.envoye_le := null;
    new.cree_le := now();
  else
    new.id := old.id;
    new.auteur := old.auteur;
    new.cree_le := old.cree_le;
    if new.envoye_le is distinct from old.envoye_le and new.envoye_le is not null and not prive.est_gestion() then
      new.envoye_le := old.envoye_le;
    end if;
  end if;
  return new;
end $$;
create trigger proteger before insert or update on public.publications
  for each row execute function prive.proteger_publication();

alter table public.publications enable row level security;
revoke all on public.publications from anon, authenticated;
grant select, insert, update, delete on public.publications to authenticated;
create policy "la famille lit" on public.publications for select to authenticated
  using ((select prive.est_membre()));
create policy "la famille publie" on public.publications for insert to authenticated
  with check ((select prive.est_membre()) and auteur = (select auth.uid()));
create policy "chacun modifie les siennes" on public.publications for update to authenticated
  using ((select prive.est_membre()) and (auteur = (select auth.uid()) or (select prive.est_gestion())))
  with check ((select prive.est_membre()));
create policy "chacun supprime les siennes" on public.publications for delete to authenticated
  using ((select prive.est_membre()) and (auteur = (select auth.uid()) or (select prive.est_gestion())));

create function public.est_installe() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from prive.mots)
$$;

create function public.mon_role() returns text
language sql stable security definer set search_path = '' as $$
  select case when gestion then 'gestion' else 'famille' end from prive.membres where id = auth.uid()
$$;

create function prive.propre(mot text) returns text
language sql immutable set search_path = '' as $$ select lower(btrim(coalesce(mot, ''))) $$;

-- Première ouverture : la personne qui choisit les deux mots gère le site. Ne marche qu'une fois.
create function public.installer(mot_famille text, mot_gestion text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return 'refuse'; end if;
  lock table prive.mots in exclusive mode;
  if exists (select 1 from prive.mots) then return 'deja'; end if;
  if char_length(prive.propre(mot_famille)) not between 8 and 60
     or char_length(prive.propre(mot_gestion)) not between 10 and 60
     or prive.propre(mot_famille) = prive.propre(mot_gestion) then return 'court'; end if;
  insert into prive.mots values
    ('famille', extensions.crypt(prive.propre(mot_famille), extensions.gen_salt('bf', 10))),
    ('gestion', extensions.crypt(prive.propre(mot_gestion), extensions.gen_salt('bf', 10)));
  insert into prive.membres (id, gestion) values (auth.uid(), true)
    on conflict (id) do update set gestion = true;
  return 'gestion';
end $$;

-- 30 erreurs par heure au maximum, tous appareils confondus.
create function public.entrer(mot text) returns text
language plpgsql security definer set search_path = '' as $$
declare trouve text;
begin
  if auth.uid() is null then return 'refuse'; end if;
  perform pg_advisory_xact_lock(4207);
  delete from prive.essais where quand < now() - interval '1 hour';
  if (select count(*) from prive.essais) >= 30 then return 'attendre'; end if;
  select role into trouve from prive.mots
    where char_length(mot) <= 100 and empreinte = extensions.crypt(prive.propre(mot), empreinte);
  if trouve is null then
    insert into prive.essais default values;
    return 'refuse';
  end if;
  insert into prive.membres (id, gestion) values (auth.uid(), trouve = 'gestion')
    on conflict (id) do update set gestion = prive.membres.gestion or excluded.gestion;
  return public.mon_role();
end $$;

-- Changer le mot de la famille déconnecte tous les appareils, sauf la gestion.
create function public.changer_mot(nouveau text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not prive.est_gestion() then return 'refuse'; end if;
  if char_length(prive.propre(nouveau)) not between 8 and 60 then return 'court'; end if;
  if exists (select 1 from prive.mots where role = 'gestion' and empreinte = extensions.crypt(prive.propre(nouveau), empreinte))
    then return 'court'; end if;
  update prive.mots set empreinte = extensions.crypt(prive.propre(nouveau), extensions.gen_salt('bf', 10)) where role = 'famille';
  delete from prive.membres where not gestion;
  return 'ok';
end $$;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.est_installe() to anon, authenticated;
grant execute on function public.mon_role(), public.installer(text, text), public.entrer(text), public.changer_mot(text) to authenticated;

-- Photos : espace privé, JPEG seulement, 5 Mo au maximum.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', false, 5242880, array['image/jpeg']);
create policy "la famille voit les photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select prive.est_membre()));
create policy "la famille ajoute des photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select prive.est_membre()) and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "chacun retire ses photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (select prive.est_membre())
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select prive.est_gestion())));
