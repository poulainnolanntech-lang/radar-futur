// CHOIX AUTOMATIQUE DES SOURCES (une fois par mois)
// 1. L'IA propose les meilleurs sites d'actualite high-tech, dans plusieurs langues.
// 2. Le robot verifie lui-meme chaque site : flux qui fonctionne, publications recentes,
//    part d'articles vraiment high-tech, fiabilite.
// 2 bis. Audit par l'IA : elle lit les derniers titres de chaque site et juge s'il respecte la ligne
//    editoriale (high-tech) et s'il est de qualite (journalisme serieux, pas de pub, de bons plans ni de fausses infos).
// 3. Seuls les meilleurs sont gardes (pas de nombre fixe) dans config/sources-auto.json.
// Lancer : node robot/sources.mjs

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireFlux } from './lib/rss.mjs';
import { normaliser, compterMots, decoderEntites } from './lib/texte.mjs';
import { iaDisponible, appelerIA, THEME } from './lib/ia.mjs';

const GUIDE_SOURCES = `Radar Futur est un média FRANÇAIS d'actualité high-tech, écrit pour des lecteurs vivant en France.
Comment reconnaître une BONNE source pour Radar Futur :
1. Elle publie régulièrement et beaucoup sur la high-tech (IA, smartphones, informatique, électronique, voitures électriques et autonomes, robots, espace et satellites, télécoms, cybersécurité, technologies émergentes).
   Un site qui parle AUSSI d'autres domaines (société, science, culture, jeux vidéo, bons plans...) reste une bonne source tant qu'il publie beaucoup de high-tech :
   le robot de Radar Futur ne reprend QUE les sujets high-tech, il trie lui-même. Les bons plans, promotions, tests de produits et guides d'achat ne sont PAS un défaut.
2. Ses informations sont VRAIES et VÉRIFIÉES : vrai travail journalistique, faits sourcés, pas de rumeurs inventées, pas de titres mensongers, pas de fausses informations.
3. Ses articles sont BIEN FAITS et INTÉRESSANTS : ils expliquent, apportent des détails, ne se contentent pas de recopier des communiqués.
4. La publicité sur le site n'est PAS un défaut : presque tous les médias se financent ainsi. Le contenu sponsorisé n'est pas un défaut non plus s'il reste minoritaire.
5. PRIORITÉ AUX SITES FRANÇAIS : la grande majorité des sources doit être française (ou francophone), car les informations doivent concerner le plus possible les lecteurs en France.
   Quelques grandes références internationales (en anglais) sont utiles pour les grandes innovations mondiales, mais elles doivent rester une minorité (environ un quart au maximum).
Exemples de bonnes sources françaises : Frandroid, Numerama, Clubic, Les Numériques, 01net, Journal du Geek, Phonandroid, Presse-citron, Next, Siècle Digital, Automobile Propre, Tom's Guide FR.
Exemples de bonnes références internationales : The Verge, Ars Technica, TechCrunch, Engadget, IEEE Spectrum, MIT Technology Review.`;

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
    const systeme = `Tu es le documentaliste de Radar Futur et tu choisis ses sources d'actualité.
${GUIDE_SOURCES}
Liste les meilleurs sites qui répondent à ces critères : environ 3 sites français pour 1 site étranger. Pas de sites de science pure ou d'astronomie, ni de sites d'agences spatiales.
N'invente aucune adresse : donne seulement des sites que tu connais réellement.
Réponds en JSON : {"sites":[{"nom":"","url":"page d'accueil","rss":"adresse du flux si tu la connais, sinon vide","langue":"fr|en|de|es|it|ja|...","fiabilite":1-5,"officiel":false,"rubrique":"identifiant de rubrique par défaut ou vide"}]}
Identifiants de rubrique possibles : ${rubriques.map(r => r.id).join(', ')}. Propose entre 40 et 60 sites.`;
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
  const coupees = new Set(socle.filter(x => x.actif === false).map(x => normaliser(x.nom).trim()));   // sources retirees a la main : jamais reprises
  for (const s of [...socle.filter(x => x.actif !== false).map(x => ({ ...x, rss: x.url, url: '' })), ...precedentes.map(x => ({ ...x, rss: x.url, url: x.site || '' })), ...proposees]) {
    const cle = normaliser(s.nom).trim();
    if (!coupees.has(cle) && !candidats.has(cle)) candidats.set(cle, s);
  }
  const maintenant = Date.now(), avecIA = iaDisponible(reglages);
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
        qualite: Math.round(qualite * 100) / 100, partHighTech: Math.round(highTech * 100) / 100, parSemaine,
        titres: flux.items.slice(0, 15).map(a => a.titre), socle: socle.some(x => x.actif !== false && normaliser(x.nom).trim() === normaliser(s.nom).trim())
      };
      const raison = parSemaine < (regles.publicationsMinParSemaine ?? 3) ? 'publie trop peu'
        : !avecIA && highTech < (regles.partHighTechMin ?? 0.35) ? `trop peu d'articles high-tech (${Math.round(highTech * 100)} %)`
        : fiabilite < (regles.fiabiliteMin ?? 3) ? 'fiabilité insuffisante'
        : !avecIA && qualite < (regles.qualiteMin ?? 0.55) ? 'qualité globale insuffisante' : null;   // avec l'IA, c'est son audit qui juge le theme et la qualite
      if (raison) rejetees.push({ nom: s.nom, raison }); else gardees.push(fiche);
    }));
  }

  // 2 bis. Audit par l'IA (par lots de 5 sites) : respect de la ligne editoriale et serieux de la source
  if (iaDisponible(reglages)) {
    const systeme = `Tu es le rédacteur en chef de Radar Futur et tu fais l'audit mensuel de ses sources.
${GUIDE_SOURCES}
Pour chaque site, on te donne ses derniers titres. Note de 0 à 10 :
- "conformite" : publie-t-il BEAUCOUP de high-tech ? (10 = énormément de high-tech ; 7 = beaucoup de high-tech mélangée à d'autres sujets ; moins de 5 = la high-tech y est rare).
  Les bons plans, promotions, tests, comparatifs et guides d'achat high-tech COMPTENT comme de la high-tech.
- "qualite" : les informations sont-elles vraies, vérifiées et les articles bien faits et intéressants ? (10 = journalisme sérieux ; 0 = fausses informations, rumeurs, titres mensongers, articles vides).
  La publicité n'entre PAS dans cette note.
Donne aussi une "raison" courte en français.
Réponds en JSON : {"audit":[{"nom":"","conformite":0,"qualite":0,"raison":""}]}`;
    const minimum = regles.auditMin ?? 6;
    for (let i = 0; i < gardees.length; i += 5) {
      const lot = gardees.slice(i, i + 5);
      try {
        const r = await appelerIA(reglages, systeme, JSON.stringify(lot.map(s => ({ nom: s.nom, langue: s.langue, titres: s.titres }))), 2000);
        for (const a of r.audit || []) {
          const s = lot.find(x => normaliser(x.nom).trim() === normaliser(String(a.nom)).trim());
          if (!s) continue;
          s.audit = { conformite: Number(a.conformite), qualite: Number(a.qualite), raison: String(a.raison || '').slice(0, 200) };
                    if (!(s.audit.conformite >= minimum && s.audit.qualite >= minimum)) s.refuseIA = true;
        }
      } catch (e) { console.log(`Audit IA impossible pour un lot : ${e.message}`); }
    }
    for (const s of gardees.filter(x => x.refuseIA)) rejetees.push({ nom: s.nom, raison: `audit IA : ${s.audit.raison} (ligne éditoriale ${s.audit.conformite}/10, qualité ${s.audit.qualite}/10)` });
    gardees.splice(0, gardees.length, ...gardees.filter(x => !x.refuseIA));
    for (const s of gardees) if (s.audit) s.qualite = Math.round((0.5 * s.qualite + 0.5 * ((s.audit.conformite + s.audit.qualite) / 20)) * 100) / 100;
  }
  for (const s of gardees) { delete s.titres; delete s.socle; }

  gardees.sort((a, b) => b.qualite - a.qualite);
  // priorite aux sites francais : les sites etrangers restent une minorite (au plus un tiers de la liste)
  const francais = gardees.filter(s => s.langue === 'fr'), etrangers = gardees.filter(s => s.langue !== 'fr');
  const maxEtrangers = Math.max(6, Math.floor(francais.length / 2));
  for (const s of etrangers.slice(maxEtrangers)) rejetees.push({ nom: s.nom, raison: 'site étranger : la priorité va aux sources françaises' });
  const final = [...francais, ...etrangers.slice(0, maxEtrangers)].sort((a, b) => b.qualite - a.qualite).slice(0, regles.maximumTechnique ?? 90);
  if (final.length < (regles.minimumPourRemplacer ?? 10)) {
    console.log(`Seulement ${final.length} sources valides : on garde la liste précédente par sécurité.`);
    return;
  }
  await writeFile(join(RACINE, 'config/sources-auto.json'), JSON.stringify({
    _aide: 'Liste choisie et auditee automatiquement chaque mois par robot/sources.mjs. Seule liste lue par le robot. Les regles du choix sont dans robot/sources.mjs (GUIDE_SOURCES) et config/reglages.json.',
    majLe: new Date().toISOString(), sources: final, rejetees
  }, null, 1) + '\n');
  console.log(`Sources gardées : ${final.length}, rejetées : ${rejetees.length}`);
  for (const s of final) console.log(`  + ${s.nom} (${s.langue}) qualité ${s.qualite}, high-tech ${Math.round(s.partHighTech * 100)} %, ${s.parSemaine}/semaine${s.audit ? `, audit ${s.audit.conformite}/${s.audit.qualite}` : ''}`);
  for (const s of rejetees) console.log(`  - ${s.nom} : ${s.raison}`);
}

principal().catch(e => { console.error('Erreur :', e); process.exit(1); });
