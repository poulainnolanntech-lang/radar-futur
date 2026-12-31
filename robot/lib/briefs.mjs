// Les trois briefs de la journée : matin (6 h), midi (12 h 30, seulement du neuf), soir (19 h, ce qu'il faut retenir).
//  data/briefs.json : { "2026-12-31": { morning, noon, evening } } sur trois jours ; data/brief.json : la dernière édition parue.
// Un sujet déjà raconté n'est jamais repris : même article, titre proche, ou même page Wikipédia.
import { memeSujet, motsSignificatifs } from './texte.mjs';

export const EDITIONS = [
  { slot: 'morning', titre: 'Le brief du matin', debut: 6 * 60, fin: 12 * 60 + 30, max: 7, mini: 3 },
  { slot: 'noon', titre: 'Le flash de midi', debut: 12 * 60 + 30, fin: 17 * 60, max: 4, mini: 1 },
  { slot: 'evening', titre: 'Le brief du soir', debut: 19 * 60, fin: 24 * 60, max: 6, mini: 1 }
];
const parties = d => Object.fromEntries(new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(p => [p.type, p.value]));
/** Le jour (AAAA-MM-JJ) et les minutes depuis minuit, à Paris. Minuit vaut 0, pas 24. */
export const paris = d => { const p = parties(d); return { jour: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) }; };
export const heureDite = d => { const { minutes: m } = paris(new Date(d)); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
/** L'édition que l'on doit avoir à cette heure-là. `null` la nuit et entre deux éditions. */
export const editionDue = minutes => EDITIONS.find(e => minutes >= e.debut && minutes < e.fin) || null;

/** Tout ce qui a déjà été raconté dans les éditions gardées. */
export function dejaDits(briefs) {
  const l = Object.values(briefs || {}).flatMap(j => Object.values(j || {})).flatMap(b => b?.sujets || []);
  return { ids: new Set(l.map(s => s.id)), titres: l.flatMap(s => [s.titreArticle, s.titre]).filter(Boolean).map(motsSignificatifs), pages: new Set(l.map(s => s.page).filter(Boolean)) };
}
export const dejaRaconte = (a, dits) => dits.ids.has(a.id) || (!!a.sujetWikipedia && dits.pages.has(a.sujetWikipedia)) || dits.titres.some(t => memeSujet(t, motsSignificatifs(a.titre)));

/** Les articles d'une édition, du plus important au moins important, sans sujet déjà raconté ni deux fois le même. */
export function choisir({ edition, articles, briefs, maintenant, poids }) {
  const { jour, minutes } = paris(new Date(maintenant)), dits = dejaDits(briefs), heures = n => maintenant - n * 36e5;
  const depuis = edition.slot === 'morning' ? heures(26) : maintenant - (minutes - 6 * 60) * 6e4;   // midi et soir : depuis 6 h ce matin
  const neufs = articles.filter(a => a.redaction === 'ia' && Date.parse(a.date) >= depuis && Date.parse(a.date) <= maintenant + 36e5 && !dejaRaconte(a, dits)).sort((a, b) => poids(b) - poids(a));
  const pris = [], mots = [];
  for (const a of neufs) { const m = motsSignificatifs(a.titre); if (mots.some(x => memeSujet(x, m))) continue; pris.push(a); mots.push(m); if (pris.length >= edition.max) break; }
  // Le soir rappelle en une phrase les deux plus gros sujets déjà racontés aujourd'hui, sans les raconter à nouveau.
  const rappel = edition.slot === 'evening' ? ['morning', 'noon'].flatMap(s => (briefs?.[jour]?.[s]?.sujets || []).slice(0, 1).map(x => x.titre)) : [];
  return { articles: pris, rappel, court: edition.slot === 'noon' && pris.length < 3 };
}

/** Les trois derniers jours seulement. */
export const ranger = (briefs, jour, slot, brief) => Object.fromEntries(Object.entries({ ...briefs, [jour]: { ...(briefs?.[jour] || {}), [slot]: brief } }).sort(([a], [b]) => b.localeCompare(a)).slice(0, 3));

/** La consigne donnée à l'IA, selon l'édition. */
export function consigne(edition, { court, rappel }) {
  const commun = `Phrases courtes et faciles à écouter, sans liste à puces, sans emoji, sans lien, sans abréviation difficile à prononcer. N'invente rien : utilise seulement les articles fournis, et tous les articles fournis.
« titre » : six mots au plus, qui nomment deux ou trois sujets de cette édition (jamais « Le brief du soir » ni la date). Le titre de chaque sujet : trois à huit mots qui disent la nouvelle, pas seulement le nom du produit ou de la marque.
Réponds en JSON : {"titre":"deux ou trois sujets en six mots","intro":"","sujets":[{"id":"id de l'article","titre":"la nouvelle en trois à huit mots","texte":""}],"conclusion":""}`;
  if (edition.slot === 'morning') return `Tu présentes « Le brief du matin » de Radar Futur, un média high-tech français : un point audio de 3 minutes environ, lu par une voix de synthèse. Ton chaleureux et vivant.
Commence par « Bonjour, voici le brief du matin de Radar Futur » et la date en toutes lettres, puis les sujets, du plus important au moins important, chacun en 2 à 4 phrases, avec des transitions naturelles, puis une phrase de conclusion qui donne rendez-vous à midi et demi pour le flash (jamais « à demain »).\n${commun}`;
  if (edition.slot === 'noon') return court
    ? `Tu présentes « Le flash de midi » de Radar Futur, un média high-tech français : trente secondes, pas plus. Commence par « Le flash de midi de Radar Futur ». Une ou deux phrases par sujet. Conclusion de moins de huit mots.\n${commun}`
    : `Tu présentes « Le flash de midi » de Radar Futur, un média high-tech français : une minute trente, seulement ce qui vient de sortir depuis ce matin. Ton rapide. Commence par « Le flash de midi de Radar Futur ». Deux phrases par sujet. Conclusion d'une phrase courte, qui donne rendez-vous ce soir à dix-neuf heures (jamais « à demain »).\n${commun}`;
  return `Tu présentes « Le brief du soir » de Radar Futur, un média high-tech français : ce qu'il faut retenir de la journée, 2 à 3 minutes, lu par une voix de synthèse. Ton posé.
Commence par « Bonsoir, voici le brief du soir de Radar Futur ».${rappel.length ? ` Ajoute ensuite une seule phrase au passé pour ce que l'auditeur a déjà entendu plus tôt dans la journée (${rappel.join(' ; ')}) : elle dit clairement que c'était ce matin ou à midi, et n'annonce jamais ces sujets comme ceux de ce soir. Exemple de tournure : « Plus tôt dans la journée, on vous a parlé de … ; ce soir, place au reste. »` : ''} Puis les sujets nouveaux, chacun en 2 à 4 phrases, puis une phrase de conclusion qui souhaite une bonne soirée et donne rendez-vous demain matin à six heures.\n${commun}`;
}
