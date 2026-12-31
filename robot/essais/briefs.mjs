// Essai des trois briefs, sans IA ni réseau : node robot/essais/briefs.mjs
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { majBrief } from '../lib/extras.mjs';
import { paris, editionDue, heureDite } from '../lib/briefs.mjs';

const t = s => Date.parse(`2027-01-05T${s}:00+01:00`);
assert.deepEqual(paris(new Date(t('00:01'))), { jour: '2027-01-05', minutes: 1 });
assert.equal(editionDue(1), null); assert.equal(editionDue(5 * 60 + 59), null);
assert.equal(editionDue(6 * 60).slot, 'morning'); assert.equal(editionDue(12 * 60 + 30).slot, 'noon'); assert.equal(editionDue(18 * 60), null); assert.equal(editionDue(19 * 60).slot, 'evening');
assert.equal(heureDite(new Date(t('19:03')).toISOString()), '19 h 03');

const dossier = await mkdtemp(join(tmpdir(), 'briefs-')), etat = {}, journal = [];
const art = (id, titre, quand, plus = {}) => ({ id, titre, date: new Date(t(quand)).toISOString(), redaction: 'ia', score: 50, corps: ['…'], rubrique: 'ia', ...plus });
let demandes = 0;
const appeler = async (_, consigne, texte) => { demandes++; const { articles } = JSON.parse(texte); return { titre: 'x', intro: consigne.slice(0, 60), sujets: articles.map(a => ({ id: a.id, titre: a.texte.split('\n')[0], texte: 'Texte.' })), conclusion: 'Fin.' }; };
const lancer = (quand, articles) => majBrief({ dossier, articles, etat, appeler, journal, maintenant: t(quand) });
const lire = async f => JSON.parse(await readFile(join(dossier, f), 'utf8'));

const matin = [art('a', 'Samsung présente un écran pliable en trois', '05:10'), art('b', 'La fusée Ariane décolle avec un satellite météo', '04:00'), art('c', 'Une batterie au sodium entre en production en Suède', '03:00')];
assert.equal(await lancer('00:01', matin), false, 'rien à minuit');
assert.equal(await lancer('06:02', matin), true); assert.equal((await lire('brief.json')).slot, 'morning');
assert.equal(await lancer('06:20', matin), false, 'une seule fois');
// Midi : un doublon par identifiant, un par titre proche, un vrai nouveau -> mini-flash d'un sujet
const midi = [...matin, art('d', 'Écran pliable en trois : Samsung présente son modèle', '10:00'), art('e', 'Une faille touche des millions de routeurs', '11:00')];
assert.equal(await lancer('12:10', midi), false, 'pas avant midi et demi');
assert.equal(await lancer('12:31', midi), true);
let b = await lire('briefs.json'); assert.deepEqual(b['2027-01-05'].noon.sujets.map(s => s.id), ['e']); assert.match(b['2027-01-05'].noon.intro, /flash de midi/);
// Soir : seulement ce qui n'a pas encore été raconté
const soir = [...midi, art('f', 'Un robot chirurgien opère à distance', '16:00'), art('g', 'Les routeurs touchés par une faille : des millions concernés', '17:00')];
assert.equal(await lancer('18:00', soir), false, 'rien entre 17 h et 19 h');
assert.equal(await lancer('19:01', soir), true); b = await lire('briefs.json');
assert.deepEqual(b['2027-01-05'].evening.sujets.map(s => s.id), ['f']); assert.equal((await lire('brief.json')).id, 'brief-2027-01-05-evening');
// Le lendemain à midi sans rien de neuf : l'IA n'est pas dérangée, l'édition d'avant reste
const n = demandes; assert.equal(await majBrief({ dossier, articles: soir, etat, appeler, journal, maintenant: t('12:31') + 864e5 }), false); assert.equal(demandes, n); assert.equal((await lire('brief.json')).slot, 'evening');
console.log('Briefs : tout est bon.'); console.log(journal.join('\n'));
