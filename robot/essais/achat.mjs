// Essai : node robot/essais/achat.mjs — les prix montrés sont écrits dans les pages, et l'avis « fait pour vous » tient debout.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prixEcrit, nettoyerAchat, passagesPrix } from '../../assistant/achat.mjs';
assert(prixEcrit(1469, 'Le modèle 256 Go est à 1 469 € chez Samsung')); assert(prixEcrit(1469, 'dès 1.469,00€')); assert(prixEcrit(24.99, 'à 24,99 €')); assert(prixEcrit(999, '€999'));
assert(!prixEcrit(469, 'à 1 469 €')); assert(!prixEcrit(1469, 'à 14 690 €')); assert(!prixEcrit(24.99, 'à 24 €')); assert(!prixEcrit(1469, '1469 mAh')); assert(!prixEcrit(256, '256 Go à 999 €'));
assert.equal(passagesPrix('Le Galaxy S26 Ultra 256 Go est vendu 1 469 € et le modèle 512 Go coûte 1 669 € chez Samsung. ' + 'x '.repeat(200)).includes('1669 €'), true); assert(passagesPrix('mot '.repeat(300) + 'version 1 To à 1 969 €').includes('1 To'));
const s = [{ nom: 'a.fr', titre: 'A', url: 'https://a.fr/x', texte: '', tout: '256 Go : 1 469 €. 512 Go : 1 669 €. 41 € par mois.' }, { nom: 'b.fr', titre: 'B', url: 'https://b.fr/x', date: new Date().toISOString().slice(0, 10), texte: '', tout: 'En promo à 1 199,90 € chez Boulanger' }];
const x = nettoyerAchat({ versions: [{ nom: '512 Go', prix: 1669, page: 1, pour: 'filmer' }, { nom: '256 Go', prix: '1 469', page: 0 }, { nom: '1 To', prix: 1999, page: 0 }, { nom: '256 go', prix: 1 }], choix: { question: 'Vous filmez ?', reponses: [{ texte: 'Oui', version: 0 }, { texte: 'Non', version: 1 }] }, prise: { version: 1, pourquoi: 'suffit' }, maintenant: { prix: 1199.9, marchand: 'Boulanger', page: 0 }, moment: { avis: 'acheter', pourquoi: 'promo' } }, s, 1469);
assert.deepEqual(x.versions.map(v => [v.nom, v.prix, v.source?.nom]), [['256 Go', 1469, 'a.fr'], ['512 Go', 1669, 'a.fr'], ['1 To', null, undefined]]);
assert.deepEqual(x.choix.reponses.map(r => r.version), [1, 0]); assert.equal(x.prise.version, 0); assert.equal(x.maintenant.source.nom, 'b.fr'); assert.equal(nettoyerAchat({ maintenant: { prix: 1469, page: 0 } }, s, 1469).maintenant, null, 'une page sans date qui n’est pas un marchand ne dit rien du prix d’aujourd’hui');
assert.equal(nettoyerAchat({ versions: [{ nom: 'x', prix: 41 }] }, s, 1469).versions[0].prix, null, 'une mensualité ne passe pas');
globalThis.window = globalThis; (0, eval)(readFileSync('site/js/achat.js', 'utf8'));
const cats = JSON.parse(readFileSync('site/data/categories.json')); let n = 0; const compte = {};
for (const c of Object.values(cats)) {
  let fiches; try { fiches = JSON.parse(readFileSync(`site/data/catalogue/${c.id}.json`)); fiches = fiches.fiches || fiches; } catch { continue; }
  for (const f of fiches) for (const [choix, budget] of [[[], 0], [[c.criteres[0].cle], 0], [c.criteres.slice(0, 2).map(k => k.cle), (f.specs?.prix || 500) * 0.6]]) {
    const a = RFAchat.juger(f, c, fiches, choix, budget, null); n++; compte[a.etat] = (compte[a.etat] || 0) + 1;
    assert(a.titre && Array.isArray(a.raisons)); if (a.mieux) { assert(a.mieux.f.id !== f.id); if (budget) assert(a.mieux.f.specs.prix <= budget); }
    assert(!/undefined|NaN|null/.test(JSON.stringify([a.titre, a.phrase, a.raisons])), JSON.stringify([f.nom, a.titre, a.phrase, a.raisons]));
  }
}
console.log(`${n} avis calculés`, compte);
