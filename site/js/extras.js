/* Radar Futur — les fonctions « en plus » :
   · Stories : les actus du jour en plein écran, une photo et une phrase, on touche ou on glisse pour passer ;
   · Brief du matin (façon « Now Brief ») : bonjour, date, météo, point audio lu par la voix du site, actus clés, vos suivis ;
   · Suivi de produits : « Suivre » un produit, puis ses nouvelles actus arrivent dans « Vos suivis » (et une notification si l'appli est ouverte) ;
   · Le mot tech du jour ;
   · Notifications de l'application, même fermée (service « alertes ») ;
   · Dictée vocale pour poser sa question à l'assistant. */
(function () {
  'use strict';
  const R = () => window.RF;
  const jour = (d = new Date()) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(d);
  const lireJSON = async f => { try { const r = await fetch(`${f}?v=${Date.now() / 6e4 | 0}`); return r.ok ? await r.json() : null; } catch { return null; } };
  const donnees = { brief: null, briefs: [], chargees: false };
  const charger = async () => { if (donnees.chargees) return; donnees.chargees = true; const [j, seul, mot] = await Promise.all([lireJSON('data/briefs.json'), lireJSON('data/brief.json'), lireJSON('data/mot.json')]); donnees.mot = mot?.terme ? mot : null; const vus = new Set();
    // Trois éditions par jour : la dernière parue est celle qu'on montre, les autres du même jour restent à portée
    donnees.briefs = [...Object.values(j || {}).flatMap(x => Object.values(x || {})), seul].filter(b => Array.isArray(b?.sujets) && b.sujets.length && !vus.has(b.id) && vus.add(b.id)).sort((x, y) => String(y.le).localeCompare(String(x.le)));
    donnees.brief = donnees.briefs[0] || null; };
  const COURTS = { morning: 'Matin', noon: 'Midi', evening: 'Soir' };
  const nomEdition = b => b.edition || 'Le brief du matin';
  const heureEdition = b => { const d = new Date(b.le); return isNaN(d) ? '' : new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).format(d).replace(':', 'h').replace(/^0(?=\d)/, ''); };
  const memeJour = b => donnees.briefs.filter(x => x.jour === b.jour && x.slot).reverse();
  const age = a => (Date.now() - Date.parse(a.date)) / 36e5;
  // Le brief est écrit pour la voix (« le vingt-quatre décembre », « Gemini quatre ») : à l'écran, les nombres redeviennent des chiffres
  const NB = { zéro: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100, mille: 1000 };
  const RE_NB = new RegExp(`(?<![\\p{L}\\d-])((?:${Object.keys(NB).join('|')})(?:(?:-et-|[ -]et[ -]|[ -])(?:${Object.keys(NB).join('|')}))*)(?![\\p{L}-])`, 'giu');
  const MOIS = 'janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre', RE_ENTRE = new RegExp(`^ (?:au|et le) \\p{L}+(?:-\\p{L}+)* (?:${MOIS})`, 'u'), RE_PREMIER = new RegExp(`(?<!\\p{L})premier (?=${MOIS})`, 'gu');   // « du six au neuf janvier », « le premier janvier »
  function enChiffres(s) {
    return String(s || '').replace(RE_PREMIER, '1er ').replace(RE_NB, (t, _g, i, tout) => {
      let total = 0, n = 0;
      for (const m of t.toLowerCase().split(/[ -]+/)) { const v = NB[m]; if (v === undefined) continue; if (v === 1000) { total += (n || 1) * 1000; n = 0; } else if (v === 100) n = (n || 1) * 100; else if (v === 20 && n % 100 === 4) n += 76; else n += v; }
      total += n;
      const avant = tout.slice(0, i), apres = tout.slice(i + t.length);
      // un petit nombre reste en lettres dans une phrase (« trois entreprises »), sauf après un nom de produit ou devant une unité
      if (total === 1) return t;
      if (total < 17 && !/\p{Lu}[\p{L}\d]*[ -]$/u.test(avant.replace(/(^|[.!?] )\p{Lu}\p{L}*[ ]$/u, '')) && !/^ (?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|heures?|euros?|dollars?|pour cent|millions?|milliards?|kilom|mètres?|pouces|gigaoctets|virgule)/.test(apres) && !RE_ENTRE.test(apres)) return t;
      return total >= 10000 ? total.toLocaleString('fr-FR') : String(total);
    }).replace(/(\d) virgule (\d)/g, '$1,$2').replace(/(\d) pour (?:cent|100)(?!\d)/g, '$1 %').replace(/(\d) (?:euros)/g, '$1 €');
  }
  const poids = a => (a.score || 30) + (a.niveau === 'exceptionnel' ? 30 : 0) + (a.nbSources || 1) * 4 + (a.image ? 8 : 0) - age(a) * .8;
  const sansAccents = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  /* =================== Suivi de produits =================== */
  const suivis = {
    liste() { return R().memoire.lire('suivis', []); },
    a(id) { return this.liste().some(x => x.id === id); },
    basculer(nom, cat, id) {
      const l = this.liste(), i = l.findIndex(x => x.id === id);
      if (i >= 0) l.splice(i, 1); else l.unshift({ id, nom, cat, depuis: new Date().toISOString() });
      R().memoire.ecrire('suivis', l.slice(0, 40));
      R().toast(i >= 0 ? `Vous ne suivez plus ${nom}` : `Vous suivez ${nom} : ses nouvelles actus arriveront dans « Vos suivis »`);
      if (i < 0 && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
      return i < 0;
    },
    // un article parle du produit si les mots distinctifs du nom (sauf la marque) sont tous dans le titre ou les produits cités
    articles(p) {
      const m = sansAccents(p.nom).replace(/[^a-z0-9+ ]+/g, ' ').split(/\s+/).filter(x => x.length > 1);
      const cles = m.length > 1 ? m.slice(1) : m;
      return R().etat.articles.filter(a => {
        const t = sansAccents(`${a.titre} ${(a.produitsCites || []).map(x => x.nom).join(' ')}`).replace(/[^a-z0-9+ ]+/g, ' ');
        const mots = new Set(t.split(/\s+/));
        return cles.every(c => mots.has(c));
      });
    },
    nouveautes() {
      const vus = R().memoire.lire('suivis-vus', {});
      return this.liste().map(p => { const l = this.articles(p); return { p, l, nouveaux: l.filter(a => !vus[a.id] && Date.parse(a.date) > Date.parse(p.depuis) - 3 * 864e5) }; });
    }
  };
  function boutonSuivre(nom, cat, id) {
    const oui = suivis.a(id);
    return `<button type="button" class="bouton suivre${oui ? ' actif' : ''}" data-suivre="${R().esc(id)}" data-nom="${R().esc(nom)}" data-cat="${R().esc(cat || '')}" aria-pressed="${oui}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>${oui ? 'Suivi' : 'Suivre'}</button>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-suivre]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const oui = suivis.basculer(b.dataset.nom, b.dataset.cat, b.dataset.suivre);
    document.querySelectorAll(`[data-suivre="${CSS.escape(b.dataset.suivre)}"]`).forEach(x => { x.classList.toggle('actif', oui); x.setAttribute('aria-pressed', String(oui)); x.lastChild.textContent = oui ? 'Suivi' : 'Suivre'; });
  });
  function blocSuivis(z) {
    if (!z) return;
    const n = suivis.nouveautes(); if (!n.length) { z.innerHTML = ''; return; }
    const { esc, lienArticle, dateRelative } = R();
    const total = n.reduce((s, x) => s + x.nouveaux.length, 0);
    z.innerHTML = `<section class="section x-suivis"><div class="tete-section"><h2>Vos suivis${total ? ` <span class="pastille">${total}</span>` : ''}</h2><a class="lien-fleche" href="#/suivis">Tout voir</a></div>
      <div class="rangee">${n.map(({ p, l, nouveaux }) => `<a class="x-suivi" href="${l[0] ? lienArticle(l[0]) : `#/produit/${esc(p.cat)}/${esc(p.id)}`}"><b>${esc(p.nom)}</b>${nouveaux.length ? `<span class="pastille">${nouveaux.length} nouveau${nouveaux.length > 1 ? 'x' : ''}</span>` : ''}<small>${l[0] ? `${esc(l[0].titre)} · ${dateRelative(l[0].date)}` : 'Pas encore d’actu depuis que vous le suivez'}</small></a>`).join('')}</div></section>`;
  }
  // nouvelle actu d'un produit suivi pendant que le site est ouvert : notification de l'appareil
  let dejaSignales = new Set();
  function surveiller() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    for (const { p, nouveaux } of suivis.nouveautes()) for (const a of nouveaux) {
      if (dejaSignales.has(a.id) || age(a) > 6) continue; dejaSignales.add(a.id);
      try { const n = new Notification(`Du nouveau sur ${p.nom}`, { body: a.titre, icon: 'icones/icone-192.png', tag: a.id }); n.onclick = () => { focus(); location.hash = R().lienArticle(a); }; } catch { /* navigateur sans notification directe */ }
    }
  }

  /* =================== Stories =================== */
  function groupesStories() {
    const recents = R().etat.articles.filter(a => age(a) < 36 && a.image?.url);
    const pool = recents.length >= 5 ? recents : R().etat.articles.filter(a => a.image?.url).slice(0, 30);
    // un article n'est montré qu'une fois : ce qui est « À la une » ne revient pas dans sa rubrique, et deux articles sur la même histoire (ou la même photo) non plus
    const classes = [...pool].sort((x, y) => poids(y) - poids(x)), pris = [], sac = a => new Set(sansAccents(a.titre).split(/[^a-z0-9]+/).filter(m => m.length > 3));
    const inedit = a => { const m = sac(a); if (pris.some(p => { if (p.u === a.image.url) return true; let n = 0; for (const x of m) if (p.m.has(x)) n++; return n >= 3 && n / Math.min(m.size, p.m.size) >= .5; })) return false; pris.push({ m, u: a.image.url }); return true; };
    const une = []; for (const a of classes) { if (une.length >= 6) break; if (inedit(a)) une.push(a); }
    const parRub = new Map(), deja = new Set(une.map(a => a.id));
    for (const a of classes) { if (deja.has(a.id)) continue; const l = parRub.get(a.rubrique) || []; if (l.length >= 5 || !inedit(a)) continue; l.push(a); parRub.set(a.rubrique, l); }
    const groupes = [...parRub.entries()].map(([rub, l]) => ({ rub, nom: R().rubrique(rub).court, articles: l }));
    return une.length ? [{ rub: 'une', nom: 'À la une', articles: une }, ...groupes] : groupes;
  }
  function bulles(z) {
    if (!z) return;
    const g = groupesStories(); if (g.length < 2) { z.innerHTML = ''; return; }
    const vues = R().memoire.lire('stories-vues', {}), { esc } = R();
    const montrees = new Set(), vignetteDe = x => { const a = x.articles.find(b => !montrees.has(b.image.url) && !b.image.texte) || x.articles.find(b => !montrees.has(b.image.url)) || x.articles[0]; montrees.add(a.image.url); return a.image.url; };
    z.innerHTML = `<div class="x-bulles" role="list" aria-label="Stories du jour">${g.map((x, i) => {
      const toutVu = x.articles.every(a => vues[a.id]);
      return `<button type="button" role="listitem" class="x-bulle${toutVu ? ' vue' : ''}" data-groupe="${i}" data-rub="${esc(x.rub)}"><span class="x-anneau">${R().imgPhoto(vignetteDe(x), 160, 'loading="lazy"')}</span><small>${esc(x.nom)}</small></button>`;
    }).join('')}</div>`;
    z.querySelector('.x-bulles').addEventListener('click', e => { const b = e.target.closest('[data-groupe]'); if (b) ouvrirStories(g, +b.dataset.groupe); });
  }
  /* Les photos tournent derrière une plaque de verre qui, elle, ne bouge jamais : seuls les mots glissent dedans. Au téléphone les photos sont les faces d'un cube
     que le doigt fait tourner ; à l'ordinateur, une rangée en perspective. Tout est placé à partir d'une seule valeur, « pos » : le geste, l'élan et le ressort s'enchaînent sans rupture. */
  function ouvrirStories(groupes, gi, ai = 0, origine = null) {
    const { esc, lienArticle, photo, mouvementReduit } = R(), calme = mouvementReduit(), DUREE = 6500, COURBE = 'cubic-bezier(.22, .9, .3, 1)', cube = innerWidth < 600;
    const vues = R().memoire.lire('stories-vues', {}), rang = groupes.map(g => Math.max(0, g.articles.findIndex(a => !vues[a.id]))); rang[gi] = ai || rang[gi];
    const fond = document.createElement('div'); fond.className = 'x-stories'; fond.setAttribute('role', 'dialog'); fond.setAttribute('aria-modal', 'true'); fond.setAttribute('aria-label', 'Stories');
    fond.innerHTML = `<div class="x-nuit"></div><div class="x-scene"><div class="x-faces"></div><div class="x-plaque" aria-hidden="true"></div>
      <button type="button" class="x-zone x-prec" aria-label="Précédente"></button><button type="button" class="x-zone x-suiv" aria-label="Suivante"></button>
      <button type="button" class="icone-bouton x-fermer" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
    const scene = fond.querySelector('.x-scene'), nuit = fond.querySelector('.x-nuit'), faces = fond.querySelector('.x-faces'), cartes = new Map();
    let temps = null, pause = false, ferme = false, glisse = false, pos = gi, vit = 0, but = gi, boucle = 0, avant = 0;
    const pret = u => { const i = new Image(); i.referrerPolicy = 'no-referrer'; i.src = u; return (i.decode ? i.decode() : Promise.resolve()).then(() => i, () => i); };
    const grande = a => photo(a.image.url, 1100), mini = a => photo(a.image.url, 40);
    fond.querySelector('.x-fermer').onclick = () => fermer(); fond.querySelector('.x-prec').onclick = () => aller(-1); fond.querySelector('.x-suiv').onclick = () => aller(1);
    function carte(k) {
      if (k < 0 || k >= groupes.length) return null; if (cartes.has(k)) return cartes.get(k);
      const g = groupes[k], f = document.createElement('div'), t = document.createElement('div'); f.className = 'x-face'; t.className = 'x-legende';
      f.innerHTML = '<div class="x-story-fonds"></div><div class="x-story-images"></div><i class="x-ombre"></i>';
      t.innerHTML = `<div class="x-barres">${g.articles.map(() => '<i><b></b></i>').join('')}</div><div class="x-story-tete"><span class="rub">${esc(g.nom)}</span><small></small></div><div class="x-story-texte"><div class="x-story-mots"></div><a class="bouton plein">Lire l’article</a></div>`;
      t.querySelector('.bouton').onclick = () => fermer(); faces.appendChild(f); scene.appendChild(t);
      const c = { f, t, images: f.querySelector('.x-story-images'), fonds: f.querySelector('.x-story-fonds'), ombre: f.querySelector('.x-ombre'), mots: t.querySelector('.x-story-mots'), texte: t.querySelector('.x-story-texte') }; cartes.set(k, c); remplir(k); return c;
    }
    // change l'image et les mots d'une face. sens : la nouvelle photo se découvre comme un volet, l'ancienne recule derrière elle
    function remplir(k, sens = 0) {
      const c = cartes.get(k), g = groupes[k], a = g.articles[rang[k]], jeton = c.jeton = {}, anime = sens && !calme; c.f.dataset.rub = c.t.dataset.rub = a.rubrique;
      c.t.querySelector('.rub').dataset.rub = a.rubrique; c.t.querySelector('.x-story-tete small').textContent = R().dateRelative(a.date); c.t.querySelector('.bouton').href = lienArticle(a);
      c.t.querySelectorAll('.x-barres b').forEach((b, n) => { b.style.transform = n < rang[k] ? 'scaleX(1)' : 'scaleX(0)'; });
      const mots = document.createElement('div'); mots.innerHTML = `<h2>${esc(a.titre)}</h2><p>${esc(a.chapo || a.resume || '')}</p>`;
      for (const v of [...c.mots.children]) { if (!anime || v.dataset.part) { v.remove(); continue; } v.dataset.part = 1; v.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate3d(${-sens * 26}px, 0, 0)` }], { duration: 150, easing: 'ease-in', fill: 'forwards' }).onfinish = () => v.remove(); }
      c.mots.appendChild(mots); if (anime) [...mots.children].forEach((x, n) => x.animate([{ opacity: 0, transform: `translate3d(${sens * 46}px, 0, 0)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 90 + n * 70, easing: COURBE, fill: 'backwards' }));
      pret(mini(a)).then(i => { if (c.jeton !== jeton || !i.naturalWidth) return; i.className = 'x-story-fond'; i.alt = ''; const v = [...c.fonds.children]; c.fonds.appendChild(i); if (!v.length || calme) return v.forEach(x => x.remove()); i.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 }).onfinish = () => v.forEach(x => x.remove()); });
      pret(grande(a)).then(i => {
        if (c.jeton !== jeton || !i.naturalWidth) return; i.className = 'x-story-img'; i.alt = ''; const v = [...c.images.children], n = document.createElement('div'); n.className = 'x-vue'; n.appendChild(i); c.images.appendChild(n);
        if (!v.length || calme) return v.forEach(x => x.remove());
        if (!sens) { n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 }).onfinish = () => v.forEach(x => x.remove()); return; }
        const o = { duration: 520, easing: 'cubic-bezier(.3, .85, .25, 1)' }; n.animate([{ transform: `translate3d(${sens * 100}%, 0, 0)` }, { transform: 'none' }], o).onfinish = () => v.forEach(x => x.remove());
        i.animate([{ transform: `translate3d(${-sens * 70}%, 0, 0) scale(1.12)` }, { transform: 'scale(1.12)' }], o); v.forEach(x => x.animate([{ transform: 'none', opacity: 1 }, { transform: `translate3d(${-sens * 26}%, 0, 0)`, opacity: .35 }], { ...o, fill: 'forwards' }));
      });
      const suite = g.articles[rang[k] + 1]; if (suite) { pret(grande(suite)); pret(mini(suite)); }
    }
    function placer() {
      for (const [k, c] of cartes) {
        const p = k - pos, m = Math.abs(p), loin = m >= (cube ? .999 : 1.6); c.f.style.visibility = loin ? 'hidden' : ''; c.t.style.visibility = m >= .6 ? 'hidden' : ''; if (loin) continue;
        if (cube) { c.f.style.transformOrigin = p < 0 ? '100% 50%' : '0 50%'; c.f.style.transform = `translate3d(${p * 100}%, 0, 0) rotateY(${p * 74}deg)`; c.images.style.transform = `translate3d(${-p * 14}%, 0, 0)`; }
        else { c.f.style.zIndex = m < .5 ? 2 : 1; c.f.style.transform = `translate3d(${p * 88}%, 0, 0) rotateY(${-Math.max(-1, Math.min(1, p)) * 34}deg) scale(${1 - Math.min(1, m) * .16})`; }
        c.ombre.style.opacity = Math.min(1, m) * (cube ? .72 : .5); c.t.style.opacity = Math.max(0, 1 - m * 2.1); c.t.style.transform = `translate3d(${p * 46}%, 0, 0)`;
      }
    }
    // un ressort sans rebond, qui part à la vitesse du doigt et qu'un nouveau geste reprend en route
    function courir() {
      if (boucle) return; avant = 0;
      const image = t => {
        boucle = 0; if (ferme || d) return; const dt = Math.min(.034, avant ? (t - avant) / 1000 : 1 / 60); avant = t;
        for (let i = 0; i < 4; i++) { const h = dt / 4; vit += ((but - pos) * 170 - vit * 25) * h; pos += vit * h; }
        if (Math.abs(but - pos) < .0015 && Math.abs(vit) < .02) { pos = but; vit = 0; placer(); return lancer(); } placer(); boucle = requestAnimationFrame(image);
      }; boucle = requestAnimationFrame(image);
    }
    const lancer = () => {
      temps?.cancel(); const g = groupes[gi], a = g.articles[rang[gi]], b = cartes.get(gi).t.querySelectorAll('.x-barres b')[rang[gi]];
      vues[a.id] = 1; R().memoire.ecrire('stories-vues', Object.fromEntries(Object.entries(vues).slice(-400)));
      temps = b.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: DUREE, fill: 'forwards' }); if (pause) temps.pause(); temps.onfinish = () => aller(1);
      requestAnimationFrame(() => { if (ferme) return; carte(gi + 1); carte(gi - 1); for (const [k, c] of cartes) if (Math.abs(k - gi) > 1) { c.f.remove(); c.t.remove(); cartes.delete(k); } if (!boucle) placer(); });
    };
    function rubrique(vers, elan = null) {   // la face voisine arrive, à la vitesse du doigt
      if (vers >= groupes.length) return fermer(); vers = Math.max(0, vers); gi = but = vers; carte(gi); temps?.cancel(); if (elan !== null) vit = elan; if (calme) { pos = but; vit = 0; placer(); return lancer(); } courir();
    }
    function aller(s) {
      if (ferme) return; const n = rang[gi] + s;
      if (n >= 0 && n < groupes[gi].articles.length) { rang[gi] = n; remplir(gi, s); lancer(); return; }
      if (s > 0) { if (gi + 1 >= groupes.length) return fermer(); if (rang[gi + 1]) { rang[gi + 1] = 0; if (cartes.has(gi + 1)) remplir(gi + 1); } rubrique(gi + 1, vit + 1.6); } else if (gi > 0) rubrique(gi - 1, vit - 1.6); else { rang[gi] = 0; lancer(); }
    }
    // la story sort de sa bulle et y retourne
    const bulle = () => { const b = document.querySelector(`.x-bulle[data-groupe="${gi}"] .x-anneau`)?.getBoundingClientRect(); return b && b.width && b.left > -b.width && b.left < innerWidth && b.bottom > 0 && b.top < innerHeight ? b : null; };
    const petite = b => { const s = scene.getBoundingClientRect(), L = scene.offsetWidth, H = scene.offsetHeight, e = b.width / L; return { transform: `translate3d(${b.left + b.width / 2 - innerWidth / 2}px, ${b.top + b.height / 2 - (innerHeight / 2 - H / 2 + H * .34 * e + (H - H * e) / 2)}px, 0) scale(${e})`, clipPath: `circle(${L / 2}px at 50% 34%)`, opacity: 1 }; };
    const pleine = () => ({ transform: 'none', clipPath: `circle(${Math.hypot(scene.offsetWidth, scene.offsetHeight)}px at 50% 34%)`, opacity: 1 });
    function fermer() {
      if (ferme) return; ferme = true; temps?.cancel(); cancelAnimationFrame(boucle); removeEventListener('hashchange', partir); removeEventListener('keydown', clavier); removeEventListener('resize', placer); document.body.classList.remove('x-sans-defilement');
      const fini = () => { fond.remove(); bulles(document.getElementById('x-stories')); }; if (calme) return fini();
      const b = bulle(), t0 = scene.style.transform || 'none'; nuit.animate([{ opacity: getComputedStyle(nuit).opacity }, { opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' }); fond.classList.add('x-part');
      scene.animate(b ? [{ ...pleine(), clipPath: `circle(${scene.offsetHeight * .72}px at 50% 34%)`, transform: t0 }, petite(b)] : [{ transform: t0, opacity: 1 }, { transform: `translate3d(0, 120px, 0) scale(.88)`, opacity: 0 }], { duration: b ? 360 : 240, easing: b ? 'cubic-bezier(.5, .05, .2, 1)' : 'ease-in', fill: 'forwards' }).onfinish = fini;
    }
    const partir = () => fermer(), clavier = e => { if (e.key === 'Escape') fermer(); if (e.key === 'ArrowRight') aller(1); if (e.key === 'ArrowLeft') aller(-1); };
    addEventListener('keydown', clavier); addEventListener('hashchange', partir, { once: true }); addEventListener('resize', placer);   // changer de page (ou « retour ») ferme les stories
    // appui long : pause ; glisser de côté : rubrique voisine ; glisser vers le bas : fermer. La photo suit toujours le doigt.
    let d = null, appui = 0;
    fond.addEventListener('pointerdown', e => {
      if (ferme || d) return; d = { id: e.pointerId, x: e.clientX, y: e.clientY, pos, bouge: !!boucle, sens: '', px: e.clientX, py: e.clientY, t: performance.now(), v: 0 }; glisse = false; cancelAnimationFrame(boucle); boucle = 0;
      appui = setTimeout(() => { pause = true; temps?.pause(); fond.classList.add('x-pause'); }, 220);
    });
    fond.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y, t = performance.now();
      if (!d.sens) { if (Math.hypot(dx, dy) < 9) return; d.sens = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; d.x0 = dx; d.y0 = dy; glisse = true; clearTimeout(appui); temps?.pause(); try { fond.setPointerCapture(d.id); } catch { /* déjà parti */ } }
      const dt = Math.max(4, t - d.t); d.v = d.v * .55 + ((d.sens === 'x' ? e.clientX - d.px : e.clientY - d.py) / dt) * .45; d.px = e.clientX; d.py = e.clientY; d.t = t;
      if (d.sens === 'x') { let q = d.pos - (dx - d.x0) / scene.offsetWidth; if (q < 0) q *= .28; const max = groupes.length - 1; if (q > max) q = max + (q - max) * .28; pos = Math.max(gi - 1, Math.min(gi + 1, q)); placer(); }
      else { const y = Math.max(0, dy - d.y0); scene.style.transform = `translate3d(0, ${y}px, 0) scale(${1 - Math.min(.14, y / 2200)})`; nuit.style.opacity = 1 - Math.min(.7, y / 640); }
    });
    const lacher = e => {
      if (!d || e.pointerId !== d.id) return; clearTimeout(appui); const { sens, v, y0 = 0, y, bouge } = d, dy = e.clientY - y - y0, perdu = performance.now() - d.t > 90; d = null; if (pause) { pause = false; fond.classList.remove('x-pause'); glisse = true; }
      if (sens === 'x') { const p = pos - gi, elan = perdu ? 0 : -v * 1000 / scene.offsetWidth; const vers = Math.abs(p) > .3 || Math.abs(elan) > .9 && Math.sign(elan) === Math.sign(p) ? gi + Math.sign(p) : gi; if (vers >= groupes.length) return fermer(); if (vers !== gi && vers >= 0) return rubrique(vers, elan); but = gi; vit = elan * .4; if (calme) { pos = but; placer(); } else courir(); return; }
      if (sens === 'y') { if (dy > 110 || !perdu && v > .6 && dy > 24) return fermer(); const t0 = scene.style.transform; scene.style.transform = ''; nuit.style.opacity = ''; if (!calme) scene.animate([{ transform: t0 }, { transform: 'none' }], { duration: 300, easing: COURBE }); }
      if (bouge) return courir(); temps?.play();
    };
    fond.addEventListener('pointerup', lacher); fond.addEventListener('pointercancel', lacher);
    fond.addEventListener('click', e => { if (glisse) { e.preventDefault(); e.stopPropagation(); glisse = false; } else if (e.target === fond || e.target === nuit) fermer(); }, true);
    document.body.appendChild(fond); document.body.classList.add('x-sans-defilement'); carte(gi); placer(); lancer();
    const b0 = !calme && bulle(); if (!calme) { nuit.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); scene.animate(b0 ? [petite(b0), pleine()] : [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: b0 ? 480 : 320, easing: b0 ? 'cubic-bezier(.25, .85, .25, 1)' : COURBE }); }
  }

  /* =================== Mot tech du jour =================== */
  // Le mot choisi le matin par l'IA. Tant qu'elle n'en a donné aucun : un mot tiré des articles.
  function motDuJour() {
    if (donnees.mot) return { ...donnees.mot, article: R().etat.articles.find(a => a.id === donnees.mot.id) || null };
    const termes = [];
    for (const a of R().etat.articles.slice(0, 200)) for (const l of a.lexique || []) if (l?.terme && l?.definition && !termes.some(t => sansAccents(t.terme) === sansAccents(l.terme))) termes.push({ ...l, article: a });
    if (!termes.length) return null;
    const h = [...jour()].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
    return termes[h % termes.length];
  }
  function blocJeux(z) {
    if (!z) return;
    const m = motDuJour(), { esc, lienArticle } = R();
    const situes = R().etat.articles.filter(a => a.lieu && (Date.now() - Date.parse(a.date)) < 7 * 864e5).length;
    z.innerHTML = `<section class="section x-jeux">
      ${m ? `<div class="x-mot"><span class="x-etiquette">Le mot tech du jour</span><h3>${esc(m.terme)}</h3><p>${esc(m.definition)}</p>${m.article ? `<a class="lien-fleche" href="${lienArticle(m.article)}">${esc(m.article.titre)}</a>` : ''}</div>` : ''}
      <a class="x-tuile-accueil x-tuile-carte" href="#/carte"><span class="x-etiquette">La carte des actus</span><h3>Le monde de la tech</h3><p>${situes ? `${situes} actus de la semaine placées sur la carte` : 'Où se passe l’actualité tech, sur une carte'}</p></a>
      <a class="x-tuile-accueil x-tuile-histoire" href="#/histoire"><span class="x-etiquette">Frise de l’histoire</span><h3>D’où vient cette techno ?</h3><p>L’IA retrace l’histoire de n’importe quelle technologie</p></a>
      <a class="x-tuile-accueil x-tuile-prix" href="#/prix"><span class="x-etiquette">Bons plans</span><h3>Les bons prix du moment</h3><p>Les meilleurs prix repérés pour les produits du comparateur</p></a>
    </section>`;
  }

  /* =================== Brief du matin (façon « Now Brief ») =================== */
  const salut = () => { const h = new Date().getHours(); return h < 5 ? 'Bonsoir' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'; };
  const pseudoArticle = b => ({ id: b.id, titre: `${nomEdition(b)} · ${heureEdition(b)}`, editions: memeJour(b).map(x => ({ id: x.id, nom: COURTS[x.slot], dit: `${nomEdition(x)}, ${heureEdition(x)}`, article: () => pseudoArticle(x) })), chapo: b.intro, resume: '', corps: [...b.sujets.map(s => s.texte), b.conclusion].filter(Boolean), rubrique: 'ia', date: b.le });
  function carteBrief(z) {
    if (!z) return;
    const b = donnees.brief; if (!b) { z.innerHTML = ''; return; }
    const { esc } = R(), duree = R().voix()[b.id]?.d;
    const aujourdhui = b.jour === jour();
    const h = new Date().getHours(), moment = h >= 5 && h < 11 ? 'matin' : h >= 11 && h < 17 ? 'jour' : h >= 17 && h < 21 ? 'soir' : 'nuit';
    const sujets = b.sujets.slice(0, 7), premiere = !sessionStorage.getItem('rf-brief-vu'); sessionStorage.setItem('rf-brief-vu', '1');
    const { lienArticle, etat, imgPhoto } = R(), art = s => etat.articles.find(a => a.id === s.id), img = s => s.image || art(s)?.image?.url || '';
    // Pas de boîte : un grand titre, et les sujets en éventail. Pendant l'écoute, la carte du sujet lu passe devant.
    const quand = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    z.innerHTML = `<section class="ev${premiere ? ' ev-entre' : ''}" aria-label="Le brief">
      <div class="ev-mots"><p class="ev-date">${aujourdhui ? quand[0].toUpperCase() + quand.slice(1) : 'Le dernier brief'}<span class="ev-ciel" hidden></span></p><h2><a href="#/brief">${salut()},<br>voici l’essentiel</a></h2></div>
      <div class="ev-scene" role="group" aria-label="Les sujets du brief"><i class="ev-lueur" aria-hidden="true"></i>${sujets.map((s, i) => { const u = img(s), a = art(s), r = R().rubrique(s.rubrique); return `<a class="ev-carte" draggable="false" data-rub="${esc(s.rubrique || '')}" href="${a ? esc(lienArticle(a)) : '#/brief'}"><span class="ev-img">${u ? imgPhoto(u, 720, `draggable="false"${i < 3 ? '' : ' loading="lazy"'}`) : ''}</span><span class="ev-legende"><small>${esc(r?.court || r?.nom || 'À retenir')}</small><b>${esc(s.titre)}</b></span></a>`; }).join('')}</div>
      <div class="ev-lecture"><button type="button" class="ev-play" data-voix="${esc(b.id)}" aria-label="Écouter ${esc(nomEdition(b).toLowerCase())}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button><svg class="ev-anneau" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="33"/><circle cx="36" cy="36" r="33" pathLength="100"/></svg><span><b>${esc(nomEdition(b))}</b><small>${aujourdhui ? `${heureEdition(b)}, ` : ''}${R().pluriel(b.sujets.length, 'sujet')}${duree ? `, ${Math.max(1, Math.round(duree / 60))} min` : ''}</small></span></div></section>`;
    const carte = z.firstElementChild, article = pseudoArticle(b);
    carte.querySelector('.ev-play').onclick = () => R().lecteur.basculer(article); R().lecteur.majEcouter?.();
    eventail(carte, b, sujets);
    // Le vrai temps qu'il fait, seulement si la ville est connue
    const pos = R().memoire.lire('meteo-position', null);
    if (pos) Promise.all([donneesMeteo(pos), carteIllus]).then(([j]) => { const p = carte.querySelector('.ev-ciel'), c = j?.current; if (!p || !c) return; p.innerHTML = `${iconeMeteo(ciel(c.weather_code, !!c.is_day)[1], !!c.is_day, 26)}${Math.round(c.temperature_2m)}°`; p.hidden = false; }).catch(() => {});
  }
  // Comme les applis récentes de Samsung : la carte suit le doigt au millimètre, celle de droite glisse par-dessus, celle de gauche se range dessous.
  // L'ordre d'empilement ne change jamais : rien ne passe d'un coup devant. Tout suit UNE position continue, poussée par un ressort qui garde l'élan du doigt.
  function eventail(zone, b, sujets) {
    const scene = zone.querySelector('.ev-scene'), cartes = [...scene.querySelectorAll('.ev-carte')], n = cartes.length, lueur = scene.querySelector('.ev-lueur'), anneau = zone.querySelectorAll('.ev-anneau circle')[1], reduit = R().mouvementReduit();
    const ombres = cartes.map(c => { const o = document.createElement('i'); o.className = 'ev-ombre'; o.setAttribute('aria-hidden', 'true'); c.append(o); return o; }), rangs = [], vues = [];
    let pos = 0, but = 0, vit = 0, ici = 0, pas = 300, vu = true, arret = false, avant = performance.now(), g = null, bouge = false, image = 0, tAvant = 0;
    const ecart = (i, p) => { let d = (i - p) % n; if (d > n / 2) d -= n; if (d <= -n / 2) d += n; return d; };
    const mesurer = () => { pas = cartes[0].offsetWidth + 12; poser(); };
    const poser = () => cartes.forEach((c, i) => {
      const d = ecart(i, pos), g_ = -Math.min(d, 0), x = d >= 0 ? d * pas : -pas * (.205 * Math.min(g_, 1) + .06 * Math.max(0, g_ - 1)), k = d >= 0 ? 1 : 1 - .065 * Math.min(g_, 1) - .04 * Math.max(0, g_ - 1);
      const visible = d < 2.4 && d > -2.15; if (vues[i] !== visible) { vues[i] = visible; c.style.visibility = visible ? 'visible' : 'hidden'; } if (!visible) return;
      c.style.transform = `translate3d(calc(-50% + ${x.toFixed(2)}px), 0, 0) scale(${k.toFixed(4)})`; const z = 10 + Math.round(d); if (rangs[i] !== z) { rangs[i] = z; c.style.zIndex = z; }
      ombres[i].style.opacity = Math.min(.62, .46 * g_).toFixed(3);
    });
    const devant = () => { const k = ((Math.round(pos) % n) + n) % n; if (k === ici) return; ici = k; marquer(); };
    const marquer = () => { cartes.forEach((c, k) => { c.classList.toggle('devant', k === ici); c.tabIndex = k === ici ? 0 : -1; }); lueur.dataset.rub = cartes[ici].dataset.rub; };
    // un ressort à peine amorti, calculé par petits pas : même allure à 60 ou à 120 images par seconde
    const avancer = t => {
      image = 0; if (!zone.isConnected) return; let reste = Math.min(48, t - (tAvant || t - 16)) / 1000; tAvant = t;
      while (reste > 0) { const h = Math.min(reste, .004); vit += (-210 * (pos - but) - 25.5 * vit) * h; pos += vit * h; reste -= h; }
      if (Math.abs(pos - but) < .0006 && Math.abs(vit) < .004) { pos = but; vit = 0; tAvant = 0; poser(); devant(); return; }
      poser(); devant(); image = requestAnimationFrame(avancer);
    };
    const aller = p => { but = p; avant = performance.now(); if (reduit) { pos = but; vit = 0; poser(); devant(); return; } if (!image) { tAvant = 0; image = requestAnimationFrame(avancer); } };
    const vers = k => aller(Math.round(but) + ecart(k, Math.round(but)));
    mesurer(); marquer(); new ResizeObserver(mesurer).observe(scene); requestAnimationFrame(() => scene.classList.add('prete'));
    // où en est la lecture : chaque sujet occupe une part du son proportionnelle à son texte
    const long = [b.intro || '', ...b.sujets.map(s => s.texte || ''), b.conclusion || ''].map(t => t.length), total = long.reduce((x, y) => x + y, 0) || 1; let cumul = 0; const fins = long.map(l => (cumul += l) / total);
    const tic = setInterval(() => {
      if (!zone.isConnected) return clearInterval(tic);
      const part = R().lecteur.part?.(b.id) ?? -1; if (part >= 0) anneau.style.strokeDashoffset = 100 - part * 100; zone.classList.toggle('ecoute', part >= 0);
      if (g || !vu || document.hidden) return;
      if (part >= 0 && R().lecteur.joue?.(b.id)) { const k = Math.max(0, Math.min(sujets.length - 1, fins.findIndex(f => part <= f) - 1)); if (k !== ici && !image) vers(k); }
      else if (!reduit && !arret && performance.now() - avant > 5200) aller(Math.round(but) + 1);
    }, 400);
    new IntersectionObserver(e => { vu = e[0].isIntersecting; }).observe(scene);
    scene.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') arret = true; }); scene.addEventListener('pointerleave', () => { arret = false; avant = performance.now(); });
    // au doigt ou à la souris : on attrape la carte là où elle est, même en plein mouvement
    scene.addEventListener('pointerdown', e => { if (e.button || g) return; cancelAnimationFrame(image); image = 0; g = { id: e.pointerId, x: e.clientX, p: pos, l: [[performance.now(), e.clientX]], glisse: Math.abs(vit) > .4 }; bouge = false; });
    scene.addEventListener('pointermove', e => {
      if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x; g.l.push([performance.now(), e.clientX]); while (g.l.length > 2 && g.l[g.l.length - 1][0] - g.l[0][0] > 90) g.l.shift();
      if (!bouge) { if (Math.abs(dx) < 7) return; bouge = true; g.x += Math.sign(dx) * 7; scene.setPointerCapture(e.pointerId); scene.classList.add('main'); }
      pos = g.p - (e.clientX - g.x) / pas; if (!g.image) g.image = requestAnimationFrame(() => { if (g) g.image = 0; poser(); devant(); });
    });
    const fin = e => {
      if (!g || e.pointerId !== g.id) return; const l = g.l, a = l[0], z = l[l.length - 1], dt = z[0] - a[0], frais = performance.now() - z[0] < 70; const v = bouge && frais && dt > 8 ? -(z[1] - a[1]) / dt * 1000 / pas : 0, depart = Math.round(g.p); cancelAnimationFrame(g.image); g = null; scene.classList.remove('main');
      // là où l'élan emmènerait la carte, ramené à la plus proche ; un petit coup sec suffit pour passer à la suivante
      let c = Math.round(pos + v * .16); if (c === depart && Math.abs(v) > .9) c = depart + Math.sign(v); c = Math.max(depart - 3, Math.min(depart + 3, c)); vit = Math.max(-14, Math.min(14, v)); if (e.type === 'pointercancel') { c = Math.round(pos); vit = 0; } aller(c);
    };
    scene.addEventListener('pointerup', fin); scene.addEventListener('pointercancel', fin);
    scene.addEventListener('click', e => { if (bouge) { e.preventDefault(); e.stopPropagation(); bouge = false; return; } const k = cartes.indexOf(e.target.closest('.ev-carte')); if (k >= 0 && k !== ici) { e.preventDefault(); e.stopPropagation(); vers(k); } }, true);
    scene.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); aller(Math.round(but) + (e.key === 'ArrowRight' ? 1 : -1)); cartes[((Math.round(but) % n) + n) % n].focus({ preventScroll: true }); } });
    scene.addEventListener('dragstart', e => e.preventDefault());
  }
  /* =================== Météo (façon Samsung) : tuile + grande fenêtre animée =================== */
  // Open-Meteo (gratuit, sans clé) pour les prévisions, OpenStreetMap pour le nom de la ville.
  const CIEL = { 0: ['Ensoleillé', 'soleil'], 1: ['Plutôt ensoleillé', 'soleil'], 2: ['Éclaircies', 'nuages-soleil'], 3: ['Couvert', 'nuages'], 45: ['Brouillard', 'brouillard'], 48: ['Brouillard givrant', 'brouillard'],
    51: ['Bruine légère', 'pluie'], 53: ['Bruine', 'pluie'], 55: ['Bruine forte', 'pluie'], 56: ['Bruine verglaçante', 'pluie'], 57: ['Bruine verglaçante', 'pluie'], 61: ['Pluie faible', 'pluie'], 63: ['Pluie', 'pluie'], 65: ['Forte pluie', 'pluie'],
    66: ['Pluie verglaçante', 'pluie'], 67: ['Pluie verglaçante', 'pluie'], 71: ['Neige faible', 'neige'], 73: ['Neige', 'neige'], 75: ['Forte neige', 'neige'], 77: ['Grains de neige', 'neige'], 80: ['Averses', 'pluie'], 81: ['Averses', 'pluie'], 82: ['Très fortes averses', 'pluie'],
    85: ['Averses de neige', 'neige'], 86: ['Averses de neige', 'neige'], 95: ['Orages', 'orage'], 96: ['Orages et grêle', 'orage'], 99: ['Orages et grêle', 'orage'] };
  const ciel = (code, jour = true) => { const c = CIEL[code] || ['Temps variable', 'nuages']; return !jour && code <= 2 ? [{ 0: 'Ciel dégagé', 1: 'Plutôt dégagé', 2: 'Quelques nuages' }[code], c[1]] : c; };
  // Icônes de ciel choisies par Nolann, découpées en calques (icones/calques.webp) : chaque morceau bouge seul.
  // Le nombre est la case du calque ; la lettre dit comment il bouge (voir « r51 » dans style.css). Du fond vers l'avant.
  const CALQUES = { soleil: ['12r', '11c'], lune: ['13l'], 'soleil-nuage': ['12r p', '11c p', '14n'], 'lune-nuage': ['13l q', '15n'], nuages: ['19m', '18n'],
    pluie: ['1g', '2g b', '3g a', '0n'], neige: ['5f', '6f b', '4n'], orage: ['17n', '16e'], brouillard: ['7n', '8b', '9b b', '10b a'], nuage: ['20n'] };
  const ICONES_CIEL = { soleil: ['soleil', 'lune'], 'nuages-soleil': ['soleil-nuage', 'lune-nuage'] };
  // hors de l'écran, les animations s'arrêtent : rien ne tourne pour rien
  const yeuxIcones = 'IntersectionObserver' in window ? new IntersectionObserver(l => { for (const e of l) e.target.classList.toggle('pause', !e.isIntersecting); }, { rootMargin: '40px' }) : null;
  let suiviIcones = 0;
  function iconeMeteo(type, jour = true, taille = 44) {
    const n = (ICONES_CIEL[type] || [type, type])[jour ? 0 : 1];
    clearTimeout(suiviIcones); suiviIcones = setTimeout(() => { yeuxIcones?.disconnect(); document.querySelectorAll('.xi').forEach(e => yeuxIcones?.observe(e)); }, 120);
    return `<span class="xm-icone xi" style="width:${taille}px;height:${taille}px" aria-hidden="true">${(CALQUES[n] || CALQUES.nuage).map(c => { const [, k, m] = c.match(/^(\d+)(.+)$/); return `<i class="${m.split(' ').map(x => `xi-${x}`).join(' ')}" style="background-position:${k % 6 * 20}% ${Math.floor(k / 6) * 33.3333}%"></i>`; }).join('')}</span>`;
  }
  // illustrations de ciel (scènes générées avec Google Flow) : on essaie la version jour/nuit, puis la version unique
  // carte.json (écrite par l'installation) relie chaque ciel au fichier image correspondant
  let ILLUS = {};
  const carteIllus = fetch('images-site/meteo/carte.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(c => { ILLUS = c || {}; });
  // carte.json : pour chaque ciel, l'image du décor vide, l'image avec la promeneuse, la vidéo d'arrivée et la vidéo en boucle
  const entree = nom => { const e = ILLUS[nom]; return !e ? null : typeof e === 'string' ? { image: e } : e; };
  // la scène exacte du moment (lever ou coucher du soleil, ciel tout gris, grosse averse…), sinon celle du type de ciel
  function sceneDuMoment(j) {
    const c = j.current, d = j.daily, code = c.weather_code, min = t => (Date.now() - Date.parse(t)) / 6e4;
    if (code <= 2 && d?.sunrise?.[0]) { const l = min(d.sunrise[0]), k = min(d.sunset[0]); if (l > -30 && l < 45) return 'lever'; if (k > -45 && k < 30) return 'coucher'; }
    if (!c.is_day) return '';
    return code === 3 ? 'couvert' : [65, 67, 82].includes(code) ? 'averse' : '';
  }
  function choixIllu(type, jour, j = null) {
    const m = jour ? 'jour' : 'nuit', t = type === 'nuages-soleil' ? (jour ? 'nuages-soleil' : 'nuages') : type;
    const essais = [`${t}-${m}`, t, `${t}-jour`, ...(t === 'nuages-soleil' ? [`nuages-${m}`, 'soleil-jour'] : [])];
    if (j) essais.unshift(sceneDuMoment(j)); const nom = essais.find(n => entree(n)?.image), g = entree(essais.find(n => entree(n)?.large)) || {}; if (!nom) return null;
    const e = entree(nom), d = 'images-site/meteo/', u = f => f ? d + encodeURIComponent(f) + '?m=3' : '';
    return { nom, url: u(e.personne || e.image), vide: u(e.image), entree: u(e.entree), boucle: u(e.boucle || e.video), large: u(g.large), largeVideo: u(g.largeVideo), largeEntree: u(g.largeEntree), largeVide: u(g.largeVide), givre: u(e.givre), net: !!e.net, nuit: !jour && nom.endsWith('-jour') };
  }
  function illu(type, jour, j = null, large = false, vide = false) {   // vide : le paysage sans la promeneuse
    const c = choixIllu(type, jour, j), l = large && c?.large;
    return c ? `<img class="xm-illu${l ? ' xm-paysage' : c.nuit ? ' xm-nuit' : ''}" alt="" decoding="async" src="${l ? vide && c.largeVide || l : vide ? c.vide : c.url}" onload="this.classList.add('ok')" onerror="this.remove()">` : '';
  }
  // ciel vivant, façon Samsung : la promeneuse arrive (vidéo d'arrivée, une fois), puis la scène vit en boucle.
  // Les vidéos sont décodées par la puce du téléphone ou de l'ordinateur : fluides même sur un appareil modeste.
  // Sans vidéo (connexion lente, économie de données, mouvements réduits) : la belle image fixe.
  function animerCiel(zone, type, jour, j = null, avecArrivee = false, large = false, debut = 0) {
    let c = choixIllu(type, jour, j); if (!c || !zone) return null;
    // plein écran : la vidéo 16:9. L'arrivée finit exactement sur la première image de la boucle : aucun raccord visible
    if (large && c.large) c = { ...c, url: c.large, vide: c.largeVide || c.large, boucle: c.largeVideo, entree: c.largeEntree, net: true, nuit: false };
    zone.closest('.x-meteo, .xm-ciel')?.classList.add('vivant');
    if (!c.boucle || matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return null;
    const video = (src, poster, boucle) => {
      const v = document.createElement('video');
      v.className = `xm-video${c.nuit ? ' xm-nuit' : ''}${large && c.large ? ' xm-paysage' : ''}`; v.muted = true; v.loop = boucle; v.playsInline = true; v.preload = 'auto';
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); if (poster) v.poster = poster; if (src) v.src = src;
      return v;
    };
    // une seule vidéo se prépare à la fois : la boucle ne se charge qu'une fois l'arrivée bien lancée (deux d'un coup faisaient un à-coup)
    const seule = !(avecArrivee && c.entree), boucle = video(seule ? c.boucle : '', seule ? c.url : '', true);
    const chargerBoucle = () => { if (!boucle.getAttribute('src')) { boucle.src = c.boucle; boucle.load(); } };
    let arrivee = null;
    if (avecArrivee && c.entree) {
      arrivee = video(c.entree, '', false);
      zone.appendChild(boucle); zone.appendChild(arrivee);
      // la première image de l'arrivée est exactement celle déjà affichée : on ne la montre qu'une fois vraiment dessinée
      arrivee.addEventListener('playing', () => { const montrer = () => arrivee.classList.add('ok'); arrivee.requestVideoFrameCallback ? arrivee.requestVideoFrameCallback(montrer) : montrer(); setTimeout(chargerBoucle, 1200); }, { once: true });
      // à la fin de l'arrivée, la boucle prend le relais exactement sur la même image
      // La boucle se met dessous, déjà opaque, et l'arrivée garde sa dernière image par-dessus tant que la boucle n'a pas vraiment dessiné la sienne :
      // jamais les deux transparentes en même temps (le décor vide apparaissait et la promeneuse disparaissait un instant).
      let passe = false;
      const relais = () => {
        if (passe) return; passe = true; chargerBoucle(); boucle.classList.add('net', 'dessous'); if (boucle.currentTime) boucle.currentTime = 0;
        const montrer = () => requestAnimationFrame(() => requestAnimationFrame(() => arrivee.classList.add('fini')));
        if (boucle.requestVideoFrameCallback) boucle.requestVideoFrameCallback(montrer); else boucle.addEventListener('timeupdate', montrer, { once: true });
        boucle.play().catch(() => {});
      };
      if (c.net) { arrivee.classList.add('net'); boucle.preload = 'auto'; }   // dernière image de l'arrivée = première de la boucle : on passe de l'une à l'autre sans rien voir
      else arrivee.addEventListener('timeupdate', () => { if (arrivee.duration && arrivee.duration - arrivee.currentTime < 0.9) relais(); });
      arrivee.addEventListener('ended', relais, { once: true });
      arrivee.addEventListener('error', relais, { once: true });
      // onglet caché au moment de l'ouverture : l'arrivée attend qu'on regarde, elle n'est pas sautée
      const partir = () => arrivee.play().catch(() => { if (document.hidden) document.addEventListener('visibilitychange', partir, { once: true }); else relais(); }); partir();
    } else {
      zone.appendChild(boucle); if (debut) { const aller = () => { boucle.currentTime = debut % (boucle.duration || 1e9); }; boucle.readyState ? aller() : boucle.addEventListener('loadedmetadata', aller, { once: true }); }
      boucle.addEventListener('playing', () => { const montrer = () => boucle.classList.add('ok'); boucle.requestVideoFrameCallback ? boucle.requestVideoFrameCallback(montrer) : montrer(); }, { once: true });
      boucle.play().catch(() => {});
    }
    // économie : rien ne tourne quand ce n'est pas à l'écran
    const io = new IntersectionObserver(e => { const v = arrivee && !arrivee.classList.contains('fini') ? arrivee : boucle; if (e[0].isIntersecting) { if (v.getAttribute('src')) v.play().catch(() => {}); } else v.pause(); });
    io.observe(boucle);
    const enCours = () => arrivee && !arrivee.classList.contains('fini') ? arrivee : boucle;
    return { couvrir(oui) { const v = enCours(); if (!v.getAttribute('src')) return; if (oui) v.pause(); else if (v.paused) v.play().catch(() => {}); }, arreter() { io.disconnect(); [boucle, arrivee].forEach(v => { if (!v) return; v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }); } };
  }
  const pointsCardinaux = d => ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((d % 360) + 360) % 360 / 45) % 8];
  const heure = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  async function donneesMeteo(pos) {
    const cle = `meteo2-${pos.lat},${pos.lon}`, deja = sessionStorage.getItem(cle);
    if (deja) { try { const d = JSON.parse(deja); if (Date.now() - d.t < 15 * 6e4) return d.j; } catch { /* cache abîmé */ } }
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pos.lat}&longitude=${pos.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day,precipitation,surface_pressure,visibility,uv_index,cloud_cover&hourly=temperature_2m,weather_code,precipitation_probability,precipitation,is_day,surface_pressure&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,precipitation_sum&timezone=auto&forecast_days=7`);
    if (!r.ok) throw new Error('météo indisponible');
    const j = await r.json(); try { sessionStorage.setItem(cle, JSON.stringify({ t: Date.now(), j })); } catch { /* stockage plein */ }
    return j;
  }
  async function nomVille(pos) {
    if (pos.ville) return pos.ville;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${pos.lat}&lon=${pos.lon}&zoom=10&accept-language=fr`);
      const a = (await r.json()).address || {};
      const v = a.city || a.town || a.village || a.municipality || a.county || '';
      if (v) R().memoire.ecrire('meteo-position', { ...pos, ville: v });
      return v;
    } catch { return ''; }
  }
  function choisirLieu(zone, ensuite) {
    zone.innerHTML = `<div class="x-meteo-vide"><span>La météo de chez vous, dans votre brief.</span><button type="button" class="bouton plein xm-ouvrir-choix">Choisir ma ville</button></div>`;
    zone.querySelector('.xm-ouvrir-choix').onclick = e => { e.stopPropagation(); fenetreLieu(ensuite); };
  }
  // fenêtre de choix de la ville : au-dessus de tout, jamais coupée par la tuile
  function fenetreLieu(ensuite) {
    const { esc, memoire, toast } = R();
    document.querySelector('.xm-modale')?.remove();
    const m = document.createElement('div'); m.className = 'xm-modale';
    m.innerHTML = `<div class="xm-lieu-carte" role="dialog" aria-modal="true" aria-label="Choisir la ville de la météo">
      <div class="xm-lieu-tete"><h2>Ville de la météo</h2><button type="button" class="icone-bouton xm-lieu-fermer" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <button type="button" class="bouton plein xm-gps"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>Me localiser</button>
      <form class="xm-lieu-form"><input class="champ" type="search" placeholder="Tapez une ville" aria-label="Ville" autocomplete="off" enterkeyhint="search"></form>
      <div class="xm-sugg" role="listbox"></div></div>`;
    document.body.appendChild(m);
    const fermer = () => { m.classList.add('sort'); setTimeout(() => m.remove(), 200); removeEventListener('keydown', echap); };
    const echap = e => { if (e.key === 'Escape') fermer(); };
    addEventListener('keydown', echap);
    m.addEventListener('click', e => { if (e.target === m || e.target.closest('.xm-lieu-fermer')) fermer(); });
    const garder = p => { memoire.ecrire('meteo-position', p); fermer(); ensuite(); };
    m.querySelector('.xm-gps').onclick = () => navigator.geolocation?.getCurrentPosition(p => garder({ lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }), () => toast('Position refusée : tapez plutôt votre ville'), { timeout: 10000, maximumAge: 36e5 });
    const champ = m.querySelector('input'), z = m.querySelector('.xm-sugg'); let res = [], minuterie = 0, n = 0;
    const chercher = async () => {
      const q = champ.value.trim(), moi = ++n; if (q.length < 2) { z.innerHTML = ''; return; }
      try {
        const r = (await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=fr`)).json()).results || [];
        if (moi !== n) return; res = r;
        z.innerHTML = r.length ? r.map((v, i) => `<button type="button" role="option" data-i="${i}"><b>${esc(v.name)}</b><small>${[v.admin1, v.country].filter(Boolean).map(esc).join(', ')}</small></button>`).join('') : '<p class="aide">Ville introuvable.</p>';
      } catch { toast('Recherche de ville impossible'); }
    };
    champ.addEventListener('input', () => { clearTimeout(minuterie); minuterie = setTimeout(chercher, 250); });
    m.querySelector('form').onsubmit = e => { e.preventDefault(); if (res[0]) garder({ lat: +res[0].latitude.toFixed(2), lon: +res[0].longitude.toFixed(2), ville: res[0].name }); else chercher(); };
    z.onclick = ev => { const b = ev.target.closest('[data-i]'); if (b) { const v = res[+b.dataset.i]; garder({ lat: +v.latitude.toFixed(2), lon: +v.longitude.toFixed(2), ville: v.name }); } };
    setTimeout(() => champ.focus(), 60);
  }
  // la tuile (brief) : ville, température, icône animée ; un appui ouvre la grande météo
  async function meteo(zone) {
    if (!zone) return;
    const pos = R().memoire.lire('meteo-position', null);
    if (!pos) { choisirLieu(zone, () => meteo(zone)); return; }
    try {
      const [j, ville] = await Promise.all([donneesMeteo(pos), nomVille(pos), carteIllus]);
      const c = j.current, d = j.daily, [txt, type] = ciel(c.weather_code, !!c.is_day);
      zone.innerHTML = `<button type="button" class="x-meteo" data-ciel="${type}" data-jour="${c.is_day ? 1 : 0}">
        ${illu(type, !!c.is_day, j, true)}<span class="xm-ville">${R().esc(ville || 'Chez vous')}</span>${iconeMeteo(type, !!c.is_day, 52)}<b>${Math.round(c.temperature_2m)}°</b>
        <span class="xm-txt">${txt}</span><small>↑ ${Math.round(d.temperature_2m_max[0])}°  ↓ ${Math.round(d.temperature_2m_min[0])}°</small>
        <span class="xm-mini">${(() => { const h = j.hourly, i0 = Math.max(0, h.time.findIndex(t => Date.parse(t) >= Date.now() - 36e5)); return [1, 2, 3, 4].map(k => `<span><small>${new Date(h.time[i0 + k]).getHours()} h</small>${iconeMeteo(ciel(h.weather_code[i0 + k])[1], !!h.is_day?.[i0 + k], 20)}<b>${Math.round(h.temperature_2m[i0 + k])}°</b></span>`).join(''); })()}</span></button>`;
      const tuile = zone.querySelector('.x-meteo');
      tuile.onclick = () => grandeMeteo(pos, j, ville);
      animerCiel(tuile, type, !!c.is_day, j, false, true);   // la scène large : la verticale était coupée au ras du personnage
    } catch { zone.innerHTML = '<div class="x-meteo-vide"><p class="aide">La météo ne répond pas.</p><button type="button" class="bouton">Réessayer</button></div>'; zone.querySelector('button').onclick = () => { zone.innerHTML = ''; meteo(zone); }; }
  }
  /* ---------- Carte météo de l'accueil : le ciel du moment, ce qui va changer, les prochaines heures et demain ---------- */
  function phraseMeteo(j) {
    const h = j.hourly, i0 = Math.max(0, h.time.findIndex(t => Date.parse(t) >= Date.now() - 36e5)), a = t => `${new Date(t).getHours()} h`;
    const mouille = k => (h.precipitation_probability?.[k] ?? 0) >= 50 && (h.precipitation?.[k] ?? 0) >= .1, neige = k => [71, 73, 75, 77, 85, 86].includes(h.weather_code[k]);
    const pleut = j.current.precipitation > 0 || j.current.weather_code >= 51;
    for (let k = i0 + 1; k < i0 + 13 && k < h.time.length; k++) {
      if (pleut && !mouille(k) && !mouille(k + 1)) return `${neige(i0) ? 'La neige' : 'La pluie'} s’arrête vers ${a(h.time[k])}`;
      if (!pleut && mouille(k)) return `${neige(k) ? 'Neige' : 'Pluie'} vers ${a(h.time[k])}, ${h.precipitation_probability[k]} % de risque`;
    }
    if (pleut) return 'Ça continue pendant les 12 prochaines heures';
    if ((j.current.wind_gusts_10m ?? 0) >= 60) return `Rafales à ${Math.round(j.current.wind_gusts_10m)} km/h`;
    return 'Pas de pluie dans les 12 prochaines heures';
  }
  // Sur ordinateur : la scène garde son cadre à gauche (jamais agrandie ni coupée), les prévisions sont à côté.
  function previsionsOrdi(j) {
    const h = j.hourly, d = j.daily, r = Math.round, i0 = Math.max(0, h.time.findIndex(t => Date.parse(t) >= Date.now() - 36e5));
    const ks = Array.from({ length: 12 }, (_, k) => i0 + k * 2).filter(k => k < h.time.length), ts = ks.map(k => h.temperature_2m[k]);
    const bas = Math.min(...ts), ecart = Math.max(4, Math.max(...ts) - bas), y = t => 34 - (t - bas) / ecart * 26, x = n => (n + .5) / ks.length * 1200;
    const pts = ts.map((t, n) => [x(n), y(t)]), trace = pts.reduce((a, [px, py], n) => { if (!n) return `M0 ${py} L${px} ${py}`; const [ax, ay] = pts[n - 1], m = (ax + px) / 2; return `${a} C${m} ${ay} ${m} ${py} ${px} ${py}`; }, '') + ` L1200 ${pts.at(-1)[1]}`;
    const min = Math.min(...d.temperature_2m_min.slice(0, 6)), max = Math.max(...d.temperature_2m_max.slice(0, 6)), pc = v => (v - min) / Math.max(1, max - min) * 100;
    return `<span class="mc-plus"><span class="mc-plus-titre">${phraseMeteo(j)}</span>
      <span class="mc-courbe" style="--n:${ks.length}"><svg viewBox="0 0 1200 42" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="mc-trait"><stop offset="0" stop-color="#ffb347"/><stop offset=".5" stop-color="#ff5fa2"/><stop offset="1" stop-color="#7b6bff"/></linearGradient></defs><path d="${trace}" fill="none" stroke="url(#mc-trait)" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
        ${ks.map((k, n) => { const p = h.precipitation_probability?.[k] ?? 0; return `<span><b>${r(h.temperature_2m[k])}°</b>${iconeMeteo(ciel(h.weather_code[k])[1], !!h.is_day?.[k], 36)}<em>${p >= 20 ? `${p} %` : ''}</em><small>${n ? `${new Date(h.time[k]).getHours()} h` : 'Maint.'}</small></span>`; }).join('')}</span>
      <span class="mc-jours">${d.time.slice(1, 6).map((t, n) => `<span><small>${n ? new Date(`${t}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long' }) : 'demain'}</small>${iconeMeteo(ciel(d.weather_code[n + 1])[1], true, 64)}<i>${r(d.temperature_2m_min[n + 1])}°</i><u><s style="left:${pc(d.temperature_2m_min[n + 1])}%;right:${100 - pc(d.temperature_2m_max[n + 1])}%"></s></u><b>${r(d.temperature_2m_max[n + 1])}°</b></span>`).join('')}</span></span>`;
  }
  async function meteoAccueil(zone) {
    if (!zone) return;
    const { esc, memoire } = R(), pos = memoire.lire('meteo-position', null);
    if (!pos) {
      if (memoire.lire('meteo-accueil-non', false)) { zone.innerHTML = ''; return; }
      await carteIllus; const jour = new Date().getHours() >= 7 && new Date().getHours() < 19;
      zone.innerHTML = `<section class="mc mc-choix" aria-label="Météo"><div class="mc-decor" aria-hidden="true">${illu('nuages', jour)}</div>
        <div class="mc-tete"><div><h2>La météo de chez vous</h2><p>Le ciel du moment, les prochaines heures et demain, dès l’accueil.</p></div></div>
        <div class="mc-actions"><button type="button" class="bouton plein mc-ville">Choisir ma ville</button><button type="button" class="bouton discret mc-non">Pas maintenant</button></div></section>`;
      zone.querySelector('.mc-ville').onclick = () => fenetreLieu(() => meteoAccueil(document.getElementById('x-ciel-accueil')));
      zone.querySelector('.mc-non').onclick = () => { memoire.ecrire('meteo-accueil-non', true); zone.innerHTML = ''; };
      return;
    }
    try {
      const [j, ville] = await Promise.all([donneesMeteo(pos), nomVille(pos), carteIllus]);
      if (!zone.isConnected) return;
      const c = j.current, d = j.daily, h = j.hourly, jour = !!c.is_day, [txt, type] = ciel(c.weather_code, jour), r = Math.round, ordi = matchMedia('(min-width: 900px)').matches;
      const i0 = Math.max(0, h.time.findIndex(t => Date.parse(t) >= Date.now() - 36e5));
      const heures = [1, 3, 5, 7, 9, 11].map(k => i0 + k).filter(k => k < h.time.length);
      const [txtD, typeD] = ciel(d.weather_code[1]);
      zone.innerHTML = `<button type="button" class="mc" data-ciel="${type}" data-jour="${jour ? 1 : 0}" aria-label="Météo à ${esc(ville || 'votre position')} : ${r(c.temperature_2m)} degrés, ${txt}. Voir toutes les prévisions">
        <span class="mc-decor" aria-hidden="true">${illu(type, jour, j, true)}</span>
        <span class="mc-tete"><span class="mc-lieu">${esc(ville || 'Chez vous')}</span>
          <span class="mc-temp">${r(c.temperature_2m)}°</span><b>${txt}</b>
          <span class="mc-detail">${r(d.temperature_2m_min[0])}° à ${r(d.temperature_2m_max[0])}°, ressenti ${r(c.apparent_temperature)}°</span></span>
        <span class="mc-phrase">${phraseMeteo(j)}</span>
        <span class="mc-heures">${heures.map(k => { const p = h.precipitation_probability?.[k] ?? 0; return `<span><small>${new Date(h.time[k]).getHours()} h</small>${iconeMeteo(ciel(h.weather_code[k])[1], !!h.is_day?.[k], 32)}<b>${r(h.temperature_2m[k])}°</b><em>${p >= 20 ? `${p} %` : ''}</em></span>`; }).join('')}
          <span class="mc-demain"><small>Demain</small>${iconeMeteo(typeD, true, 32)}<b>${r(d.temperature_2m_max[1])}°</b><em title="${txtD}">${r(d.temperature_2m_min[1])}°</em></span></span>${matchMedia('(min-width: 861px)').matches ? previsionsOrdi(j) : ''}</button>`;
      const carte = zone.querySelector('.mc'); carte.onclick = () => grandeMeteo(pos, j, ville);
      // Le décor bouge seulement en Wi-Fi ou sur ordinateur : sur le forfait, l'image suffit.
      // la promeneuse est toujours là, carte fermée ou ouverte. Les images du plein écran sont prêtes d'avance : l'ouverture part tout de suite
      if (ordi) carte.rfScene = animerCiel(carte.querySelector('.mc-decor'), type, jour, j, false, true);
      (window.requestIdleCallback || setTimeout)(() => { const v = choixIllu(type, jour, j); if (v) carte.rfPretes = (ordi ? [v.large, v.large.replace('.webp', '-flou.webp')] : [v.url, v.givre]).filter(Boolean).map(u => { const i = new Image(); i.src = u; i.decode?.().catch(() => {}); return i; }); });
    } catch { zone.innerHTML = ''; }
  }
  // la grande fenêtre : fond animé selon le ciel et l'heure, prochaines heures, 7 jours, détails
  // qualité de l'air (Open-Meteo, gratuit, sans clé)
  async function qualiteAir(pos) {
    try { const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${pos.lat}&longitude=${pos.lon}&current=european_aqi,pm2_5,pm10&timezone=auto`); return r.ok ? (await r.json()).current : null; } catch { return null; }
  }
  const niveauAir = v => v == null ? ['—', 0] : v <= 20 ? ['Bonne', 0.1] : v <= 40 ? ['Correcte', 0.3] : v <= 60 ? ['Moyenne', 0.5] : v <= 80 ? ['Dégradée', 0.7] : v <= 100 ? ['Mauvaise', 0.85] : ['Très mauvaise', 1];
  // la phrase qui résume les prochaines heures (comme les applis météo des téléphones)
  function resume(heures, c) {
    const pluie = heures.slice(1, 13).find(x => (x.pluie ?? 0) >= 50 || x.mm >= 0.3);
    const enCours = c.precipitation > 0 || [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99, 71, 73, 75].includes(c.weather_code);
    if (enCours) { const fin = heures.slice(1, 13).find(x => (x.pluie ?? 0) < 30 && x.mm < 0.1); return fin ? `Précipitations jusque vers ${new Date(fin.t).getHours()} h.` : 'Précipitations pour les prochaines heures.'; }
    if (pluie) return `${[71, 73, 75, 77, 85, 86].includes(pluie.code) ? 'Neige' : 'Pluie'} probable vers ${new Date(pluie.t).getHours()} h (${pluie.pluie ?? 0} %).`;
    const ts = heures.slice(0, 12).map(x => x.temp), dt = Math.round(Math.max(...ts) - Math.min(...ts));
    return `Pas de pluie prévue dans les 12 prochaines heures${dt >= 4 ? `, jusqu’à ${Math.round(Math.max(...ts))}°` : ''}.`;
  }
  // Verre liquide : chaque panneau montre le paysage flou qui se trouve exactement derrière lui. Une image déjà floutée, rien à calculer.
  const CADRE = [.5, .72];   // cadrage du paysage quand l'écran n'est pas en 16:9 (le même que object-position dans style.css)
  function poserVerre(fond, vue, jour) {
    const blocs = [...fond.querySelectorAll('.xm-bloc')], flou = vue.replace('.webp', '-flou.webp'); let attente = 0;
    const placer = () => {
      attente = 0; const L = innerWidth, H = innerHeight, l = Math.max(L, H * 16 / 9), h = l * 9 / 16, x = (L - l) * CADRE[0], y = (H - h) * CADRE[1];
      const q = blocs.map(b => b.getBoundingClientRect());   // on lit tout, puis on écrit tout : une seule mise en page
      blocs.forEach((b, i) => { b.style.backgroundPosition = `0 0, 0 0, ${x - q[i].left}px ${y - q[i].top}px`; b.style.backgroundSize = `100% 100%, 100% 100%, ${l}px ${h}px`; });
    };
    const teinte = jour ? 'rgba(14,26,56,.4)' : 'rgba(8,14,36,.16)';   // le jour, le verre est un peu fumé : le texte blanc reste net sur un ciel clair
    for (const b of blocs) b.style.backgroundImage = `linear-gradient(155deg, rgba(255,255,255,.2), rgba(255,255,255,.05) 38%, rgba(255,255,255,.03) 62%, rgba(255,255,255,.13)), linear-gradient(${teinte}, ${teinte}), url("${flou}")`;
    const suivre = () => { if (!attente) attente = requestAnimationFrame(placer); };
    fond.querySelector('.xm-contenu').addEventListener('scroll', suivre, { passive: true }); addEventListener('resize', suivre); placer();
    fond.addEventListener('animationend', suivre);
    return () => removeEventListener('resize', suivre);
  }
  // Téléphone. Le givre est une petite image déjà floue du même ciel : elle recouvre le paysage pendant le défilement (style.css, .xm-givre).
  // La première plaque, posée sur le paysage encore net, montre le morceau de givre qui se trouve exactement derrière elle (.xm-verre).
  const FIN_GIVRE = 300;   // distance de défilement où le paysage est entièrement givré (la même que dans style.css)
  function givrer(fond, contenu, couvrir) {
    const plaque = fond.querySelector('.xm-b-heures'), verre = plaque?.querySelector('.xm-verre img'), givre = fond.querySelector('.xm-givre'), bord = fond.querySelector('.xm-givre-haut'); if (!givre) return;
    const seul = !CSS.supports('animation-timeline: scroll()'); let couvert = false, attente = 0, haut = 0;
    const suivre = () => { attente = 0; const y = contenu.scrollTop; givre.style.opacity = Math.min(1, y / FIN_GIVRE); if (bord) bord.style.opacity = Math.max(0, Math.min(1, (y - 230) / 70)); if (verre) verre.style.transform = `translate3d(var(--x), ${y - haut}px, 0)`; };
    const placer = () => {
      if (!verre || !fond.isConnected) return; const L = contenu.clientWidth, H = contenu.clientHeight; haut = plaque.offsetTop + plaque.clientTop;
      verre.style.cssText = `width:${L}px;height:${H}px;--x:${-plaque.offsetLeft - plaque.clientLeft}px;--y0:${-haut}px;--y1:${contenu.scrollHeight - H - haut}px`; if (seul) suivre();
    };
    contenu.addEventListener('scroll', () => {
      const c = contenu.scrollTop > FIN_GIVRE + 8; if (c !== couvert) couvrir(couvert = c);   // paysage entièrement caché : la vidéo se repose
      if (seul && !attente) attente = requestAnimationFrame(suivre);
    }, { passive: true });
    const ro = new ResizeObserver(placer); ro.observe(contenu); if (plaque) ro.observe(plaque); placer();
  }
  // La carte de l'accueil devient la grande fenêtre (et revient à sa place à la fermeture) : le navigateur anime deux images déjà prêtes.
  function metamorphose(avant, apres, changer) {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches || !avant) { changer(); return Promise.resolve(); }
    avant.style.viewTransitionName = 'meteo-scene'; document.documentElement.classList.add('vt-meteo');
    const t = document.startViewTransition(() => { avant.style.viewTransitionName = ''; changer(); const a = apres(); if (a) a.style.viewTransitionName = 'meteo-scene'; });
    return t.finished.catch(() => {}).then(() => { document.querySelector('.xm-fenetre')?.classList.add('posee'); document.documentElement.classList.remove('vt-meteo'); const a = apres(); if (a) a.style.viewTransitionName = ''; });
  }
  // Téléphone : la carte et le plein écran sont deux cadrages du même film. On passe de l'un à l'autre d'un seul mouvement de caméra :
  // la ville reste exactement à sa place, rien ne se dédouble, et la puce graphique fait tout (seulement des transform et des opacity).
  const CAMERA = { zoom: 2.3, x: 155.2, y: 684, visee: [320, 420], duree: 620, retour: 500 };   // place du film (1280 × 720) dans l'image verticale (1080 × 2340), voir atelier/meteo/vertical.py
  // Ordinateur (grand) : la carte et le plein écran montrent la même image 16:9, cadrée autrement ; le mouvement est le même.
  function camera(decor, { vide, scene, givre = 0, nuit, versCarte, grand = false, fond = false }) {
    const carte = decor.closest('.mc'), img = decor.querySelector('img.xm-paysage'); if (!img || !Element.prototype.animate) return null;
    const c = decor.getBoundingClientRect(), q = img.getBoundingClientRect(), W = innerWidth, H = grand ? innerHeight : document.documentElement.clientHeight || innerHeight;
    const k = Math.max(q.width / 1280, q.height / 720), f = Math.max(W / 1080, H / 2340), m = grand ? Math.max(W / 1280, H / 720) : CAMERA.zoom * f, tx = (W - 1080 * f) / 2, ty = (H - 2340 * f) * .92, fx = grand ? (W - 1280 * m) * CADRE[0] : tx - CAMERA.x * f * CAMERA.zoom, fy = grand ? (H - 720 * m) * CADRE[1] : ty + CAMERA.y * f;
    const [px, py] = getComputedStyle(img).objectPosition.split(' ').map(x => (parseFloat(x) || 0) / 100), bx = q.left + (q.width - 1280 * k) * px, by = q.top + (q.height - 720 * k) * py;
    const [u, v] = CAMERA.visee, A = [bx + u * k, by + v * k], B = [fx + u * m, fy + v * m], z0 = k / m, mix = (a, b, e) => a + (b - a) * e;
    const plan = document.createElement('div'); plan.className = 'xm-camera-plan'; plan.setAttribute('aria-hidden', 'true');
    const place = (x, y, l, h) => `left:${x}px;top:${y}px;width:${l}px;height:${h}px`;
    const plein = grand ? place(fx, fy, 1280 * m, 720 * m) : place(tx, ty, 1080 * f, 2340 * f);
    plan.innerHTML = `<div class="cam-cadre${grand ? ' cam-grand' : ''}" style="width:${W}px;height:${H}px"><div class="cam-monde${nuit ? ' xm-nuit' : ''}">${grand ? '' : `<img class="cam-ciel" src="${vide}" alt="" style="${place(tx - 756 * f, ty, 2592 * f, 2340 * f)}">`}<img src="${img.currentSrc || img.src}" alt="" style="${place(fx, fy, 1280 * m, 720 * m)}">${grand && !fond ? '' : `<img class="cam-scene" src="${vide}" alt="" style="${plein}">`}</div><i class="cam-voile"></i><i class="cam-ombre"></i></div>`;
    const cadre = plan.firstChild, monde = cadre.firstChild, dessus = grand && !fond ? null : monde.lastChild;
    if (scene) { scene.className = 'cam-scene'; scene.style.cssText = plein; monde.appendChild(scene); }
    if (givre > .01) { const g = document.createElement('i'); g.className = 'cam-givre'; g.style.opacity = givre; cadre.appendChild(g); }
    // le texte de la carte, par-dessus le mouvement
    const texte = carte.cloneNode(true); texte.querySelector('.mc-decor')?.remove(); texte.classList.add('cam-texte'); texte.removeAttribute('data-ciel'); texte.removeAttribute('data-jour'); { const b = carte.getBoundingClientRect(); texte.style.cssText = place(b.left, b.top, b.width, b.height); } if (versCarte) texte.style.opacity = 0; if (grand) texte.querySelectorAll(':scope > :not(.mc-tete)').forEach(e => { e.style.visibility = 'hidden'; }); plan.appendChild(texte);
    const N = 36, ressort = t => (1 - (1 + 8 * t) * Math.exp(-8 * t)) / (1 - 9 * Math.exp(-8)), K = [], M = [], C = [];
    for (let i = 0; i <= N; i++) {
      const e = versCarte ? 1 - ressort(i / N) : ressort(i / N), x = mix(c.left, 0, e), y = mix(c.top, 0, e), sx = mix(c.width, W, e) / W, sy = mix(c.height, H, e) / H, z = mix(z0, 1, e), rr = 26 * (1 - e);
      K.push({ transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})` }); C.push({ borderRadius: `${rr / sx}px / ${rr / sy}px` });
      M.push({ transform: `translate(${(mix(A[0], B[0], e) - z * B[0] - x) / sx}px, ${(mix(A[1], B[1], e) - z * B[1] - y) / sy}px) scale(${z / sx}, ${z / sy})` });
    }
    cadre.style.transform = K[0].transform; cadre.style.borderRadius = C[0].borderRadius; monde.style.transform = M[0].transform;   // dès la première image, tout est à sa place
    const jouer = () => {
      const o = { duration: versCarte ? CAMERA.retour : CAMERA.duree, fill: 'both' }, a = (el, im, x = {}) => el.animate(im, { ...o, ...x }), D = o.duration;
      const tout = [a(cadre, K), a(monde, M)]; a(cadre, C);
      const [voile, ombre] = cadre.querySelectorAll('.cam-voile, .cam-ombre');
      if (versCarte) {
        a(voile, [{ opacity: 0 }, { opacity: 1 }], { duration: D * .6 }); a(ombre, [{ opacity: 1 }, { opacity: 0 }], { duration: D * .6 }); a(texte, [{ opacity: 0 }, { opacity: 1 }], { delay: D * .2, duration: D * .4 });
        if (scene) a(scene, [{ opacity: 1 }, { opacity: 0 }], { delay: D * .12, duration: D * .4 }); if (dessus) a(dessus, [{ opacity: 1 }, { opacity: 0 }], { delay: D * .3, duration: D * .3 });
        const g = cadre.querySelector('.cam-givre'); if (g) a(g, [{ opacity: givre }, { opacity: 0 }], { duration: D * .5 });
      } else {
        a(voile, [{ opacity: 1 }, { opacity: 0 }], { duration: D * .6 }); a(ombre, [{ opacity: 0 }, { opacity: 1 }]); a(texte, [{ opacity: 1 }, { opacity: 0 }], { duration: D * .22 });
        if (dessus) a(dessus, [{ opacity: 0 }, { opacity: 1 }], { duration: D * (grand ? .45 : .3), easing: 'ease-out' });
      }
      return Promise.all(tout.map(x => x.finished)).catch(() => {});
    };
    return { plan, jouer };
  }
  async function grandeMeteo(pos, j, ville) {
    if (document.querySelector('.xm-fenetre') || document.documentElement.classList.contains('vt-meteo')) return;
    const vueEntree = choixIllu(ciel(j.current.weather_code, !!j.current.is_day)[1], !!j.current.is_day, j), vue = matchMedia('(min-width: 900px)').matches ? vueEntree?.large : '';
    // À l'ouverture, le paysage est vide et la promeneuse arrive à pied. Sans vidéo (mouvements réduits, économie de données), elle est déjà là.
    const fixe = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData, arrive = !fixe && !!(vue ? vueEntree?.largeEntree && vueEntree.largeVide : vueEntree?.entree && vueEntree.vide);
    const vueDepart = arrive ? (vue ? vueEntree.largeVide : vueEntree.vide) : vue || vueEntree?.url;
    if (arrive) fetch(vue ? vueEntree.largeEntree : vueEntree.entree).catch(() => {});   // le film se prépare pendant que la caméra avance
    // le paysage est décodé avant de partir : la transition ne montre jamais un trou
    await Promise.race([Promise.all((vue ? [vueDepart, vue.replace('.webp', '-flou.webp')] : [vueDepart]).filter(Boolean).map(u => { const i = new Image(); i.src = u; return i.decode().catch(() => {}); })), new Promise(f => setTimeout(f, 700))]);
    const c = j.current, d = j.daily, h = j.hourly, [txt, type] = ciel(c.weather_code, !!c.is_day), { esc } = R();
    const maintenant = Date.now(), i0 = Math.max(0, h.time.findIndex(t => Date.parse(t) >= maintenant - 36e5));
    const heures = h.time.slice(i0, i0 + 25).map((t, k) => ({ t, temp: h.temperature_2m[i0 + k], code: h.weather_code[i0 + k], pluie: h.precipitation_probability?.[i0 + k], mm: h.precipitation?.[i0 + k] || 0, jour: h.is_day?.[i0 + k] }));
    const min = Math.min(...d.temperature_2m_min), max = Math.max(...d.temperature_2m_max), plage = Math.max(1, max - min);
    const jours = d.time.map((t, k) => ({ nom: k === 0 ? 'Aujourd’hui' : new Date(t).toLocaleDateString('fr-FR', { weekday: 'long' }), code: d.weather_code[k], bas: d.temperature_2m_min[k], haut: d.temperature_2m_max[k], pluie: d.precipitation_probability_max?.[k] }));
    const uv = c.uv_index ?? d.uv_index_max?.[0] ?? null, niveauUV = uv == null ? '' : uv < 3 ? 'Faible' : uv < 6 ? 'Modéré' : uv < 8 ? 'Élevé' : uv < 11 ? 'Très élevé' : 'Extrême';
    const lever = Date.parse(d.sunrise[0]), coucher = Date.parse(d.sunset[0]), k = Math.min(1, Math.max(0, (maintenant - lever) / (coucher - lever)));
    const p3 = h.surface_pressure?.[i0 + 3], tendance = p3 == null ? '' : p3 - c.surface_pressure > 0.8 ? 'en hausse' : c.surface_pressure - p3 > 0.8 ? 'en baisse' : 'stable';
    const vis = c.visibility == null ? null : c.visibility / 1000;
    const pluie12 = heures.slice(0, 12), maxMm = Math.max(0.5, ...pluie12.map(x => x.mm));
    // courbe des températures heure par heure
    const ts = heures.map(x => x.temp), lo = Math.min(...ts), hi = Math.max(...ts), L = 62, pt = (v, i) => [i * L + L / 2, 10 + (hi - v) / Math.max(1, hi - lo) * 34];
    const chemin = ts.map((v, i) => { const [x, y] = pt(v, i); if (!i) return `M${x},${y}`; const [x0, y0] = pt(ts[i - 1], i - 1); return `C${x0 + L / 2},${y0} ${x - L / 2},${y} ${x},${y}`; }).join(' ');
    const tete = `<div class="xm-actuel"><span class="xm-lieu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>${esc(ville || 'Chez vous')}</span><div class="xm-gros">${Math.round(c.temperature_2m)}°</div><b>${txt}</b><span>↑ ${Math.round(d.temperature_2m_max[0])}°  ↓ ${Math.round(d.temperature_2m_min[0])}° · ressenti ${Math.round(c.apparent_temperature)}°</span><p class="xm-resume">${resume(heures, c)}</p></div>`;
    const carte = (titre, ic, corps, cls = '') => `<div class="xm-bloc xm-carte ${cls}"><h3><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg>${titre}</h3>${corps}</div>`;
    const fond = document.createElement('div'); fond.className = 'xm-fenetre'; fond.setAttribute('role', 'dialog'); fond.setAttribute('aria-modal', 'true'); fond.setAttribute('aria-label', `Météo à ${ville || 'votre position'}`);
    fond.innerHTML = `<div class="xm-ciel${vueEntree ? ' vivant' : ''}" data-ciel="${type}" data-jour="${c.is_day ? 1 : 0}">
      <div class="xm-decor" aria-hidden="true">${vue ? `<img class="xm-illu" src="${vueDepart}" alt="" decoding="async">` : illu(type, !!c.is_day, j) + (vueEntree?.givre ? `<img class="xm-givre" src="${vueEntree.givre}" alt="" decoding="async">` : '')}</div>
      <div class="xm-scene-texte">${tete}</div>
      <div class="xm-haut"><button type="button" class="icone-bouton xm-fermer" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><button type="button" class="bouton discret xm-changer">Changer de ville</button></div>
      ${!vue && vueEntree?.givre ? `<i class="xm-givre-haut" aria-hidden="true"><img src="${vueEntree.givre}" alt="" decoding="async"></i>` : ''}
      <div class="xm-contenu">
        <div class="xm-mobile-tete">${tete}</div>
        <section class="xm-bloc xm-apparait xm-b-heures">${!vue && vueEntree?.givre ? `<i class="xm-verre" aria-hidden="true"><img src="${vueEntree.givre}" alt="" decoding="async"></i>` : ''}<h3><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>Prochaines 24 heures</h3>
          <div class="xm-heures"><svg class="xm-courbe" width="${heures.length * L}" height="54" aria-hidden="true"><defs><linearGradient id="xm-grad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path class="xm-aire" d="${chemin} L${(heures.length - 1) * L + L / 2},54 L${L / 2},54 Z"/><path class="xm-ligne" d="${chemin}"/>${ts.map((v, i) => `<circle cx="${pt(v, i)[0]}" cy="${pt(v, i)[1]}" r="3"/>`).join('')}</svg>
          ${heures.map((x, i) => `<div><b>${Math.round(x.temp)}°</b>${iconeMeteo(ciel(x.code, !!x.jour)[1], !!x.jour, 36)}<em>${(x.pluie ?? 0) >= 10 ? `${x.pluie} %` : ''}</em><small>${i === 0 ? 'Maint.' : new Date(x.t).getHours() + ' h'}</small></div>`).join('')}</div></section>
        ${pluie12.some(x => x.mm > 0) ? `<section class="xm-bloc xm-apparait xm-b-pluie"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>Précipitations (12 h)</h3><div class="xm-barres-pluie">${pluie12.map((x, i) => `<div title="${x.mm} mm"><i style="height:${Math.max(4, x.mm / maxMm * 100)}%;${x.mm ? '' : 'opacity:.25'}"></i><small>${i % 3 === 0 ? (i ? new Date(x.t).getHours() + ' h' : 'Maint.') : ''}</small></div>`).join('')}</div><small class="xm-note">Total aujourd’hui : ${d.precipitation_sum?.[0] ?? 0} mm</small></section>` : ''}
        <section class="xm-bloc xm-apparait xm-b-jours"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>7 jours</h3><ul class="xm-jours">${jours.map(x => `<li><span>${esc(x.nom)}</span>${iconeMeteo(ciel(x.code)[1], true, 40)}<em>${(x.pluie ?? 0) >= 10 ? `${x.pluie} %` : ''}</em><small>${Math.round(x.bas)}°</small><i class="xm-barre"><b style="left:${(x.bas - min) / plage * 100}%;right:${(max - x.haut) / plage * 100}%"></b></i><small>${Math.round(x.haut)}°</small></li>`).join('')}</ul></section>
        <div class="xm-details">
          ${carte('Vent', '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>', `<div class="xm-boussole"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><text x="50" y="16">N</text><text x="88" y="54">E</text><text x="50" y="94">S</text><text x="12" y="54">O</text><g style="transform:rotate(${c.wind_direction_10m + 180}deg);transform-origin:50px 50px"><path class="xm-fleche" d="M50 18 L57 50 L50 44 L43 50 Z"/></g></svg><div><b>${Math.round(c.wind_speed_10m)}</b><small>km/h</small></div></div><small>Vient du ${pointsCardinaux(c.wind_direction_10m)} · rafales ${Math.round(c.wind_gusts_10m ?? c.wind_speed_10m)} km/h</small>`)}
          ${carte('Lever et coucher', '<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v3M4.9 9.9l2 2M19.1 9.9l-2 2"/>', `<svg class="xm-arc" viewBox="0 0 200 90" aria-hidden="true"><path class="xm-arc-fond" d="M10 80 A90 70 0 0 1 190 80"/><path class="xm-arc-fait" d="M10 80 A90 70 0 0 1 190 80" style="stroke-dasharray:${(k * 245).toFixed(0)} 400"/><line x1="0" y1="80" x2="200" y2="80"/>${c.is_day ? `<circle class="xm-arc-soleil" cx="${(100 - 90 * Math.cos(Math.PI * k)).toFixed(1)}" cy="${(80 - 70 * Math.sin(Math.PI * k)).toFixed(1)}" r="7"/>` : ''}</svg><div class="xm-deux"><span>Lever <b>${heure(d.sunrise[0])}</b></span><span>Coucher <b>${heure(d.sunset[0])}</b></span></div>`)}
          ${carte('Indice UV', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>', `<b class="xm-grand">${uv == null ? '—' : Math.round(uv)}</b><small>${niveauUV}</small><i class="xm-jauge"><b style="left:${Math.min(100, (uv || 0) / 11 * 100)}%"></b></i><small class="xm-note">Max aujourd’hui : ${Math.round(d.uv_index_max?.[0] ?? 0)}</small>`)}
          ${carte('Humidité', '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>', `<b class="xm-grand">${Math.round(c.relative_humidity_2m)} %</b><i class="xm-jauge xm-jauge-eau"><b style="left:${c.relative_humidity_2m}%"></b></i><small class="xm-note">Point de rosée : ${Math.round(c.dew_point_2m ?? 0)}°</small>`)}
          ${carte('Qualité de l’air', '<path d="M3 12h13a3 3 0 1 0-3-3M3 16h9a3 3 0 1 1-3 3"/>', `<b class="xm-grand xm-air-valeur">…</b><small class="xm-air-niveau">Chargement</small><i class="xm-jauge xm-jauge-air"><b class="xm-air-repere" style="left:0%"></b></i><small class="xm-note xm-air-detail">Indice européen</small>`, 'xm-air')}
          ${carte('Pression', '<circle cx="12" cy="12" r="9"/><path d="M12 12l4-4"/>', `<b class="xm-grand">${Math.round(c.surface_pressure ?? 0)}</b><small>hPa · ${tendance || '—'}</small>`)}
          ${carte('Ressenti', '<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0z"/>', `<b class="xm-grand">${Math.round(c.apparent_temperature)}°</b><small class="xm-note">${Math.round(c.apparent_temperature) < Math.round(c.temperature_2m) ? 'À cause du vent.' : Math.round(c.apparent_temperature) > Math.round(c.temperature_2m) ? 'À cause de l’humidité.' : 'Proche de la température réelle.'}</small>`)}
          ${carte('Visibilité', '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', `<b class="xm-grand">${vis == null ? '—' : vis >= 10 ? Math.round(vis) : vis.toFixed(1)}</b><small>km · ${vis == null ? '' : vis >= 10 ? 'excellente' : vis >= 4 ? 'bonne' : vis >= 1 ? 'réduite' : 'très faible'}</small>`)}
        </div>
        <p class="xm-credit">Prévisions et qualité de l’air <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · lieu © OpenStreetMap</p>
      </div></div>`;
    const carteAccueil = () => { const e = document.querySelector('.mc-decor'); if (!e) return null; const q = e.getBoundingClientRect(); return q.bottom > 0 && q.top < innerHeight && q.width ? e : null; };
    if (vue) fond.classList.add('immersive'); else fond.classList.add('xm-plein');
    const illuFixe = fond.querySelector('.xm-decor .xm-illu'); if (illuFixe && !vue && vueEntree) illuFixe.src = vueDepart;
    let retirerVerre = () => {};
    const large = matchMedia('(min-width: 900px)').matches;
    const vole = !matchMedia('(prefers-reduced-motion: reduce)').matches && (vue || vueEntree?.url) && carteAccueil() ? camera(carteAccueil(), { vide: vueDepart, nuit: !vue && vueEntree.nuit, versCarte: false, grand: !!vue, fond: arrive }) : null;
    const videoCarte = () => [...(carteAccueil()?.querySelectorAll('video') || [])].find(v => v.readyState > 1), instant = videoCarte()?.currentTime || 0;   // le plein écran reprend la vidéo de la carte à la même image
    const envol = async () => {   // la caméra avance ; les prévisions arrivent par-dessus, puis la vraie scène prend la place
      fond.classList.add('xm-vol'); document.body.append(vole.plan, fond); fond.querySelector('.xm-decor .xm-illu')?.classList.add('ok', 'vite'); if (vue) retirerVerre = poserVerre(fond, vue, !!c.is_day);
      await Promise.all([...vole.plan.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
      await vole.jouer(); if (!fond.isConnected) return vole.plan.remove();
      await fond.querySelector('.xm-decor .xm-illu')?.decode().catch(() => {}); fond.classList.remove('xm-vol'); fond.classList.add('posee'); document.body.classList.add('x-sans-defilement'); requestAnimationFrame(() => requestAnimationFrame(() => vole.plan.remove()));
    };
    const ouverte = vole ? envol() : metamorphose(carteAccueil(), () => fond.isConnected ? fond.querySelector('.xm-decor') : null, () => { fond.querySelector('.xm-illu')?.classList.add('ok', 'vite'); document.body.appendChild(fond); document.body.classList.add('x-sans-defilement'); if (vue) retirerVerre = poserVerre(fond, vue, !!c.is_day); });
    let scene = null, partie = false; ouverte.then(() => { if (!partie) scene = animerCiel(fond.querySelector('.xm-decor'), type, !!c.is_day, j, arrive, !!vue, arrive ? 0 : instant); });
    // les cartes apparaissent l'une après l'autre
    fond.querySelectorAll('.xm-apparait, .xm-carte').forEach((el, i) => el.style.animationDelay = `${(vole ? vue ? .36 : .24 : .08) + i * 0.045}s`);
    // l'heure actuelle au début de la bande horaire
    qualiteAir(pos).then(q => {
      const v = q?.european_aqi ?? null, [n, x] = niveauAir(v);
      fond.querySelector('.xm-air-valeur').textContent = v == null ? '—' : Math.round(v);
      fond.querySelector('.xm-air-niveau').textContent = v == null ? 'Indisponible' : n;
      fond.querySelector('.xm-air-repere').style.left = `${x * 100}%`;
      if (q) fond.querySelector('.xm-air-detail').textContent = `PM2,5 : ${Math.round(q.pm2_5 ?? 0)} · PM10 : ${Math.round(q.pm10 ?? 0)}`;
    });
    // téléphone : en faisant défiler les prévisions, le paysage se givre puis s'arrête ; tout est fait par la puce graphique (deux images qui glissent), jamais de flou calculé
    const contenu = fond.querySelector('.xm-contenu');
    if (!large) givrer(fond, contenu, oui => scene?.couvrir(oui));
    const fermer = () => {
      if (partie) return; partie = true; removeEventListener('keydown', cl); retirerVerre();
      const finir = () => { scene?.arreter(); fond.remove(); document.body.classList.remove('x-sans-defilement'); };
      fond.classList.remove('posee');
      const doux = !matchMedia('(prefers-reduced-motion: reduce)').matches && (vue || vueEntree?.url);
      if (doux && vue) document.body.classList.remove('x-sans-defilement');   // la barre de défilement revient avant qu'on mesure la carte
      const retour = doux && carteAccueil();
      if (retour) {   // la caméra recule jusqu'à la carte, à partir de l'image exacte qui est à l'écran
        const v = [...fond.querySelectorAll('.xm-decor video')].find(x => x.readyState > 1 && !x.classList.contains('fini') && x.matches('.ok, .dessous')); let image = null;
        if (v?.videoWidth) { image = document.createElement('canvas'); image.width = Math.min(v.videoWidth, Math.round(innerWidth * devicePixelRatio)); image.height = image.width * v.videoHeight / v.videoWidth; try { image.getContext('2d').drawImage(v, 0, 0, image.width, image.height); } catch { image = null; } }
        const g = fond.querySelector('.xm-givre'), plan = camera(retour, { vide: vueEntree.url, scene: image, givre: g ? +getComputedStyle(g).opacity : 0, nuit: !vue && vueEntree.nuit, versCarte: true, grand: !!vue });
        if (plan) {
          const gi = plan.plan.querySelector('.cam-givre'); if (gi) gi.style.backgroundImage = `url("${vueEntree.givre}")`;
          fond.before(plan.plan); document.body.classList.remove('x-sans-defilement'); fond.classList.add('xm-vol'); fond.style.pointerEvents = 'none'; scene?.arreter();
          fond.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' }).finished.catch(() => {}).then(() => fond.remove());
          if (vue) return void requestAnimationFrame(() => requestAnimationFrame(() => plan.jouer().then(() => plan.plan.remove())));   // la page se redessine d'abord, cachée derrière
          return void plan.jouer().then(() => plan.plan.remove());
        }
      }
      if (document.startViewTransition && carteAccueil()) return void metamorphose(fond.querySelector('.xm-decor'), carteAccueil, finir);
      fond.classList.add('xm-sort'); setTimeout(finir, 280);
    };
    const cl = e => { if (e.key === 'Escape') fermer(); };
    addEventListener('keydown', cl);
    fond.querySelector('.xm-fermer').onclick = fermer;
    fond.addEventListener('click', e => { if (e.target === fond) fermer(); });
    fond.querySelector('.xm-changer').onclick = () => { fermer(); fenetreLieu(() => { meteo(document.getElementById('x-meteo')); meteoAccueil(document.getElementById('x-ciel-accueil')); }); };
    fond.querySelector('.xm-fermer').focus({ preventScroll: true });
  }
  async function pageBrief(id) {
    const { main, esc, lienArticle, etat } = R();
    document.title = 'Le brief — Radar Futur';
    main.innerHTML = '<div class="page-simple"><p>Chargement du brief…</p></div>';
    await charger();
    const b = donnees.briefs.find(x => x.id === id) || donnees.brief;
    const n = suivis.nouveautes().filter(x => x.nouveaux.length), m = motDuJour();
    const quel = b && (b.jour === jour() ? '' : new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(b.le)) + ', '), duree = b && R().voix()[b.id]?.d, editions = b ? memeJour(b) : [];
    main.innerHTML = `<div class="x-brief">
      <header class="x-brief-tete"><h1>${salut()}</h1><p>${b ? `${esc(nomEdition(b))} · ${esc(quel)}${heureEdition(b)}` : 'Trois rendez-vous par jour : 6 h, 12 h 30 et 19 h.'}</p></header>
      ${b ? `<div class="x-ecoute"><button type="button" class="x-ecoute-play" id="x-ecouter" data-voix="${esc(b.id)}" aria-label="Écouter ${esc(nomEdition(b).toLowerCase())}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button><span>${duree ? `${Math.max(1, Math.round(duree / 60))} min` : R().pluriel(b.sujets.length, 'sujet')}</span>
        ${editions.length > 1 ? `<div class="segments x-editions" role="group" aria-label="Les éditions du jour">${editions.map(x => `<button type="button" data-edition="${esc(x.id)}" aria-pressed="${x.id === b.id}">${COURTS[x.slot]}</button>`).join('')}</div>` : ''}</div>` : ''}
      <div class="x-brief-grille">
        <div class="x-tuile lentille x-tuile-meteo" id="x-meteo"></div>
        ${n.length ? `<a class="x-tuile lentille" href="#/suivis"><span class="x-etiquette">Vos suivis</span><b>${R().pluriel(n.reduce((s, x) => s + x.nouveaux.length, 0), 'nouvelle')}</b><small>${esc(n.map(x => x.p.nom).slice(0, 3).join(', '))}</small></a>` : ''}
        ${m ? `<a class="x-tuile lentille" href="${m.article ? lienArticle(m.article) : '#/labo'}"><span class="x-etiquette">Le mot du jour</span><b>${esc(m.terme)}</b><small>${esc(m.definition)}</small></a>` : ''}
      </div>
      ${b ? `
      <ol class="x-brief-sujets">${b.sujets.map((s, i) => { const a = etat.articles.find(x => x.id === s.id); const img = a?.image && !a.image.texte ? a.image.url : a?.image?.texte ? '' : s.image; return `<li class="lentille${img ? '' : ' sans-img'}"><span class="x-num">${i + 1}</span>${img ? `<span class="x-sujet-img">${R().imgPhoto(img, 400, 'loading="lazy"')}</span>` : ''}<div><h2>${esc(enChiffres(s.titre))}</h2><p>${esc(enChiffres(s.texte))}</p>${a ? `<a class="lien-fleche" href="${lienArticle(a)}">Lire l’article</a>` : ''}</div></li>`; }).join('')}</ol>
      <p class="mention-ia">Écrit par l’IA à partir des articles du site.</p>` : ''}
    </div>`;
    meteo(document.getElementById('x-meteo'));
    main.querySelectorAll('[data-edition]').forEach(x => x.addEventListener('click', () => { if (x.dataset.edition !== b.id) pageBrief(x.dataset.edition); }));
    document.getElementById('x-ecouter')?.addEventListener('click', () => R().lecteur.basculer(pseudoArticle(b))); R().lecteur.majEcouter?.();
    // la voix du brief se prépare en arrière-plan : elle démarre tout de suite au clic
    if (b && !navigator.connection?.saveData) setTimeout(() => R().prechargerVoix?.(pseudoArticle(b)), 1500);
  }
  function pageSuivis() {
    const { main, esc, lienArticle, dateRelative } = R();
    document.title = 'Vos suivis — Radar Futur';
    const n = suivis.nouveautes();
    const vus = R().memoire.lire('suivis-vus', {});
    main.innerHTML = `<header class="tete-page"><h1>Vos suivis</h1><p>Touchez « Suivre » sur la fiche d’un produit : ses dernières actus sont rassemblées ici.</p></header>
      ${n.length ? n.map(({ p, l }) => `<section class="section x-suivi-bloc"><div class="tete-section"><h2>${esc(p.nom)}</h2>${boutonSuivre(p.nom, p.cat, p.id)}</div>
        ${l.length ? `<ul class="x-suivi-liste">${l.slice(0, 8).map(a => `<li class="${vus[a.id] ? '' : 'neuf'}"><a href="${lienArticle(a)}"><b>${esc(a.titre)}</b><small>${dateRelative(a.date)}</small></a></li>`).join('')}</ul>` : '<p class="aide">Pas encore d’actu sur ce produit. Vous serez prévenu ici.</p>'}
        <a class="lien-fleche" href="#/produit/${esc(p.cat)}/${esc(p.id)}">Voir la fiche</a></section>`).join('') : '<div class="vide"><strong>Aucun produit suivi pour l’instant</strong>Choisissez-en un dans le comparateur : ses prochaines actus arriveront ici.<br><a class="bouton plein" style="margin-top:16px" href="#/comparateur">Ouvrir le comparateur</a></div>'}`;
    for (const { l } of n) for (const a of l) vus[a.id] = 1;
    R().memoire.ecrire('suivis-vus', Object.fromEntries(Object.entries(vus).slice(-1000)));
  }

  /* =================== Notifications de l'application (même fermée) =================== */
  const ALERTES = 'https://radar-futur-alertes.nolann-nxt.workers.dev/';
  const alertesPossibles = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const poster = async (chemin, corps) => { const r = await fetch(ALERTES + chemin, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.erreur || `Erreur ${r.status}`); return d; };
  const octets = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - t.length % 4) % 4)), c => c.charCodeAt(0));
  const choixAlertes = () => ({ brief: true, infos: true, ...R().memoire.lire('alertes', {}) });
  async function abonner() {
    const reg = await navigator.serviceWorker.ready, { cle } = await (await fetch(`${ALERTES}cle`)).json();
    let a = await reg.pushManager.getSubscription();
    // une ancienne clé ne marcherait plus : on recommence l'abonnement avec la bonne
    if (a) { const k = a.options.applicationServerKey, n = octets(cle); if (!k || new Uint8Array(k).some((x, i) => x !== n[i])) { await a.unsubscribe(); a = null; } }
    a = a || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) });
    await poster('abonner', { abonnement: a.toJSON(), ...choixAlertes() });
    R().memoire.ecrire('alertes-le', new Date().toDateString());
    return a;
  }
  const abonnement = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;
  // Notifications déjà autorisées autrefois : l'abonnement manquait, on le crée tout seul (puis on le rafraîchit une fois par jour).
  async function entretenirAlertes() {
    if (!alertesPossibles() || Notification.permission !== 'granted' || R().memoire.lire('alertes-coupees', false)) return;
    if (R().memoire.lire('alertes-le', '') === new Date().toDateString() && await abonnement()) return;
    await abonner().catch(() => {});
  }
  // vraie appli Android : c'est elle qui surveille et qui prévient, le site ne fait que transmettre le choix
  function alertesNatives(bloc) {
    const lire = () => ({ brief: false, infos: false, ...R().memoire.lire('alertes-natif', {}) });
    const dessiner = message => { const c = lire(), l = (k, t, d) => `<div class="reglage"><span>${t}<small>${d}</small></span><div class="segments" data-alerte="${k}"><button type="button" data-v="0" aria-pressed="${!c[k]}">Non</button><button type="button" data-v="1" aria-pressed="${!!c[k]}">Oui</button></div></div>`;
      bloc.innerHTML = `<h3>Notifications</h3><p class="aide">Elles arrivent même quand l’application est fermée. Jamais la nuit, et 5 grosses annonces par jour au plus.</p>${l('brief', 'Brief du matin', 'Quand il vient de paraître')}${l('infos', 'Grosses annonces', 'Choisies par le robot')}<p class="aide" role="status">${message || ''}</p>`; };
    bloc.addEventListener('click', e => { const s = e.target.closest('[data-alerte] button'); if (!s) return;
      const c = { ...lire(), [s.parentNode.dataset.alerte]: s.dataset.v === '1' }; R().memoire.ecrire('alertes-natif', c); dessiner(); window.RadarNatif.postMessage(JSON.stringify({ a: 'alertes', ...c })); });
    addEventListener('radar-natif', e => { if (e.detail.t !== 'alertes' || e.detail.v !== 'refus') return; R().memoire.ecrire('alertes-natif', { brief: false, infos: false }); dessiner('Autorisation refusée. Vous pouvez l’accorder dans les réglages Android de Radar Futur.'); });
    dessiner();
  }
  function reglagesAlertes() {
    const corps = document.querySelector('#reglages .feuille-corps'); if (!corps || document.getElementById('x-alertes')) return;
    const h = [...corps.querySelectorAll('h3')].find(x => /Mes données/.test(x.textContent));
    const bloc = document.createElement('div'); bloc.id = 'x-alertes'; corps.insertBefore(bloc, h || null);
    if (window.RadarNatif) return alertesNatives(bloc);
    const oui = v => v ? 'true' : 'false';
    async function dessiner(message) {
      const actif = alertesPossibles() && Notification.permission === 'granted' && !!(await abonnement()), c = choixAlertes();
      const refus = alertesPossibles() && Notification.permission === 'denied';
      bloc.innerHTML = `<h3>Notifications</h3>
        <p class="aide">${!alertesPossibles() ? 'Ce navigateur ne les permet pas. Sur iPhone, installez d’abord l’application sur l’écran d’accueil.' : refus ? 'Elles sont bloquées. Ouvrez les réglages de l’application Radar Futur sur votre téléphone, puis autorisez les notifications.' : 'Elles arrivent même quand l’application est fermée. Jamais la nuit, et 5 grosses annonces par jour au plus.'}</p>
        ${alertesPossibles() && !refus ? (actif ? `
        <div class="reglage"><span>Brief du matin<small>Quand il vient de paraître</small></span><div class="segments" data-alerte="brief"><button type="button" data-v="0" aria-pressed="${oui(!c.brief)}">Non</button><button type="button" data-v="1" aria-pressed="${oui(c.brief)}">Oui</button></div></div>
        <div class="reglage"><span>Grosses annonces<small>Choisies par le robot</small></span><div class="segments" data-alerte="infos"><button type="button" data-v="0" aria-pressed="${oui(!c.infos)}">Non</button><button type="button" data-v="1" aria-pressed="${oui(c.infos)}">Oui</button></div></div>
        <div class="x-alerte-etat"><button type="button" class="bouton" data-a="essai">M’envoyer un essai</button><button type="button" class="bouton discret" data-a="couper">Tout couper</button></div>` : '<button type="button" class="bouton plein" data-a="activer">Activer les notifications</button>') : ''}
        <p class="aide" role="status">${message ? R().esc(message) : ''}</p>`;
    }
    bloc.addEventListener('click', async e => {
      const s = e.target.closest('[data-alerte] button'), b = e.target.closest('[data-a]'); if (!s && !b) return;
      try {
        if (s) { R().memoire.ecrire('alertes', { ...choixAlertes(), [s.parentNode.dataset.alerte]: s.dataset.v === '1' }); await abonner(); await dessiner(); return; }
        b.disabled = true;
        if (b.dataset.a === 'activer') {
          if (await Notification.requestPermission() !== 'granted') { await dessiner('Autorisation refusée.'); return; }
          R().memoire.ecrire('alertes-coupees', false); await abonner(); await dessiner('C’est activé sur cet appareil.');
        } else if (b.dataset.a === 'essai') { const a = await abonner(); await poster('essai', { endpoint: a.endpoint }); await dessiner('Envoyé : la notification arrive dans quelques secondes.'); }
        else { const a = await abonnement(); R().memoire.ecrire('alertes-coupees', true); if (a) { await poster('desabonner', { endpoint: a.endpoint }).catch(() => {}); await a.unsubscribe(); } await dessiner('Notifications coupées sur cet appareil.'); }
      } catch (x) { await dessiner(`Ça n’a pas marché : ${x.message}`); }
    });
    dessiner(); document.getElementById('bouton-reglages')?.addEventListener('click', () => dessiner());
  }

  /* =================== Menu « Tout » : sur téléphone, chaque outil du site =================== */
  const TRAITS = { boussole: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>', temps: '<path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5"/><path d="M4 4v4.5h4.5M12 8v4.5l3 1.8"/>', monde: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5s1.2-6.1 3.8-8.5z"/>', liste: '<path d="M4 6h16M4 12h16M4 18h10"/>', son: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3"/>', story: '<rect x="7" y="3.5" width="10" height="17" rx="3"/><path d="M3.5 7v10M20.5 7v10"/>', frise: '<path d="M3 12h18"/><circle cx="7" cy="12" r="2.2"/><circle cx="14" cy="12" r="2.2"/><path d="M7 9.800V5M14 14.200V19"/>', duel: '<path d="M8 4v16M16 4v16M4 8h8M12 16h8"/>', prix: '<path d="M4 7l6 6 4-4 6 7"/><path d="M20 11.500V16h-4.500"/>', conseil: '<path d="M5 5h14v10H10l-5 4z"/><path d="M9.500 9.800h5"/>', cloche: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>', coeur: '<path d="M6 4h12v17l-6-4-6 4z"/>' };
  const OUTILS = [['Explorer et comprendre', [['explorer', 'boussole', 'Explorer', 'Une marque ou un produit raconté de A à Z'], ['explorer/voyage', 'temps', 'Voyage dans le temps', 'Un produit d’hier face à celui d’aujourd’hui'], ['histoire', 'frise', 'Histoire d’une techno', 'De l’invention à maintenant'], ['carte', 'monde', 'Carte du monde', 'Où se passe l’actu']]],
    ['Suivre l’actu', [['brief', 'son', 'Brief du matin', 'L’essentiel en 3 minutes'], ['stories', 'story', 'Stories', 'Les titres en images'], ['actus', 'liste', 'Toutes les actus', 'Avec les archives'], ['suivis', 'cloche', 'Mes suivis', 'Vos produits à la trace']]],
    ['Choisir et acheter', [['conseiller', 'conseil', 'Conseiller d’achat', 'Quelques questions, un choix'], ['comparatifs', 'duel', 'Comparatifs', 'Face à face détaillés'], ['prix', 'prix', 'Baisses de prix', 'Repérées ces 14 jours'], ['favoris', 'coeur', 'Mes favoris', 'Lisibles hors connexion']]]];
  function menuTout() {
    const { esc, etat } = R(), f = R().ouvrirFeuille('Tout Radar Futur');
    f.querySelector('.feuille-corps').innerHTML = OUTILS.map(([t, l]) => `<h3 class="mt-titre">${t}</h3><div class="mt-grille">${l.map(([p, i, n, d]) => `<a class="mt-tuile" href="#/${p}"><svg viewBox="0 0 24 24" aria-hidden="true">${TRAITS[i]}</svg><b>${n}</b><small>${d}</small></a>`).join('')}</div>`).join('')
      + `<h3 class="mt-titre">Rubriques</h3><div class="mt-rubs">${etat.rubriques.map(r => `<a class="puce" href="#/rubrique/${esc(r.id)}">${esc(r.nom)}</a>`).join('')}</div>`;
    f.addEventListener('click', e => { const a = e.target.closest('a'); if (a) R().fermerFeuille(); });
  }

  /* =================== Dictée vocale pour l'assistant =================== */
  function dictee() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const form = document.getElementById('assistant-form'); if (!Rec || !form || form.querySelector('.x-micro')) return;
    const champ = document.getElementById('assistant-question');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'icone-bouton x-micro'; b.setAttribute('aria-label', 'Dicter la question');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
    form.insertBefore(b, form.querySelector('button[type="submit"]'));
    let rec = null;
    b.onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new Rec(); rec.lang = 'fr-FR'; rec.interimResults = true; rec.maxAlternatives = 1;
      b.classList.add('ecoute'); document.body.classList.add('ia-reflechit');
      rec.onresult = e => { champ.value = [...e.results].map(r => r[0].transcript).join(''); if (e.results[e.results.length - 1].isFinal) { rec.stop(); form.requestSubmit(); } };
      rec.onend = () => { b.classList.remove('ecoute'); document.body.classList.remove('ia-reflechit'); rec = null; };
      rec.onerror = () => R().toast('Micro indisponible');
      rec.start();
    };
  }

  /* =================== Frise : l'histoire d'une techno =================== */
  function dessinerFrise(f) {
    const { esc, lienArticle, etat } = R();
    return `<div class="x-frise"><header><span class="x-etiquette">Frise de l’histoire</span><h2>${esc(f.titre)}</h2>${f.intro ? `<p>${esc(f.intro)}</p>` : ''}</header>
      <ol class="x-frise-liste">${f.etapes.map((e, i) => { const a = e.article && etat.articles.find(x => x.id === e.article); return `<li style="--i:${i}"><span class="x-frise-date">${esc(e.date)}</span><div class="x-frise-carte"><h3>${esc(e.titre)}</h3><p>${esc(e.texte)}</p>
        <div class="x-frise-liens">${a ? `<a href="${lienArticle(a)}">Notre article</a>` : ''}${e.source ? `<a href="${esc(R().lienSur(e.source.url))}" target="_blank" rel="noopener noreferrer">${esc(e.source.nom)}</a>` : ''}</div></div></li>`; }).join('')}
        ${f.avenir ? `<li class="x-frise-avenir" style="--i:${f.etapes.length}"><span class="x-frise-date">Et après ?</span><div class="x-frise-carte"><p>${esc(f.avenir)}</p></div></li>` : ''}</ol>
      <p class="mention-ia">Frise établie par l’IA à partir de recherches sur Internet et des articles du site : vérifiez les dates importantes.</p></div>`;
  }
  async function frise(zone, article, sujet) {
    zone.innerHTML = '<div class="reponse-ia"></div>';
    const fin = R().reflexionIA(zone.firstChild, ['L’IA cherche la technologie au cœur du sujet…', 'Recherche de son histoire sur Internet…', 'Mise en ordre des grandes dates…', 'Dessin de la frise…']);
    try {
      const r = await R().appelIA('frise', article ? { article } : { sujet }).finally(fin);
      zone.innerHTML = dessinerFrise(r.frise);
      const obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vu'); obs.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
      zone.querySelectorAll('.x-frise-liste li').forEach(li => obs.observe(li));
    } catch (e) { zone.innerHTML = `<div class="reponse-ia erreur">${R().esc(e.message)}</div>`; }
  }
  function pageHistoire(p) {
    const { main, esc } = R();
    document.title = 'L’histoire d’une techno — Radar Futur';
    main.innerHTML = `<header class="tete-page"><h1>L’histoire d’une techno</h1><p>Tapez une technologie : l’IA retrace son histoire, de l’invention à aujourd’hui, en s’appuyant sur Internet et les articles du site.</p></header>
      <form class="x-histoire-form lentille" id="x-histoire"><input class="champ" id="x-histoire-q" placeholder="Ex. : le lidar" value="${esc(p || '')}" autocomplete="off"><button class="bouton plein" type="submit">Raconter</button></form>
      <div class="x-suggestions">${['Le smartphone', 'La voiture électrique', 'L’IA générative', 'Les fusées réutilisables', 'La réalité virtuelle', 'Le Wi-Fi'].map(x => `<button type="button" class="bouton discret">${x}</button>`).join('')}</div>
      <div id="x-histoire-zone"></div>`;
    const lancer = q => { if (!q) return; history.replaceState(history.state, '', `#/histoire/${encodeURIComponent(q)}`); frise(document.getElementById('x-histoire-zone'), null, q); };
    document.getElementById('x-histoire').onsubmit = e => { e.preventDefault(); lancer(document.getElementById('x-histoire-q').value.trim()); };
    main.querySelector('.x-suggestions').onclick = e => { const b = e.target.closest('button'); if (b) { document.getElementById('x-histoire-q').value = b.textContent; lancer(b.textContent); } };
    if (p) lancer(p);
  }

  /* =================== Carte du monde des actus =================== */
  const COULEURS = { ia: '#ff3d9a', robotique: '#13b5a6', informatique: '#3b82f6', electronique: '#f59e0b', automobile: '#ef4444', automatisation: '#8b5cf6', spatial: '#6366f1', emergentes: '#22c55e', telecom: '#06b6d4' };
  async function pageCarte(p) {
    const { main, esc, lienArticle, etat, rubrique, dateRelative } = R();
    document.title = 'La carte des actus — Radar Futur';
    const periodes = { '24h': 24, semaine: 168, mois: 720 }, noms = { '24h': '24 h', semaine: '7 jours', mois: '30 jours' };
    let periode = periodes[p] ? p : 'semaine', rub = '', lieux = [], choisi = null, globe = null, astre = 'terre';
    const CIEL = [['soleil', 'Soleil'], ['mercure', 'Mercure'], ['venus', 'Vénus'], ['terre', 'Terre'], ['lune', 'Lune'], ['mars', 'Mars'], ['bennu', 'Astéroïdes'], ['jupiter', 'Jupiter'], ['io', 'Io'], ['ganymede', 'Ganymède'], ['saturne', 'Saturne'], ['titan', 'Titan'], ['uranus', 'Uranus'], ['neptune', 'Neptune'], ['triton', 'Triton'], ['pluton', 'Pluton']], LUNES = { io: 'jupiter', ganymede: 'jupiter', titan: 'saturne', triton: 'neptune' };
    const NOM = Object.fromEntries(CIEL), DEVANT = { mercure: 30, venus: 150, jupiter: -55, neptune: 20, triton: 40, pluton: 176 };
    // Lune et Mars : l'article est posé là où il parle (le cratère de Curiosity, le pôle Sud…), sinon sur l'astre lui-même
    const SITES = {
      lune: [[/p[ôo]le sud|artemis (3|4|iii|iv)|shackleton/i, 'Pôle Sud de la Lune', -84, 5], [/chang.?e.?6/i, 'Bassin Apollo (Chang’e 6)', -41.6, -153.9], [/chang.?e.?5/i, 'Océan des Tempêtes (Chang’e 5)', 43.1, -51.9], [/chandrayaan/i, 'Chandrayaan-3', -69.4, 32.3], [/blue ghost/i, 'Mer des Crises (Blue Ghost)', 18.6, 61.8], [/apollo ?11/i, 'Apollo 11', .67, 23.5], [/satellite|orbite|orbital|lunarlink|r[ée]seau internet|connecter la lune|autour de la lune|survol|artemis (2|ii)\b/i, 'En orbite autour de la Lune', 24, -8], [/./, 'La Lune', 2, 12]],
      mars: [[/curiosity/i, 'Cratère Gale (Curiosity)', -5.4, 137.8], [/perseverance|jezero/i, 'Cratère Jezero (Perseverance)', 18.4, 77.5], [/zhurong|utopia/i, 'Utopia Planitia (Zhurong)', 25.1, 109.9], [/insight/i, 'Elysium Planitia (InSight)', 4.5, 135.6], [/olympus/i, 'Olympus Mons', 18.65, -133.8], [/opportunity/i, 'Meridiani Planum (Opportunity)', -1.9, -5.5], [/./, 'Mars', -6, -38]]
    };
    const texteDe = a => `${a.titre} ${a.chapo || ''} ${a.resume || ''}`;
    // Où se passe l'actu ? L'IA l'a noté en écrivant ; pour les articles plus anciens, on le reconnaît aux mots. Un rover est sur Mars, pas au siège de la NASA.
    const MOTS = { lune: a => /\b(Lune|lunaires?|Artemis|LunarLink)\b/.test(texteDe(a)) && (a.rubrique === 'spatial' || /\b(Lune|lunaires?|Artemis)\b/.test(a.titre)), mars: a => /martien|plan[èe]te rouge|Perseverance|Curiosity/i.test(texteDe(a)) || a.rubrique === 'spatial' && /\b(sur|vers|de|pour|autour de|planète) Mars\b(?! 20)|^Mars\b/.test(texteDe(a)) };
    for (const [k, m] of Object.entries({ bennu: /ast[ée]ro[ïi]de|com[èe]te|\bBennu\b|\bRyugu\b|Hayabusa|OSIRIS|\bPsyche\b/i, soleil: /[ée]ruption solaire|Solar Orbiter|Parker Solar|\bdu Soleil\b|temp[êe]te solaire/, mercure: /plan[èe]te Mercure|BepiColombo/, venus: /\bV[ée]nus\b/, titan: /\bTitan\b.*(Saturne|Dragonfly)|Dragonfly/, ganymede: /Ganym[èe]de/, jupiter: /\bJupiter\b|Europa Clipper|sonde Juice/, saturne: /\bSaturne\b/, uranus: /\bUranus\b/, neptune: /\bNeptune\b/, pluton: /\bPluton\b|New Horizons/ })) MOTS[k] = a => a.rubrique === 'spatial' && m.test(texteDe(a));
    const memoA = new Map(), astreDe = a => { if (memoA.has(a.id)) return memoA.get(a.id); const x = a.lieu?.astre || Object.keys(MOTS).find(k => MOTS[k](a)) || 'terre'; memoA.set(a.id, x); return x; };
    const situer = a => { const k = astreDe(a); if (k === 'terre' || a.lieu?.astre) return a.lieu; const x = SITES[k]?.find(([m]) => m.test(texteDe(a))); return x ? { nom: x[1], lat: x[2], lon: x[3], astre: k } : { nom: NOM[k], lat: k === 'saturne' ? 12 : 4, lon: DEVANT[k] || 0, astre: k }; };
    const surAstre = (k, h) => etat.articles.filter(a => (Date.now() - Date.parse(a.date)) / 36e5 < h && astreDe(a) === k && situer(a));
    main.innerHTML = `<div class="gl"><header class="tete-page gl-tete"><h1>La carte des actus</h1><p id="gl-aide">Touchez un lieu, ou partez vers une autre planète.</p>
        <div class="segments" id="gl-periode">${Object.keys(periodes).map(k => `<button type="button" data-p="${k}" aria-pressed="${k === periode}">${noms[k]}</button>`).join('')}</div></header>
      <div class="gl-scene" id="gl-scene"><div class="gl-astres" id="gl-astres" role="group" aria-label="Choisir l’astre">${CIEL.map(([k, n]) => `<button type="button" data-a="${k}" aria-pressed="${k === 'terre'}"${LUNES[k] ? ' hidden' : ''}><img src="images-site/terre/boule-${k}.webp" alt="" width="44" height="44"><span>${n}</span><b></b></button>`).join('')}</div><div class="gl-arrivee" id="gl-arrivee" aria-live="polite"></div><div class="gl-zoom"><button type="button" data-z="1.7" aria-label="Zoomer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" data-z=".59" aria-label="Dézoomer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button></div></div>
      <div class="gl-rubs" id="gl-rubs" role="group" aria-label="Filtrer par rubrique"></div>
      <section class="gl-liste" id="gl-liste" aria-live="polite"></section>
      <p class="gl-credit">Jour et nuit en temps réel. Nuages : satellites, mis à jour toutes les trois heures, contient des données EUMETSAT modifiées. Terre, Lune et Mars : NASA. Autres planètes : Solar System Scope (CC BY 4.0). Pluton, Triton, Ganymède, Io, Titan et Bennu : projet Celestia (CC BY ; Pluton : CC BY-NC-SA), d’après la NASA et l’USGS. Frontières : Natural Earth. Villes : GeoNames.</p></div>`;
    const el = i => document.getElementById(i), liste = el('gl-liste');
    const ligne = (a, lieu) => `<a class="gl-art" href="${lienArticle(a)}">${a.image?.url ? R().imgPhoto(a.image.url, 240, 'loading="lazy"') : `<i style="--c:${COULEURS[a.rubrique] || '#7b52ff'}"></i>`}<span><b>${esc(a.titre)}</b><small>${lieu ? `${a.lieu.siege ? 'Siège : ' : ''}${esc(a.lieu.nom.split(',')[0])} · ` : `${esc(rubrique(a.rubrique).court)} · `}${dateRelative(a.date)}</small></span></a>`;
    const recents = l => [...l].sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
    function dessinerListe() {
      if (choisi) {
        const arts = recents(choisi.flatMap(l => l.arts)), nom = choisi.length > 1 ? `Autour de ${choisi[0].nom.split(',')[0]}` : choisi[0].nom;
        liste.innerHTML = `<header><button type="button" class="gl-retour" aria-label="Tous les lieux"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${esc(nom)}</h2><span>${arts.length} actu${arts.length > 1 ? 's' : ''}</span></header>${astre === 'terre' && arts.every(a => a.lieu.siege) ? '<p class="gl-siege">Siège de l’entreprise dont on parle</p>' : ''}${arts.slice(0, 40).map(a => ligne(a, choisi.length > 1)).join('')}`;
        liste.querySelector('.gl-retour').onclick = () => { choisi = null; dessinerListe(); globe?.choisir(null); };
        return;
      }
      const tous = recents(lieux.flatMap(l => l.arts));
      if (!tous.length) { liste.innerHTML = astre === 'terre' ? '<p class="aide">Aucune actu située pour ce choix. Essayez une période plus longue.</p>' : `<header><h2>${esc(NOM[astre])}</h2></header><p class="aide">Pas d’actu ici en ce moment. Dès qu’une mission, une découverte ou un lancement en parlera, l’article se posera à l’endroit exact.</p>`; return; }
      liste.innerHTML = `<header><h2>Là où ça bouge</h2><span>${lieux.length} lieu${lieux.length > 1 ? 'x' : ''}</span></header>
        <div class="gl-villes">${lieux.slice(0, 10).map((l, i) => `<button type="button" data-l="${i}"><b>${esc(l.nom.split(',')[0])}</b><span>${l.arts.length}</span></button>`).join('')}</div>${tous.slice(0, 8).map(a => ligne(a, true)).join('')}`;
    }
    function ouvrir(groupe, aller = true) {
      choisi = groupe; dessinerListe(); if (aller) globe?.aller(groupe);
      if (matchMedia('(max-width: 900px)').matches) { const haut = el('gl-scene').getBoundingClientRect().top + scrollY - 78; window.scrollTo({ top: haut, behavior: R().mouvementReduit() ? 'auto' : 'smooth' }); }
      liste.scrollTop = 0;
    }
    function calculer() {
      const mere = LUNES[astre] || astre; for (const [k] of CIEL) { const b = el('gl-astres').querySelector(`[data-a="${k}"]`), n = surAstre(k, periodes[periode]).length; b.querySelector('b').textContent = k === 'terre' ? '' : n || ''; if (LUNES[k]) b.hidden = !n && LUNES[k] !== mere; }
      const dans = surAstre(astre, periodes[periode]).map(a => ({ ...a, lieu: situer(a) })), m = new Map();
      const rubs = etat.rubriques.filter(r => dans.some(a => a.rubrique === r.id)); if (rub && !rubs.some(r => r.id === rub)) rub = '';
      el('gl-rubs').innerHTML = [{ id: '', court: 'Tout' }, ...rubs].map(r => `<button type="button" data-r="${esc(r.id)}" aria-pressed="${r.id === rub}" style="--c:${COULEURS[r.id] || 'var(--texte)'}">${esc(r.court || r.nom)}</button>`).join('');
      for (const a of dans) { if (rub && a.rubrique !== rub) continue; const k = `${a.lieu.lat.toFixed(1)},${a.lieu.lon.toFixed(1)}`; if (!m.has(k)) m.set(k, { nom: a.lieu.nom, lat: a.lieu.lat, lon: a.lieu.lon, arts: [] }); m.get(k).arts.push(a); }
      lieux = [...m.values()].sort((a, b) => b.arts.length - a.arts.length);
      for (const l of lieux) { const n = {}; for (const a of l.arts) n[a.rubrique] = (n[a.rubrique] || 0) + 1; l.couleur = COULEURS[Object.keys(n).sort((a, b) => n[b] - n[a])[0]] || '#7b52ff'; l.n = l.arts.length; }
      choisi = null; dessinerListe(); globe?.donner(lieux);
    }
    liste.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) ouvrir([lieux[b.dataset.l]]); });
    el('gl-periode').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; periode = b.dataset.p; el('gl-periode').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); calculer(); };
    el('gl-rubs').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; const x = el('gl-rubs').scrollLeft; rub = b.dataset.r; calculer(); el('gl-rubs').scrollLeft = x; };
    // Changer d'astre : les listes changent pendant le voyage, les actus se posent à l'arrivée
    el('gl-astres').onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b || b.dataset.a === astre || !globe) return; const vers = b.dataset.a; b.classList.add('charge');
      const arrive = globe.voyager(vers); el('gl-astres').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); el('gl-arrivee').classList.remove('la');
      astre = vers; rub = ''; choisi = null; el('gl-aide').textContent = astre === 'terre' ? 'Touchez un lieu, ou partez vers une autre planète.' : window.RFAstres.ASTRES[astre].dit;
      if (astre !== 'terre' && !surAstre(astre, periodes[periode]).length) { periode = 'mois'; el('gl-periode').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.p === periode))); }
      calculer(); centrer(b); globe.donner([]); try { await arrive; } catch { R().toast('Image de l’astre indisponible, réessayez'); } b.classList.remove('charge'); if (el('gl-scene')) globe.donner(lieux);
    };
    const centrer = b => { const z = el('gl-astres'); setTimeout(() => z.scrollTo({ left: b.offsetLeft - (z.clientWidth - b.offsetWidth) / 2, behavior: R().mouvementReduit() ? 'auto' : 'smooth' }), 60); };
    // le nom de l'astre, écrit en grand pendant qu'on s'en approche
    const milliers = v => v < 1 ? `${Math.round(v * 1000).toLocaleString('fr-FR')} 000 km` : v < 1000 ? `${Math.round(v).toLocaleString('fr-FR')} millions de km` : `${(v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} milliard${v >= 2000 ? 's' : ''} de km`;
    const arrivee = nom => { const z = el('gl-arrivee'); if (!z) return; const { n, dit } = window.RFAstres.ASTRES[nom], d = window.RFAstres.distance(nom); z.innerHTML = `<b>${[...n].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</b><span>${d ? `À ${milliers(d)} de la Terre en ce moment` : nom === 'terre' ? 'De retour à la maison' : esc(dit)}</span>`; z.classList.remove('la'); void z.offsetWidth; z.classList.add('la'); };
    main.querySelector('.gl-zoom').onclick = e => { const b = e.target.closest('[data-z]'); if (b) globe?.zoomer(Number(b.dataset.z)); };
    calculer();
    try {
      if (!window.RFGlobe) await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = `js/globe.js${document.querySelector('script[src*="extras.js"]')?.src.match(/\?.*$/)?.[0] || ''}`; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); });
      const scene = el('gl-scene'); if (!scene) return;
      globe = window.RFGlobe(scene, { choix: g => ouvrir(g, false), calme: R().mouvementReduit(), arrive: arrivee }); globe.donner(lieux); setTimeout(() => ['lune', 'mars'].forEach(a => globe?.preparer(a).catch(() => {})), 2500); requestAnimationFrame(() => { const b = el('gl-astres')?.querySelector('[aria-pressed="true"]'); if (b) centrer(b); });
    } catch { el('gl-scene')?.classList.add('sans-globe'); }
  }

  /* =================== Prix vus dans les bons plans =================== */
  let prixCache = null;
  const chargerPrix = async () => prixCache || (prixCache = (await lireJSON('data/prix.json')) || {});
  const euro = v => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v).replace(/\u202f/g, '\u00a0');
  function resumePrix(e) {
    const recents = e.obs.filter(o => Date.now() - Date.parse(o.date) < 14 * 864e5);
    const meilleur = [...(recents.length ? recents : e.obs)].sort((a, b) => a.prix - b.prix)[0];
    const plusBas = Math.min(...e.obs.map(o => o.prix));
    const baisse = e.lancement && meilleur ? Math.round((1 - meilleur.prix / e.lancement) * 100) : null;
    return { meilleur, plusBas, baisse, recent: recents.length > 0 };
  }
  /** Le meilleur prix neuf relevé ces 14 jours, ou `null`. */
  const prixDuJour = async id => { const e = (await chargerPrix())[id]; if (!e?.obs?.length) return null; const r = resumePrix(e); return r.recent ? r.meilleur.prix : null; };
  function courbe(e) {
    const pts = e.obs.map(o => [Date.parse(o.date), o.prix]); if (e.lancement) pts.unshift([pts[0][0] - 864e5 * 3, e.lancement]);
    if (pts.length < 2) return '';
    const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])) || x0 + 1, y0 = Math.min(...pts.map(p => p[1])) * .95, y1 = Math.max(...pts.map(p => p[1])) * 1.03;
    const X = t => 8 + (t - x0) / Math.max(1, x1 - x0) * 284, Y = v => 92 - (v - y0) / Math.max(1, y1 - y0) * 80;
    const chemin = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(' ');
    return `<svg class="x-courbe" viewBox="0 0 300 100" role="img" aria-label="Évolution des prix vus"><defs><linearGradient id="xg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="rgb(123,82,255)" stop-opacity=".35"/><stop offset="1" stop-color="rgb(123,82,255)" stop-opacity="0"/></linearGradient></defs>
      <path d="${chemin} L${X(pts[pts.length - 1][0]).toFixed(1)} 98 L${X(pts[0][0]).toFixed(1)} 98 Z" fill="url(#xg)"/><path d="${chemin}" fill="none" stroke="rgb(123,82,255)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${pts.map(p => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.2" fill="#fff" stroke="rgb(255,61,154)" stroke-width="2"/>`).join('')}</svg>`;
  }
  async function blocPrix(z, f) {
    if (!z) return;
    const e = (await chargerPrix())[f.id];
    const { esc, lienSur, dateRelative } = R();
    if (!e || !e.obs.length) { z.innerHTML = `<section class="pp-bloc x-prix lentille"><div class="x-prix-vide"><h2>Prix</h2>${f.specs?.prix ? `<b>${euro(f.specs.prix)}</b><span>au lancement</span>` : `<span>${f.aVenir ? 'Pas encore annoncé dans nos sources' : 'Prix de lancement non trouvé dans une source fiable'}</span>`}</div><p class="aide">Aucun bon plan repéré pour l’instant (Dealabs, Les Numériques, Frandroid, Numerama, Clubic).</p></section>`; return; }
    const { meilleur, plusBas, baisse, recent } = resumePrix(e);
    z.innerHTML = `<section class="pp-bloc x-prix lentille"><div class="x-prix-tete"><div><span class="x-etiquette">${recent ? 'Meilleur prix repéré ces 14 jours' : 'Dernier bon plan repéré'}</span>
      <div class="x-prix-gros">${euro(meilleur.prix)}${baisse > 0 ? `<span class="x-baisse">−${baisse} %</span>` : ''}</div>
      <small>${meilleur.marchand ? `chez ${esc(meilleur.marchand)} · ` : ''}vu sur ${esc(meilleur.source)} ${dateRelative(meilleur.date)}${e.lancement ? ` · lancement ${euro(e.lancement)}` : ''} · plus bas vu : ${euro(plusBas)}</small></div>
      <a class="bouton plein" href="${esc(lienSur(meilleur.lien))}" target="_blank" rel="noopener noreferrer">Voir le bon plan</a></div>
      ${courbe(e)}
      <ul class="x-prix-liste">${[...e.obs].reverse().slice(0, 5).map(o => `<li><a href="${esc(lienSur(o.lien))}" target="_blank" rel="noopener noreferrer"><b>${euro(o.prix)}</b><span>${esc(o.titre)}</span><small>${esc(o.source)} · ${dateRelative(o.date)}</small></a></li>`).join('')}</ul>
      <p class="aide">Prix relevés dans les bons plans publiés par la presse et Dealabs : vérifiez le prix chez le marchand avant d’acheter.</p></section>`;
  }
  async function pagePrix() {
    const { main, esc, lienSur, dateRelative } = R();
    document.title = 'Les bons prix du moment — Radar Futur';
    main.innerHTML = '<div class="page-simple"><p>Chargement des prix…</p></div>';
    const base = await chargerPrix();
    const suivisIds = new Set(suivis.liste().map(x => x.id));
    const lignes = Object.entries(base).map(([id, e]) => ({ id, e, ...resumePrix(e) })).filter(x => x.recent && (x.baisse === null ? /\d/.test(x.e.nom) : x.baisse > 0 || suivisIds.has(x.id)))
      // le même produit fiché deux fois (« Flip 7 » et « JBL Flip 7 ») : on garde la fiche au nom complet
      .filter((x, i, l) => { const nu = s => sansAccents(s).replace(/[^a-z0-9]/g, ''), n = nu(x.e.nom); return !l.some((y, j) => j !== i && y.e.cat === x.e.cat && nu(y.e.nom).endsWith(n) && (nu(y.e.nom) !== n || (y.baisse ?? -1) > (x.baisse ?? -1) || ((y.baisse ?? -1) === (x.baisse ?? -1) && j < i))); })
      .sort((a, b) => (suivisIds.has(b.id) - suivisIds.has(a.id)) || ((b.baisse ?? -1) - (a.baisse ?? -1)));
    const cartePrix = ({ id, e, meilleur, baisse }) => `<article class="x-prix-carte lentille${suivisIds.has(id) ? ' suivi' : ''}">
        <div class="x-prix-haut"><b>${esc(e.nom)}</b>${baisse > 0 ? `<span class="x-baisse">−${baisse} %</span>` : ''}</div>
        <div class="x-prix-gros">${euro(meilleur.prix)}</div><small>${meilleur.marchand ? `${esc(meilleur.marchand)} · ` : ''}${esc(meilleur.source)} · ${dateRelative(meilleur.date)}${e.lancement ? ` · lancé à ${euro(e.lancement)}` : ''}</small>
        <div class="x-prix-bas">${courbe(e)}</div><div class="x-actions"><a class="bouton plein" href="${esc(lienSur(meilleur.lien))}" target="_blank" rel="noopener noreferrer">Voir l’offre</a>${e.cat ? `<a class="bouton" href="#/produit/${esc(e.cat)}/${esc(id)}">La fiche</a>` : ''}</div></article>`;
    const baisses = lignes.filter(x => x.baisse > 0 || suivisIds.has(x.id)), autres = lignes.filter(x => !baisses.includes(x));
    main.innerHTML = `<header class="tete-page"><h1>Les bons prix du moment</h1><p>Les meilleurs prix repérés ces 14 jours par la presse et Dealabs, pour les produits du comparateur.</p></header>
      ${lignes.length ? `${baisses.length ? `<section class="section"><div class="tete-section"><h2>En baisse depuis le lancement</h2></div><div class="x-prix-grille">${baisses.map(cartePrix).join('')}</div></section>` : ''}
        ${autres.length ? `<section class="section"><div class="tete-section"><h2>Repérés en bon plan</h2></div><div class="x-prix-grille">${autres.map(cartePrix).join('')}</div></section>` : ''}`
        : '<div class="page-simple"><p>Pas encore de prix repéré : le robot relève les bons plans à chaque passage, revenez un peu plus tard.</p></div>'}`;
  }

  /* =================== Branchements =================== */
  async function accueil() {
    bulles(document.getElementById('x-stories'));
    blocSuivis(document.getElementById('x-suivis'));
    meteoAccueil(document.getElementById('x-ciel-accueil'));
    await charger();
    carteBrief(document.getElementById('x-brief'));
    blocJeux(document.getElementById('x-jeux'));
    surveiller();
  }

  /* ---------- Toutes les actus : la totalité des articles enregistrés (fichier du jour + archives mensuelles) ---------- */
  let toutesCache = null;
  async function chargerToutes() {
    if (toutesCache) return toutesCache;
    const { etat } = R(), vus = new Set(), liste = [];
    const ajouter = l => { for (const a of l || []) if (a?.id && !vus.has(a.id)) { vus.add(a.id); liste.push(a); } };
    ajouter(etat.articles);
    // archives : un fichier par mois (les plus anciens articles quittent le fichier principal)
    const d = new Date(), mois = etat.meta?.archives ? [...etat.meta.archives] : [];
    if (!mois.length) for (let i = 0; i < 2; i++) { const m = new Date(d.getFullYear(), d.getMonth() - i, 1); mois.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`); }
    // les titres suffisent ici : un seul fichier léger, préparé à la publication (sinon, les archives complètes)
    const titres = await fetch(`data/archives-titres.json?v=${Date.now() / 6e4 | 0}`).then(r => r.ok ? r.json() : null).catch(() => null);
    const res = titres?.length ? [titres] : await Promise.all(mois.map(m => fetch(`data/archives/${m}.json`).then(r => r.ok ? r.json() : []).catch(() => [])));
    res.forEach(ajouter);
    liste.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    return (toutesCache = liste);
  }
  async function pageToutes(param) {
    const { main, esc, lienArticle, rubrique, norm, etat, pluriel } = R();
    document.title = 'Toutes les actus — Radar Futur';
    main.innerHTML = `<section class="tt"><header class="tt-tete"><h1>Toutes les actus</h1><p class="tt-compte">Chargement des archives…</p>
      <form class="tt-filtre" role="search"><input class="champ" type="search" placeholder="Un mot, une marque, un produit…" aria-label="Filtrer les actus"></form>
      <div class="puces tt-rubs" role="group" aria-label="Rubriques"></div></header><div class="tt-liste" aria-live="polite"></div><div class="tt-plus"></div></section>`;
    const toutes = await chargerToutes().catch(() => etat.articles);
    if (!document.querySelector('.tt')) return;
    const champ = main.querySelector('.tt-filtre input'), zone = main.querySelector('.tt-liste'), plus = main.querySelector('.tt-plus');
    let rub = param || '', filtre = [], n = 80;
    const rubs = [...new Set(toutes.map(a => a.rubrique).filter(Boolean))];
    const dessinerRubs = () => { main.querySelector('.tt-rubs').innerHTML = `<button type="button" class="puce" data-r="" aria-pressed="${!rub}">Toutes</button>${rubs.map(r => `<button type="button" class="puce" data-r="${esc(r)}" aria-pressed="${rub === r}">${esc(rubrique(r).court)}</button>`).join('')}`; };
    const jourDe = iso => { const t = new Date(iso), a = new Date(); const j = Math.round((new Date(a.toDateString()) - new Date(t.toDateString())) / 864e5);
      return j === 0 ? 'Aujourd’hui' : j === 1 ? 'Hier' : t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(t.getFullYear() !== a.getFullYear() && { year: 'numeric' }) }); };
    const dessiner = () => {
      const q = norm(champ.value.trim()).split(/\s+/).filter(Boolean);
      filtre = toutes.filter(a => (!rub || a.rubrique === rub) && (!q.length || q.every(m => norm(`${a.titre} ${a.resume || ''}`).includes(m))));
      main.querySelector('.tt-compte').textContent = `${filtre.length.toLocaleString('fr-FR')} actu${filtre.length > 1 ? 's' : ''}${rub || q.length ? ` sur ${toutes.length.toLocaleString('fr-FR')}` : ''}${toutes.length ? ` depuis le ${new Date(toutes[toutes.length - 1].date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ''}`;
      let html = '', jour = '';
      for (const a of filtre.slice(0, n)) {
        const j = jourDe(a.date); if (j !== jour) { jour = j; html += `<h2 class="tt-jour">${esc(j.charAt(0).toUpperCase() + j.slice(1))}</h2>`; }
        html += `<a class="tt-ligne" href="${lienArticle(a)}"><time>${new Date(a.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time><span class="tt-texte"><span class="rub">${esc(rubrique(a.rubrique).court)}</span><b>${esc(a.titre)}</b></span></a>`;
      }
      zone.innerHTML = html || '<p class="aide">Aucune actu ne correspond.</p>';
      plus.innerHTML = filtre.length > n ? `<button type="button" class="bouton">Afficher ${Math.min(100, filtre.length - n)} actus de plus</button>` : '';
    };
    dessinerRubs(); dessiner();
    champ.addEventListener('input', () => { n = 80; dessiner(); });
    main.querySelector('.tt-filtre').onsubmit = e => e.preventDefault();
    main.querySelector('.tt-rubs').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; rub = b.dataset.r; n = 80; dessinerRubs(); dessiner(); };
    plus.onclick = e => { if (e.target.closest('button')) { n += 100; dessiner(); } };
  }
  window.RFExtras = { prixDuJour, pages: { brief: pageBrief, actus: pageToutes, suivis: pageSuivis, carte: pageCarte, histoire: pageHistoire, prix: pagePrix, stories: () => { location.hash = '#/'; setTimeout(() => { const g = groupesStories(); if (g.length) ouvrirStories(g, 0); }, 300); } }, accueil, boutonSuivre, suivis, frise, blocPrix };
  const demarrer = () => { reglagesAlertes(); dictee(); document.getElementById('barre-tout')?.addEventListener('click', menuTout); setTimeout(entretenirAlertes, 4000); };
  new MutationObserver(() => { if (document.getElementById('assistant-form') && !document.querySelector('.x-micro')) dictee(); }).observe(document.body, { childList: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
  if (document.getElementById('x-stories')) accueil();   // accueil déjà affiché avant le chargement de ce fichier
  setInterval(() => { if (!document.hidden) surveiller(); }, 120000);
})();
