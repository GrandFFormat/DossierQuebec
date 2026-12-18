-- Séparer les infolettres par site. À coller dans Supabase → SQL Editor → Run.
--
-- LE PROBLÈME (trouvé le 17 déc. 2026). Les 8 sites Dossier partagent le projet Supabase
-- wfgcqftgtmptfutrbujz. Toutes leurs tables portent un préfixe de site (ab_, mb_, nl_...),
-- SAUF infolettre_inscriptions et infolettre_numeros. Et les 8 sites emploient tous la même
-- valeur ville = 'assemblee' pour leur infolettre d'assemblée.
-- Résultat : une seule case ('assemblee', 'mensuel', '', '2026-12', 'fr') pour les 8 sites
-- et un seul panier d'abonné·e·s. La porte d'inscription de dossieralberta.ca répond depuis
-- le 3 décembre et celle de dossiernewfoundland.ca depuis le 17 : les personnes inscrites
-- là sont tombées dans la liste de DossierQuébec, qui leur envoie son infolettre du Québec.
--
-- CE QUE FAIT CE FICHIER. Il ajoute une colonne `site` aux deux tables et la met dans les
-- clés. La colonne `ville` ne change pas, donc le code d'affichage (commun/dq.js,
-- commun/apercu.js, les 29 occurrences de 'assemblee' par site) n'est pas touché : seules
-- les requêtes serveur de api/_infolettre.js et api/infolettre.js ajoutent le site.
--
-- ATTENTION, LE PIÈGE (vérifié le 17 déc. 2026). Le code en ligne enregistre par upsert
-- avec on_conflict=email,ville,type,arrondissement,langue (les 5 api/infolettre.js) et
-- on_conflict=ville,type,arrondissement,mois,langue (les 4 scripts de DQ : Montréal,
-- Québec, Lévis, assemblée). PostgreSQL exige un index unique qui porte EXACTEMENT ces
-- colonnes. Au moment où l'ancien index unique disparaît, ces upserts rendent une erreur
-- 42P10 et PostgREST répond 400 : les formulaires d'inscription de DossierQuébec, de
-- l'Alberta et de Terre-Neuve cessent d'accepter une adresse. Les robots
-- de DQ n'enregistrent plus leurs numéros de ville. Il faut donc déployer le code AVANT de
-- laisser tomber les anciennes clés, pas après.
--
-- ORDRE À SUIVRE
--   1. Bloc 0 (lecture seule), puis bloc 1.                      ← FAIT le 17 déc. 2026
--   2. Bloc 3a : les nouvelles clés, à côté des anciennes.    ← FAIT le 17 déc. 2026
--   3. Déployer avec `site` dans les charges, dans les filtres et dans les on_conflict.
--      ← FAIT le 17 déc. 2026 dans les 5 dépôts, non poussé.
--      Les 15 fichiers qui interrogent ces deux tables :
--        DQ   api/infolettre.js, api/_infolettre.js, scripts/infolettre-assemblee.js,
--             montreal/scripts/infolettre.js, montreal/scripts/retirer-numero.js,
--             quebec/scripts/infolettre.js, levis/scripts/infolettre.js
--        AB, MB, NL, NB   api/infolettre.js et api/_infolettre.js chacun
--      scripts/section-abonnes.js ne les nomme que dans un commentaire : rien à y faire.
--      Les 2 fichiers de test de DQ remplacent fetch : ils ne touchent pas la base.
--   4. Blocs 3b et 4 : seulement là, laisser tomber les anciennes clés.
--      ← FAIT le 17 déc. 2026. LE CHANTIER EST FINI, sauf les crons.
--   5. Rallumer les crons. Ceux de DossierNewfoundland sont désactivés dans Vercel
--      depuis le 17 déc.
--
-- Entre l'étape 2 et l'étape 4, l'ancien index unique vit encore : une même adresse ne
-- peut pas s'inscrire sur deux sites. C'est tolérable si la fenêtre reste courte.


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 0 — LECTURE SEULE. Ne modifie rien. À lire avant de continuer.
-- ───────────────────────────────────────────────────────────────────────────
-- PASSÉ le 17 déc. 2026. 68 inscriptions, 99 numéros, tous en 'fr'. Aucun numéro
-- d'assemblée n'existe. 3 inscriptions 'assemblee' confirmées, dont 1 depuis le 3 déc.

-- Qui est inscrit et depuis quand. Les lignes confirmées APRÈS le 3 décembre 2026
-- peuvent venir de dossieralberta.ca ou de dossiernewfoundland.ca : rien dans la table
-- ne permet de le savoir. C'est à cette liste qu'il faut réfléchir avant le bloc 2.
select ville, type, arrondissement, langue, statut,
       count(*) as nb,
       min(confirme_le)::date as premiere,
       max(confirme_le)::date as derniere,
       count(*) filter (where confirme_le >= '2026-12-03') as depuis_le_3_dec
  from public.infolettre_inscriptions
 group by 1, 2, 3, 4, 5
 order by nb desc;

-- Les numéros déjà là et ceux qu'un cron enverrait au prochain passage.
select ville, type, arrondissement, langue, mois, titre,
       publie_le is not null as publie,
       envoye_le is not null as deja_envoye,
       envoyes
  from public.infolettre_numeros
 order by mois desc, ville;

-- Les clés en place, celles dont dépendent les on_conflict du code.
select indexname, indexdef
  from pg_indexes
 where tablename in ('infolettre_inscriptions', 'infolettre_numeros')
 order by tablename, indexname;


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 1 — La colonne `site`
-- ───────────────────────────────────────────────────────────────────────────
-- PASSÉ le 17 déc. 2026. « Success. No rows returned. » Vérifié ensuite : les 68
-- inscriptions et les 99 numéros portent 'qc'.
--
-- Deux lettres : qc, ab, mb, nl, nb, sk, bc, on, ca (DossierCanada).
-- Le défaut 'qc' remplit les lignes existantes : tout ce qui est là aujourd'hui a été
-- créé par DossierQuébec, SAUF les inscriptions venues de l'Alberta et de Terre-Neuve,
-- qu'on ne sait pas distinguer. Le bloc 2 sert à corriger celles-là si on décide quoi faire.
-- Ce bloc est additif : le code en ligne continue de fonctionner sans rien savoir du site.

alter table public.infolettre_inscriptions
  add column if not exists site text not null default 'qc'
    check (site ~ '^[a-z]{2}$');

alter table public.infolettre_numeros
  add column if not exists site text not null default 'qc'
    check (site ~ '^[a-z]{2}$');


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 2 — Les inscriptions mal classées (À NE PASSER QUE SI ON DÉCIDE)
-- ───────────────────────────────────────────────────────────────────────────
-- Laissé en commentaire exprès. On ne sait pas de quel site vient une inscription :
-- la table n'a ni origine ni référent. Trois choix, du plus doux au plus brutal.
--
-- (a) Ne rien faire. Tout reste à 'qc'. Les quelques personnes inscrites sur l'Alberta ou
--     Terre-Neuve continuent de recevoir l'infolettre du Québec. Elles peuvent se
--     désabonner par le lien du courriel, qui fonctionne.
--
-- (b) Écrire aux personnes confirmées depuis le 3 décembre pour leur demander quel site
--     elles voulaient, puis les reclasser à la main. Le bloc 0 donne la liste.
--
-- (c) Désabonner d'office celles confirmées depuis le 3 décembre et les laisser se
--     réinscrire sur le bon site. Honnête, mais on perd des inscriptions volontaires.
--
-- update public.infolettre_inscriptions
--    set statut = 'desinscrit', desinscrit_le = now()
--  where ville = 'assemblee' and statut = 'confirme' and confirme_le >= '2026-12-03';


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 3a — Les nouvelles clés, À CÔTÉ des anciennes
-- ───────────────────────────────────────────────────────────────────────────
-- PASSÉ le 17 déc. 2026. « Success. No rows returned. » Relu ensuite : les deux tables
-- portent 8 index en tout, les anciens (infolettre_inscriptions_unique et
-- infolettre_numeros_pkey) intacts et les deux nouveaux à côté.
-- À passer AVANT de déployer le code. Rien n'est supprimé ici, donc les upserts
-- d'aujourd'hui continuent de trouver leur ancienne clé pendant que les nouveaux
-- trouvent déjà la leur. Pour infolettre_numeros c'est un index unique et non une clé
-- primaire, parce qu'une table n'en a qu'une : PostgREST accepte l'un comme l'autre.

create unique index if not exists infolettre_inscriptions_unique_site
  on public.infolettre_inscriptions (site, email, ville, type, arrondissement, langue);

create unique index if not exists infolettre_numeros_unique_site
  on public.infolettre_numeros (site, ville, type, arrondissement, mois, langue);


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 3b — Laisser tomber les anciennes clés
-- ───────────────────────────────────────────────────────────────────────────
-- PASSÉ le 17 déc. 2026, une fois les 5 dépôts poussés et déployés. Supabase avertit que
-- l'opération est destructive : c'est normal, il s'agit d'index et d'une clé primaire,
-- aucune donnée n'est touchée et la nouvelle clé est posée dans la même transaction.
-- À NE PASSER QU'UNE FOIS LES 15 FICHIERS DÉPLOYÉS. Avant ça, ce bloc ferme les
-- formulaires d'inscription de 3 sites et arrête les numéros de ville de DQ.
-- Vérifier d'abord qu'aucun on_conflict sans `site` ne reste en ligne :
--   grep -rn "on_conflict" les 5 dépôts.
-- Les deux instructions ci-dessous sont valides telles quelles (vérifié le 17 déc. dans
-- pg_constraint) : `infolettre_inscriptions_unique` est un index nu et non une contrainte,
-- donc `drop index` suffit, et aucune clé étrangère ne pointe vers la clé primaire de
-- `infolettre_numeros`, donc elle se remplace sans cascade.

drop index if exists public.infolettre_inscriptions_unique;

-- Le défaut 'qc' a rempli les lignes d'avant, son travail est fini. Le retirer transforme un
-- `site` oublié dans un corps en erreur franche, au lieu d'une écriture silencieuse chez DQ.
-- Le Manitoba et le Nouveau-Brunswick ne sont pas testables en ligne (variables absentes),
-- donc ce garde-fou est leur seul filet.
alter table public.infolettre_inscriptions alter column site drop default;
alter table public.infolettre_numeros alter column site drop default;

alter table public.infolettre_numeros drop constraint if exists infolettre_numeros_pkey;
alter table public.infolettre_numeros
  add primary key (site, ville, type, arrondissement, mois, langue);
drop index if exists public.infolettre_numeros_unique_site;


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 4 — L'index de l'envoi
-- ───────────────────────────────────────────────────────────────────────────
-- PASSÉ le 17 déc. 2026, avec le bloc 3b.
-- Celui que lit envoyerNumerosEnAttente() pour trouver les abonné·e·s d'un numéro.
-- Les anciens index restent valides mais ne servent plus : on les laisse tomber.
-- À passer avec le bloc 3b.

create index if not exists infolettre_inscriptions_envoi_site
  on public.infolettre_inscriptions (site, ville, type, arrondissement, langue, statut, dernier_mois);

drop index if exists public.infolettre_inscriptions_envoi;
drop index if exists public.infolettre_inscriptions_envoi2;
drop index if exists public.infolettre_inscriptions_envoi_langue;

-- Les droits ne changent pas : ils portent sur la table, pas sur les colonnes.
grant select, insert, update on public.infolettre_inscriptions to service_role;
grant select, insert, update on public.infolettre_numeros to service_role;


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 5 — La fonction d'admin (À DÉCIDER, pas encore passé)
-- ───────────────────────────────────────────────────────────────────────────
-- Trouvée le 17 déc. en cherchant dans pg_proc ce qui touche ces tables hors du code.
-- `dq_infolettre_abonnes()` (scripts/supabase-admin-abonnes.sql, appelée par commun/admin.js:387)
-- compte les abonné·e·s par ville pour le tableau d'admin de DossierQuébec. Elle ne lit rien
-- d'autre et n'écrit rien, donc elle ne peut casser aucun envoi. Mais elle ne filtre pas le
-- site : le jour où un autre site aura des inscrits sur 'assemblee', le compte de DQ les
-- comptera comme les siens. Son nom porte déjà le préfixe dq_.
-- Aucun déclencheur n'existe sur les deux tables (vérifié dans pg_trigger le 17 déc.).

-- create or replace function public.dq_infolettre_abonnes() returns jsonb language plpgsql
-- security definer set search_path to 'public' as $function$
-- declare res jsonb;
-- begin
--   if not exists (select 1 from public.admins a where a.user_id = auth.uid()) then
--     raise exception 'réservé aux admins' using errcode = '42501';
--   end if;
--   select coalesce(jsonb_object_agg(ville, ligne), '{}'::jsonb) into res from (
--     select ville, jsonb_build_object(
--       'personnes', count(distinct email),
--       'mensuel', count(distinct email) filter (where type = 'mensuel'),
--       'conseil', count(distinct email) filter (where type = 'conseil'),
--       'arrondissement', count(distinct email) filter (where type = 'arrondissement'),
--       'en_attente', (select count(distinct i2.email) from public.infolettre_inscriptions i2
--                       where i2.site = 'qc' and i2.ville = i.ville and i2.statut = 'en_attente')
--     ) as ligne
--     from public.infolettre_inscriptions i
--     where i.site = 'qc' and statut = 'confirme'
--     group by ville
--   ) t;
--   return res;
-- end; $function$;


-- ───────────────────────────────────────────────────────────────────────────
-- CE QUI A ÉTÉ VÉRIFIÉ APRÈS COUP (17 déc. 2026)
-- ───────────────────────────────────────────────────────────────────────────
-- Les index restants : infolettre_inscriptions porte pkey(id), unique_site et envoi_site ;
-- infolettre_numeros porte sa seule clé primaire, celle qui commence par le site. Les deux
-- colonnes `site` n'ont plus de défaut. Les trois anciens index d'envoi sont partis.
-- Les deux `on conflict` du code ont été essayés dans une transaction annulée : acceptés.
-- Les chiffres n'ont pas bougé : 68 inscriptions, 99 numéros, 0 ligne hors 'qc',
-- 3 numéros publiés en attente d'envoi.
