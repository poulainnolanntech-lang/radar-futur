// ALERTES RADAR FUTUR (Cloudflare Worker, gratuit). Installé par .github/workflows/alertes.yml.
// Envoie de vraies notifications à l'application installée, même fermée. Aucun nom, aucun compte : seulement l'adresse d'envoi donnée par le navigateur.
//  GET  /cle         : clé publique, demandée par le navigateur avant de s'abonner
//  POST /abonner     : { abonnement, brief, infos }
//  POST /desabonner  : { endpoint }
//  POST /essai       : { endpoint } envoie une notification d'essai à cet appareil, s'il est abonné
//  GET  /derniere    : ce que la notification doit afficher (elle arrive vide, l'application vient lire ici)
// Toutes les 10 minutes : le brief du matin s'il vient de paraître, et les grosses annonces choisies par le robot.
const HOTES = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
const b64 = o => btoa(String.fromCharCode(...new Uint8Array(o))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const texte64 = t => b64(new TextEncoder().encode(t));
const empreinte = async t => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
export const hoteAutorise = e => { try { const u = new URL(e); return u.protocol === 'https:' && !u.port && HOTES.some(h => h.test(u.hostname)); } catch { return false; } };

// La clé d'envoi est créée une seule fois et ne quitte jamais cet espace de stockage privé.
let cles = null;
async function lireCles(env) {
  if (cles) return cles;
  let k = await env.ABONNES.get('cles', 'json');
  if (!k) {
    const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    k = { prive: await crypto.subtle.exportKey('jwk', p.privateKey), public: b64(await crypto.subtle.exportKey('raw', p.publicKey)) };
    await env.ABONNES.put('cles', JSON.stringify(k));
  }
  return (cles = { public: k.public, prive: await crypto.subtle.importKey('jwk', k.prive, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) });
}
export async function jeton(k, endpoint, sujet, maintenant = Date.now()) {
  const corps = `${texte64('{"typ":"JWT","alg":"ES256"}')}.${texte64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(maintenant / 1000) + 12 * 3600, sub: sujet }))}`;
  return `${corps}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.prive, new TextEncoder().encode(corps)))}`;
}
async function envoyer(env, endpoint, urgence = 'normal') {
  const k = await lireCles(env);
  const r = await fetch(endpoint, { method: 'POST', headers: { TTL: '21600', Urgency: urgence, Authorization: `vapid t=${await jeton(k, endpoint, env.SITE)}, k=${k.public}` } });
  return r.status;
}
const paris = d => Object.fromEntries(new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(d).map(p => [p.type, p.value]));

/** Ce qu'il faut envoyer maintenant, au plus une notification par passage. */
export function choisir({ brief, alertes, etat, maintenant }) {
  const p = paris(new Date(maintenant)), jour = `${p.year}-${p.month}-${p.day}`, h = Number(p.hour) % 24;
  if (h < 7 || h >= 22) return null;   // jamais la nuit
  if (brief?.jour === jour && etat.brief !== jour && h < 12) {
    const t = (brief.sujets || []).slice(0, 3).map(s => s.titre).filter(Boolean);
    return { genre: 'brief', etat: { ...etat, brief: jour }, note: { id: `brief-${jour}`, titre: 'Votre brief du matin est prêt', corps: t.join(' · ').slice(0, 220), lien: '#/brief' } };
  }
  const deja = etat.deja || [];
  const a = (Array.isArray(alertes) ? alertes : []).find(x => x?.id && !deja.includes(x.id) && maintenant - Date.parse(x.le) < 4 * 36e5);
  return a ? { genre: 'infos', etat: { ...etat, deja: [...deja, a.id].slice(-60) }, note: { id: a.id, titre: String(a.titre).slice(0, 120), corps: String(a.resume || '').slice(0, 220), lien: `#/article/${encodeURIComponent(a.id)}` } } : null;
}

export default {
  async fetch(req, env) {
    const site = new URL(env.SITE).origin, chemin = new URL(req.url).pathname;
    const tetes = { 'Access-Control-Allow-Origin': site, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
    const rep = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: tetes });
    if (req.method === 'OPTIONS') return new Response(null, { headers: tetes });
    if (req.method === 'GET' && chemin === '/cle') return rep({ cle: (await lireCles(env)).public });
    if (req.method === 'GET' && chemin === '/derniere') return rep(await env.ABONNES.get('derniere', 'json') || {});
    if (req.method !== 'POST' || req.headers.get('Origin') !== site) return rep({ erreur: 'Demande refusée' }, 403);
    const brut = await req.text(); if (brut.length > 4000) return rep({ erreur: 'Demande trop longue' }, 413);
    let d; try { d = JSON.parse(brut); } catch { return rep({ erreur: 'Demande illisible' }, 400); }
    const endpoint = String(d?.abonnement?.endpoint || d?.endpoint || '');
    if (!hoteAutorise(endpoint)) return rep({ erreur: 'Adresse inconnue' }, 400);
    const cle = `a:${await empreinte(endpoint)}`;
    if (chemin === '/abonner') { await env.ABONNES.put(cle, JSON.stringify({ endpoint, brief: d.brief !== false, infos: d.infos !== false })); return rep({ ok: true }); }
    if (chemin === '/desabonner') { await env.ABONNES.delete(cle); return rep({ ok: true }); }
    if (chemin === '/essai') {
      const x = await env.ABONNES.get(cle, 'json'); if (!x) return rep({ erreur: 'Appareil non abonné' }, 404);
      if (x.essai && Date.now() - x.essai < 20000) return rep({ erreur: 'Attendez quelques secondes' }, 429);
      await env.ABONNES.put(cle, JSON.stringify({ ...x, essai: Date.now() }));
      const s = await envoyer(env, endpoint, 'high'); return rep({ ok: s < 300, statut: s }, s < 300 ? 200 : 502);
    }
    return rep({ erreur: 'Inconnu' }, 404);
  },
  async scheduled(_, env) {
    const lire = f => fetch(new URL(`data/${f}?v=${Date.now()}`, env.SITE)).then(r => r.ok ? r.json() : null).catch(() => null);
    const [brief, alertes, etat] = await Promise.all([lire('brief.json'), lire('alertes.json'), env.ABONNES.get('etat', 'json')]);
    const x = choisir({ brief, alertes, etat: etat || {}, maintenant: Date.now() }); if (!x) return;
    // L'état d'abord : une panne au milieu ne doit jamais faire sonner deux fois.
    await env.ABONNES.put('etat', JSON.stringify(x.etat)); await env.ABONNES.put('derniere', JSON.stringify(x.note));
    const l = await env.ABONNES.list({ prefix: 'a:', limit: 40 });
    for (const { name } of l.keys) {
      const a = await env.ABONNES.get(name, 'json'); if (!a?.[x.genre]) continue;
      const s = await envoyer(env, a.endpoint).catch(() => 0);
      if (s === 404 || s === 410) await env.ABONNES.delete(name);   // application désinstallée
    }
  }
};
