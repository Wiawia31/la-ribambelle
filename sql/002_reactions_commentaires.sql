-- Réactions et commentaires. N'ajoute que de nouvelles tables : rien d'existant n'est modifié.
create table public.reactions (
  publication_id uuid not null references public.publications (id) on delete cascade,
  auteur uuid not null default auth.uid(),
  prenom text not null check (char_length(prenom) between 1 and 40),
  emoji text not null check (emoji in ('❤️', '😂', '😍', '👏', '👍', '🎉', '😮', '😢')),
  cree_le timestamptz not null default now(),
  primary key (publication_id, auteur)
);
create table public.commentaires (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references public.publications (id) on delete cascade,
  auteur uuid not null default auth.uid(),
  prenom text not null check (char_length(prenom) between 1 and 40),
  texte text not null check (char_length(btrim(texte)) between 1 and 500),
  cree_le timestamptz not null default now()
);
create index on public.commentaires (publication_id, cree_le);

alter table public.reactions enable row level security;
alter table public.commentaires enable row level security;
revoke all on public.reactions, public.commentaires from anon, authenticated;
-- L'auteur et la date sont toujours posés par la base, jamais par le site.
grant select, delete on public.reactions, public.commentaires to authenticated;
grant insert (publication_id, prenom, emoji), update (publication_id, prenom, emoji) on public.reactions to authenticated;
grant insert (publication_id, prenom, texte) on public.commentaires to authenticated;

create policy "la famille lit" on public.reactions for select to authenticated using ((select prive.est_membre()));
create policy "la famille réagit" on public.reactions for insert to authenticated
  with check ((select prive.est_membre()) and auteur = (select auth.uid()));
create policy "chacun change la sienne" on public.reactions for update to authenticated
  using ((select prive.est_membre()) and auteur = (select auth.uid()))
  with check ((select prive.est_membre()) and auteur = (select auth.uid()));
create policy "chacun retire la sienne" on public.reactions for delete to authenticated
  using ((select prive.est_membre()) and auteur = (select auth.uid()));

create policy "la famille lit" on public.commentaires for select to authenticated using ((select prive.est_membre()));
create policy "la famille commente" on public.commentaires for insert to authenticated
  with check ((select prive.est_membre()) and auteur = (select auth.uid()));
create policy "chacun supprime les siens" on public.commentaires for delete to authenticated
  using ((select prive.est_membre()) and (auteur = (select auth.uid()) or (select prive.est_gestion())));
