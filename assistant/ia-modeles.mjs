// Organisation automatique des IA gratuites de Radar Futur (utilisée par le robot ET par l'assistant du site).
//
// 1. Chaque semaine, le robot demande à Google AI Studio et à Groq la liste de leurs modèles (decouvrirModeles).
//    Un nouveau modèle est essayé une fois : s'il répond gratuitement, il entre dans la liste ; s'il disparaît, il en sort.
// 2. Chaque modèle reçoit une note d'intelligence (échelle de l'Artificial Analysis Intelligence Index) :
//    connue pour les modèles actuels, sinon cherchée sur Internet par l'IA, sinon estimée d'après sa famille.
// 3. Son quota gratuit par jour est connu, ou appris automatiquement quand Google/Groq répondent « quota atteint ».
// 4. organiser() range alors les modèles par tâche : le plus intelligent d'abord, les modèles rares réservés aux tâches
//    importantes, les modèles presque illimités pour les petites tâches, et tout le reste en secours.
// Le résultat est écrit dans site/data/ia-modeles.json, que l'assistant lit aussi.

// Modèles connus (décembre 2026). note = Intelligence Index ; rpd = requêtes gratuites par jour (projet entier).
export const CONNUS = {
  'gemini:gemini-helium': { note: 55, rpd: 20, tpm: 250000 },
  'gemini:gemini-4-hydrogen': { note: 51, rpd: 20, tpm: 250000 },
  'gemini:gemini-3.8-flash': { note: 31, rpd: 20, tpm: 250000 },
  'gemini:gemini-3.6-flash': { note: 27, rpd: 20, tpm: 250000 },
  'gemini:gemini-3-flash': { note: 24, rpd: 20, tpm: 250000 },
  'gemini:gemini-3.5-flash-lite': { note: 22, rpd: 500, tpm: 250000 },
  'gemini:gemini-3.1-flash-lite': { note: 12, rpd: 500, tpm: 250000 },
  'gemini:gemini-2.5-flash-lite': { note: 9, rpd: 20, tpm: 250000 },
  'gemini:gemma-4-31b-it': { note: 16, rpd: 14400, tpm: 16000 },
  'gemini:gemma-4-26b-a4b-it': { note: 11, rpd: 14400, tpm: 16000 },
  'groq:qwen/qwen3.8-27b': { note: 24, rpd: 1000, tpd: 200000, tpm: 8000 },
  'groq:openai/gpt-oss-120b': { note: 13, rpd: 1000, tpd: 200000, tpm: 8000 },
  'groq:openai/gpt-oss-20b': { note: 8, rpd: 1000, tpd: 200000, tpm: 8000 }
};

// Modèles qui ne servent pas à écrire du texte (voix, images, vidéo, embeddings, temps réel, modération...)
export const PAS_TEXTE = /tts|embed|image|imagen|veo|lyria|audio|live|transcri|whisper|robotics|aqa|guard|safeguard|moderation|computer-use|native|vision-only|distil-whisper|playai|orpheus|compound|decision|antigravity|genie|nano-banana|omni/i;

// Estimation d'après le nom, quand un modèle est nouveau et qu'Internet ne donne pas encore sa note
export function estimer(fournisseur, id) {
  const n = id.toLowerCase();
  const version = Number((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1]) || 0;
  if (fournisseur === 'gemini') {
    if (/gemma/.test(n)) { const taille = Number((n.match(/(\d+)b/) || [])[1]) || 8; const v = Number((n.match(/gemma-(\d+)/) || [])[1]) || 4; return { note: Math.round(Math.min(26, taille * .45 + (v - 4) * 5 + 2)), rpd: 14400, tpm: 16000 }; }
    if (/flash-lite|lite/.test(n)) return { note: Math.round(Math.max(6, 22 + (version - 3.5) * 6)), rpd: 500, tpm: 250000 };
    if (/flash/.test(n)) return { note: Math.round(Math.max(10, 31 + (version - 3.8) * 8)), rpd: 20, tpm: 250000 };
    // ni « flash » ni « lite » : un modèle haut de gamme, même s'il n'a pas de numéro (Helium) ou porte un nom jamais vu
    return { note: Math.round(52 + Math.max(0, version - 4) * 8 - (version && version < 4 ? (4 - version) * 14 : 0)), rpd: 20, tpm: 250000 };
  }
  // Groq : la taille du modèle donne une bonne idée
  const taille = Number((n.match(/(\d+)b\b/) || [])[1]) || 0;
  let note = taille >= 400 ? 30 : taille >= 100 ? 16 : taille >= 25 ? 14 : taille >= 7 ? 7 : 10;
  if (/kimi|deepseek|glm|minimax/.test(n)) note = Math.max(note, 28);
  if (/qwen/.test(n)) note = Math.max(note, 20);
  return { note, rpd: 1000, tpd: 200000, tpm: 8000 };
}

// Le haut de gamme de Google : tout ce qui n'est ni « flash », ni « lite », ni Gemma
export const hautDeGamme = id => /^gemini-/.test(id) && !/flash|lite/.test(id);
// Dans une même famille, une version plus ancienne ne peut pas être mieux notée qu'une plus récente :
// une note trouvée sur Internet sur une autre échelle (« 3.5 Flash : 55 ») ne peut plus fausser le classement.
export function coherence(modeles) {
  for (const famille of [/^gemini-[\d.]+-flash(-preview)?$/, /^gemini-[\d.]+-flash-lite(-preview)?$/]) {
    const v = m => Number((m.id.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1]) || 0;
    const l = modeles.filter(m => m.fournisseur === 'gemini' && famille.test(m.id)).sort((a, b) => v(b) - v(a));
    // la note de référence vient des modèles connus, sinon de l'estimation d'après la version
    for (const m of l) { const e = CONNUS[m.cle]?.note ?? estimer('gemini', m.id).note; if (!CONNUS[m.cle] && Math.abs(m.note - e) > 12) m.note = e; }
    for (let i = 1; i < l.length; i++) if (v(l[i]) < v(l[i - 1]) && l[i].note >= l[i - 1].note) l[i].note = Math.max(1, l[i - 1].note - 1);
  }
  return modeles;
}

// Range les modèles par tâche. modeles : [{ cle, fournisseur, id, note, rpd, tpd?, tpm }]
// Renvoie { premium, fort, moyen, bref, outil } : listes ordonnées de { cle, garde }
export function organiser(modeles) {
  const ok = coherence(modeles.filter(m => m && m.rpd > 0 && !m.indisponible).map(m => ({ ...m })));
  const parNote = [...ok].sort((a, b) => b.note - a.note || b.rpd - a.rpd);
  const rare = m => m.rpd <= 50, courant = m => m.rpd >= 200, abondant = m => m.rpd >= 2000;
  const ajouterSecours = (liste) => { for (const m of parNote) if (!liste.some(x => x.cle === m.cle)) liste.push({ cle: m.cle, garde: 0 }); return liste; };
  // assistant du site : tout, du plus intelligent au moins intelligent (c'est lui qui a droit au meilleur, Hydrogène compris)
  const assistant = parNote.map(m => ({ cle: m.cle, garde: 0 }));
  // le modèle rare le plus intelligent est réservé à l'assistant : le robot ne l'utilise jamais
  const top = parNote.find(rare);
  const reserveAssistant = x => { if (top && x.cle === top.cle) x.garde = top.rpd; return x; };
  // premium (brief du matin, articles majeurs) : les autres modèles rares (3.8 Flash, 3.6 Flash...), puis les courants
  const meilleurCourant = Math.max(0, ...parNote.filter(m => !rare(m)).map(m => m.note));
  const premium = ajouterSecours([...parNote.filter(m => rare(m) && m !== top && m.note > meilleurCourant), ...parNote.filter(m => !rare(m))].map(m => ({ cle: m.cle, garde: 0 }))).map(reserveAssistant);
  premium.forEach(x => { const m = ok.find(y => y.cle === x.cle); if (m && rare(m) && m.note <= meilleurCourant && m !== top) x.garde = m.rpd; });
  // fort (articles complets, tests, comparatifs) : une qualité RÉGULIÈRE toute la journée -> seulement les modèles
  // courants et abondants, du meilleur au moins bon ; les modèles rares restent pour le premium et l'assistant
  const fort = ajouterSecours(parNote.filter(m => !rare(m)).map(m => ({ cle: m.cle, garde: 0 })));
  fort.forEach(x => { const m = ok.find(y => y.cle === x.cle); if (m && rare(m)) x.garde = m.rpd; });
  // moyen : jamais les modèles rares (gâchis) ; les courants laissent 30 % aux tâches importantes, les abondants rien
  const moyen = ajouterSecours(parNote.filter(courant).map(m => ({ cle: m.cle, garde: abondant(m) ? 0 : Math.ceil(m.rpd * .3) })));
  moyen.forEach(x => { const m = ok.find(y => y.cle === x.cle); if (m && rare(m)) x.garde = m.rpd; });   // en secours seulement si la réserve est intacte : jamais
  // brèves : modèles abondants d'abord (du meilleur au moins bon), puis courants en gardant 40 %
  const bref = ajouterSecours([...parNote.filter(abondant), ...parNote.filter(m => courant(m) && !abondant(m))].map(m => ({ cle: m.cle, garde: abondant(m) ? 0 : Math.ceil(m.rpd * .4) })));
  bref.forEach(x => { const m = ok.find(y => y.cle === x.cle); if (m && rare(m)) x.garde = m.rpd; });
  // petites tâches : les abondants, en commençant par les plus légers (rapides), puis les courants en gardant 50 %
  const outil = ajouterSecours([...ok.filter(abondant).sort((a, b) => a.note - b.note), ...parNote.filter(m => courant(m) && !abondant(m))].map(m => ({ cle: m.cle, garde: abondant(m) ? 0 : Math.ceil(m.rpd * .5) })));
  outil.forEach(x => { const m = ok.find(y => y.cle === x.cle); if (m && rare(m)) x.garde = m.rpd; });
  const rpdDe = new Map(ok.map(m => [m.cle, m.rpd]));
  for (const l of [assistant, premium, fort, moyen, bref, outil]) for (const x of l) x.rpd = rpdDe.get(x.cle);
  return { assistant, premium, fort, moyen, bref, outil };
}

// Organisation par défaut (si le fichier ia-modeles.json n'existe pas encore)
export function modelesParDefaut() {
  return Object.entries(CONNUS).map(([cle, v]) => { const [fournisseur, ...reste] = cle.split(':'); return { cle, fournisseur, id: reste.join(':'), ...v }; });
}

// Quota appris dans une réponse « 429 » de Google : quotaValue de la limite par jour
export function quotaDansErreur(texte) {
  const m = String(texte).match(/PerDay[^"]*"[\s\S]{0,400}?"quotaValue"\s*:\s*"(\d+)"/) || String(texte).match(/limit:\s*(\d+)[^"]{0,80}per\s*day/i);
  return m ? Number(m[1]) : null;
}
