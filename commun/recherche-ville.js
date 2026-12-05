// Barre de recherche de l'en-tête des volets de ville actifs (Québec, Montréal, Lévis — 3 déc. 2026).
// Chargée par entete-volet.js. Cherche dans les décisions, les contrats, les élu·e·s et le lexique
// de la ville, avec les jeux que les pages chargent déjà (data/*.json). Rien n'est chargé avant le
// premier focus de la barre. Chaque résultat mène à sa page, par un lien que la page sait ouvrir :
// ?q=<identifiant> pour Décisions, ?q=<titre>&ouvrir=1 pour Contrats, ?q= pour Lexique et Conseil
// (ces deux-là sont lus plus bas, par ce fichier).

const VILLE = document.body.dataset.ville;
const EN = document.documentElement.lang === 'en';
const tr = (f, e) => (EN ? e : f);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PAR_SECTION = 5;
const court = (t) => { t = String(t ?? ''); return t.length > 140 ? t.slice(0, 137) + '…' : t; };

// Les adresses des pages viennent du menu de l'en-tête : rien à tenir à jour ville par ville.
const lienMenu = (motif) => document.querySelector(`header nav a[href*="${motif}"]`)?.getAttribute('href');
const PAGES = {
  decisions: lienMenu('decisions-de-la-ville'),
  contrats: lienMenu('contrats-de-la-ville'),
  elus: lienMenu('conseil-municipal'),
  lexique: lienMenu('lexique-municipal'),
};
// Grands projets de la ville (5 déc. 2026) : ceux du catalogue « projets de ville » de Mon dossier
// (data/projets/index.json). Un projet qui correspond sort en premier et Entrée y mène directement.
// On cherche dans son titre (FR et EN) et dans ces mots évidents ; jamais dans la description, trop large.
const MOTS_PROJETS = {
  tramway: 'tram tramcite reseau structurant transport structurant light rail streetcar',
  logement: 'logements habitation hlm abordable social housing affordable',
  'matieres-residuelles': 'dechets ordures recyclage compost collecte poubelles waste garbage recycling',
  expocite: 'centre videotron videotron expo cite',
  'milieux-humides': 'milieu humide marais tourbiere wetland wetlands',
  'galeries-charlesbourg': 'galeries charlesbourg',
  'interconnexion-quebec-levis': 'avenue des hotels lien levis interconnexion',
  'namur-hippodrome': 'hippodrome blue bonnets namur',
  'louvain-est': 'louvain ecoquartier',
  'frederic-back': 'frederic back saint-michel carriere miron',
  'grand-parc-ouest': 'grand parc ouest',
  'eau-egouts': 'eau aqueduc egout egouts eau potable water sewer',
  'securite-publique': 'police spvm pompiers securite police',
  parcs: 'parc espaces verts parks',
  'plan-urbanisme': 'urbanisme mobilite zonage urban plan',
  'transport-collectif': 'stm metro autobus bus transport en commun rem transit',
  itinerance: 'itinerants sans-abri refuge hebergement urgence homeless',
  deneigement: 'neige deneiger snow removal',
  velo: 'velos bixi rev piste cyclable cyclable bike bicycle cycling',
  pietonnisation: 'pietonne pietonnes rue pietonne places publiques pedestrian',
  canopee: 'arbres verdissement plantation trees tree canopy',
  'stations-epuration': 'epuration eaux usees station epuration wastewater',
  'jeux-du-quebec-2030': 'jeux du quebec finale levis 2030',
  'guillaume-couture': 'guillaume couture boulevard guillaume-couture',
};
const lienProjet = (cle) => `/mon-dossier?ville=${encodeURIComponent(VILLE)}&projet=${encodeURIComponent(cle)}`;
const avecQ = (page, q, extra = '') => `${page}?q=${encodeURIComponent(q)}${extra}`;
const jeu = (nom) => fetch(`/${VILLE}/data/${nom}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);

function styles() {
  const css = `
.rv { position: relative; flex: 1 1 260px; max-width: 420px; min-width: 0; margin-left: auto; }
.rv input { width: 100%; box-sizing: border-box; font: inherit; font-size: .95rem; padding: 7px 10px; border: 1px solid var(--ligne-forte); border-radius: var(--rayon); background: var(--carte); color: var(--encre); }
.rv input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
.rv-res { position: absolute; z-index: 60; left: 0; right: 0; top: calc(100% + 4px); max-height: 70vh; overflow-y: auto; background: var(--carte); color: var(--encre); border: 1px solid var(--ligne-forte); border-radius: var(--rayon); box-shadow: var(--ombre-forte); padding: 6px 0; font-size: .92rem; }
.rv-res[hidden] { display: none; }
.rv-res h3 { font-size: .78rem; text-transform: uppercase; letter-spacing: .04em; color: var(--doux); margin: 8px 12px 2px; }
.rv-res a { display: block; padding: 6px 12px; color: var(--encre); text-decoration: none; overflow-wrap: anywhere; }
.rv-res a:hover, .rv-res a:focus { background: var(--accent-fond); }
.rv-res a small { display: block; color: var(--doux); }
.rv-res .rv-tout { color: var(--accent-encre); font-weight: 600; }
.rv-res a.rv-projet { margin: 2px 6px 6px; padding: 8px 10px; border: 1px solid var(--accent); border-left-width: 4px; border-radius: var(--rayon); background: var(--accent-fond); font-weight: 600; }
.rv-res a.rv-projet small { font-weight: 400; }
.rv-res p { margin: 6px 12px; color: var(--doux); }
@media (max-width: 640px) { .rv { flex-basis: 100%; max-width: none; margin-left: 0; } }
.rv-trouve { outline: 3px solid var(--vedette); outline-offset: 3px; }`;
  const s = document.createElement('style');
  s.textContent = css;
  document.head.appendChild(s);
}

const prets = {};
let donnees = null;
function charger() {
  if (donnees) return donnees;
  // Chaque jeu s'affiche dès qu'il arrive : les décisions (le plus gros) ne retiennent pas les autres.
  donnees = {
    contrats: jeu('contrats-page'),
    elus: jeu('elus'),
    lexique: jeu('lexique'),
    lexiqueEn: EN ? jeu('lexique-en') : Promise.resolve(null),
    decisions: jeu('decisions'),
    projets: fetch(`/${VILLE}/data/projets/index.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    projetsEn: EN ? fetch(`/${VILLE}/data/projets/en.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
  };
  for (const [nom, p] of Object.entries(donnees)) p.then((v) => { prets[nom] = v; afficher(); });
  return donnees;
}


function chercher(q) {
  const n = norm(q);
  const out = { projets: null, decisions: null, contrats: null, elus: null, lexique: null };
  const contient = (...champs) => norm(champs.join(' ')).includes(n);

  // Les projets : trois lettres au moins, sinon « pa » sortirait « Parcs » devant tout le reste.
  if (prets.projets !== undefined && prets.projets && n.length >= 3) {
    const en = prets.projetsEn?.projets ?? {};
    const l = Object.entries(prets.projets.projets ?? {}).filter(([cle, p]) => {
      const mots = norm([p.titre, en[cle]?.titre, MOTS_PROJETS[cle], cle.replace(/-/g, ' ')].join(' '));
      return mots.includes(n) || n.split(/s+/).every((m) => m.length >= 3 && mots.includes(m));
    });
    l.sort((a, b) => (b[1].decisions ?? 0) - (a[1].decisions ?? 0));
    out.projets = { n: l.length, l: l.slice(0, 3).map(([cle, p]) => ({
      href: lienProjet(cle), projet: true,
      titre: (EN && en[cle]?.titre) || p.titre,
      sous: tr(`Grand projet · ${p.decisions} décision${p.decisions > 1 ? 's' : ''}`, `Major project · ${p.decisions} decision${p.decisions > 1 ? 's' : ''}`),
    })) };
  }
  if (prets.decisions !== undefined) {
    const l = (prets.decisions?.decisions ?? []).filter((d) => contient(d.objet, d.numero, d.id, (d.sommaires ?? []).join(' ')));
    l.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    out.decisions = { n: l.length, l: l.slice(0, PAR_SECTION).map((d) => ({ href: avecQ(PAGES.decisions, d.id), titre: d.objet, sous: [d.date, d.numero, d.instance].filter(Boolean).join(' · ') })) };
  }
  if (prets.contrats !== undefined && prets.contrats) {
    const c = prets.contrats;
    const l = (c.c ?? []).filter((x) => contient(x[6], x[7]));
    l.sort((a, b) => String(b[0]).localeCompare(String(a[0])));
    const nf = new Intl.NumberFormat(EN ? 'en-CA' : 'fr-CA', { maximumFractionDigits: 0 });
    out.contrats = { n: l.length, l: l.slice(0, PAR_SECTION).map((x) => ({ href: avecQ(PAGES.contrats, (x[7] || x[6] || '').trim(), '&ouvrir=1'), titre: x[7] || x[6], sous: [x[6], x[1] != null ? nf.format(x[1]) + ' $' : '', x[0]].filter(Boolean).join(' · ') })) };
  }
  if (prets.elus !== undefined && prets.elus) {
    const l = (prets.elus.membres ?? []).filter((m) => contient(m.nomComplet, m.district, m.arrondissement, m.parti));
    out.elus = { n: l.length, l: l.slice(0, PAR_SECTION).map((m) => ({ href: avecQ(PAGES.elus, m.nomComplet), titre: m.nomComplet, sous: [m.fonction, m.district || m.arrondissement, m.parti].filter(Boolean).join(' · ') })) };
  }
  if (prets.lexique !== undefined && prets.lexique) {
    const en = prets.lexiqueEn?.entrees ?? {};
    const l = (prets.lexique.entrees ?? []).filter((e) => contient(e.terme, e.aussi, e.definition, en[e.terme]?.equivalent, en[e.terme]?.definition));
    // Les termes dont le nom contient la recherche passent devant ceux trouvés dans la définition.
    l.sort((a, b) => Number(!norm(a.terme + ' ' + (en[a.terme]?.equivalent ?? '')).includes(n)) - Number(!norm(b.terme + ' ' + (en[b.terme]?.equivalent ?? '')).includes(n)));
    out.lexique = { n: l.length, l: l.slice(0, PAR_SECTION).map((e) => {
      const def = (EN && en[e.terme]?.definition) || e.definition || '';
      return { href: avecQ(PAGES.lexique, e.terme), titre: (EN && en[e.terme]?.equivalent) || e.terme, sous: def.length > 110 ? def.slice(0, 107) + '…' : def };
    }) };
  }
  return out;
}

let champ, boite;
const SECTIONS = [
  ['projets', 'Grands projets', 'Major projects'],
  ['decisions', 'Décisions', 'Decisions'],
  ['contrats', 'Contrats', 'Contracts'],
  ['elus', 'Élu·e·s', 'Elected officials'],
  ['lexique', 'Lexique', 'Glossary'],
];

function afficher() {
  if (!champ) return;
  const q = champ.value.trim();
  if (q.length < 2) { boite.hidden = true; boite.innerHTML = ''; return; }
  const r = chercher(q);
  let html = '';
  let total = 0;
  let enAttente = false;
  for (const [cle, fr, en] of SECTIONS) {
    const s = r[cle];
    if (cle !== 'projets' && !PAGES[cle]) continue;
    if (!s) { if (prets[cle] === undefined) enAttente = true; continue; }
    total += s.n;
    if (!s.n) continue;
    html += `<h3>${tr(fr, en)} (${s.n})</h3>` + s.l.map((x) => `<a${x.projet ? ' class="rv-projet"' : ''} href="${esc(x.href)}">${esc(court(x.titre))}${x.sous ? `<small>${esc(x.sous)}</small>` : ''}</a>`).join('');
    if (cle === 'decisions' && s.n > PAR_SECTION) html += `<a class="rv-tout" href="${esc(avecQ(PAGES.decisions, q))}">${tr(`Voir les ${s.n} décisions`, `See all ${s.n} decisions`)} →</a>`;
    if (cle === 'contrats' && s.n > PAR_SECTION) html += `<a class="rv-tout" href="${esc(avecQ(PAGES.contrats, q))}">${tr(`Voir les ${s.n} contrats`, `See all ${s.n} contracts`)} →</a>`;
  }
  if (enAttente) html += `<p>${tr('Recherche en cours…', 'Searching…')}</p>`;
  else if (!total) html = `<p>${tr('Aucun résultat.', 'No results.')}</p>`;
  boite.innerHTML = html;
  boite.hidden = false;
}

function poser() {
  const ligne = document.querySelector('header .titre-ligne');
  if (!ligne || document.querySelector('.rv')) return;
  styles();
  const form = document.createElement('form');
  form.className = 'rv';
  form.setAttribute('role', 'search');
  form.innerHTML =
    `<input type="search" id="rv-champ" autocomplete="off" placeholder="${esc(tr('Chercher : décision, contrat, élu·e, terme…', 'Search: decision, contract, official, term…'))}" aria-label="${esc(tr('Chercher dans les décisions, les contrats, les élu·e·s et le lexique de la ville', 'Search the city’s decisions, contracts, officials and glossary'))}" aria-controls="rv-res">` +
    `<div class="rv-res" id="rv-res" hidden></div>`;
  ligne.appendChild(form);
  champ = form.querySelector('input');
  boite = form.querySelector('.rv-res');
  champ.addEventListener('focus', () => { charger(); afficher(); }, { once: false });
  let minuterie;
  champ.addEventListener('input', () => { clearTimeout(minuterie); minuterie = setTimeout(afficher, 150); });
  // Entrée : le premier résultat, sinon la page Décisions avec la recherche.
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const premier = boite.querySelector('a');
    if (premier) location.href = premier.href;
    else if (PAGES.decisions && champ.value.trim()) location.href = avecQ(PAGES.decisions, champ.value.trim());
  });
  document.addEventListener('click', (e) => { if (!form.contains(e.target)) boite.hidden = true; });
  champ.addEventListener('keydown', (e) => { if (e.key === 'Escape') { boite.hidden = true; champ.blur(); } });
}

// Arrivée sur Lexique ou Conseil avec ?q= : ces pages ne lisent pas l'adresse, on le fait ici.
function arrivee() {
  const q = new URLSearchParams(location.search).get('q');
  const page = document.body.dataset.page;
  if (!q || !['lexique', 'conseil'].includes(page)) return;
  let essais = 0;
  const minuterie = setInterval(() => {
    essais++;
    if (page === 'lexique') {
      const champLex = document.querySelector('#rech-lexique');
      const liste = document.querySelector('#liste-lexique');
      if (champLex && liste && liste.children.length) {
        clearInterval(minuterie);
        champLex.value = q;
        champLex.dispatchEvent(new Event('input', { bubbles: true }));
        setTimeout(() => {
          const cible = [...document.querySelectorAll('#liste-lexique dt, #liste-lexique .terme, #liste-lexique h3, #liste-lexique strong')].find((el) => norm(el.textContent).includes(norm(q)));
          (cible ?? liste).scrollIntoView({ block: 'center' });
        }, 300);
      }
    } else {
      const n = norm(q);
      // La fiche dans la liste des élu·e·s d'abord, pas une ligne d'un tableau de votes plus bas.
      const zone = document.querySelector('#liste-elus') ?? document.querySelector('main');
      const titre = zone && [...zone.querySelectorAll('h2, h3, h4, strong, a, td, li')]
        .filter((el) => norm(el.textContent).includes(n))
        .sort((a, b) => a.textContent.length - b.textContent.length)[0];
      const cible = titre && (titre.closest('article, .carte, li, tr') ?? titre);
      if (cible) {
        clearInterval(minuterie);
        for (let p = cible.closest('details'); p; p = p.parentElement?.closest('details')) p.open = true;
        cible.classList.add('rv-trouve');
        cible.scrollIntoView({ block: 'center' });
      }
    }
    if (essais > 60) clearInterval(minuterie);
  }, 250);
}

poser();
arrivee();
