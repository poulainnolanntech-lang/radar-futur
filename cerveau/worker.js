// CERVEAU (Cloudflare Worker) : permet à une application personnelle de parler à l'IA de Google sans contenir la clé.
// Installé par .github/workflows/cerveau.yml. La clé est un secret de Cloudflare (CLE_GOOGLE) : elle n'est ni ici, ni dans l'application.
//
//  1. Inscription (une fois par téléphone) : l'application présente un code à usage limité, fabriqué avec son fichier d'installation, et sa clé publique.
//     Seule l'empreinte du code est connue ici (cerveau/inscriptions.json). La clé privée ne sort jamais de la puce du téléphone.
//  2. Chaque demande est signée par cette puce : date, adresse et contenu. Sans signature d'un téléphone inscrit, rien ne passe.
//
// Rien n'est enregistré : ni question, ni réponse, ni journal.
//
//  3. Mises à jour : la nouvelle version de l'application attend ici, en morceaux. N'importe qui peut en déposer un, mais seul le bon passe :
//     l'empreinte de chaque morceau est écrite d'avance dans cerveau/version.json. Seul un téléphone inscrit peut les lire.
import INSCRIPTIONS from './inscriptions.json';
import FICHE from './version.json';

const GOOGLE = 'https://generativelanguage.googleapis.com';
const ECART = 5 * 60e3, TAILLE = 6e6, PAR_MINUTE = 40, APPAREILS = 3, PAR_CODE = 2;
const rep = (code, message, extra = {}) => new Response(JSON.stringify({ error: { code, message, relais: true, ...extra } }), { status: code, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const octets = b64 => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hexa = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const empreinte = async x => hexa(await crypto.subtle.digest('SHA-256', typeof x === 'string' ? new TextEncoder().encode(x) : x));

/** Android signe au format DER, le navigateur attend les deux nombres côte à côte (32 + 32 octets). */
export function derVersBrut(d) {
  if (d.length < 8 || d[0] !== 0x30) return null; let i = d[1] & 0x80 ? 2 + (d[1] & 0x7f) : 2; const o = new Uint8Array(64);
  for (let k = 0; k < 2; k++) {
    if (d[i] !== 2) return null; let l = d[i + 1], j = i + 2; i = j + l; if (i > d.length) return null;
    while (l > 32 && d[j] === 0) { j++; l--; } if (l > 32) return null; o.set(d.subarray(j, j + l), 32 * k + 32 - l);
  }
  return o;
}
const importer = b64 => crypto.subtle.importKey('spki', octets(b64), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
async function verifier(clePublique, texte, signature) {
  const s = derVersBrut(octets(signature)); if (!s) return false;
  return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await importer(clePublique), s, new TextEncoder().encode(texte));
}
/** Ce que le téléphone signe. Le même texte est construit dans l'application (Relais.kt). */
export const aSigner = (id, quand, methode, chemin, corps) => [id, quand, methode, chemin, corps].join('\n');

/** Ce qui a le droit de passer : lire la liste des modèles, et leur parler. Rien d'autre de Google n'est joignable. */
export function permis(methode, url) {
  if (methode === 'GET' && url.pathname === '/v1beta/models') return [...url.searchParams.keys()].every(k => k === 'pageSize' || k === 'pageToken');
  if (methode !== 'POST') return false;
  if (/^\/v1beta\/models\/(gemini|gemma)[a-z0-9.\-]{0,60}:generateContent$/.test(url.pathname)) return !url.search;
  return url.search === '?alt=sse' && /^\/v1beta\/models\/(gemini|gemma)[a-z0-9.\-]{0,60}:streamGenerateContent$/.test(url.pathname);   // la réponse arrive mot à mot
}

async function inscrire(req, env) {
  if (Number(req.headers.get('Content-Length') || 0) > 4000) return rep(413, 'Demande trop longue');
  const d = await req.json().catch(() => null); if (!d || typeof d.code !== 'string' || d.code.length < 32 || d.code.length > 100 || typeof d.cle !== 'string' || d.cle.length > 400) return rep(400, 'Inscription incomplète');
  const e = await empreinte(d.code), i = INSCRIPTIONS.find(x => x.empreinte === e);
  if (!i || Date.parse(i.jusque) < Date.now()) return rep(403, "Ce code d'installation n'est pas reconnu.");
  // la preuve que ce téléphone possède bien la clé qu'il présente
  const id = (await empreinte(d.cle)).slice(0, 24); if (!await verifier(d.cle, `inscription\n${d.code}`, String(d.signature || '')).catch(() => false)) return rep(403, 'Signature refusée');
  if (await env.TELEPHONES.get(`tel:${id}`)) return Response.json({ id });
  const pris = JSON.parse(await env.TELEPHONES.get(`code:${e}`) || '[]'), max = Number(i.telephones || PAR_CODE);
  if (pris.length >= max) return rep(403, "Ce code d'installation a déjà servi.");
  const tous = (await env.TELEPHONES.list({ prefix: 'tel:' })).keys;
  if (tous.length >= APPAREILS) await env.TELEPHONES.delete(tous.map(k => [k.metadata?.quand || 0, k.name]).sort((a, b) => a[0] - b[0])[0][1]);   // le plus ancien laisse sa place
  await env.TELEPHONES.put(`tel:${id}`, d.cle, { metadata: { quand: Date.now() } }); await env.TELEPHONES.put(`code:${e}`, JSON.stringify([...pris, id]));
  return Response.json({ id });
}

/** Conversation en direct : un laissez-passer d'une seule utilisation, valable une minute pour commencer et quinze pour parler. La clé ne sort pas d'ici. */
async function direct(env) {
  const t = Date.now(), corps = { uses: 1, newSessionExpireTime: new Date(t + 60e3).toISOString(), expireTime: new Date(t + 16 * 60e3).toISOString() };
  const r = await fetch(`${GOOGLE}/v1beta/auth_tokens`, { method: 'POST', headers: { 'x-goog-api-key': env.CLE_GOOGLE, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  const j = await r.json().catch(() => null); if (!r.ok || !j?.name) return rep(r.ok ? 502 : r.status, j?.error?.message || 'Google ne donne pas de laissez-passer');
  return Response.json({ jeton: j.name, jusque: t + 16 * 60e3 }, { headers: { 'Cache-Control': 'no-store' } });
}

const MORCEAU = 2e6, cleDuMorceau = e => `apk:${e}`;
const attendus = () => [...(FICHE.morceaux || []), ...(FICHE.notes ? [FICHE.notes] : [])];
async function deposer(req, env, e) {
  if (!attendus().includes(e)) return rep(404, 'Morceau inconnu');
  const corps = await req.arrayBuffer(); if (corps.byteLength > MORCEAU || await empreinte(corps) !== e) return rep(400, 'Ce morceau ne correspond pas à son empreinte');
  await env.TELEPHONES.put(cleDuMorceau(e), corps);
  // les morceaux des versions d'avant s'en vont
  const ici = (await env.TELEPHONES.list({ prefix: 'apk:' })).keys.map(k => k.name), bons = new Set(attendus().map(cleDuMorceau)); for (const k of ici) if (!bons.has(k)) await env.TELEPHONES.delete(k);
  return Response.json({ recu: e, manque: attendus().filter(x => x !== e && !ici.includes(cleDuMorceau(x))).length });
}
/** La version qui attend, seulement quand tous ses morceaux sont arrivés. */
async function version(env) {
  const sans = { headers: { 'Cache-Control': 'no-store' } }, ici = new Set((await env.TELEPHONES.list({ prefix: 'apk:' })).keys.map(k => k.name));
  if (!FICHE.version || attendus().some(e => !ici.has(cleDuMorceau(e)))) return Response.json({ version: 0 }, sans);
  const notes = FICHE.notes ? JSON.parse(await env.TELEPHONES.get(cleDuMorceau(FICHE.notes)) || '[]') : []; return Response.json({ ...FICHE, notes }, sans);
}
async function morceau(env, e) {
  const x = FICHE.morceaux?.includes(e) && await env.TELEPHONES.get(cleDuMorceau(e), 'arrayBuffer'); if (!x) return rep(404, 'Morceau absent');
  return new Response(x, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
}

const cles = new Map(), rythme = new Map();
async function cleDe(id, env) {   // gardée quelques minutes : un téléphone retiré perd vite l'accès
  const x = cles.get(id); if (x && Date.now() - x.quand < 5 * 60e3) return x.cle;
  const cle = await env.TELEPHONES.get(`tel:${id}`); if (cle) cles.set(id, { cle, quand: Date.now() }); else cles.delete(id); return cle;
}
// La clé déposée marche-t-elle ? Demandé à Google au plus une fois toutes les dix minutes ; la page ne dit que « pret » ou ce qui manque.
let sante = { quand: 0, etat: '' };
async function etat(env) {
  if (!env.CLE_GOOGLE) return 'cle absente'; if (Date.now() - sante.quand < 10 * 60e3) return sante.etat;
  const r = await fetch(`${GOOGLE}/v1beta/models?pageSize=1`, { headers: { 'x-goog-api-key': env.CLE_GOOGLE } }).then(x => x.status).catch(() => 0);
  sante = { quand: Date.now(), etat: r === 200 ? 'pret' : r === 400 || r === 401 || r === 403 ? 'cle refusee par Google' : `Google ne repond pas (${r})` }; return sante.etat;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') return Response.json({ etat: await etat(env), telephones: (await env.TELEPHONES.list({ prefix: 'tel:' })).keys.length, version: FICHE.version || 0 });
    if (req.method === 'POST' && url.pathname === '/inscrire') return inscrire(req, env);
    const pose = req.method === 'POST' && !url.search && url.pathname.match(/^\/depot\/([0-9a-f]{64})$/); if (pose) return Number(req.headers.get('Content-Length') || 0) > MORCEAU ? rep(413, 'Morceau trop gros') : deposer(req, env, pose[1]);
    const maj = req.method === 'GET' && !url.search && url.pathname.match(/^\/(?:version|morceau\/([0-9a-f]{64}))$/);
    const endirect = req.method === 'POST' && url.pathname === '/direct' && !url.search;
    if (!endirect && !maj && !permis(req.method, url)) return rep(404, 'Adresse inconnue');
    const id = req.headers.get('X-Telephone') || '', quand = req.headers.get('X-Quand') || '', signature = req.headers.get('X-Signature') || '';
    if (!/^[0-9a-f]{24}$/.test(id) || !/^\d{13}$/.test(quand) || signature.length < 80 || signature.length > 200) return rep(401, 'Téléphone non reconnu', { inscrire: true });
    if (Math.abs(Date.now() - Number(quand)) > ECART) return rep(401, "L'heure du téléphone n'est pas bonne.", { heure: Date.now() });
    const cle = await cleDe(id, env); if (!cle) return rep(401, 'Téléphone non reconnu', { inscrire: true });
    if (Number(req.headers.get('Content-Length') || 0) > TAILLE) return rep(413, 'Demande trop longue');
    const corps = req.method === 'POST' ? await req.arrayBuffer() : new ArrayBuffer(0); if (corps.byteLength > TAILLE) return rep(413, 'Demande trop longue');
    if (!await verifier(cle, aSigner(id, quand, req.method, url.pathname + url.search, await empreinte(corps)), signature).catch(() => false)) return rep(401, 'Signature refusée');
    const m = Math.floor(Date.now() / 6e4), r = rythme.get(id); if (r?.m === m) { if (++r.n > PAR_MINUTE) return rep(429, 'Trop de demandes en une minute'); } else rythme.set(id, { m, n: 1 });
    if (maj) return maj[1] ? morceau(env, maj[1]) : version(env);
    if (!env.CLE_GOOGLE) return rep(503, "La clé n'a pas encore été déposée.");
    if (endirect) return direct(env);
    const g = await fetch(GOOGLE + url.pathname + url.search, { method: req.method, headers: { 'x-goog-api-key': env.CLE_GOOGLE, 'Content-Type': 'application/json; charset=utf-8' }, body: req.method === 'POST' ? corps : undefined });
    return new Response(g.body, { status: g.status, headers: { 'Content-Type': g.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store' } });
  },
};
