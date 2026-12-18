-- LA PROVINCE D'UN ABONNEMENT (17 décembre 2026)
--
-- La règle de Martin, posée le 7 nov. 2026 et confirmée le 17 déc. : un abonnement donne
-- UNE province au choix, plus le fédéral. Ses mots : « il peut n'avoir qu'un email, donc les
-- infos du QC ou de l'ONT, mais pas les 2 ». Rien ne gardait ce choix : voici la colonne.
--
-- CE QU'ELLE N'EST PAS. Ce n'est pas une colonne « site », et il ne faut pas en ajouter une.
-- On ne paie qu'une fois : les 8 sites Dossier partagent un seul projet Supabase et un seul
-- compte, donc un abonnement payé sur DossierQuébec est reconnu partout. C'est l'ACCÈS qui se
-- limite à une province, pas le paiement. Le fédéral (DossierCanada) vient d'office et ne se
-- choisit pas : il n'a pas à être écrit ici.
--
-- LE DÉFAUT 'qc' EST UN FILET, PAS UNE VÉRITÉ. Aujourd'hui, seul DossierQuébec vend : Stripe est
-- fermé sur l'Alberta, le Manitoba, Terre-Neuve et le N.-B. Toute ligne créée en ce moment vient
-- donc du Québec. Le jour où un autre site vend, son api/_stripe.js doit écrire SA province
-- explicitement, sinon le défaut la rangerait au Québec sans rien dire.
--
-- État de la base au moment d'écrire (lu le 17 déc. 2026) : 6 abonnements, dont 3 actifs, tous
-- vendus sur DossierQuébec. Ils reçoivent donc 'qc'.

-- PASSÉ DANS SUPABASE LE 17 DÉCEMBRE 2026. Vérifié après coup : les 6 abonnements portent
-- 'qc' (3 actifs), et la contrainte abonnements_province_check est bien en place, lue dans
-- pg_constraint. Supabase refuse un UPDATE sans WHERE, même annulé ensuite : pour vérifier
-- une contrainte, lire pg_get_constraintdef() plutôt que d'essayer une valeur interdite.

-- ---------------------------------------------------------------- bloc 1 : la colonne

alter table public.abonnements
  add column if not exists province text not null default 'qc'
  check (province in ('qc','on','ab','mb','nl','nb','sk','bc','pe','ns','yt','nt','nu','tx'));

comment on column public.abonnements.province is
  'La province couverte par cet abonnement, en deux lettres (qc, on, ab, mb, nl, nb, sk, bc). Une seule par abonnement : règle « 1 province + le fédéral ». Le fédéral vient d''office et ne s''écrit pas ici. Ce n''est PAS le site qui a vendu : on ne paie qu''une fois pour les 8 sites.';

-- Pas d'UPDATE à faire : « not null default 'qc' » remplit les 6 lignes existantes en les
-- écrivant, et elles viennent toutes de DossierQuébec. La contrainte n'accepte donc aucun
-- trou, ni maintenant ni plus tard.

-- ---------------------------------------------------------------- bloc 2 : vérifier

-- Doit rendre une seule ligne : qc, 6.
select province, count(*) as abonnements, count(*) filter (where statut = 'actif') as actifs
  from public.abonnements
 group by province
 order by province;

-- ---------------------------------------------------------------- ce qu'il reste à bâtir
--
-- La colonne est posée et remplie, mais RIEN NE LA LIT ENCORE. Il manque, le jour où une
-- deuxième province vendra :
--   1. le choix au moment de payer : la page d'abonnement ne demande pas la province ;
--   2. le changement de province sans repayer, et ce qu'il advient de l'infolettre de l'ancienne ;
--   3. la lecture dans exigeAbonnement()/ayantsDroit() de api/_infolettre.js, pour qu'un
--      abonnement « on » n'ouvre pas l'infolettre du Québec ;
--   4. attention au webhook : l'upsert de api/_stripe.js passe par on_conflict=user_id avec
--      merge-duplicates, donc chaque renouvellement réécrit la ligne. Si la personne peut changer
--      de province, il ne faut pas que le renouvellement rétablisse l'ancienne.
--
-- Aucun risque d'ici là : seul DossierQuébec a une infolettre payante, et l'Ontario n'en a pas.
