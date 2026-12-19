// Robot — « En bref » : une phrase claire par projet (français + anglais), affichée à la place du
// titre officiel sur la carte du projet. Le titre officiel reste dessous, en petit.
//
// Copié de DossierAlberta (scrapers/ab-enbref.js, 19 déc. 2026), lui-même pris de
// DossierNewfoundland puis de DossierTexas, où Martin l’avait demandé ainsi :
// « 20 lignes d’IA c’est trop, personne va lire ça. Un récap du récap, en langage clair. »
// La liste détaillée reste dans la carte, au clic.
//
// Trois écarts avec les autres sites, voulus.
//
//  1. DEUX LÉGISLATURES. Ailleurs le robot ne voit que la législature en cours. Ici les 143
//     projets de la 43e ont leurs pages en ligne, dans data/archives/43/, et Martin les veut
//     (19 déc. 2026). On lit donc les deux lots, exactement comme scripts/build-bill-pages.js :
//     data/bills.json pour la 44e, data/archives/<n>/bills-brut.json pour les anciennes. Aucun
//     identifiant ne se répète d’une législature à l’autre, alors un seul fichier suffit.
//
//  2. LE RÉSUMÉ EST DANS bills.json, pas dans un data/resumes.json : le Québec n’en a pas. Le
//     champ summary porte les puces, une par ligne, préfixées d’un tiret.
//
//  3. LE TITRE FRANÇAIS EST OFFICIEL. L’Assemblée nationale publie ses lois en français, alors
//     c’est ce titre-là qu’on donne au modèle. Le titleEn du site est une traduction écrite par
//     scrapers/bill-summaries.js : la lui donner serait lui faire traduire une traduction.
//
// Écrit data/bills-enbref.json : { id: { en, fr } }. Un projet qui a déjà sa phrase n’est pas
// refait, donc un passage ne refacture jamais ce qui existe.
// Nécessite ANTHROPIC_API_KEY (api.env ou l’environnement, jamais écrite dans le code).
//
// Usage : node scrapers/qc-enbref.js [--dry-run] [--limit 10] [--ids 44-1-2,44-1-3] [--archives]
// Sans --archives, seule la législature en cours est touchée : c’est ce que fait le robot chaque
// jour. Les anciennes ne bougent plus, elles se font une fois à la main.

import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { apostropheFr, montantFr, sansVirguleAvantEt } from './qc-texte.js';

// Sonnet 5 : le réglage sans réflexion y fonctionne. Sonnet 5.5 l’a refusé (16 déc. 2026).
const MODEL = 'claude-sonnet-5';
const PARALLELE = 4;
const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const IDS = opt('--ids')?.split(',') || null;
const LIMIT = Number(opt('--limit')) || Infinity;
const SEC = args.includes('--dry-run');
const ARCHIVES = args.includes('--archives');
const FICHIER = 'data/bills-enbref.json';
const MAX_EN = 160, MAX_FR = 180;

const CONSIGNE = `You write the "In short" line of a Québec bill for an independent, nonpartisan citizen website. It replaces the long official title on the bill's card, so a visitor knows what the bill does before reading anything else.

Rules:
- French first, in Quebec French: ONE sentence, ${MAX_FR} characters at most. Plain everyday words, the way you'd tell a neighbour. No legal jargon, no section numbers.
- Say what would change and for whom. Keep the one key number if there is one (an amount, an age, a date).
- Use the conditional ("permettrait", "obligerait", "créerait"): it is a proposal, not a law. Start with who is affected or what changes, never with "Ce projet de loi" or "Le projet".
- Only facts from the official title and the summary. Never invent, never judge, no loaded verbs ("attaquer", "protéger", "sévir") unless the official text uses them.
- In French the legislature is ALWAYS « Assemblée nationale ». Never « Assemblée législative », never « Chambre d'assemblée »: those are other provinces.
- Then the same sentence in English, ${MAX_EN} characters at most, same meaning. Use "would".
- French punctuation: never a semicolon. Never an em dash. Never a comma before « et ». Same in English: never a comma before "and", never an em dash.
- Amounts in French are written « 6 000 $ », with a space and the sign after. In English, "$6,000".

Answer with JSON only: {"fr": "...", "en": "..."}.`;

/** Les lots de projets, dans le même ordre que scripts/build-bill-pages.js. */
function lots() {
  const direct = JSON.parse(readFileSync('data/bills.json', 'utf8')).bills;
  if (!ARCHIVES) return direct;
  const dossier = 'data/archives';
  if (!existsSync(dossier)) return direct;
  const enDirect = Math.max(...direct.map((b) => Number(b.legislature) || 0));
  const anciennes = readdirSync(dossier)
    .filter((d) => /^\d+$/.test(d) && Number(d) !== enDirect && existsSync(`${dossier}/${d}/bills-brut.json`));
  const vieux = anciennes.flatMap((d) => JSON.parse(readFileSync(`${dossier}/${d}/bills-brut.json`, 'utf8')).bills);
  return [...direct, ...vieux];
}

async function main() {
  const bills = lots();
  const faitsAvant = existsSync(FICHIER) ? JSON.parse(readFileSync(FICHIER, 'utf8')) : {};

  // Seulement les projets qui ont déjà un résumé : la phrase est un récap du résumé. Un projet
  // sans texte publié n’en a pas. On n’invente rien à partir du seul titre.
  const cle = (b) => `${b.legislature}-${b.introSession}-${b.num}`;
  const aUnResume = (b) => String(b.summary || '').trim().length > 20;
  const aFaire = bills
    .map((b) => ({ b, k: cle(b) }))
    .filter(({ b, k }) => (!IDS || IDS.includes(k)) && !faitsAvant[b.id] && aUnResume(b))
    .slice(0, LIMIT === Infinity ? undefined : LIMIT);

  console.log(`Phrases « En bref » — ${bills.length} projets de loi${ARCHIVES ? ' (archives comprises)' : ''}`);
  console.log(`modèle ${MODEL}${SEC ? ' — ESSAI, rien ne sera dépensé' : ''}`);
  const sansResume = bills.filter((b) => !aUnResume(b));
  if (sansResume.length) console.log(`  sautés, pas de résumé : ${sansResume.length} projets`);
  console.log(`\n${aFaire.length} phrases à écrire (FR + EN)`);
  if (SEC || !aFaire.length) {
    // ~700 jetons en entrée et ~150 en sortie par projet, au tarif Sonnet (3 $ / 15 $ le million).
    console.log(`  estimation : ${(aFaire.length * (700 * 3 + 150 * 15) / 1e6).toFixed(2)} $ US au plein tarif`);
    if (SEC) console.log('\nEssai : aucun appel au modèle, rien n’a été écrit.');
    return;
  }

  // La clé : l’environnement d’abord (le robot la reçoit en secret du dépôt), sinon api.env, qui
  // est ignoré par git. Jamais de clé dans le code.
  const cleApi = process.env.ANTHROPIC_API_KEY || cleDepuisFichier();
  if (!cleApi) throw new Error('ANTHROPIC_API_KEY manque : ni dans l’environnement, ni dans api.env.');
  const client = new Anthropic({ apiKey: cleApi });
  let faits = 0, rates = 0, entree = 0, sortie = 0;

  const un = async ({ b }) => {
    try {
      const messages = [{ role: 'user', content: `Projet de loi ${b.num}\nTitre officiel : ${b.title}\n\nRésumé :\n${b.summary}` }];
      let j = null;
      for (let essai = 0; essai < 3; essai++) {
        const r = await client.messages.create({
          model: MODEL, max_tokens: 600, thinking: { type: 'disabled' }, system: CONSIGNE,
          output_config: { effort: 'low', format: { type: 'json_schema', schema: {
            type: 'object', additionalProperties: false, required: ['fr', 'en'],
            properties: { fr: { type: 'string' }, en: { type: 'string' } },
          } } },
          messages,
        });
        entree += r.usage.input_tokens; sortie += r.usage.output_tokens;
        const brut = r.content.find((x) => x.type === 'text')?.text || '{}';
        try { j = JSON.parse(brut); } catch { j = {}; }
        if (!j.en || !j.fr) { j = null; continue; }
        // Les trois règles que le modèle oublie une fois sur dix : apostrophe courbe, montants
        // espacés, pas de virgule devant « et ». Voir scrapers/qc-texte.js.
        j = { fr: sansVirguleAvantEt(montantFr(apostropheFr(j.fr.trim()))), en: sansVirguleAvantEt(j.en.trim()) };
        if (j.en.length <= MAX_EN && j.fr.length <= MAX_FR) break;
        messages.push({ role: 'assistant', content: brut },
          { role: 'user', content: `Trop long (français ${j.fr.length}/${MAX_FR}, anglais ${j.en.length}/${MAX_EN} signes). Réécris les deux plus court, une phrase complète chacune.` });
        j = null;
      }
      if (!j) throw new Error('aucune phrase valable après 3 essais');
      faitsAvant[b.id] = j;
      faits++;
      console.log(`  n° ${b.num} : ${j.fr}`);
    } catch (e) { rates++; console.warn(`  n° ${b.num} : sauté (${String(e.message).slice(0, 200)})`); }
  };

  const file = [...aFaire];
  await Promise.all(Array.from({ length: PARALLELE }, async () => { while (file.length) await un(file.shift()); }));
  writeFileSync(FICHIER, JSON.stringify(faitsAvant, null, 0));
  const cout = (entree * 3 + sortie * 15) / 1e6;
  console.log(`\n${faits} phrases écrites${rates ? `, ${rates} sautées` : ''}, ${cout.toFixed(2)} $ US réellement dépensés.`);
}

function cleDepuisFichier() {
  if (!existsSync('api.env')) return null;
  const m = readFileSync('api.env', 'utf8').match(/^ANTHROPIC_API_KEY\s*=\s*(.+)$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : null;
}

if (/qc-enbref\.js$/.test(process.argv[1] || '')) main().catch((e) => { console.error(e); process.exit(1); });
