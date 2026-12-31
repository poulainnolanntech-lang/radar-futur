// node robot/essais/sorties.mjs : ce qui est sorti, à venir ou inexistant, sur le vrai catalogue
import { readFileSync, readdirSync } from 'node:fs';
import { classerSorties, mediasQuiOntTeste } from '../lib/sorties.mjs';
const d = 'site/data/catalogue/', l = (nom, x = {}) => ({ id: nom.toLowerCase().replace(/ /g, '-'), nom, marque: nom.split(' ')[0], specs: {}, note: 8, ...x });
const f = [l('Samsung Galaxy S26 Ultra', { specs: { sortie: '2026-02' } }), l('Samsung Galaxy S27 Ultra', { specs: { sortie: '2027-01' } }), l('Samsung Galaxy S28 Ultra'), l('Drone X1 Pro', { specs: { sortie: 'AAAA-MM' } }),
  l('Apple iPhone Duo', { specs: { sortie: '2027-01' }, sources: ['A', 'B', 'C'].map(nom => ({ nom, titre: 'Test iPhone Duo : notre avis' })) })];
const absents = classerSorties('smartphone', f, '2026-12'), v = (c, m) => { if (!c) { console.error('RATÉ :', m); process.exitCode = 1; } };
v(absents.join() === 'samsung-galaxy-s28-ultra', 'le S28 Ultra n’existe pas'); v(!f[0].aVenir && f[0].note === 8, 'le S26 est sorti'); v(f[1].aVenir && f[1].note === null, 'le S27 est à venir, sans note');
v(!f[3].aVenir && !f[3].specs.sortie, 'une date illisible ne rend pas un produit « à venir »'); v(!f[4].aVenir && f[4].note === 8, 'un produit testé par trois médias est sorti');
const g = [l('Samsung Galaxy S26', { specs: { sortie: '2026-02' } }), l('Samsung Galaxy S27', { specs: { sortie: '2027-01' }, aVenir: true }), l('Volkswagen ID. Up', { specs: { sortie: '2027' }, aVenir: true }), l('Apple iPhone 18e', { specs: { sortie: '2026' }, officiel: false, note: null })];
classerSorties('smartphone', g, '2027-01'); v(g[1].aVenir && g[2].aVenir, 'le 1er janvier, « 2027 » n’est pas encore sorti'); classerSorties('smartphone', g, '2027-02'); v(!g[1].aVenir, 'le mois suivant, il l’est');
const h = [l('Apple iPhone 18e', { specs: { sortie: '2026' }, officiel: false, note: null })]; classerSorties('smartphone', h, '2026-12'); v(h[0].aVenir, 'une rumeur datée « 2026 » reste une rumeur');
let n = 0; for (const x of readdirSync(d).filter(x => x !== 'index.json')) { const liste = JSON.parse(readFileSync(d + x)), avant = new Set(liste.filter(p => p.aVenir).map(p => p.id)), a = classerSorties(x.replace('.json', ''), liste);
  for (const p of liste) { if (avant.has(p.id) && !p.aVenir) console.log('sorti en fait :', p.nom, '| médias qui l’ont testé', mediasQuiOntTeste(p), '| note', p.note); if (!avant.has(p.id) && p.aVenir) console.log('NOUVEAU à venir :', p.nom, p.specs.sortie); if (p.aVenir) n++; } if (a.length) console.log('n’existe pas :', a.join(', ')); }
console.log(n, 'à venir'); if (!process.exitCode) console.log('Sorties : tout est bon.');
