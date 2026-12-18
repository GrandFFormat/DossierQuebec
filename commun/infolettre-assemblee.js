// L'infolettre mensuelle de DossierQuébec sur l'Assemblée nationale (21 oct. 2026), annoncée sur
// l'accueil dans une petite boîte sous « Votre compte ».
//
// Depuis le 17 décembre 2026 elle est réservée aux abonné·e·s, alors la boîte n'offre plus de
// formulaire : le serveur refuserait l'inscription (402) et le visiteur ne verrait qu'une erreur.
// Elle mène à /abonnement. Qui est déjà abonné·e coche la case dans Mon dossier
// (commun/infolettre.js), qui connaît l'état d'abonnement ; l'accueil, lui, ne charge pas Supabase.
//
// Les personnes inscrites avant le 17 décembre gardent leur infolettre sans payer : elles n'ont
// rien à faire ici.

const zone = document.getElementById('infolettreAssemblee');
const en = () => document.documentElement.lang === 'en';
const t = (fr, anglais) => (en() ? anglais : fr);

function dessiner() {
  if (!zone) return;
  zone.innerHTML = `
    <b class="promo-compte-titre">${t('L’infolettre de l’Assemblée', 'The National Assembly newsletter')}</b>
    <p class="promo-compte-note" style="margin-top:0">${t('Un courriel chaque mois où l’Assemblée siège : les projets de loi, les votes, ce qui a bougé. Réservé aux abonné·e·s, un clic pour se désinscrire.', 'One email for each month the Assembly sits: the bills, the votes, what moved. Reserved for subscribers, one click to unsubscribe.')}</p>
    <a class="account-btn" data-mesure="infolettre-assemblee-abonnement" href="${t('/abonnement', '/abonnement?lang=en')}">${t('Voir l’abonnement →', 'See the subscription →')}</a>
    <p class="promo-compte-note">${t('Déjà abonné·e ? La case est dans <a href="/mon-dossier">Mon dossier</a>.', 'Already a subscriber? The checkbox is in <a href="/mon-dossier?lang=en">My file</a>.')}</p>`;
  zone.hidden = false;
}

// Redessinée quand la langue change (dq.js change l'attribut lang de <html>).
if (zone) {
  dessiner();
  new MutationObserver(dessiner).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}
