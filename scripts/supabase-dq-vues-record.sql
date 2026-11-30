-- Le record du cadre « Votre publicité ici » (30 nov. 2026, Martin) : « Jusqu'à N personnes par
-- semaine ». dq_vues_semaine rend maintenant le plus haut nombre de visiteurs distincts sur 7 jours
-- jamais atteint par la ville, et monte le record quand la semaine en cours le dépasse.
-- Remplace scripts/supabase-dq-vues-semaine.sql. À exécuter une fois dans Supabase. Peut être relancé.
create table if not exists public.dq_vues_record (
  ville text primary key check (length(ville) <= 40),
  record integer not null default 0,
  atteint_le timestamptz not null default now()
);
alter table public.dq_vues_record enable row level security;
revoke all on public.dq_vues_record from anon, authenticated;
grant all on public.dq_vues_record to service_role;

drop function if exists public.dq_vues_semaine(text);
create function public.dq_vues_semaine(v text)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  n integer;
  r integer;
begin
  select count(distinct session)::int into n
  from dq_mesures
  where ville = v and type = 'page' and session <> ''
    and created_at >= now() - interval '7 days';

  insert into dq_vues_record as d (ville, record, atteint_le) values (v, n, now())
  on conflict (ville) do update set record = excluded.record, atteint_le = now()
    where d.record < excluded.record;

  select record into r from dq_vues_record where ville = v;
  return greatest(coalesce(r, 0), n);
end;
$$;

revoke all on function public.dq_vues_semaine(text) from public;
grant execute on function public.dq_vues_semaine(text) to anon, authenticated;
