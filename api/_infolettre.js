// Partagé par api/infolettre.js (inscription, confirmation, désinscription) et api/alertes-projets.js
// (l'envoi du mois, au passage du cron quotidien). Le « _ » : Vercel n'en fait pas une route.
//
// Le compte rendu est préparé et relu à la main (quebec/scripts/infolettre.js), puis publié dans
// la table infolettre_numeros avec --publier. Publié, il part aux inscrits confirmés de sa ville au
// prochain passage du cron (11 h UTC), PAR_JOUR courriels au plus par jour, alertes et veille par
// thème comprises. Le reste part les jours suivants.
//
// Variables : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, DIGEST_FROM, CRON_SECRET.

import crypto from 'node:crypto';
import { supabase, site } from './_alertes.js';
import { estActive } from './_stripe.js';
import { aUneSection, choisirVersion } from './_section-abonnes.js';
import { blocsProjetsSuivis } from './_projets-suivis.js';
import { blocConsultations } from './_consultations-ville.js';

// Les villes qui ont des courriels. Une ville s'ajoute ici le jour où son volet en produit.
// « assemblee » (21 oct. 2026) n'est pas une ville : c'est l'infolettre mensuelle de DossierQuébec sur
// l'Assemblée nationale (scripts/infolettre-assemblee.js), une seule sorte (mensuel), en français.
// Même table, mêmes liens signés, même cron que les villes.
export const ASSEMBLEE = 'assemblee';
// Le code du site dans les deux tables d'infolettre, partagees par les 8 sites Dossier sur un seul
// projet Supabase (supabase-schema-infolettre-site.sql). Sans lui, chaque site lit et ecrit la file
// des autres. Deux lettres, verifiees par un check en base.
export const CODE_SITE = 'qc';
export const VILLES_INFOLETTRE = { quebec: 'Québec', montreal: 'Montréal', levis: 'Lévis', [ASSEMBLEE]: 'Assemblée nationale' };
// Une ligne propre à une ville, affichée sous son nom partout où on s'inscrit (accueil du volet,
// Mes dossiers). Montréal : à retirer le jour où son premier compte rendu du mois est publié
// (Martin, 18 septembre 2026 : « cette légende tu l'enlèveras quand la newsletter sera créée »).
export const NOTES_INFOLETTRE = {
  montreal: {
    fr: "Montréal publie ses procès-verbaux environ deux mois après chaque séance : les courriels suivent ce rythme.",
    en: "Montréal publishes its minutes about two months after each meeting: the emails follow that pace.",
  },
};

// Langues offertes par ville. Montréal : FR et EN (chaque combo type×langue = un envoi).
// Québec : FR seulement pour l'instant.
export const LANGUES_PAR_VILLE = { quebec: ['fr'], montreal: ['fr', 'en'], levis: ['fr'], [ASSEMBLEE]: ['fr'] };
// Les sortes offertes, quand ce ne sont pas toutes celles de TYPES_INFOLETTRE.
const TYPES_PAR_VILLE = { [ASSEMBLEE]: ['mensuel'] };
const sorteOfferte = (ville, type) => !TYPES_PAR_VILLE[ville] || TYPES_PAR_VILLE[ville].includes(type);
// Le texte de la sorte « mensuel » de l'Assemblée (celui de TYPES_INFOLETTRE parle de la Ville).
const TEXTES_ASSEMBLEE = {
  nom: "L'infolettre DossierQuébec",
  nomEn: 'The DossierQuébec newsletter',
  quoi: "Chaque mois où l'Assemblée siège : les projets de loi, les votes, ce qui a bougé sur le site. Réservé aux abonné·e·s depuis le 17 décembre 2026.",
  quoiEn: "For each month the Assembly sits: the bills, the votes, what changed on the site. Reserved for subscribers since December 17, 2026.",
};
// Le premier numéro de l'Assemblée part au début de décembre 2026 (la 44e législature siège à partir
// du 17 novembre ; avant, il n'y a rien à raconter).
const PREMIER_ASSEMBLEE = '2026-12';
// La page où revenir depuis un courriel ou une page de confirmation.
export const pageDe = (ville) => (ville === ASSEMBLEE ? `${site()}/` : `${site()}/${ville}/`);
export const NOM_LANGUE = { fr: 'Français', en: 'English' };


// Les trois sortes de courriels. Chacune s'inscrit à part : on peut vouloir seulement son
// arrondissement, ou seulement le gros compte rendu du mois.
export const TYPES_INFOLETTRE = {
  mensuel: {
    nom: 'Le compte rendu du mois',
    nomEn: 'The monthly roundup',
    quoi: 'Tout ce que la Ville a décidé dans le mois : les plus gros montants, toutes les subventions et tous les contrats, les votes divisés.',
    quoiEn: 'Everything City Hall decided this month: the biggest amounts, every grant and every contract, the split votes.',
    rythme: 'une fois par mois',
    rythmeEn: 'once a month',
  },
  conseil: {
    nom: 'Après chaque séance du conseil de la ville',
    nomEn: 'After each city council meeting',
    quoi: 'Ce que le conseil a décidé à sa séance : les montants, les votes divisés, ce qui a été reporté.',
    quoiEn: 'What council decided at its meeting: the amounts, the split votes, what was postponed.',
    rythme: 'environ aux deux semaines',
    rythmeEn: 'about every two weeks',
  },
  arrondissement: {
    nom: 'Mon arrondissement',
    nomEn: 'My borough',
    quoi: "Ce que le conseil de votre arrondissement a décidé à sa séance : permis, travaux, subventions de quartier, circulation.",
    quoiEn: 'What your borough council decided at its meeting: permits, works, neighbourhood grants, traffic.',
    rythme: "après chaque séance de l'arrondissement",
    rythmeEn: 'after each borough council meeting',
    parArrondissement: true,
  },
};

// Les arrondissements de chaque ville : la clé sert à l'inscription, `instance` à retrouver leurs
// décisions dans les données du volet. Une ville sans arrondissements n'offre pas cette sorte.
export const ARRONDISSEMENTS = {
  quebec: [
    { cle: 'la-cite-limoilou', nom: 'La Cité-Limoilou', instance: "Conseil de l'Arrondissement de La Cité-Limoilou" },
    { cle: 'les-rivieres', nom: 'Les Rivières', instance: "Conseil de l'Arrondissement des Rivières" },
    { cle: 'sainte-foy-sillery-cap-rouge', nom: 'Sainte-Foy–Sillery–Cap-Rouge', instance: "Conseil de l'Arrondissement de Sainte-Foy - Sillery - Cap-Rouge" },
    { cle: 'charlesbourg', nom: 'Charlesbourg', instance: "Conseil de l'Arrondissement de Charlesbourg" },
    { cle: 'beauport', nom: 'Beauport', instance: "Conseil de l'Arrondissement de Beauport" },
    { cle: 'la-haute-saint-charles', nom: 'La Haute-Saint-Charles', instance: "Conseil de l'Arrondissement de La Haute-Saint-Charles" },
  ],
  // Lévis (14 nov. 2026) : ses 3 arrondissements, tels que levis/data/decisions.json les nomme.
  levis: [
    { cle: 'desjardins', nom: 'Desjardins', instance: "Conseil d'arrondissement de Desjardins" },
    { cle: 'chutes-de-la-chaudiere-est', nom: 'Chutes-de-la-Chaudière-Est', instance: "Conseil d'arrondissement des Chutes-de-la-Chaudière-Est" },
    { cle: 'chutes-de-la-chaudiere-ouest', nom: 'Chutes-de-la-Chaudière-Ouest', instance: "Conseil d'arrondissement des Chutes-de-la-Chaudière-Ouest" },
  ],
  // Les 19 de Montréal, tels que montreal/data/decisions.json les nomme (lib/mtl.js, nomConseil).
  montreal: [
    ['ahuntsic-cartierville', 'Ahuntsic-Cartierville'],
    ['anjou', 'Anjou'],
    ['cote-des-neiges-notre-dame-de-grace', 'Côte-des-Neiges–Notre-Dame-de-Grâce'],
    ['lachine', 'Lachine'],
    ['lasalle', 'LaSalle'],
    ['ile-bizard-sainte-genevieve', "L'Île-Bizard–Sainte-Geneviève"],
    ['mercier-hochelaga-maisonneuve', 'Mercier–Hochelaga-Maisonneuve'],
    ['montreal-nord', 'Montréal-Nord'],
    ['outremont', 'Outremont'],
    ['pierrefonds-roxboro', 'Pierrefonds-Roxboro'],
    ['plateau-mont-royal', 'Le Plateau-Mont-Royal'],
    ['riviere-des-prairies-pointe-aux-trembles', 'Rivière-des-Prairies–Pointe-aux-Trembles'],
    ['rosemont-la-petite-patrie', 'Rosemont–La Petite-Patrie'],
    ['saint-laurent', 'Saint-Laurent'],
    ['saint-leonard', 'Saint-Léonard'],
    ['sud-ouest', 'Le Sud-Ouest'],
    ['verdun', 'Verdun'],
    ['ville-marie', 'Ville-Marie'],
    ['villeray-saint-michel-parc-extension', 'Villeray–Saint-Michel–Parc-Extension'],
  ].map(([cle, nom]) => ({ cle, nom: nom.replace(/^Le /, ''), instance: `Conseil d'arrondissement ${/^Le /.test(nom) ? `du ${nom.slice(3)}` : `de ${nom}`}` })),
};

// Ce qu'une ville offre : les sortes valides, et ses arrondissements s'il y en a.
export const offreDe = (ville) => {
  const langues = LANGUES_PAR_VILLE[ville] ?? ['fr'];
  return Object.entries(TYPES_INFOLETTRE)
    .filter(([cle, t]) => sorteOfferte(ville, cle) && (!t.parArrondissement || (ARRONDISSEMENTS[ville] ?? []).length))
    .map(([cle, t]) => [cle, ville === ASSEMBLEE && cle === 'mensuel' ? { ...t, ...TEXTES_ASSEMBLEE } : t])
    .map(([cle, t]) => ({
      cle, nom: t.nom, nomEn: t.nomEn, quoi: t.quoi, quoiEn: t.quoiEn, rythme: t.rythme, rythmeEn: t.rythmeEn,
      arrondissements: t.parArrondissement ? ARRONDISSEMENTS[ville].map(({ cle: c, nom }) => ({ cle: c, nom })) : null,
      langues,
    }));
};

// Un choix valide : { ville, type, arrondissement } — l'arrondissement vaut '' quand la sorte n'en
// demande pas, et doit exister quand elle en demande un.
export function choixValide(choix) {
  const ville = String(choix?.ville ?? '');
  const type = String(choix?.type ?? 'mensuel');
  if (!Object.hasOwn(VILLES_INFOLETTRE, ville) || !Object.hasOwn(TYPES_INFOLETTRE, type) || !sorteOfferte(ville, type)) return null;
  const arrondissement = String(choix?.arrondissement ?? '');
  if (TYPES_INFOLETTRE[type].parArrondissement) {
    if (!(ARRONDISSEMENTS[ville] ?? []).some((a) => a.cle === arrondissement)) return null;
  } else if (arrondissement) return null;
  const langue = String(choix?.langue ?? 'fr');
  if (!(LANGUES_PAR_VILLE[ville] ?? ['fr']).includes(langue)) return null;
  return { ville, type, arrondissement, langue };
}

export function nomComplet({ ville, type, arrondissement, langue = 'fr' }) {
  const nomVille = VILLES_INFOLETTRE[ville] ?? ville;
  const nomType = (ville === ASSEMBLEE && type === 'mensuel' ? TEXTES_ASSEMBLEE.nom : TYPES_INFOLETTRE[type]?.nom) ?? type;
  const nomArr = (ARRONDISSEMENTS[ville] ?? []).find((a) => a.cle === arrondissement)?.nom;
  const base = ville === ASSEMBLEE ? nomType : `${nomVille} —${nomArr ? `${nomType} : ${nomArr}` : nomType}`;
  return langue === 'en' ? `${base} (English)` : base;
}

export const COURRIEL = /^[^@\s]{1,100}@[^@\s]{1,100}\.[^@\s]{2,40}$/;
// LE PLAFOND DU JOUR, monté de 90 à 1000 le 17 décembre 2026. Le 90 datait du forfait gratuit de
// Resend, qui n'acceptait que 100 courriels par jour pour tout. Le compte est maintenant au forfait
// Pro : 50 000 courriels par mois et AUCUNE limite quotidienne (lu le 17 déc., 37 envoyés ce mois-là).
// Ce plafond n'est donc plus un quota, c'est un garde-fou : il borne ce qu'un seul passage du cron
// peut envoyer si quelque chose tourne mal.
//
// Pourquoi 1000. L'envoi passe par l'API groupée de Resend, 100 courriels par requête
// (envoyerCourriels), donc 1000 ne fait que 10 requêtes : la durée d'exécution n'est pas le frein.
// À 1000 par jour tous les jours, on atteindrait 30 000 par mois, encore sous les 50 000.
//
// ATTENTION, LE QUOTA MENSUEL EST COMMUN AUX 8 SITES : ils partagent un seul compte Resend. Les 4
// sites de province gardent 90 parce qu'ils n'ont aucun inscrit. Avant de les monter aussi, refaire
// le calcul : 5 sites à 1000 par jour dépasseraient les 50 000 du mois.
export const PAR_JOUR = 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const nomMois = (aaaamm) => { const [a, m] = aaaamm.split('-').map(Number); return `${MOIS[m - 1]} ${a}`; };
// « d'août 2026 », « de septembre 2026 »
export const deMois = (aaaamm) => { const nom = nomMois(aaaamm); return `${/^[aeiou]/.test(nom) ? "d'" : 'de '}${nom}`; };
// « au début d'octobre », « au début de novembre » : le mois qui suit aujourd'hui.
export function prochainEnvoi(maintenant = new Date()) {
  const nom = MOIS[(maintenant.getUTCMonth() + 1) % 12];
  return `au début ${/^[aeiou]/.test(nom) ? "d'" : 'de '}${nom}`;
}
// Le même, pour une sorte de courriel : l'Assemblée part pour la première fois au début de décembre 2026.
export function prochainEnvoiDe(ville, maintenant = new Date()) {
  if (ville === ASSEMBLEE && maintenant.toISOString().slice(0, 7) < PREMIER_ASSEMBLEE) return 'au début de décembre 2026';
  return prochainEnvoi(maintenant);
}
export const echapper = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Liens signés : seul le serveur sait fabriquer le lien de confirmation ou de désinscription d'une
// inscription. Préfixe propre à chaque usage.
const signature = (usage, ids) => crypto.createHmac('sha256', process.env.CRON_SECRET).update(`infolettre-${usage}:${[...ids].sort().join(',')}`).digest('hex');
export const lienSigne = (usage, ids, extra = '') => `${site()}/api/infolettre?action=${usage}&ids=${ids.join(',')}&s=${signature(usage, ids)}${extra}`;
export function idsSignes(usage, idsTexte, s) {
  const ids = String(idsTexte ?? '').split(',').filter(Boolean);
  if (!ids.length || ids.length > 20 || !ids.every((id) => UUID.test(id)) || !/^[0-9a-f]{64}$/.test(String(s ?? ''))) return null;
  const a = Buffer.from(String(s));
  const b = Buffer.from(signature(usage, ids));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? ids : null;
}

// Resend, par lots de 100 (l'API /emails/batch).
export async function envoyerCourriels(messages) {
  for (let i = 0; i < messages.length; i += 100) {
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100).map((m) => ({
        from: process.env.DIGEST_FROM,
        to: m.a,
        subject: m.sujet,
        html: m.html,
        ...(m.desinscription ? { headers: { 'List-Unsubscribe': `<${m.desinscription}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
      }))),
    });
    if (!res.ok) throw new Error(`Resend → ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
}

// Le plus récent numéro publié d'une sorte (et d'un arrondissement, s'il y a lieu).
export const dernierNumero = async ({ ville, type = 'mensuel', arrondissement = '', langue = 'fr' }) => {
  const q = (lang) => supabase(`/rest/v1/infolettre_numeros?site=eq.${CODE_SITE}&ville=eq.${ville}&type=eq.${type}&arrondissement=eq.${arrondissement}&langue=eq.${lang}&publie_le=not.is.null&select=ville,type,arrondissement,langue,mois,titre,html&order=mois.desc&limit=1`);
  return (await q(langue))[0] ?? (langue !== 'fr' ? (await q('fr'))[0] : null) ?? null;
};

// Le mois du plus récent compte rendu publié d'une ville : décide si le bouton PDF s'affiche.
export const dernierMois = async (ville) => {
  const l = await supabase(`/rest/v1/infolettre_numeros?site=eq.${CODE_SITE}&ville=eq.${ville}&type=eq.mensuel&arrondissement=eq.&publie_le=not.is.null&select=mois&order=mois.desc&limit=1`).catch(() => []);
  return l?.[0]?.mois ?? null;
};

// Le compte rendu en page web, prêt à enregistrer en PDF : sans bandeau ni lien de désinscription.
export function pagePdf(numero, langue = 'fr') {
  const en = langue === 'en';
  const brut = aUneSection(numero.html) ? choisirVersion(numero.html, false) : numero.html;
  const corps = brut.replace('<!--BANDEAU-->', '').replace('<!--PROJETS-->', '').replace('<!--DESINSCRIPTION-->', '');
  const tete = `<meta name="robots" content="noindex"><style>#barre-pdf{position:sticky;top:0;z-index:9;display:flex;gap:12px;align-items:center;justify-content:center;padding:10px;background:#16191D;color:#fff;font:14px Arial,sans-serif}#barre-pdf button{font:inherit;font-weight:700;cursor:pointer;color:#16191D;background:#3ddc84;border:0;border-radius:6px;padding:7px 14px}@media print{#barre-pdf{display:none}body,body *{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style>`;
  const barre = `<div id="barre-pdf"><span>${en ? 'Choose “Save as PDF” as the printer.' : 'Choisissez « Enregistrer au format PDF » comme imprimante.'}</span><button type="button" onclick="print()">${en ? 'Save as PDF' : 'Enregistrer en PDF'}</button></div><script>addEventListener('load',function(){setTimeout(print,300)})</script>`;
  const avecTete = /<\/head>/i.test(corps) ? corps.replace(/<\/head>/i, `${tete}</head>`) : tete + corps;
  return /<body[^>]*>/i.test(avecTete) ? avecTete.replace(/<body[^>]*>/i, (m) => m + barre) : barre + avecTete;
}

// Parmi des inscriptions, les comptes dont l'abonnement est actif EN CE MOMENT (même règle
// qu'api/_stripe.js, estActive). Une inscription sans compte (user_id vide) n'est jamais abonnée.
export async function abonnesParmi(inscriptions) {
  const ids = [...new Set(inscriptions.map((i) => i.user_id).filter((x) => /^[0-9a-f-]{36}$/.test(String(x ?? ''))))];
  if (!ids.length) return new Set();
  const lignes = await supabase(`/rest/v1/abonnements?user_id=in.(${ids.join(',')})&select=*`);
  return new Set((lignes ?? []).filter(estActive).map((l) => l.user_id));
}

// LE PAYWALL DE L'INFOLETTRE (17 décembre 2026). L'infolettre de l'Assemblée est réservée aux
// abonné·e·s. Les comptes rendus des villes restent gratuits pour tout le monde : les volets de
// ville vivent de leurs commandites.
export const exigeAbonnement = (ville) => ville === ASSEMBLEE;

// Un abonnement actif pour ce compte ? Faux sans compte : le formulaire public n'en crée pas, et
// une inscription sans compte ne peut pas être rattachée à un paiement.
export async function abonnementActif(userId) {
  if (!/^[0-9a-f-]{36}$/.test(String(userId ?? ''))) return false;
  const lignes = await supabase(`/rest/v1/abonnements?user_id=eq.${userId}&select=*`);
  return (lignes ?? []).some(estActive);
}

// Qui a le droit de recevoir ce numéro. Une ville : tout le monde. L'Assemblée : les inscriptions
// d'avant le paywall (acces_acquis, posé une fois par supabase-schema-infolettre-paywall.sql) et
// les abonnements actifs au moment de l'envoi.
export async function ayantsDroit(ville, lot) {
  if (!exigeAbonnement(ville)) return lot;
  const aVerifier = lot.filter((i) => !i.acces_acquis);
  const abonnes = aVerifier.length ? await abonnesParmi(aVerifier) : new Set();
  return lot.filter((i) => i.acces_acquis || abonnes.has(i.user_id));
}

// Le courriel, prêt à partir : le bandeau de bienvenue (s'il y a lieu) et les liens de désinscription.
// Un numéro qui porte la section « Pour les abonné·e·s » (api/_section-abonnes.js, l'infolettre de
// l'Assemblée) garde la version complète pour un·e abonné·e, l'aperçu pour les autres. Les comptes
// rendus des villes n'en ont pas : ils partent tels quels.
export function composer(numero, { id, bienvenue, abonne = false, projets = '', consultations = '' }) {
  const mensuel = (numero.type ?? 'mensuel') === 'mensuel';
  const quoi = nomComplet({ ville: numero.ville, type: numero.type ?? 'mensuel', arrondissement: numero.arrondissement ?? '' });
  const bandeau = bienvenue
    ? `<tr><td style="padding:18px 0 0"><div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;padding:14px 16px;border-radius:10px;background:#E8F6EE;border:1px solid #9FD9B6;font-size:15px;line-height:1.55;color:#16191D">👋 <strong>Bienvenue !</strong> Voici le plus récent courriel de « ${echapper(quoi)} »${mensuel ? `, celui ${echapper(deMois(numero.mois))}` : ''}. <strong>Le prochain arrive ${mensuel ? echapper(prochainEnvoiDe(numero.ville)) : 'après la prochaine séance'}.</strong></div></td></tr>`
    : '';
  const pied = `<br><br>Vous recevez ce courriel parce que vous vous y êtes inscrit sur dossierquebec.ca.
    <a href="${lienSigne('desinscrire', [id])}" style="color:#5B6470">Ne plus recevoir « ${echapper(quoi)} »</a> ·
    <a href="${lienSigne('desinscrire', [id], '&tout=1')}" style="color:#5B6470">me désinscrire de tout</a>`;
  const html = aUneSection(numero.html) ? choisirVersion(numero.html, abonne) : numero.html;
  // <!--PROJETS--> (14 nov. 2026) : les projets de ville suivis par ce compte (api/_projets-suivis.js).
  // Juste avant : les consultations publiques à venir de la ville (api/_consultations-ville.js, 16 nov. 2026).
  return html.replace('<!--BANDEAU-->', bandeau).replace('<!--PROJETS-->', consultations + projets).replace('<!--DESINSCRIPTION-->', pied);
}

// À la confirmation (ou à la case cochée dans Mes dossiers) : le plus récent compte rendu de chaque
// ville, avec le bandeau de bienvenue. Sans compte rendu publié, un court mot qui dit quand il arrive.
export async function envoyerBienvenue(inscriptions) {
  if (!inscriptions.length) return 0;
  const messages = [];
  const envoyesPour = new Map(); // mois → ids
  let abonnes = null; // cherchés une fois, seulement si un numéro porte la section abonné·e·s
  for (const i of inscriptions) {
    const numero = await dernierNumero(i);
    const quoi = nomComplet(i);
    if (numero) {
      if (!abonnes && aUneSection(numero.html)) abonnes = await abonnesParmi(inscriptions);
      // Un droit acquis (17 déc. 2026) reçoit la version complète, comme à l'envoi mensuel.
      const abonne = Boolean(abonnes?.has(i.user_id) || i.acces_acquis);
      const projets = numero.html.includes('<!--PROJETS-->') ? (await blocsProjetsSuivis(numero, [i])).get(i.user_id) ?? '' : '';
      const consultations = numero.html.includes('<!--PROJETS-->') ? await blocConsultations(numero.ville) : '';
      messages.push({ a: i.email, sujet: `Bienvenue — ${numero.titre}`, html: composer(numero, { id: i.id, bienvenue: true, abonne, projets, consultations }), desinscription: lienSigne('desinscrire', [i.id]) });
      envoyesPour.set(numero.mois, [...(envoyesPour.get(numero.mois) ?? []), i.id]);
    } else {
      const quand = (i.type ?? 'mensuel') === 'mensuel' ? prochainEnvoiDe(i.ville) : 'après la prochaine séance';
      messages.push({
        a: i.email,
        sujet: `Inscription confirmée — ${quoi}`,
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#16191D;line-height:1.55"><h1 style="font-size:20px;color:#0B8A4B">📬 C'est confirmé</h1><p>Vous recevrez « ${echapper(quoi)} ». <strong>Le premier arrive ${echapper(quand)}.</strong></p><p style="font-size:13px;color:#5B6470">En attendant : <a href="${pageDe(i.ville)}" style="color:#0B8A4B">${i.ville === ASSEMBLEE ? "ce qui se passe à l'Assemblée nationale" : 'les décisions de la Ville'}</a>. <a href="${lienSigne('desinscrire', [i.id])}" style="color:#5B6470">Me désinscrire</a></p></div>`,
        desinscription: lienSigne('desinscrire', [i.id]),
      });
    }
  }
  await envoyerCourriels(messages);
  for (const [mois, ids] of envoyesPour) {
    await supabase(`/rest/v1/infolettre_inscriptions?id=in.(${ids.join(',')})`, { methode: 'PATCH', corps: { dernier_mois: mois }, entetes: { Prefer: 'return=minimal' } });
  }
  return messages.length;
}

// Le cron : chaque compte rendu publié et pas encore parti, aux inscrits confirmés qui ne l'ont pas
// reçu (ceux qui l'ont eu en bienvenue sont sautés), `plafond` au plus (le garde-fou du jour).
export async function envoyerNumerosEnAttente(plafond = PAR_JOUR) {
  const rapport = { numeros: 0, envoyes: 0, sautes: 0, termines: 0, plafond };
  if (plafond <= 0) return rapport;
  const numeros = await supabase(`/rest/v1/infolettre_numeros?site=eq.${CODE_SITE}&publie_le=not.is.null&envoye_le=is.null&select=ville,type,arrondissement,mois,titre,html,envoyes&order=mois`);
  if (!numeros.length) return rapport;
  let reste = Math.min(plafond, PAR_JOUR);
  for (const numero of numeros) {
    if (reste <= 0) break;
    rapport.numeros++;
    const inscrits = await supabase(`/rest/v1/infolettre_inscriptions?site=eq.${CODE_SITE}&ville=eq.${numero.ville}&type=eq.${numero.type ?? 'mensuel'}&arrondissement=eq.${numero.arrondissement ?? ''}&statut=eq.confirme&or=(dernier_mois.is.null,dernier_mois.lt.${numero.mois})&select=id,email,user_id,acces_acquis&order=confirme_le&limit=${reste + 1}`);
    const lot = inscrits.slice(0, reste);
    let partis = 0;
    if (lot.length) {
      // Le droit de recevoir et le statut d'abonnement se lisent au moment de l'envoi, lot par lot.
      // Quelqu'un qui a cessé de payer est sauté ici, sans être désinscrit : il revient dès qu'il
      // reprend son abonnement.
      const destinataires = await ayantsDroit(numero.ville, lot);
      rapport.sautes += lot.length - destinataires.length;
      if (destinataires.length) {
        const abonnes = aUneSection(numero.html) ? await abonnesParmi(destinataires) : new Set();
        const projets = numero.html.includes('<!--PROJETS-->') ? await blocsProjetsSuivis(numero, destinataires) : new Map();
        const consultations = numero.html.includes('<!--PROJETS-->') ? await blocConsultations(numero.ville) : '';
        await envoyerCourriels(destinataires.map((i) => ({ a: i.email, sujet: numero.titre, html: composer(numero, { id: i.id, bienvenue: false, abonne: abonnes.has(i.user_id) || Boolean(i.acces_acquis), projets: projets.get(i.user_id) ?? '', consultations }), desinscription: lienSigne('desinscrire', [i.id]) })));
      }
      // `dernier_mois` sur TOUT le lot, les sautés compris : ce numéro est traité pour eux, sinon la
      // même requête les ramènerait à chaque passage du cron. Un numéro manqué ne se rattrape pas.
      await supabase(`/rest/v1/infolettre_inscriptions?id=in.(${lot.map((i) => i.id).join(',')})`, { methode: 'PATCH', corps: { dernier_mois: numero.mois }, entetes: { Prefer: 'return=minimal' } });
      partis = destinataires.length;
      reste -= partis;
      rapport.envoyes += partis;
    }
    const termine = inscrits.length <= lot.length;
    await supabase(`/rest/v1/infolettre_numeros?site=eq.${CODE_SITE}&ville=eq.${numero.ville}&type=eq.${numero.type ?? 'mensuel'}&arrondissement=eq.${numero.arrondissement ?? ''}&mois=eq.${numero.mois}`, {
      methode: 'PATCH',
      corps: { envoyes: (numero.envoyes ?? 0) + partis, updated_at: new Date().toISOString(), ...(termine ? { envoye_le: new Date().toISOString() } : {}) },
      entetes: { Prefer: 'return=minimal' },
    });
    if (termine) rapport.termines++;
  }
  return rapport;
}
