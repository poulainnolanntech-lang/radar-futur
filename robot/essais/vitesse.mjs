// Temps d'ouverture sur un téléphone en 4G moyenne (9 Mbit/s, 90 ms, processeur 4 fois plus lent), sans mémoire : node robot/essais/vitesse.mjs [adresse]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.argv[2] || 'https://poulainnolanntech-lang.github.io/radar-futur/', lire = f => fetch(BASE + 'data/' + f).then(r => r.json());
const a = (await lire('articles.json')).find(x => x.corps?.length), t = (await lire('tests.json'))[0], arch = (await lire('archives-titres.json').catch(() => [])).at(-1);
const nav = await chromium.launch(), pages = { accueil: ['', '.une-principale h2'], article: [`#/article/${a.id}`, '#texte p[data-i]'], test: [`#/test/${t.id}`, '.fiche-tete h1'], actus: ['#/actus', '.tt-ligne'], produit: ['#/comparateur/smartphone', '.carte-produit h3'], ...(arch && { archive: [`#/article/${arch.id}`, '#texte p[data-i]'] }) };
await Promise.all(Object.entries(pages).map(async ([n, [h, sel]]) => {
  const c = await nav.newContext({ viewport: { width: 384, height: 832 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' }), p = await c.newPage(), s = await c.newCDPSession(p); let octets = 0;
  await c.addInitScript(() => sessionStorage.setItem('rf-vu', '1'));
  await s.send('Network.enable'); s.on('Network.loadingFinished', e => { octets += e.encodedDataLength; });
  await s.send('Network.emulateNetworkConditions', { offline: false, latency: 90, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 }); await s.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t0 = Date.now(); await p.goto(BASE + h, { waitUntil: 'commit' }); await p.waitForSelector(sel, { timeout: 60000 }).catch(() => console.log(n, 'jamais affiché'));
  console.log(`${n.padEnd(9)} ${((Date.now() - t0) / 1000).toFixed(1)} s, ${Math.round(octets / 1024)} Ko reçus`); await c.close();
}));
await nav.close();
