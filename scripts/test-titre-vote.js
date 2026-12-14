// Essai hors ligne de la lecture des titres du registre des votes (scrapers/titre-vote.js), sur de
// vrais titres des 43e et 44e législatures.
//   node scripts/test-titre-vote.js
import assert from 'node:assert/strict';
import { lireTitre } from '../scrapers/titre-vote.js';

const cas = [
  ['Adoption - Projet de loi n° 2, Loi prolongeant la limitation', 'Adoption', 2, 'Projet de loi n° 2, Loi prolongeant la limitation'],
  ['Présentation - Projet de loi nº192, Loi visant à prévoir', 'Présentation', 192, 'Projet de loi n° 192, Loi visant à prévoir'],
  ['Présentation – Projet de loi n° 197, Loi visant à améliorer', 'Présentation', 197, 'Projet de loi n° 197, Loi visant à améliorer'],
  ['Motion sans préavis – Motion proposée par M. Cliche-Rivard (Saint-Henri–Sainte-Anne)', 'Motion sans préavis', null, 'Motion proposée par M. Cliche-Rivard (Saint-Henri–Sainte-Anne)'],
  ['Motion proposée par Mme Setlakwe (Mont-Royal–Outremont)', null, null, 'Motion proposée par Mme Setlakwe (Mont-Royal–Outremont)'],
  ['Présentation, adoption du principe et adoption du projet de loi n° 18, Loi n° 1 sur les crédits, 2023-2024', null, 18, 'Présentation, adoption du principe et adoption du projet de loi n° 18, Loi n° 1 sur les crédits, 2023-2024'],
];
for (const [titre, stage, billNum, subject] of cas) assert.deepEqual(lireTitre(titre), { stage, subject, billNum }, titre);
console.log('titres des votes : tous les essais passent.');
