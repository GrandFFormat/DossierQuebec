/* La mesure maison de DQ (14 nov. 2026) : une ligne par page vue et une par clic dans la table
   dq_mesures (scripts/supabase-dq-mesures.sql), lues par /admin. Chargé sur toutes les pages du
   site de l'Assemblée et des cinq volets de ville, après la ligne Vercel Analytics.

   Loi 25 : aucune donnée personnelle, donc pas de consentement à demander. Pas d'adresse IP
   gardée, pas de témoin, pas de compte. Le jeton de session est un nombre au hasard qui meurt
   avec l'onglet (sessionStorage) : il compte les visites distinctes, rien de plus.

   Le libellé d'un clic : l'attribut data-mesure s'il existe, sinon le texte du bouton ou du lien
   (80 caractères au plus), sinon son adresse. Les liens externes gardent leur adresse. Les champs
   (saisie de courriel, codes) ne sont jamais mesurés. */
(function () {
  var URL_SUPABASE = 'https://wfgcqftgtmptfutrbujz.supabase.co/rest/v1/dq_mesures';
  var CLE_ANON = 'sb_publishable_CutVYEz29QYUV3tCDsAhSQ_RvZUQ3G6';
  var VILLES = ['quebec', 'montreal', 'levis', 'longueuil', 'laval'];
  // Les autres sites Dossier chargent ce même fichier (16 nov. 2026) : leur « ville » est le nom du
  // site (plus son volet de ville s'il y a lieu) et leur page garde le domaine, pour ne pas mêler
  // l'accueil de DC avec celui de DQ.
  var SITES = { 'dossiertexas.com': 'texas', 'dossiercanada.ca': 'canada', 'dossierontario.ca': 'ontario', 'dossiersaskatchewan.ca': 'saskatchewan', 'dossiernbrunswick.ca': 'nbrunswick', 'dossierbc.ca': 'bc', 'dossieralberta.ca': 'alberta', 'dossiermanitoba.ca': 'manitoba', 'dossiernewfoundland.ca': 'newfoundland', 'dossiernovascotia.ca': 'novascotia', 'dossierpei.ca': 'pei', 'dossieryukon.ca': 'yukon', 'dossiernwt.ca': 'nwt', 'dossiernunavut.ca': 'nunavut' };
  var VOLETS = ['ottawa', 'vancouver', 'fredericton'];
  var HOTE = location.hostname.replace(/^www\./, '');
  var SITE = SITES[HOTE] || '';
  if (!SITE && HOTE !== 'dossierquebec.ca' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(HOTE)) return;   // copie de prévisualisation, domaine inconnu

  // Les robots ne comptent pas (28 nov. 2026, DossierTexas : 1 600 « visites » en quelques jours).
  // Les robots qui exécutent le JavaScript (Googlebot, Bingbot, aperçus de liens, navigateurs pilotés)
  // se disent presque tous dans leur user-agent ou par navigator.webdriver.
  var UA = navigator.userAgent || '';
  if (navigator.webdriver || !UA || /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|bingpreview|chrome-lighthouse|phantomjs|puppeteer|playwright|selenium|python|curl|wget|httpclient|scrapy|ahrefs|semrush|mj12|dataforseo|gptbot|claude|anthropic|perplexity|bytespider|petalbot|yandex|baidu/i.test(UA)) return;

  // Le cadre « Votre publicité ici » (28 nov. 2026) : « Jusqu’à N personnes par semaine » (record, 30 nov.),
  // visiteurs distincts du volet sur 7 jours (fonction dq_vues_semaine, scripts/supabase-dq-vues-semaine.sql).
  // Rien sous 20 : la phrase d'origine reste seule.
  (function () {
    // EN PAUSE (1er déc. 2026) : le record était gonflé par des robots. Le chiffre revient quand
    // dq_vues_record aura été remis à zéro et que le filtre durci aura donné des chiffres propres.
    return;
    var cadre = document.querySelector('.pub-ici .pub-ici-titre');
    var v = location.pathname.split('/')[1] || '';
    if (!cadre || SITE || VILLES.indexOf(v) < 0) return;
    fetch(URL_SUPABASE.replace('/dq_mesures', '/rpc/dq_vues_semaine'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': CLE_ANON, 'Authorization': 'Bearer ' + CLE_ANON },
      body: JSON.stringify({ v: v })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (n) {
      if (typeof n !== 'number' || n < 20) return;
      var f = n.toLocaleString('fr-CA'), e = n.toLocaleString('en-CA');
      var p = document.createElement('p');
      p.className = 'pub-ici-vues';
      p.innerHTML = 'Jusqu’à <strong>' + f + ' personnes</strong> par semaine';
      p.setAttribute('data-en', 'Up to <strong>' + e + ' people</strong> a week');
      if (document.documentElement.classList.contains('dvq-en') || document.documentElement.lang === 'en') p.innerHTML = p.getAttribute('data-en');
      cadre.insertAdjacentElement('afterend', p);
    }).catch(function () {});
  })();

  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && !/[?&]mesure=1/.test(location.search)) return;   // rien en local, sauf ?mesure=1 pour tester

  function session() {
    try {
      var s = sessionStorage.getItem('dq:mesure');
      if (!s) { s = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); sessionStorage.setItem('dq:mesure', s); }
      return s;
    } catch (e) { return ''; }
  }
  function ville() {
    var premier = location.pathname.split('/')[1] || '';
    if (SITE) return VOLETS.indexOf(premier) >= 0 ? SITE + '-' + premier : SITE;
    return VILLES.indexOf(premier) >= 0 ? premier : '';
  }
  function provenance() {
    try {
      var utm = new URL(location.href).searchParams.get('utm_source');
      if (utm) return utm.slice(0, 120);
      if (!document.referrer) return 'direct';
      var h = new URL(document.referrer).hostname.replace(/^www\./, '');
      return h === location.hostname.replace(/^www\./, '') ? '' : h.slice(0, 120);
    } catch (e) { return ''; }
  }
  function page() { return ((SITE ? HOTE : '') + (location.pathname || '/')).replace(/\.html$/, '').slice(0, 200); }
  function langue() { return document.documentElement.classList.contains('dq-en') || document.documentElement.lang === 'en' ? 'en' : 'fr'; }
  function titre() { return (document.title || '').replace(/\s+/g, ' ').trim().slice(0, 160); }

  function envoyer(ligne) {
    ligne.ville = ville(); ligne.page = page(); ligne.langue = langue(); ligne.session = session();
    var corps = JSON.stringify(ligne);
    try {
      fetch(URL_SUPABASE, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'apikey': CLE_ANON, 'Authorization': 'Bearer ' + CLE_ANON, 'Prefer': 'return=minimal' },
        body: corps
      }).catch(function () {});
    } catch (e) {}
  }

  // La page vue, une fois : le titre arrive parfois après dq.js (pages fabriquées en JS), on attend un peu.
  function pageVue() { envoyer({ type: 'page', titre: titre(), provenance: provenance() }); }
  // Depuis le 28 nov. 2026 : la page vue part au premier geste humain (souris, doigt, défilement,
  // touche), ou après 15 s si l'onglet a le focus. Un robot qui charge la page sans rien toucher ne compte plus.
  var vue = false;
  function humain() { if (vue) return; vue = true; GESTES.forEach(function (g) { window.removeEventListener(g, humain, true); }); setTimeout(pageVue, 400); }
  // 1er déc. 2026 : environ 1 500 « visites » par jour sur les volets de ville, toutes en direct et à
  // une seule page. Des robots qui défilent ou attendent 15 s. Le défilement seul et le délai de 15 s
  // ne comptent plus : il faut bouger la souris, toucher l'écran, cliquer, tourner la molette ou taper.
  var GESTES = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'];
  GESTES.forEach(function (g) { window.addEventListener(g, humain, { capture: true, passive: true }); });

  // Le libellé d'un clic.
  function libelle(el) {
    var m = el.getAttribute('data-mesure');
    if (m) return m.slice(0, 120);
    var t = (el.getAttribute('aria-label') || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (el.tagName === 'A' && el.href) {
      var ext = /^https?:/.test(el.getAttribute('href') || '') && el.hostname !== location.hostname;
      if (ext) return ('↗ ' + el.hostname.replace(/^www\./, '') + (t ? ' · ' + t.slice(0, 60) : '')).slice(0, 120);
      var chemin = (el.pathname || '') + (el.hash || '');
      return (t ? t.slice(0, 80) + ' → ' : '') + chemin.replace(/\.html$/, '').slice(0, 120 - Math.min(t.length, 80) - 3);
    }
    return (t || el.id || el.className || el.tagName.toLowerCase()).slice(0, 120);
  }

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('a, button, [role="button"], summary, [data-mesure]') : null;
    if (!el) return;
    // 4 déc. 2026 : un robot cliquait les 20 liens PDF de la page Décisions de Montréal, session après
    // session (3 877 « clics » en une soirée). Un clic ne compte que s'il vient d'un vrai geste
    // (isTrusted) et qu'un geste humain a déjà été vu sur la page.
    if (!e.isTrusted || !vue) return;
    if (el.closest('#dq-consentement, .dq-consentement')) return;   // la bannière de témoins, pas un geste du site
    var l = libelle(el);
    if (!l) return;
    envoyer({ type: 'clic', cible: l, titre: titre() });
  }, true);
})();
