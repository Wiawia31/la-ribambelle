-- Défi du mois : une publication peut répondre à un défi, repéré par son mois (« 2027-01 »).
-- Colonne facultative : les publications existantes ne changent pas.
alter table public.publications add column defi text check (defi ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$');
