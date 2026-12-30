// Fichier léger de l'accueil : tout ce qu'il faut pour afficher la première page, en une seule lecture (environ 100 Ko au lieu de 2 Mo).
// Le reste (texte complet des articles, sources, fiches) arrive ensuite, en arrière-plan. Lancé par robot.yml juste avant la mise en ligne.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { retirerPhotosHorsSujet } from './lib/photos.mjs';
const D = new URL('../site/data/', import.meta.url), lire = async (f, d) => { try { return JSON.parse(await readFile(new URL(f, D), 'utf8')); } catch { return d; } };
const garder = (o, cles) => Object.fromEntries(cles.filter(k => o[k] != null).map(k => [k, o[k]]));
const noms = l => (l || []).map(s => ({ nom: s.nom, ...(s.verification ? { verification: true } : {}) }));
const mots = a => [a.chapo, a.resume, ...(a.corps || [])].join(' ').split(/\s+/).length;
const [articles, tests, comparatifs, meta, rubriques] = await Promise.all([lire('articles.json', []), lire('tests.json', []), lire('comparatifs.json', []), lire('meta.json', null), lire('rubriques.json', null)]);
articles.forEach(retirerPhotosHorsSujet);
const recents = [...articles].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)), parRub = {};
// les premières cartes de chaque rubrique ont aussi leur texte
const entiers = new Set(recents.filter((a, i) => { parRub[a.rubrique] = (parRub[a.rubrique] || 0) + 1; return i < 160 || parRub[a.rubrique] <= 14; }).map(a => a.id));
const une = {
  meta, rubriques,
  // les 160 plus récents ont leur chapô et leurs sources ; les anciens gardent juste de quoi s'afficher en carte
  articles: articles.map(a => entiers.has(a.id)
    ? { ...garder(a, ['id', 'titre', 'chapo', 'image', 'format', 'rubrique', 'niveau', 'meconnue', 'date', 'majLe', 'score', 'lieu', 'sujet', 'maturite', 'redaction']), resume: String(a.resume || '').slice(0, 320), sources: noms(a.sources), mots: mots(a) }
    : { ...garder(a, ['id', 'titre', 'format', 'rubrique', 'niveau', 'date']), ...(a.image?.url ? { image: { url: a.image.url } } : {}), ...(a.lieu ? { lieu: a.lieu } : {}), resume: '', sources: [], nb: noms(a.sources).filter(s => !s.verification).length || (a.sources || []).length, mots: mots(a) }),
  tests: tests.map(({ sources, caracteristiques, rivaux, pourQui, pointsForts, pointsFaibles, criteres, ...t }) => ({ ...t, sources: noms(sources), criteres: (criteres || []).map(({ commentaire, ...c }) => c) })),
  comparatifs: comparatifs.map(({ sources, tableau, pourA, pourB, pourQui, ...c }) => ({ ...c, sources: noms(sources) }))
};
await writeFile(new URL('une.json', D), JSON.stringify(une));
// Un petit fichier par article et par test (3 Ko environ) : un lien ouvert directement s'affiche sans attendre tout le site
await mkdir(new URL('lire/', D), { recursive: true });
const archives = (await Promise.all((await readdir(new URL('archives/', D)).catch(() => [])).filter(f => /^\d{4}-\d\d\.json$/.test(f)).map(f => lire(`archives/${f}`, [])))).flat();
await writeFile(new URL('archives-titres.json', D), JSON.stringify(archives.map(a => ({ ...garder(a, ['id', 'titre', 'rubrique', 'date']), resume: String(a.resume || '').slice(0, 140) }))));
archives.forEach(retirerPhotosHorsSujet);
const fiches = [...archives, ...articles, ...tests, ...comparatifs].filter(x => /^[\w-]+$/.test(x.id));
for (let i = 0; i < fiches.length; i += 100) await Promise.all(fiches.slice(i, i + 100).map(x => writeFile(new URL(`lire/${x.id}.json`, D), JSON.stringify(x))));
console.log(`une.json : ${une.articles.length} articles, ${Math.round(JSON.stringify(une).length / 1024)} Ko`);
