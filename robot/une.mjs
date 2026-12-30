// Fichier léger de l'accueil : tout ce qu'il faut pour afficher la première page, en une seule lecture (environ 100 Ko au lieu de 2 Mo).
// Le reste (texte complet des articles, sources, fiches) arrive ensuite, en arrière-plan. Lancé par robot.yml juste avant la mise en ligne.
import { readFile, writeFile } from 'node:fs/promises';
const D = new URL('../site/data/', import.meta.url), lire = async (f, d) => { try { return JSON.parse(await readFile(new URL(f, D), 'utf8')); } catch { return d; } };
const garder = (o, cles) => Object.fromEntries(cles.filter(k => o[k] != null).map(k => [k, o[k]]));
const noms = l => (l || []).map(s => ({ nom: s.nom, ...(s.verification ? { verification: true } : {}) }));
const mots = a => [a.chapo, a.resume, ...(a.corps || [])].join(' ').split(/\s+/).length;
const [articles, tests, comparatifs, meta, rubriques] = await Promise.all([lire('articles.json', []), lire('tests.json', []), lire('comparatifs.json', []), lire('meta.json', null), lire('rubriques.json', null)]);
const recents = [...articles].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)), rang = new Map(recents.map((a, i) => [a.id, i]));
const une = {
  meta, rubriques,
  // les 160 plus récents ont leur chapô et leurs sources ; les anciens gardent juste de quoi s'afficher en carte
  articles: articles.map(a => rang.get(a.id) < 160
    ? { ...garder(a, ['id', 'titre', 'chapo', 'image', 'format', 'rubrique', 'niveau', 'meconnue', 'date', 'majLe', 'score', 'lieu', 'sujet', 'maturite', 'redaction']), resume: String(a.resume || '').slice(0, 320), sources: noms(a.sources), mots: mots(a) }
    : { ...garder(a, ['id', 'titre', 'format', 'rubrique', 'niveau', 'date']), ...(a.image?.url ? { image: { url: a.image.url } } : {}), ...(a.lieu ? { lieu: a.lieu } : {}), resume: '', sources: [], nb: noms(a.sources).filter(s => !s.verification).length || (a.sources || []).length, mots: mots(a) }),
  tests: tests.map(({ sources, caracteristiques, rivaux, pourQui, pointsForts, pointsFaibles, criteres, ...t }) => ({ ...t, sources: noms(sources), criteres: (criteres || []).map(({ commentaire, ...c }) => c) })),
  comparatifs: comparatifs.map(({ sources, tableau, pourA, pourB, pourQui, ...c }) => ({ ...c, sources: noms(sources) }))
};
await writeFile(new URL('une.json', D), JSON.stringify(une));
console.log(`une.json : ${une.articles.length} articles, ${Math.round(JSON.stringify(une).length / 1024)} Ko`);
