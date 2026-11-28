-- Le chiffre du cadre « Votre publicité ici » (28 nov. 2026) : le nombre de visiteurs distincts
-- d'un volet de ville dans les 7 derniers jours. Lu par commun/mesure.js avec la clé anon.
-- Rend un seul nombre, jamais les lignes de dq_mesures. À exécuter une fois dans Supabase :
-- SQL Editor → coller → Run. Peut être relancé sans dommage.
create or replace function public.dq_vues_semaine(v text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct session)::int
  from dq_mesures
  where ville = v and type = 'page' and session <> ''
    and created_at >= now() - interval '7 days';
$$;

revoke all on function public.dq_vues_semaine(text) from public;
grant execute on function public.dq_vues_semaine(text) to anon, authenticated;
