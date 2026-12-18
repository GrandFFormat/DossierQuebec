// Essai hors ligne de L'ENVOI de l'infolettre (18 déc. 2026) : envoyerNumerosEnAttente() de
// api/_infolettre.js, le maillon du module « L'abonnement » qu'aucun essai ne couvrait.
//
// La fonction elle-même a déjà servi en vrai : sa requête ne filtre pas sur la ville, donc les 99
// numéros partis aux villes sont passés par là. Ce qui n'a jamais tourné, c'est son chemin PAYANT.
// Les villes sont gratuites, alors exigeAbonnement() répondait faux, ayantsDroit() laissait tout
// passer sans lire acces_acquis ni la table abonnements, et choisirVersion() ne servait pas (un
// compte rendu de ville n'a pas de section abonné·e·s). Aucun numéro d'assemblée n'a encore été
// publié : novembre 2026 était vide, l'Assemblée était dissoute. Le premier sort le 1er janvier.
//
//   node scripts/test-infolettre-envoi.js
//
// fetch est remplacé : rien ne part vers Supabase ni Resend. Ce qui est vérifié, dans l'ordre :
//   1. le paywall à l'envoi      — droit acquis et abonnement actif reçoivent, les autres sont sautés
//   2. les deux versions         — l'ayant droit reçoit <!--ABONNES:COMPLET-->, jamais l'aperçu
//   3. pas de rattrapage en boucle — dernier_mois est posé sur TOUT le lot, les sautés compris
//   4. la comptabilité du numéro — envoyes et envoye_le
//   5. le plafond du jour        — un lot partiel ne marque pas le numéro terminé
//   6. le cloisonnement par site — un numéro ou un inscrit d'un autre site n'est jamais touché
//   7. une infolettre de ville   — gratuite : tout le monde reçoit, sans section abonné·e·s
//   8. le lien de désinscription — signé en HMAC avec CRON_SECRET

import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://supabase.simule';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle-simulee';
process.env.RESEND_API_KEY = 'cle-simulee';
process.env.DIGEST_FROM = 'essai@exemple.test';
process.env.CRON_SECRET = 'secret-simule';
process.env.PUBLIC_SITE_URL = 'https://site.simule';

const { envoyerNumerosEnAttente, CODE_SITE } = await import('../api/_infolettre.js');

const ABONNE = '11111111-1111-1111-1111-111111111111';
const PAS_ABONNE = '22222222-2222-2222-2222-222222222222';

const htmlAssemblee =
  '<!--BANDEAU-->Le mois à l\'Assemblée.' +
  '<!--ABONNES:COMPLET-->LES CHIFFRES DÉTAILLÉS<!--/ABONNES:COMPLET-->' +
  '<!--ABONNES:APERCU-->Réservé aux abonné·e·s<!--/ABONNES:APERCU-->' +
  '<!--DESINSCRIPTION-->';
const htmlVille = '<!--BANDEAU-->Le conseil de Montréal.<!--DESINSCRIPTION-->';

let numeros = [];
let inscriptions = [];
let courriels = [];

// Le faux Supabase : il respecte les filtres dont dépend la justesse de l'envoi (site, ville,
// statut, dernier_mois, limit). Un filtre ignoré ici ferait passer un test qui ment.
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  const json = (corps, status = 200) => ({ ok: status < 300, status, json: async () => corps, text: async () => (corps == null ? '' : JSON.stringify(corps)) });
  if (url.startsWith('https://api.resend.com/')) { courriels.push(...JSON.parse(opts.body)); return json({ data: [] }); }
  const u = new URL(url);
  const methode = opts.method ?? 'GET';
  const corps = opts.body ? JSON.parse(opts.body) : null;
  const egal = (cle) => { const v = u.searchParams.get(cle); return v?.startsWith('eq.') ? decodeURIComponent(v.slice(3)) : null; };
  const ids = /id=in\.\(([^)]*)\)/.exec(decodeURIComponent(url))?.[1]?.split(',').filter(Boolean);

  if (u.pathname === '/rest/v1/infolettre_numeros') {
    // Un filtre absent veut dire « tous », comme PostgREST. Sinon, retirer `site=eq.` du code
    // ferait rendre une liste VIDE au lieu de la liste de tous les sites, et l'essai du
    // cloisonnement (point 6) passerait pour une mauvaise raison.
    const vise = (n) => (!egal('site') || n.site === egal('site')) && (!egal('ville') || n.ville === egal('ville')) && (!egal('mois') || n.mois === egal('mois'));
    if (methode === 'PATCH') { for (const n of numeros) if (vise(n)) Object.assign(n, corps); return json(null); }
    return json(numeros.filter((n) => vise(n) && n.publie_le && !n.envoye_le).sort((a, b) => a.mois.localeCompare(b.mois)));
  }

  if (u.pathname === '/rest/v1/infolettre_inscriptions') {
    if (methode === 'PATCH') { for (const i of inscriptions) if (ids?.includes(i.id)) Object.assign(i, corps); return json(null); }
    const avant = /dernier_mois\.lt\.([0-9-]+)/.exec(decodeURIComponent(url))?.[1] ?? null;
    const limite = Number(u.searchParams.get('limit') ?? 1e9);
    return json(inscriptions
      .filter((i) => (!egal('site') || i.site === egal('site')) && i.ville === egal('ville') && (i.type ?? 'mensuel') === egal('type')
        && (i.arrondissement ?? '') === (egal('arrondissement') ?? '') && i.statut === egal('statut')
        && (avant == null || i.dernier_mois == null || i.dernier_mois < avant))
      .sort((a, b) => String(a.confirme_le).localeCompare(String(b.confirme_le)))
      .slice(0, limite)
      .map(({ id, email, user_id, acces_acquis }) => ({ id, email, user_id, acces_acquis })));
  }

  if (u.pathname === '/rest/v1/abonnements') return json(url.includes(ABONNE) ? [{ user_id: ABONNE, statut: 'actif', fin: null }] : []);
  throw new Error(`requête imprévue : ${methode} ${url}`);
};

const inscrire = (n, extra) => ({ id: `aaaaaaaa-0000-0000-0000-${String(n).padStart(12, '0')}`, site: CODE_SITE, ville: 'assemblee', type: 'mensuel', arrondissement: '', langue: 'fr', statut: 'confirme', confirme_le: `2026-12-0${n}`, dernier_mois: null, user_id: null, acces_acquis: false, ...extra });

// ─── 1 à 4. Le paywall, les deux versions, dernier_mois et la comptabilité ───────────────────
numeros = [{ site: CODE_SITE, ville: 'assemblee', type: 'mensuel', arrondissement: '', mois: '2026-12', langue: 'fr', titre: "L'Assemblée en décembre 2026", html: htmlAssemblee, publie_le: '2026-12-18T00:00:00Z', envoye_le: null, envoyes: 0 }];
inscriptions = [
  inscrire(1, { email: 'acquis@test.ca', acces_acquis: true }),
  inscrire(2, { email: 'paie@test.ca', user_id: ABONNE }),
  inscrire(3, { email: 'ne-paie-plus@test.ca', user_id: PAS_ABONNE }),
  inscrire(4, { email: 'sans-compte@test.ca' }),
  inscrire(5, { email: 'alberta@test.ca', site: 'ab', acces_acquis: true }),
];
courriels = [];

let r = await envoyerNumerosEnAttente();
assert.equal(r.numeros, 1, 'un seul numéro ramassé');
assert.equal(r.envoyes, 2, 'seuls le droit acquis et l’abonné actif reçoivent');
assert.equal(r.sautes, 2, 'celui qui ne paie plus et celui sans compte sont sautés');
assert.equal(r.termines, 1);
assert.deepEqual(courriels.map((c) => c.to).flat().sort(), ['acquis@test.ca', 'paie@test.ca']);
for (const c of courriels) {
  assert.ok(c.html.includes('LES CHIFFRES DÉTAILLÉS'), 'un ayant droit reçoit la version complète');
  assert.ok(!c.html.includes('Réservé aux abonné·e·s'), 'et jamais l’aperçu');
  assert.ok(!c.html.includes('<!--ABONNES'), 'les balises ne partent pas dans le courriel');
  assert.match(c.html, /\/api\/unsubscribe\?|action=desinscrire/, 'le courriel porte un lien de désinscription');
  assert.match(c.html, /[&?]s=[0-9a-f]{64}/, 'ce lien est signé en HMAC');
}
// Les sautés aussi portent dernier_mois : sans ça, le cron les reprendrait chaque matin pour rien.
for (const n of [1, 2, 3, 4]) assert.equal(inscriptions[n - 1].dernier_mois, '2026-12', `inscription ${n} marquée`);
assert.equal(inscriptions[4].dernier_mois, null, "l'inscrit albertain n'est pas touché");
assert.equal(numeros[0].envoyes, 2);
assert.ok(numeros[0].envoye_le, 'le numéro est marqué terminé');

// Un deuxième passage ne renvoie rien : le numéro est fini.
courriels = [];
r = await envoyerNumerosEnAttente();
assert.equal(r.numeros, 0);
assert.equal(courriels.length, 0);

// ─── 5. Le plafond du jour ───────────────────────────────────────────────────────────────────
numeros = [{ site: CODE_SITE, ville: 'assemblee', type: 'mensuel', arrondissement: '', mois: '2027-01', langue: 'fr', titre: "L'Assemblée en janvier 2027", html: htmlAssemblee, publie_le: '2027-02-01T00:00:00Z', envoye_le: null, envoyes: 0 }];
for (const i of inscriptions) i.dernier_mois = null;
courriels = [];

r = await envoyerNumerosEnAttente(1);
assert.equal(r.envoyes, 1, 'le plafond borne le lot');
assert.equal(courriels.length, 1);
assert.equal(numeros[0].envoyes, 1);
assert.ok(!numeros[0].envoye_le, "un lot partiel ne marque pas le numéro terminé : le reste part demain");
assert.equal(r.termines, 0);

// Le lendemain, sans plafond : le reste part et le numéro se termine.
courriels = [];
r = await envoyerNumerosEnAttente();
assert.equal(r.envoyes, 1, "l'autre ayant droit reçoit au passage suivant");
assert.equal(numeros[0].envoyes, 2);
assert.ok(numeros[0].envoye_le);

// Plafond à zéro : rien ne bouge.
courriels = [];
assert.deepEqual(await envoyerNumerosEnAttente(0), { numeros: 0, envoyes: 0, sautes: 0, termines: 0, plafond: 0 });
assert.equal(courriels.length, 0);

// ─── 6. Le cloisonnement par site ────────────────────────────────────────────────────────────
// Un numéro publié par un autre site ne doit JAMAIS être ramassé ici : c'est ce qui aurait fait
// poster à DossierQuébec les numéros d'une autre province avant la séparation du 17 déc. 2026.
numeros = [{ site: 'ab', ville: 'assemblee', type: 'mensuel', arrondissement: '', mois: '2026-12', langue: 'fr', titre: 'Alberta', html: htmlAssemblee, publie_le: '2026-12-18T00:00:00Z', envoye_le: null, envoyes: 0 }];
for (const i of inscriptions) i.dernier_mois = null;
courriels = [];

r = await envoyerNumerosEnAttente();
assert.equal(r.numeros, 0, "le numéro d'un autre site est invisible");
assert.equal(courriels.length, 0);
assert.equal(numeros[0].envoyes, 0);

// ─── 7. Une infolettre de ville : gratuite pour tout le monde ────────────────────────────────
numeros = [{ site: CODE_SITE, ville: 'montreal', type: 'mensuel', arrondissement: '', mois: '2026-12', langue: 'fr', titre: 'Montréal en décembre', html: htmlVille, publie_le: '2026-12-18T00:00:00Z', envoye_le: null, envoyes: 0 }];
inscriptions = [
  inscrire(6, { email: 'mtl-sans-compte@test.ca', ville: 'montreal' }),
  inscrire(7, { email: 'mtl-abonne@test.ca', ville: 'montreal', user_id: ABONNE }),
];
courriels = [];

r = await envoyerNumerosEnAttente();
assert.equal(r.envoyes, 2, 'le compte rendu de ville part à tout le monde');
assert.equal(r.sautes, 0, 'aucun paywall sur les villes');
for (const c of courriels) assert.ok(!c.html.includes('ABONNES'), 'une infolettre de ville n’a pas de section abonné·e·s');

console.log(`envoi de l'infolettre : tous les essais passent (paywall, deux versions, plafond, cloisonnement par site, villes gratuites).`);
