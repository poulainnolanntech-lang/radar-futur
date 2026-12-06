// CHOIX AUTOMATIQUE DES SOURCES (une fois par semaine)
// 1. L'IA propose les meilleurs sites d'actualite high-tech, dans plusieurs langues.
// 2. Le robot verifie lui-meme chaque site : flux qui fonctionne, publications recentes,
//    part d'articles vraiment high-tech, fiabilite.
// 3. Seuls les meilleurs sont gardes (pas de nombre fixe) dans config/sources-auto.json.
// Lancer : node robot/sources.mjs

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireFlux } from './lib/rss.mjs';
import { normaliser, compterMots, decoderEntites } from './lib/texte.mjs';
import { iaDisponible, appelerIA } from './lib/ia.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lireJSON = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };
const AGENT = { 'User-Agent': 'Mozilla/5.0 (compatible; RadarFuturBot/2.0)', 'Accept': 'text/html,application/rss+xml,application/atom+xml,application/xml;q=0.9,*/*;q=0.5' };

async function telecharger(url) {
  const rep = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(15000), redirect: 'follow' });
  if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
  return rep.text();
}

// Trouve le flux RSS/Atom d'un site a partir de sa page d'accueil.
async function trouverFlux(site) {
  const essais = [];
  if (site.rss) essais.push(site.rss);
  if (site.url) {
    try {
      const html = await telecharger(site.url);
      for (const m of html.matchAll(/<link\b[^>]*type=["']application\/(?:rss|atom)\+xml["'][^>]*>/gi)) {
        const href = (m[0].match(/href=["']([^"']+)["']/i) || [])[1];
        if (href) essais.push(new URL(decoderEntites(href), site.url).toString());
      }
      for (const chemin of ['/feed/', '/feed', '/rss', '/rss.xml', '/feed.xml', '/atom.xml']) essais.push(new URL(chemin, site.url).toString());
    } catch { /* page d'accueil inaccessible */ }
  }
  for (const url of [...new Set(essais)].slice(0, 8)) {
    try {
      const items = lireFlux(await telecharger(url));
      if (items.length >= 5) return { url, items };
    } catch { /* essai suivant */ }
  }
  return null;
}

async function principal() {
  const reglages = await lireJSON(join(RACINE, 'config/reglages.json'), {});
  const regles = reglages.sources || {};
  const { rubriques } = await lireJSON(join(RACINE, 'config/rubriques.json'), { rubriques: [] });
  const socle = (await lireJSON(join(RACINE, 'config/sources.json'), { sources: [] })).sources;
  const precedentes = (await lireJSON(join(RACINE, 'config/sources-auto.json'), { sources: [] })).sources || [];

  // 1. Propositions de l'IA
  let proposees = [];
  if (iaDisponible(reglages)) {
    const systeme = `Tu es documentaliste pour un média sur les technologies du futur (IA, robotique, informatique, électronique, automobile high-tech, automatisation, espace, technologies émergentes, télécoms).
Liste les meilleurs sites d'actualité qui publient BEAUCOUP sur ces sujets : sites spécialisés et grands médias ayant une rubrique technologie très active.
Critères : fiabilité journalistique, notoriété, fréquence de publication. Varie les langues (français, anglais, allemand, espagnol, italien, japonais...) et inclus les sources officielles (agences spatiales, grands laboratoires).
N'invente aucune adresse : donne seulement des sites que tu connais réellement.
Réponds en JSON : {"sites":[{"nom":"","url":"page d'accueil","rss":"adresse du flux si tu la connais, sinon vide","langue":"fr|en|de|es|it|ja|...","fiabilite":1-5,"officiel":false,"rubrique":"identifiant de rubrique par défaut ou vide"}]}
Identifiants de rubrique possibles : ${rubriques.map(r => r.id).join(', ')}. Propose entre 50 et 80 sites.`;
    try {
      const r = await appelerIA(reglages, systeme, 'Propose la liste.', 6000);
      proposees = (r.sites || []).filter(s => s && s.nom && (s.url || s.rss));
      console.log(`L'IA propose ${proposees.length} sites.`);
    } catch (e) {
      console.log(`IA indisponible pour proposer des sites : ${e.message}`);
    }
  } else {
    console.log('IA non disponible : vérification des sources déjà connues seulement.');
  }

  // 2. Verification de chaque site
  const candidats = new Map();
  for (const s of [...socle.map(x => ({ ...x, rss: x.url, url: '' })), ...precedentes.map(x => ({ ...x, rss: x.url, url: x.site || '' })), ...proposees]) {
    const cle = normaliser(s.nom).trim();
    if (!candidats.has(cle)) candidats.set(cle, s);
  }
  const maintenant = Date.now();
  const gardees = [], rejetees = [];
  const liste = [...candidats.values()];
  for (let i = 0; i < liste.length; i += 6) {
    await Promise.all(liste.slice(i, i + 6).map(async s => {
      const flux = await trouverFlux(s);
      if (!flux) { rejetees.push({ nom: s.nom, raison: 'aucun flux RSS fonctionnel' }); return; }
      const recents = flux.items.filter(a => a.date && maintenant - a.date.getTime() < 7 * 864e5);
      const langue = s.langue || 'en';
      const highTech = flux.items.filter(a => {
        const t = normaliser(`${a.titre} ${a.titre} ${a.extrait}`);
        return rubriques.some(r => compterMots(t, r.mots, langue) >= 2);
      }).length / flux.items.length;
      const fiabilite = Math.max(1, Math.min(5, Number(s.fiabilite) || 3));
      const parSemaine = recents.length;
      const qualite = 0.45 * highTech + 0.35 * (fiabilite / 5) + 0.2 * Math.min(1, parSemaine / 30);
      const fiche = {
        nom: s.nom, url: flux.url, site: s.url || '', langue, fiabilite, officiel: Boolean(s.officiel),
        rubrique: rubriques.some(r => r.id === s.rubrique) ? s.rubrique : null, actif: true,
        qualite: Math.round(qualite * 100) / 100, partHighTech: Math.round(highTech * 100) / 100, parSemaine
      };
      const raison = parSemaine < (regles.publicationsMinParSemaine ?? 3) ? 'publie trop peu'
        : highTech < (regles.partHighTechMin ?? 0.35) ? `trop peu d'articles high-tech (${Math.round(highTech * 100)} %)`
        : fiabilite < (regles.fiabiliteMin ?? 3) ? 'fiabilité insuffisante'
        : qualite < (regles.qualiteMin ?? 0.55) ? 'qualité globale insuffisante' : null;
      if (raison) rejetees.push({ nom: s.nom, raison }); else gardees.push(fiche);
    }));
  }

  gardees.sort((a, b) => b.qualite - a.qualite);
  const final = gardees.slice(0, regles.maximumTechnique ?? 90);
  if (final.length < (regles.minimumPourRemplacer ?? 10)) {
    console.log(`Seulement ${final.length} sources valides : on garde la liste précédente par sécurité.`);
    return;
  }
  await writeFile(join(RACINE, 'config/sources-auto.json'), JSON.stringify({
    _aide: 'Liste choisie automatiquement chaque semaine par robot/sources.mjs. Ne pas modifier à la main : modifiez plutôt config/sources.json (socle) ou les règles "sources" de config/reglages.json.',
    majLe: new Date().toISOString(), sources: final, rejetees
  }, null, 1) + '\n');
  console.log(`Sources gardées : ${final.length}, rejetées : ${rejetees.length}`);
  for (const s of final) console.log(`  + ${s.nom} (${s.langue}) qualité ${s.qualite}, high-tech ${Math.round(s.partHighTech * 100)} %, ${s.parSemaine}/semaine`);
}

principal().catch(e => { console.error('Erreur :', e); process.exit(1); });
