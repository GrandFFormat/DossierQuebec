// Rafraîchissement TOLÉRANT des données (local ET CI).
//
// Avant, un seul scraper en échec (source bloquée, 403, panne réseau) arrêtait
// TOUT le rafraîchissement — donc aucune donnée n'était publiée, même celles des
// sources qui fonctionnaient (cf. l'échec transitoire du 2026-08-12). Désormais :
// chaque scraper est lancé à tour de rôle ; s'il échoue, on le NOTE et on
// CONTINUE. Le scraper en échec garde simplement ses données de la veille (son
// data/*.json n'est pas réécrit) et le build assemble le site avec ce qui est
// disponible.
//
// Politique de sortie :
//   - Un scraper qui échoue N'ARRÊTE PAS la chaîne (données partielles = publiables).
//   - Le garde-fou anti-corruption OU un build qui échoue EST fatal : on ne publie
//     pas un site cassé (exit 1 → le workflow saute le commit).
//   - En CI, on écrit `builds_ok` et `failed` dans $GITHUB_OUTPUT : le workflow
//     committe les données fraîches si builds_ok, PUIS marque le run en échec si
//     « failed » n'est pas vide (alerte visuelle sans perdre les données).
//
// L'étape des résumés IA (bill-summaries) reste « best effort » : traitée comme
// un scraper tolérant, un échec (clé absente, API en panne) ne bloque rien.
//
// La clé API vient de api.env en local (chargé si le fichier existe) ou des
// variables d'environnement en CI (secret GitHub) — jamais codée en dur.

import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, appendFileSync } from 'node:fs';

// Lance un script node. Lève une erreur si le code de sortie n'est pas 0.
function runOrThrow(label, nodeArgs) {
  console.log(`\n=== ${label} ===`);
  const res = spawnSync(process.execPath, nodeArgs, { stdio: 'inherit' });
  if (res.status !== 0) throw new Error(`code ${res.status}`);
}

// En local, api.env fournit ANTHROPIC_API_KEY ; en CI, elle vient de l'env (secret).
const summariesArgs = existsSync('api.env')
  ? ['--env-file=api.env', 'scrapers/bill-summaries.js']
  : ['scrapers/bill-summaries.js'];
const promisesArgs = existsSync('api.env')
  ? ['--env-file=api.env', 'scrapers/promises.js']
  : ['scrapers/promises.js'];
const enbrefArgs = existsSync('api.env')
  ? ['--env-file=api.env', 'scrapers/qc-enbref.js']
  : ['scrapers/qc-enbref.js'];

// Les pétitions bougent lentement : on ne les rafraîchit qu'une fois par semaine
// (lundi UTC), pas chaque jour. FORCE_PETITIONS=1 force la mise à jour (local),
// et on force aussi si le fichier n'existe pas encore.
const doPetitions =
  new Date().getUTCDay() === 1 || // 0=dimanche, 1=lundi
  process.env.FORCE_PETITIONS === '1' ||
  !existsSync('data/petitions.json');

// 1) Scrapers (source -> data/*.json) — TOLÉRANT.
const SCRAPERS = [
  ['Scrape : projets de loi (Données Québec)', ['scrapers/bills.js']],
  ['Scrape : détails des projets de loi (assnat)', ['scrapers/bill-details.js']],
  // « Aujourd'hui à l'Assemblée » (14 nov. 2026) : les séances de commission sur un projet de loi,
  // résumées par Haiku depuis le Journal des débats (≈ 4 ¢ la séance, 12 par passage au plus).
  // « soft » : une panne ou une clé absente garde data/debats.json de la veille.
  ['Scrape : séances de commission résumées (Claude)', existsSync('api.env') ? ['--env-file=api.env', 'scrapers/debats.js'] : ['scrapers/debats.js'], { soft: true }],
  // Consultations en commission et mémoires déposés (outils de l'abonnement) : api/consultations-data.json,
  // relu par morceaux (cache). « soft » : une panne garde le fichier de la veille.
  ['Scrape : consultations et mémoires (assnat)', ['scrapers/consultations.js'], { soft: true }],
  // `soft: true` = source lente/peu critique dont une panne NE déclenche PAS
  // d'alerte (run vert). Les pétitions (hebdo) sont capricieuses côté assnat
  // (liste parfois servie en AJAX) : une semaine ratée = données de la veille
  // conservées, sans rendre le run rouge inutilement.
  ...(doPetitions ? [['Scrape : pétitions ouvertes (assnat, hebdo)', ['scrapers/petitions.js'], { soft: true }]] : []),
  ['Scrape : résumés IA + traductions (Claude)', summariesArgs],
  // « En bref » (19 déc. 2026) : la phrase claire qui remplace le titre officiel sur la carte.
  // Après les résumés, puisqu’elle en est le récap, et en doux : une panne du modèle ne doit pas
  // empêcher la publication du reste. Un projet qui a déjà sa phrase n’est pas refait, alors un
  // passage quotidien ne coûte que les nouveaux projets. Les 143 archivés de la 43e ont la leur
  // depuis le 19 déc., écrite en une fois à la main : --archives ne sert plus.
  ['« En bref » des projets qui n’en ont pas', enbrefArgs, { soft: true }],
  // Promesses électorales : extraction IA des plateformes officielles, PUIS
  // vérification que chaque citation existe mot pour mot dans la source.
  // « soft » : source lente et dépendante de l'IA, une panne n'alerte pas.
  ['Scrape : promesses électorales (Claude + vérif)', promisesArgs, { soft: true }],
  ['Scrape : députés (assnat)', ['scrapers/deputes.js']],
  ['Scrape : courriels des députés (assnat)', ['scrapers/depute-emails.js']],
  ['Scrape : votes (assnat)', ['scrapers/votes.js']],
  ['Scrape : ministres (quebec.ca)', ['scrapers/ministers.js']],
  // Finances publiques (barème des indemnités, groupes de circonscriptions, rapports de dépenses) :
  // « soft », une panne garde le fichier précédent. Le PDF des dépenses (une cinquantaine de Mo)
  // n'est retéléchargé que si l'Assemblée en publie un nouveau.
  ['Scrape : finances publiques (assnat)', ['scrapers/finances.js'], { soft: true }],
];

const failed = [];      // sources critiques → déclenchent l'alerte (run rouge)
const softFailed = [];  // sources « douces » (pétitions) → juste un log, run vert
for (const [label, args, opts = {}] of SCRAPERS) {
  try {
    runOrThrow(label, args);
  } catch (e) {
    (opts.soft ? softFailed : failed).push(label);
    console.error(`⚠ « ${label} » a échoué (${e.message}) — on garde ses données précédentes et on continue.`);
  }
}

// 1.5) Garde-fou anti-corruption : refuse de publier si les données fraîches
// semblent catastrophiquement cassées (une source qui change de format et vide
// un champ pour tout le monde — déjà vu : régions des députés passées à 0).
// Seuils très bas : on n'attrape que les effondrements évidents. Un scraper qui
// a ÉCHOUÉ garde ses données de la veille → il passe ce garde-fou (normal).
function sanityCheck() {
  const arr = (path, key) => {
    try { return JSON.parse(readFileSync(path, 'utf-8'))[key] || []; }
    catch { return []; }
  };
  const deputes = arr('data/deputes.json', 'deputes');
  // Projets de loi : scrapers/bills.js ne garde que la législature la plus récente. Au premier
  // projet de la 44e (après le 17 nov. 2026), la liste passe de ~143 à 1, puis grandit : un
  // plancher fixe de 50 bloquerait TOUT le rafraîchissement pendant des semaines. Le plancher
  // suit donc la veille (git HEAD) : 1 le jour où la législature change, sinon min(50, veille).
  // Une législature qui recule, ou absente, reste suspecte.
  const bills = arr('data/bills.json', 'bills');
  let plancherBills = 50;
  try {
    const veille = JSON.parse(execFileSync('git', ['show', 'HEAD:data/bills.json'], { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 })).bills || [];
    const leg = bills[0]?.legislature, legVeille = veille[0]?.legislature;
    if (!leg || (legVeille && leg < legVeille)) plancherBills = Infinity;
    else if (legVeille && leg > legVeille) plancherBills = 1;
    else plancherBills = Math.max(1, Math.min(50, veille.length));
  } catch { /* pas de veille lisible : on garde 50 */ }
  // Votes : même logique. Le jour où scrapers/votes.js passe à une nouvelle législature (44e, 1er déc.
  // 2026), data/votes.json repart de 0 vote : un plancher fixe de 100 bloquerait tout le site.
  const fVotes = (() => { try { return JSON.parse(readFileSync('data/votes.json', 'utf-8')); } catch { return {}; } })();
  let plancherVotes = 100;
  try {
    const veille = JSON.parse(execFileSync('git', ['show', 'HEAD:data/votes.json'], { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 }));
    const leg = fVotes.legislature, legVeille = veille.legislature;
    if (!leg || (legVeille && leg < legVeille)) plancherVotes = Infinity;
    else if (legVeille && leg > legVeille) plancherVotes = 0;
    else plancherVotes = Math.min(100, (veille.votes || []).length);
  } catch { /* pas de veille lisible : on garde 100 */ }
  const checks = [
    ['projets de loi', bills.length, plancherBills],
    ['députés', deputes.length, 100],
    ['députés avec région', deputes.filter((d) => d.region).length, 100],
    ['votes', arr('data/votes.json', 'votes').length, plancherVotes],
    ['ministres', arr('data/ministers.json', 'ministers').length, 15],
  ];
  const failures = checks.filter(([, n, min]) => n < min);
  if (failures.length) {
    console.error('\n✖ Garde-fou : données suspectes — AUCUNE injection, aucun commit.');
    for (const [label, n, min] of failures) console.error(`   - ${label} : ${n} (minimum attendu : ${min})`);
    throw new Error('garde-fou anti-corruption déclenché');
  }
  console.log('\n✓ Garde-fou OK : ' + checks.map(([l, n]) => `${l}=${n}`).join(', '));
}

// 2) Builds (data/*.json -> gabarit.html) — FATAL : on ne publie pas un site cassé.
let publishOk = true;
try {
  sanityCheck();
  const BUILDS = [
    ['Build : projets de loi -> gabarit.html', ['scrapers/build-frontend-data.js']],
    ['Build : députés -> gabarit.html', ['scrapers/build-deputes-data.js']],
    ['Build : courriels -> gabarit.html', ['scrapers/build-depute-emails-data.js']],
    ['Build : votes -> gabarit.html', ['scrapers/build-votes-data.js']],
    ['Build : ministres -> gabarit.html', ['scrapers/build-ministers-data.js']],
    ...(doPetitions ? [['Build : pétitions -> gabarit.html (hebdo)', ['scrapers/build-petitions-data.js']]] : []),
    // Promesses électorales : données saisies à la main (data/promises.json),
    // pas scrapées. Le build tourne quand même chaque jour pour que toute
    // édition du JSON se retrouve dans la page sans étape manuelle.
    ['Build : promesses -> gabarit.html', ['scrapers/build-promises-data.js']],
    // « Quoi de neuf » dérivé des projets de loi et des votes déjà scrapés —
    // APRÈS eux, donc, pour refléter les données du jour.
    ['Build : quoi de neuf -> gabarit.html', ['scrapers/build-news-data.js']],
    // Pages de section pré-rendues (SEO) : APRÈS toutes les injections ci-dessus.
    ['Build : les 7 pages, depuis gabarit.html', ['scripts/build-section-pages.js']],
  ];
  for (const [label, args] of BUILDS) runOrThrow(label, args);
} catch (e) {
  publishOk = false;
  console.error(`\n✖ Étape critique échouée (${e.message}) — rien ne sera publié.`);
}

console.log('\n──────── Résumé du rafraîchissement ────────');
console.log(`  scrapers critiques en échec : ${failed.length ? failed.join(' | ') : 'aucun'}`);
console.log(`  sources douces en échec     : ${softFailed.length ? softFailed.join(' | ') : 'aucune'} (garde les données de la veille, pas d'alerte)`);
console.log(`  garde-fou + build           : ${publishOk ? 'OK' : 'ÉCHEC'}`);

// Sorties pour GitHub Actions (ignorées en local, où $GITHUB_OUTPUT n'existe pas).
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `builds_ok=${publishOk}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, `failed=${failed.join(' | ')}\n`);
}

// Fatal UNIQUEMENT si le garde-fou/build a cassé. Un scraper raté ne fait pas
// échouer ce process (sinon l'étape de commit serait sautée et on ne publierait
// pas les données fraîches des autres) : c'est le workflow qui transforme
// « failed » en échec de run APRÈS le commit, pour l'alerte.
process.exit(publishOk ? 0 : 1);
