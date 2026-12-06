// Redaction des articles en francais avec l'API Mistral (offre gratuite).
// La cle se range dans les "Secrets" GitHub sous le nom MISTRAL_API_KEY.
// Le modele le plus puissant est utilise en premier ; en cas de limite atteinte,
// le robot passe au modele suivant de la liste, puis revient au premier au passage suivant.

const CONSIGNES = `Tu es le rédacteur en chef de Radar Futur, un média francophone sur les technologies du futur.
Tu reçois pour un sujet le texte d'une ou plusieurs sources (souvent en anglais). Tu écris un article ORIGINAL en français.
Règles absolues :
- Utilise UNIQUEMENT les informations présentes dans les sources. N'invente aucun chiffre, date, nom, prix, performance ou citation.
- Si une information manque, écris exactement "non précisé".
- Écris avec tes propres mots : ne recopie jamais de phrases des sources, ne traduis pas mot à mot.
- Style : clair, vivant, accessible à un lycéen curieux, sans exagération ni ton publicitaire. Explique les mots techniques.
- Le titre est accrocheur mais fidèle (90 caractères maximum).
- "corps" contient 3 à 6 paragraphes qui racontent la nouvelle, expliquent le contexte et pourquoi c'est important, uniquement à partir des sources.
- "lexique" explique 2 à 4 termes techniques de l'article.
- "motsCles" : 2 à 4 mots-clés en anglais décrivant l'objet principal (pour chercher une image).
- "promptImage" : une description en anglais d'une illustration réaliste et futuriste du sujet, sans texte, sans logo, sans personne réelle identifiable.
- Mets "doute": true si les sources se contredisent, si l'annonce paraît invérifiable ou exagérée, ou si le sujet n'est pas technologique.
Réponds uniquement avec un objet JSON :
{"titre":"","chapo":"une phrase d'accroche","resume":"2 ou 3 phrases","corps":["paragraphe 1","paragraphe 2"],"fonctionnement":"","innovation":"","applications":"","limites":"","maturite":"concept|prototype|experimentation|commercialise|non précisé","lexique":[{"terme":"","definition":""}],"motsCles":[""],"promptImage":"","doute":false,"raisonDoute":""}`;

let rangModele = 0;
let listeModeles = null;
export const modelesUtilises = new Set();

// Classe les modeles disponibles sur le compte : le plus puissant et le plus recent d'abord.
// Ordre : Large (version la plus recente) > Medium > Small. Les modeles specialises (code, OCR, voix) sont ignores.
export function classerModeles(ids) {
  const famille = id => /^mistral-large/.test(id) ? 3 : /^mistral-medium/.test(id) ? 2 : /^mistral-small/.test(id) ? 1 : 0;
  const version = id => { const m = id.match(/-(\d{4})$/); return m ? Number(m[1]) : (/latest$/.test(id) ? 1 : 0); };
  return [...new Set(ids)].filter(id => famille(id) > 0 && !/vision|embed|ocr|moderation|creative/.test(id))
    .sort((a, b) => famille(b) - famille(a) || version(b) - version(a));
}

async function modelesDisponibles(reglages) {
  if (listeModeles) return listeModeles;
  const secours = [reglages.ia.modele, ...(reglages.ia.modelesSecours || [])].filter(m => m && m !== 'auto');
  if (reglages.ia.modele !== 'auto') return (listeModeles = secours);
  try {
    const rep = await fetch((process.env.RADAR_IA_MODELES || reglages.ia.adresseModeles), {
      headers: { 'Authorization': `Bearer ${process.env.MISTRAL_API_KEY}` }, signal: AbortSignal.timeout(20000)
    });
    const json = await rep.json();
    const ids = (json.data || []).filter(m => m.capabilities?.completion_chat !== false).map(m => m.id);
    const classes = classerModeles(ids);
    listeModeles = classes.length ? [...classes, ...secours.filter(m => !classes.includes(m))] : secours;
  } catch {
    listeModeles = secours;
  }
  return listeModeles;
}

export function iaDisponible(reglages) {
  return reglages.ia.active && Boolean(process.env.MISTRAL_API_KEY);
}

const pause = ms => new Promise(r => setTimeout(r, ms));
// Offre gratuite Mistral : 1 requete par seconde. Plusieurs redactions tournent en meme temps,
// mais leurs envois sont espaces d'au moins 1,1 s grace a ce "guichet" partage.
let prochainEnvoi = 0;
async function attendreGuichet() {
  const maintenant = Date.now(), moment = Math.max(maintenant, prochainEnvoi);
  prochainEnvoi = moment + 1100;
  if (moment > maintenant) await pause(moment - maintenant);
}

async function appeler(reglages, systeme, utilisateur, maxTokens = 2500) {
  const modeles = await modelesDisponibles(reglages);
  let derniereErreur, essais429 = 0;
  while (rangModele < modeles.length) {
    const modele = modeles[rangModele];
    await attendreGuichet();
    const rep = await fetch(process.env.RADAR_IA_ADRESSE || reglages.ia.adresse, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${process.env.MISTRAL_API_KEY}`, 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        model: modele,
        temperature: 0.3,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: systeme }, { role: 'user', content: utilisateur }]
      }),
      signal: AbortSignal.timeout(120000)
    });
    const brut = await rep.text();
    // 429 passager (trop de requetes en meme temps) : on patiente et on reessaie le meme modele
    if (rep.status === 429 && essais429 < 4 && !/quota|monthly|mensuel|exceeded your/i.test(brut)) {
      essais429++; await pause(2000 * essais429); continue;
    }
    if (rep.status === 429 || rep.status === 403 || (rep.status === 400 && /model/i.test(brut))) {
      essais429 = 0;
      derniereErreur = new Error(`${modele} indisponible (${rep.status}) : ${brut.slice(0, 120)}`);
      rangModele++; // on passe au modele suivant pour la suite de ce passage
      continue;
    }
    if (!rep.ok) throw new Error(`erreur ${rep.status} : ${brut.slice(0, 200)}`);
    let donnees;
    try { donnees = JSON.parse(brut); } catch { throw new Error(`réponse inattendue (${rep.status}) : ${brut.slice(0, 150)}`); }
    modelesUtilises.add(modele);
    const texte = donnees.choices?.[0]?.message?.content || '{}';
    return JSON.parse(texte.replace(/^```(?:json)?|```$/g, '').trim());
  }
  throw derniereErreur || new Error('aucun modèle disponible');
}

export const appelerIA = (reglages, systeme, utilisateur, maxTokens) => appeler(reglages, systeme, utilisateur, maxTokens);

// Repere les sujets identiques ecrits dans des langues differentes (un seul appel).
export async function grouper(candidats, recents, journal, reglages) {
  const systeme = `Tu repères les doublons dans une liste de titres d'actualités technologiques (en français et en anglais).
Deux titres sont des doublons seulement s'ils décrivent exactement la même annonce ou découverte.
Réponds en JSON : {"groupes":[["id1","id2"]],"dejaPublies":{"idNouveau":"idPublie"}}.
"groupes" : nouveaux titres identiques entre eux. "dejaPublies" : nouveau titre identique à un titre déjà publié. En cas de doute, ne regroupe pas.`;
  const utilisateur = JSON.stringify({
    nouveaux: candidats.slice(0, 80).map(s => ({ id: s.id, titre: s.articles[0].titre })),
    publies: recents.slice(0, 120).map(p => ({ id: p.id, titre: p.titreOriginal || p.titre }))
  });
  try {
    const r = await appeler(reglages, systeme, utilisateur, 1500);
    return { groupes: Array.isArray(r.groupes) ? r.groupes : [], dejaPublies: r.dejaPublies || {} };
  } catch (e) {
    journal.push(`IA (doublons) : ${e.message}`);
    return { groupes: [], dejaPublies: {} };
  }
}

// Choisit parmi des images libres celle qui correspond vraiment a l'article (ou aucune).
export async function choisirImage(article, candidats, reglages) {
  if (!candidats.length) return -1;
  const systeme = `Tu choisis l'illustration d'un article. Note de 0 à 10 la correspondance de chaque image avec le sujet précis de l'article
(10 = montre exactement l'objet ou l'événement dont parle l'article ; 5 = même domaine mais pas le même objet ; 0 = sans rapport).
Réponds en JSON : {"meilleure": numéro, "note": nombre}.`;
  const utilisateur = JSON.stringify({ article: { titre: article.titre, resume: article.resume }, images: candidats.map((c, i) => ({ numero: i, description: c.description })) });
  const r = await appeler(reglages, systeme, utilisateur, 200);
  const i = Number(r.meilleure), note = Number(r.note);
  return Number.isInteger(i) && i >= 0 && i < candidats.length && note >= (reglages.images?.noteMinimale ?? 7) ? i : -1;
}

// Ecrit un article complet par sujet.
export async function rediger(sujets, reglages, journal, echeance = Infinity) {
  const resultats = new Map();
  const file = [...sujets];
  let arret = false, temps = false;
  const ouvrier = async () => { while (!arret && file.length) {
    if (Date.now() > echeance) { temps = true; break; }
    const s = file.shift();
    const sources = s.articles.slice(0, 3).map(a => ({
      media: a.source.nom, langue: a.source.langue, titre: a.titre,
      texte: (a.texteComplet && a.texteComplet.length > a.extrait.length ? a.texteComplet : a.extrait).slice(0, 6000)
    }));
    try {
      const r = await appeler(reglages, CONSIGNES, JSON.stringify({ sources }));
      if (r && typeof r.titre === 'string' && typeof r.resume === 'string') resultats.set(s.id, r);
    } catch (e) {
      if (!arret) journal.push(`IA : ${e.message}, les articles non écrits attendront le prochain passage.`);
      arret = true;
    }
  } };
  // plusieurs redactions en parallele (4 par defaut) : environ 4 fois plus rapide
  await Promise.all(Array.from({ length: Math.max(1, reglages.ia.redactionsSimultanees ?? 4) }, ouvrier));
  if (temps) journal.push(`Temps de passage écoulé : ${file.length} article(s) seront écrits au prochain passage (les plus importants passent toujours en premier).`);
  return resultats;
}
