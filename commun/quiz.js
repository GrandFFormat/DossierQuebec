// Le quiz de DossierQuébec (Martin, 1er déc. 2026 ; remplace « À la une »).
// Les thèmes sont ici ; les questions d'un thème ouvert sont dans data/quiz/<slug>.json.
// Chaque réponse : une ligne courte, puis le « + » qui ouvre les détails et la source.
// Mesure (1er déc. 2026) : les data-mesure (début, réponse, fin, pouces) vont dans dq_mesures par
// commun/mesure.js ; l'onglet Quiz de /admin les compte.
// Les textes sont écrits dans les deux langues (span.fr-txt / span.en-txt, voir dq.css).
(function () {
  const THEMES = [
    { cat: ['Histoire politique', 'Political history'], items: [
      ['premiers-ministres', 'Les premiers ministres du Québec', "Quebec's premiers"],
      ['elections-marquantes', 'Les élections marquantes', 'Landmark elections'],
      ['', 'Les référendums de 1980 et de 1995', 'The 1980 and 1995 referendums'],
      ['', 'La Révolution tranquille', 'The Quiet Revolution'],
      ['', "La crise d'Octobre 1970", 'The October Crisis of 1970'],
      ['', 'Les grandes lois', 'Landmark laws'],
      ['', 'Les partis disparus', 'Vanished parties'] ] },
    { cat: ['Faits insolites', 'Odd facts'], items: [
      ['records-assemblee', "Les records de l'Assemblée", 'Assembly records'],
      ['', 'Les traditions du Salon bleu', 'Blue Room traditions'],
      ['', 'Les lois bizarres', 'Strange laws'],
      ['', 'Les anecdotes de campagne', 'Campaign anecdotes'] ] },
    { cat: ['Faits marquants', 'Defining moments'], items: [
      ['femmes-en-politique', 'Les femmes en politique', 'Women in politics'],
      ['', "Les commissions d'enquête", 'Commissions of inquiry'],
      ['', 'Les grandes crises', 'Major crises'],
      ['', 'Les grèves et les fronts communs', 'Strikes and common fronts'] ] },
    { cat: ['Grands projets', 'Major projects'], items: [
      ['baie-james-hydro-quebec', 'La Baie-James et Hydro-Québec', 'James Bay and Hydro-Québec'],
      ['', 'Expo 67 et les Jeux de 1976', 'Expo 67 and the 1976 Games'],
      ['', 'Métro, REM, tramway et troisième lien', 'Metro, REM, tramway and third link'],
      ['', 'Les projets abandonnés', 'Abandoned projects'] ] },
    { cat: ['Personnalités notables', 'Notable figures'], items: [
      ['grands-premiers-ministres', 'Les grands premiers ministres', 'Leading premiers'],
      ['', "Les chefs de l'opposition", 'Opposition leaders'],
      ['', 'Les maires célèbres', 'Famous mayors'],
      ['', 'Les figures hors des partis', 'Figures outside the parties'] ] },
    { cat: ['Les institutions', 'Institutions'], items: [
      ['adoption-loi', 'Comment une loi est adoptée', 'How a bill becomes law'],
      ['', "Qui fait quoi à l'Assemblée", 'Who does what at the Assembly'],
      ['', 'Les circonscriptions', 'Electoral ridings'],
      ['', 'Les symboles du Québec', "Quebec's symbols"] ] },
    { cat: ['Le municipal', 'Municipal'], items: [
      ['fusions-defusions', 'Les fusions et défusions', 'Mergers and demergers'],
      ['', 'Comment fonctionne un conseil municipal', 'How a city council works'] ] },
  ];

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const deux = (fr, en) => `<span class="fr-txt">${esc(fr)}</span><span class="en-txt">${esc(en)}</span>`;
  const bi = (o) => deux(o.fr, o.en);

  const zoneThemes = document.getElementById('quiz-themes');
  const zoneJeu = document.getElementById('quiz-jeu');
  if (!zoneThemes || !zoneJeu) return;

  function dessinerThemes() {
    zoneThemes.innerHTML = THEMES.map((g) => `
      <h3 class="quiz-cat">${deux(g.cat[0], g.cat[1])}</h3>
      <ul class="quiz-grille">${g.items.map(([slug, fr, en]) => `
        <li><button type="button" class="quiz-carte" ${slug ? `data-quiz="${slug}" data-mesure="quiz-debut:${slug}"` : 'disabled'}>
          <span class="quiz-carte-titre">${deux(fr, en)}</span>
          <span class="quiz-carte-info">${slug ? deux('Commencer →', 'Start →') : deux('À venir', 'Coming soon')}</span>
        </button></li>`).join('')}</ul>`).join('');
  }

  let quiz = null, n = 0, points = 0;
  // La bonne réponse est la première dans le JSON : on mélange les choix à l'affichage.
  const melange = (t) => { for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; } return t; };

  async function ouvrir(slug) {
    try {
      const r = await fetch(`/data/quiz/${slug}.json`);
      if (!r.ok) throw new Error(r.status);
      quiz = await r.json();
    } catch { return; }
    // Banque de questions (jusqu'à 100 par thème) : chaque partie en pige 10 au hasard.
    // _num garde le rang dans le fichier, pour que /admin relie les pouces à la bonne question.
    quiz.banque = quiz.questions.map((q, i) => ({ ...q, _num: i + 1 }));
    tirer();
    n = 0; points = 0;
    zoneThemes.hidden = true; zoneJeu.hidden = false;
    dessinerQuestion();
    zoneJeu.scrollIntoView({ block: 'start' });
  }

  function tirer() { quiz.questions = melange(quiz.banque.slice()).slice(0, 10); }

  function fermer() {
    zoneJeu.hidden = true; zoneJeu.innerHTML = ''; zoneThemes.hidden = false;
  }

  function entete() {
    return `<button type="button" class="quiz-retour" data-retour>${deux('← Tous les thèmes', '← All topics')}</button>
      <h3 class="quiz-titre">${bi(quiz.titre)}</h3>`;
  }

  function dessinerQuestion() {
    const q = quiz.questions[n];
    zoneJeu.innerHTML = `${entete()}
      <p class="quiz-compte">${deux(`Question ${n + 1} sur ${quiz.questions.length}`, `Question ${n + 1} of ${quiz.questions.length}`)}</p>
      <p class="quiz-question">${bi(q.q)}</p>
      <div class="quiz-choix">${melange(q.choix.map((c, i) => `<button type="button" data-choix="${i}" data-mesure="quiz-reponse:${quiz.slug}:${q._num}:${i === q.bonne ? 'bonne' : 'mauvaise'}">${bi(c)}</button>`)).join('')}</div>
      <div data-suite></div>`;
  }

  function repondre(i) {
    const q = quiz.questions[n];
    const bon = i === q.bonne;
    if (bon) points++;
    zoneJeu.querySelectorAll('[data-choix]').forEach((b) => {
      const k = Number(b.dataset.choix);
      b.disabled = true;
      if (k === q.bonne) b.classList.add('bonne');
      else if (k === i) b.classList.add('mauvaise');
    });
    const dernier = n === quiz.questions.length - 1;
    zoneJeu.querySelector('[data-suite]').innerHTML = `
      <div class="quiz-reponse">
        <p class="quiz-verdict">${bon ? deux('Bonne réponse!', 'Correct!') : deux('Pas tout à fait.', 'Not quite.')}</p>
        <p class="quiz-court">${bi(q.court)}</p>
        <details class="quiz-plus">
          <summary>${deux('En savoir plus', 'Learn more')}</summary>
          <p class="quiz-details">${bi(q.details)}</p>
          <p class="quiz-source">${deux('Source :', 'Source:')} <a href="${esc(q.source.url)}" target="_blank" rel="noopener">${esc(q.source.nom)}</a></p>
        </details>
      </div>
      <p class="quiz-avis">${deux('Cette question vous a plu?', 'Did you like this question?')}
        <button type="button" data-avis="haut" data-mesure="quiz-pouce-haut:${quiz.slug}:${q._num}" aria-label="Oui">👍</button>
        <button type="button" data-avis="bas" data-mesure="quiz-pouce-bas:${quiz.slug}:${q._num}" aria-label="Non">👎</button>
      </p>
      <button type="button" class="quiz-suivante" data-suivante${dernier ? ` data-mesure="quiz-fin:${quiz.slug}"` : ''}>${dernier ? deux('Voir mon résultat', 'See my score') : deux('Question suivante →', 'Next question →')}</button>`;
  }

  function resultat() {
    const t = quiz.questions.length;
    zoneJeu.innerHTML = `${entete()}
      <p class="quiz-score">${deux(`${points} bonne${points > 1 ? 's' : ''} réponse${points > 1 ? 's' : ''} sur ${t}`, `${points} out of ${t} correct`)}</p>
      <button type="button" class="quiz-suivante" data-recommencer>${deux('Recommencer', 'Try again')}</button>`;
  }

  zoneThemes.addEventListener('click', (e) => {
    const b = e.target.closest('[data-quiz]'); if (b) ouvrir(b.dataset.quiz);
  });
  zoneJeu.addEventListener('click', (e) => {
    if (e.target.closest('[data-retour]')) return fermer();
    // Pouce en haut ou en bas : le clic est compté par commun/mesure.js (data-mesure, dans /admin).
    const avis = e.target.closest('[data-avis]');
    if (avis) { avis.parentElement.querySelectorAll('[data-avis]').forEach((x) => { x.disabled = true; x.classList.toggle('choisi', x === avis); }); return; }
    const c = e.target.closest('[data-choix]'); if (c && !c.disabled) return repondre(Number(c.dataset.choix));
    if (e.target.closest('[data-suivante]')) { n++; return n < quiz.questions.length ? dessinerQuestion() : resultat(); }
    if (e.target.closest('[data-recommencer]')) { tirer(); n = 0; points = 0; dessinerQuestion(); }
  });

  dessinerThemes();
})();
