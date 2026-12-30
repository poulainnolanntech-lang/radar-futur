// Redaction des articles en francais avec des IA GRATUITES, reparties par etages.
//
//  - Etage "fort"   : articles importants, longs et detailles  -> Groq openai/gpt-oss-120b
//  - Etage "moyen"  : articles normaux                          -> Groq qwen/qwen3.8-27b
//  - Etage "bref"   : petites nouvelles, ecrites par lots        -> Groq openai/gpt-oss-20b
//  - Appoint        : quand un modele a epuise son quota du jour -> OpenRouter (modeles :free)
//
// Chaque modele a un quota gratuit par jour (requetes et tokens). Le robot compte ce qu'il
// consomme, passe au modele suivant quand l'un est epuise, et reprend le lendemain.
// Les cles se rangent dans les Secrets GitHub : GROQ_API_KEY (obligatoire),
// OPENROUTER_API_KEY (facultatif), MISTRAL_API_KEY (facultatif, payant).

import { organiser, modelesParDefaut, quotaDansErreur } from '../../assistant/ia-modeles.mjs';
export const modelesUtilises = new Set();

/* ---------- Fournisseurs et modeles ---------- */
// La liste des modèles et leur rangement par tâche sont automatiques (assistant/ia-modeles.mjs, robot/lib/decouverte.mjs) :
// le robot reçoit la liste au démarrage (definirModeles). Sans liste, il utilise les modèles connus en décembre 2026.
let MODELES = modelesParDefaut();
let ORGANISATION = organiser(MODELES);
export const quotasAppris = {};
export function definirModeles(liste) {
  if (Array.isArray(liste) && liste.length) { MODELES = liste; ORGANISATION = organiser(MODELES); }
}
export function lireOrganisation() { return { modeles: MODELES, organisation: ORGANISATION }; }
// part du quota gratuit que prend le robot (le reste va à l'assistant du site, qui partage les mêmes clés)
const partRobot = m => m.rpd <= 50 ? Math.max(1, Math.round(m.rpd * .35)) : Math.round(m.rpd * .85);

function fournisseurs(reglages) {
  const f = reglages.ia.fournisseurs || {};
  const liste = [];
  const cles = { gemini: process.env.GEMINI_API_KEY, groq: process.env.GROQ_API_KEY };
  const adresses = {
    gemini: process.env.RADAR_IA_ADRESSE_GEMINI || f.gemini?.adresse || 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    groq: process.env.RADAR_IA_ADRESSE || f.groq?.adresse || 'https://api.groq.com/openai/v1/chat/completions'
  };
  for (const nom of ['gemini', 'groq']) {
    if (!cles[nom]) continue;
    const modeles = {};
    for (const m of MODELES.filter(x => x.fournisseur === nom && !x.indisponible)) {
      modeles[m.cle] = { id: m.id, rpd: partRobot(m), rpdTotal: m.rpd, tpd: m.tpd ? Math.round(m.tpd * .8) : 1e9, tpm: Math.round((m.tpm || 8000) * .95), tpmEntree: nom === 'gemini', reflexion: m.note >= 25 ? 'medium' : 'low', cle: m.cle };
    }
    liste.push({ nom, cle: cles[nom], adresse: adresses[nom], modeles });
  }
  if (process.env.OPENROUTER_API_KEY) liste.push({
    nom: 'openrouter', cle: process.env.OPENROUTER_API_KEY,
    adresse: f.openrouter?.adresse || 'https://openrouter.ai/api/v1/chat/completions',
    modeles: f.openrouter?.modeles || { appoint: { id: 'openrouter/free', rpd: 50, tpd: 2000000, tpm: 100000 } }
  });
  if (process.env.MISTRAL_API_KEY) liste.push({
    nom: 'mistral', cle: process.env.MISTRAL_API_KEY,
    adresse: f.mistral?.adresse || 'https://api.mistral.ai/v1/chat/completions',
    modeles: f.mistral?.modeles || { fortPayant: { id: 'mistral-large-latest', rpd: 100000, tpd: 1e9, tpm: 250000 } }
  });
  return liste;
}

// Chaîne de modèles d'une tâche : l'organisation automatique, puis les secours (OpenRouter, Mistral)
function chaineDe(etage) {
  const classe = { premium: 'premium', fort: 'fort', moyen: 'moyen', bref: 'bref', outil: 'outil' }[etage] || 'moyen';
  return [...(ORGANISATION[classe] || []).map(x => ({ r: x.cle, garde: x.garde || 0 })), { r: 'appoint', garde: 0 }, { r: 'fortPayant', garde: 0 }];
}

export function iaDisponible(reglages) {
  return reglages.ia.active !== false && fournisseurs(reglages).length > 0;
}

/* ---------- Quotas du jour (sauvegardes par le robot dans data/etat.json) ---------- */
let quotas = { jour: '', modeles: {}, dernierGroupage: 0 };
// les quotas gratuits de Google repartent à minuit, heure de Californie (9 h à Paris en hiver)
const aujourdhui = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
// version 3 : les anciennes versions marquaient à tort un modèle « épuisé pour la journée » sur une simple limite à la minute
export function chargerQuotas(q) {
  if (q && typeof q === 'object') quotas = { dernierGroupage: 0, ...q, modeles: q.version === 3 ? (q.modeles || {}) : {}, version: 3 };
}
export function lireQuotas() { return quotas; }
function compteur(id) {
  if (quotas.jour !== aujourdhui()) quotas = { jour: aujourdhui(), modeles: {}, dernierGroupage: quotas.dernierGroupage || 0, version: 3 };
  return (quotas.modeles[id] ||= { requetes: 0, tokens: 0, epuise: false });
}
const estimerTokens = (...textes) => Math.ceil(textes.reduce((n, t) => n + String(t).length, 0) / 3.2);

/* ---------- Appel d'un modele ---------- */
const pause = ms => new Promise(r => setTimeout(r, ms));
const minuteParModele = new Map();      // tokens consommes dans la minute en cours, par modele

async function attendreMinute(id, besoin, tpm) {
  for (;;) {
    const m = minuteParModele.get(id) || { debut: Date.now(), tokens: 0 };
    if (Date.now() - m.debut > 60000) { m.debut = Date.now(); m.tokens = 0; }
    if (m.tokens + besoin <= tpm || m.tokens === 0) { m.tokens += besoin; minuteParModele.set(id, m); return; }
    await pause(Math.max(500, 60000 - (Date.now() - m.debut)));
  }
}

function extraireJSON(texte) {
  const t = String(texte || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^```(?:json)?|```$/gm, '').trim();
  try { return JSON.parse(t); } catch { /* on cherche l'objet dans le texte */ }
  const debut = t.indexOf('{'), fin = t.lastIndexOf('}');
  if (debut >= 0 && fin > debut) return JSON.parse(t.slice(debut, fin + 1));
  throw new Error('réponse sans JSON');
}

function minutePleine(id, besoin, tpm) {
  const m = minuteParModele.get(id);
  return !!m && Date.now() - m.debut <= 60000 && m.tokens > 0 && m.tokens + besoin > tpm;
}
async function appelerModele(fournisseur, modele, systeme, utilisateur, maxTokens, { garde = 0, sansAttente = false } = {}) {
  const c = compteur(modele.id);
  const besoin = estimerTokens(systeme, utilisateur) + maxTokens;
  const besoinMinute = modele.tpmEntree ? estimerTokens(systeme, utilisateur) : besoin;
  if (c.epuise || c.requetes + 1 > modele.rpd || c.tokens + besoin > modele.tpd) { c.epuise = true; return { saute: true }; }
  // réservé à une tâche plus importante (en requêtes, et en jetons pour Groq qui compte les jetons du jour)
  if (garde && (modele.rpd - c.requetes <= garde || (modele.tpd < 1e9 && modele.tpd - c.tokens <= modele.tpd * garde / modele.rpd))) return { saute: true };
  if (sansAttente && minutePleine(modele.id, besoinMinute, modele.tpm)) return { saute: true, minute: true };   // occupé : on essaie le suivant
  await attendreMinute(modele.id, besoinMinute, modele.tpm);
  let simple = false;   // reessai sans les options avancees si le modele les refuse
  for (let essai = 0; essai < 4; essai++) {
    const corps = {
      model: modele.id, temperature: 0.4, max_tokens: maxTokens,
      messages: [{ role: 'system', content: systeme }, { role: 'user', content: utilisateur }]
    };
    if (fournisseur.nom !== 'openrouter' && !simple) corps.response_format = { type: 'json_object' };
    if (fournisseur.nom === 'gemini' && /^gemini/.test(modele.id) && !simple) corps.reasoning_effort = modele.reflexion || 'low';
    // chez Google, la réflexion du modèle est comptée dans max_tokens : sans marge, la réponse était coupée en plein milieu
    if (fournisseur.nom === 'gemini') corps.max_tokens = maxTokens + ((modele.reflexion || 'low') === 'medium' ? 8192 : 4096);
    // reflexion reduite au minimum : les tokens du quota servent a ecrire (documentation Groq, decembre 2026)
    if (fournisseur.nom === 'groq' && /gpt-oss/.test(modele.id)) { corps.reasoning_effort = 'low'; corps.include_reasoning = false; }
    if (fournisseur.nom === 'groq' && /qwen/.test(modele.id)) corps.reasoning_effort = 'none';
    let rep, brut;
    try {
      rep = await fetch(fournisseur.adresse, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${fournisseur.cle}`, 'Content-Type': 'application/json',
          'HTTP-Referer': 'https://poulainnolanntech-lang.github.io/radar-futur/', 'X-Title': 'Radar Futur' },
        body: JSON.stringify(corps), signal: AbortSignal.timeout(120000)
      });
      brut = await rep.text();
    } catch (e) { if (essai < 3) { await pause(3000); continue; } return { erreur: `réseau : ${e.message}` }; }
    c.requetes++;
    if (rep.status === 429) {
      // quota du jour atteint : on n'insiste pas (et on retient le vrai quota annoncé par Google) ;
      // limite à la minute : on attend un peu, ou on laisse la place au modèle suivant
      const appris = quotaDansErreur(brut); if (appris !== null && modele.cle) quotasAppris[modele.cle] = appris;
      if (/PerDay|per day|daily|TPD|RPD|tokens per day/i.test(brut)) { c.epuise = true; return { saute: true }; }
      if (essai >= 1) return { saute: true, minute: true };
      const attente = Number(rep.headers.get('retry-after')) || Number((brut.match(/retry in ([\d.]+)s/i) || [])[1]) || 8;
      if (attente > 20) return { saute: true, minute: true };
      await pause(attente * 1000);
      continue;
    }
    if (rep.status === 400 && !simple && fournisseur.nom === 'gemini') { simple = true; continue; }
    if (rep.status === 401 || rep.status === 402 || rep.status === 403 || rep.status === 404) {
      c.epuise = true; return { erreur: `${fournisseur.nom} ${modele.id} : ${rep.status} ${brut.slice(0, 140)}` };
    }
    if (!rep.ok) { if (essai < 3 && rep.status >= 500) { await pause(4000); continue; } return { erreur: `${modele.id} : ${rep.status} ${brut.slice(0, 140)}` }; }
    let donnees;
    try { donnees = JSON.parse(brut); } catch { return { erreur: `${modele.id} : réponse illisible` }; }
    c.tokens += donnees.usage?.total_tokens || besoin;
    const entete = rep.headers.get('x-ratelimit-remaining-requests');
    if (entete !== null && entete !== '' && Number(entete) <= 0) c.epuise = true;
    try {
      const json = extraireJSON(donnees.choices?.[0]?.message?.content);
      modelesUtilises.add(modele.id);
      return { json };
    } catch {
      if (essai < 1) continue;          // une seconde chance si le JSON est abime
      return { erreur: `${modele.id} : JSON invalide` };
    }
  }
  return { erreur: `${modele.id} : trop de tentatives` };
}

// Essaie les modeles dans l'ordre de l'etage jusqu'a obtenir une reponse.
async function appeler(reglages, etage, systeme, utilisateur, maxTokens) {
  const liste = fournisseurs(reglages);
  const erreurs = [];
  const chaine = chaineDe(etage);
  // 1er passage : on prend le meilleur modèle libre tout de suite (pas d'attente si sa limite par minute est atteinte) ;
  // 2e passage : tous sont occupés cette minute -> on attend le meilleur d'entre eux.
  for (const sansAttente of [true, false]) {
    let occupes = 0;
    for (const { r: role, garde } of chaine) {
      for (const f of liste) {
        const modele = f.modeles[role];
        if (!modele) continue;
        const gardeRobot = modele.rpdTotal ? Math.round(garde * modele.rpd / modele.rpdTotal) : garde;
        const r = await appelerModele(f, modele, systeme, utilisateur, maxTokens, { garde: gardeRobot, sansAttente });
        if (r.json) return { json: r.json, modele: modele.id, role };
        if (r.minute) occupes++;
        if (r.erreur) erreurs.push(r.erreur);
      }
    }
    if (!occupes) break;
  }
  const e = new Error(erreurs.length ? erreurs.slice(-2).join(' | ') : 'quotas gratuits du jour épuisés');
  e.quota = !erreurs.length;
  throw e;
}

export async function appelerIA(reglages, systeme, utilisateur, maxTokens = 3000) {
  return (await appeler(reglages, 'moyen', systeme, utilisateur, maxTokens)).json;
}

/* ---------- Consignes ---------- */
export const THEME = `LIGNE ÉDITORIALE (très stricte) : Radar Futur est un média HIGH-TECH. Il ne parle QUE de technologies et d'innovations :
intelligence artificielle, robotique, informatique, logiciels, cybersécurité, smartphones et appareils électroniques, puces et composants,
automobile high-tech (électrique, autonome, batteries), automatisation et industrie du futur, technologies spatiales (fusées, satellites,
lanceurs, missions et engins), technologies émergentes (quantique, énergie, nouveaux matériaux, biotech appliquée), télécoms et réseaux.
Une recherche scientifique n'est acceptée que si elle débouche sur une TECHNOLOGIE (un appareil, un procédé, un logiciel, un matériau).
REFUSE ("horsSujet": true) : astronomie et sciences de la nature sans technologie (galaxies, étoiles, Voie lactée, fossiles, animaux, climat, volcans, forêts),
santé et médecine sans appareil ni technologie, films, séries, livres, jeux vidéo vus comme divertissement (sorties, critiques, anniversaires, bandes-annonces),
promotions, bons plans, réductions, prix cassés, codes promo, ventes flash, guides d'achat, « meilleurs produits », comparatifs et duels « A vs B », tests de produits du commerce, tutoriels, astuces, dépannage et « comment faire », listes (« 10 apps », « top 5 »),
people et célébrités, fortunes et milliardaires, sport, politique ou économie sans contenu technologique, faits divers, horoscope, cuisine.
PUBLIC : des lecteurs vivant en France. Garde ce qui les concerne (produits vendus en France, services disponibles en France, grandes entreprises tech
mondiales, lois françaises et européennes) ET les innovations marquantes du monde entier, même si elles ne sortent qu'à l'étranger
(ex. une nouvelle voiture électrique chinoise innovante, un robot japonais inédit : on garde, c'est intéressant).
REFUSE aussi les informations locales étrangères sans intérêt pour un lecteur français (ex. un forfait mobile américain, la promotion d'un opérateur étranger,
une panne locale d'un service étranger, une loi d'un État américain sans portée mondiale).
En cas de doute, refuse.`;

const CE_JOUR = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const REGLES = `Tu es le rédacteur en chef de Radar Futur, un média francophone sur les technologies du futur.
${THEME}
Nous sommes le ${CE_JOUR}. Des modèles, versions, produits, prix ou dates que tu ne connais pas sont normaux : ton savoir est plus ancien que l'actualité. Ce n'est jamais un motif de doute.
Règles absolues :
- Utilise UNIQUEMENT les informations des sources fournies. N'invente aucun chiffre, date, nom, prix, performance ou citation.
- Si une information manque, écris exactement "non précisé".
- Écris en français, avec tes propres mots : ne recopie pas de phrases, ne traduis pas mot à mot.
- Style clair et vivant, accessible à un lycéen curieux, sans exagération ni ton publicitaire.
- "motsCles" : 2 à 4 mots-clés en anglais qui décrivent l'objet principal (pour chercher une photo).
- "lieu" : là où ça se passe VRAIMENT, pas là où on en parle : une cyberattaque en Sibérie est en Sibérie, un rover martien est sur Mars à l'endroit où il roule, une mission vers la Lune est sur la Lune. "nom" : ville et pays (« Shanghai, Chine »), ou le nom du site sur un autre astre (« Cratère Jezero ») ; "astre" : terre, soleil, mercure, venus, lune, mars, bennu (pour tout astéroïde ou comète), jupiter, io, ganymede, saturne, titan, uranus, neptune, triton ou pluton ; "lat" et "lon" sur cet astre ; "type" : "evenement" si l'actualité se passe à cet endroit, "siege" si, faute de mieux, c'est seulement le siège de l'entreprise. null si aucun lieu n'a de sens.
- "sujetWikipedia" : le nom exact de l'objet, de l'entreprise ou de la technologie principale tel qu'il s'appelle sur Wikipédia (ex. « Renault 5 E-Tech », « OpenAI », « Starship »), ou "" si aucun.
- "promptImage" : description en anglais d'une PHOTO réaliste de reportage qui montre concrètement le sujet (l'objet, son usage, le lieu, la scène), comme dans un magazine : cadrage, lumière naturelle, détails matériels. Pas de style futuriste, néon ou science-fiction sauf si le sujet l'est vraiment. Sans texte, sans logo, sans personne réelle identifiable.
- "produits" : UNIQUEMENT si l'article parle d'un ou deux produits commerciaux précis (smartphone, ordinateur, tablette, montre, écouteurs, processeur, carte graphique, voiture électrique, robot, casque VR, écran, console...) : leur nom exact complet, la marque, la catégorie (en français, au singulier) et la gamme (entrée de gamme, milieu de gamme, haut de gamme). Le nom doit désigner UN modèle qu'on peut acheter, avec sa marque et son nom de modèle (ex. « Samsung Galaxy S26 Ultra », « Apple MacBook Air M5 13 pouces ») : jamais un logiciel, un système d'exploitation, un service, une gamme entière ou une description vague (« écran Samsung 5K », « Windows 11 », « les iPhone »). Produit pas encore annoncé officiellement ou simple rumeur : ne pas le mettre. Sinon une liste vide.
- "rubrique" : une seule valeur parmi ia, robotique, informatique, electronique, automobile, automatisation, spatial, emergentes, telecom.
- Plusieurs sources peuvent être fournies (dont des résumés trouvés en vérifiant sur Internet) : croise-les, garde ce qu'elles confirment, signale les désaccords.
- "sujet" : de quoi parle VRAIMENT l'article, une seule valeur : "technologie" (une technique, un procédé, un logiciel, une IA, un engin qu'on met au point ou qui arrive), "produit" (un objet ou une application précise), "entreprise" (rachat, résultats, argent, stratégie, nomination, procès entre entreprises), "evenement" (un tir de fusée, un salon, une mission, un record, un anniversaire), "loi" (règle, justice, amende, interdiction), "incident" (piratage, panne, faille, rappel, accident), "etude" (chiffres, tendance, débat, opinion).
- "maturite" : l'étape où en est la technologie ou le produit. À remplir SEULEMENT si "sujet" vaut "technologie" ou "produit" et si les sources permettent de le dire. Dans tous les autres cas : "non précisé".
- "rumeur": true si l'information est une fuite, une rumeur ou une annonce pas encore officielle. C'est de l'actualité normale : écris-la au conditionnel et dis d'où vient la fuite.
- "doute": true UNIQUEMENT si les sources se contredisent sur l'essentiel, ou si l'annonce est manifestement fausse ou trompeuse. Une rumeur, une seule source, un record, un détail manquant ou un produit que tu ne connais pas ne sont PAS un doute.`;

const CONSIGNES_COMPLET = `${REGLES}
Tu écris un article COMPLET et détaillé. Titre accrocheur mais fidèle (90 caractères maximum).
"corps" : 4 à 6 paragraphes (la nouvelle, le contexte, pourquoi c'est important, la suite possible).
"lexique" : 2 à 4 termes techniques expliqués.
Réponds uniquement avec un objet JSON :
{"titre":"","chapo":"une phrase d'accroche","resume":"2 ou 3 phrases","corps":["",""],"fonctionnement":"","innovation":"","applications":"","limites":"","sujet":"technologie|produit|entreprise|evenement|loi|incident|etude","maturite":"concept|prototype|experimentation|commercialise|non précisé","lexique":[{"terme":"","definition":""}],"motsCles":[""],"sujetWikipedia":"","lieu":{"nom":"","astre":"terre","lat":0,"lon":0,"type":"evenement|siege"},"promptImage":"","rubrique":"","produits":[{"nom":"","marque":"","categorie":"","gamme":""}],"rumeur":false,"doute":false,"raisonDoute":"","horsSujet":false}`;

const CONSIGNES_MOYEN = `${REGLES}
Tu écris un article de taille moyenne. Titre accrocheur mais fidèle (90 caractères maximum).
"corps" : 2 ou 3 paragraphes. "lexique" : 1 ou 2 termes techniques expliqués (ou liste vide).
Réponds uniquement avec un objet JSON :
{"titre":"","chapo":"","resume":"2 phrases","corps":["",""],"fonctionnement":"","applications":"","sujet":"technologie|produit|entreprise|evenement|loi|incident|etude","maturite":"concept|prototype|experimentation|commercialise|non précisé","lexique":[{"terme":"","definition":""}],"motsCles":[""],"sujetWikipedia":"","lieu":{"nom":"","astre":"terre","lat":0,"lon":0,"type":"evenement|siege"},"promptImage":"","rubrique":"","produits":[{"nom":"","marque":"","categorie":"","gamme":""}],"rumeur":false,"doute":false,"raisonDoute":"","horsSujet":false}`;

const CONSIGNES_BREFS = `${REGLES}
Tu reçois plusieurs petites actualités. Pour CHACUNE, écris une brève en français : un titre (80 caractères maximum),
un résumé de 2 phrases et un court paragraphe d'explication.
Réponds uniquement avec un objet JSON : {"breves":[{"id":"identifiant reçu","horsSujet":false,"titre":"","resume":"","corps":[""],"sujet":"","maturite":"non précisé","motsCles":[""],"sujetWikipedia":"","lieu":{"nom":"","astre":"terre","lat":0,"lon":0,"type":"evenement|siege"},"promptImage":"","rubrique":"","produits":[{"nom":"","marque":"","categorie":"","gamme":""}],"rumeur":false,"doute":false}]}
Pour une actualité hors sujet, renvoie seulement {"id":"...","horsSujet":true}.`;

/* ---------- Choix de l'etage selon l'importance ---------- */
function etageDe(s, reglages) {
  const seuils = reglages.ia.etages || { fort: 60, moyen: 42 };
  if ((s.score >= (reglages.seuils?.exceptionnel ?? 70) && (s.nbSources >= 2 || s.officiel)) || s.score >= (seuils.premium ?? 85)) return 'premium';
  if (s.score >= seuils.fort || (s.nbSources >= 3 && s.score >= seuils.moyen)) return 'fort';
  if (s.score >= seuils.moyen || s.nbSources >= 2) return 'moyen';
  return 'bref';
}

function sourcesDe(s, max, longueur) {
  return s.articles.slice(0, max).map(a => ({
    media: a.source.nom, langue: a.source.langue, titre: a.titre,
    texte: (a.texteComplet && a.texteComplet.length > (a.extrait || '').length ? a.texteComplet : a.extrait || '').slice(0, longueur)
  }));
}

/* ---------- Redaction ---------- */
export async function rediger(sujets, reglages, journal, echeance = Infinity) {
  const resultats = new Map();
  const etages = { premium: [], fort: [], moyen: [], bref: [] };
  for (const s of sujets) etages[etageDe(s, reglages)].push(s);
  let quotaFini = false;
  const noter = (s, r, modele, format) => {
    if (r && r.horsSujet === true) { resultats.set(s.id, { horsSujet: true, modele }); return; }
    if (r && typeof r.titre === 'string' && r.titre.trim() && typeof r.resume === 'string') {
      resultats.set(s.id, { ...r, format, modele });
    }
  };

  // Articles complets et moyens : un appel par sujet, plusieurs en parallele.
  const fileLongs = [...etages.premium.map(s => ['premium', s]), ...etages.fort.map(s => ['fort', s]), ...etages.moyen.map(s => ['moyen', s])];
  const ouvrier = async () => {
    while (fileLongs.length && !quotaFini && Date.now() < echeance) {
      const [etage, s] = fileLongs.shift();
      const complet = etage === 'fort' || etage === 'premium';
      try {
        const r = await appeler(reglages, etage, complet ? CONSIGNES_COMPLET : CONSIGNES_MOYEN,
          JSON.stringify({ sources: sourcesDe(s, complet ? 3 : 2, complet ? 5000 : 3000) }), complet ? 2600 : 1500);
        noter(s, r.json, r.modele, complet ? 'complet' : 'moyen');
      } catch (e) {
        if (e.quota) { quotaFini = true; journal.push('IA : quotas gratuits du jour épuisés, la suite sera écrite au prochain passage ou demain.'); }
        else journal.push(`IA : ${e.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, reglages.ia.redactionsSimultanees ?? 3) }, ouvrier));

  // Breves : par lots (un seul appel pour plusieurs petites nouvelles).
  const lot = reglages.ia.brevesParLot ?? 6;
  for (let i = 0; i < etages.bref.length && !quotaFini && Date.now() < echeance; i += lot) {
    const groupe = etages.bref.slice(i, i + lot);
    const donnees = groupe.map(s => ({ id: s.id, ...sourcesDe(s, 1, 900)[0] }));
    try {
      const r = await appeler(reglages, 'bref', CONSIGNES_BREFS, JSON.stringify({ actualites: donnees }), 380 * groupe.length + 200);
      for (const b of (r.json.breves || [])) {
        const s = groupe.find(x => x.id === b.id);
        if (s) noter(s, b, r.modele, 'breve');
      }
    } catch (e) {
      if (e.quota) { quotaFini = true; journal.push('IA : quotas gratuits du jour épuisés pour les brèves.'); }
      else journal.push(`IA (brèves) : ${e.message}`);
    }
  }
  const refuses = [...resultats.values()].filter(r => r.horsSujet).length;
  if (refuses) journal.push(`IA : ${refuses} actualité(s) refusée(s) car hors du thème du site.`);
  const reste = sujets.length - resultats.size;
  if (reste > 0) journal.push(`${reste} article(s) seront écrits au prochain passage (les plus importants d'abord).`);
  return resultats;
}

/* ---------- Doublons entre langues (au plus une fois par heure, petit modele) ---------- */
export async function grouper(candidats, recents, journal, reglages) {
  const vide = { groupes: [], dejaPublies: {} };
  if (candidats.length < 2 && !recents.length) return vide;
  if (Date.now() - (quotas.dernierGroupage || 0) < (reglages.ia.groupageMinutes ?? 60) * 60000) return vide;
  quotas.dernierGroupage = Date.now();
  const systeme = `Tu repères les doublons dans une liste de titres d'actualités technologiques (français et anglais).
Deux titres sont des doublons seulement s'ils décrivent exactement la même annonce ou découverte.
Réponds en JSON : {"groupes":[["id1","id2"]],"dejaPublies":{"idNouveau":"idPublie"}}. En cas de doute, ne regroupe pas.`;
  const utilisateur = JSON.stringify({
    nouveaux: candidats.slice(0, 50).map(s => ({ id: s.id, titre: s.articles[0].titre })),
    publies: recents.slice(0, 50).map(p => ({ id: p.id, titre: p.titreOriginal || p.titre }))
  });
  try {
    const r = (await appeler(reglages, 'outil', systeme, utilisateur, 800)).json;
    return { groupes: Array.isArray(r.groupes) ? r.groupes : [], dejaPublies: r.dejaPublies || {} };
  } catch (e) {
    journal.push(`IA (doublons) : ${e.message}`);
    return vide;
  }
}

/* ---------- Choix d'une image libre de droits ---------- */
// Sans IA : on garde une image seulement si sa description contient vraiment les mots-cles.
function noteSansIA(motsCles, description) {
  const d = String(description || '').toLowerCase();
  const mots = (motsCles || []).flatMap(m => String(m).toLowerCase().split(/\s+/)).filter(m => m.length > 2);
  if (!mots.length) return 0;
  return mots.filter(m => d.includes(m)).length / mots.length;
}
// Renvoie { principale: index ou -1, galerie: [index...] } : la meilleure image pour l'article,
// et jusqu'a 3 autres images pertinentes pour une petite galerie « En images ».
export async function choisirImage(article, candidats, reglages, motsCles, avecIA = false) {
  const vide = { principale: -1, galerie: [] };
  if (!candidats.length) return vide;
  if (avecIA) {
    const systeme = `Tu choisis les photos d'un article. Note de 0 à 10 la correspondance de CHAQUE image avec le sujet PRÉCIS de l'article
(10 = montre exactement l'objet, l'entreprise ou l'événement dont parle l'article ; 7 = montre le même objet sous un autre angle ou un élément directement lié ;
5 = même domaine mais pas le même objet ; 0 = sans rapport). Une image d'un ancien modèle ou d'un concurrent vaut 4 au maximum.
Réponds en JSON : {"notes":[{"numero":0,"note":0}]}.`;
    try {
      const r = (await appeler(reglages, 'outil', systeme, JSON.stringify({ article: { titre: article.titre, resume: article.resume },
        images: candidats.map((c, i) => ({ numero: i, description: String(c.description).slice(0, 220) })) }), 400)).json;
      const notes = (Array.isArray(r?.notes) ? r.notes : []).map(x => ({ i: Number(x.numero), n: Number(x.note) })).filter(x => Number.isInteger(x.i) && x.i >= 0 && x.i < candidats.length && isFinite(x.n)).sort((a, b) => b.n - a.n);
      const min = reglages.images?.noteMinimale ?? 8;
      const principale = notes[0] && notes[0].n >= min ? notes[0].i : -1;
      return { principale, galerie: notes.filter(x => x.i !== principale && x.n >= (reglages.images?.noteGalerie ?? 7)).slice(0, 3).map(x => x.i) };
    } catch { /* repli sans IA */ }
  }
  let meilleure = -1, max = 0;
  candidats.forEach((c, i) => { const n = noteSansIA(motsCles, c.description); if (n > max) { max = n; meilleure = i; } });
  return { principale: max >= (reglages.images?.correspondanceMinimale ?? 0.75) ? meilleure : -1, galerie: [] };
}

// Controle a posteriori : l'IA relit les titres deja publies et signale ceux qui sont hors du theme.
export async function controlerTheme(articles, reglages) {
  if (!articles.length) return [];
  const systeme = `Tu contrôles la ligne éditoriale d'un site.
${THEME}
On te donne des articles (id, titre, résumé). Réponds en JSON : {"horsSujet": ["id", ...]} avec les identifiants des articles à REFUSER (liste vide si tous conviennent).`;
  const r = (await appeler(reglages, 'outil', systeme, JSON.stringify(articles.map(a => ({ id: a.id, titre: a.titre, resume: String(a.resume || '').slice(0, 300) }))), 600)).json;
  return Array.isArray(r?.horsSujet) ? r.horsSujet.map(String) : [];
}

// Appel generique a un etage de modeles (utilise par les tests et comparatifs)
export async function appelerEtage(reglages, etage, systeme, utilisateur, maxTokens = 3000) {
  return (await appeler(reglages, etage, systeme, utilisateur, maxTokens)).json;
}

// Un lieu rendu par l'IA, vérifié et réduit à l'utile
const ASTRES = new Set(['soleil', 'mercure', 'venus', 'lune', 'mars', 'bennu', 'jupiter', 'io', 'ganymede', 'saturne', 'titan', 'uranus', 'neptune', 'triton', 'pluton']);
export function lieuPropre(l) {
  const lat = Number(l?.lat), lon = Number(l?.lon), astre = ASTRES.has(l?.astre) ? l.astre : ''; if (!l?.nom || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 360 || !astre && !lat && !lon) return null;
  return { nom: String(l.nom).slice(0, 60), lat: +lat.toFixed(3), lon: +(lon > 180 ? lon - 360 : lon < -180 ? lon + 360 : lon).toFixed(3), ...(astre ? { astre } : {}), ...(l.type === 'siege' && !astre ? { siege: 1 } : {}) };
}

// Carte du monde : l'IA situe en une fois plusieurs articles deja publies (ville et coordonnees approximatives).
export async function situerArticles(articles, reglages) {
  if (!articles.length) return {};
  const r = (await appeler(reglages, 'outil', `Pour chaque article high-tech, indique là où ça se passe vraiment (ville et pays ; ou un site sur un autre astre : un rover martien est sur Mars, une mission lunaire sur la Lune), sinon le siège de l'entreprise principale concernée, avec les coordonnées (latitude, longitude en degrés décimaux). "astre" : terre, soleil, mercure, venus, lune, mars, bennu (astéroïdes, comètes), jupiter, io, ganymede, saturne, titan, uranus, neptune, triton, pluton. "type" : "evenement" ou "siege". null si aucun lieu n'a de sens.
Réponds en JSON : {"lieux":[{"id":"","nom":"Ville, Pays","astre":"terre","lat":0,"lon":0,"type":"evenement"}]}`, JSON.stringify(articles.map(a => ({ id: a.id, titre: a.titre, resume: String(a.resume || '').slice(0, 220) }))), 1800)).json;
  const res = {};
  for (const l of Array.isArray(r?.lieux) ? r.lieux : []) {
    const lat = Number(l?.lat), lon = Number(l?.lon);
    if (l?.id && l.nom && isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) { const x = lieuPropre(l); if (x) res[String(l.id)] = x; }
  }
  return res;
}
