// Redaction des titres et resumes en francais avec l'API Mistral (offre gratuite).
// La cle se range dans les "Secrets" GitHub sous le nom MISTRAL_API_KEY.
// L'IA ne recoit que les extraits des sources : elle ne doit rien inventer.

const CONSIGNES = `Tu es le rédacteur du site Radar Futur, un média francophone sur les technologies.
Pour chaque sujet, tu reçois uniquement des extraits de sources. Règles absolues :
- N'utilise QUE les informations présentes dans les extraits. N'invente aucun chiffre, date, nom ou caractéristique.
- Si une information manque, écris exactement "non précisé".
- Écris en français clair, compréhensible par un collégien, sans exagération ni ton publicitaire.
- Le titre doit être fidèle à l'information (80 caractères maximum).
- Le résumé fait 2 ou 3 phrases, avec tes propres mots (ne recopie pas les phrases des sources).
- Mets "doute": true si les extraits se contredisent, si l'annonce paraît invérifiable ou exagérée, ou si le sujet n'est pas technologique.
Réponds uniquement avec un objet JSON de la forme :
{"sujets":[{"id":"...","titre":"...","resume":"...","fonctionnement":"...","innovation":"...","applications":"...","limites":"...","maturite":"concept|prototype|experimentation|commercialise|non précisé","doute":false,"raisonDoute":""}]}`;

export function iaDisponible(reglages) {
  return reglages.ia.active && Boolean(process.env.MISTRAL_API_KEY);
}

async function appeler(reglages, systeme, utilisateur) {
  const jeton = process.env.MISTRAL_API_KEY;
  await new Promise(r => setTimeout(r, 1500)); // l'offre gratuite limite le nombre d'appels par seconde
  const rep = await fetch(process.env.RADAR_IA_ADRESSE || reglages.ia.adresse, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${jeton}`, 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({
      model: reglages.ia.modele,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: systeme }, { role: 'user', content: utilisateur }]
    }),
    signal: AbortSignal.timeout(60000)
  });
  if (rep.status === 429) throw Object.assign(new Error('quota atteint'), { quota: true });
  if (!rep.ok) throw new Error(`erreur ${rep.status} ${(await rep.text()).slice(0, 200)}`);
  const brut = await rep.text();
  let donnees;
  try { donnees = JSON.parse(brut); } catch { throw new Error(`réponse inattendue (${rep.status}, ${rep.headers.get('content-type')}) : ${brut.slice(0, 150)}`); }
  const texte = donnees.choices?.[0]?.message?.content || '{}';
  return JSON.parse(texte.replace(/^```(?:json)?|```$/g, '').trim());
}

// Repere les sujets identiques ecrits dans des langues differentes (un seul appel).
export async function grouper(candidats, recents, journal, reglages) {
  const systeme = `Tu repères les doublons dans une liste de titres d'actualités technologiques (en français et en anglais).
Deux titres sont des doublons seulement s'ils décrivent exactement la même annonce ou découverte.
Réponds en JSON : {"groupes":[["id1","id2"]],"dejaPublies":{"idNouveau":"idPublie"}}.
"groupes" : nouveaux titres identiques entre eux. "dejaPublies" : nouveau titre identique à un titre déjà publié. En cas de doute, ne regroupe pas.`;
  const utilisateur = JSON.stringify({
    nouveaux: candidats.slice(0, 60).map(s => ({ id: s.id, titre: s.articles[0].titre })),
    publies: recents.slice(0, 80).map(p => ({ id: p.id, titre: p.titreOriginal || p.titre }))
  });
  try {
    const r = await appeler(reglages, systeme, utilisateur);
    return { groupes: Array.isArray(r.groupes) ? r.groupes : [], dejaPublies: r.dejaPublies || {} };
  } catch (e) {
    journal.push(`IA (doublons) : ${e.message}`);
    return { groupes: [], dejaPublies: {} };
  }
}

export async function rediger(sujets, reglages, journal) {
  const resultats = new Map();
  const taille = reglages.ia.sujetsParRequete;

  for (let i = 0; i < sujets.length; i += taille) {
    const lot = sujets.slice(i, i + taille);
    const contenu = lot.map(s => ({
      id: s.id,
      sources: s.articles.slice(0, 3).map(a => ({
        media: a.source.nom, langue: a.source.langue, titre: a.titre, extrait: a.extrait.slice(0, 900)
      }))
    }));

    try {
      const json = await appeler(reglages, CONSIGNES, JSON.stringify({ sujets: contenu }));
      const idsDuLot = new Set(lot.map(s => s.id));
      for (const r of json.sujets || []) {
        if (r && idsDuLot.has(r.id) && typeof r.titre === 'string' && typeof r.resume === 'string') resultats.set(r.id, r);
      }
    } catch (e) {
      journal.push(`IA : ${e.message}, suite du passage sans IA.`);
      break;
    }
  }
  return resultats;
}
