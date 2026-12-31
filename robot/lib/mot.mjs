// Le mot du jour : un seul par jour, choisi le matin par l'IA. Il résume l'actualité high-tech du moment, il est expliqué simplement, il ne revient jamais.
//  data/mot.json : { jour, terme, definition, pourquoi, id, deja: [tous les mots déjà donnés] }
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { paris } from './briefs.mjs';
import { normaliser } from './texte.mjs';

const cle = t => normaliser(String(t || '')).replace(/\s+/g, ' ').trim();
export async function majMot({ dossier, articles, etat, appeler, journal, poids, maintenant = Date.now() }) {
  const { jour, minutes } = paris(new Date(maintenant)), f = join(dossier, 'mot.json');
  if (minutes < 6 * 60) return false;
  const avant = await readFile(f, 'utf8').then(JSON.parse).catch(() => ({}));
  if (avant.jour === jour) return false;
  const essai = `${jour}-${Math.floor(minutes / 60)}`; if (etat.motEssai === essai) return false; etat.motEssai = essai;   // un essai par heure au plus
  const deja = Array.isArray(avant.deja) ? avant.deja : [], connus = new Set(deja.map(cle));
  const recents = articles.filter(a => a.redaction === 'ia' && maintenant - Date.parse(a.date) < 30 * 36e5).sort((a, b) => poids(b) - poids(a)).slice(0, 14);
  if (recents.length < 3) return false;
  const r = await appeler('fort', `Tu choisis « Le mot du jour » de Radar Futur, un média high-tech français. Un seul mot, ou une expression de trois mots au plus, qui résume le mieux l'actualité high-tech du jour : une technologie, une notion, un phénomène important. Il peut être compliqué, puisque le but est de l'expliquer.
Jamais un nom de marque, de produit, de personne, de salon ou de pays. Jamais un mot banal (« innovation », « smartphone », « intelligence artificielle »). Il doit venir d'au moins un des articles fournis.
Déjà donnés, à ne pas reprendre : ${deja.slice(-150).join(', ') || 'aucun'}.
Propose trois mots, du meilleur au moins bon. "definition" : une à deux phrases, comprises par quelqu'un qui n'y connaît rien, sans répéter le mot. "pourquoi" : une phrase courte, pourquoi ce mot aujourd'hui.
Réponds en JSON : {"mots":[{"terme":"","definition":"","pourquoi":"","id":"id de l'article le plus lié"}]}`,
    JSON.stringify(recents.map(a => ({ id: a.id, titre: a.titre, resume: String(a.chapo || a.resume || '').slice(0, 260) }))), 900);
  const m = (Array.isArray(r?.mots) ? r.mots : []).find(x => x?.terme && String(x.terme).split(/\s+/).length <= 4 && String(x.definition || '').length > 30 && !connus.has(cle(x.terme)));
  if (!m) { journal.push('Mot du jour : aucune proposition neuve'); return false; }
  const terme = String(m.terme).trim().slice(0, 50), a = recents.find(x => x.id === m.id);
  await writeFile(f, JSON.stringify({ jour, terme: terme[0].toUpperCase() + terme.slice(1), definition: String(m.definition).slice(0, 320), pourquoi: String(m.pourquoi || '').slice(0, 200), id: a?.id || null, deja: [...deja, terme].slice(-800) }, null, 1));
  journal.push(`Mot du jour : ${terme}`);
  return true;
}
