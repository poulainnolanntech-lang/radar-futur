// Découverte automatique des modèles d'IA gratuits (une fois par semaine) : voir assistant/ia-modeles.mjs.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CONNUS, PAS_TEXTE, estimer, organiser, modelesParDefaut } from '../../assistant/ia-modeles.mjs';
import { rechercheWeb } from '../../assistant/enquete.mjs';

const lire = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };
export const fichierModeles = dossier => join(dossier, 'ia-modeles.json');

export async function chargerModeles(dossier) {
  const d = await lire(fichierModeles(dossier), null);
  return Array.isArray(d?.modeles) && d.modeles.length ? d.modeles : modelesParDefaut();
}

async function listerGemini(cle) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=${encodeURIComponent(cle)}`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`liste Gemini ${r.status}`);
  return ((await r.json()).models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => String(m.name || '').replace(/^models\//, '')).filter(id => id && !PAS_TEXTE.test(id) && !/-\d{3,}$|latest$|exp-\d/.test(id));
}
async function listerGroq(cle) {
  const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`liste Groq ${r.status}`);
  return ((await r.json()).data || []).filter(m => m.active !== false && !PAS_TEXTE.test(m.id)).map(m => m.id);
}
// un essai minuscule : le modèle répond-il gratuitement ?
async function essayer(fournisseur, id, cle) {
  const adresse = fournisseur === 'gemini' ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions';
  try {
    const r = await fetch(adresse, { method: 'POST', headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: id, max_tokens: 8, messages: [{ role: 'user', content: 'Réponds juste : OK' }] }), signal: AbortSignal.timeout(40000) });
    const t = await r.text();
    if (r.ok) return { ok: true };
    if (r.status === 429 && /limit:\s*0\b|"quotaValue"\s*:\s*"0"/.test(t)) return { ok: false, raison: 'pas dans l’offre gratuite' };
    if (r.status === 429) return { ok: true };   // quota du moment atteint, mais le modèle existe bien en gratuit
    return { ok: false, raison: `${r.status}` };
  } catch (e) { return { ok: false, raison: e.message }; }
}

// note d'un nouveau modèle : cherchée sur Internet, comparée aux notes connues (même échelle)
async function noteDepuisInternet(id, connus, appeler, tavilyCle) {
  try {
    const res = await rechercheWeb([`${id} Artificial Analysis Intelligence Index`, `${id} benchmark intelligence`], { tavilyCle, n: 6 });
    if (!res.length) return null;
    const r = await appeler(`On te donne des résultats de recherche sur le modèle d'IA « ${id} » et un tableau de notes de référence (Artificial Analysis Intelligence Index, version actuelle).
Estime la note de « ${id} » SUR LA MÊME ÉCHELLE que le tableau, en t'appuyant sur les comparaisons trouvées (ex. « 20 points de plus que tel modèle »). Si les résultats ne permettent pas de l'estimer, réponds null.
Réponds en JSON : {"note": nombre ou null, "justification": "une phrase"}`,
      JSON.stringify({ references: connus.map(m => ({ modele: m.id, note: m.note })), resultats: res.map(x => ({ titre: x.titre, texte: String(x.contenu).slice(0, 700) })) }));
    const n = Number(r?.note);
    return Number.isFinite(n) && n > 0 && n < 100 ? Math.round(n) : null;
  } catch { return null; }
}

// appeler(systeme, utilisateur) -> JSON (IA du robot) ; quotasAppris : { cle: rpd } vus dans les erreurs 429
export async function decouvrirModeles({ dossier, appeler, journal, quotasAppris = {}, tavilyCle = '' }) {
  const avant = await chargerModeles(dossier);
  const parCle = new Map(avant.map(m => [m.cle, m]));
  const trouves = [];
  const listes = [];
  if (process.env.GEMINI_API_KEY) listes.push(listerGemini(process.env.GEMINI_API_KEY).then(ids => ids.map(id => ['gemini', id])).catch(e => { journal.push(`Modèles IA : ${e.message}`); return null; }));
  if (process.env.GROQ_API_KEY) listes.push(listerGroq(process.env.GROQ_API_KEY).then(ids => ids.map(id => ['groq', id])).catch(e => { journal.push(`Modèles IA : ${e.message}`); return null; }));
  const resultats = await Promise.all(listes);
  // un fournisseur injoignable : on garde ses modèles d'avant
  const fournisseursLus = new Set();
  for (const r of resultats) if (r) { for (const [f, id] of r) { trouves.push([f, id]); fournisseursLus.add(f); } }
  const nouveaux = [], retires = [];
  const liste = [];
  for (const m of avant) if (!fournisseursLus.has(m.fournisseur)) liste.push(m);
  const references = avant.filter(m => !m.estime);
  for (const [fournisseur, id] of trouves) {
    const cle = `${fournisseur}:${id}`;
    const ancien = parCle.get(cle);
    if (ancien) { liste.push({ ...ancien, ...(quotasAppris[cle] ? { rpd: quotasAppris[cle] } : {}) }); continue; }
    const connu = CONNUS[cle];
    const cleApi = fournisseur === 'gemini' ? process.env.GEMINI_API_KEY : process.env.GROQ_API_KEY;
    const essai = await essayer(fournisseur, id, cleApi);
    if (!essai.ok) continue;                                    // payant ou inutilisable : ignoré
    let m = { cle, fournisseur, id, ...(connu || estimer(fournisseur, id)), ...(connu ? {} : { estime: true }) };
    if (!connu) { const n = await noteDepuisInternet(id, references, appeler, tavilyCle); if (n) { m.note = n; m.estime = false; m.noteInternet = true; } }
    if (quotasAppris[cle]) m.rpd = quotasAppris[cle];
    liste.push(m); nouveaux.push(`${id} (note ${m.note})`);
  }
  for (const m of avant) if (fournisseursLus.has(m.fournisseur) && !trouves.some(([f, id]) => `${f}:${id}` === m.cle)) retires.push(m.id);
  if (!liste.length) return null;
  const organisation = organiser(liste);
  await writeFile(fichierModeles(dossier), JSON.stringify({ maj: new Date().toISOString(), modeles: liste.sort((a, b) => b.note - a.note), organisation }, null, 1));
  journal.push(`Modèles IA : ${liste.length} utilisables${nouveaux.length ? `, nouveaux : ${nouveaux.join(', ')}` : ''}${retires.length ? `, retirés : ${retires.join(', ')}` : ''}`);
  return { nouveaux, retires };
}
