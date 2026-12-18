# « L'abonnement » — le module

Écrit le 17 décembre 2026, à partir de l'état réel de DossierQuébec et des 4 autres sites de
province. Complété le 18 décembre. Sert de gabarit : on ouvre l'abonnement d'une province en
suivant ce document.

**Le nom vient de Martin, le 18 décembre : « on va l'appeler L'abonnement, le module ».** C'est
un bloc qui se prend d'un seul morceau et se porte d'un site à l'autre, pas une collection de
bouts à recopier au jugé. Sa liste d'ingrédients est la **section 7**, sa recette de portage la
section 5. On le fiabilise sur DossierQuébec d'abord et seulement ensuite on l'apporte ailleurs,
un site à la fois.

## 1. Ce qu'on vend

**Le contenu reste gratuit, partout et pour toujours.** Les projets de loi, les résumés, les
député·e·s, les votes, les promesses, le lexique : rien de tout ça ne passe derrière un mur.

**On paie pour la commodité**, pas pour l'information. L'abonnement donne les outils qui
évitent de revenir voir, de chercher et de recopier. Tout ce qu'un outil envoie, on pouvait
l'obtenir à la main gratuitement sur le site.

**Un seul abonnement, un seul prix, reconnu sur les 8 sites.** 9,99 $ par mois sur
DossierQuébec. Les 8 sites partagent un compte et un projet Supabase, alors on ne paie jamais
deux fois. Il n'y a pas de colonne `site` dans `abonnements` et il ne faut pas en ajouter.

**L'abonnement couvre UNE province au choix, plus le fédéral.** C'est l'accès qui se limite,
pas le paiement. Mots de Martin le 17 décembre : « il peut n'avoir qu'un email, donc les infos
du QC ou de l'ONT, mais pas les 2 ». La province choisie vit dans `abonnements.province`.

## 2. Ce que l'abonnement donne

Tout ce qui suit vaut pour la province choisie, plus le fédéral.

| | Outil | Ce que c'est |
|---|---|---|
| 1 | Alertes sur mesure | Un courriel quand un projet de loi suivi change d'étape ou est mis aux voix |
| 2 | Veille par thème | Chaque lundi, ce qui a bougé dans les thèmes cochés (14 thèmes) |
| 3 | Suivre une entreprise ou un organisme | Un courriel quand l'organisme suivi dépose un mémoire ou est entendu |
| 4 | Échéances des consultations | Les dates de dépôt de mémoire avant qu'elles passent |
| 5 | Export des données | Les fichiers du mois en CSV, depuis Mon dossier |
| 6 | Flux RSS | Les mêmes suivis, en RSS plutôt qu'en courriel |
| 7 | Qui a déposé un mémoire sur quoi | La recherche dans les mémoires de commission |
| 8 | L'infolettre de l'assemblée | Un courriel par mois où l'assemblée siège |
| 9 | Sans sollicitation | Plus de bouton café ni d'encart d'abonnement sur les projets de loi |
| 10 | Détail de l'argent | Mis de côté, ne pas relancer |

Les courriels des villes ne font pas partie de l'abonnement : ils sont gratuits et le restent,
parce que les volets de ville vivent de leurs commandites.

## 3. L'état réel au 17 décembre 2026

Ce qui a déjà servi, toutes infolettres confondues : **99 numéros envoyés, tous pour des
villes** (Montréal 54, Québec 40, Lévis 5), à **14 personnes**. L'infolettre d'assemblée n'a
jamais produit un seul numéro, sur aucun site. Son premier sort début janvier 2027, pour
décembre, sur DossierQuébec.

| Site | Code | Stripe | Page d'abonnement | Infolettre | Inscrits |
|---|---|---|---|---|---|
| DossierQuébec | qc | ouvert, mode réel | oui | au paywall depuis le 17 déc. | 4 à l'assemblée, 14 aux villes |
| Alberta | ab | fermé | aucune, `/abonnement` redirige | gratuite | 0 |
| Manitoba | mb | fermé | aucune | gratuite depuis le 18 déc. | 0 |
| Terre-Neuve | nl | fermé | aucune | gratuite | 0 |
| Nouveau-Brunswick | nb | fermé | aucune | gratuite depuis le 18 déc. | 0 |
| DossierCanada | — | aucun code | aucune | aucune | — |

**Fermer la porte sur les 4 provinces ne prive personne** : elles n'ont aucun inscrit.

**Mise à jour du 18 décembre 2026.** Le Manitoba et le N.-B. ne répondent plus 503 : leurs cinq
variables Vercel sont posées. Au Manitoba, l'inscription a été testée de bout en bout, ligne
créée dans Supabase avec `confirmation_envoyee_le` rempli puis effacée. Le N.-B. n'a eu que la
vérification des variables, pas l'essai complet. Chaque site a désormais **sa propre `CRON_SECRET`** en variable
de projet, la variable partagée d'équipe est supprimée. Conséquence à retenir : les quatre
provinces acceptent maintenant des inscriptions à l'infolettre de leur assemblée, **mais rien
chez elles ne fabrique de numéro**. Tant que la section 5 n'est pas faite, ces portes ouvertes
sont des promesses vides.

## 4. Ce que chaque dépôt a déjà

Les 13 fichiers d'API de l'abonnement sont **déjà dans les 5 dépôts**, à l'identique :
`_alertes.js`, `_alertes-assemblee.js`, `_veille-theme.js`, `_stripe.js`, `abonnement.js`,
`export.js`, `infolettre.js`, `_infolettre.js`, `infolettre-envoi.js`, `_section-abonnes.js`,
`_cadeau.js`, `_offert.js`, `stripe-webhook.js`.

Les données aussi. L'Alberta a 242 votes nominatifs et 141 projets de loi, rafraîchis chaque
jour par son robot. Les outils 1, 2, 5, 6 et 9 ont donc de quoi tourner dès maintenant.

## 5. Ce qui manque pour ouvrir une province

Pris sur l'Alberta, le plus avancé des quatre.

**Fichiers absents du dépôt**
- `abonnement.html` — la page de vente
- `scripts/infolettre-assemblee.js` — le producteur de numéros, sans lui l'infolettre
  n'enverra jamais rien
- `scripts/supabase-veille.sql` — la table des thèmes
- `commun/courriels.css` — la mise en page des courriels

**Réglages**
- Les clés Stripe : l'API répond `"ouvert":false,"mode":null`
- La redirection `/abonnement` vers l'accueil, dans `vercel.json`, à retirer
- Les variables Supabase du Manitoba et du N.-B., absentes depuis l'ouverture

**Données à corriger**
- `api/consultations-data.json` de l'Alberta **contient les consultations du Québec**
  (`"source":"https://www.assnat.qc.ca"`). Les outils 3, 4 et 7 y serviraient donc des données
  québécoises. À régler avant de les vendre, ou à retirer de l'offre de cette province.

**Code à adapter**
- Les 14 thèmes de `api/_veille-theme.js` sont bâtis sur les ministères du Québec. Chaque
  province a les siens.
- `api/_stripe.js` doit écrire SA province dans l'upsert. Le défaut de la colonne est `'qc'` :
  sans ça, un abonnement vendu en Alberta serait rangé au Québec sans rien dire. Attention, ce
  fichier ne peut pas importer `CODE_SITE` de `api/_infolettre.js`, qui importe déjà
  `estActive` de lui : poser une constante locale.

## 6. Ce qui reste à bâtir sur DossierQuébec d'abord

La colonne `abonnements.province` est posée, mais **rien ne la lit**. Avant d'ouvrir une
deuxième province, il faut, dans cet ordre :

1. **Le choix de province au moment de payer.** La page d'abonnement ne le demande pas.
2. **La lecture du choix** dans `exigeAbonnement()` et `ayantsDroit()` de `api/_infolettre.js`,
   pour qu'un abonnement « ab » n'ouvre pas l'infolettre du Québec.
3. **Le changement de province** sans repayer et le sort de l'infolettre de l'ancienne.
   Attention au webhook : l'upsert de `api/_stripe.js` passe par `on_conflict=user_id` avec
   `merge-duplicates`, donc chaque renouvellement réécrit la ligne et risque de rétablir
   l'ancienne province.
4. **Le bouton des 4 provinces** vers la caisse de DossierQuébec, si on garde une seule caisse.

Rien de tout ça ne presse tant qu'un seul site vend et qu'un seul site a une infolettre
payante : il n'y a nulle part où tricher.

## 7. Le module, ingrédient par ingrédient (18 décembre 2026)

La liste de contrôle du gâteau. Chaque ligne est un ingrédient : si un seul manque, le module
ne marche pas et c'est exactement ce qui est arrivé aux quatre provinces. La colonne « DQ »
dit où en est DossierQuébec, la seule installation complète.

| | Ingrédient | Où | DQ |
|---|---|---|---|
| 1 | Le producteur de numéros | `scripts/infolettre-assemblee.js` | oui |
| 2 | La section abonné·e·s, deux versions | `api/_section-abonnes.js` | oui |
| 3 | La porte d'inscription et le paywall | `api/infolettre.js` | oui |
| 4 | L'envoi et la désinscription | `api/_infolettre.js`, `api/unsubscribe.js` | oui |
| 5 | Le déclencheur d'envoi | `api/infolettre-envoi.js` | oui |
| 6 | La publication automatique | étape dans `.github/workflows/refresh.yml` | oui |
| 7 | Le cron qui envoie | bloc `crons` de `vercel.json`, 11 h UTC | oui |
| 8 | Les 2 secrets GitHub | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | oui |
| 9 | Les 5 variables Vercel | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `DIGEST_FROM`, `CRON_SECRET` | oui |
| 10 | La vente | `abonnement.html` + clés Stripe | oui, seul site |
| 11 | Les 3 fichiers de données | `data/bills.json`, `data/votes.json`, `api/consultations-data.json` | oui |
| 12 | Les 2 tables Supabase | `infolettre_inscriptions`, `infolettre_numeros` | oui |
| 13 | Les SQL qui les posent | `supabase-schema-infolettre*.sql` (6 fichiers) | oui |
| 14 | Les essais | 6 fichiers, `npm run test:abonnement` | oui |

**L'ordre compte entre 6 et 7.** Chez DQ le robot tourne à 8 h UTC (`cron: '0 8 * * *'` dans
`refresh.yml`) et le cron d'envoi passe à 11 h,
trois heures plus tard, pour que les données du matin soient en ligne avant le courriel. Ne pas
recopier ces heures telles quelles ailleurs : lire l'heure du robot du site et garder le décalage.

### Les essais

```
npm run test:abonnement
```

Six essais, tous hors ligne : `fetch` est remplacé, rien ne part vers Supabase ni Resend.
Fabrication du numéro, section abonné·e·s, **envoi**, alertes sur mesure, veille par thème,
flux RSS.

Le robot quotidien en lance quatre, juste avant la publication, par `npm run
test:abonnement:robot`. Un échec **saute la publication** sans arrêter le reste du robot, parce
qu'il vaut mieux pas de numéro qu'un numéro cassé envoyé à tout le monde.

**Pourquoi quatre et non six.** `test-infolettre-assemblee.js` et `test-infolettre-abonnes.js`
lisent les votes de la 43e législature dans un vieux commit, par `git show c684138a:data/votes.json`.
`actions/checkout` clone en superficiel, donc ce commit n'est pas là et les deux échoueraient
sur GitHub sans qu'une seule ligne de code soit cassée. Ils sauteraient la publication pour
rien. Ces deux-là se lancent à la main, avec le lot complet, avant chaque poussée qui touche
au module. **À régler un jour** : figer février 2026 dans un petit fichier d'essai plutôt que
dans un numéro de commit. Tant que ça dépend d'un SHA du dépôt de DossierQuébec, ces deux
essais ne se portent dans aucune autre province.

`scripts/test-infolettre-envoi.js` est neuf du 18 décembre. Il couvre le seul maillon que rien
n'exerçait : `envoyerNumerosEnAttente()`. Ce qu'il vérifie et qui casserait en silence sans lui :
le paywall à l'envoi, le choix de la bonne version par destinataire, `dernier_mois` posé même sur
les sautés (sans quoi le cron les reprendrait chaque matin), la comptabilité du numéro, le
plafond du jour, le cloisonnement par site et la gratuité des infolettres de ville.

Il a été éprouvé par mutation : casser le paywall, retirer le filtre de site, forcer l'aperçu
pour tout le monde ou supprimer `dernier_mois` fait échouer l'essai visé, chaque fois.

### Ce qui est prouvé, ce qui ne l'est pas

**La mécanique d'envoi a déjà servi en vrai, 99 fois.** La requête de `envoyerNumerosEnAttente()`
ne filtre pas sur la ville, alors les 99 numéros partis aux villes depuis l'été sont passés par
cette même fonction. Le trajet Supabase → Resend → boîte de courriel est éprouvé, le marquage
`envoye_le` et le plafond du jour aussi.

**Prouvé par les essais** : la fabrication du numéro sur de vraies données (décembre 2026 sort à
9 projets présentés, 2 sanctionnés, 53 votes), la publication idempotente, l'inscription avec son
paywall, la confirmation, la désinscription. Depuis le 18 décembre, toute la logique d'envoi s'y
ajoute. Le découpage des deux versions a été passé sur le vrai numéro de décembre : 29 036 octets
pour un·e abonné·e, 19 031 pour l'aperçu, aucune balise `<!--ABONNES` qui traîne.

**Ce que rien n'a encore exercé en vrai.** C'est plus étroit que « l'infolettre n'a jamais
tourné » :

1. `publier()` qui écrit une vraie ligne depuis le robot. Aucun numéro d'assemblée n'existe en
   base, sur aucun site.
2. **Le paywall à l'envoi sur de vraies lignes.** Les 99 numéros étaient des villes, donc
   `exigeAbonnement()` répondait faux et `ayantsDroit()` laissait tout passer sans jamais lire
   `acces_acquis` ni la table `abonnements`.
3. **Le choix de version dans un vrai courriel.** Les comptes rendus de ville n'ont pas de section
   abonné·e·s, donc `choisirVersion()` n'a jamais servi à un envoi réel.

Novembre 2026 était vide parce que l'Assemblée était dissoute, donc l'étape du robot tourne chaque
matin en affichant « 2026-11 : aucun projet de loi, vote ni mémoire. Pas de numéro. »

**Ne pas publier décembre à la main pour tester.** Ça enverrait un demi-mois à de vraies
personnes. `--si-nouveau` sauterait ensuite le vrai numéro du 1er janvier.

### À vérifier avant le 1er janvier

Le point 2 ci-dessus dépend d'une colonne remplie à la main le 17 décembre. Si `acces_acquis` est
faux partout et qu'aucun des inscrits n'a d'abonnement actif, le numéro de janvier sera fabriqué,
publié, puis envoyé à **zéro** personne, sans erreur nulle part. Cette requête le dit tout de
suite, en lecture seule :

```sql
select acces_acquis,
       count(*) as inscriptions,
       count(user_id) as avec_un_compte
from public.infolettre_inscriptions
where site = 'qc' and ville = 'assemblee' and statut = 'confirme'
group by acces_acquis;
```

**Lu le 18 décembre 2026 : une seule ligne, `acces_acquis = true`, 3 inscriptions, dont 2 avec un
compte.** Les trois recevront donc le numéro de janvier en version complète. Le droit acquis suffit
à lui seul : `ayantsDroit()` fait `i.acces_acquis || abonnes.has(i.user_id)`, alors la personne
sans compte passe aussi. **Le chiffre à attendre le 1er janvier est donc `envoyes = 3`.**

À noter : la section 3 parle de 4 inscrits à l'Assemblée, pour 3 confirmés ici. Le quatrième n'a
jamais confirmé ou s'est désinscrit. Ça ne change rien à l'envoi, qui ne regarde que les
`statut = 'confirme'`.

### Le 1er janvier 2027

Le robot de 8 h UTC publiera décembre, le cron de 11 h l'enverra. À lire ce matin-là :

```sql
select site, ville, mois, publie_le, envoye_le, envoyes
from public.infolettre_numeros
where ville = 'assemblee'
order by mois desc;
```

Une ligne avec un `envoye_le` rempli et `envoyes = 3` veut dire que le module a fait le tour
complet pour la première fois. C'est le feu vert pour le porter ailleurs. Un `publie_le` rempli
avec `envoyes = 0` et aucun `envoye_le` veut dire que la publication a marché mais que l'envoi a
calé : regarder le journal de la fonction `/api/infolettre-envoi` sur Vercel.

## 8. Le portage : l'Alberta puis le Nouveau-Brunswick (18 décembre 2026)

Premier site porté, après DossierQuébec. Martin : « on n'attendra pas une semaine pour le fun ».
Ce qui a servi, dans l'ordre. C'est la marche à suivre pour les trois autres.

**Les bonnes surprises.** Le site albertain est en français (`lang="fr"`), son `theme-color` est
le même bleu `#0E4FC1`, le format de sanction dans `note` est identique (`Sanctionné le 2026-12-03
(SA 2026, c15)`), ses votes portent tous les champs de ceux du Québec. Ses 141 pages de projets
de loi suivent le même format `NUM-LEG-SESSION`. Le producteur a donc marché sans retouche de
logique, seulement de libellés.

**Ce qui a changé dans la copie de `scripts/infolettre-assemblee.js`**
- `SITE` → `https://dossieralberta.ca`
- `CODE_SITE` **importé** de `api/_infolettre.js`, jamais recopié. Un `'qc'` oublié dans une copie
  écrirait le numéro albertain dans la file de DossierQuébec : les deux tables sont partagées.
- `DEBUTS = { 31: '2023-10-30' }`
- Les libellés : « Assemblée législative de l'Alberta », « DossierAlberta »

**Le piège trouvé.** `api/_section-abonnes.js` de l'Alberta avait `const SITE =
'https://dossierquebec.ca'` en dur, copié sans adaptation. Les quatre liens « Mon dossier » de la
version abonné·e partaient donc vers DossierQuébec. Corrigé en séparant deux constantes : `SITE`
pointe sur le site local, `SITE_ABONNEMENT` reste sur DossierQuébec, qui est le seul à vendre et le seul à avoir une page `/abonnement`. **À vérifier sur chaque province portée.**

**Ce qu'il a fallu ajouter**
- le cron Vercel `/api/infolettre-envoi` à 17 h UTC, l'Alberta n'en avait aucun. Son robot tourne à
  14 h UTC, donc trois heures d'écart comme au Québec.
- l'étape de publication dans `refresh.yml`, après le commit
- l'essai d'envoi et son garde-fou, l'Alberta n'avait aucun essai

**Pas de paywall en Alberta. C'est voulu.** Son `api/_infolettre.js` n'a ni `exigeAbonnement()`
ni `ayantsDroit()`, alors le numéro part à tout le monde et l'abonnement ne décide que de la
version reçue. Un paywall y ferait zéro destinataire, puisqu'aucune province ne peut encaisser. Son
essai vérifie donc l'inverse de celui du Québec : que personne n'est sauté. Son rapport d'envoi n'a
pas de compteur `sautes`.

**Ce qui reste à Martin pour l'Alberta** : deux secrets GitHub, `SUPABASE_URL` et
`SUPABASE_SERVICE_ROLE_KEY`. Le dépôt n'a que `ANTHROPIC_API_KEY`. Sans eux l'étape tourne, dit
« Sans SUPABASE_URL ni SUPABASE_SERVICE_ROLE_KEY : rien de publié » et sort en succès, donc rien ne
part et rien ne crie. Les cinq variables Vercel, elles, sont déjà posées : vérifié le 18 décembre,
`/api/infolettre?action=inscrire` répond 400 et non 503.

### Le Nouveau-Brunswick, deuxième province

Même recette. `api/_section-abonnes.js` était **identique au fichier albertain d'avant
le portage**, au caractère près : le même `const SITE = 'https://dossierquebec.ca'` en dur, donc le
même piège. Le producteur a marché sans retouche de logique : `introSession`, le format
`Sanctionné le 2026-12-11` dans `note`, les `totals` des votes et les 108 pages
`NUM-LEG-SESSION` sont tous au format du Québec.

**Ce qui a changé** : `SITE` → `https://dossiernbrunswick.ca`, les libellés (« Assemblée législative
du Nouveau-Brunswick », « DossierNBrunswick », « journal officiel » au lieu de « registre »), le
cron Vercel d'envoi à 15 h UTC (son robot tourne à 12 h UTC, trois heures d'écart comme ailleurs),
les trois étapes du workflow, les deux scripts d'essai.

`DEBUTS` est **vide** ici. La 61e législature siège depuis novembre 2024, bien avant le premier
numéro de décembre 2026, alors une date inscrite de mémoire ne servirait jamais et pourrait être
fausse. Elle s'ajoutera le jour où une nouvelle législature commencera.

**Le numéro de décembre 2026** : 6 présentés, 1 étape, 16 sanctionnés, 1 vote, 0 mémoires. Version
abonné·e 31 717 octets, aperçu 26 540, zéro balise résiduelle. Une seule mention de dossierquebec
dans tout le courriel, le bouton d'abonnement, qui est voulue : `/abonnement` redirige vers
l'accueil ici (307, vérifié en ligne). Les quatre mutations sur `api/_infolettre.js` sont attrapées
chacune par la bonne assertion.

**Ce qui reste à Martin** : le dépôt `dossiernbrunswick` n'a **aucun secret GitHub**, pas même
`ANTHROPIC_API_KEY`. Il faut `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` pour que la publication
fasse quelque chose. Les cinq variables Vercel sont posées, vérifié le 18 décembre par un 400.

### Le vocabulaire des votes : le défaut que le portage a révélé

Deux choses du Québec ne tiennent dans aucune province. Elles étaient déjà dans le numéro
albertain commité quelques heures plus tôt, qui n'est pas encore poussé.

**`ADOPTIONS` ne trouvait rien.** `api/_section-abonnes.js` cherche les étapes nommées « Adoption »
et « Adoption du principe », les mots de l'Assemblée nationale. Hors du Québec les étapes
s'appellent « Troisième lecture » et « Deuxième lecture », alors la liste ne trouvait aucun vote et
le bloc « L'adoption à retenir », le plus riche de la section abonné·e, ne sortait jamais. Le
numéro albertain de décembre avait quatre troisièmes lectures et n'en montrait aucune. Corrigé
dans les deux dépôts : `ADOPTIONS = ['Troisième lecture', 'Deuxième lecture']`. Les deux libellés
comparent maintenant `ADOPTIONS[0]` au lieu de la chaîne « Adoption ».

**Le sujet d'un vote arrivait en anglais.** Les votes sur une motion ou un amendement n'ont pas de
sujet dans les documents des deux assemblées. Le scraper range alors un bout de la phrase anglaise
du procès-verbal, souvent coupé en plein mot : 112 des 242 votes albertains et 29 des 35 votes du
Nouveau-Brunswick. Le numéro albertain de décembre, fabriqué en local, portait « The following Bill was taken under
consideration: Bill 44 Justice, Public Safety and Information Statutes Amendment Act… » dans un
courriel français. Il n'a jamais été publié ni envoyé. Le sujet n'est désormais repris que pour un vote qui porte un numéro de projet
de loi, les seuls à l'avoir en français. Les deux rendus acceptent un sujet vide : l'étape et la
date seules valent mieux qu'un charabia.

**Une lecture battue s'annonçait comme une adoption.** Le plus grave des trois. Une fois
`ADOPTIONS` élargi aux lectures, le tri qui choisit « le plus de contre d'abord » faisait gagner un
projet **rejeté** à tout coup. Il y a 16 deuxièmes lectures rejetées en Alberta et une au
Nouveau-Brunswick. Le numéro albertain de novembre 2026 aurait ainsi annoncé le projet de loi 214, battu
17 contre 43, sous le titre « L'adoption du principe à retenir ». Aucun numéro n'est parti : rien
n'a été publié, et les deux secrets Supabase manquent encore. Deux gardes maintenant, parce que
les dépôts ne portent pas les mêmes champs : le `resultat` quand il existe (l'Alberta) et le
décompte partout ailleurs. Avec le garde, novembre annonce le projet de loi 40, adopté 43 contre
37. **Et ce n'était pas théorique** : en rapatriant le dépôt du Nouveau-Brunswick le 18 décembre,
son robot venait de ramasser une deuxième lecture rejetée du 10 décembre, le projet de loi 20 sur
la taxe sur l'essence, battu 15 contre 26. C'est le vote qui a le plus de « contre » du mois, donc
c'est lui qui aurait pris le titre dans le tout premier numéro du Nouveau-Brunswick. Avec le garde,
le numéro annonce le projet de loi 15 adopté 27 contre 2, et le projet de loi 20 porte la mention
**REJETÉE** dans les étapes. Dans le producteur, une étape battue reste dans le numéro mais porte la mention **REJETÉE**, et
le titre de la section est passé de « Les étapes franchies par un vote » à « Les étapes passées au
vote », qui est vrai dans les deux cas. **Appliqué aux trois dépôts, DossierQuébec compris** : il
n'a pas le cas aujourd'hui, mais le piège y était identique.

**Le préfixe se répétait.** Le nettoyage du titre cherchait « Projet de loi n° 44, » alors que les
deux provinces écrivent « Projet de loi 44, ». Le `n°` est maintenant optionnel.

**DossierQuébec garde son vocabulaire** : ses étapes portent bien les mots « Adoption » et
« Adoption du principe ». Aucun de ses 53 votes n'a de sujet anglais. Seul le garde contre les
votes battus lui a été ajouté.

### Le cron du matin allume trois mécaniques, pas une

`api/infolettre-envoi.js` lance les alertes sur mesure, la veille par thème, puis l'infolettre. En
posant le cron de l'Alberta et du Nouveau-Brunswick, j'avais lu `api/_infolettre.js` sans lire le
handler qui l'appelle.

Les deux autres modules sont arrivés tels quels de DossierQuébec et n'ont jamais été adaptés. Leur
en-tête dit « DossierQuébec · Alertes sur mesure », leur titre « Du nouveau à l'Assemblée
nationale ». Les thèmes de la veille sont les ministères du Québec : laïcité, relations
canadiennes, francophonie. Aucune tâche planifiée n'existait sur ces sites avant, alors rien
n'était jamais parti. Les allumer aurait envoyé à leurs abonné·e·s des courriels signés
DossierQuébec parlant de l'Assemblée nationale.

**`ALERTES_ET_VEILLE = false`** les éteint dans les deux dépôts. Le passage du matin n'envoie que
l'infolettre, qui garde tout le quota du jour. L'aperçu, l'essai et la demande d'essai depuis Mon
dossier répondent 503. `scripts/test-cron-matin.js` le prouve hors ligne et rejoint le lot du
robot. À remettre à `true` quand les deux modules parleront de leur propre assemblée.

Leur cloisonnement, lui, est bon : il passe par le préfixe de table (`ab_`, `nb_`), pas par
`site=eq.`. Les 14 tables existent bien en base, vérifié le 18 décembre. Une table absente répond
404 `PGRST205` alors que les leurs répondent 401 « permission denied for table », ce qui prouve
qu'elles sont là.

### Toute la chaîne d'inscription était restée québécoise

Trouvé en balayant `api/` au complet plutôt que le seul `api/_infolettre.js`. Ces défauts-là ne
viennent pas du portage : ils tournaient déjà en ligne sur les deux sites.

- Le courriel de confirmation était signé « DossierQuébec — site citoyen indépendant », et son
  sujet disait « les courriels de DossierQuébec ».
- Les pages de la chaîne portaient « — DossierQuébec » dans leur titre.
- La page de désinscription, celle du lien au bas de chaque numéro, s'appelait « DossierQuébec ».
- Le courriel « C'est confirmé » invitait à voir « ce qui se passe à l'Assemblée nationale ».
- `api/export.js`, qui sert les CSV liés depuis la section abonné·e, se repliait sur
  `dossierquebec.ca` quand `PUBLIC_SITE_URL` manque et nommait ses fichiers `dossierquebec-*.csv`.

Un `NOM_SITE` exporté depuis `api/_infolettre.js`, écrit une fois et lu partout dans la chaîne. Le
courriel a été lu **tel qu'il part**, après `composer()` : zéro « DossierQuébec », zéro « Assemblée
nationale », pied local, lien de désinscription local. La seule adresse de DossierQuébec qui reste
est le bouton d'abonnement de l'aperçu, qui est voulu.

**Ce qui reste québécois et que le module ne touche pas**, parce que l'infolettre n'y passe pas :
`_cadeau.js`, `_offert.js`, `_stripe.js`, `stripe-webhook.js`, `weekly-digest.js`,
`_rss-abonnes.js`, `feed.js` et `message.js`. Le vert `#0B8A4B` de DossierQuébec est aussi resté
dans les courriels de la chaîne d'inscription, sur deux sites bleus.

### Le SQL à lancer avant de poser les secrets d'une province

```sql
-- Qui recevrait quoi, site par site. À lancer dans Supabase avant de poser les deux secrets.
select i.site,
       count(*) filter (where i.statut = 'confirme')                    as inscrits_confirmes,
       count(*) filter (where i.statut = 'confirme' and i.user_id is not null) as avec_un_compte
  from infolettre_inscriptions i
 where i.ville = 'assemblee'
 group by i.site
 order by i.site;

-- Les numéros déjà publiés qui n'ont pas fini de partir.
select site, ville, mois, publie_le, envoye_le, envoyes
  from infolettre_numeros
 where publie_le is not null and envoye_le is null
 order by site, mois;

-- Les suivis des deux provinces portées : qui pourrait recevoir des alertes le jour où on les rallume.
select 'ab_dossiers_suivis' as t, count(*) from ab_dossiers_suivis
union all select 'ab_follows', count(*) from ab_follows
union all select 'ab_alertes_preferences', count(*) from ab_alertes_preferences
union all select 'nb_dossiers_suivis', count(*) from nb_dossiers_suivis
union all select 'nb_follows', count(*) from nb_follows
union all select 'nb_alertes_preferences', count(*) from nb_alertes_preferences;
```

### Avant de poser les secrets : le robot publie le MOIS PRÉCÉDENT

Le robot tourne avec `--publier --si-nouveau`, qui fabrique le numéro du mois précédent. Tant qu'on
est en décembre, c'est **novembre** qu'il publie, pas décembre. Et novembre n'est pas vide en
province : l'Alberta a 12 projets présentés et 16 votes, le Nouveau-Brunswick 5 projets et 2 votes.
DossierQuébec, lui, n'a rien en novembre, son Assemblée était dissoute.

Donc poser `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sur une province **avant le 1er janvier**
fait partir un numéro de novembre à ses inscrits dès le lendemain matin. `PREMIER_ASSEMBLEE` ne
l'empêche pas : il ne sert qu'à écrire « au début de décembre 2026 » sur la page d'inscription.
C'est la décision de Martin, pas un oubli.

### L'ordre pour les trois autres

1. ~~Alberta~~ et ~~Nouveau-Brunswick~~ : faits le 18 décembre 2026.
2. **Terre-Neuve** : mêmes données complètes, même recette. Attention, son dépôt n'a jamais été
   poussé.
3. **Manitoba, en dernier.** Son `data/votes.json` n'existe pas, ses votes n'ont jamais été
   ramassés. Le producteur le lit à la ligne 155 et planterait au démarrage. Il faut d'abord un
   scraper de votes, ou retirer le bloc des votes de sa copie.

Et partout : `api/consultations-data.json` est vide (environ 700 octets, aucun projet), donc la
section abonné·e·s sortira avec zéro mémoire. Les deux numéros de décembre le montrent : l'Alberta
à 2 présentés, 5 étapes, 14 sanctionnés, 9 votes, **0 mémoires**, le Nouveau-Brunswick à 6
présentés, 1 étape, 16 sanctionnés, 1 vote, **0 mémoires**.
