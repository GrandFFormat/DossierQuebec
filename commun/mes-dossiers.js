// Les projets de ville suivis, dans la section « Vos projets de ville » de /mon-dossier.
// C'était la page /mes-dossiers jusqu'au 30 sept. 2026 : Martin a fusionné les deux pages (plus
// d'abonnement à vendre, une seule adresse à retenir). /mes-dossiers redirige ici (vercel.json).
// Le compte est le même que celui de l'Assemblée (même client Supabase, même session) : la
// connexion se fait une seule fois, dans la carte « Se connecter » de Mon dossier (commun/dq.js).
// La feuille de style des villes (commun/abonnes.css) est chargée par ce module, et la section
// porte la classe .ab-page pour en recevoir les couleurs.
if (!document.querySelector('link[href="/commun/abonnes.css"]')) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/commun/abonnes.css';
  document.head.appendChild(css);
}
import { client, VILLES, VILLES_PROJETS, VILLES_EN, VILLES_ATTENDUES, avisConsultation, marquerConsultation, echapper, dateFr, session, envoyerLien, chargerSuivis, suivre, limiteSuivis, nePlusSuivre, chargerDetail, rendreDetail, rendreDemande, demanderDetail, mesurer, formulaireMessage, dernierVolet, memoriserVolet, EN, tr } from '/commun/abonnes-client.js';
import { boiteInfolettre, formulaireInfolettre } from '/commun/infolettre.js';
const pl = (n, sing, plur) => (n > 1 ? plur : sing);
import { libelleEn, themeEn } from '/quebec/assets/libelles-en.js';

// La ville d'où l'on arrive. Le site provincial réécrit « dernier volet » à chaque chargement, et
// cette page est une des siennes : la mémoire dit toujours « assemblee ». L'adresse, elle, ne ment
// pas — on la croit, et on la retient pour la suite de la visite.
const villeDArrivee = (() => {
  const v = new URLSearchParams(location.search).get('ville');
  if (!v || !Object.hasOwn(VILLES, v)) return null;
  memoriserVolet(v);
  return v;
})();
// Libellés de la Ville (instances, sujets) et résumés IA en anglais quand l'anglais est choisi.
const lib = (texte) => (EN ? libelleEn(texte) : texte);
const libTheme = (cle, libelle) => (EN ? themeEn(cle, libelle) : libelle);
const libInstances = (liste) => liste.map(lib).join(' · ');
let traductionsEn = null;
const chargerTraductionsEn = () => {
  traductionsEn ??= EN
    ? Promise.all(VILLES_EN.map((v) => fetch(`/${v}/data/resumes-en.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)))
      .then((fichiers) => ({
        // Québec indexe ses résumés par nom de fichier PDF, Montréal par numéro de résolution ou
        // par numéro de dossier : les deux vivent dans la même table, les clés ne se croisent pas.
        resumes: Object.assign({}, ...fichiers.map((f) => f?.traductions ?? {})),
        // L'objet d'une décision, traduit (Montréal) : la ligne qu'on lit dans un projet.
        objets: Object.assign({}, ...fichiers.map((f) => f?.objets ?? {})),
      }))
    : Promise.resolve({ resumes: {}, objets: {} });
  return traductionsEn;
};
// Les sujets suivables en anglais (titre, description, récapitulatif) : un fichier par ville,
// écrit par <volet>/scrapers/projets-en.js. Sans lui, le sujet reste en français.
const projetsEn = new Map();
const chargerProjetsEn = (ville) => {
  if (!EN) return Promise.resolve({});
  if (!projetsEn.has(ville)) {
    projetsEn.set(ville, fetch(`/${ville}/data/projets/en.json`).then((r) => (r.ok ? r.json() : null)).then((f) => f?.projets ?? {}).catch(() => ({})));
  }
  return projetsEn.get(ville);
};
// Remplace les puces françaises par les anglaises, en gardant les françaises pour la recherche de
// mots-clés et d'organismes (les décisions sont en français) : pucesFr.
const enAnglais = async (dossiers) => {
  if (!EN || !dossiers?.length) return dossiers;
  const { resumes, objets } = await chargerTraductionsEn();
  for (const d of dossiers) {
    if (d.pucesFr) continue;
    // Québec : la clé est le nom du PDF. Montréal : le numéro de résolution, ou le numéro de
    // dossier quand le résumé vient du sommaire décisionnel.
    const x = resumes[/\/([\w-]+\.pdf)$/i.exec(d.pdf ?? '')?.[1]] ?? resumes[d.numero] ?? resumes[d.dossier];
    const objetEn = objets[d.numero]?.en ?? null;
    if (!x && !objetEn) continue;
    d.pucesFr = d.puces ?? [];
    if (objetEn) {
      d.objetFr = d.objet;
      d.objet = objetEn;
    }
    if (x) {
      d.puces = x.puces;
      if (d.montant && x.montantPrincipal) d.montant = x.montantPrincipal;
    }
    if ('phrase' in d) d.phrase = x?.puces?.[0] ?? objetEn ?? d.phrase;
  }
  return dossiers;
};

const $ = (s) => document.querySelector(s);

// Les boîtes dépliantes (mots-clés, organismes, export, agenda) ne chargent leurs gros fichiers
// qu'à leur première ouverture : dossiers.json (2,4 Mo pour Québec, et il grossit jusqu'en
// décembre), recentes.json, les résumés anglais. Fermées, elles ne coûtent qu'une requête
// Supabase. Une boîte restée ouverte d'un rendu à l'autre se remplit tout de suite.
const aLOuverture = (details, remplir) => {
  const lancer = () => remplir().catch((e) => console.error('ouverture :', e));
  if (details.open) return lancer();
  details.addEventListener('toggle', () => { if (details.open) lancer(); }, { once: true });
};
// Ouvrir ou refermer un dossier suivi ramène son en-tête à l'écran, peu importe où on était rendu
// dans la page (Martin, 30 oct. 2026) : refermer un long dossier laissait loin plus bas.
document.addEventListener('toggle', (e) => {
  if (!e.target.matches?.('details.ab-dossier')) return;
  const tete = e.target.querySelector('summary');
  const haut = tete.getBoundingClientRect().top;
  if (haut < 0 || haut > innerHeight) tete.scrollIntoView({ block: 'start' });
}, true);
const CHARGEMENT = () => `<p class="ab-note">${tr('Chargement…', 'Loading…')}</p>`;

// Les projets de chaque volet, préparés pour cette page (quebec/scripts/projets-publics.js) :
// l'index de la ville (quelques Ko) pour les en-têtes et les suggestions, et le fichier d'un
// projet seulement quand on l'ouvre. Jamais toutes les décisions d'une ville : avec quinze
// villes, ce serait des mégaoctets à chaque visite. Chargés une seule fois.
const cache = new Map();
const jeu = (ville, nom) => {
  const k = `${ville}/${nom}`;
  if (!cache.has(k)) cache.set(k, fetch(`/${ville}/data/projets/${nom}.json`).then((r) => (r.ok ? r.json() : null)).then(async (f) => {
    if (f?.dossiers) await enAnglais(f.dossiers);
    if (EN && f) await projetEnAnglais(ville, f);
    return f;
  }).catch(() => null));
  return cache.get(k);
};
// Le titre, la description et le récapitulatif d'un sujet, en anglais (data/projets/en.json).
// Les numéros de résolution restent ceux du fichier français : ils ne se traduisent pas.
async function projetEnAnglais(ville, fichier) {
  const tous = await chargerProjetsEn(ville);
  // Le fichier d'un sujet (avec `cle`), ou l'index de la ville (avec `projets`).
  if (fichier.cle) {
    const en = tous[fichier.cle];
    if (!en) return;
    fichier.titre = en.titre ?? fichier.titre;
    fichier.description = en.description ?? fichier.description;
    if (fichier.recap && en.recap !== null) {
      fichier.recap.enBref = en.enBref ?? fichier.recap.enBref;
      fichier.recap.source = en.source ?? fichier.recap.source;
      (fichier.recap.etapes ?? []).forEach((e, i) => Object.assign(e, en.etapes?.[i] ? { periode: en.etapes[i].periode, titre: en.etapes[i].titre, texte: en.etapes[i].texte } : {}));
      (fichier.recap.aSurveiller ?? []).forEach((e, i) => { if (en.aSurveiller?.[i]) e.texte = en.aSurveiller[i].texte; });
    }
    return;
  }
  for (const [cle, p] of Object.entries(fichier.projets ?? {})) {
    const en = tous[cle];
    if (!en) continue;
    p.titre = en.titre ?? p.titre;
    p.description = en.description ?? p.description;
    if (p.enBref) p.enBref = en.enBref ?? p.enBref;
  }
}

const indexVille = (ville) => jeu(ville, 'index');
const fichierProjet = (ville, cle) => (/^[\w-]{1,60}$/.test(cle) ? jeu(ville, cle) : Promise.resolve(null));

function connexion() {
  $('#compte').innerHTML = '';
  // Sans connexion : le formulaire public (courriel + choix de chaque ville), en haut de Mon dossier (14 nov. 2026).
  formulaireInfolettre($('#infolettre')).catch((e) => console.error('courriels :', e));
  motsCles(null, false);
  organismesSuivis(null, false);
  // La connexion se fait une seule fois, dans la carte « Se connecter » de Mon dossier, plus haut.
  // Tous les projets de ville, pour tout le monde (Martin, 14 nov. 2026) : on les lit un à un ; le
  // bouton « Suivre » demande de se connecter.
  $('#liste').innerHTML = '';
  const titre = document.getElementById('mdVillesTitre');
  if (titre) titre.textContent = tr('Les projets de ville', 'City projects');
  pourquoi({ connecte: false });
  suggestions(null, new Set());
  ecrire(null);
}

// ---------- le compte gratuit ----------
// Ce que le compte donne, montré à qui n'est pas connecté. (Il y avait à côté l'abonnement payant,
// retiré le 27 sept. 2026 avec tout ce qu'il vendait : alertes, mots-clés, organismes, agenda, export.)
const AVANTAGES_COMPTE = EN
  ? `<ul>
      <li><strong>Follow 3 things in all</strong> — city projects, in any city, right here; bills at the Assembly, in <a class="ab-lien" href="/mon-dossier">My file</a>.</li>
      <li><strong>“Where the project stands”</strong>: the recap, the timeline, decisions by month and what is still awaiting a decision.</li>
      <li><strong>Every city covered</strong>, with the same account.</li>
      <li><strong>Write to us</strong> and <strong>report an error</strong> on an item.</li>
    </ul>
    <p class="ab-note" style="margin:0">No password: a sign-in link by email.</p>`
  : `<ul>
      <li><strong>Suivre 3 choses en tout</strong> — des projets de ville, dans la ville de votre choix, ici même ; des projets de loi de l'Assemblée, dans <a class="ab-lien" href="/mon-dossier">Mon dossier</a>.</li>
      <li><strong>« Où en est le projet »</strong> : le récapitulatif, la ligne du temps, les décisions par mois et ce qui attend encore une décision.</li>
      <li><strong>Toutes les villes couvertes</strong>, avec le même compte.</li>
      <li><strong>Nous écrire</strong> et <strong>signaler une erreur</strong> sur une fiche.</li>
    </ul>
    <p class="ab-note" style="margin:0">Sans mot de passe : un lien de connexion par courriel.</p>`;

function pourquoi() { $('#pourquoi').innerHTML = ''; return;
  // (Mon dossier présente déjà le compte gratuit, plus haut.)
}
function pourquoiAncien({ connecte }) {
  $('#pourquoi').innerHTML = connecte ? '' : `<section class="ab-carte">
      <h2 style="margin-top:0">${tr('Avec un compte gratuit', 'With a free account')}</h2>
      ${AVANTAGES_COMPTE}
    </section>`;
}

// ---------- mots-clés des alertes ----------
// Sa propre boîte. Table alertes_mots_cles (scripts/supabase-schema-mots-cles.sql). À côté de chaque mot : combien
// de décisions récentes le contiennent (/<ville>/data/recentes.json), pour aider à le choisir —
// même recherche que le serveur (api/alertes-projets.js, contientMot).
const normaliserTexte = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ');
const contientMot = (d, mot) => {
  const m = normaliserTexte(mot).trim();
  if (m.length < 2) return false;
  return new RegExp(`(^|[^a-z0-9])${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(normaliserTexte([d.objet, ...(d.pucesFr ?? d.puces ?? [])].join(' ')));
};
let recentesToutes = null;
const chargerRecentes = async () => {
  recentesToutes ??= Promise.all(VILLES_PROJETS.map((v) => fetch(`/${v}/data/recentes.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)))
    .then((fichiers) => ({ dossiers: fichiers.flatMap((f) => f?.dossiers ?? []), depuis: fichiers.map((f) => f?.depuis).filter(Boolean).sort()[0] ?? null }));
  return recentesToutes;
};

// Deux listes depuis le 21 sept. 2026 (Martin : « les mots-clés de ville et DQ ne seront
// probablement pas la même chose ») : colonne `portee` (scripts/supabase-schema-mots-cles-portee.sql).
// Lue avec select('*') : avant ce script, la colonne manque, tout mot est un mot de ville, et la
// boîte de l'Assemblée reste cachée.
const porteeDe = (m) => m.portee ?? 'villes';

// UN SEUL quota pour tout ce qu'on suit : 3 en tout (10 avec l'abonnement payant, retiré le
// 27 sept. 2026). C'est la base qui tranche (trigger Postgres) ; l'écran ne fait que l'annoncer.
// `sur` à null veut dire « je n'ai pas pu compter » : on laisse alors la base refuser.
let quota = { total: 0, sur: null };
const quotaPlein = () => quota.sur != null && quota.total >= quota.sur;
async function majQuota() {
  // Les mots-clés ne comptent plus depuis le 21 oct. 2026 (scripts/supabase-alertes-retour.sql,
  // suivis_total) : ceux de l'Assemblée sont un outil de l'abonnement, avec leur propre plafond.
  // Abonné·e : aucune limite (Martin, 4 nov. 2026 ; scripts/supabase-suivis-illimites-abonnes.sql).
  const uid = (await client.auth.getUser())?.data?.user?.id;
  const [dossiers, organismes, abonne] = await Promise.all([
    client.from('dossiers_suivis').select('id'),
    client.from('organismes_suivis').select('id'),
    uid ? client.rpc('est_abonne', { uid }) : Promise.resolve({ data: false }),
  ]);
  quota = dossiers.error || organismes.error
    ? { total: 0, sur: null }
    : { total: (dossiers.data?.length ?? 0) + (organismes.data?.length ?? 0), sur: abonne?.data === true ? null : 3 };
}
// La même phrase partout : ce qui est plein, et quoi retirer pour faire de la place.
const phraseQuota = (n) => tr(
  `Vos ${n} suivis sont utilisés. Retirez un projet, un organisme ou un projet de loi pour en ajouter un autre.`,
  `All ${n} of your follows are used. Remove a project, an organization or a bill to add another.`);
const phrasePlein = () => phraseQuota(quota.sur);
// Le déclencheur dit « limite de N suivis atteinte ». On reprend son chiffre ; sinon, la phrase
// générale.
const messageLimite = (erreur, ancien) => {
  const m = /limite de (\d+) suivis/.exec(erreur?.message ?? '');
  return m ? phraseQuota(m[1]) : ancien;
};

// Les mots-clés et organismes d'avant le retrait de l'abonnement occupent encore une place dans
// le quota commun. Sans cette carte, plus aucun bouton pour les retirer, et la personne restait
// bloquée (« 5 suivis sur 3 ») sans pouvoir suivre quoi que ce soit d'autre.
function carteDormante(zone, { titre, phrase, elements, table }) {
  if (!elements.length) { zone.innerHTML = ''; return; }
  zone.innerHTML = `<div class="ab-carte">
    <h2 style="margin-top:0">${titre} <span class="ab-etiquette">${elements.length}</span></h2>
    <p class="ab-note">${phrase}</p>
    <ul class="ab-mots-liste">${elements.map((e) => `<li class="ab-mot"><span class="ab-mot-texte">${echapper(e.nom)}</span><button type="button" class="ab-mot-retirer" data-dormant="${echapper(e.id)}" aria-label="${tr('Retirer', 'Remove')} ${echapper(e.nom)}">×</button></li>`).join('')}</ul>
    <p class="ab-note ab-dormant-etat" aria-live="polite"></p>
  </div>`;
  if (zone.dataset.dormantPret === '1') return;   // un seul écouteur, même si la carte est redessinée
  zone.dataset.dormantPret = '1';
  zone.addEventListener('click', async (e) => {
    const bouton = e.target.closest('[data-dormant]');
    if (!bouton) return;
    bouton.disabled = true;
    const etat = zone.querySelector('.ab-dormant-etat');
    const { error: erreur } = await client.from(table).delete().eq('id', bouton.dataset.dormant);
    if (erreur) { bouton.disabled = false; etat.textContent = tr('Impossible de le retirer. Réessayez.', "Couldn't remove it. Try again."); return; }
    bouton.closest('li').remove();
    // Les mots-clés ne comptent plus dans les suivis (21 oct. 2026) ; les organismes, oui.
    if (table === 'alertes_mots_cles') etat.textContent = tr('Retiré.', 'Removed.');
    else {
      quota.total -= 1;
      etat.textContent = tr('Retiré : une place de plus pour suivre un projet.', 'Removed: one more slot to follow a project.');
    }
    if (!zone.querySelector('[data-dormant]')) zone.innerHTML = '';
  });
}

// Les mots-clés de ville d'avant le 27 sept. 2026 : ils ne déclenchent plus rien et, depuis le
// 21 oct. 2026, ne comptent plus dans les suivis. On les montre pour qu'on puisse les retirer. Les
// mots de l'Assemblée (alertes sur mesure des abonnés) se gèrent plus haut, dans Mon dossier.
async function motsCles(s) {
  const zone = $('#mots');
  if (!s) { zone.innerHTML = ''; return; }
  const { data: tous, error } = await client.from('alertes_mots_cles').select('*').order('created_at');
  if (error) { zone.innerHTML = ''; return; } // table absente
  carteDormante(zone, {
    titre: tr('Anciens mots-clés de ville', 'Former city keywords'),
    phrase: tr('Les alertes par mot-clé sur les décisions des villes ont été retirées : ces mots-clés ne servent plus. Vous pouvez les retirer.', 'Keyword alerts on city decisions have been removed: these keywords no longer do anything. You can remove them.'),
    elements: (tous ?? []).filter((m) => porteeDe(m) !== 'assemblee').map((m) => ({ id: m.id, nom: m.mot })),
    table: 'alertes_mots_cles',
  });
}

// Les organismes suivis d'avant le 27 sept. 2026 : même traitement que les anciens mots-clés.
async function organismesSuivis(s) {
  const zone = $('#organismes');
  if (!s) { zone.innerHTML = ''; return; }
  const { data, error } = await client.from('organismes_suivis').select('id, nom').order('created_at');
  if (error) { zone.innerHTML = ''; return; } // table absente
  carteDormante(zone, {
    titre: tr('Anciens organismes suivis', 'Former followed organizations'),
    phrase: tr("Le suivi d'organismes a été retiré : ces noms ne servent plus, mais ils occupent une place dans vos suivis. Retirez-les pour suivre un projet à la place.", 'Following organizations has been removed: these names no longer do anything, but they still take up your follows. Remove them to follow a project instead.'),
    elements: data ?? [],
    table: 'organismes_suivis',
  });
}

// ---------- nous écrire ----------
// Redessiné seulement si le compte change : suivre un projet ne doit pas effacer un message en cours.
function ecrire(s) {
  const zone = $('#ecrire');
  const pour = s?.user.email ?? '';
  if (zone.dataset.pour === pour && zone.innerHTML) return;
  zone.dataset.pour = pour;
  zone.innerHTML = `<section class="ab-carte mdr-ecrire">
    <h2 style="margin-top:0">${tr('Nous écrire', 'Write to us')}</h2>
    <p class="ab-chapeau" style="margin-bottom:12px">${tr("Une idée pour le site, un problème, une erreur dans une donnée ? Chaque message est lu. Pour une erreur dans une décision, le plus simple est le lien « Signaler une erreur » au bas de sa fiche : le numéro s'y ajoute tout seul.", 'An idea for the site, a problem, an error in the data? Every message is read, in English or French. For an error in a decision, the easiest is the “Report an error” link at the bottom of its item: the number is added automatically.')}</p>
    ${s ? '<div class="ab-message-boite"></div>' : `<p class="ab-note">${tr('Connectez-vous plus haut pour nous écrire.', 'Sign in above to write to us.')}</p>`}
  </section>`;
  if (s) formulaireMessage(zone.querySelector('.ab-message-boite'), s);
}

// Arriver sur « Nous écrire » depuis une autre page (/mes-dossiers#ecrire) : le formulaire est
// en bas, et tout ce qui est au-dessus (connexion, projets suivis, suggestions) se charge après
// coup — le navigateur a déjà défilé vers une section vide, puis le contenu la repousse hors de
// l'écran. On la garde en vue tant que la page se construit, sauf si la personne fait défiler
// elle-même.
function garderEnVue(id) {
  const cible = typeof id === 'string' ? document.getElementById(id) : id;
  if (!cible) return;
  const suivre = () => cible.scrollIntoView({ block: 'start' });
  // Le cadre qui grandit sous nos pieds : <main> dans les volets, le corps de la page sur
  // /mon-dossier, qui n'en a pas. Sans ce repli, l'observateur levait une erreur et le reste du
  // module ne tournait plus du tout.
  const cadre = document.querySelector('main') ?? document.body;
  const observateur = new ResizeObserver(suivre);
  observateur.observe(cadre);
  const arreter = () => observateur.disconnect();
  for (const evenement of ['wheel', 'touchstart', 'keydown', 'mousedown']) addEventListener(evenement, arreter, { once: true, passive: true });
  setTimeout(arreter, 5000);
}
if (location.hash === '#ecrire') garderEnVue('ecrire');
// Arriver d'un volet (/mon-dossier?ville=montreal#villes) : la section des villes est en bas de
// la page de l’Assemblée et se remplit après coup, comme « Nous écrire ».
if (location.hash === '#villes') garderEnVue('villes');
// Un lien vers #suggestions : la boîte des projets à suivre, ouverte (voir suggestions).
if (location.hash === '#suggestions') garderEnVue('suggestions');
// Déjà sur la page : le lien « Nous écrire » change seulement l'ancre.
addEventListener('hashchange', () => { if (location.hash === '#ecrire') document.getElementById('ecrire')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });


// ---------- projets à suivre, par ville ----------
// Une couleur par ville, la même partout où la ville a sa boîte ; une ville à venir prend la suivante.
const COULEURS_VILLES = { quebec: '#2563EB', levis: '#0B8A4B', montreal: '#DC2626', longueuil: '#7C3AED', laval: '#0F766E' };
const PALETTE_VILLES = ['#EA580C', '#DB2777', '#0891B2', '#B7791F'];
const couleurVille = (ville, i) => COULEURS_VILLES[ville] ?? PALETTE_VILLES[i % PALETTE_VILLES.length];

async function suggestions(s, suivisIds) {
  const blocs = [];
  const index = await Promise.all(VILLES_PROJETS.map(async (ville) => [ville, await indexVille(ville)]));
  for (const [ville, idx] of index) {
    const projets = Object.entries(idx?.projets ?? {}).filter(([cle, p]) => p.decisions > 0 && !suivisIds.has(`${ville}|projet:${cle}`));
    if (!projets.length) continue;
    const cartes = projets
      .sort((a, b) => b[1].decisions - a[1].decisions)
      .map(([cle, p]) => {
        // Le récapitulatif du projet dit mieux de quoi il s'agit que sa dernière décision.
        const phrase = p.enBref ?? p.plusRecent ?? '';
        return `<details class="ab-carte ab-dossier vp-sugg" data-ville="${echapper(ville)}" data-dossier="projet:${echapper(cle)}">
          <summary>
            <h3 class="vp-titre">${echapper(p.titre)}</h3>
            <ul class="vp-chiffres">
              <li>${nbDecisions(p.decisions, p.annee)}</li>
              ${p.derniere ? `<li>${tr('Dernière :', 'Latest:')} <strong>${dateCourte(p.derniere)}</strong></li>` : ''}
              ${p.description ? `<li class="vp-desc">${echapper(p.description)}</li>` : ''}
            </ul>
            ${phrase ? `<p class="vp-phrase">${echapper(phrase.length > 220 ? phrase.slice(0, 219) + '…' : phrase)}</p>` : ''}
            ${actionsCarte({ suivre: { ville, cle, titre: p.titre }, partage: { ville, cle, titre: p.titre } })}
          </summary>
          <div class="ab-dossier-corps"></div>
        </details>`;
      })
      .join('');
    // La ville peut expliquer, en tête de ses projets, ce qui leur manque et pourquoi
    // (data/projets/index.json, champ `legende`). Sans cette phrase, on croit que ses
    // projets sont plus pauvres que ceux des autres villes, alors qu'il manque un document.
    blocs.push({ ville, nombre: projets.length, cartes, legende: idx?.legende ?? null });
  }
  // Le titre toujours visible, puis une ville par menu dépliant, avec son nombre de projets.
  // Fermés au départ ; pour qui ne suit encore rien, la ville du dernier volet visité (ou la
  // première) est ouverte, puisque c'est là qu'on choisit son premier projet. Chaque ville garde
  // son état quand la page se redessine.
  const boiteAvant = $('#suggestions details.ab-suggestions');
  // La ville reçue dans l’adresse s’ouvre toujours, même pour qui suit déjà des projets : c’est
  // elle qu’on est venu voir.
  const connecte = Boolean(s);
  const aOuvrir = blocs.some((b) => b.ville === villeDArrivee)
    ? villeDArrivee
    : suivisIds.size ? null : (blocs.find((b) => b.ville === dernierVolet()) ?? blocs[0])?.ville;
  const total = blocs.reduce((n, b) => n + b.nombre, 0);
  // La même boîte que les autres (Export, Agenda…) ; dedans, une ville par menu dépliant.
  $('#suggestions').innerHTML = blocs.length
    ? `<details class="ab-carte ab-pliable ab-suggestions${connecte ? '' : ' vp-public'}"${(!connecte || (boiteAvant ? boiteAvant.open : (!suivisIds.size || villeDArrivee || location.hash === '#suggestions'))) ? ' open' : ''}>
       <summary class="vp-ajouter"><span class="vp-ajouter-ferme">+ ${tr('Ajouter un projet', 'Add a project')}</span><span class="vp-ajouter-ouvert">× ${tr('Fermer le catalogue', 'Close the catalogue')}</span></summary>
       <div class="ab-pliable-corps">
       <h3 class="vp-cat-titre">${connecte ? tr('Des projets à suivre', 'Projects to follow') : tr('Tous les projets de ville', 'All city projects')} <span class="vp-compte">${total}</span></h3>
       <p class="ab-chapeau">${tr('Les grands dossiers de chaque ville, qui reviennent de séance en séance. Ouvrez un projet pour le lire ; suivez-le pour recevoir ses nouvelles dans le compte rendu du mois de sa ville', "Each city's major files, which come back meeting after meeting. Open a project to read it; follow it to get its news in its city's monthly roundup, and keep track of all its decisions. (Project descriptions and recaps are in French for now.)")}</p>
       ${blocs.map((b, i) => [b, i]).sort(([a], [c]) => (c.ville === aOuvrir) - (a.ville === aOuvrir)).map(([b, i]) => `<section class="vp-ville" data-ville="${echapper(b.ville)}" style="--ville:${couleurVille(b.ville, i)}">
         <h4 class="vp-ville-titre">${echapper(VILLES[b.ville])} <span>${b.nombre} ${tr(pl(b.nombre, 'projet', 'projets'), pl(b.nombre, 'project', 'projects'))}</span></h4>
         ${b.legende?.texte ? `<p class="ab-note ab-legende-ville">${echapper(tr(b.legende.texte, b.legende.texteEn ?? b.legende.texte))}</p>` : ''}<div class="vp-grille">${b.cartes}</div>
       </section>`).join('')}
       </div>
     </details>`
    : '';
}

async function inscrireAuMois(s, ville, titre) {
  const note = document.getElementById('vpNote');
  const r = await fetch('/api/infolettre?action=preferences', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}` },
    body: JSON.stringify({ choix: [{ ville, type: 'mensuel', langue: EN && ville === 'montreal' ? 'en' : 'fr', actif: true }] }),
  }).catch(() => null);
  if (!note) return;
  note.textContent = r?.ok
    ? tr(`« ${titre} » est suivi. Ses nouvelles arriveront dans le compte rendu du mois de ${VILLES[ville] ?? ville}.`, `“${titre}” is followed. Its news will come in the ${VILLES[ville] ?? ville} monthly roundup.`)
    : tr(`« ${titre} » est suivi.`, `“${titre}” is followed.`);
  note.hidden = false;
}
const estProjet = (id) => id.startsWith('projet:');

// « 1 décision en 2026 », « 128 décisions en 2026 » ; une date sans l'année (« 28 oct. »).
const nbDecisions = (n, annee) => tr(`${n} ${pl(n, 'décision', 'décisions')} en ${annee}`, `${n} ${pl(n, 'decision', 'decisions')} in ${annee}`);
const dateCourte = (d) => dateFr(d).replace(/,? \d{4}$/, '');
// Le bas d'une carte suivie : le bouton qui déplie l'historique, et « Ne plus suivre », discret.
const boutonSuivre = ({ ville, cle, titre }) => `<button type="button" class="ab-bouton vp-suivre" data-action="suivre-projet" data-ville="${echapper(ville)}" data-cle="${echapper(cle)}" data-titre="${echapper(titre)}">+ ${tr('Suivre', 'Follow')}</button>`;
// Partager un projet (Martin, 3 déc. 2026) : un lien qui rouvre ce projet dans Mon dossier.
const lienProjet = (ville, cle) => `${location.origin}/mon-dossier?ville=${encodeURIComponent(ville)}&projet=${encodeURIComponent(cle)}`;
const boutonPartager = ({ ville, cle, titre }) => `<button type="button" class="vp-partager" data-action="partager-projet" data-ville="${echapper(ville)}" data-cle="${echapper(cle)}" data-titre="${echapper(titre)}">↗ ${tr('Partager', 'Share')}</button>`;
const actionsCarte = ({ suivre = null, partage = null } = {}) => `<div class="vp-actions">
          <span class="vp-voir" aria-hidden="true"><span class="vp-voir-ferme">${tr('Voir les décisions', 'See the decisions')} ▾</span><span class="vp-voir-ouvert">${tr('Masquer les décisions', 'Hide the decisions')} ▴</span></span>
          ${suivre ? boutonSuivre(suivre) : `<button type="button" class="ab-lien-bouton vp-retirer" data-action="retirer">${tr('Ne plus suivre', 'Unfollow')}</button>`}
          ${partage ? boutonPartager(partage) : ''}
        </div>`;
// L'en-tête d'un dossier ou d'un projet : ce qu'on voit replié. Le reste se charge à l'ouverture.
async function entete(suivi) {
  const attributs = `class="ab-carte ab-dossier" name="dossiers" data-ville="${echapper(suivi.ville)}" data-dossier="${echapper(suivi.dossier_id)}"`;
  if (estProjet(suivi.dossier_id)) {
    const cle = suivi.dossier_id.slice(7);
    const p = (await indexVille(suivi.ville))?.projets?.[cle];
    return `<details ${attributs}>
      <summary>
        <h3 class="vp-titre">${echapper(p?.titre ?? suivi.objet ?? cle)}</h3>
        <ul class="vp-chiffres">
          ${p ? `<li>${nbDecisions(p.decisions, p.annee)}</li>` : ''}
          ${p?.derniere ? `<li>${tr('Dernière :', 'Latest:')} <strong>${dateCourte(p.derniere)}</strong></li>` : ''}
          <li>${tr('Suivi depuis le', 'Followed since')} <strong>${dateCourte(suivi.created_at)}</strong></li>
        </ul>
        ${actionsCarte({ partage: { ville: suivi.ville, cle, titre: p?.titre ?? suivi.objet ?? cle } })}
      </summary>
      <div class="ab-dossier-corps"></div>
    </details>`;
  }
  // Une décision seule, suivie avant l'arrivée des projets : ce qui a été enregistré au moment du suivi suffit.
  const numero = suivi.numero || '';
  return `<details ${attributs} data-numero="${echapper(numero)}">
    <summary>
      <h3 class="vp-titre">${echapper(suivi.objet ?? suivi.dossier_id)}</h3>
      <ul class="vp-chiffres">
        ${numero ? `<li>${tr('Décision', 'Decision')} <strong>${echapper(numero)}</strong></li>` : ''}
        <li>${tr('Suivi depuis le', 'Followed since')} <strong>${dateCourte(suivi.created_at)}</strong></li>
      </ul>
      ${actionsCarte()}
    </summary>
    <div class="ab-dossier-corps"></div>
  </details>`;
}

// Un projet ouvert, du plus lisible au plus détaillé : les chiffres, « Où en est le projet »
// (rédigé par IA et vérifié, voir quebec/scrapers/recaps-projets.js), l'activité par mois et
// par thème, ce qui attend une décision, puis toutes les décisions, repliées.
const MOIS_COURTS = EN ? ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'] : ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juill.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS_ETIQUETTES = EN ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : ['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'aoû', 'sep', 'oct', 'nov', 'déc'];
// Un numéro de décision se déplie sur place, sous son paragraphe : on ne quitte pas la page.
// Décision finale ou en cours (statut calculé au rafraîchissement). Perdue lors de la fusion de Mon
// dossier et Mes dossiers (30 sept. 2026) : son absence bloquait l'ouverture des projets suivis
// sur « Chargement… » (remise le 29 oct. 2026).
function pastilleStatut(d) {
  if (!d?.statutDossier) return '';
  if (d.statutDossier === 'termine') return `<span class="ab-etiquette">${tr('Décision finale', 'Final decision')}${d.etapeFinale ? ` — ${echapper(lib(d.etapeFinale))}` : ''}</span>`;
  return `<span class="ab-etiquette ab-en-cours">${tr('En cours', 'In progress')}${d.etapeFinale ? ` — ${tr('décision attendue :', 'decision expected:')} ${echapper(lib(d.etapeFinale))}` : ''}${d.echeance ? `, ${tr('date cible', 'target date')} ${dateFr(d.echeance)}` : ''}</span>`;
}
const refNumero = (n) => `<button type="button" class="ab-ref" data-action="ref" data-numero="${echapper(n)}" aria-expanded="false">${echapper(n)}<span aria-hidden="true">▾</span></button>`;

async function basculerRef(bouton) {
  const li = bouton.closest('li');
  const { ville, dossier } = bouton.closest('details.ab-dossier').dataset;
  const etaitOuvert = bouton.getAttribute('aria-expanded') === 'true';
  // Une seule décision dépliée à la fois, dans toute la page.
  for (const b of document.querySelectorAll('[data-action="ref"][aria-expanded="true"]')) b.setAttribute('aria-expanded', 'false');
  for (const p of document.querySelectorAll('.ab-ref-panneau')) p.remove();
  if (etaitOuvert) return;
  bouton.setAttribute('aria-expanded', 'true');

  const projet = await fichierProjet(ville, dossier.slice(7));
  const numero = bouton.dataset.numero;
  // Le dossier entier : le sommaire et toutes ses résolutions, même si c'est une résolution qui est citée.
  const principal = (projet?.dossiers ?? []).find((d) => d.numeros.includes(numero));
  const panneau = document.createElement('div');
  panneau.className = 'ab-ref-panneau';
  if (!principal) {
    panneau.innerHTML = `<p class="ab-note">${echapper(numero)} ${tr("n'est plus dans les décisions de l'année de ce projet.", "is no longer among this project's decisions for the year.")}</p>`;
  } else {
    panneau.innerHTML = `<div class="ab-meta"><strong>${echapper(principal.numero ?? numero)}</strong><span>${dateFr(principal.date)}</span>${pastilleStatut(principal)}</div>
      ${principal.puces.length
        ? `<ul>${principal.puces.map((p) => `<li>${echapper(p)}</li>`).join('')}</ul><p class="ab-note">${tr('Résumé généré par IA. Le document officiel fait foi.', 'AI-generated summary. The official document (in French) prevails.')}</p>`
        : `<p>${echapper(principal.objet ?? '')}</p>`}
      ${principal.resolutions.length
        ? `<div class="ab-ref-sous">${tr('Parcours', 'Path')}</div><ol class="ab-parcours">${principal.resolutions.map((d) => `<li>${echapper(lib(d.instance))}, ${dateFr(d.date)}${d.numero ? ` — ${echapper(d.numero)}` : ''}${d.resultat ? ` · ${echapper(lib(d.resultat))}` : ''}</li>`).join('')}</ol>`
        : ''}
      <div class="ab-liens">
        ${principal.pdf ? `<a href="${echapper(principal.pdf)}" target="_blank" rel="noopener">${tr('Document officiel (PDF) ↗', 'Official document (PDF, in French) ↗')}</a>` : ''}
        <a href="/${echapper(ville)}/decisions-de-la-ville-de-${echapper(ville)}?q=${encodeURIComponent(principal.numero ?? numero)}">${tr('Voir dans le volet', 'See in the city section:')} ${echapper(VILLES[ville] ?? '')}</a>
      </div>`;
  }
  // Le clic a pu se refermer entre-temps (double clic rapide).
  if (bouton.getAttribute('aria-expanded') !== 'true' || document.querySelector('.ab-ref-panneau')) return;
  li.append(panneau);
  // Si la décision fermée était plus haut, la page remonte : on garde le numéro cliqué en vue.
  bouton.scrollIntoView({ block: 'nearest' });
  mesurer('deplier_decision_projet', { ville });
}

// Un projet sans « Où en est le projet » n'a pas l'air d'un projet : la page montre une
// liste de décisions nues et le lecteur en conclut qu'il n'y a rien à voir. Quand la
// ville dit POURQUOI son récapitulatif manque (data/projets/<cle>.json, champ
// `enAttenteDe`), on l'affiche à la place, au même endroit et avec le même poids.
// C'est le cas de Montréal, dont la Ville ne publie pas l'adresse de ses sommaires
// décisionnels ; toute autre ville peut renseigner le même champ.
// Surligne, dans un texte, les fragments que la ville a désignés. Le texte est échappé
// d'abord et l'on n'insère que notre propre balise : rien de ce que contient le fichier
// ne peut devenir du HTML.
function surligner(texte, fragments) {
  let html = echapper(texte);
  for (const f of fragments ?? []) {
    const cible = echapper(f);
    const i = html.indexOf(cible);
    if (i < 0) continue; // un fragment qui ne s'y trouve plus ne casse rien
    html = html.slice(0, i) + `<mark class="ab-marque">${cible}</mark>` + html.slice(i + cible.length);
  }
  return html;
}

function rendreAttente(a) {
  if (!a?.texte) return '';
  // `ligne` se détache sous un filet : c'est la phrase qui dit ce qui va se passer, et elle
  // se perdait au bout du paragraphe.
  return `<section class="ab-recap ab-recap-attente">
    <div class="ab-detail-titre">${echapper(tr(a.titre, a.titreEn ?? a.titre))}</div>
    <p class="ab-en-bref">${surligner(tr(a.texte, a.texteEn ?? a.texte), tr(a.surligne, a.surligneEn ?? a.surligne))}</p>
    ${a.ligne ? `<p class="ab-attente-ligne">${echapper(tr(a.ligne, a.ligneEn ?? a.ligne))}</p>` : ''}
  </section>`;
}

function rendreRecap(r) {
  if (!r) return '';
  const etapes = r.etapes.map((e) => `<li>
      <div class="ab-chrono-periode">${echapper(e.periode)}</div>
      <div class="ab-chrono-titre">${echapper(e.titre)}</div>
      <p>${echapper(e.texte)}</p>
      <div class="ab-refs">${e.numeros.map((n) => refNumero(n)).join('')}</div>
    </li>`).join('');
  const surveiller = r.aSurveiller.map((e) => `<li>${echapper(e.texte)}<div class="ab-refs ab-refs-dessous">${e.numeros.map((n) => refNumero(n)).join('')}</div></li>`).join('');
  return `<section class="ab-recap">
    <div class="ab-detail-titre">${tr('Où en est le projet', 'Where the project stands')} <span class="ab-etiquette">${tr('résumé généré par IA', 'AI-generated recap, in French')}</span></div>
    ${r.enBref ? `<p class="ab-en-bref">${echapper(r.enBref)}</p>` : ''}
    ${etapes ? `<ol class="ab-chrono">${etapes}</ol>` : ''}
    ${surveiller ? `<div class="ab-surveiller"><div class="ab-detail-titre">${tr('À surveiller', 'To watch')}</div><ul>${surveiller}</ul></div>` : ''}
    <p class="ab-note">${r.source ? `${echapper(r.source)} ${tr(`Mis à jour le ${dateFr(r.genereLe)}.`, `Updated on ${dateFr(r.genereLe)}.`)}` : tr(`Rédigé automatiquement à partir des résumés et des résolutions des ${r.dossiers} dossiers du projet, puis vérifié automatiquement : ce qui ne se vérifiait pas a été retiré. Mis à jour le ${dateFr(r.genereLe)}. Les documents officiels font foi.`, `Written automatically from the summaries and resolutions of the project's ${r.dossiers} items, then checked automatically: anything that couldn't be verified was removed. Updated on ${dateFr(r.genereLe)}. The official documents prevail.`)}</p>
  </section>`;
}

async function ouvrirProjet(carte, corps) {
  const { ville, dossier } = carte.dataset;
  const cle = dossier.slice(7);
  const projet = await fichierProjet(ville, cle);
  if (!projet) {
    corps.innerHTML = `<p class="ab-note">${tr("Ce projet n'est plus publié pour", 'This project is no longer published for')} ${echapper(VILLES[ville] ?? ville)}.</p>
      <div class="ab-liens"><button type="button" class="ab-lien-bouton" data-action="retirer">${tr('Ne plus suivre ce projet', 'Stop following this project')}</button></div>`;
    return;
  }
  // Les dossiers arrivent du plus récent au plus ancien ; les chiffres ont été calculés au
  // rafraîchissement (quebec/scripts/projets-publics.js), jamais par l'IA.
  const lignes = projet.dossiers;
  const { annee, chiffres } = projet;
  const derniere = chiffres.derniere;
  const enAttente = lignes.filter((d) => d.statutDossier === 'en_cours');
  const tuiles = `<div class="ab-tuiles">
    <div class="ab-tuile"><strong>${chiffres.dossiers}</strong><span>${tr(`dossiers en ${annee}`, `items in ${annee}`)}</span></div>
    <div class="ab-tuile"><strong>${chiffres.resolutions}</strong><span>${tr('résolutions des conseils', 'council resolutions')}</span></div>
    <div class="ab-tuile${enAttente.length ? ' ab-tuile-attente' : ''}"><strong>${enAttente.length}</strong><span>${tr("en attente d'une décision", 'awaiting a decision')}</span></div>
    ${derniere ? `<div class="ab-tuile"><strong>${dateFr(derniere).replace(/,? \d{4}$/, '')}</strong><span>${tr('dernière décision', 'latest decision')}</span></div>` : ''}
  </div>`;

  // Activité par mois : chaque décision (sommaire ou résolution) compte, jusqu'au mois de la dernière.
  const parMois = projet.parMois;
  const dernierMois = derniere?.startsWith(String(annee)) ? Number(derniere.slice(5, 7)) : 12;
  const maxMois = Math.max(1, ...parMois);
  const graphiqueMois = `<div class="ab-bloc"><div class="ab-detail-titre">${tr('Décisions par mois', 'Decisions by month')}</div>
    <div class="ab-mois" role="img" aria-label="${parMois.slice(0, dernierMois).map((n, i) => `${MOIS_COURTS[i]} ${n}`).join(', ')}">
      ${parMois.slice(0, dernierMois).map((n, i) => `<div class="ab-mois-col" title="${MOIS_COURTS[i]} ${annee} : ${n} ${tr(pl(n, 'décision', 'décisions'), pl(n, 'decision', 'decisions'))}">
        <span class="ab-mois-n">${n || ''}</span><span class="ab-mois-barre" style="height:${Math.round((n / maxMois) * 100)}%"></span><span class="ab-mois-nom">${MOIS_ETIQUETTES[i]}</span>
      </div>`).join('')}
    </div></div>`;

  // Par thème : un dossier compte une fois, selon la pastille de son document principal.
  const maxTheme = Math.max(1, ...projet.themes.map((t) => t.n));
  const graphiqueThemes = projet.themes.length > 1
    ? `<div class="ab-bloc"><div class="ab-detail-titre">${tr("De quoi il s'agit", "What it's about")}</div><ul class="ab-barres">
        ${projet.themes.map((t) => `<li><span class="ab-barre-nom">${echapper(libTheme(t.cle, t.libelle))}</span><span class="ab-barre"><span style="width:${Math.round((t.n / maxTheme) * 100)}%;background:${/^#[0-9a-f]{6}$/i.test(t.couleur ?? '') ? t.couleur : 'var(--accent)'}"></span></span><span class="ab-barre-n">${t.n}</span></li>`).join('')}
      </ul></div>`
    : '';

  const phraseDe = (d) => d.puces[0] ?? d.objet ?? '';
  const blocAttente = enAttente.length
    ? `<div class="ab-bloc"><div class="ab-detail-titre">${tr("En attente d'une décision", 'Awaiting a decision')}</div><ul class="ab-liste-projet">
        ${enAttente.map((d) => `<li class="ab-ligne-projet"><div class="ab-meta">${pastilleStatut(d)}</div><div>${echapper(phraseDe(d))}</div>${d.numero ? `<div class="ab-refs ab-refs-dessous">${refNumero(d.numero)}</div>` : ''}</li>`).join('')}
      </ul></div>`
    : '';
  const ligne = (d) => `<li class="ab-ligne-projet">
      <div class="ab-meta"><span>${dateFr(d.derniere)}</span>${d.instances.length ? `<span>${echapper(libInstances(d.instances))}</span>` : `<span>${tr('sommaire', 'decision summary')}</span>`}${pastilleStatut(d)}</div>
      <div>${echapper(phraseDe(d))}</div>
      ${d.numero ? `<div class="ab-refs ab-refs-dessous">${refNumero(d.numero)}</div>` : ''}
    </li>`;
  corps.innerHTML = `${projet.description ? `<p class="ab-note" style="margin-top:0">${echapper(projet.description)}</p>` : ''}
    ${lignes.length ? tuiles : ''}
    ${rendreRecap(projet.recap) || rendreAttente(projet.enAttenteDe)}
    ${lignes.length ? `<div class="ab-graphiques">${graphiqueMois}${graphiqueThemes}</div>` : ''}
    ${blocAttente}
    ${lignes.length
      ? `<details class="ab-toutes"><summary>${tr("Toutes les décisions, les plus récentes d'abord", 'All decisions, most recent first')} <span class="ab-etiquette">${lignes.length} ${tr(pl(lignes.length, 'dossier', 'dossiers'), pl(lignes.length, 'item', 'items'))}</span></summary><ol class="ab-liste-projet">${lignes.map(ligne).join('')}</ol></details>`
      : `<p class="ab-note">${tr("Aucune décision de ce projet dans l'année en cours pour l'instant.", 'No decision for this project in the current year yet.')}</p>`}
    <div class="ab-liens">
      <a href="/${echapper(ville)}/decisions-de-la-ville-de-${echapper(ville)}?projet=${encodeURIComponent(cle)}">${tr(`Voir les ${chiffres.decisions} décisions dans le volet ${echapper(VILLES[ville] ?? '')}`, `See the ${chiffres.decisions} decisions in the ${echapper(VILLES[ville] ?? '')} section`)}</a>
      ${carte.classList.contains('vp-sugg') ? boutonSuivre({ ville, cle, titre: projet.titre ?? cle }) : `<button type="button" class="ab-lien-bouton" data-action="retirer">${tr('Ne plus suivre ce projet', 'Stop following this project')}</button>`}
    </div>`;
  mesurer(carte.classList.contains('vp-sugg') ? 'ouvrir_projet_catalogue' : 'ouvrir_projet_suivi', { ville, projet: cle });
}

async function ouvrir(carte) {
  const corps = carte.querySelector('.ab-dossier-corps');
  if (corps.dataset.pret === '1') return;
  corps.dataset.pret = '1';
  corps.innerHTML = `<p class="ab-note">${tr('Chargement…', 'Loading…')}</p>`;
  if (estProjet(carte.dataset.dossier)) return ouvrirProjet(carte, corps);
  // Une décision seule, suivie avant l'arrivée des projets. Son résumé et son parcours sont dans
  // le volet ; ici, seulement le détail de l'argent (une petite requête) et les liens.
  const { ville, dossier, numero } = carte.dataset;
  const detail = await chargerDetail(ville, dossier, await session());
  corps.innerHTML = `<p class="ab-note" style="margin-top:0">${tr(`On suit maintenant des projets plutôt que des décisions seules. Le résumé et le parcours de cette décision sont dans le volet ${echapper(VILLES[ville] ?? '')}.`, `We now follow projects rather than single decisions. This decision's summary and path are in the ${echapper(VILLES[ville] ?? '')} section.`)}</p>
    ${rendreDetail(detail, ville)}
    <div class="ab-liens">
      ${numero ? `<a href="/${echapper(ville)}/decisions-de-la-ville-de-${echapper(ville)}?q=${encodeURIComponent(numero)}">${tr('Voir dans le volet', 'See in the city section:')} ${echapper(VILLES[ville] ?? '')}</a>` : ''}
      <button type="button" class="ab-lien-bouton" data-action="retirer">${tr('Ne plus suivre', 'Stop following')}</button>
    </div>`;
  mesurer('ouvrir_dossier_suivi', { ville });
}

let premierRendu = true;
async function afficher() {
  const s = await session();
  if (!s) return connexion();
  $('#compte').innerHTML = `<p class="ab-note">${tr('Connecté comme', 'Signed in as')} <strong>${echapper(s.user.email)}</strong> · <button type="button" class="ab-lien-bouton" id="deconnexion">${tr('Se déconnecter', 'Sign out')}</button></p>`;
  $('#deconnexion').addEventListener('click', async () => { await client.auth.signOut(); });
  // Compte de consultation : on retire les commandes qui écrivent et on dit pourquoi.
  avisConsultation($('#compte'));

  // Le quota est commun : on le relit avant les boîtes qui ajoutent quelque chose.
  await majQuota().catch((e) => console.error('quota :', e));
  motsCles(s).catch((e) => console.error('mots-clés :', e));
  organismesSuivis(s).catch((e) => console.error('organismes :', e));
  // Le compte rendu du mois : pour tous les comptes.
  boiteInfolettre($('#infolettre'), s).catch((e) => console.error('courriels :', e));
  ecrire(s);
  // Cette page est celle des VILLES : les projets de loi suivis vivent dans /mon-dossier.
  const suivis = (await chargerSuivis()).filter((x) => x.ville !== 'assemblee');
  pourquoi({ connecte: true });
  suggestions(s, new Set(suivis.map((x) => `${x.ville}|${x.dossier_id}`)));
  const nbSuivis = document.getElementById('vpTotal');
  if (nbSuivis) { nbSuivis.textContent = suivis.length; nbSuivis.hidden = !suivis.length; }
  if (!suivis.length) {
    $('#liste').innerHTML = `<p class="ab-vide">${tr("Vous ne suivez aucun projet de ville pour l'instant. Choisissez-en un avec « + Ajouter un projet ».", "You aren't following any city project yet. Pick one with “+ Add a project”.")}</p>`;
    return;
  }
  const parVille = new Map();
  for (const x of suivis) {
    if (!parVille.has(x.ville)) parVille.set(x.ville, []);
    parVille.get(x.ville).push(x);
  }
  const sections = [];
  let i = 0;
  for (const [ville, liste] of parVille) {
    sections.push(`<section class="vp-ville" style="--ville:${couleurVille(ville, i++)}">
      <h3 class="vp-ville-titre">${echapper(VILLES[ville] ?? ville)} <span>${liste.length} ${tr(pl(liste.length, 'projet', 'projets'), pl(liste.length, 'project', 'projects'))}</span></h3>
      <div class="vp-grille">${(await Promise.all(liste.map(entete))).join('')}</div>
    </section>`);
  }
  $('#liste').innerHTML = sections.join('');
  // Un seul dossier suivi : on l'ouvre d'office, mais seulement à l'arrivée sur la page — pas
  // quand on vient de suivre un projet, où rien ne doit bouger.
  if (premierRendu && suivis.length === 1) $('#liste details.ab-dossier').open = true;
  premierRendu = false;
}

// Arrivée par un lien partagé (?ville=…&projet=…) : on ouvre ce projet et on le montre.
// Connecté·e, la page se dessine deux fois (avant puis après la reconnaissance du compte) : le
// second dessin remplace la carte ouverte par une neuve, fermée (Martin, 20 déc. 2026). On rouvre
// donc chaque nouvelle carte du projet tant que la page se construit, et on arrête dès que la
// personne agit elle-même ou après 8 secondes.
let projetDemande = new URLSearchParams(location.search).get('projet');
let carteMontree = null;
const oublierProjetDemande = () => { projetDemande = null; };
if (projetDemande) {
  for (const evenement of ['wheel', 'touchstart', 'keydown', 'mousedown']) addEventListener(evenement, oublierProjetDemande, { once: true, passive: true });
  setTimeout(oublierProjetDemande, 8000);
}
function montrerProjetDemande() {
  if (!projetDemande || !villeDArrivee) return;
  const carte = document.querySelector(`details.ab-dossier[data-ville="${CSS.escape(villeDArrivee)}"][data-dossier="projet:${CSS.escape(projetDemande)}"]`);
  if (!carte || carte === carteMontree) return;
  carteMontree = carte;
  carte.closest('details.ab-suggestions')?.setAttribute('open', '');
  carte.open = true;
  // Le reste de la page (connexion, autres sections) se remplit après coup au-dessus et poussait
  // la carte hors de l'écran (téléphone comme ordinateur) : on la garde en vue tant que la page se construit.
  // La barre collée en haut (#dq-topbar) cachait le titre de la carte : on s'arrête juste sous elle.
  const barre = document.getElementById('dq-topbar');
  const hautBarre = barre && getComputedStyle(barre).position === 'sticky' ? barre.getBoundingClientRect().height : 0;
  carte.style.scrollMarginTop = `${Math.round(hautBarre) + 8}px`;
  garderEnVue(carte);
}
new MutationObserver(montrerProjetDemande).observe(document.body, { childList: true, subtree: true });

document.addEventListener('toggle', (e) => {
  if (e.target.matches?.('details.ab-dossier') && e.target.open) ouvrir(e.target);
}, true);

document.addEventListener('click', async (e) => {
  const m = e.target.closest('[data-mesure]');
  if (m) mesurer(m.dataset.mesure, { page: 'mon-dossier' });

  const suggestion = e.target.closest('[data-action="suivre-projet"]');
  if (suggestion) {
    if (suggestion.closest('summary')) e.preventDefault();
    const s = await session();
    if (!s) {
      document.getElementById('mdCompte')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.getElementById('mdEmail')?.focus();
      const note = document.getElementById('mdNote');
      if (note) note.textContent = tr(`Connectez-vous d'abord : vous pourrez ensuite suivre « ${suggestion.dataset.titre} ».`, `Sign in first: then you'll be able to follow “${suggestion.dataset.titre}”.`);
      return;
    }
    suggestion.disabled = true;
    const erreur = await suivre(s, { ville: suggestion.dataset.ville, dossier: `projet:${suggestion.dataset.cle}`, numero: '', objet: suggestion.dataset.titre });
    if (erreur) {
      suggestion.disabled = false;
      const plafond = limiteSuivis(erreur);
      suggestion.textContent = plafond ? tr(`Limite : ${plafond} suivis en tout`, `Limit: ${plafond} follows in all`)
        : tr('Impossible — réessayez', "Couldn't — try again");
      return;
    }
    mesurer('suggestion_suivre_projet', { ville: suggestion.dataset.ville, projet: suggestion.dataset.cle });
    // Suivre, c'est recevoir ses nouvelles (Martin, 14 nov. 2026) : le compte rendu du mois de sa ville,
    // coché d'office s'il ne l'était pas. Déjà inscrit·e : rien ne change.
    inscrireAuMois(s, suggestion.dataset.ville, suggestion.dataset.titre).catch((e) => console.error('courriel du mois :', e));
    // On reste exactement où on est : suivre un projet ne doit pas expédier la page ailleurs
    // (Martin, 16 sept. 2026). La page se redessine sous les yeux, sans bouger ni rien déplier.
    const hauteur = window.scrollY;
    await afficher();
    window.scrollTo({ top: hauteur });
    return;
  }

  const partage = e.target.closest('[data-action="partager-projet"]');
  if (partage) {
    if (partage.closest('summary')) e.preventDefault();
    const { ville, cle, titre } = partage.dataset;
    const url = lienProjet(ville, cle);
    mesurer('projet_partager', { ville, projet: cle });
    if (navigator.share) {
      try { await navigator.share({ title: titre, text: tr(`« ${titre} » : toutes les décisions de la Ville sur DossierQuébec`, `“${titre}”: every city decision on DossierQuébec`), url }); } catch (err) {}
      return;
    }
    const avant = partage.textContent;
    try { await navigator.clipboard.writeText(url); partage.textContent = tr('✓ Lien copié', '✓ Link copied'); }
    catch (err) { window.prompt(tr('Copiez ce lien :', 'Copy this link:'), url); }
    setTimeout(() => { partage.textContent = avant; }, 2000);
    return;
  }

  const ref = e.target.closest('[data-action="ref"]');
  if (ref) return basculerRef(ref);

  const bouton = e.target.closest('[data-action="retirer"]');
  if (!bouton) return;
  // « Ne plus suivre » sur la carte fermée est dans le summary : le clic ne doit pas la déplier.
  if (bouton.closest('summary')) e.preventDefault();
  const carte = bouton.closest('details.ab-dossier');
  const s = await session();
  if (!s) return connexion();
  bouton.disabled = true;
  const erreur = await nePlusSuivre(s, { ville: carte.dataset.ville, dossier: carte.dataset.dossier });
  if (erreur) { bouton.disabled = false; bouton.textContent = tr('Impossible — réessayez', "Couldn't — try again"); return; }
  carte.remove();
});

client.auth.onAuthStateChange((evenement) => { if (evenement !== 'TOKEN_REFRESHED') afficher(); });
afficher();
