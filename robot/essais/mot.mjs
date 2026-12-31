// Essai du mot du jour, sans IA ni réseau : node robot/essais/mot.mjs
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { majMot } from '../lib/mot.mjs';
import { poids } from '../lib/extras.mjs';
const dossier = await mkdtemp(join(tmpdir(), 'mot-')), etat = {}, journal = [], t = s => Date.parse(`${s}:00+01:00`);
const articles = quand => ['a', 'b', 'c'].map(id => ({ id, titre: `Article ${id}`, redaction: 'ia', date: new Date(t(quand)).toISOString() }));
const appeler = async () => ({ mots: [{ terme: 'fusion nucléaire', definition: 'Assembler des atomes légers pour produire de l’énergie, comme le Soleil.', id: 'b' }, { terme: 'Gravure', definition: 'La finesse des dessins tracés sur une puce : plus c’est fin, plus elle va vite.', id: 'c' }] });
const lancer = q => majMot({ dossier, articles: articles(q), etat, appeler, journal, poids, maintenant: t(q) }), lire = async () => JSON.parse(await readFile(join(dossier, 'mot.json'), 'utf8'));
assert.equal(await lancer('2027-01-05T05:30'), false); assert.equal(await lancer('2027-01-05T06:05'), true); assert.equal((await lire()).terme, 'Fusion nucléaire'); assert.equal((await lire()).id, 'b');
assert.equal(await lancer('2027-01-05T18:05'), false, 'fixe toute la journée');
assert.equal(await lancer('2027-01-06T06:05'), true); assert.equal((await lire()).terme, 'Gravure', 'jamais répété');
assert.equal(await lancer('2027-01-07T06:05'), false, 'rien de neuf : on garde celui d’hier'); console.log('Mot du jour : tout est bon.');
