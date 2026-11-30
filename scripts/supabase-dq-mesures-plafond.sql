-- Plafond contre les robots sur dq_mesures (29 nov. 2026, revue de Denis) : la clé publique peut
-- écrire, donc un script pourrait gonfler « Vu par N personnes cette semaine ». Au-delà de 30 lignes
-- d'un même jeton de session en 10 minutes, ou de 400 lignes d'une même ville en 10 minutes, la
-- ligne est ignorée en silence (le visiteur ne voit rien). Le trafic réel est très loin de ces
-- plafonds. À exécuter une fois dans Supabase : SQL Editor → coller → Run. Peut être relancé.
create index if not exists dq_mesures_ville_created_idx on public.dq_mesures (ville, created_at);

create or replace function public.dq_mesures_plafond()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.session <> '' and (select count(*) from dq_mesures
      where session = new.session and created_at > now() - interval '10 minutes') >= 30 then
    return null;
  end if;
  if (select count(*) from dq_mesures
      where ville = new.ville and created_at > now() - interval '10 minutes') >= 400 then
    return null;
  end if;
  return new;
end;
$$;

drop trigger if exists dq_mesures_plafond on public.dq_mesures;
create trigger dq_mesures_plafond before insert on public.dq_mesures
  for each row execute function public.dq_mesures_plafond();
