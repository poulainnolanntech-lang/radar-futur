// Passe toutes les pages du site dans un vrai navigateur : erreurs, fichiers manquants, éléments qui dépassent, page vide.
//   node robot/essais/controle-site.mjs [adresse] [dossier des captures] [tailles : 360,384,412,1366,1920]
// Code 1 s'il y a un problème. Sert en local (python3 -m http.server dans site/) et sur le vrai site (controle-site.yml).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8811/').replace(/\/?$/, '/'), DOSSIER = process.argv[3] || '', local = /localhost/.test(BASE);
const TAILLES = (process.argv[4] || '360,384,412,1366').split(',').map(Number), HAUTEUR = { 360: 780, 384: 832, 412: 915, 1366: 768, 1920: 1080 };
const ECHELLE = Number(process.env.ECHELLE) || 1, SEULES = (process.env.PAGES || '').split(',').filter(Boolean);   // PAGES=accueil,article : seulement celles-là
if (DOSSIER) mkdirSync(DOSSIER, { recursive: true });
const lire = async f => (await fetch(`${BASE}data/${f}?v=${Date.now()}`)).json();
const [articles, tests, comparatifs, index] = await Promise.all(['articles.json', 'tests.json', 'comparatifs.json', 'catalogue/index.json'].map(lire));
const complet = articles.find(a => a.format === 'complet' && a.galerie?.length && a.videos?.length) || articles[0], breve = articles.find(a => a.format === 'breve') || articles[1];
const tel = index.filter(p => p.categorie === 'smartphone' && p.note).slice(0, 2), avenir = index.find(p => p.aVenir && p.categorie === 'smartphone' && p.image && p.prix) || index.find(p => p.aVenir), sansPrix = index.find(p => p.prix === null && !p.aVenir), groupe = comparatifs.find(c => c.groupe), duo = comparatifs.find(c => !c.groupe);
const E = encodeURIComponent;
const PAGES = { accueil: '', actus: 'actus', tests: 'tests', comparatifs: 'comparatifs', comparateur: 'comparateur', categorie: 'comparateur/smartphone', labo: 'labo', explorer: 'explorer', conseiller: 'conseiller', favoris: 'favoris', carte: 'carte', brief: 'brief', prix: 'prix', suivis: 'suivis', histoire: 'histoire',
  recherche: 'recherche/samsung', rubrique: `rubrique/${complet.rubrique}`, article: `article/${complet.id}`, breve: `article/${breve.id}`, test: `test/${tests.at(-1).id}`,
  ...(groupe ? { groupe: `comparatif/${groupe.id}` } : {}), ...(duo ? { duo: `comparatif/${duo.id}` } : {}), ...(tel[0] ? { produit: `produit/${tel[0].categorie}/${tel[0].id}` } : {}), ...(sansPrix ? { sansprix: `produit/${sansPrix.categorie}/${E(sansPrix.id)}` } : {}),
  ...(tel[1] ? { comparer: `comparer/smartphone/${tel.map(p => E(p.id)).join(',')}` } : {}), ...(avenir ? { avenir: `produit/${avenir.categorie}/${E(avenir.id)}` } : {}), inexistant: 'produit/smartphone/samsung-galaxy-s99-ultra', reglages: '!bouton-reglages', assistant: '!assistant-ouvrir', introuvable: 'article/0000000000' };
const DEPASSE = `() => { const W = innerWidth, o = []; for (const x of document.querySelectorAll('body *')) { if (x.closest('.goutte-menu')) continue;   /* lueur du menu, découpée par clip-path */ const r = x.getBoundingClientRect(); if (r.width && r.height && (r.right > W + 1 || r.left < -1)) { let p = x.parentElement, cache = false; while (p && p !== document.body) { const s = getComputedStyle(p); if (/hidden|clip|auto|scroll/.test(s.overflowX) || s.contain.includes('paint')) { cache = true; break; } p = p.parentElement; } const s = getComputedStyle(x); if (!cache && s.visibility !== 'hidden' && s.opacity !== '0' && !x.closest('.aurore,[hidden],.orbe,#assistant-ouvrir,.gl-scene,.gl-rubs')) o.push((x.tagName + '.' + (x.className.baseVal ?? x.className)).slice(0, 60) + ' ' + Math.round(r.left) + '→' + Math.round(r.right)); } }
  // texte coupé sans points de suspension
  const c = []; for (const x of document.querySelectorAll('main h1,main h2,main h3,main p,main td,main th,main button,main a,main span')) { const s = getComputedStyle(x); if (s.overflowX === 'hidden' && s.textOverflow !== 'ellipsis' && s.webkitLineClamp === 'none' && x.scrollWidth - x.clientWidth < 400 && x.scrollWidth > x.clientWidth + 2 && x.clientWidth > 0 && x.innerText?.trim() && !x.querySelector('img,svg,canvas,video') && !x.matches('.cs-rayon,.ex-porte,[class*=porte],.cache,.x-tuile-accueil,.x-conseil,[href*=conseiller]')) c.push(x.innerText.slice(0, 40)); }
  return { large: document.scrollingElement.scrollWidth > W + 1, o: o.slice(0, 6), c: c.slice(0, 4), h: document.documentElement.scrollHeight, texte: document.querySelector('main').innerText.trim().length, mots: (document.body.innerText.match(/\\b(undefined|NaN|null|\\[object)\\b/g) || []).length }; }`;
const nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const bilan = [];
await Promise.all(TAILLES.flatMap(l => { const noms = Object.keys(PAGES).filter(n => !SEULES.length || SEULES.includes(n)), m = Math.ceil(noms.length / 2); return [[l, noms.slice(0, m)], [l, noms.slice(m)]]; }).map(async ([l, noms]) => {
  const mob = l < 900, ctx = await nav.newContext({ viewport: { width: l, height: HAUTEUR[l] || 800 }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? ECHELLE : 1, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: process.env.THEME || 'dark', serviceWorkers: 'block' });
  await ctx.addInitScript(() => { sessionStorage.setItem('rf-vu', '1'); });
  if (local) await ctx.route('**/*', r => /localhost|^data:|^blob:/.test(r.request().url()) ? r.continue() : r.abort());
  const p = await ctx.newPage(); let err = [];
  p.on('pageerror', e => err.push('ERREUR ' + e.message.slice(0, 160)));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load|404|CORS|429/.test(m.text())) err.push('console ' + m.text().slice(0, 160)); });
  p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(BASE) && !r.url().includes('/lire/0000000000')) err.push(`${r.status()} ${r.url().slice(BASE.length)}`); });
  await p.goto(BASE); await p.waitForFunction(() => !document.querySelector('.demarrage') && document.querySelector('main a[href^="#/article"]'), null, { timeout: 40000 }); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelectorAll('.bienvenue .fermer, #installer-non').forEach(b => b.click()));
  for (const n of noms) {
    const h = PAGES[n];
    if (h[0] === '!') { await p.evaluate(() => { location.hash = '#/actus'; }); await p.waitForTimeout(500); await p.evaluate(id => document.getElementById(id)?.click(), h.slice(1)); }
    else await p.evaluate(x => { location.hash = '#/' + x; }, h);
    await p.waitForTimeout(1500);
    const r = await p.evaluate(`(${DEPASSE})()`);
    if (r.mots) err.push(`${r.mots} valeur(s) « undefined/null » affichée(s)`);
    if (r.large) err.push('la page glisse sur le côté'); if (r.o.length && mob) err.push('dépasse : ' + r.o.join(' ; ')); if (r.c.length) err.push('texte coupé : ' + r.c.join(' ; ')); if (r.texte < 40) err.push('page vide');
    if (DOSSIER) { if (h[0] !== '!') { for (let y = 0; y < Math.min(r.h, 9000); y += 700) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(60); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(250); } await p.screenshot({ path: `${DOSSIER}/${l}-${n}.jpg`, type: 'jpeg', quality: 70, fullPage: h[0] !== '!', ...(h[0] !== '!' ? { clip: { x: 0, y: 0, width: l, height: Math.min(r.h, mob ? 7000 : 5000) } } : {}) }).catch(e => err.push('capture ' + e.message.slice(0, 80))); }
    if (h[0] === '!') await p.reload().then(() => p.waitForTimeout(1500));
    bilan.push({ l, n, h: r.h, err: [...new Set(err)] }); err = [];
  }
  await ctx.close();
}));
// Sur le vrai site : « Quelle version prendre ? » répond-elle, avec des prix sourcés ? (gardé trois jours, donc une seule vraie recherche)
if (!local) for (const f of ['smartphone', 'pc-portable', 'montre'].map(c => index.filter(p => p.categorie === c && p.note && p.prix && !p.aVenir && String(p.sortie) >= String(new Date().getFullYear() - (new Date().getMonth() < 6 ? 1 : 0))).sort((a, b) => b.note - a.note)[0]).filter(Boolean)) {
  const p = await nav.newPage(); await p.goto(BASE);
  const x = await p.evaluate(async f => { try { const r = await fetch(window.RADAR_CONFIG.assistant, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'achat', produit: f.nom, categorie: f.categorie, id: f.id }) }); return await r.json(); } catch (e) { return { erreur: String(e) }; } }, f);
  console.log(`ACHAT ${f.nom} : ${x.erreur || x.versions.map(v => `${v.nom} ${v.prix ?? '?'} € (${v.source?.nom || 'sans source'})`).join(' ; ')}${x.maintenant ? ` | en ce moment ${x.maintenant.prix} € ${x.maintenant.marchand} (${x.maintenant.source.nom})` : ''}${x.sources ? ` | lu : ${x.sources.map(y => y.nom).join(', ')}` : ''}${x.prise ? ` | conseil ${x.prise.version} : ${x.prise.pourquoi}` : ''}${x.moment ? ` | ${x.moment.avis} : ${x.moment.pourquoi}` : ''}${x.choix ? ` | ${x.choix.question} ${x.choix.reponses.map(r => `${r.texte}→${r.version}`).join(', ')}` : ''}`);
  if (x.erreur) {   // que trouve la recherche sans clé, depuis ici ?
    const { dossierAchat } = await import('../../assistant/achat.mjs'), { bingWeb, bingActualites } = await import('../../assistant/enquete.mjs');
    console.log(`  web ${(await bingWeb(`${f.nom} prix`)).length}, actualités ${(await bingActualites(`${f.nom} prix`)).map(y => y.titre).join(' ;; ') || 0}`);
    console.log(`  pages avec prix : ${(await dossierAchat(f.nom)).map(y => `${y.nom} [${y.texte.replace(/\s+/g, ' ').slice(0, 220)}]`).join(' ;; ') || 'aucune'}`);
  }
  await p.close();
}
await nav.close();
const ordre = Object.keys(PAGES); bilan.sort((a, b) => ordre.indexOf(a.n) - ordre.indexOf(b.n) || a.l - b.l);
const texte = bilan.map(b => `${b.err.length ? '!' : ' '} ${String(b.l).padEnd(5)}${b.n.padEnd(12)}${String(b.h).padStart(6)}  ${b.err.join(' | ')}`).join('\n');
console.log(texte); if (DOSSIER) writeFileSync(`${DOSSIER}/bilan.txt`, texte + '\n');
const n = bilan.filter(b => b.err.length).length; console.log(n ? `${n} page(s) à revoir` : 'Tout est bon.'); process.exit(n ? 1 : 0);
