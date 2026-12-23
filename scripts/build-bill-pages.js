// UNE PAGE PAR PROJET DE LOI — /projets-de-loi/3-43-3 (numéro-législature-session, comme l'adresse
// de l'Assemblée : projet-loi-3-43-3). Martin, 1er oct. 2026, d'après DossierCanada
// (/projets-de-loi/c-12) : que chaque NOUVEAU projet de la 44e législature puisse être indexé
// par Google dès son dépôt. Le numéro seul ne suffit pas : il recommence à 1 à chaque session.
//
// Chaque page est la page « Projets de loi » à l'identique (le site s'y comporte normalement :
// commun/dq.js lit le chemin et ouvre ce projet), avec son propre <head> (titre, description tirée
// du résumé en clair, canonical, Open Graph, fil d'Ariane) et, écrit dans la page, le titre et le
// résumé du projet, pour qu'un moteur les lise sans exécuter le code. Les pages entrent au sitemap.
//
// Lancé par scripts/build-section-pages.js, à la fin (il lit projets-de-loi.html qu'il vient
// d'écrire). Un projet qui disparaît de data/bills.json perd sa page : le dossier est refait à neuf.
//
// ARCHIVES (Martin, 4 oct. 2026). scrapers/bills.js ne garde que la législature la plus récente :
// au premier projet de la 44e, les 143 projets de la 43e sortent de data/bills.json, et leurs pages
// (avec leur référencement) tomberaient en 404. Chaque build recopie donc la législature EN DIRECT
// dans data/archives/<législature>/ ; le jour où elle change, la copie de l'ancienne reste telle
// quelle, ses pages continuent d'être fabriquées ici, et commun/dq.js la sert derrière le lien
// « Archives de la 43e législature ». Rien à faire à la main, ni cette fois ni les suivantes.

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';

const SITE = 'https://dossierquebec.ca';
const DOSSIER = 'projets-de-loi';
const echapper = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const texte = (html) => String(html ?? '').replace(/<details[\s\S]*?<\/details>/g, '').replace(/([^.!?])\s*<\/li>/g, '$1. ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export const slugProjet = (b) => (b.legislature && b.introSession ? `${b.num}-${b.legislature}-${b.introSession}` : null);

// Fiches enrichies (11 nov. 2026, leçons Roof et Tzitzis dans SAVOIR-SEO.md) : data/projets-enrichis/<slug>.json
// ajoute un titre parlant, « Ce qui change », les votes par parti (tirés du registre) et une FAQ avec
// ses données structurées. Faits tirés du résumé officiel et du registre des votes seulement.
const ENRICHIS = 'data/projets-enrichis';
const PARTIS = { CAQ: 'Coalition avenir Québec', PLQ: 'Parti libéral', QS: 'Québec solidaire', PQ: 'Parti québécois', PCQ: 'Parti conservateur', IND: 'Indépendants' };
let VOTES = null;
const votesDuProjet = (b) => {
  VOTES ??= existsSync('data/votes.json') ? JSON.parse(readFileSync('data/votes.json', 'utf8')).votes : [];
  return VOTES.filter((v) => v.billNum === b.num && v.legislature === b.legislature && v.session === b.introSession);
};
function sectionsEnrichies(b, e) {
  const dateFr = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric' });
  let html = '';
  if (e.ceQuiChange?.length) html += `\n<h3>Ce qui change</h3>\n<ul>\n${e.ceQuiChange.map((x) => `<li>${echapper(x)}</li>`).join('\n')}\n</ul>${e.legende ? `\n<p class="fiche-enrichie-note">${echapper(e.legende)}</p>` : ''}`;
  const votes = votesDuProjet(b);
  if (votes.length) {
    const lignes = votes.map((v) => {
      const c = {};
      for (const k of ['pour', 'contre', 'abstentions']) for (const p of v[k] || []) { c[p.party] ??= { pour: 0, contre: 0, abstentions: 0 }; c[p.party][k]++; }
      const taille = (p) => c[p].pour + c[p].contre + c[p].abstentions;
      const partis = Object.keys(c).sort((a, z) => taille(z) - taille(a));
      return `<tr><td>${echapper(v.stage)}<br><small>${dateFr(v.date)}</small></td><td>${partis.map((p) => `${echapper(PARTIS[p] || p)} : ${c[p].pour} pour, ${c[p].contre} contre${c[p].abstentions ? `, ${c[p].abstentions} abst.` : ''}`).join('<br>')}</td></tr>`;
    });
    html += `\n<h3>Les votes par parti</h3>\n<table>\n<tr><th>Étape</th><th>Vote des partis</th></tr>\n${lignes.join('\n')}\n</table>`;
  }
  if (e.faq?.length) html += `\n<h3>Questions fréquentes</h3>\n${e.faq.map((x) => `<h4>${echapper(x.q)}</h4>\n<p>${echapper(x.r)}</p>`).join('\n')}`;
  return html;
}
const faqLd = (e) => (e?.faq?.length
  ? `\n<script type="application/ld+json">\n${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: e.faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.r } })) }, null, 2).replace(/</g, '\\u003c')}\n</script>`
  : '');

const ARCHIVES = 'data/archives';
const lire = (chemin, defaut) => (existsSync(chemin) ? JSON.parse(readFileSync(chemin, 'utf8')) : defaut);
const copier = (de, vers) => {
  if (!existsSync(de)) return;
  const contenu = readFileSync(de, 'utf8');
  if (!existsSync(vers) || readFileSync(vers, 'utf8') !== contenu) writeFileSync(vers, contenu, 'utf8');
};

// La législature en direct, recopiée dans data/archives/<législature>/ : ce que le site affiche
// (data/site/bills.json), les résumés, et les données brutes dont ces pages ont besoin.
function archiverLegislature(bills) {
  const leg = Math.max(...bills.map((b) => Number(b.legislature) || 0));
  if (!leg) return null;
  const dossier = `${ARCHIVES}/${leg}`;
  mkdirSync(dossier, { recursive: true });
  copier('data/bills.json', `${dossier}/bills-brut.json`);
  copier('data/site/bills.json', `${dossier}/bills.json`);
  copier('data/bills-resumes-fr.json', `${dossier}/bills-resumes-fr.json`);
  copier('data/bills-resumes-en.json', `${dossier}/bills-resumes-en.json`);
  const toutes = readdirSync(ARCHIVES).filter((d) => /^\d+$/.test(d) && existsSync(`${ARCHIVES}/${d}/bills.json`)).map(Number).sort((a, b) => a - b);
  const index = JSON.stringify({ enDirect: leg, legislatures: toutes });
  if (!existsSync(`${ARCHIVES}/index.json`) || readFileSync(`${ARCHIVES}/index.json`, 'utf8') !== index) writeFileSync(`${ARCHIVES}/index.json`, index, 'utf8');
  return { leg, anciennes: toutes.filter((l) => l !== leg) };
}

export function construirePagesProjets() {
  const modele = readFileSync(`${DOSSIER}.html`, 'utf8');
  const enDirect = JSON.parse(readFileSync('data/bills.json', 'utf8')).bills;
  // « En bref » dans le HTML SERVI (19 déc. 2026). commun/dq.js dessine déjà la phrase claire sur
  // ces pages, mais seulement après le chargement : le HTML que Google lit portait le titre
  // officiel seul. Ici la phrase y entre d’emblée, et le titre officiel passe au-dessus. Un seul
  // fichier couvre les deux législatures : aucun identifiant ne se répète de l’une à l’autre.
  const enbref = lire('data/bills-enbref.json', {});
  const archive = archiverLegislature(enDirect);
  // Les projets en direct d'abord, puis ceux des législatures archivées, chacun avec ses résumés.
  const lots = [{ bills: enDirect, resumes: lire('data/bills-resumes-fr.json', {}) }];
  for (const leg of archive?.anciennes ?? []) {
    lots.push({ bills: lire(`${ARCHIVES}/${leg}/bills-brut.json`, { bills: [] }).bills, resumes: lire(`${ARCHIVES}/${leg}/bills-resumes-fr.json`, {}) });
  }

  // On refait le dossier à neuf : aucune page orpheline d'un projet retiré.
  if (existsSync(DOSSIER)) for (const f of readdirSync(DOSSIER)) if (f.endsWith('.html')) rmSync(`${DOSSIER}/${f}`);
  mkdirSync(DOSSIER, { recursive: true });

  const vues = new Set();
  const adresses = [];
  for (const { bills, resumes } of lots) for (const b of bills) {
    const slug = slugProjet(b);
    if (!slug || vues.has(slug)) continue;
    vues.add(slug);
    const url = `${SITE}/${DOSSIER}/${slug}`;
    const resumeHtml = resumes[b.id] ?? '';
    // Les sous-titres du résumé (h4 à h6) passent en h3 sous le h2 du projet : un moteur lit un plan
    // sans niveau sauté. Seule la copie écrite dans la page change ; commun/dq.js refait la carte.
    const resumePage = resumeHtml.replace(/<(\/?)h[4-6]\b/g, '<$1h3');
    const resume = texte(resumeHtml);
    const enrichi = lire(`${ENRICHIS}/${slug}.json`, null);
    const titreLong = enrichi?.titre || `Projet de loi no ${b.num} — ${b.title}`;
    const titreCourt = b.title.length > 60 ? `${b.title.slice(0, 57).replace(/\s+\S*$/, '')}…` : b.title;
    const titre = enrichi?.titre ? `${enrichi.titre} — DossierQuébec` : `PL ${b.num} — ${titreCourt} — DossierQuébec`;
    const base = resume || `${b.title}. Son étape à l'Assemblée nationale, expliquée en langage clair.`;
    const desc = enrichi?.description || `PL ${b.num} : ${base.length > 150 ? `${base.slice(0, 147).replace(/\s+\S*$/, '')}…` : base}`;
    const ld = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Projets de loi', item: `${SITE}/${DOSSIER}` },
        { '@type': 'ListItem', position: 3, name: `PL ${b.num}`, item: url },
      ],
    }, null, 2).replace(/</g, '\\u003c');

    let h = modele;
    const remplacer = (motif, valeur) => {
      if (!motif.test(h)) throw new Error(`build-bill-pages : ${motif} introuvable dans ${DOSSIER}.html`);
      h = h.replace(motif, valeur);
    };
    remplacer(/<title>[^<]*<\/title>/, `<title>${echapper(titre)}</title>`);
    remplacer(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${echapper(desc)}">`);
    remplacer(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);
    remplacer(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${echapper(titre)}">`);
    remplacer(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${echapper(desc)}">`);
    remplacer(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`);
    h = h.replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${echapper(titre)}">`)
      .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${echapper(desc)}">`);
    remplacer(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">\n${ld}\n</script>${faqLd(enrichi)}`);
    // Le projet, écrit dans la page. commun/dq.js remplace le contenu de #billsList au chargement,
    // puis ouvre la carte de ce projet (openBillFromQuery lit le chemin).
    const court = enbref[b.id] && enbref[b.id].fr;
    // Le titre officiel du Québec est le français : c’est celui que l’Assemblée nationale publie.
    const tete = court
      ? `<p class="sur-titre-officiel"><b>Projet de loi n° ${echapper(b.num)}</b> — ${echapper(b.title)}</p>\n`
        + `<h2><span class="enbref-tag">En bref · </span>${echapper(court)}</h2>`
      : `<h2>${echapper(titreLong)}</h2>`;
    const fiche = `<article class="bill-prerendu">
${tete}
<p>${echapper(b.note ?? '')}${b.sponsor ? ` · Parrain : ${echapper(b.sponsor)}` : ''}</p>
${resumePage}
<p><a href="${echapper(b.url)}" rel="noopener">Le projet de loi sur le site de l'Assemblée nationale</a></p>
</article>`;
    // Ses séances en commission (14 nov. 2026) : le bloc de commun/debats.js, filtré sur ce projet, sous la
    // fiche. Hors de #billsList (que commun/dq.js remplace) ; caché s'il n'y a aucune séance résumée.
    remplacer(/<div id="billsList"><\/div>/, `<div id="billsList">${fiche}</div>
<div id="debats" data-src="/data/site/debats.json" data-pl="${b.num}" data-leg="${b.legislature}" data-session="${b.introSession}" data-max="8" hidden></div>
<script type="module" src="/commun/debats.js"></script>`);
    // La fiche enrichie va AU-DESSUS de la liste, hors de #billsList que commun/dq.js remplace : le
    // visiteur et Google (après rendu) la voient. Sans elle, toutes les fiches montrent la même liste.
    if (enrichi) remplacer(/<div class="legend-strip bleed">/, `<section class="fiche-enrichie" id="fiche">
<h2>${echapper(titreLong)}</h2>
<p class="fiche-enrichie-note">Projet de loi no ${b.num} : ${echapper(b.title)}. ${echapper(b.note ?? '')}${b.sponsor ? ` · Parrain : ${echapper(b.sponsor)}` : ''}</p>${sectionsEnrichies(b, enrichi)}
<p><a href="${echapper(b.url)}" rel="noopener">Le projet de loi sur le site de l'Assemblée nationale</a></p>
</section>
<div class="legend-strip bleed">`);
    writeFileSync(`${DOSSIER}/${slug}.html`, h, 'utf8');
    adresses.push({ url, lastmod: b.lastActivity ?? null });
  }

  // Au sitemap, à la suite des pages du site (build-section-pages.js vient de l'écrire).
  const plan = readFileSync('sitemap.xml', 'utf8').replace(/\r\n/g, '\n');
  const entrees = adresses.map((a) => `  <url>\n    <loc>${a.url}</loc>\n${a.lastmod ? `    <lastmod>${a.lastmod}</lastmod>\n` : ''}    <changefreq>weekly</changefreq>\n    <priority>0.6</priority>\n  </url>`).join('\n');
  const nouveau = plan.replace(/\n<\/urlset>/, `\n${entrees}\n</urlset>`);
  if (nouveau !== plan) writeFileSync('sitemap.xml', nouveau, 'utf8');
  console.log(`✓ ${adresses.length} pages de projets de loi (/${DOSSIER}/numéro-législature-session), au sitemap${archive?.anciennes.length ? ` — dont les archives : ${archive.anciennes.map((l) => `${l}e`).join(', ')}` : ''}.`);
}
