// LES NOUVELLES LOIS, MOIS PAR MOIS — /nouvelles-lois (onglet « Loi + », nom provisoire) et le petit
// bloc de l'accueil. Martin, 14 déc. 2026 : « faire un compte rendu de ce qui a changé par mois ou année »,
// puis une seule page où l'on ajoute les mois à mesure : le plus récent en haut, toutes années confondues.
//
// data/nouvelles-lois.json est tenu À LA MAIN, à partir du texte SANCTIONNÉ (Publications du Québec) et
// de la Gazette officielle, jamais du projet tel que présenté. Une loi sanctionnée n'est pas toujours en
// vigueur : chaque loi porte ses `etapes`, une date par morceau. `date: null` attend un décret ou un
// règlement ; `auPlusTard` est une date limite. Le statut et « Depuis le / Le » se calculent ICI, à
// chaque build : une étape du 1er janvier devient vraie toute seule le 1er janvier.
import { readFileSync } from 'node:fs';

const PAGE = '/nouvelles-lois';
const OFFICIEL = 'https://www.publicationsduquebec.gouv.qc.ca/fileadmin/Fichiers_client/lois_et_reglements/LoisAnnuelles';
const MOIS = { fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
const STATUTS = {
  vert: ['En vigueur', 'In force'], jaune: ['En vigueur en partie', 'Partly in force'], gris: ['Pas encore en vigueur', 'Not yet in force'],
};
// Espaces insécables : « 62 500 $ » et « : » ne doivent pas se couper en fin de ligne sur téléphone.
const h = (x) => String(x ?? '').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/ (?=[:;»$?!])/g, '\u00a0').replace(/« /g, '«\u00a0').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const deux = (fr, en) => `<span class="fr-txt">${fr}</span><span class="en-txt" lang="en">${en}</span>`;
const date = (iso, l) => {
  const [a, m, j] = iso.split('-').map(Number);
  return l === 'fr' ? `${j === 1 ? '1er' : j} ${MOIS.fr[m - 1]} ${a}` : `${MOIS.en[m - 1]} ${j}, ${a}`;
};
const annee = (l) => l.sanction.slice(0, 4);
const num = (l) => l.slug.split('-')[0];
// Aujourd'hui à l'heure du Québec : le robot tourne sur une machine à l'heure universelle.
const aujourdhui = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date());

function quand(e, jour) {
  const dit = (l) => {
    const d = e.date && date(e.date, l);
    const debut = !e.date ? (l === 'fr' ? 'Aucune date fixée' : 'No date set')
      : e.date <= jour ? (l === 'fr' ? `Depuis le ${d}` : `Since ${d}`)
      : e.auPlusTard ? (l === 'fr' ? `Au plus tard le ${d}` : `No later than ${d}`)
      : (l === 'fr' ? `Le ${d}` : `On ${d}`);
    return `<b>${debut}</b>${e[l] ? `${l === 'fr' ? ' ' : ''}: ${h(e[l])}` : ''}`;
  };
  return `<li class="${e.date && e.date <= jour ? 'nl-fait' : 'nl-avenir'}">${deux(dit('fr'), dit('en'))}</li>`;
}
function statut(l, jour) {
  const faites = l.etapes.filter((e) => e.date && e.date <= jour).length;
  return faites === l.etapes.length ? 'vert' : faites ? 'jaune' : 'gris';
}

function carte(l, jour) {
  const s = statut(l, jour);
  const assnat = (lang) => `https://www.assnat.qc.ca/${lang}/travaux-parlementaires/projets-loi/projet-loi-${l.slug}.html`;
  const texte = l.doc
    ? deux(`<a href="${OFFICIEL}/fr/${annee(l)}/${annee(l)}${l.doc}F.PDF" target="_blank" rel="noopener">La loi officielle (PDF)</a>`,
      `<a href="${OFFICIEL}/en/${annee(l)}/${annee(l)}${l.doc}A.PDF" target="_blank" rel="noopener">The official Act (PDF)</a>`)
    : deux(`<a href="${assnat('fr')}" target="_blank" rel="noopener">La page de l’Assemblée nationale</a>`,
      `<a href="${assnat('en')}" target="_blank" rel="noopener">The National Assembly’s page</a>`);
  return `      <article class="nl-carte nl-${s}" id="pl-${l.slug}">
        <p class="nl-meta"><span class="nl-statut">${deux(...STATUTS[s])}</span>${l.prive ? `<span class="nl-prive">${deux('Un seul organisme ou lieu', 'A single organization or place')}</span>` : ''}</p>
        <h3>${deux(h(l.fr.titre), h(l.en.titre))}</h3>
        <p>${deux(h(l.fr.texte), h(l.en.texte))}</p>
        <ul class="nl-quand">${l.etapes.map((e) => quand(e, jour)).join('')}</ul>${l.texteAttendu ? `
        <p class="nl-note">${deux('Le texte final n’est pas encore publié. Ce résumé vient du projet présenté et de la page de l’Assemblée.', 'The final text has not been published yet. This summary is based on the bill as introduced and the Assembly’s page.')}</p>` : ''}
        <p class="nl-liens"><a class="nl-fiche" href="/projets-de-loi/${l.slug}">${deux(`Projet de loi n° ${num(l)} →`, `Bill ${num(l)} →`)}</a>${texte}</p>
        <p class="nl-sanction">${deux(`Sanctionnée le ${date(l.sanction, 'fr')}`, `Assented to on ${date(l.sanction, 'en')}`)}</p>
        <div class="bill-share-row nl-partage" data-partage-boite></div>
      </article>`;
}


// LES SUJETS. Les groupes sont les nôtres, faits à la main en lisant le titre de chaque
// projet sur la table : chacun est rangé d'après LA LOI QU'IL CRÉE OU MODIFIE, pas d'après
// ce qu'on devine de son intention. L'Assemblée ne publie aucun classement par sujet, alors
// la page dit que celui-ci vient de nous. Un numéro absent des listes sort sans sujet et
// garde le gris : on n'invente pas un groupe pour le remplir.
const SUJETS = {
  argent: { nums: [1, 4, 190, 192], fr: "Argent public et démocratie", en: "Public money and democracy" },
  sante: { nums: [5, 191], fr: "Santé et travail", en: "Health and work" },
  logement: { nums: [193], fr: "Logement et bâtiment", en: "Housing and buildings" },
};
function sujet(num) {
  const n = Number(num);
  for (const [cle, v] of Object.entries(SUJETS)) if (v.nums.includes(n)) return { cle, ...v };
  return null;
}

// Les résumés en langage clair vivent à part, dans data/bills-resumes-{fr,en}.json, indexés
// par id de projet, et sont déjà du HTML de liste fabriqué par nous. On les reprend tels
// quels. Pas de résumé = rien ne sort. Les deux langues passent par des <div> : un <ul>
// dans un <span> n'est pas du HTML valide.
const deuxBloc = (fr, en) => `<div class="fr-txt" lang="fr">${fr}</div><div class="en-txt" lang="en">${en}</div>`;
const RESUMES = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return {}; } };
const RES_FR = RESUMES('data/bills-resumes-fr.json'), RES_EN = RESUMES('data/bills-resumes-en.json');
function puces(id) {
  const a = String(RES_FR[id] || '').trim(), b = String(RES_EN[id] || '').trim();
  if (!a && !b) return '';
  return deuxBloc(a, b);
}

// CE QUI EST SUR LA TABLE — un dépliant FERMÉ, posé juste au-dessus du premier mois (Martin,
// 15 déc. 2026, après le Manitoba). Un projet déposé mais pas encore adopté n'a pas de mois
// de sanction : il ne peut pas vivre dans la liste par mois. Il vit au-dessus, en boîte à
// contour POINTILLÉ — le gris plein, plus bas, veut déjà dire « pas encore en vigueur », et
// deux gris identiques pour deux choses différentes sur la même page serait un piège.
// Fermé par défaut : la page sert d'abord à montrer ce qui a changé. Le bloc disparaît tout
// seul quand rien n'est sur la table.
function aLEtude(bills) {
  const liste = (bills || [])
    .filter((b) => b.status === 'encours')
    .sort((a, b) => String(a.num).localeCompare(String(b.num), 'en', { numeric: true }));
  if (!liste.length) return '';
  const n = liste.length;
  return `    <details class="nl-etude">
      <summary class="nl-etude-h">${deux(`${n} projets sur la table — rien n'a encore changé`, `${n} bills on the table — nothing has changed yet`)}</summary>
      <p class="nl-etude-note">${deux(
        "Déposés à l'Assemblée, pas encore adoptés. Les lois qui suivent, elles, sont sanctionnées.",
        'Introduced in the Assembly, not yet passed. The laws below have received Royal Assent.')}</p>
      <p class="nl-etude-note nl-etude-note2">${deux(
        'Les couleurs regroupent les projets par sujet, selon la loi que chacun crée ou modifie. Ce classement est le nôtre, pas celui de l’Assemblée.',
        'The colours group the bills by subject, based on the act each one creates or amends. This grouping is ours, not the Assembly’s.')}</p>
      <div class="nl-etude-liste">
${liste.map((b) => {
      const fiche = `/projets-de-loi/${b.num}-${b.legislature}-${b.introSession}`;
      const su = sujet(b.num);
      return `        <details class="nl-etude-carte${su ? ` th-${su.cle}` : ''}" name="nl-etude-projet">
          <summary>
            <span class="nl-etude-num">${deux(`Projet de loi ${h(b.num)}`, `Bill ${h(b.num)}`)}${
              su ? `<span class="nl-etude-sujet">${deux(h(su.fr), h(su.en))}</span>` : ''}</span>
            ${(() => {
              // « En bref » (22 déc. 2026) : la phrase claire prend la place du titre dans la
              // boîte, comme sur la carte du projet. Le titre officiel est au-dessus, en petit (23 déc. 2026).
              // Un projet sans phrase, faute de résumé, garde son titre seul : on n'invente rien
              // à partir d'un titre.
              // Le titre officiel du Québec est le FRANÇAIS. Le titleEn est une traduction du site,
              // jamais annoncée comme officielle.
              const fr = b.enBref && b.enBref.fr, en = b.enBref && b.enBref.en;
              if (!fr && !en) return `<span class="nl-etude-nom">${deux(h(b.title), h(b.titleEn || b.title))}</span>`;
              return `<span class="nl-etude-titre-off">${deux(
                    `${h(b.title)}`,
                    `${h(b.title)} <span class="sur-titre-langue">(official title, in French)</span>`)}</span>`
                + `<span class="nl-etude-nom">${deux(h(fr || b.title), h(en || b.titleEn || b.title))}</span>`;
            })()}
          </summary>
          <div class="nl-etude-corps">
            ${puces(b.id)}
            <p class="nl-etude-lien"><a href="${fiche}">${deux('Voir la fiche complète →', 'See the full page →')}</a></p>
          </div>
        </details>`;
    }).join('\n')}
      </div>
    </details>
`;
}

// Rend les deux morceaux de HTML posés par les repères <!--PRERENDU:nouvellesLois--> et
// <!--PRERENDU:nouvellesLoisAccueil--> de gabarit.html. Pas d'attribut data-prerendu : commun/dq.js
// effacerait le contenu au démarrage, alors qu'ici c'est la page elle-même.
export function nouvellesLois(bills) {
  const { lois, gazetteVerifiee } = JSON.parse(readFileSync('data/nouvelles-lois.json', 'utf8'));
  const jour = aujourdhui();
  const triees = [...lois].sort((a, b) => (a.sanction < b.sanction ? 1 : a.sanction > b.sanction ? -1 : 0));

  // Une loi sanctionnée qui n'est pas dans le fichier : on avertit, sans arrêter la chaîne du jour.
  const connues = new Set(lois.map((l) => l.slug));
  for (const b of bills) {
    const slug = `${b.num}-${b.legislature}-${b.introSession}`;
    if (/Sanctionné le 20/.test(b.note || '') && !connues.has(slug)) console.warn(`⚠ nouvelles lois : le projet de loi ${slug} (${b.note}) manque dans data/nouvelles-lois.json`);
  }

  const mois = [...new Set(triees.map((l) => l.sanction.slice(0, 7)))];
  const nom = (m, l) => MOIS[l][Number(m.slice(5)) - 1];
  const ancre = (m) => `${nom(m, 'fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')}-${m.slice(0, 4)}`;
  const maj = (x) => x[0].toUpperCase() + x.slice(1);
  const compte = { vert: 0, jaune: 0, gris: 0 };
  for (const l of triees) compte[statut(l, jour)]++;
  const page = `<p class="nl-compte">${Object.entries(compte).filter(([, n]) => n).map(([s, n]) => `<span class="nl-${s}"><b>${n}</b> ${deux(STATUTS[s][0].toLowerCase(), STATUTS[s][1].toLowerCase())}</span>`).join('')}</p>
    <nav class="nl-mois" aria-label="Mois / Months">${mois.map((m) => `<a href="#${ancre(m)}">${deux(`${maj(nom(m, 'fr'))} ${m.slice(0, 4)}`, `${nom(m, 'en')} ${m.slice(0, 4)}`)} <small>${triees.filter((l) => l.sanction.startsWith(m)).length}</small></a>`).join('')}</nav>
${aLEtude(bills)}${mois.map((m) => `    <h2 class="nl-titre" id="${ancre(m)}">${deux(`${maj(nom(m, 'fr'))} ${m.slice(0, 4)}`, `${nom(m, 'en')} ${m.slice(0, 4)}`)}</h2>
    <div class="nl-liste">
${triees.filter((l) => l.sanction.startsWith(m)).map((l) => carte(l, jour)).join('\n')}
    </div>`).join('\n')}
    <p class="regles-suite">${deux(
    `Sources : le texte sanctionné de chaque loi (Publications du Québec) et la Gazette officielle du Québec, lue jusqu’au numéro du ${date(gazetteVerifiee, 'fr')}. Les résumés sont rédigés par une IA. Le texte officiel fait toujours foi.`,
    `Sources: the assented text of each Act (Publications du Québec) and the Gazette officielle du Québec, read up to the ${date(gazetteVerifiee, 'en')} issue. Summaries are written by an AI. The official text always prevails.`)}</p>`;

  // L'accueil : ce qui vient d'entrer en vigueur et ce qui s'en vient, une ligne par loi.
  const toutes = lois.filter((l) => !l.prive).flatMap((l) => l.etapes.filter((e) => e.date && e.fr !== 'd’autres articles').map((e) => ({ l, e })));
  const unique = (liste) => { const vus = new Set(); return liste.filter(({ l }) => !vus.has(l.slug) && vus.add(l.slug)); };
  const recentes = unique(toutes.filter(({ e }) => e.date <= jour).sort((a, b) => (a.e.date < b.e.date ? 1 : a.e.date > b.e.date ? -1 : 0))).slice(0, 4);
  const avenir = unique(toutes.filter(({ e }) => e.date > jour && !e.auPlusTard).sort((a, b) => (a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : 0))).slice(0, 4);
  const ligne = ({ l, e }) => `<li><a href="${PAGE}#pl-${l.slug}"><span class="nl-date">${deux(date(e.date, 'fr'), date(e.date, 'en'))}</span><span>${deux(h(l.fr.titre), h(l.en.titre))}</span>${e.fr ? `<span class="nl-quoi">${deux(h(e.fr), h(e.en))}</span>` : ''}</a></li>`;
  const colonne = (titre, liste) => (liste.length ? `<div><h3>${titre}</h3><ul>${liste.map(ligne).join('')}</ul></div>` : '');
  const accueil = `<div class="nl-accueil">${colonne(deux('Viennent d’entrer en vigueur', 'Just came into force'), recentes)}${colonne(deux('Bientôt en vigueur', 'Coming into force soon'), avenir)}</div>`;
  return { page, accueil, total: triees.length };
}
