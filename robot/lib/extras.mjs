// Fonctions « en plus » du robot :
//  - le Brief du matin : chaque jour vers 6 h (heure de Paris), l'IA écrit un point de 3 minutes sur les actus
//    importantes des dernières 24 h (lu ensuite à voix haute par robot/voix.py) -> data/brief.json ;
//  - les notifications sur le téléphone : les très grosses annonces sont envoyées par ntfy.sh (gratuit, sans compte),
//    sur un « sujet » privé que l'on suit dans l'application ntfy (Android, iPhone) ou dans le navigateur.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const lire = async (f, def) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return def; } };
const ecrire = (f, d) => writeFile(f, JSON.stringify(d, null, 1));
const SITE = 'https://poulainnolanntech-lang.github.io/radar-futur/';
const heureParis = d => Number(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hour12: false }).format(d));
const jourParis = d => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(d);   // AAAA-MM-JJ
const poids = a => (a.score || 30) + (a.niveau === 'exceptionnel' ? 30 : 0) + (a.nbSources || 1) * 4 + (a.image ? 4 : 0);
const texteCourt = a => `${a.titre}\n${a.chapo || ''}\n${a.resume || ''}\n${(a.corps || []).join(' ').slice(0, 900)}`;

export async function majBrief({ dossier, articles, etat, appeler, journal, maintenant = Date.now() }) {
  const d = new Date(maintenant), jour = jourParis(d);
  const actuel = await lire(join(dossier, 'brief.json'), null);
  if (actuel?.jour === jour || heureParis(d) < 6) return false;
  if (etat.briefEssai === jour + heureParis(d)) return false;   // un essai par heure au plus
  etat.briefEssai = jour + heureParis(d);
  const recents = articles.filter(a => maintenant - Date.parse(a.date) < 26 * 36e5 && a.redaction === 'ia');
  if (recents.length < 3) return false;
  const choisis = [...recents].sort((a, b) => poids(b) - poids(a)).slice(0, 7);
  const r = await appeler('fort', `Tu présentes « Le brief du matin » de Radar Futur, un média high-tech français : un point audio de 3 minutes environ, lu par une voix de synthèse.
Ton chaleureux et vivant, phrases courtes faciles à écouter, sans liste à puces, sans emoji, sans lien, sans abréviation difficile à prononcer.
N'invente rien : utilise seulement les articles fournis. Commence par « Bonjour, voici le brief du matin de Radar Futur » et la date en toutes lettres,
puis 5 à 7 sujets (du plus important au moins important), chacun en 2 à 4 phrases, avec des transitions naturelles, puis une phrase de conclusion.
Réponds en JSON : {"titre":"titre court du jour","intro":"","sujets":[{"id":"id de l'article","titre":"titre court","texte":""}],"conclusion":""}`,
    JSON.stringify({ date: new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d), articles: choisis.map(a => ({ id: a.id, texte: texteCourt(a) })) }), 2600);
  const sujets = (Array.isArray(r?.sujets) ? r.sujets : []).filter(s => s && s.texte && choisis.some(a => a.id === s.id)).slice(0, 8);
  if (sujets.length < 3) { journal.push('Brief du matin : réponse de l’IA incomplète'); return false; }
  const brief = { id: `brief-${jour}`, jour, le: d.toISOString(), titre: String(r.titre || 'Le brief du matin').slice(0, 90), intro: String(r.intro || ''), conclusion: String(r.conclusion || ''),
    sujets: sujets.map(s => { const a = choisis.find(x => x.id === s.id); return { id: s.id, titre: String(s.titre || a.titre).slice(0, 110), texte: String(s.texte), image: a.image?.url || null, rubrique: a.rubrique }; }) };
  await ecrire(join(dossier, 'brief.json'), brief);
  journal.push(`Brief du matin écrit (${brief.sujets.length} sujets)`);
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
