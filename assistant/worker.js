// ASSISTANT RADAR FUTUR (Cloudflare Worker, IA gratuite Groq). Installe automatiquement par .github/workflows/assistant.yml.
// Actions :
//  - question    : discussion libre, appuyee sur les articles du site
//  - resume      : resume d'un article (texte fourni par le site)
//  - simplifier  : explication simple d'un article
//  - approfondir : contexte, enjeux et questions a se poser
//  - formulaire  : questions a choix generees pour un comparatif (« lequel est fait pour moi ? »)
//  - conseil     : recommandation personnalisee a partir des reponses au formulaire
//  - comparer    : comparaison en direct de plusieurs produits notes choisis par le lecteur
//  - noter       : fiche notee d'un produit quelconque (recherche sur Internet : presse, Wikipedia, tests du site)
//  - comparer-libre : comparaison de 2 a 8 produits quelconques (meme recherche pour chacun)
const MODELES = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
let cacheArticles = { quand: 0, liste: [] };
const UA = { 'User-Agent': 'RadarFutur/1.0 (https://poulainnolanntech-lang.github.io/radar-futur/; assistant du site)' };
// Petite memoire des analyses du Labo (6 h) : la meme demande ne consomme pas deux fois le quota d'IA
const cacheLabo = new Map();
const lireCache = cle => { const x = cacheLabo.get(cle); return x && Date.now() - x.quand < 6 * 3600e3 ? x.donnees : null; };
const ecrireCache = (cle, donnees) => { cacheLabo.set(cle, { quand: Date.now(), donnees }); if (cacheLabo.size > 300) cacheLabo.delete(cacheLabo.keys().next().value); return donnees; };
// Les IA renvoient parfois « 8,5 » ou « 8/10 » : on remet des nombres propres
const nombre = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? Math.max(0, Math.min(10, Math.round(x * 10) / 10)) : null; };
const indice = (v, n) => { const x = Number(v); return Number.isInteger(x) && x >= 0 && x < n ? x : -1; };
const enTexte = v => typeof v === 'string' ? v : v && typeof v === 'object' ? String(v.texte || v.description || v.pourQui || Object.values(v).find(x => typeof x === 'string') || '') : String(v ?? '');
function nettoyerFiche(r) {
  return { ...r, noteGlobale: nombre(r.noteGlobale), criteres: (Array.isArray(r.criteres) ? r.criteres : []).filter(c => c && c.nom).map(c => ({ nom: enTexte(c.nom), note: nombre(c.note) ?? 0, commentaire: enTexte(c.commentaire) })),
    pointsForts: (r.pointsForts || []).map(enTexte).filter(Boolean), pointsFaibles: (r.pointsFaibles || []).map(enTexte).filter(Boolean),
    caracteristiques: (r.caracteristiques || []).filter(c => c && c.nom).map(c => ({ nom: enTexte(c.nom), valeur: enTexte(c.valeur) })), notesPresse: (r.notesPresse || []).filter(x => x && x.media && x.note).map(x => ({ media: enTexte(x.media), note: enTexte(x.note) })) };
}
function nettoyerComparaison(r, n) {
  return { ...r, tableau: (Array.isArray(r.tableau) ? r.tableau : []).filter(l => l && l.critere).map(l => ({ critere: enTexte(l.critere), valeurs: Array.from({ length: n }, (_, i) => enTexte((l.valeurs || [])[i] ?? '—')), meilleur: indice(l.meilleur, n) })),
    pourQui: Array.from({ length: n }, (_, i) => enTexte((r.pourQui || [])[i] || '')), gagnant: indice(r.gagnant, n),
    produits: Array.isArray(r.produits) ? r.produits.map(p => ({ nom: enTexte(p?.nom), note: nombre(p?.note) })) : undefined };
}
let compteurMemoire = { jour: '', n: 0 };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function entetes(env) {
  const site = new URL(env.SITE || 'https://example.invalid/').origin;
  return { 'Access-Control-Allow-Origin': site, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json; charset=utf-8' };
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
  return trouves.length ? trouves : liste.slice(0, 6);
}
async function quotaDepasse(env) {
  const limite = Number(env.LIMITE_JOUR || 200), jour = new Date().toISOString().slice(0, 10);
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
async function demanderIA(env, messages, { json = false, max = 900 } = {}) {
  let derniere = '';
  for (const modele of MODELES) {
    const corps = { model: modele, temperature: 0.3, max_tokens: max, messages };
    if (/gpt-oss/.test(modele)) { corps.reasoning_effort = 'low'; corps.include_reasoning = false; }
    if (/qwen/.test(modele)) corps.reasoning_effort = 'none';
    if (json) corps.response_format = { type: 'json_object' };
    const rep = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { 'Authorization': `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps)
    });
    if (rep.status === 429 || rep.status === 413 || rep.status === 403 || rep.status === 404 || rep.status >= 500) { derniere = `${modele} : ${rep.status}`; continue; }
    if (!rep.ok) throw new Error(`IA : ${rep.status}`);
    const data = await rep.json();
    const texte = (data.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    if (!json) return texte;
    try { return JSON.parse(texte.slice(texte.indexOf('{'), texte.lastIndexOf('}') + 1)); } catch { derniere = `${modele} : JSON`; continue; }
  }
  throw new Error(`IA saturée pour le moment (${derniere})`);
}

// ---------- Recherche d'informations sur un produit (Google Actualites, Wikipedia, tests deja publies sur le site) ----------
const decoder = t => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
async function presse(nom) {
  const res = [];
  for (const [q, fr] of [[`${nom} test`, true], [`${nom} review`, false]]) {
    try {
      const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${fr ? 'fr' : 'en-US'}&gl=${fr ? 'FR' : 'US'}&ceid=${fr ? 'FR:fr' : 'US:en'}`, { headers: { 'User-Agent': 'Mozilla/5.0 (RadarFutur)' } });
      if (!r.ok) continue;
      const xml = await r.text();
      for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const titre = decoder((m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
        const lien = decoder((m[1].match(/<link>([\s\S]*?)<\/link>/) || [])[1]);
        if (titre) res.push({ titre, lien });
        if (res.length >= 16) break;
      }
    } catch { /* recherche suivante */ }
  }
  return res;
}
async function wikipedia(nom) {
  for (const langue of ['fr', 'en']) {
    try {
      const s = await (await fetch(`https://${langue}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(nom)}&srlimit=1&format=json`, { headers: UA })).json();
      const titre = s?.query?.search?.[0]?.title; if (!titre) continue;
      const e = await (await fetch(`https://${langue}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exchars=2500&titles=${encodeURIComponent(titre)}&format=json`, { headers: UA })).json();
      const page = Object.values(e?.query?.pages || {})[0];
      if (page?.extract) return { titre, lien: `https://${langue}.wikipedia.org/wiki/${encodeURIComponent(titre.replace(/ /g, '_'))}`, texte: page.extract };
    } catch { /* langue suivante */ }
  }
  return null;
}
async function testsDuSite(env) {
  try { const r = await fetch(new URL('data/tests.json', env.SITE), { cf: { cacheTtl: 300 } }); return r.ok ? await r.json() : []; } catch { return []; }
}
async function infosProduit(env, nom, tests) {
  const cle = norm(nom).replace(/[^a-z0-9]+/g, ' ').trim();
  const dejaTeste = tests.find(t => norm(t.produit).replace(/[^a-z0-9]+/g, ' ').trim() === cle);
  if (dejaTeste) return { nom, fiche: dejaTeste };
  const [avis, wiki] = await Promise.all([presse(nom), wikipedia(nom)]);
  return { nom, presse: avis, ficheTechnique: wiki ? { titre: wiki.titre, texte: wiki.texte } : null, sources: [...(wiki ? [{ nom: 'Wikipédia', titre: wiki.titre, url: wiki.lien }] : []), ...avis.slice(0, 6).map(a => ({ nom: (a.titre.match(/\s[-–]\s([^-–]+)$/) || [])[1] || 'Presse', titre: a.titre.replace(/\s[-–]\s[^-–]+$/, ''), url: a.lien }))].filter((x, i, t) => x.url && t.findIndex(y => y.url === x.url) === i) };
}

const STYLE = `Tu es l'assistant de Radar Futur, un média high-tech francophone. Réponds toujours en français, clairement, sans exagération.
N'invente aucun fait, chiffre ou caractéristique : utilise seulement les informations fournies. Si une information manque, dis-le.`;
const coupe = (s, n) => String(s || '').slice(0, n);
const texteArticle = a => coupe([`Titre : ${a.titre}`, a.chapo, a.resume, ...(Array.isArray(a.corps) ? a.corps : [])].filter(Boolean).join('\n'), 9000);
const ficheTexte = (f, n = 2200) => coupe(JSON.stringify({ produit: f.produit, categorie: f.categorie, gamme: f.gamme, note: f.noteGlobale, criteres: f.criteres, caracteristiques: f.caracteristiques, prix: f.prixIndicatif, forts: f.pointsForts, faibles: f.pointsFaibles }), n);

async function traiter(env, corps) {
  const action = corps.action || 'question';
  if (action === 'resume' || action === 'simplifier' || action === 'approfondir') {
    const a = corps.article || {};
    const consignes = {
      resume: 'Résume cet article en 4 à 6 points courts et clairs (format : une liste de points commençant par « • »), puis une phrase « En bref : … ».',
      simplifier: 'Explique cet article simplement, comme à un collégien curieux : 2 courts paragraphes, avec une comparaison de la vie de tous les jours. Explique les mots techniques.',
      approfondir: 'Aide le lecteur à aller plus loin : 1) le contexte (ce qui s\'est passé avant), 2) pourquoi c\'est important, 3) trois questions à se poser. Reste fidèle à l\'article, signale ce qui n\'y est pas précisé.'
    };
    const texte = await demanderIA(env, [{ role: 'system', content: `${STYLE}\n${consignes[action]}` }, { role: 'user', content: texteArticle(a) }], { max: 700 });
    return { reponse: texte };
  }
  if (action === 'formulaire') {
    const fiches = (corps.produits || []).slice(0, 12);
    const r = await demanderIA(env, [{ role: 'system', content: `${STYLE}
On te donne les fiches de produits comparés. Crée un court questionnaire pour aider un lecteur à savoir lequel est fait pour lui.
4 à 5 questions, chacune avec 3 ou 4 réponses courtes, spécifiques à ces produits (usage, budget, priorités, critères qui les départagent vraiment).
Réponds en JSON : {"questions":[{"id":"q1","question":"","options":[""]}]}` }, { role: 'user', content: fiches.map(f => ficheTexte(f, Math.min(2200, Math.floor(12000 / fiches.length)))).join('\n') }], { json: true, max: 900 });
    return { questions: (Array.isArray(r.questions) ? r.questions : []).filter(q => q && q.question && Array.isArray(q.options) && q.options.length >= 2).slice(0, 6).map((q, i) => ({ id: `q${i + 1}`, question: enTexte(q.question), options: q.options.map(enTexte).filter(Boolean).slice(0, 5) })) };
  }
  if (action === 'conseil') {
    const fiches = (corps.produits || []).slice(0, 12);
    const texte = await demanderIA(env, [{ role: 'system', content: `${STYLE}
On te donne les fiches de produits et les réponses d'un lecteur à un questionnaire. Recommande-lui LE produit le plus adapté, en t'adressant à lui (« pour vous… »).
Format : une première ligne « Notre conseil : <produit> », puis 3 à 4 phrases qui justifient le choix avec ses réponses, puis une phrase sur l'alternative.` },
      { role: 'user', content: `Produits :\n${fiches.map(f => ficheTexte(f, Math.min(2200, Math.floor(12000 / fiches.length)))).join('\n')}\n\nRéponses du lecteur :\n${coupe(JSON.stringify(corps.reponses || {}), 1500)}` }], { max: 600 });
    return { reponse: texte };
  }
  if (action === 'comparer') {
    const fiches = (corps.produits || []).slice(0, 12);
    if (fiches.length < 2) throw new Error('Choisissez au moins deux produits');
    const r = await demanderIA(env, [{ role: 'system', content: `${STYLE}
Compare ces produits critère par critère à partir de leurs fiches (garde-les tous, dans l'ordre reçu). Pour chaque critère, désigne le meilleur (son numéro dans la liste, en partant de 0) ou -1 en cas d'égalité.
Réponds en JSON : {"titre":"","intro":"","tableau":[{"critere":"","valeurs":[""],"meilleur":0}],"verdict":"","pourQui":[""]}` },
      { role: 'user', content: fiches.map((f, i) => `[${i}] ${ficheTexte(f, Math.min(2000, Math.floor(9000 / fiches.length)))}`).join('\n') }], { json: true, max: Math.min(3000, 800 + 300 * fiches.length) });
    return { comparaison: nettoyerComparaison(r, fiches.length) };
  }
  if (action === 'noter') {
    const nom = coupe(corps.produit, 80).trim();
    if (nom.length < 2) throw new Error('Indiquez un produit');
    const cle = `noter:${norm(nom)}`, deja = lireCache(cle); if (deja) return deja;
    const info = await infosProduit(env, nom, await testsDuSite(env));
    if (info.fiche) return { fiche: info.fiche, dejaPublie: true };
    if (!info.presse.length && !info.ficheTechnique) throw new Error(`Je n'ai pas trouvé assez d'informations sur « ${nom} » pour le noter.`);
    const r = await demanderIA(env, [{ role: 'system', content: `${STYLE}
Tu rédiges la fiche notée d'un produit high-tech à partir des titres de tests de la presse et de sa fiche technique (tu ne l'as pas eu en main).
Notes de 0 à 10 (une décimale), critères adaptés à la catégorie. "notesPresse" : seulement les notes explicitement données par des médias dans les titres fournis.
Réponds en JSON : {"produit":"","categorie":"","gamme":"","titre":"","resume":"","noteGlobale":0,"criteres":[{"nom":"","note":0,"commentaire":""}],"pointsForts":[""],"pointsFaibles":[""],"caracteristiques":[{"nom":"","valeur":""}],"prixIndicatif":"","pourQui":"","verdict":"","notesPresse":[{"media":"","note":""}]}` },
      { role: 'user', content: coupe(JSON.stringify(info), 9000) }], { json: true, max: 1600 });
    return ecrireCache(cle, { fiche: { ...nettoyerFiche(r), produit: r.produit || nom, sources: info.sources, origineNote: 'ia', aLaDemande: true } });
  }
  if (action === 'comparer-libre') {
    const noms = (corps.produits || []).map(n => coupe(n, 80).trim()).filter(Boolean).slice(0, 8);
    if (noms.length < 2) throw new Error('Indiquez au moins deux produits');
    const cle = `comparer:${noms.map(norm).join('|')}`, deja = lireCache(cle); if (deja) return deja;
    const tests = await testsDuSite(env);
    const infos = await Promise.all(noms.map(n => infosProduit(env, n, tests)));
    const r = await demanderIA(env, [{ role: 'system', content: `${STYLE}
Compare ces produits critère par critère à partir des informations fournies (fiches déjà publiées, titres de tests de la presse, fiches techniques). Tu ne les as pas eus en main.
Donne aussi une note sur 10 à chacun. Pour chaque critère, "meilleur" est le numéro du meilleur produit (en partant de 0) ou -1 en cas d'égalité.
Réponds en JSON : {"titre":"","intro":"","produits":[{"nom":"","note":0}],"tableau":[{"critere":"","valeurs":[""],"meilleur":0}],"pourQui":[""],"verdict":"","gagnant":0}` },
      { role: 'user', content: coupe(JSON.stringify(infos.map(i => i.fiche ? { nom: i.nom, ficheDuSite: ficheTexte(i.fiche, Math.floor(8000 / noms.length)) } : { nom: i.nom, presse: i.presse.slice(0, 8).map(p => p.titre.slice(0, 140)), ficheTechnique: i.ficheTechnique?.texte?.slice(0, Math.floor(6000 / noms.length)) })), 10000) }], { json: true, max: Math.min(3000, 900 + 300 * noms.length) });
    return ecrireCache(cle, { comparaison: { ...nettoyerComparaison(r, noms.length), sources: infos.flatMap(i => i.sources || []).filter((x, i, t) => t.findIndex(y => y.url === x.url) === i).slice(0, 12) } });
  }
  // question libre
  const question = coupe(corps.question, 500).trim();
  if (!question) throw new Error('Question vide');
  const choisis = choisir(await articles(env), question, Array.isArray(corps.articles) ? corps.articles.map(String) : []);
  const contexte = choisis.map(a => `[${a.id}] ${a.titre} (${(a.date || '').slice(0, 10)})\n${a.resume}\n${(a.corps || []).join('\n').slice(0, 900)}`).join('\n\n');
  const historique = (Array.isArray(corps.historique) ? corps.historique : []).filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-6).map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));
  const systeme = `${STYLE}
Réponds de façon chaleureuse et concise (5 phrases maximum sauf si on te demande plus). Appuie-toi en priorité sur les articles du site ci-dessous ; pour l'actualité récente, n'utilise QUE ces articles.
Tu peux expliquer des notions générales avec tes connaissances. Termine par la liste des identifiants d'articles utilisés, sur une dernière ligne au format : ARTICLES: id1, id2

Articles du site :
${contexte}`;
  const texte = await demanderIA(env, [{ role: 'system', content: systeme }, ...historique, { role: 'user', content: question }], { max: 700 });
  const ligne = texte.match(/ARTICLES:\s*(.*)$/m);
  const ids = ligne ? ligne[1].split(/[,\s]+/).filter(id => choisis.some(a => a.id === id)) : [];
  return { reponse: texte.replace(/ARTICLES:.*$/m, '').trim(), articles: ids };
}

export default {
  async fetch(request, env) {
    const h = entetes(env);
    if (request.method === 'OPTIONS') return new Response(null, { headers: h });
    if (request.method !== 'POST') return new Response(JSON.stringify({ erreur: 'Méthode non autorisée' }), { status: 405, headers: h });
    try {
      const corps = await request.json();
      if (await quotaDepasse(env)) return new Response(JSON.stringify({ erreur: 'Limite de questions atteinte pour aujourd’hui' }), { status: 429, headers: h });
      return new Response(JSON.stringify(await traiter(env, corps)), { headers: h });
    } catch (e) {
      return new Response(JSON.stringify({ erreur: String(e.message || e) }), { status: 500, headers: h });
    }
  }
};
