// Essai réel, sans clé Tavily : lit-on assez de pages gratuitement ? (lancé à la main ou par le workflow)
import { bingWeb, departager, enqueter, texteDossier } from '../../assistant/enquete.mjs';
import assert from 'node:assert/strict';
const memeMois = (a, b) => a === b;
assert.deepEqual(departager([{ valeur: '2025-05', site: 'a' }, { valeur: '2025-05', site: 'b' }, { valeur: '2025-01', site: 'c' }], memeMois), { valeur: '2025-05', sites: ['a', 'b'], sur: true });
assert.equal(departager([{ valeur: '2025-05', site: 'a' }, { valeur: '2025-01', site: 'c' }], memeMois), null);
assert.equal(departager([{ valeur: '2025-05', site: 'a' }, { valeur: '2025-05', site: 'a' }], memeMois).sur, false);
console.log('Vote : bon');
if (process.argv[2] === 'reseau') for (const [n, c] of [['Sony WH-1000XM6', 'casque'], ['Roborock Saros 10R', 'aspirateur-robot'], ['Renault 5 E-Tech', 'voiture-electrique']]) {
  const b = await bingWeb(`${n} fiche technique`); console.log(`\n${n} : ${b.length} résultats Bing`, b.slice(0, 4).map(x => x.url));
  const d = await enqueter(n, c, {}); console.log('pages lues', d.web.map(w => `${new URL(w.url).hostname} ${w.contenu.length}`), 'dossier', texteDossier(d, 16000).length);
}
