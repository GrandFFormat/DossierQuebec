-- Séparer les infolettres par site. À coller dans Supabase → SQL Editor → Run.
--
-- LE PROBLÈME (trouvé le 17 déc. 2026). Les 8 sites Dossier partagent le projet Supabase
-- wfgcqftgtmptfutrbujz. Toutes leurs tables portent un préfixe de site (ab_, mb_, nl_...),
-- SAUF infolettre_inscriptions et infolettre_numeros. Et les 8 sites emploient tous la même
-- valeur ville = 'assemblee' pour leur infolettre d'assemblée.
-- Résultat : une seule case ('assemblee', 'mensuel', '', '2026-12', 'fr') pour les 8 sites,
-- et un seul panier d'abonné·e·s. La porte d'inscription de dossieralberta.ca répond depuis
-- le 3 décembre et celle de dossiernewfoundland.ca depuis le 17 : les personnes inscrites
-- là sont tombées dans la liste de DossierQuébec, qui leur envoie son infolettre du Québec.
--
-- CE QUE FAIT CE FICHIER. Il ajoute une colonne `site` aux deux tables et la met dans les
-- clés. La colonne `ville` ne change pas, donc le code d'affichage (commun/dq.js,
-- commun/apercu.js, les 29 occurrences de 'assemblee' par site) n'est pas touché : seules
-- les requêtes serveur de api/_infolettre.js et api/infolettre.js ajoutent le site.
--
-- ORDRE À SUIVRE
--   1. Passer le bloc 0 (lecture seule) et LIRE le résultat avant tout le reste.
--   2. Passer les blocs 1 à 4.
--   3. Déployer les sites avec leurs requêtes modifiées, AVANT de rallumer un cron.
-- Les crons de DossierNewfoundland sont désactivés dans Vercel depuis le 17 déc.


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 0 — LECTURE SEULE. Ne modifie rien. À lire avant de continuer.
-- ───────────────────────────────────────────────────────────────────────────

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


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 1 — La colonne `site`
-- ───────────────────────────────────────────────────────────────────────────
-- Deux lettres : qc, ab, mb, nl, nb, sk, bc, on, ca (DossierCanada).
-- Le défaut 'qc' remplit les lignes existantes : tout ce qui est là aujourd'hui a été
-- créé par DossierQuébec, SAUF les inscriptions venues de l'Alberta et de Terre-Neuve,
-- qu'on ne sait pas distinguer. Le bloc 2 sert à corriger celles-là si on décide quoi faire.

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
-- BLOC 3 — Les clés, élargies au site
-- ───────────────────────────────────────────────────────────────────────────

drop index if exists public.infolettre_inscriptions_unique;
create unique index if not exists infolettre_inscriptions_unique
  on public.infolettre_inscriptions (site, email, ville, type, arrondissement, langue);

alter table public.infolettre_numeros drop constraint if exists infolettre_numeros_pkey;
alter table public.infolettre_numeros
  add primary key (site, ville, type, arrondissement, mois, langue);


-- ───────────────────────────────────────────────────────────────────────────
-- BLOC 4 — L'index de l'envoi
-- ───────────────────────────────────────────────────────────────────────────
-- Celui que lit envoyerNumerosEnAttente() pour trouver les abonné·e·s d'un numéro.
-- Les anciens index restent valides mais ne servent plus : on les laisse tomber.

create index if not exists infolettre_inscriptions_envoi_site
  on public.infolettre_inscriptions (site, ville, type, arrondissement, langue, statut, dernier_mois);

drop index if exists public.infolettre_inscriptions_envoi;
drop index if exists public.infolettre_inscriptions_envoi2;
drop index if exists public.infolettre_inscriptions_envoi_langue;

-- Les droits ne changent pas : ils portent sur la table, pas sur les colonnes.
grant select, insert, update on public.infolettre_inscriptions to service_role;
grant select, insert, update on public.infolettre_numeros to service_role;
