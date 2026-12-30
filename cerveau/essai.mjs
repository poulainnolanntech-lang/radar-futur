// Essai complet sans réseau : un faux téléphone s'inscrit, signe, et tout ce qui doit être refusé l'est.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { generateKeyPairSync, createSign, createHash, randomBytes } from 'node:crypto';
const ici = new URL('.', import.meta.url), code = randomBytes(32).toString('base64url'), perime = randomBytes(32).toString('base64url');
const sha = x => createHash('sha256').update(x).digest('hex');
const liste = [{ empreinte: sha(code), jusque: '2099-01-01', telephones: 2 }, { empreinte: sha(perime), jusque: '2020-01-01' }];
writeFileSync(new URL('_essai.mjs', ici), readFileSync(new URL('worker.js', ici), 'utf8').replace("import INSCRIPTIONS from './inscriptions.json';", `const INSCRIPTIONS = ${JSON.stringify(liste)};`));
const w = await import(new URL('_essai.mjs', ici)); rmSync(new URL('_essai.mjs', ici));
const kv = new Map(), env = { CLE_GOOGLE: 'CLE-SECRETE', TELEPHONES: { get: async k => kv.get(k)?.v ?? null, put: async (k, v, o) => void kv.set(k, { v, m: o?.metadata }), delete: async k => void kv.delete(k), list: async ({ prefix }) => ({ keys: [...kv].filter(([k]) => k.startsWith(prefix)).map(([name, x]) => ({ name, metadata: x.m })) }) } };
let vers = null; globalThis.fetch = async (u, o) => { vers = { u, o }; return new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }); };
const B = 'https://cerveau.exemple'; let ko = 0; const juge = (n, oui) => { console.log(`${oui ? 'OK   ' : 'ÉCHEC'} ${n}`); if (!oui) ko++; };
function telephone() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), cle = publicKey.export({ type: 'spki', format: 'der' }).toString('base64'); const signer = t => createSign('SHA256').update(t).sign(privateKey).toString('base64');
  const t = { cle, signer, id: '', inscrire: async (c, x = {}) => { const r = await w.default.fetch(new Request(`${B}/inscrire`, { method: 'POST', body: JSON.stringify({ code: c, cle, signature: signer(`inscription\n${c}`), ...x }) }), env); if (r.status === 200) t.id = (await r.clone().json()).id; return r; },
    demander: (methode, chemin, corps = '', x = {}) => { const q = String(x.quand ?? Date.now()), s = x.signature ?? signer(w.aSigner(x.id ?? t.id, q, methode, x.signe ?? chemin, sha(x.corpsSigne ?? corps))); return w.default.fetch(new Request(B + chemin, { method: methode, body: corps || undefined, headers: { 'X-Telephone': x.id ?? t.id, 'X-Quand': q, 'X-Signature': s } }), env); } };
  return t;
}
const P = '/v1beta/models/gemini-3.8-flash:generateContent', a = telephone(), b = telephone(), c = telephone();
juge('avant inscription : refusé', (await a.demander('POST', P, '{}', { id: 'a'.repeat(24) })).status === 401);
juge('mauvais code : refusé', (await a.inscrire(randomBytes(32).toString('base64url'))).status === 403);
juge('code périmé : refusé', (await a.inscrire(perime)).status === 403);
juge('clé d\'un autre : refusée', (await a.inscrire(code, { cle: b.cle })).status === 403);
juge('inscription', (await a.inscrire(code)).status === 200 && /^[0-9a-f]{24}$/.test(a.id));
juge('se réinscrire ne coûte rien', (await a.inscrire(code)).status === 200);
let r = await a.demander('POST', P, '{"contents":[]}'); juge('demande signée', r.status === 200 && vers.o.headers['x-goog-api-key'] === 'CLE-SECRETE' && !vers.u.includes('SECRETE'));
juge('la clé ne revient jamais', !(await r.text()).includes('SECRETE') && ![...r.headers].flat().join().includes('SECRETE'));
juge('liste des modèles', (await a.demander('GET', '/v1beta/models?pageSize=1000')).status === 200);
juge('réponse mot à mot', (await a.demander('POST', P.replace(':generateContent', ':streamGenerateContent') + '?alt=sse', '{}')).status === 200 && (await a.demander('POST', P.replace(':generateContent', ':streamGenerateContent'), '{}')).status === 404);
{ const avant = globalThis.fetch; globalThis.fetch = async (u, o) => { vers = { u, o }; return Response.json({ name: 'auth_tokens/abc' }); }; const d = await a.demander('POST', '/direct', '{}'), t = await d.text(); juge('laissez-passer pour le direct', d.status === 200 && t.includes('auth_tokens/abc') && !t.includes('SECRETE') && JSON.parse(vers.o.body).uses === 1); juge('direct sans signature : refusé', (await w.default.fetch(new Request(B + '/direct', { method: 'POST', body: '{}' }), env)).status === 401); globalThis.fetch = avant; }
juge('contenu changé en route : refusé', (await a.demander('POST', P, '{"b":1}', { corpsSigne: '{"a":1}' })).status === 401);
juge('autre adresse que celle signée : refusée', (await a.demander('POST', P, '{}', { signe: '/v1beta/models/gemini-x:generateContent' })).status === 401);
juge('vieille demande rejouée : refusée', (await a.demander('POST', P, '{}', { quand: Date.now() - 6 * 60e3 })).status === 401);
for (const [m, ch] of [['POST', '/v1beta/files'], ['GET', '/v1beta/models?key=x'], ['POST', '/v1beta/models/gemini-x:batchGenerateContent'], ['DELETE', '/v1beta/models'], ['POST', '/v1beta/models/../../x:generateContent'], ['GET', '/v1beta/cachedContents']]) juge(`${m} ${ch} : fermé`, (await a.demander(m, ch, m === 'POST' ? '{}' : '')).status === 404);
juge('deuxième téléphone', (await b.inscrire(code)).status === 200); juge('troisième avec le même code : refusé', (await c.inscrire(code)).status === 403);
let n = 0; for (let i = 0; i < 60; i++) if ((await b.demander('POST', P, '{}')).status === 429) n++; juge('emballement freiné', n >= 15);
kv.delete(`tel:${b.id}`); juge('sans clé : le dit', (await w.default.fetch(new Request(B), { ...env, CLE_GOOGLE: '' }).then(x => x.json())).etat === 'cle absente');
// signatures DER de toutes les longueurs
let bon = 0; for (let i = 0; i < 400; i++) { const t = telephone(), s = Buffer.from(t.signer(`x${i}`), 'base64'), brut = w.derVersBrut(s), k = await crypto.subtle.importKey('spki', Buffer.from(t.cle, 'base64'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); if (brut && await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, brut, new TextEncoder().encode(`x${i}`))) bon++; } juge(`signatures Android lues ${bon}/400`, bon === 400);
process.exit(ko ? 1 : 0);
