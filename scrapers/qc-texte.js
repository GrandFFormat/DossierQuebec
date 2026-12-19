// Les trois règles d’écriture que le modèle oublie, appliquées au français qu’il produit.
//
// Écrit le 19 déc. 2026, repris de DossierNewfoundland et de DossierAlberta. À chaque fois le
// même constat : une règle posée dans la consigne tient le plus souvent, pas toujours. Sur 41
// phrases à Terre-Neuve le modèle n’a laissé aucune virgule devant « and », sur 140 en Alberta
// il en a laissé 10. On ne le lui demande plus : on le corrige à l’écriture.
//
// Rien ici ne touche l’anglais sauf la virgule, et rien ne touche une source officielle.

/**
 * L’apostrophe française. Le modèle écrit la droite, « l'alcool », alors que tout le reste du
 * site porte la courbe : à l’écran, la droite signe le texte comme venant d’une machine.
 *
 * Touche l’apostrophe qui suit une lettre ET qui précède une lettre, un chiffre ou un guillemet
 * ouvrant : « l'alcool », « jusqu'à », « la définition d'« organisme » ». Une droite isolée, ou
 * qui ouvre une citation, n’est pas une élision et reste telle quelle.
 *
 * JAMAIS sur le titre d’un projet de loi : à l’Assemblée nationale, c’est une source.
 */
export const apostropheFr = (s) => String(s ?? '').replace(/(\p{L})'(?=[\p{L}\p{N}«“"])/gu, '$1\u2019');

/**
 * Les montants. Le modèle écrit tantôt « 1 000 000 $ », tantôt « 6000$ ». La règle du français
 * est l’espace insécable entre les tranches de mille ET devant le signe de dollar.
 *
 * Le nombre se lit SOIT en tranches de trois exactement, SOIT d’un bloc collé. Une suite
 * d’espaces et de chiffres quelconque avalerait le nombre d’à côté : « en 2026 5 000 $ »
 * deviendrait « en 20 265 000 $ », un chiffre faussé.
 */
export const montantFr = (s) => String(s ?? '').replace(
  /(\d{1,3}(?:[\s\u00a0]\d{3})+|\d+)(,\d+)?[\s\u00a0]*\$/g,
  (_, entier, dec) => entier.replace(/[\s\u00a0]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (dec || '') + '\u00a0$',
);

/** La virgule devant « et ». Règle de Martin, dans les deux langues. */
export const sansVirguleAvantEt = (s) => String(s ?? '').replace(/,(\s+(?:et|and)\s)/g, '$1');

/** Les trois d’un coup, sur un texte français. */
export const netFr = (s) => sansVirguleAvantEt(montantFr(apostropheFr(s)));
