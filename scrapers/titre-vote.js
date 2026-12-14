// Lire le titre d'un vote du registre : l'étape, l'objet et le numéro du projet de loi.
//
// La forme change d'un vote à l'autre (14 déc. 2026) : « Adoption – Projet de loi n° 2, … » (tiret
// demi-cadratin, presque tout le temps en 43e), « Adoption - Projet de loi n° 2, … » (trait d'union,
// fréquent en 44e), « Projet de loi nº192 » (indicateur ordinal, sans espace). L'espace est exigée des
// deux côtés du tiret : sinon « Mont-Royal–Outremont » couperait le titre au mauvais endroit.

export function lireTitre(titre) {
  const net = String(titre ?? '').replace(/\s+/g, ' ').trim();
  const [, etape, reste] = net.match(/^(.+?)\s[–—-]\s*(.*)$/) || [null, null, net];
  const num = net.match(/projet de loi n[°ºo]\s*(\d+)/i);
  return {
    stage: etape ? etape.trim() : null,
    // Une seule écriture du numéro, pour tout ce qui relit l'objet : « n° 192 ».
    subject: (reste || net).trim().replace(/(projet de loi) n[°ºo]\s*(\d+)/gi, '$1 n° $2'),
    billNum: num ? Number(num[1]) : null,
  };
}
