// ROBOT RADAR FUTUR
// Collecte les actualites, elimine les doublons, classe, note, fait rediger
// par l'IA puis publie ou met en attente. Lancer : node robot/lancer.mjs
//
// Options (pour les tests) :
//   --sources <fichier>   autre liste de sources
//   --donnees <dossier>   dossier de sortie (par defaut site/data)
//   --etat <fichier>      fichier de memoire du robot (par defaut data/etat.json)
//   --sans-ia             ne pas appeler l'IA
//   --maintenant <date>   simuler une autre date

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireFlux } from './lib/rss.mjs';
import { urlCanonique, identifiant, motsSignificatifs, memeSujet, couper } from './lib/texte.mjs';
import { choisirRubrique, noter, estHorsSujet } from './lib/score.mjs';
import { iaDisponible, rediger, grouper } from './lib/ia.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (nom, defaut) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : defaut; };

const FICHIER_SOURCES = resolve(option('--sources', join(RACINE, 'config/sources.json')));
const DOSSIER = resolve(option('--donnees', join(RACINE, 'site/data')));
const FICHIER_ETAT = resolve(option('--etat', join(RACINE, 'data/etat.json')));
const SANS_IA = args.includes('--sans-ia');
const MAINTENANT = option('--maintenant') ? new Date(option('--maintenant')).getTime() : Date.now();

async function lireJSON(f, defaut) {
  try { return JSON.parse(await readFile(f, 'utf8')); } catch { return defaut; }
}
async function ecrireJSON(f, donnees) {
  await mkdir(dirname(f), { recursive: true });
  await writeFile(f, JSON.stringify(donnees, null, 1) + '\n');
}

async function telecharger(source) {
  if (source.fichier) return readFile(resolve(dirname(FICHIER_SOURCES), source.fichier), 'utf8');
  const rep = await fetch(source.url, {
    headers: { 'User-Agent': 'RadarFuturBot/1.0 (site d\'actualite technologique)', 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
    signal: AbortSignal.timeout(20000)
  });
  if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
  return rep.text();
}

async function principal() {
  const journal = [];
  const { sources } = await lireJSON(FICHIER_SOURCES, { sources: [] });
  const { rubriques } = await lireJSON(join(RACINE, 'config/rubriques.json'), { rubriques: [] });
  const reglages = await lireJSON(join(RACINE, 'config/reglages.json'), {});
  const etat = await lireJSON(FICHIER_ETAT, { vus: {} });
  let publies = await lireJSON(join(DOSSIER, 'articles.json'), []);
  let attente = await lireJSON(join(DOSSIER, 'en-attente.json'), []);
  publies = publies.filter(p => !estHorsSujet({ titre: p.titreOriginal || p.titre }, reglages));

  const vus = new Map(Object.entries(etat.vus || {}));
  const ageMax = reglages.ageMaxJours * 864e5;

  // 1. Collecte (6 flux en parallele au maximum)
  const actives = sources.filter(s => s.actif !== false);
  const erreurs = [];
  const bruts = [];
  for (let i = 0; i < actives.length; i += 6) {
    await Promise.all(actives.slice(i, i + 6).map(async source => {
      try {
        const items = lireFlux(await telecharger(source)).slice(0, reglages.articlesMaxParSource);
        if (!items.length) throw new Error('flux vide ou illisible');
        for (const it of items) bruts.push({ ...it, source });
      } catch (e) {
        erreurs.push({ source: source.nom, erreur: e.message });
      }
    }));
  }

  // 2. Filtrage : trop ancien, deja vu, hors sujet
  const nouveaux = [];
  const vusCeTour = new Set();
  for (const a of bruts) {
    a.canon = urlCanonique(a.lien);
    if (vus.has(a.canon) || vusCeTour.has(a.canon)) continue;
    vusCeTour.add(a.canon);
    if (!a.date || MAINTENANT - a.date.getTime() > ageMax || a.date.getTime() > MAINTENANT + 36e5) continue;
    if (estHorsSujet(a, reglages)) continue;
    a.mots = motsSignificatifs(a.titre);
    nouveaux.push(a);
  }

  const versSource = a => ({ nom: a.source.nom, url: a.lien, titre: a.titre, date: a.date.toISOString(), langue: a.source.langue });

  // 3. Un nouvel article parle d'un sujet deja publie ? On ajoute la source.
  const recents = publies.filter(p => MAINTENANT - Date.parse(p.date) < ageMax);
  const restants = [];
  let misAJour = 0;
  for (const a of nouveaux) {
    const existant = recents.find(p => p.sources.some(s => memeSujet(motsSignificatifs(s.titre), a.mots)));
    if (existant) {
      if (!existant.sources.some(s => s.nom === a.source.nom)) {
        existant.sources.push(versSource(a));
        existant.majLe = new Date(MAINTENANT).toISOString();
        existant.nbSources = new Set(existant.sources.map(s => s.nom)).size;
        if (existant.nbSources >= 2 && existant.score >= reglages.seuils.exceptionnel && !existant.aVerifier) existant.niveau = 'exceptionnel';
        misAJour++;
      }
    } else restants.push(a);
  }

  // 4. Regroupement des articles qui parlent du meme sujet
  const sujets = [];
  for (const a of restants.sort((x, y) => x.date - y.date)) {
    const s = sujets.find(s => s.articles.some(b => memeSujet(b.mots, a.mots)));
    if (s) s.articles.push(a); else sujets.push({ articles: [a] });
  }

  // 5. Rubrique et note
  const candidats = [];
  for (const s of sujets) {
    s.articles.sort((x, y) => y.source.fiabilite - x.source.fiabilite || x.date - y.date);
    s.date = new Date(Math.min(...s.articles.map(a => a.date.getTime())));
    s.id = identifiant(s.articles[0].canon);
    const { rubrique, pertinence } = choisirRubrique(s, rubriques);
    if (!rubrique) continue;
    s.rubrique = rubrique;
    Object.assign(s, noter(s, pertinence, reglages, MAINTENANT));
    if (s.score < reglages.seuils.publication || s.fiabiliteMax < reglages.seuils.fiabiliteMinimale) continue;
    candidats.push(s);
  }
  // 5 bis. L'IA repere les doublons en langues differentes (francais / anglais)
  const avecIA = !SANS_IA && iaDisponible(reglages);
  if (avecIA && candidats.length) {
    const { groupes, dejaPublies } = await grouper(candidats, recents, journal, reglages);
    const parId = new Map(candidats.map(s => [s.id, s]));
    for (const [idNouveau, idPublie] of Object.entries(dejaPublies)) {
      const s = parId.get(idNouveau), p = recents.find(x => x.id === idPublie);
      if (!s || !p) continue;
      for (const a of s.articles) if (!p.sources.some(x => x.nom === a.source.nom)) p.sources.push(versSource(a));
      p.majLe = new Date(MAINTENANT).toISOString();
      p.nbSources = new Set(p.sources.map(x => x.nom)).size;
      parId.delete(idNouveau);
      misAJour++;
    }
    for (const groupe of groupes) {
      const membres = (Array.isArray(groupe) ? groupe : []).map(id => parId.get(id)).filter(Boolean);
      if (membres.length < 2) continue;
      const [chef, ...autres] = membres;
      for (const s of autres) { chef.articles.push(...s.articles); parId.delete(s.id); }
      chef.articles.sort((x, y) => y.source.fiabilite - x.source.fiabilite || x.date - y.date);
      chef.date = new Date(Math.min(...chef.articles.map(a => a.date.getTime())));
      Object.assign(chef, noter(chef, choisirRubrique(chef, rubriques).pertinence, reglages, MAINTENANT));
    }
    candidats.length = 0;
    candidats.push(...parId.values());
  }
  candidats.sort((a, b) => b.score - a.score);

  // 6. Redaction par l'IA (les meilleurs sujets d'abord)
  let redactions = new Map();
  if (avecIA && candidats.length) {
    redactions = await rediger(candidats.slice(0, reglages.ia.sujetsMaxParPassage), reglages, journal);
  } else if (!SANS_IA) {
    journal.push('IA non disponible : publication des extraits des sources.');
  }

  // 7. Decision : publier, mettre en attente
  let nbPublies = 0, nbAttente = 0;
  for (const s of candidats) {
    const r = redactions.get(s.id);
    const premier = s.articles[0];
    const article = {
      id: s.id,
      titre: r ? couper(r.titre, 110) : premier.titre,
      titreOriginal: premier.titre,
      resume: r ? r.resume : couper(premier.extrait || premier.titre, 280),
      details: r ? {
        fonctionnement: r.fonctionnement, innovation: r.innovation,
        applications: r.applications, limites: r.limites
      } : null,
      maturite: r?.maturite || 'non précisé',
      redaction: r ? 'ia' : 'extrait',
      langueOrigine: premier.source.langue,
      rubrique: s.rubrique,
      score: s.score,
      niveau: 'standard',
      meconnue: s.nbSources === 1 && !s.officiel && s.signaux >= 2 && s.score >= 45 && s.score < reglages.seuils.exceptionnel,
      nbSources: s.nbSources,
      date: s.date.toISOString(),
      majLe: null,
      sources: s.articles.map(versSource)
    };

    const raisons = [];
    if (r?.doute) raisons.push(`Doute signalé par l'IA : ${r.raisonDoute || 'non précisé'}`);
    if (s.motsAVerifier.length && s.nbSources === 1 && !s.officiel) raisons.push(`Formulation forte à vérifier (${s.motsAVerifier.join(', ')}) avec une seule source`);

    if (raisons.length) {
      attente = attente.filter(x => x.id !== article.id);
      attente.push({ ...article, aVerifier: raisons, recuLe: new Date(MAINTENANT).toISOString() });
      nbAttente++;
    } else {
      if (s.score >= reglages.seuils.exceptionnel && (s.nbSources >= 2 || s.officiel)) article.niveau = 'exceptionnel';
      publies = publies.filter(x => x.id !== article.id);
      publies.push(article);
      nbPublies++;
    }
  }

  // 8. Memoire du robot : on retient les adresses vues pendant 30 jours
  for (const a of bruts) vus.set(urlCanonique(a.lien), MAINTENANT);
  for (const [u, t] of vus) if (MAINTENANT - t > 30 * 864e5) vus.delete(u);

  // 9. Tri, archivage et ecriture
  publies.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const garder = publies.slice(0, reglages.articlesMaxDansLeFichier);
  const archiver = publies.slice(reglages.articlesMaxDansLeFichier);
  for (const a of archiver) {
    const f = join(DOSSIER, 'archives', a.date.slice(0, 7) + '.json');
    const arch = await lireJSON(f, []);
    if (!arch.some(x => x.id === a.id)) { arch.push(a); await ecrireJSON(f, arch); }
  }
  attente = attente.filter(x => MAINTENANT - Date.parse(x.recuLe) < 14 * 864e5);

  await ecrireJSON(join(DOSSIER, 'articles.json'), garder);
  await ecrireJSON(join(DOSSIER, 'en-attente.json'), attente);
  await ecrireJSON(join(DOSSIER, 'rubriques.json'), rubriques.map(({ id, nom, court }) => ({ id, nom, court })));
  await ecrireJSON(join(DOSSIER, 'meta.json'), {
    derniereMiseAJour: new Date(MAINTENANT).toISOString(),
    articles: garder.length,
    enAttente: attente.length,
    sourcesLues: actives.length - erreurs.length,
    sourcesEnErreur: erreurs,
    iaUtilisee: redactions.size > 0
  });
  await ecrireJSON(FICHIER_ETAT, { vus: Object.fromEntries(vus) });

  console.log(`Sources lues : ${actives.length - erreurs.length}/${actives.length}`);
  for (const e of erreurs) console.log(`  ! ${e.source} : ${e.erreur}`);
  console.log(`Articles récupérés : ${bruts.length}, nouveaux : ${nouveaux.length}, sujets : ${sujets.length}`);
  console.log(`Publiés : ${nbPublies}, en attente : ${nbAttente}, articles complétés par une nouvelle source : ${misAJour}`);
  console.log(`Rédaction IA : ${redactions.size} sujet(s)`);
  for (const l of journal) console.log(`  ${l}`);
}

principal().catch(e => { console.error('Erreur du robot :', e); process.exit(1); });
