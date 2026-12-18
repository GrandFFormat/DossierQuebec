-- L'INFOLETTRE DE L'ASSEMBLÉE DERRIÈRE L'ABONNEMENT (17 décembre 2026)
--
-- La règle décidée par Martin :
--   - les comptes rendus de VILLE (Québec, Montréal, Lévis) ne changent pas, ils restent gratuits ;
--   - l'infolettre de l'ASSEMBLÉE devient réservée aux abonné·e·s ;
--   - DROIT ACQUIS : qui est déjà inscrit à l'Assemblée aujourd'hui continue de la recevoir sans
--     payer, jusqu'à ce qu'il se désinscrive lui-même. Il ne paie jamais.
--   - toute inscription NOUVELLE à l'Assemblée exige un abonnement actif.
--
-- POURQUOI UNE COLONNE ET PAS UNE DATE. `created_at` ne peut pas servir de marqueur : une
-- réinscription passe par un upsert sur la clé unique, qui garde la ligne d'origine et donc sa date.
-- Quelqu'un qui se désinscrit puis revient garderait son droit acquis pour toujours. Il faut un
-- booléen, que le code remet à false chaque fois qu'il crée ou réactive une inscription.
--
-- L'ORDRE, CETTE FOIS : ce bloc AVANT le code, l'inverse du chantier des sites (3a/3b). Il est
-- purement additif. La colonne a une valeur par défaut, donc le code en ligne, qui ne la connaît
-- pas encore, continue de fonctionner sans rien changer entre les deux.
--
-- État de la base au moment d'écrire (lu le 17 déc. 2026) : 4 lignes d'assemblée, toutes du site
-- 'qc' — 3 confirmées et 1 en attente, aucune désinscrite. Ce sont elles qui reçoivent le droit
-- acquis. La ligne en attente l'obtient aussi : la personne s'est inscrite avant le changement et
-- n'a pas encore eu le temps de cliquer son lien de confirmation.

-- ---------------------------------------------------------------- bloc 1 : la colonne

alter table public.infolettre_inscriptions
  add column if not exists acces_acquis boolean not null default false;

comment on column public.infolettre_inscriptions.acces_acquis is
  'Droit acquis du 17 déc. 2026 : cette inscription à l''Assemblée reçoit sans abonnement, jusqu''à sa désinscription. Le code le remet à false à toute création ou réactivation.';

-- Les inscriptions d'assemblée qui existaient avant le changement, tous sites confondus.
update public.infolettre_inscriptions
   set acces_acquis = true
 where ville = 'assemblee'
   and statut in ('confirme', 'en_attente');

-- L'envoi lit (site, ville, type, arrondissement, statut, dernier_mois) puis trie par confirme_le.
-- acces_acquis et user_id voyagent avec : pas de nouvel index, la table est minuscule.

-- ---------------------------------------------------------------- bloc 2 : vérifier

-- Doit rendre 4 lignes acquises, toutes 'assemblee', et 0 acquise ailleurs.
select ville,
       statut,
       acces_acquis,
       count(*) as lignes
  from public.infolettre_inscriptions
 group by ville, statut, acces_acquis
 order by ville, statut;

-- ---------------------------------------------------------------- ce qu'il reste à savoir
--
-- La table `abonnements` N'A PAS de colonne `site` (colonnes lues le 17 déc. : user_id, statut,
-- source, fin, created_at, updated_at, stripe_customer_id, stripe_subscription_id,
-- annulation_prevue, lecture_seule, miroir_de). Les 8 sites Dossier partagent un seul projet
-- Supabase, donc un abonnement payé sur DossierQuébec ouvrirait aussi l'infolettre de l'Alberta ou
-- de Terre-Neuve le jour où elles s'y branchent. À trancher avant d'y porter ce paywall : soit un
-- abonnement vaut pour tous les sites, soit il faut une colonne `site` ici aussi.
