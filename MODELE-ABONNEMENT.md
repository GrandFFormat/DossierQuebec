# Le modèle d'abonnement Dossier

Écrit le 17 décembre 2026, à partir de l'état réel de DossierQuébec et des 4 autres sites de
province. Sert de gabarit : on ouvre l'abonnement d'une province en suivant ce document.

## 1. Ce qu'on vend

**Le contenu reste gratuit, partout et pour toujours.** Les projets de loi, les résumés, les
député·e·s, les votes, les promesses, le lexique : rien de tout ça ne passe derrière un mur.

**On paie pour la commodité**, pas pour l'information. L'abonnement donne les outils qui
évitent de revenir voir, de chercher et de recopier. Tout ce qu'un outil envoie, on pouvait
l'obtenir à la main gratuitement sur le site.

**Un seul abonnement, un seul prix, reconnu sur les 8 sites.** 9,99 $ par mois sur
DossierQuébec. Les 8 sites partagent un compte et un projet Supabase, alors on ne paie jamais
deux fois. Il n'y a pas de colonne `site` dans `abonnements`, et il ne faut pas en ajouter.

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
| Manitoba | mb | fermé | aucune | 503, variables absentes | 0 |
| Terre-Neuve | nl | fermé | aucune | gratuite | 0 |
| Nouveau-Brunswick | nb | fermé | aucune | 503, variables absentes | 0 |
| DossierCanada | — | aucun code | aucune | aucune | — |

**Fermer la porte sur les 4 provinces ne prive personne** : elles n'ont aucun inscrit.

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
3. **Le changement de province** sans repayer, et le sort de l'infolettre de l'ancienne.
   Attention au webhook : l'upsert de `api/_stripe.js` passe par `on_conflict=user_id` avec
   `merge-duplicates`, donc chaque renouvellement réécrit la ligne et risque de rétablir
   l'ancienne province.
4. **Le bouton des 4 provinces** vers la caisse de DossierQuébec, si on garde une seule caisse.

Rien de tout ça ne presse tant qu'un seul site vend et qu'un seul site a une infolettre
payante : il n'y a nulle part où tricher.
