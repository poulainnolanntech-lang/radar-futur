// ASSISTANT RADAR FUTUR — programme a installer sur Cloudflare Workers (gratuit).
// Il garde la cle Mistral cachee, cherche les articles du site qui repondent a la question,
// puis demande a l'IA de repondre en s'appuyant dessus.
//
// Reglages a faire dans Cloudflare (Settings > Variables and Secrets) :
//   MISTRAL_API_KEY  (secret)  la cle Mistral
//   SITE             (texte)   https://poulainnolanntech-lang.github.io/radar-futur/
//   LIMITE_JOUR      (texte)   nombre maximum de questions par jour, par exemple 200
// Facultatif : un espace KV nomme QUOTA pour compter les questions de facon fiable.

const SECOURS = ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest'];
let modelesCache = { quand: 0, liste: [] };

// Toujours le modele le plus puissant disponible sur le compte : Large le plus recent d'abord.
async function modeles(env) {
  if (Date.now() - modelesCache.quand < 6 * 3600 * 1000 && modelesCache.liste.length) return modelesCache.liste;
  try {
    const rep = await fetch('https://api.mistral.ai/v1/models', { headers: { 'Authorization': `Bearer ${env.MISTRAL_API_KEY}` } });
    const ids = ((await rep.json()).data || []).filter(m => m.capabilities?.completion_chat !== false).map(m => m.id);
    const famille = id => /^mistral-large/.test(id) ? 3 : /^mistral-medium/.test(id) ? 2 : /^mistral-small/.test(id) ? 1 : 0;
    const version = id => { const m = id.match(/-(\d{4})$/); return m ? Number(m[1]) : (/latest$/.test(id) ? 1 : 0); };
    const classes = [...new Set(ids)].filter(id => famille(id) > 0 && !/vision|embed|ocr|moderation|creative/.test(id))
      .sort((a, b) => famille(b) - famille(a) || version(b) - version(a));
    modelesCache = { quand: Date.now(), liste: classes.length ? [...classes, ...SECOURS.filter(m => !classes.includes(m))] : SECOURS };
  } catch {
    modelesCache = { quand: Date.now(), liste: SECOURS };
  }
  return modelesCache.liste;
}
let cacheArticles = { quand: 0, liste: [] };
let compteurMemoire = { jour: '', n: 0 };

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function entetes(env, origine) {
  const site = new URL(env.SITE || 'https://example.invalid/').origin;
  return {
    'Access-Control-Allow-Origin': origine === site ? site : site,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8'
  };
}

async function articles(env) {
  if (Date.now() - cacheArticles.quand < 5 * 60 * 1000 && cacheArticles.liste.length) return cacheArticles.liste;
  const rep = await fetch(new URL('data/articles.json', env.SITE), { cf: { cacheTtl: 300 } });
  const liste = rep.ok ? await rep.json() : [];
  cacheArticles = { quand: Date.now(), liste: Array.isArray(liste) ? liste : [] };
  return cacheArticles.liste;
}

function choisir(liste, question, idsProposes) {
  const termes = norm(question).split(/\W+/).filter(m => m.length > 2);
  const notes = liste.map(a => {
    const t = norm([a.titre, a.titreOriginal, a.resume, (a.corps || []).join(' ')].join(' '));
    let s = idsProposes.includes(a.id) ? 3 : 0;
    for (const m of termes) if (t.includes(m)) s += 1;
    return [s + (Date.parse(a.date) || 0) / 1e14, a];
  }).filter(x => x[0] >= 1);
  const trouves = notes.sort((x, y) => y[0] - x[0]).slice(0, 6).map(x => x[1]);
  return trouves.length ? trouves : liste.slice(0, 6); // a defaut, les dernieres actualites
}

async function quotaDepasse(env) {
  const limite = Number(env.LIMITE_JOUR || 200);
  const jour = new Date().toISOString().slice(0, 10);
  if (env.QUOTA) {
    const n = Number(await env.QUOTA.get(jour)) || 0;
    if (n >= limite) return true;
    await env.QUOTA.put(jour, String(n + 1), { expirationTtl: 172800 });
    return false;
  }
  if (compteurMemoire.jour !== jour) compteurMemoire = { jour, n: 0 };
  compteurMemoire.n++;
  return compteurMemoire.n > limite;
}

async function demanderIA(env, messages) {
  let derniere = '';
  for (const modele of await modeles(env)) {
    const rep = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${env.MISTRAL_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modele, temperature: 0.3, max_tokens: 900, messages })
    });
    if (rep.status === 429 || rep.status === 403) { derniere = `${modele} : ${rep.status}`; continue; }
    if (!rep.ok) throw new Error(`IA : ${rep.status}`);
    const json = await rep.json();
    return json.choices?.[0]?.message?.content || '';
  }
  throw new Error(`IA saturée (${derniere})`);
}

export default {
  async fetch(request, env) {
    const h = entetes(env, request.headers.get('Origin'));
    if (request.method === 'OPTIONS') return new Response(null, { headers: h });
    if (request.method !== 'POST') return new Response(JSON.stringify({ erreur: 'Méthode non autorisée' }), { status: 405, headers: h });
    try {
      const corps = await request.json();
      const question = String(corps.question || '').slice(0, 500).trim();
      if (!question) return new Response(JSON.stringify({ erreur: 'Question vide' }), { status: 400, headers: h });
      if (await quotaDepasse(env)) return new Response(JSON.stringify({ erreur: 'Limite de questions atteinte pour aujourd’hui' }), { status: 429, headers: h });

      const choisis = choisir(await articles(env), question, Array.isArray(corps.articles) ? corps.articles.map(String) : []);
      const contexte = choisis.map(a => `[${a.id}] ${a.titre} (${(a.date || '').slice(0, 10)})\n${a.resume}\n${(a.corps || []).join('\n').slice(0, 1500)}`).join('\n\n');
      const historique = (Array.isArray(corps.historique) ? corps.historique : [])
        .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        .slice(-6).map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));

      const systeme = `Tu es l'assistant du site Radar Futur, un média francophone sur les technologies du futur.
Réponds toujours en français, de façon claire, chaleureuse et concise (5 phrases maximum sauf si on te demande plus).
Appuie-toi en priorité sur les articles du site fournis ci-dessous. Pour une actualité récente, n'utilise QUE ces articles : n'invente jamais de faits, de chiffres ou de dates.
Tu peux expliquer des notions générales (ce qu'est un qubit, un LIDAR...) avec tes connaissances.
Si les articles ne répondent pas à la question, dis-le simplement et propose de chercher autrement.
Termine par la liste des identifiants d'articles utilisés, sur une dernière ligne au format : ARTICLES: id1, id2

Articles du site :
${contexte}`;

      const texte = await demanderIA(env, [{ role: 'system', content: systeme }, ...historique, { role: 'user', content: question }]);
      const ligne = texte.match(/ARTICLES:\s*(.*)$/m);
      const ids = ligne ? ligne[1].split(/[,\s]+/).filter(id => choisis.some(a => a.id === id)) : [];
      const reponse = texte.replace(/ARTICLES:.*$/m, '').trim();
      return new Response(JSON.stringify({ reponse, articles: ids }), { headers: h });
    } catch (e) {
      return new Response(JSON.stringify({ erreur: String(e.message || e) }), { status: 500, headers: h });
    }
  }
};
