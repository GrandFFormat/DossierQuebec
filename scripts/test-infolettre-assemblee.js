// Essai hors ligne de l'infolettre de l'Assemblée nationale (21 oct. 2026) : le numéro de février
// 2026 fabriqué avec les vraies données (scripts/infolettre-assemblee.js), un mois vide, la
// publication idempotente (--si-nouveau), puis l'inscription, la confirmation, la bienvenue et la
// désinscription par api/infolettre.js. fetch est remplacé : rien ne part vers Supabase ni Resend.
// Écrit les deux versions du numéro de février 2026 dans %TEMP%\infolettre-assemblee\.
//   node scripts/test-infolettre-assemblee.js

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.SUPABASE_URL = 'https://supabase.simule';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle-simulee';
process.env.RESEND_API_KEY = 'cle-simulee';
process.env.DIGEST_FROM = 'essai@exemple.test';
process.env.CRON_SECRET = 'secret-simule';
process.env.PUBLIC_SITE_URL = 'https://site.simule';

const racine = fileURLToPath(new URL('..', import.meta.url));
const lire = (chemin) => JSON.parse(readFileSync(join(racine, chemin), 'utf8'));
// Les votes de février 2026 sont ceux de la 43e : depuis le 1er déc. 2026, data/votes.json ne garde que la 44e
// (scrapers/votes.js). On lit donc la dernière copie complète de la 43e dans git (commit c684138a).
const votes43 = JSON.parse(execFileSync('git', ['show', 'c684138a:data/votes.json'], { cwd: racine, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }));
const bills43 = JSON.parse(execFileSync('git', ['show', 'c684138a:data/bills.json'], { cwd: racine, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }));
const donnees = { bills: bills43, votes: votes43, consultations: lire('api/consultations-data.json') };

const { fabriquerNumero, publier, moisPrecedent } = await import('./infolettre-assemblee.js');

// 1. Février 2026.
const fev = fabriquerNumero('2026-02', donnees);
assert.ok(fev, 'février 2026 a un numéro');
const c = fev.chiffres;
assert.equal(c.presentes.length, 7);
assert.equal(c.sanctionnes.length, 2);
assert.deepEqual(c.sanctionnes.map((x) => x.b.num).sort((a, b) => a - b), [19, 111]);
assert.equal(c.votes.length, 26);
assert.deepEqual(c.etapes.map((x) => `${x.v.stage} ${x.v.billNum}`), ['Adoption du principe 9', 'Adoption 19']);
assert.equal(c.section.memoires.total, 436);
assert.ok(fev.html.includes('Source : Assemblée nationale du Québec'));
assert.ok(fev.html.includes('https://dossierquebec.ca/projets-de-loi/19-43-2'), 'lien vers la page du site');
assert.ok(fev.html.includes('<!--BANDEAU-->') && fev.html.includes('<!--DESINSCRIPTION-->') && fev.html.includes('<!--ABONNES:COMPLET-->'));
assert.ok(fev.html.includes('Ce numéro couvre tout le mois de février 2026.'));
assert.ok(!/résumé|IA\b/.test(fev.html), 'aucun texte d’IA');

// 2. Un mois vide : pas de numéro. Novembre 2026 avec une séance le 17 : l'intro le dit.
assert.equal(fabriquerNumero('2026-09', donnees), null);
assert.equal(moisPrecedent(new Date('2026-12-01T08:00:00Z')), '2026-11');
const dec = fabriquerNumero('2026-12', { ...donnees, votes: { votes: [{ legislature: 44, session: 1, num: 1, date: '2026-12-02', stage: 'Motion sans préavis', billNum: null, subject: 'Motion simulée', url: 'https://www.assnat.qc.ca/simule', pour: [{ assnatId: 1, party: 'CAQ' }], contre: [], abstentions: [], totals: { pour: 1, contre: 0, abstentions: 0 } }] } });
assert.ok(dec.html.includes('commencé à siéger le 1er décembre 2026'));

// 3. La publication, deux fois de suite avec --si-nouveau : une seule ligne.
let lignes = [];
const courriels = [];
let inscriptions = [];
const ABONNE = '11111111-1111-1111-1111-111111111111';
let connecte = null;   // { id, email } : le compte que le faux Supabase reconnaît
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  const json = (corps, status = 200) => ({ ok: status < 300, status, json: async () => corps, text: async () => (corps == null ? '' : JSON.stringify(corps)) });
  if (url.startsWith('https://api.resend.com/')) { courriels.push(...JSON.parse(opts.body)); return json({ data: [] }); }
  const u = new URL(url);
  const methode = opts.method ?? 'GET';
  const corps = opts.body ? JSON.parse(opts.body) : null;
  const egal = (cle) => { const v = u.searchParams.get(cle); return v?.startsWith('eq.') ? v.slice(3) : null; };
  if (u.pathname === '/rest/v1/infolettre_numeros') {
    if (methode === 'POST') { for (const l of corps) { lignes = lignes.filter((x) => x.mois !== l.mois); lignes.push({ ...l, envoyes: 0 }); } return json(null, 201); }
    if (methode === 'PATCH') return json(null);
    return json(lignes.filter((l) => (!egal('ville') || l.ville === egal('ville')) && (!egal('mois') || l.mois === egal('mois')) && (!u.searchParams.has('publie_le') || l.publie_le)).sort((a, b) => b.mois.localeCompare(a.mois)));
  }
  if (u.pathname === '/rest/v1/infolettre_inscriptions') {
    const ids = /id=in\.\(([^)]*)\)/.exec(decodeURIComponent(url))?.[1]?.split(',');
    if (methode === 'POST') {
      const nouvelles = corps.map((l, i) => {
        const e = inscriptions.find((x) => x.email === l.email && x.ville === l.ville && x.type === l.type);
        if (e) { Object.assign(e, l); return e; }
        const n = { id: `aaaaaaaa-0000-0000-0000-00000000000${inscriptions.length + 1}`, arrondissement: '', langue: 'fr', user_id: null, ...l };
        inscriptions.push(n);
        return n;
      });
      return json(nouvelles);
    }
    if (methode === 'PATCH') { for (const l of inscriptions) if (ids?.includes(l.id) || (egal('email') && l.email === egal('email'))) Object.assign(l, corps); return json(null); }
    if (ids) return json(inscriptions.filter((l) => ids.includes(l.id)));
    if (egal('email')) return json(inscriptions.filter((l) => l.email === decodeURIComponent(egal('email'))));
    return json([]); // le garde-fou « 30 par heure »
  }
  // Seul ABONNE paie : le filtre user_id est respecté, sinon tout compte passerait pour abonné.
  if (u.pathname === '/rest/v1/abonnements') return json(url.includes(ABONNE) ? [{ user_id: ABONNE, statut: 'actif', fin: null }] : []);
  if (u.pathname === '/auth/v1/user') return connecte ? json(connecte) : json(null, 401);
  throw new Error(`requête imprévue : ${methode} ${url}`);
};

assert.equal(await publier('2026-02', fev, { siNouveau: true }), 'publie');
assert.equal(await publier('2026-02', fev, { siNouveau: true }), 'deja');
assert.equal(lignes.length, 1);
assert.equal(lignes[0].ville, 'assemblee');

// 4. Inscription, confirmation (bienvenue avec le dernier numéro), désinscription.
const { default: handler } = await import('../api/infolettre.js');
const { idsSignes, lienSigne } = await import('../api/_infolettre.js');
const appel = async (query, { method = 'GET', body = null } = {}) => {
  const r = { code: 0, corps: null, entetes: {} };
  const res = { setHeader: (k, v) => { r.entetes[k] = v; }, status(c) { r.code = c; return this; }, json(x) { r.corps = x; return this; }, send(x) { r.corps = x; return this; } };
  await handler({ query, method, headers: connecte ? { authorization: 'Bearer jeton-simule' } : {}, body }, res);
  return r;
};
let r = await appel({ action: 'etat' });
const offre = r.corps.villes.find((v) => v.cle === 'assemblee');
assert.ok(offre && offre.offre.length === 1 && offre.offre[0].cle === 'mensuel', 'une seule sorte pour l’Assemblée');

// LE PAYWALL (17 déc. 2026) : l'infolettre de l'Assemblée est réservée aux abonné·e·s, et à
// l'adresse même du compte abonné. Un visiteur anonyme est refusé avant tout courriel.
const avantRefus = courriels.length;
r = await appel({ action: 'inscrire' }, { method: 'POST', body: { email: 'lecteur@exemple.test', choix: [{ ville: 'assemblee', type: 'mensuel', langue: 'fr' }] } });
assert.equal(r.code, 402, 'un anonyme ne s’inscrit pas à l’Assemblée');
assert.ok(String(r.corps?.abonnement ?? '').includes('/abonnement'), 'le refus mène à l’abonnement');
assert.equal(inscriptions.length, 0, 'rien n’est écrit');
assert.equal(courriels.length, avantRefus, 'aucun courriel de confirmation ne part');

// Une ville reste ouverte à tout le monde.
r = await appel({ action: 'inscrire' }, { method: 'POST', body: { email: 'lecteur@exemple.test', choix: [{ ville: 'quebec', type: 'mensuel', langue: 'fr' }] } });
assert.equal(r.code, 200, 'une ville ne demande pas d’abonnement');
const lienVille = new URL(/href="([^"]*action=confirmer[^"]*)"/.exec(courriels.at(-1).html)[1].replace(/&amp;/g, '&'));
assert.ok(idsSignes('confirmer', lienVille.searchParams.get('ids'), lienVille.searchParams.get('s')));
r = await appel({ action: 'confirmer', ids: lienVille.searchParams.get('ids'), s: lienVille.searchParams.get('s') });
assert.equal(r.code, 200, 'le lien de confirmation marche toujours');
assert.equal(inscriptions.find((i) => i.ville === 'quebec').statut, 'confirme');

// L'abonné·e, connecté·e avec l'adresse de son compte : l'adresse est déjà vérifiée, donc
// l'inscription est confirmée sur-le-champ et le dernier numéro part.
connecte = { id: ABONNE, email: 'lecteur@exemple.test' };
r = await appel({ action: 'inscrire' }, { method: 'POST', body: { email: 'lecteur@exemple.test', choix: [{ ville: 'assemblee', type: 'mensuel', langue: 'fr' }, { ville: 'assemblee', type: 'conseil' }] } });
assert.equal(r.code, 200, 'un abonné s’inscrit à l’Assemblée');
const asm = inscriptions.filter((i) => i.ville === 'assemblee');
assert.equal(asm.length, 1, 'la sorte « conseil » est refusée pour l’Assemblée');
assert.equal(asm[0].statut, 'confirme');
assert.equal(asm[0].acces_acquis, false, 'une inscription neuve n’hérite pas du droit acquis');
const bienvenue = courriels.at(-1);
assert.ok(bienvenue.subject.startsWith('Bienvenue'), 'la bienvenue part');
assert.ok(bienvenue.html.includes('Les organismes les plus actifs') && !bienvenue.html.includes('Voir l’abonnement'), 'bienvenue : la version abonnée');
assert.equal(asm[0].dernier_mois, '2026-02');
inscriptions = asm;

// LE DROIT ACQUIS. Une inscription d'avant le paywall reçoit sans payer et doit pouvoir
// sauvegarder ses préférences, ne serait-ce que pour se retirer d'une ville.
inscriptions = [{ id: 'aaaaaaaa-0000-0000-0000-000000000099', email: 'ancien@exemple.test', ville: 'assemblee', type: 'mensuel', arrondissement: '', langue: 'fr', statut: 'confirme', user_id: null, acces_acquis: true, dernier_mois: '2026-02' }];
connecte = { id: 'cccccccc-0000-0000-0000-000000000001', email: 'ancien@exemple.test' };   // compte sans abonnement
r = await appel({ action: 'preferences' }, { method: 'POST', body: { choix: [{ ville: 'assemblee', type: 'mensuel', actif: true }] } });
assert.equal(r.code, 200, 'un droit acquis sauvegarde ses préférences sans payer');
assert.equal(inscriptions[0].acces_acquis, true, 'et le garde');
assert.equal(inscriptions[0].statut, 'confirme');

// Se désinscrire l'éteint : il ne revient pas gratuitement.
r = await appel({ action: 'preferences' }, { method: 'POST', body: { choix: [{ ville: 'assemblee', type: 'mensuel', actif: false }] } });
assert.equal(r.code, 200);
assert.equal(inscriptions[0].statut, 'desinscrit');
assert.equal(inscriptions[0].acces_acquis, false, 'la désinscription éteint le droit acquis');
r = await appel({ action: 'preferences' }, { method: 'POST', body: { choix: [{ ville: 'assemblee', type: 'mensuel', actif: true }] } });
assert.equal(r.code, 402, 'un ancien désinscrit doit payer pour revenir');
connecte = null;

const d = new URL(lienSigne('desinscrire', [inscriptions[0].id]));
r = await appel({ action: 'desinscrire', ids: d.searchParams.get('ids'), s: d.searchParams.get('s') });
assert.equal(r.code, 200);
assert.equal(inscriptions[0].statut, 'desinscrit');

// Sans numéro publié : le court mot dit quand part le premier.
lignes = [];
courriels.length = 0;
const { envoyerBienvenue } = await import('../api/_infolettre.js');
await envoyerBienvenue([{ id: 'aaaaaaaa-0000-0000-0000-000000000009', email: 'nouveau@exemple.test', ville: 'assemblee', type: 'mensuel', arrondissement: '', langue: 'fr' }]);
if (new Date().toISOString().slice(0, 7) < '2026-12') assert.ok(courriels[0].html.includes('au début de décembre 2026'));
assert.ok(courriels[0].html.includes('https://site.simule/"'));

// 5. Les deux versions du numéro de février 2026, à regarder.
const { composer } = await import('../api/_infolettre.js');
const numero = { ville: 'assemblee', type: 'mensuel', arrondissement: '', mois: '2026-02', titre: fev.titre, html: fev.html };
const dossier = join(tmpdir(), 'infolettre-assemblee');
mkdirSync(dossier, { recursive: true });
writeFileSync(join(dossier, '2026-02-abonne.html'), composer(numero, { id: 'aaaaaaaa-0000-0000-0000-000000000001', bienvenue: false, abonne: true }));
writeFileSync(join(dossier, '2026-02-non-abonne.html'), composer(numero, { id: 'aaaaaaaa-0000-0000-0000-000000000001', bienvenue: false, abonne: false }));
console.log(`infolettre de l'Assemblée : tous les essais passent ; courriels dans ${dossier}`);
