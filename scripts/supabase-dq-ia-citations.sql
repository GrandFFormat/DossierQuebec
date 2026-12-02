-- « Cité par les IA » des sites Dossier (2 déc. 2026) : une ligne par passage OpenSEO, site,
-- question et moteur. Remplie à la main (SQL rendu par Claude depuis les suivis OpenSEO, une fois
-- par mois). Lue par l'onglet « Venus des IA » de /admin (commun/admin.js). Seuls les admins lisent.
create table if not exists public.dq_ia_citations (
  jour date not null,
  site text not null,
  question text not null,
  moteur text not null,
  cite boolean not null,
  primary key (jour, site, question, moteur)
);
alter table public.dq_ia_citations enable row level security;
drop policy if exists "les admins lisent" on public.dq_ia_citations;
create policy "les admins lisent" on public.dq_ia_citations
  for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()));
grant select on public.dq_ia_citations to authenticated;
grant all on public.dq_ia_citations to service_role;
