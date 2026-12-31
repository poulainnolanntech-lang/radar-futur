// Fonctions « en plus » du robot :
//  - les trois briefs de la journée (robot/lib/briefs.mjs), lus ensuite à voix haute par robot/voix.py -> data/briefs.json ;
//  - les notifications sur le téléphone : les très grosses annonces sont envoyées par ntfy.sh (gratuit, sans compte),
//    sur un « sujet » privé que l'on suit dans l'application ntfy (Android, iPhone) ou dans le navigateur.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { paris, editionDue, choisir, consigne, ranger } from './briefs.mjs';

const lire = async (f, def) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return def; } };
const ecrire = (f, d) => writeFile(f, JSON.stringify(d, null, 1));
const SITE = 'https://poulainnolanntech-lang.github.io/radar-futur/';
const heureParis = d => Math.floor(paris(d).minutes / 60);
const jourParis = d => paris(d).jour;   // AAAA-MM-JJ
export const poids = a => (a.score || 30) + (a.niveau === 'exceptionnel' ? 30 : 0) + (a.nbSources || 1) * 4 + (a.image ? 4 : 0);
const texteCourt = a => `${a.titre}\n${a.chapo || ''}\n${a.resume || ''}\n${(a.corps || []).join(' ').slice(0, 900)}`;

export async function majBrief({ dossier, articles, etat, appeler, journal, maintenant = Date.now() }) {
  const d = new Date(maintenant), { jour, minutes } = paris(d), edition = editionDue(minutes);
  if (!edition) return false;
  const briefs = await lire(join(dossier, 'briefs.json'), {});
  if (briefs[jour]?.[edition.slot]) return false;
  const essai = `${jour}-${edition.slot}-${Math.floor(minutes / 60)}`;
  if (etat.briefEssai === essai) return false;   // un essai par heure au plus
  etat.briefEssai = essai;
  const choix = choisir({ edition, articles, briefs, maintenant, poids });
  // Trop peu de neuf : on garde l'édition d'avant, et le site affiche son heure.
  if (choix.articles.length < edition.mini) { journal.push(`${edition.titre} : ${choix.articles.length} sujet neuf, on garde l'édition précédente`); return false; }
  const r = await appeler('fort', consigne(edition, choix),
    JSON.stringify({ date: new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d), articles: choix.articles.map(a => ({ id: a.id, texte: texteCourt(a) })) }), choix.court ? 900 : 2600);
  const vus = new Set(), sujets = (Array.isArray(r?.sujets) ? r.sujets : []).filter(s => s && s.texte && choix.articles.some(a => a.id === s.id) && !vus.has(s.id) && vus.add(s.id));
  if (sujets.length < Math.min(edition.mini, choix.articles.length)) { journal.push(`${edition.titre} : réponse de l’IA incomplète`); return false; }
  const brief = { id: `brief-${jour}-${edition.slot}`, jour, slot: edition.slot, edition: edition.titre, le: d.toISOString(), titre: edition.titre, accroche: String(r.titre || '').slice(0, 90), intro: String(r.intro || ''), conclusion: String(r.conclusion || ''),
    sujets: sujets.map(s => { const a = choix.articles.find(x => x.id === s.id); return { id: s.id, titre: String(s.titre || a.titre).slice(0, 110), titreArticle: a.titre, ...(a.sujetWikipedia ? { page: a.sujetWikipedia } : {}), texte: String(s.texte), image: a.image?.url || null, rubrique: a.rubrique }; }) };
  await ecrire(join(dossier, 'briefs.json'), ranger(briefs, jour, edition.slot, brief));
  await ecrire(join(dossier, 'brief.json'), brief);
  journal.push(`${edition.titre} écrit (${brief.sujets.length} sujets)`);
  return true;
}

// Notifications : les articles « majeurs » (et pas plus de maxParJour par jour), jamais deux fois le même.
async function noterAlerte(dossier, a) {
  const f = join(dossier, 'alertes.json'), l = await readFile(f, 'utf8').then(JSON.parse).catch(() => []);
  if (!l.some(x => x.id === a.id)) await ecrire(f, [a, ...l].slice(0, 20));
}
export async function notifier({ articles, etat, reglages, journal, dossier, maintenant = Date.now() }) {
  const sujet = reglages.notifications?.sujet;
  if (!sujet || reglages.notifications?.actives === false) return 0;
  const jour = jourParis(new Date(maintenant));
  etat.notifs = etat.notifs?.jour === jour ? etat.notifs : { jour, n: 0, deja: etat.notifs?.deja || [] };
  const h = heureParis(new Date(maintenant));
  if (h < 7 || h >= 22) return 0;   // pas la nuit
  const max = reglages.notifications?.maxParJour ?? 5;
  const candidats = articles.filter(a => a.niveau === 'exceptionnel' && a.redaction === 'ia' && maintenant - Date.parse(a.date) < 6 * 36e5 && !etat.notifs.deja.includes(a.id))
    .sort((a, b) => poids(b) - poids(a));
  let n = 0;
  for (const a of candidats) {
    if (etat.notifs.n >= max) break;
    const image = a.image?.url ? (/^https:/.test(a.image.url) ? `https://wsrv.nl/?url=${encodeURIComponent(a.image.url)}&w=800&output=jpg` : SITE + a.image.url) : '';
    // Notifications de l'application installée : le service « alertes » vient lire ce fichier.
    if (dossier) await noterAlerte(dossier, { id: a.id, titre: a.titre, resume: String(a.chapo || a.resume || '').slice(0, 300), le: new Date(maintenant).toISOString() }).catch(e => journal.push(`Alertes : ${e.message}`));
    try {
      // publication en JSON (accents et emojis sans souci), documentation ntfy « Publish as JSON »
      const rep = await fetch('https://ntfy.sh/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: sujet, title: a.titre.slice(0, 120), message: String(a.chapo || a.resume || '').slice(0, 300), click: `${SITE}#/article/${encodeURIComponent(a.id)}`, tags: ['zap'], priority: 4, icon: `${SITE}icones/icone-192.png`, ...(image ? { attach: image } : {}) }),
        signal: AbortSignal.timeout(10000)
      });
      if (!rep.ok) throw new Error(`ntfy ${rep.status}`);
      etat.notifs.deja = [...etat.notifs.deja, a.id].slice(-300); etat.notifs.n++; n++;
    } catch (e) { journal.push(`Notification : ${e.message}`); break; }
  }
  return n;
}
