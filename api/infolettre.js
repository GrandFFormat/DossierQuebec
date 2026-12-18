// Le compte rendu mensuel par courriel : l'inscription, par ville, et la désinscription.
//
//   GET  /api/infolettre?action=etat          (jeton facultatif) → { villes, connecte, courriel, inscriptions }
//   POST /api/infolettre?action=inscrire      { email, villes: ['quebec'] } — formulaire public
//        Connecté avec la même adresse : confirmé tout de suite (l'adresse est déjà vérifiée) et le
//        plus récent compte rendu part. Sinon : un courriel « Confirmer mon inscription ».
//   POST /api/infolettre?action=preferences   (connecté) { villes: { quebec: true } } — Mes dossiers
//   GET  /api/infolettre?action=confirmer&ids=…&s=…    le lien du courriel de confirmation
//   GET|POST /api/infolettre?action=desinscrire&ids=…&s=…[&tout=1]   le lien de chaque compte rendu
//
// Personne n'est inscrit sans l'avoir demandé et confirmé (loi anti-pourriel) ; la réponse du
// formulaire est la même qu'une adresse soit déjà inscrite ou non.

import { supabase, site } from './_alertes.js';
// Le compte derrière un jeton de session Supabase : { id, email } ou null. (Vivait dans
// api/_stripe.js, retiré avec l'abonnement payant le 27 sept. 2026.)
async function utilisateurDe(jeton) {
  if (!jeton) return null;
  const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${jeton}` },
  }).catch(() => null);
  const u = res?.ok ? await res.json() : null;
  return u?.id && /^[0-9a-f-]{36}$/.test(u.id) ? { id: u.id, email: u.email ?? '' } : null;
}
import { CODE_SITE, abonnementActif, exigeAbonnement, COURRIEL, VILLES_INFOLETTRE, LANGUES_PAR_VILLE, choixValide, deMois, dernierMois, dernierNumero, pagePdf, echapper, envoyerBienvenue, envoyerCourriels, idsSignes, lienSigne, nomComplet, offreDe, prochainEnvoiDe, pageDe, ASSEMBLEE, NOTES_INFOLETTRE } from './_infolettre.js';

const jetonDe = (req) => String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '') || null;
const corpsDe = (req) => {
  if (typeof req.body !== 'string') return req.body ?? {};
  try { return JSON.parse(req.body); } catch { return {}; }
};

function page(titre, message) {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
    <link rel="icon" type="image/svg+xml" href="/commun/dq.svg">
    <title>${titre} — DossierQuébec</title>
    <style>body{font-family:Arial,sans-serif;background:#F7F8FA;color:#16191D;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}
    .carte{background:#fff;border:1px solid #DDE2E7;border-top:5px solid #0B8A4B;border-radius:12px;padding:32px;max-width:460px;text-align:center;line-height:1.55}
    h1{font-size:21px;margin:0 0 12px}a{color:#076338;font-weight:bold}.note{font-size:13px;color:#5B6570}</style>
    </head><body><div class="carte"><h1>${titre}</h1>${message}</div></body></html>`;
}

async function inscriptionsDe(email) {
  return supabase(`/rest/v1/infolettre_inscriptions?site=eq.${CODE_SITE}&email=eq.${encodeURIComponent(email)}&select=id,email,ville,type,arrondissement,langue,statut,confirmation_envoyee_le`);
}

// La clé d'un choix dans la réponse : « quebec », « quebec:conseil », « quebec:arrondissement:beauport ».
// montreal:mensuel:fr · montreal:conseil:en · montreal:arrondissement:plateau-mont-royal:fr
const cleChoix = ({ ville, type = 'mensuel', arrondissement = '', langue = 'fr' }) =>
  [ville, type === 'mensuel' ? null : type, arrondissement || null, langue || 'fr'].filter(Boolean).join(':');

async function etat(u) {
  const inscriptions = {};
  const acquises = [];
  if (u?.email) for (const i of await inscriptionsDe(u.email.toLowerCase())) {
    inscriptions[cleChoix(i)] = i.statut;
    if (i.acces_acquis && i.statut !== 'desinscrit') acquises.push(cleChoix(i));
  }
  const cles = Object.keys(VILLES_INFOLETTRE);
  const mois = Object.fromEntries(await Promise.all(cles.map(async (c) => [c, c === ASSEMBLEE ? null : await dernierMois(c)])));
  return {
    villes: Object.entries(VILLES_INFOLETTRE).map(([cle, nom]) => ({ cle, nom, dernierMois: mois[cle], offre: offreDe(cle), abonnement: exigeAbonnement(cle), langues: LANGUES_PAR_VILLE[cle] ?? ['fr'], note: typeof NOTES_INFOLETTRE[cle] === 'string' ? NOTES_INFOLETTRE[cle] : (NOTES_INFOLETTRE[cle]?.fr ?? null),
      noteEn: typeof NOTES_INFOLETTRE[cle] === 'object' ? (NOTES_INFOLETTRE[cle]?.en ?? null) : null })),
    connecte: Boolean(u),
    courriel: u?.email ?? null,
    inscriptions,
    // Le paywall (17 déc. 2026) : l'écran a besoin de savoir quelle sorte se paie, et si la
    // personne y a droit — parce qu'elle paie, ou parce qu'elle était inscrite avant.
    abonne: await abonnementActif(u?.id),
    acquis: acquises,
  };
}

// Les choix envoyés par le navigateur, nettoyés : { ville, type, arrondissement }.
const choixDe = (corps) => {
  const bruts = Array.isArray(corps?.choix) ? corps.choix
    // Ancienne forme : { villes: ['quebec'] } = le compte rendu mensuel de ces villes.
    : (Array.isArray(corps?.villes) ? corps.villes.map((ville) => ({ ville, type: 'mensuel' })) : []);
  const vus = new Set();
  return bruts.map(choixValide).filter((c) => c && !vus.has(cleChoix(c)) && vus.add(cleChoix(c)));
};

// Confirme (ou crée confirmées) les inscriptions d'une adresse vérifiée, et envoie la bienvenue aux nouvelles.
async function confirmerPour(email, choix, { userId = null, source = 'formulaire' } = {}) {
  const existantes = await inscriptionsDe(email);
  const maintenant = new Date().toISOString();
  const nouvelles = [];
  for (const c of choix) {
    const e = existantes.find((x) => cleChoix(x) === cleChoix(c));
    if (e?.statut === 'confirme') continue;
    const [ligne] = await supabase('/rest/v1/infolettre_inscriptions?on_conflict=site,email,ville,type,arrondissement,langue', {
      methode: 'POST',
      corps: [{ site: CODE_SITE, email, ...c, statut: 'confirme', confirme_le: maintenant, desinscrit_le: null, acces_acquis: Boolean(e?.acces_acquis && e.statut !== 'desinscrit'), source, ...(userId ? { user_id: userId } : {}) }],
      entetes: { Prefer: 'resolution=merge-duplicates,return=representation' },
    });
    if (ligne) nouvelles.push(ligne);
  }
  await envoyerBienvenue(nouvelles);
  return nouvelles.length;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  for (const v of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'DIGEST_FROM', 'CRON_SECRET']) {
    if (!process.env[v]) return res.status(503).json({ erreur: `variable manquante : ${v}` });
  }
  const action = String(req.query?.action ?? '');

  // ---------- les liens des courriels : des pages ----------
  if (action === 'confirmer' || action === 'desinscrire') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const ids = idsSignes(action, req.query?.ids, req.query?.s);
    if (!ids) return res.status(400).send(page('Lien invalide', "<p>Ce lien n'est pas valide. Il a peut-être été coupé par votre logiciel de courriel.</p>"));
    try {
      const lignes = await supabase(`/rest/v1/infolettre_inscriptions?id=in.(${ids.join(',')})&select=id,email,ville,type,arrondissement,langue,statut,acces_acquis,user_id`);
      if (!lignes.length) return res.status(404).send(page('Inscription introuvable', `<p>Cette inscription n'existe plus. <a href="${site()}/">Revenir au site</a></p>`));
      const noms = (ls) => ls.map((l) => `« ${nomComplet(l)} »`).join(', ');
      // « Revenir au site » : le volet de l'inscription, pas toujours Québec (ville vérifiée par la table) ;
      // l'accueil de DossierQuébec pour l'infolettre de l'Assemblée.
      const retour = pageDe(lignes[0].ville);

      if (action === 'confirmer') {
        // Ceinture et bretelles : une ligne d'assemblée créée juste avant le paywall, sans droit
        // acquis ni abonnement, ne se confirme pas par son lien. Le refus se fait déjà à
        // l'inscription, donc ce cas ne devrait jamais se présenter.
        const sansDroit = [];
        for (const l of lignes.filter((x) => x.statut === 'en_attente' && exigeAbonnement(x.ville) && !x.acces_acquis)) {
          if (!(await abonnementActif(l.user_id))) sansDroit.push(l.id);
        }
        if (sansDroit.length) {
          return res.status(402).send(page("L'abonnement est requis", `<p>L'infolettre de l'Assemblée nationale est réservée aux abonné·e·s.</p><p><a href="${site()}/abonnement">Voir l'abonnement</a></p>`));
        }
        const aConfirmer = lignes.filter((l) => l.statut === 'en_attente');
        if (!aConfirmer.length) {
          return res.status(200).send(page('Déjà confirmé', `<p>Votre inscription à ${echapper(noms(lignes))} est déjà active.</p><p><a href="${retour}">Revenir au site</a></p>`));
        }
        await supabase(`/rest/v1/infolettre_inscriptions?id=in.(${aConfirmer.map((l) => l.id).join(',')})`, {
          methode: 'PATCH', corps: { statut: 'confirme', confirme_le: new Date().toISOString() }, entetes: { Prefer: 'return=minimal' },
        });
        await envoyerBienvenue(aConfirmer);
        const numeros = (await Promise.all(aConfirmer.map(dernierNumero))).filter(Boolean);
        const mensuel = numeros.find((n) => (n.type ?? 'mensuel') === 'mensuel');
        return res.status(200).send(page(
          "C'est confirmé 📬",
          `<p>Vous recevrez ${echapper(noms(aConfirmer))}.</p>
           <p>${numeros.length ? `<strong>Le plus récent vient de partir vers votre boîte${mensuel ? ` (celui ${echapper(deMois(mensuel.mois))})` : ''}.</strong>` : ''} ${aConfirmer.some((l) => (l.type ?? 'mensuel') === 'mensuel') ? `${mensuel ? 'Le prochain' : 'Le premier'} ${aConfirmer.every((l) => l.ville === ASSEMBLEE) ? 'numéro' : 'compte rendu du mois'} arrive ${prochainEnvoiDe(aConfirmer.find((l) => (l.type ?? 'mensuel') === 'mensuel').ville)}.` : 'Le prochain arrive après la prochaine séance.'}</p>
           <p class="note">Pas dans votre boîte d'ici quelques minutes ? Regardez dans les courriels indésirables.</p>
           <p><a href="${pageDe(aConfirmer[0].ville)}">${aConfirmer[0].ville === ASSEMBLEE ? 'Revenir à DossierQuébec' : 'Voir les décisions de la Ville'}</a></p>`
        ));
      }

      // désinscrire : cette ville, ou toutes celles de l'adresse
      // `lignes` vient du lien signé et reste toujours dans les cibles : inscriptionsDe() est filtrée
      // par site, donc elle peut ne pas retrouver une ligne plus ancienne étiquetée ailleurs.
      const autres = req.query?.tout === '1' ? await inscriptionsDe(lignes[0].email) : [];
      const cibles = [...lignes, ...autres.filter((a) => !lignes.some((l) => l.id === a.id))];
      await supabase(`/rest/v1/infolettre_inscriptions?id=in.(${cibles.map((l) => l.id).join(',')})`, {
        methode: 'PATCH', corps: { statut: 'desinscrit', desinscrit_le: new Date().toISOString(), acces_acquis: false }, entetes: { Prefer: 'return=minimal' },
      });
      if (req.method === 'POST') return res.status(200).send('ok'); // désinscription en un clic des messageries
      return res.status(200).send(page(
        "C'est fait",
        `<p>Vous ne recevrez plus ${echapper(noms(cibles))}.</p>
         <p class="note">Changé d'idée ? Réinscrivez-vous en tout temps sur l'accueil du site ou du volet de votre ville, ou dans Mon dossier.</p>
         <p><a href="${pageDe(cibles[0].ville)}">Revenir au site</a></p>`
      ));
    } catch (erreur) {
      console.error('infolettre :', action, erreur);
      return res.status(500).send(page('Erreur', '<p>Une erreur est survenue. Réessayez dans un moment.</p>'));
    }
  }

  // ---------- le dernier compte rendu d'une ville, à enregistrer en PDF ----------
  if (action === 'dernier' && req.method === 'GET') {
    const ville = String(req.query?.ville ?? '');
    const langue = req.query?.langue === 'en' ? 'en' : 'fr';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (ville === ASSEMBLEE || !Object.hasOwn(VILLES_INFOLETTRE, ville)) return res.status(404).send(page('Introuvable', '<p>Cette ville n’a pas de compte rendu.</p>'));
    try {
      const numero = await dernierNumero({ ville, langue });
      if (!numero) return res.status(404).send(page('Pas encore de compte rendu', '<p>Le premier s’en vient.</p>'));
      res.setHeader('Cache-Control', 'public, s-maxage=3600');
      return res.status(200).send(pagePdf(numero, langue));
    } catch (erreur) {
      console.error('infolettre : dernier', erreur);
      return res.status(500).send(page('Erreur', '<p>Réessayez dans un instant.</p>'));
    }
  }

  // ---------- le formulaire et Mes dossiers : du JSON ----------
  try {
    const u = await utilisateurDe(jetonDe(req));
    if (action === 'etat' && req.method === 'GET') return res.status(200).json(await etat(u));
    if (req.method !== 'POST') return res.status(405).json({ erreur: 'méthode non permise' });
    const corps = corpsDe(req);

    // LE PAYWALL (17 déc. 2026). Une nouvelle inscription à l'Assemblée exige un abonnement actif.
    // Les inscriptions d'avant gardent leur droit acquis : elles ne repassent jamais par ici, le
    // serveur ne les recrée pas. Les villes ne sont pas touchées.
    // L'adresse doit être celle du compte abonné : l'abonnement est nominatif, et une ligne créée
    // pour une adresse tierce n'aurait pas de user_id, donc son lien de confirmation serait refusé.
    const refusPaywall = async (choix, email) => {
      const payants = choix.filter((c) => exigeAbonnement(c.ville));
      if (!payants.length) return null;
      // Un droit acquis garde son inscription sans payer : il doit pouvoir sauvegarder ses
      // préférences, ne serait-ce que pour se retirer d'une ville.
      const existantes = await inscriptionsDe(email);
      const acquis = (c) => existantes.some((e) => cleChoix(e) === cleChoix(c) && e.acces_acquis && e.statut !== 'desinscrit');
      if (payants.every(acquis)) return null;
      const refus = { erreur: "l'infolettre de l'Assemblée est réservée aux abonné·e·s", abonnement: `${site()}/abonnement` };
      if (!u?.email || u.email.toLowerCase() !== String(email ?? '').toLowerCase()) return refus;
      return (await abonnementActif(u.id)) ? null : refus;
    };

    if (action === 'inscrire') {
      if (corps.site_web) return res.status(200).json({ ok: true, attente: true }); // pot de miel : un robot
      const email = String(corps.email ?? '').trim().toLowerCase();
      const choix = choixDe(corps);
      if (!COURRIEL.test(email)) return res.status(400).json({ erreur: 'adresse invalide' });
      if (!choix.length) return res.status(400).json({ erreur: 'choisissez au moins un courriel' });
      const refus = await refusPaywall(choix, email);
      if (refus) return res.status(402).json(refus);

      // Connecté avec cette adresse : elle est déjà vérifiée par le lien de connexion.
      if (u?.email && u.email.toLowerCase() === email) {
        await confirmerPour(email, choix, { userId: u.id });
        return res.status(200).json({ ok: true, confirme: true, prochain: prochainEnvoiDe(choix[0].ville) });
      }

      // Garde-fous contre l'envoi de courriels de confirmation à la chaîne : 10 minutes par adresse,
      // 30 par heure en tout.
      const existantes = await inscriptionsDe(email);
      const recent = existantes.some((e) => e.confirmation_envoyee_le && Date.now() - new Date(e.confirmation_envoyee_le) < 10 * 60e3);
      const heure = new Date(Date.now() - 3600e3).toISOString();
      const parHeure = await supabase(`/rest/v1/infolettre_inscriptions?confirmation_envoyee_le=gte.${encodeURIComponent(heure)}&select=id&limit=31`);
      if (parHeure.length > 30) return res.status(429).json({ erreur: 'trop de demandes, réessayez plus tard' });

      const aDemander = choix.filter((c) => existantes.find((e) => cleChoix(e) === cleChoix(c))?.statut !== 'confirme');
      if (aDemander.length && !recent) {
        const lignes = await supabase('/rest/v1/infolettre_inscriptions?on_conflict=site,email,ville,type,arrondissement,langue', {
          methode: 'POST',
          corps: aDemander.map((c) => ({ site: CODE_SITE, email, ...c, statut: 'en_attente', confirmation_envoyee_le: new Date().toISOString() })),
          entetes: { Prefer: 'resolution=merge-duplicates,return=representation' },
        });
        const noms = lignes.map((l) => `« ${nomComplet(l)} »`).join(', ');
        await envoyerCourriels([{
          a: email,
          sujet: lignes.length > 1 ? 'Confirmez votre inscription — les courriels de DossierQuébec' : `Confirmez votre inscription — ${nomComplet(lignes[0])}`,
          html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#16191D;line-height:1.55">
            <h1 style="font-size:21px;margin:0 0 12px;color:#0B8A4B">📬 Une dernière étape</h1>
            <p>Quelqu'un — vous, on l'espère — a demandé à recevoir ${echapper(noms)} à cette adresse.</p>
            <p style="margin:22px 0"><a href="${lienSigne('confirmer', lignes.map((l) => l.id))}" style="display:inline-block;padding:11px 20px;border-radius:6px;background:#0B8A4B;color:#ffffff;font-weight:bold;text-decoration:none">Confirmer mon inscription</a></p>
            <p>Dès que c'est confirmé, le plus récent courriel de chaque sorte part vers votre boîte.</p>
            <p style="font-size:13px;color:#5B6570">Ce n'est pas vous ? Ignorez ce courriel : rien ne vous sera envoyé.<br>DossierQuébec — site citoyen indépendant, sans publicité. ${site()}</p>
          </div>`,
        }]);
      }
      return res.status(200).json({ ok: true, attente: true });
    }

    if (action === 'preferences') {
      if (!u?.email) return res.status(401).json({ erreur: 'connexion requise' });
      // Compte de consultation (une bibliothèque sur un poste public) : il ne change pas les
      // infolettres auxquelles la bibliothèque est inscrite.
      const email = u.email.toLowerCase();
      // { choix: [{ ville, type, arrondissement, actif }] }
      const oui = choixDe({ choix: (corps.choix ?? []).filter((c) => c?.actif === true) });
      const non = choixDe({ choix: (corps.choix ?? []).filter((c) => c?.actif === false) });
      const refusPref = await refusPaywall(oui, email);
      if (refusPref) return res.status(402).json(refusPref);
      await confirmerPour(email, oui, { userId: u.id, source: 'mes-dossiers' });
      for (const c of non) {
        await supabase(`/rest/v1/infolettre_inscriptions?site=eq.${CODE_SITE}&email=eq.${encodeURIComponent(email)}&ville=eq.${c.ville}&type=eq.${c.type}&arrondissement=eq.${c.arrondissement}&langue=eq.${c.langue ?? 'fr'}&statut=neq.desinscrit`, {
          methode: 'PATCH', corps: { statut: 'desinscrit', desinscrit_le: new Date().toISOString(), acces_acquis: false }, entetes: { Prefer: 'return=minimal' },
        });
      }
      return res.status(200).json({ ok: true, prochain: prochainEnvoiDe(oui[0]?.ville), ...(await etat(u)) });
    }

    return res.status(400).json({ erreur: 'action inconnue' });
  } catch (erreur) {
    console.error('infolettre :', action, erreur);
    return res.status(502).json({ erreur: 'service indisponible' });
  }
}
