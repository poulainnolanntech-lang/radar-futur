/* Radar Futur — Explorations immersives (#/explorer) et conseiller d'achat (#/conseiller).
   La page se construit pendant que l'IA écrit : chaque partie apparaît dès qu'elle est terminée. */
(() => {
  'use strict';
  const R = () => window.RF;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => R().esc(String(s ?? ''));
  const enc = encodeURIComponent;
  const reduit = () => R().mouvementReduit();
  const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'sujet';
  const attendre = ms => new Promise(r => setTimeout(r, ms));
  const nf = (n, d = 0) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  let generation = 0;   // change à chaque page : les réponses d'une page quittée n'écrivent plus rien

  /* ---------- JSON en cours d'écriture : on garde les éléments déjà terminés ---------- */
  function jsonPartiel(texte) {
    const s0 = String(texte || ''), i0 = s0.indexOf('{'); if (i0 < 0) return null;
    const s = s0.slice(i0);
    try { return JSON.parse(s.slice(0, s.lastIndexOf('}') + 1)); } catch { /* incomplet */ }
    const pile = []; let chaine = false, echap = false, sur = null;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (chaine) { if (echap) echap = false; else if (c === '\\') echap = true; else if (c === '"') chaine = false; continue; }
      if (c === '"') chaine = true;
      else if (c === '{' || c === '[') pile.push(c === '{' ? '}' : ']');
      else if (c === '}' || c === ']') { pile.pop(); sur = { fin: i + 1, pile: pile.slice() }; if (!pile.length) break; }
      else if (c === ',') sur = { fin: i, pile: pile.slice() };
    }
    if (!sur) return null;
    try { return JSON.parse(s.slice(0, sur.fin) + sur.pile.reverse().join('')); } catch { return null; }
  }
  // un tableau est « fermé » quand un champ écrit après lui existe déjà (ou que l'IA a fini)
  const ferme = (o, cle, ordre, fini) => fini || ordre.slice(ordre.indexOf(cle) + 1).some(k => o && o[k] !== undefined);
  const termines = (o, cle, ordre, fini) => { const l = Array.isArray(o?.[cle]) ? o[cle] : []; return ferme(o, cle, ordre, fini) ? l : l.slice(0, -1); };

  /* ---------- Images de Wikipédia (sans clé, regroupées en une requête) ---------- */
  const memImages = new Map(); let fileImages = [], minuterieImages = 0;
  function imageWiki(titre, taille = 500) {
    taille = [330, 500, 960, 1280].find(t => t >= taille) || 1280;   // tailles standard de Wikimedia (les autres sont limitées)
    titre = String(titre || '').trim(); if (!titre) return Promise.resolve(null);
    const cle = `${titre}|${taille}`;
    if (!memImages.has(cle)) memImages.set(cle, new Promise(ok => { fileImages.push({ titre, taille, ok }); clearTimeout(minuterieImages); minuterieImages = setTimeout(viderImages, 90); }));
    return memImages.get(cle);
  }
  const API = (l, q) => `https://${l}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&${q}`;
  async function lotImages(langue, lot, taille) {
    const j = await fetch(API(langue, `redirects=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=${taille}&titles=${lot.map(x => enc(x.titre)).join('|')}`)).then(r => r.json()).catch(() => null);
    const q = j?.query || {}, res = new Map();
    for (const x of lot) {
      const n = q.normalized?.find(v => v.from === x.titre)?.to || x.titre, r = q.redirects?.find(v => v.from === n)?.to || n;
      const p = q.pages?.find(v => v.title === r);
      if (p?.thumbnail?.source) res.set(x, { url: p.thumbnail.source, fichier: p.pageimage || '', page: `https://${langue}.wikipedia.org/wiki/${enc(r.replace(/ /g, '_'))}`, l: p.thumbnail.width, h: p.thumbnail.height });
    }
    return res;
  }
  async function viderImages() {
    const tout = fileImages; fileImages = [];
    const parTaille = new Map(); tout.forEach(x => { if (!parTaille.has(x.taille)) parTaille.set(x.taille, []); parTaille.get(x.taille).push(x); });
    for (const [taille, liste] of parTaille) {
      let reste = liste;
      for (const langue of ['fr', 'en']) {
        if (!reste.length) break;
        const trouves = new Map();
        for (let i = 0; i < reste.length; i += 40) (await lotImages(langue, reste.slice(i, i + 40), taille)).forEach((v, k) => trouves.set(k, v));
        trouves.forEach((v, k) => k.ok(v));
        reste = reste.filter(x => !trouves.has(x));
      }
      // dernier recours : la recherche de Wikipédia (titre approximatif)
      await Promise.all(reste.map(async x => {
        const j = await fetch(API('fr', `generator=search&gsrlimit=1&gsrsearch=${enc(x.titre)}&prop=pageimages&piprop=thumbnail|name&pithumbsize=${taille}`)).then(r => r.json()).catch(() => null);
        const p = j?.query?.pages?.[0];
        x.ok(p?.thumbnail?.source ? { url: p.thumbnail.source, fichier: p.pageimage || '', page: `https://fr.wikipedia.org/wiki/${enc(p.title.replace(/ /g, '_'))}`, l: p.thumbnail.width, h: p.thumbnail.height } : null);
      }));
    }
  }
  const estLogo = im => /logo|wordmark|\.svg$/i.test(im?.fichier || '') || (im?.l && im?.h && im.l / im.h > 2.6);
  // place une image dans son cadre : jamais étirée (cover pour les photos, contain pour les logos et produits détourés)
  function poserImage(cadre, im, { mode = 'auto', alt = '' } = {}) {
    if (!cadre) return;
    if (!im) { cadre.classList.add('sans-image'); cadre.classList.remove('charge'); return; }
    const img = new Image(); img.alt = alt; img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.src = im.url;
    const logo = estLogo(im);
    cadre.classList.toggle('est-logo', logo || mode === 'contain');
    img.onload = () => { cadre.classList.remove('charge'); cadre.classList.add('pret'); };
    img.onerror = () => { img.remove(); cadre.classList.add('sans-image'); cadre.classList.remove('charge'); };
    cadre.dataset.url = im.url; cadre.dataset.fichier = im.fichier || ''; cadre.dataset.page = im.page || '';
    cadre.replaceChildren(img);
  }
  async function creditImage(fichier) {
    if (!fichier) return '';
    const j = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=extmetadata&titles=File:${enc(fichier)}`).then(r => r.json()).catch(() => null);
    const m = j?.query?.pages?.[0]?.imageinfo?.[0]?.extmetadata; if (!m) return '';
    const net = h => { const d = document.createElement('div'); d.innerHTML = String(h || ''); return d.textContent.replace(/\s+/g, ' ').trim(); };
    const auteur = net(m.Artist?.value).slice(0, 70), lic = net(m.LicenseShortName?.value);
    return [auteur, lic].filter(Boolean).join(' — ');
  }

  /* ---------- Couleur du sujet : lisible en thème clair et sombre ---------- */
  function hsl(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return [262, 85, 52];
    const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2; let h = 0, s = 0;
    if (max !== min) { const d = max - min; s = l > .5 ? d / (2 - max - min) : d / (max + min); h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
  }
  function couleurs(el, hex) {
    const [h, s0] = hsl(hex), s = Math.max(s0, 46);
    el.style.setProperty('--ex-h', h); el.style.setProperty('--ex-s', `${s}%`);
    el.style.setProperty('--ex-c-clair', `hsl(${h} ${s}% 42%)`);
    el.style.setProperty('--ex-c-sombre', `hsl(${h} ${Math.min(s, 80)}% 66%)`);
    el.style.setProperty('--ex-fond', `hsl(${h} ${Math.min(s, 70)}% 16%)`);
    el.style.setProperty('--ex-fond-2', `hsl(${(h + 28) % 360} ${Math.min(s, 70)}% 24%)`);
  }

  /* ---------- Petits éléments partagés ---------- */
  const TYPES = { entreprise: 'Entreprise', produit: 'Produit', technologie: 'Technologie' };
  const historique = {
    lire: () => R().memoire.lire('explorations', []),
    ajouter(e) { const l = [e, ...this.lire().filter(x => x.lien !== e.lien)].slice(0, 12); R().memoire.ecrire('explorations', l); }
  };
  const memoExplo = {
    lire: cle => { try { const x = JSON.parse(localStorage.getItem(`rf-ex-${cle}`)); return x && Date.now() - x.quand < 7 * 864e5 ? x.d : null; } catch { return null; } },
    ecrire(cle, d) {
      try {
        localStorage.setItem(`rf-ex-${cle}`, JSON.stringify({ quand: Date.now(), d }));
        const cles = Object.keys(localStorage).filter(k => k.startsWith('rf-ex-')).map(k => [k, (JSON.parse(localStorage.getItem(k)) || {}).quand || 0]).sort((a, b) => b[1] - a[1]);
        cles.slice(8).forEach(([k]) => localStorage.removeItem(k));
      } catch { /* stockage plein ou interdit */ }
    }
  };
  // « 234.1 » -> « 234,1 », « 259149 » -> « 259 149 » (les années restent telles quelles)
  const joli = v => { const t = String(v).trim(); if (!/^\d+([.,]\d+)?$/.test(t) || (/^\d{4}$/.test(t) && +t >= 1800 && +t <= 2100)) return t; const d = (t.split(/[.,]/)[1] || '').length; return nf(parseFloat(t.replace(',', '.')), d); };
  function compteur(el) {
    const brut = el.dataset.valeur || el.textContent, m = /^(\D*?)(\d[\d\s\u202f.,]*\d|\d)(.*)$/.exec(brut);
    if (!m || reduit()) return;
    const chiffres = m[2].replace(/[\s\u202f]/g, ''), virgule = /,\d{1,2}$/.test(chiffres) ? ',' : (/\.\d{1,2}$/.test(chiffres) && !/\.\d{3}/.test(chiffres) ? '.' : '');
    const n = parseFloat(virgule ? chiffres.replace(virgule === ',' ? /\./g : /,/g, '').replace(',', '.') : chiffres.replace(/[.,]/g, ''));
    if (!isFinite(n) || n === 0) return;
    const d = virgule ? chiffres.split(virgule)[1].length : 0, annee = !d && n >= 1800 && n <= 2100 && !/\s/.test(m[2]);
    if (annee) return;
    const t0 = performance.now(), duree = 1300;
    const pas = t => { const k = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - k, 3); el.textContent = `${m[1]}${nf(n * e, d)}${m[3]}`; if (k < 1 && el.isConnected) requestAnimationFrame(pas); else el.textContent = joli(brut); };
    requestAnimationFrame(pas);
  }
  // une seule observation pour toutes les apparitions (compteurs, graphiques)
  const visible = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; visible.unobserve(e.target); e.target.dispatchEvent(new CustomEvent('ex-visible')); }), { threshold: .25 });
  const quandVisible = (el, f) => { el.addEventListener('ex-visible', f, { once: true }); visible.observe(el); };

  function erreurCarte(zone, message, relancer) {
    zone.innerHTML = `<div class="ex-erreur"><p>${esc(message)}</p><button type="button" class="bouton plein">Réessayer</button></div>`;
    $('button', zone).onclick = relancer;
  }

  /* =====================================================================
     1. Accueil des explorations
     ===================================================================== */
  const SUGGESTIONS = [
    ['Entreprises', ['Samsung', 'Apple', 'Nvidia', 'Google', 'Tesla', 'TSMC', 'Nintendo', 'OpenAI']],
    ['Produits', ['iPhone 17 Pro', 'Galaxy S25 Ultra', 'Toyota Yaris', 'PlayStation 5', 'MacBook Air M4', 'Nintendo Switch 2']],
    ['Technologies', ['Écran OLED', '5G', 'Batterie à électrolyte solide', 'Transformeur (IA)', 'Puce ARM', 'Lidar']]
  ];
  const VOYAGES = [['iPhone 4', 'iPhone 17 Pro'], ['Nokia 3310', 'Galaxy S25 Ultra'], ['Game Boy', 'Nintendo Switch 2'], ['Renault Zoe (2013)', 'Renault 5 E-Tech'], ['iPod classic', 'AirPods Pro 3'], ['PlayStation', 'PlayStation 5']];
  // « AirPods Pro 3 », « E-Tech » : le numéro et le nom composé ne se coupent pas
  const insecable = s => esc(s).replace(/ (\S{1,4})$/, '\u00a0$1').replace(/-/g, '\u2011');
  function pageAccueilExplorer() {
    const { main } = R();
    document.title = 'Explorer — Radar Futur';
    const h = historique.lire();
    main.innerHTML = `<div class="ex-accueil">
      <header class="ex-accueil-tete">
        <div class="ex-annees" aria-hidden="true"><span>1938</span><span>1976</span><span>1998</span><span>2007</span><span>${new Date().getFullYear()}</span></div>
        <h1>Explorer</h1>
        <p>Une entreprise, un produit, une technologie : l’IA en fait un voyage visuel, de la première idée à aujourd’hui. Frise, chiffres, coulisses, anatomie.</p>
        <div class="segments ex-modes" role="group" aria-label="Type d’exploration"><button type="button" data-mode="sujet" aria-pressed="true">Explorer un sujet</button><button type="button" data-mode="duel" aria-pressed="false">Voyage dans le temps</button></div>
        <form class="ex-recherche" id="ex-form-sujet" role="search"><label class="cache" for="ex-sujet">Sujet à explorer</label>
          <input class="champ" id="ex-sujet" placeholder="Samsung, iPhone 17 Pro…" autocomplete="off" maxlength="80" enterkeyhint="go">
          <button class="bouton plein" type="submit">Explorer</button></form>
        <form class="ex-recherche ex-duel-form" id="ex-form-duel" hidden><label class="cache" for="ex-a">Premier produit</label><input class="champ" id="ex-a" placeholder="Hier : iPhone 4" autocomplete="off" maxlength="70">
          <span class="ex-duel-sep" aria-hidden="true">→</span><label class="cache" for="ex-b">Second produit</label><input class="champ" id="ex-b" placeholder="Aujourd’hui : iPhone 17 Pro" autocomplete="off" maxlength="70">
          <button class="bouton plein" type="submit">Comparer</button></form>
      </header>
      <section class="ex-idees">${SUGGESTIONS.map(([t, l]) => `<div class="ex-idee"><h2>${t}</h2><div class="ex-puces">${l.map(x => `<a href="#/explorer/${enc(x)}">${esc(x)}</a>`).join('')}</div></div>`).join('')}</section>
      <section class="ex-voyages"><div class="tete-section"><h2>Voyages dans le temps</h2></div>
        <div class="ex-voyages-liste">${VOYAGES.map(([a, b]) => `<a class="ex-voyage" href="#/explorer/duel/${enc(`${a}|${b}`)}"><span>${insecable(a)}</span><i aria-hidden="true"></i><span>${insecable(b)}</span></a>`).join('')}</div></section>
      ${h.length ? `<section class="ex-recents"><div class="tete-section"><h2>Vos explorations</h2><button type="button" class="lien-fleche" id="ex-effacer" style="border:0;background:none">Effacer</button></div>
        <div class="ex-recents-liste">${h.map(x => `<a class="ex-recent" href="${esc(x.lien)}" style="--ex-h:${hsl(x.couleur)[0]}"><span class="ex-recent-type">${esc(TYPES[x.type] || 'Voyage dans le temps')}</span><b>${esc(x.titre)}</b>${x.accroche ? `<small>${esc(x.accroche)}</small>` : ''}</a>`).join('')}</div></section>` : ''}
      <p class="mention-ia">Les explorations sont écrites par l’IA à partir de Wikipédia et de recherches sur Internet. Les images viennent de Wikimedia Commons.</p>
    </div>`;
    const fs = $('#ex-form-sujet'), fd = $('#ex-form-duel');
    fs.onsubmit = e => { e.preventDefault(); const v = $('#ex-sujet').value.trim(); if (v.length > 1) location.hash = `#/explorer/${enc(v)}`; };
    fd.onsubmit = e => { e.preventDefault(); const a = $('#ex-a').value.trim(), b = $('#ex-b').value.trim(); if (a.length < 2 || b.length < 2) { R().toast('Indiquez deux produits'); return; } location.hash = `#/explorer/duel/${enc(`${a}|${b}`)}`; };
    $('.ex-modes').onclick = e => {
      const b = e.target.closest('[data-mode]'); if (!b) return;
      $$('.ex-modes button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      fs.hidden = b.dataset.mode !== 'sujet'; fd.hidden = b.dataset.mode !== 'duel';
      (b.dataset.mode === 'sujet' ? $('#ex-sujet') : $('#ex-a')).focus();
    };
    $('#ex-effacer')?.addEventListener('click', () => { R().memoire.ecrire('explorations', []); pageAccueilExplorer(); });
  }

  /* =====================================================================
     2. Une exploration
     ===================================================================== */
  const ORDRE_A = ['type', 'titre', 'accroche', 'resume', 'couleur', 'chiffres', 'frise', 'anecdote', 'pistes'];
  const ORDRE_B = ['type', 'chapitres', 'evolution', 'repartition', 'produits', 'personnes', 'anatomie', 'comparaison', 'concurrents'];

  async function pageExploration(sujet) {
    const { main } = R(), g = ++generation;
    document.title = `${sujet} — Explorer — Radar Futur`;
    main.innerHTML = `<article class="ex ex-en-cours" id="ex" aria-busy="true">
      <header class="ex-hero">
        <div class="ex-hero-fond" aria-hidden="true"><i></i><i></i><span class="ex-hero-ondes"></span></div>
        <div class="ex-hero-texte">
          <a class="ex-fil" href="#/explorer">Explorer</a>
          <span class="ex-type" hidden></span>
          <h1 class="ex-titre">${esc(sujet)}</h1>
          <p class="ex-accroche"></p>
          <p class="ex-resume"></p>
          <div class="ex-statut">${R().ligneIA('ouvre ses sources')}</div>
        </div>
        <button type="button" class="ex-hero-visuel charge" aria-label="Agrandir l’image"></button>
      </header>
      <nav class="ex-sommaire" aria-label="Sommaire de l’exploration"></nav>
      <section class="ex-bloc ex-chiffres-bloc" data-sec="chiffres" aria-label="Chiffres clés"><div class="ex-chiffres"></div></section>
      <section class="ex-bloc" data-sec="frise" id="ex-frise"><div class="ex-sec-tete"><h2>Frise chronologique</h2><div class="ex-frise-commandes"><button type="button" class="icone-bouton ex-lecture" aria-label="Raconter la frise" title="Raconter la frise"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button><button type="button" class="icone-bouton" data-sens="-1" aria-label="Moments précédents"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" class="icone-bouton" data-sens="1" aria-label="Moments suivants"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div></div>
        <div class="ex-frise-piste" tabindex="0" aria-label="Moments clés, faites défiler horizontalement"><div class="ex-frise-rail"></div></div>
        <div class="ex-curseur"><span class="ex-curseur-annee"></span><input type="range" min="0" max="0" value="0" aria-label="Se déplacer dans le temps"><span class="ex-curseur-fin"></span></div></section>
      <section class="ex-bloc" data-sec="chapitres" id="ex-chapitres"><div class="ex-chapitres"></div></section>
      <section class="ex-bloc ex-donnees" data-sec="donnees" id="ex-donnees"><div class="ex-sec-tete"><h2>En chiffres</h2></div><div class="ex-graphes"></div></section>
      <section class="ex-bloc" data-sec="anatomie" id="ex-anatomie"></section>
      <section class="ex-bloc" data-sec="comparaison" id="ex-comparaison"></section>
      <section class="ex-bloc" data-sec="produits" id="ex-produits"><div class="ex-sec-tete"><h2>Produits phares</h2></div><div class="ex-produits"></div></section>
      <section class="ex-bloc" data-sec="personnes" id="ex-personnes"><div class="ex-sec-tete"><h2>Les visages</h2></div><div class="ex-personnes"></div></section>
      <section class="ex-bloc ex-anecdote" data-sec="anecdote"></section>
      <section class="ex-bloc" data-sec="pistes" id="ex-pistes"></section>
      <footer class="ex-bloc ex-sources" data-sec="sources"></footer>
    </article>`;
    const ex = $('#ex'), etat = { a: '', f: '', b: '', x: {}, rendu: {}, fini: false };
    couleurs(ex, '#6d4dff');
    // image principale tout de suite (avant même que l'IA écrive)
    imageWiki(sujet, 960).then(im => { if (g === generation) poserImage($('.ex-hero-visuel', ex), im, { alt: sujet }); });
    $$('.ex-bloc', ex).forEach(b => { if (b.dataset.sec !== 'chiffres') b.classList.add('attente'); });
    squelettes(ex);
    brancherFrise(ex);
    ex.addEventListener('click', e => { const c = e.target.closest('.ex-hero-visuel.pret, .ex-chapitre-img.pret'); if (c) visionneuse(c, c.closest('.ex-chapitre')?.querySelector('h2')?.textContent || $('.ex-titre', ex).textContent); });
    const suivreS = R().suivreLigne(ex), statut = t => { if (g === generation) suivreS(t); };
    const cle = slug(sujet);
    let pret = memoExplo.lire(`s-${cle}`);
    if (!pret) {
      pret = await fetch(`data/explorer/${cle}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
    }
    if (g !== generation) return;
    if (pret) { terminer(ex, pret, sujet, g, true); return; }
    let image = 0;
    const majLive = () => {
      image = 0; if (g !== generation) return;
      const a = jsonPartiel(etat.a) || {}, f = jsonPartiel(etat.f) || {}, b = jsonPartiel(etat.b) || {};
      etat.x = { ...b, ...f, ...a, _a: a, _b: b, _f: f };
      dessiner(ex, etat, false, g);
      const nFr = termines(f, 'frise', ['frise', '_'], false).length, nCh = termines(b, 'chapitres', ORDRE_B, false).length;
      if (nFr || nCh) statut(`L’IA écrit l’exploration… ${[nFr && `${nFr} moment${nFr > 1 ? 's' : ''}`, nCh && `${nCh} chapitre${nCh > 1 ? 's' : ''}`].filter(Boolean).join(', ')}`);
    };
    try {
      const x = await R().appelIA('explorer', { sujet }, {
        surEtape: statut,
        surMorceau: (p, t) => { if (g !== generation) return; if (p === 'a' || p === 'f' || p === 'b') etat[p] += t; if (!image) image = requestAnimationFrame(majLive); }
      });
      if (g !== generation) { memoExplo.ecrire(`s-${cle}`, x); return; }
      cancelAnimationFrame(image);
      memoExplo.ecrire(`s-${cle}`, x);
      terminer(ex, x, sujet, g, false);
    } catch (e) {
      if (g !== generation) return;
      ex.classList.remove('ex-en-cours'); ex.removeAttribute('aria-busy');
      if (etat.x.frise?.length) { $$('.ex-bloc.attente', ex).forEach(b => b.remove()); $$('.squelette', ex).forEach(s => s.remove()); $('.ex-statut', ex).textContent = `Exploration interrompue : ${e.message}`; sommaire(ex); return; }
      const zone = document.createElement('div'); zone.className = 'ex-bloc'; ex.querySelector('.ex-sommaire').after(zone);
      $$('.ex-bloc.attente', ex).forEach(b => b.remove());
      $('.ex-statut', ex).hidden = true;
      erreurCarte(zone, e.message || 'L’exploration n’a pas pu être écrite.', () => pageExploration(sujet));
    }
  }

  function squelettes(ex) {
    $('.ex-frise-rail', ex).innerHTML = Array.from({ length: 4 }, () => '<div class="ex-moment squelette" aria-hidden="true"><span class="ex-moment-annee">&nbsp;</span><span class="ex-point"></span><div class="ex-moment-carte"><span class="ex-moment-img"></span><b></b><p></p></div></div>').join('');
    $('.ex-chapitres', ex).innerHTML = '<div class="ex-chapitre squelette" aria-hidden="true"><div class="ex-chapitre-img"></div><div class="ex-chapitre-texte"><b></b><p></p><p></p></div></div>';
  }

  // Termine la page avec les données définitives (même rendu que pendant l'écriture, sans tout redessiner)
  function terminer(ex, x, sujet, g, instantane) {
    const etat = { x: { ...x, _a: x, _b: x, _f: x }, rendu: ex._rendu || {}, fini: true };
    if (instantane) ex.classList.add('ex-instantane');
    dessiner(ex, etat, true, g);
    ex.classList.remove('ex-en-cours'); ex.removeAttribute('aria-busy');
    $$('.ex-bloc.attente', ex).forEach(b => b.remove());
    $$('.squelette', ex).forEach(s => s.remove());
    const st = $('.ex-statut', ex); st.classList.add('fini'); st.textContent = 'Exploration terminée';
    setTimeout(() => { if (st.isConnected) st.hidden = true; }, instantane ? 0 : 2200);
    sommaire(ex);
    document.title = `${x.titre || sujet} — Explorer — Radar Futur`;
    historique.ajouter({ lien: `#/explorer/${enc(sujet)}`, titre: x.titre || sujet, type: x.type, couleur: x.couleur, accroche: x.accroche });
  }

  function sommaire(ex) {
    const noms = { frise: 'Frise', chapitres: 'Récit', donnees: 'En chiffres', anatomie: 'Anatomie', comparaison: 'Hier et aujourd’hui', produits: 'Produits', personnes: 'Visages', pistes: 'Explorer ensuite' };
    const liens = Object.entries(noms).filter(([k]) => { const b = $(`[data-sec="${k}"]`, ex); return b && !b.hidden && !b.classList.contains('attente') && b.childElementCount; });
    const nav = $('.ex-sommaire', ex);
    nav.innerHTML = liens.length > 2 ? liens.map(([k, n]) => `<a href="#" data-aller="${k}">${n}</a>`).join('') : '';
    ex._lecture?.disconnect(); if ('IntersectionObserver' in window && liens.length > 2) {   // la partie qu'on lit s'allume dans le sommaire, qui la garde visible
      ex._lecture = new IntersectionObserver(es => { for (const x of es) if (x.isIntersecting) { const a = $(`[data-aller="${x.target.dataset.sec}"]`, nav); if (!a || a.hasAttribute('aria-current')) continue; $$('[aria-current]', nav).forEach(y => y.removeAttribute('aria-current')); a.setAttribute('aria-current', 'true'); nav.scrollTo({ left: a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2, behavior: reduit() ? 'auto' : 'smooth' }); } }, { rootMargin: '-28% 0px -62% 0px' });
      liens.forEach(([k]) => ex._lecture.observe($(`[data-sec="${k}"]`, ex)));
    }
    nav.onclick = e => { const a = e.target.closest('[data-aller]'); if (!a) return; e.preventDefault(); $(`[data-sec="${a.dataset.aller}"]`, ex)?.scrollIntoView({ behavior: reduit() ? 'auto' : 'smooth', block: 'start' }); };
  }

  /* ---------- Rendu (appelé à chaque morceau, puis une fois à la fin) ---------- */
  function dessiner(ex, etat, fini, g) {
    const x = etat.x, a = x._a || {}, b = x._b || {}, r = ex._rendu = ex._rendu || {};
    // héros
    if (x.couleur && r.couleur !== x.couleur) { r.couleur = x.couleur; couleurs(ex, x.couleur); }
    if (x.type && !r.type) { r.type = x.type; const t = $('.ex-type', ex); t.textContent = TYPES[x.type] || ''; t.hidden = !TYPES[x.type]; ex.dataset.type = x.type; }
    if (x.titre && r.titre !== x.titre) { r.titre = x.titre; const h = $('.ex-titre', ex); if (h.textContent !== x.titre) { h.textContent = x.titre; h.classList.remove('apparait'); void h.offsetWidth; h.classList.add('apparait'); } }
    if (x.accroche && !r.accroche) { r.accroche = 1; const p = $('.ex-accroche', ex); p.textContent = x.accroche; p.classList.add('apparait'); }
    if (x.resume && !r.resume) { r.resume = 1; const p = $('.ex-resume', ex); p.textContent = x.resume; p.classList.add('apparait'); }
    if (fini && x.image?.url && !$('.ex-hero-visuel img', ex)) poserImage($('.ex-hero-visuel', ex), { url: x.image.url, fichier: x.image.fichier }, { alt: x.titre });
    if (x.type && x.type !== 'produit') ['anatomie', 'comparaison'].forEach(k => $(`[data-sec="${k}"]`, ex)?.remove());
    // chiffres clés
    const chiffres = termines(a, 'chiffres', ORDRE_A, fini).filter(c => c?.label && c?.valeur);
    const zc = $('.ex-chiffres', ex); r.chiffres = r.chiffres || 0;
    for (const c of chiffres.slice(r.chiffres)) {
      const d = document.createElement('div'); d.className = 'ex-chiffre apparait';
      d.innerHTML = `<b class="ex-chiffre-valeur" data-valeur="${esc(c.valeur)}">${esc(joli(c.valeur))}</b>${c.unite ? `<span class="ex-chiffre-unite">${esc(c.unite)}</span>` : ''}<span class="ex-chiffre-label">${esc(c.label)}</span>${c.precision ? `<small>${esc(c.precision)}</small>` : ''}`;
      zc.appendChild(d); quandVisible(d, () => compteur($('.ex-chiffre-valeur', d)));
    }
    r.chiffres = Math.max(r.chiffres, chiffres.length);
    if (chiffres.length) $('[data-sec="chiffres"]', ex).classList.remove('attente');
    // frise
    const frise = termines(x._f || a, 'frise', x._f ? ['frise', '_'] : ORDRE_A, fini).filter(f => f?.annee && f?.titre && f?.texte);
    r.frise = r.frise || 0;
    if (frise.length > r.frise) {
      const rail = $('.ex-frise-rail', ex); $$('.squelette', rail).forEach(s => s.remove());
      for (let i = r.frise; i < frise.length; i++) rail.appendChild(momentEl(frise[i], i));
      r.frise = frise.length; ex._frise = frise;
      $('[data-sec="frise"]', ex).classList.remove('attente');
      majCurseur(ex);
    } else if (fini) ex._frise = frise;
    // chapitres
    const chap = termines(b, 'chapitres', ORDRE_B, fini).filter(c => c?.titre && c?.texte);
    r.chapitres = r.chapitres || 0;
    if (chap.length > r.chapitres) {
      const z = $('.ex-chapitres', ex); $$('.squelette', z).forEach(s => s.remove());
      for (let i = r.chapitres; i < chap.length; i++) z.appendChild(chapitreEl(chap[i], i));
      r.chapitres = chap.length; $('[data-sec="chapitres"]', ex).classList.remove('attente');
    }
    // graphiques (quand ils sont complets)
    const zg = $('.ex-graphes', ex);
    if (zg && !r.evolution && b.evolution && ferme(b, 'evolution', ORDRE_B, fini)) { r.evolution = 1; const el = grapheEvolution(b.evolution); if (el) { zg.appendChild(el); $('[data-sec="donnees"]', ex).classList.remove('attente'); } }
    if (zg && !r.repartition && b.repartition && ferme(b, 'repartition', ORDRE_B, fini)) { r.repartition = 1; const el = grapheRepartition(b.repartition); if (el) { zg.appendChild(el); $('[data-sec="donnees"]', ex).classList.remove('attente'); } }
    // produits
    const prods = termines(b, 'produits', ORDRE_B, fini).filter(p => p?.nom);
    r.produits = r.produits || 0;
    if (prods.length > r.produits) {
      const z = $('.ex-produits', ex);
      for (let i = r.produits; i < prods.length; i++) z.appendChild(produitEl(prods[i]));
      r.produits = prods.length; $('[data-sec="produits"]', ex).classList.remove('attente');
    }
    // personnes
    const pers = termines(b, 'personnes', ORDRE_B, fini).filter(p => p?.nom);
    r.personnes = r.personnes || 0;
    if (pers.length > r.personnes) {
      const z = $('.ex-personnes', ex);
      for (let i = r.personnes; i < pers.length; i++) z.appendChild(personneEl(pers[i]));
      r.personnes = pers.length; $('[data-sec="personnes"]', ex).classList.remove('attente');
    }
    // anatomie et hier / aujourd'hui (produits)
    if (!r.anatomie && b.anatomie && ferme(b, 'anatomie', ORDRE_B, fini) && $('[data-sec="anatomie"]', ex)) { r.anatomie = 1; anatomie($('[data-sec="anatomie"]', ex), b.anatomie, x.titre || ''); }
    if (!r.comparaison && b.comparaison && ferme(b, 'comparaison', ORDRE_B, fini) && $('[data-sec="comparaison"]', ex)) { r.comparaison = 1; hierAujourdhui($('[data-sec="comparaison"]', ex), b.comparaison, x.titre || ''); }
    // anecdote
    if (!r.anecdote && a.anecdote && ferme(a, 'anecdote', ORDRE_A, fini)) {
      r.anecdote = 1; const z = $('[data-sec="anecdote"]', ex);
      z.innerHTML = `<figure><span class="ex-anecdote-titre">Le saviez-vous ?</span><blockquote>${esc(a.anecdote)}</blockquote></figure>`; z.classList.remove('attente');
    }
    // à explorer ensuite
    if (fini && !r.pistes) {
      r.pistes = 1; const z = $('[data-sec="pistes"]', ex);
      const pistes = [...new Set([...(x.pistes || []), ...(x.concurrents || [])])].slice(0, 12);
      if (pistes.length) {
        z.innerHTML = `<div class="ex-sec-tete"><h2>Explorer ensuite</h2></div><div class="ex-puces">${pistes.map(p => `<a href="#/explorer/${enc(p)}">${esc(p)}</a>`).join('')}</div>
          ${x.concurrents?.length ? `<p class="ex-aide">Concurrents : ${x.concurrents.map(c => `<a href="#/explorer/duel/${enc(`${c}|${x.titre}`)}">${esc(x.titre)} face à ${esc(c)}</a>`).slice(0, 3).join(' · ')}</p>` : ''}`;
        z.classList.remove('attente');
      }
    }
    if (fini && !r.sources) {
      r.sources = 1; const z = $('[data-sec="sources"]', ex);
      z.innerHTML = `<p class="mention-ia">Exploration écrite par l’IA${x.le ? ` ${R().dateRelative(x.le)}` : ''} à partir de ces sources. Images : Wikimedia Commons (touchez une image pour voir son auteur).</p>${(x.sources || []).length ? `<ul>${x.sources.map(s => `<li><a href="${esc(R().lienSur(s.url))}" target="_blank" rel="noopener">${esc(s.titre)}</a></li>`).join('')}</ul>` : ''}`;
      z.classList.remove('attente');
    }
  }

  /* ---------- Frise ---------- */
  function momentEl(m, i) {
    const el = document.createElement('div'); el.className = 'ex-moment apparait'; el.dataset.i = i;
    el.innerHTML = `<span class="ex-moment-annee">${esc(m.annee)}</span><span class="ex-point" aria-hidden="true"></span>
      <button type="button" class="ex-moment-carte"><span class="ex-moment-img charge"></span><b>${esc(m.titre)}</b><p>${esc(m.texte)}</p></button>`;
    if (m.image) imageWiki(m.image, 500).then(im => poserImage($('.ex-moment-img', el), im, { alt: m.titre })); else poserImage($('.ex-moment-img', el), null);
    return el;
  }
  function brancherFrise(ex) {
    const piste = $('.ex-frise-piste', ex), curseur = $('.ex-curseur input', ex);
    let lecture = 0;
    const arreter = () => { clearInterval(lecture); lecture = 0; $('.ex-lecture', ex).classList.remove('actif'); $$('.ex-moment.courant', ex).forEach(m => m.classList.remove('courant')); };
    const aller = (i, doux = true) => {
      const m = $$('.ex-moment:not(.squelette)', ex)[i]; if (!m) return;
      piste.scrollTo({ left: m.offsetLeft - parseFloat(getComputedStyle(piste).paddingLeft || 0), behavior: doux && !reduit() ? 'smooth' : 'auto' });
    };
    $('.ex-frise-commandes', ex).addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('ex-lecture')) {
        if (lecture) { arreter(); return; }
        const n = $$('.ex-moment:not(.squelette)', ex).length; if (!n) return;
        let i = Math.min(n - 1, Number(curseur.value) || 0); b.classList.add('actif');
        const montrer = () => { $$('.ex-moment', ex).forEach((m, k) => m.classList.toggle('courant', k === i)); aller(i); i++; if (i > $$('.ex-moment:not(.squelette)', ex).length) arreter(); };
        montrer(); lecture = setInterval(montrer, 3600); return;
      }
      arreter(); piste.scrollBy({ left: Number(b.dataset.sens) * piste.clientWidth * .8, behavior: reduit() ? 'auto' : 'smooth' });
    });
    piste.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && lecture) arreter(); });
    piste.addEventListener('wheel', () => { if (lecture) arreter(); }, { passive: true });
    piste.addEventListener('touchstart', () => { if (lecture) arreter(); }, { passive: true });
    // glisser à la souris (ordinateur)
    let glisse = null;
    piste.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; glisse = { x: e.clientX, l: piste.scrollLeft, bouge: false }; });
    addEventListener('pointermove', e => { if (!glisse) return; const dx = e.clientX - glisse.x; if (Math.abs(dx) > 5) { glisse.bouge = true; piste.classList.add('glisse'); } if (glisse.bouge) piste.scrollLeft = glisse.l - dx; });
    addEventListener('pointerup', () => { if (!glisse) return; setTimeout(() => piste.classList.remove('glisse'), 0); const b = glisse.bouge; glisse = null; if (b) piste.dataset.glisse = '1'; });
    piste.addEventListener('click', e => {
      if (piste.dataset.glisse) { delete piste.dataset.glisse; e.preventDefault(); e.stopPropagation(); return; }
      const c = e.target.closest('.ex-moment-carte'); if (!c) return;
      arreter(); ouvrirMoment(ex, Number(c.closest('.ex-moment').dataset.i));
    }, true);
    // curseur du temps <-> défilement
    curseur.addEventListener('input', () => { arreter(); aller(Number(curseur.value), false); majCurseur(ex, Number(curseur.value)); });
    let attente = 0;
    piste.addEventListener('scroll', () => {
      cancelAnimationFrame(attente);
      attente = requestAnimationFrame(() => {
        const ms = $$('.ex-moment:not(.squelette)', ex); if (!ms.length) return;
        const g = piste.scrollLeft + 24; let i = 0; ms.forEach((m, k) => { if (m.offsetLeft <= g) i = k; });
        if (piste.scrollLeft + piste.clientWidth >= piste.scrollWidth - 4) i = ms.length - 1;
        if (Number(curseur.value) !== i && document.activeElement !== curseur) { curseur.value = i; majCurseur(ex, i); }
      });
    }, { passive: true });
  }
  function majCurseur(ex, i) {
    const f = ex._frise || [], c = $('.ex-curseur input', ex); if (!f.length || !c) return;
    c.max = f.length - 1; const k = i ?? Number(c.value) ?? 0;
    $('.ex-curseur-annee', ex).textContent = f[Math.min(k, f.length - 1)]?.annee || '';
    $('.ex-curseur-fin', ex).textContent = f.at(-1)?.annee || '';
    c.style.setProperty('--k', f.length > 1 ? Math.min(k, f.length - 1) / (f.length - 1) : 0);
  }

  // Fenêtre d'un moment : grande image (zoom au toucher), texte, et pour aller plus loin
  function ouvrirMoment(ex, i) {
    const f = ex._frise || []; if (!f[i]) return;
    const sujet = $('.ex-titre', ex).textContent;
    const ancien = document.activeElement;
    const fen = document.createElement('div'); fen.className = 'ex-fenetre'; fen.setAttribute('role', 'dialog'); fen.setAttribute('aria-modal', 'true');
    fen.innerHTML = `<div class="ex-fenetre-fond"></div><div class="ex-fenetre-carte" style="${ex.getAttribute('style') || ''}">
      <button type="button" class="icone-bouton ex-fermer" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <figure class="ex-zoom"><div class="ex-zoom-cadre charge"></div><figcaption></figcaption></figure>
      <div class="ex-fenetre-texte"><span class="ex-fenetre-annee"></span><h3></h3><p></p><div class="ex-fenetre-actions"></div>
      <div class="ex-fenetre-nav"><button type="button" class="bouton discret" data-pas="-1">Précédent</button><span></span><button type="button" class="bouton discret" data-pas="1">Suivant</button></div></div></div>`;
    document.body.appendChild(fen); document.body.classList.add('ex-fenetre-ouverte');
    const montrer = k => {
      i = (k + f.length) % f.length; const m = f[i];
      $('.ex-fenetre-annee', fen).textContent = m.annee; $('h3', fen).textContent = m.titre; $('p', fen).textContent = m.texte;
      $('.ex-fenetre-nav span', fen).textContent = `${i + 1} / ${f.length}`;
      $('.ex-fenetre-actions', fen).innerHTML = `<button type="button" class="bouton plein" data-q>Approfondir avec l’assistant</button>${m.image && slug(m.image) !== slug(sujet) ? `<a class="bouton" href="#/explorer/${enc(m.image)}">Explorer « ${esc(m.image)} »</a>` : ''}`;
      const cadre = $('.ex-zoom-cadre', fen); cadre.className = 'ex-zoom-cadre charge'; cadre.replaceChildren(); $('figcaption', fen).textContent = '';
      (m.image ? imageWiki(m.image, 1280) : Promise.resolve(null)).then(async im => {
        if (!fen.isConnected || f[i] !== m) return;
        poserImage(cadre, im, { mode: 'contain', alt: m.titre });
        if (im) { const cr = await creditImage(im.fichier); if (fen.isConnected && f[i] === m) $('figcaption', fen).innerHTML = `${cr ? `${esc(cr)} · ` : ''}<a href="${esc(im.page)}" target="_blank" rel="noopener">Wikipédia</a>`; }
      });
    };
    const fermer = () => { fen.classList.add('sort'); document.body.classList.remove('ex-fenetre-ouverte'); removeEventListener('keydown', clavier); setTimeout(() => fen.remove(), reduit() ? 0 : 220); ancien?.focus?.({ preventScroll: true }); };
    const clavier = e => { if (e.key === 'Escape') fermer(); else if (e.key === 'ArrowRight') montrer(i + 1); else if (e.key === 'ArrowLeft') montrer(i - 1); };
    addEventListener('keydown', clavier);
    fen.addEventListener('click', e => {
      if (e.target.closest('.ex-fermer') || e.target.classList.contains('ex-fenetre-fond')) { fermer(); return; }
      const p = e.target.closest('[data-pas]'); if (p) { montrer(i + Number(p.dataset.pas)); return; }
      if (e.target.closest('[data-q]')) { const m = f[i]; fermer(); R().poserQuestion(`${sujet}, ${m.annee} : ${m.titre}. Raconte-moi en détail ce moment et ce qu’il a changé.`); return; }
      if (e.target.closest('a[href^="#/explorer"]')) { fermer(); return; }
      const cadre = e.target.closest('.ex-zoom-cadre'); if (cadre && cadre.querySelector('img')) zoomer(cadre, e);
    });
    montrer(i);
    $('.ex-fermer', fen).focus();
  }
  // Image seule en grand (image principale, chapitres) avec son auteur
  function visionneuse(cadre, titre) {
    const url = cadre.dataset.url; if (!url) return;
    const ancien = document.activeElement;
    const fen = document.createElement('div'); fen.className = 'ex-fenetre ex-visionneuse'; fen.setAttribute('role', 'dialog'); fen.setAttribute('aria-modal', 'true'); fen.setAttribute('aria-label', titre);
    fen.innerHTML = `<div class="ex-fenetre-fond"></div><div class="ex-fenetre-carte"><button type="button" class="icone-bouton ex-fermer" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <figure class="ex-zoom"><div class="ex-zoom-cadre est-logo"></div><figcaption>${esc(titre)}</figcaption></figure></div>`;
    document.body.appendChild(fen); document.body.classList.add('ex-fenetre-ouverte');
    // version plus grande de la même image (les miniatures de Wikipédia acceptent une autre largeur)
    const grand = url.replace(/\/(\d+)px-([^/]+)$/, (m, n, f) => Number(n) < 1280 ? `/1280px-${f}` : m);
    poserImage($('.ex-zoom-cadre', fen), { url: grand, fichier: cadre.dataset.fichier }, { mode: 'contain', alt: titre });
    const img = $('.ex-zoom-cadre img', fen); if (img) img.onerror = () => { img.onerror = null; img.src = url; };
    if (cadre.dataset.fichier) creditImage(cadre.dataset.fichier).then(cr => { if (cr && fen.isConnected) $('figcaption', fen).innerHTML = `${esc(titre)} · ${esc(cr)}${cadre.dataset.page ? ` · <a href="${esc(cadre.dataset.page)}" target="_blank" rel="noopener">Wikipédia</a>` : ''}`; });
    const fermer = () => { fen.classList.add('sort'); document.body.classList.remove('ex-fenetre-ouverte'); removeEventListener('keydown', clavier); setTimeout(() => fen.remove(), reduit() ? 0 : 220); ancien?.focus?.({ preventScroll: true }); };
    const clavier = e => { if (e.key === 'Escape') fermer(); };
    addEventListener('keydown', clavier);
    fen.addEventListener('click', e => { if (e.target.closest('.ex-fermer') || e.target.classList.contains('ex-fenetre-fond')) { fermer(); return; } const c = e.target.closest('.ex-zoom-cadre'); if (c && c.querySelector('img')) zoomer(c, e); });
    $('.ex-fermer', fen).focus();
  }
  // zoom dans une image : un toucher grossit à l'endroit touché, on se déplace en glissant
  function zoomer(cadre, e) {
    const img = $('img', cadre);
    if (cadre.classList.toggle('zoome')) {
      const deplacer = ev => { const r = cadre.getBoundingClientRect(); img.style.transformOrigin = `${((ev.clientX - r.left) / r.width) * 100}% ${((ev.clientY - r.top) / r.height) * 100}%`; };
      deplacer(e); cadre._deplacer = deplacer; cadre.addEventListener('pointermove', deplacer);
    } else { cadre.removeEventListener('pointermove', cadre._deplacer); }
  }

  /* ---------- Chapitres, produits, visages ---------- */
  function chapitreEl(c, i) {
    const el = document.createElement('article'); el.className = 'ex-chapitre apparait';
    el.innerHTML = `<div class="ex-chapitre-img charge"></div><div class="ex-chapitre-texte"><span class="ex-chapitre-num">Chapitre ${i + 1}</span><h2>${esc(c.titre)}</h2><p>${esc(c.texte)}</p>${c.points?.length ? `<ul>${c.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}</div>`;
    if (c.image) imageWiki(c.image, 960).then(im => poserImage($('.ex-chapitre-img', el), im, { alt: c.titre })); else poserImage($('.ex-chapitre-img', el), null);
    return el;
  }
  function produitEl(p) {
    const el = document.createElement('a'); el.className = 'ex-produit apparait'; el.href = `#/explorer/${enc(p.nom)}`;
    el.innerHTML = `<span class="ex-produit-img charge"></span><span class="ex-produit-texte">${p.annee ? `<small>${esc(p.annee)}</small>` : ''}<b>${esc(p.nom)}</b>${p.description ? `<span>${esc(p.description)}</span>` : ''}</span>`;
    imageWiki(p.image || p.nom, 500).then(im => poserImage($('.ex-produit-img', el), im, { mode: 'contain', alt: p.nom }));
    return el;
  }
  function personneEl(p) {
    const el = document.createElement('a'); el.className = 'ex-personne apparait'; el.href = `#/explorer/${enc(p.nom)}`;
    el.innerHTML = `<span class="ex-personne-img charge"></span><b>${esc(p.nom)}</b>${p.role ? `<small>${esc(p.role)}</small>` : ''}`;
    imageWiki(p.image || p.nom, 330).then(im => poserImage($('.ex-personne-img', el), im && !estLogo(im) ? im : null, { alt: p.nom }));
    return el;
  }

  /* ---------- Graphiques (une couleur : celle du sujet ; valeurs au survol, tableau pour tout lire) ---------- */
  const graduation = max => { const p = Math.pow(10, Math.floor(Math.log10(max || 1))), n = max / p, pas = (n <= 1.5 ? .25 : n <= 3 ? .5 : n <= 6 ? 1 : 2) * p; return { pas, haut: Math.ceil(max / pas) * pas }; };
  const court = v => Math.abs(v) >= 1e6 ? `${nf(v / 1e6, v % 1e6 ? 1 : 0)} M` : Math.abs(v) >= 1e4 ? `${nf(v / 1e3, 0)} k` : nf(v, v % 1 ? 1 : 0);
  function grapheEvolution(ev) {
    const pts = (ev.points || []).filter(p => isFinite(p.valeur)); if (pts.length < 3) return null;
    const max = Math.max(...pts.map(p => p.valeur)), min = Math.min(0, ...pts.map(p => p.valeur)); if (min < 0) return null;
    const { pas, haut } = graduation(max), u = ev.unite ? ` ${ev.unite}` : '';
    const iMax = pts.findIndex(p => p.valeur === max), dec = pts.some(p => p.valeur % 1) ? 1 : 0;
    const el = document.createElement('figure'); el.className = 'ex-graphe ex-evolution';
    const lignes = []; for (let v = 0; v <= haut + 1e-9; v += pas) lignes.push(v);
    el.innerHTML = `<figcaption><b>${esc(ev.titre)}</b>${ev.unite ? `<span>en ${esc(ev.unite)}</span>` : ''}</figcaption>
      <div class="ex-colonnes" style="--n:${pts.length}">
        <div class="ex-grille" aria-hidden="true">${lignes.map(v => `<span style="bottom:${(v / haut) * 100}%"><i>${court(v)}</i></span>`).join('')}</div>
        ${pts.map((p, i) => { const lab = i === 0 || i === pts.length - 1 || i === iMax; return `<div class="ex-col" tabindex="0" role="img" aria-label="${esc(p.annee)} : ${nf(p.valeur, dec)}${esc(u)}" data-info="${esc(`${p.annee} · ${nf(p.valeur, dec)}${u}`)}"><span class="ex-barre" style="--v:${p.valeur / haut}">${lab ? `<em>${court(p.valeur)}</em>` : ''}</span><span class="ex-col-annee">${esc(p.annee)}</span></div>`; }).join('')}
        <div class="ex-info" role="presentation" hidden></div>
      </div>
      <details class="ex-tableau"><summary>Voir les chiffres</summary><table><thead><tr><th scope="col">Année</th><th scope="col">${esc(ev.titre)}${esc(u)}</th></tr></thead><tbody>${pts.map(p => `<tr><td>${esc(p.annee)}</td><td>${nf(p.valeur, dec)}</td></tr>`).join('')}</tbody></table></details>`;
    const info = $('.ex-info', el), zone = $('.ex-colonnes', el);
    const montrer = c => { info.textContent = c.dataset.info; info.hidden = false; const r = c.getBoundingClientRect(), z = zone.getBoundingClientRect(), b = $('.ex-barre', c).getBoundingClientRect(); info.style.left = `${r.left - z.left + r.width / 2}px`; info.style.top = `${b.top - z.top - 8}px`; };
    zone.addEventListener('pointerover', e => { const c = e.target.closest('.ex-col'); if (c) montrer(c); });
    zone.addEventListener('pointerleave', () => { info.hidden = true; });
    zone.addEventListener('focusin', e => { const c = e.target.closest('.ex-col'); if (c) montrer(c); });
    zone.addEventListener('focusout', () => { info.hidden = true; });
    quandVisible(el, () => el.classList.add('vu'));
    return el;
  }
  function grapheRepartition(rep) {
    const parts = (rep.parts || []).filter(p => p.valeur > 0).sort((a, b) => b.valeur - a.valeur); if (parts.length < 2) return null;
    const total = parts.reduce((s, p) => s + p.valeur, 0), pourcent = Math.abs(total - 100) < 6;
    const max = parts[0].valeur;
    const el = document.createElement('figure'); el.className = 'ex-graphe ex-repartition';
    el.innerHTML = `<figcaption><b>${esc(rep.titre)}</b><span>${pourcent ? 'part du total, en %' : 'répartition'}</span></figcaption>
      <ul>${parts.map(p => `<li><span class="ex-rep-nom">${esc(p.label)}</span><span class="ex-rep-piste"><span class="ex-rep-barre" style="--v:${p.valeur / max}"></span></span><b>${pourcent ? `${nf(p.valeur, p.valeur % 1 ? 1 : 0)} %` : nf(p.valeur, p.valeur % 1 ? 1 : 0)}</b></li>`).join('')}</ul>`;
    quandVisible(el, () => el.classList.add('vu'));
    return el;
  }

  /* ---------- Anatomie d'un produit : vue éclatée interactive ---------- */
  // Positions des zones sur les illustrations (en % de l'image)
  const PLANCHES = {
    smartphone: { image: 'images-site/explorer/anatomie-smartphone.webp', zones: { ecran: [44, 25], logiciel: [58, 17], capteurs: [60, 5], chassis: [63, 34], audio: [28, 41], connectique: [65, 51], puce: [48, 48], memoire: [58, 40], refroidissement: [31, 52], batterie: [52, 62], camera: [37, 75] } },
    ordinateur: { image: 'images-site/explorer/anatomie-ordinateur.webp', zones: { ecran: [55, 17], camera: [58, 4], logiciel: [43, 12], chassis: [23, 35], capteurs: [41, 37], connectique: [67, 36], refroidissement: [64, 49], puce: [44, 53], memoire: [57, 57], batterie: [47, 66], audio: [30, 71] } },
    voiture: { image: 'images-site/explorer/anatomie-voiture.webp', zones: { camera: [51, 9], logiciel: [56, 17], connectique: [74, 19], capteurs: [26, 23], refroidissement: [31, 31], ecran: [42, 40], habitacle: [57, 46], audio: [72, 42], batterie: [51, 63], moteur: [67, 71], chassis: [55, 77], roues: [44, 85] } }
  };
  PLANCHES.tablette = PLANCHES.smartphone;
  function anatomie(z, an, titre) {
    const comps = an.composants || []; if (comps.length < 3) { z.remove(); return; }
    const planche = PLANCHES[an.categorie];
    z.innerHTML = `<div class="ex-sec-tete"><h2>Anatomie</h2><p class="ex-aide">${planche ? 'Touchez un point pour découvrir chaque composant.' : 'Les pièces qui font l’appareil.'}</p></div>
      <div class="ex-anatomie${planche ? ' avec-planche' : ''}">
        ${planche ? `<div class="ex-planche"><img src="${planche.image}" alt="Vue éclatée schématique d’un appareil de ce type" decoding="async" onerror="this.closest('.ex-anatomie').classList.remove('avec-planche');this.parentNode.remove()">${comps.map((c, i) => { const p = planche.zones[c.zone]; return p ? `<button type="button" class="ex-repere" style="left:${p[0]}%;top:${p[1]}%" data-i="${i}" aria-label="${esc(c.nom)}"><span>${i + 1}</span></button>` : ''; }).join('')}</div>` : ''}
        <ol class="ex-composants">${comps.map((c, i) => `<li data-i="${i}"><button type="button" aria-expanded="${i === 0}"><span class="ex-comp-num">${i + 1}</span><span><b>${esc(c.nom)}</b><small>${esc(c.valeur)}</small></span></button><p>${esc(c.explication)}</p></li>`).join('')}</ol>
      </div>
      <p class="ex-aide">Illustration générique : l’emplacement réel des pièces varie selon les modèles${titre ? ` (fiche : ${esc(titre)})` : ''}.</p>`;
    z.classList.remove('attente');
    const choisir = i => {
      $$('.ex-composants li', z).forEach(li => { const on = Number(li.dataset.i) === i; li.classList.toggle('ouvert', on); $('button', li).setAttribute('aria-expanded', String(on)); });
      $$('.ex-repere', z).forEach(b => b.classList.toggle('actif', Number(b.dataset.i) === i));
    };
    z.addEventListener('click', e => {
      const b = e.target.closest('.ex-repere, .ex-composants button'); if (!b) return;
      const i = Number((b.closest('[data-i]') || b).dataset.i); choisir(i);
      if (b.classList.contains('ex-repere') && matchMedia('(max-width: 860px)').matches) $(`.ex-composants li[data-i="${i}"]`, z)?.scrollIntoView({ block: 'nearest', behavior: reduit() ? 'auto' : 'smooth' });
    });
    choisir(0);
  }
  function hierAujourdhui(z, cp, titre) {
    if (!cp?.lignes?.length) { z.remove(); return; }
    z.innerHTML = `<div class="ex-sec-tete"><h2>Hier et aujourd’hui</h2></div>
      <div class="ex-hier">
        <div class="ex-hier-tete"><a href="#/explorer/${enc(cp.ancien)}" class="ex-hier-produit"><span class="ex-hier-img charge"></span><small>${esc(cp.anneeAncien)}</small><b>${esc(cp.ancien)}</b></a><span class="ex-hier-ecart" aria-hidden="true"></span><span class="ex-hier-produit"><span class="ex-hier-img charge"></span><small>Aujourd’hui</small><b>${esc(titre)}</b></span></div>
        <table><caption class="cache">Comparaison entre ${esc(cp.ancien)} et ${esc(titre)}</caption><thead><tr><th scope="col">Critère</th><th scope="col">${esc(cp.ancien)}</th><th scope="col">${esc(titre)}</th></tr></thead>
        <tbody>${cp.lignes.map(l => `<tr><th scope="row">${esc(l.critere)}</th><td>${esc(l.ancien)}</td><td>${esc(l.actuel)}${l.facteur ? ` <span class="ex-facteur">${esc(l.facteur)}</span>` : ''}</td></tr>`).join('')}</tbody></table>
        <a class="bouton" href="#/explorer/duel/${enc(`${cp.ancien}|${titre}`)}">Voyage dans le temps complet</a>
      </div>`;
    z.classList.remove('attente');
    const imgs = $$('.ex-hier-img', z);
    imageWiki(cp.ancien, 330).then(im => poserImage(imgs[0], im, { mode: 'contain', alt: cp.ancien }));
    imageWiki(titre, 330).then(im => poserImage(imgs[1], im, { mode: 'contain', alt: titre }));
  }

  /* =====================================================================
     3. Voyage dans le temps (deux produits, deux époques)
     ===================================================================== */
  async function pageDuel(param) {
    const { main } = R(), g = ++generation;
    const [a = '', b = ''] = param.split('|').map(s => s.trim());
    if (!a || !b) { location.hash = '#/explorer'; return; }
    document.title = `${a} et ${b} — Voyage dans le temps — Radar Futur`;
    main.innerHTML = `<article class="ex ex-duel ex-en-cours" id="ex" aria-busy="true">
      <header class="ex-duel-tete">
        <a class="ex-fil" href="#/explorer">Explorer · Voyage dans le temps</a>
        <h1 class="ex-titre">${esc(a)} <span>et</span> ${esc(b)}</h1><p class="ex-accroche"></p>
        <div class="ex-statut">${R().ligneIA('ouvre ses sources')}</div>
      </header>
      <div class="ex-duel-scene">
        <div class="ex-duel-cote" data-cote="a"><span class="ex-duel-img charge"></span><small class="ex-duel-annee"></small><b>${esc(a)}</b><span class="ex-duel-prix"></span><p></p></div>
        <div class="ex-duel-ecart" aria-hidden="true"><span></span></div>
        <div class="ex-duel-cote" data-cote="b"><span class="ex-duel-img charge"></span><small class="ex-duel-annee"></small><b>${esc(b)}</b><span class="ex-duel-prix"></span><p></p></div>
      </div>
      <section class="ex-bloc"><table class="ex-duel-table"><caption class="cache">Comparaison critère par critère</caption><thead><tr><th scope="col">Critère</th><th scope="col">${esc(a)}</th><th scope="col"><span class="cache">Écart</span></th><th scope="col">${esc(b)}</th></tr></thead><tbody></tbody></table></section>
      <section class="ex-bloc ex-duel-entre" hidden><div class="ex-sec-tete"><h2>Entre les deux</h2></div><ol></ol></section>
      <section class="ex-bloc ex-duel-faits" hidden><div class="ex-sec-tete"><h2>Ce qui a changé</h2></div><ul></ul></section>
      <section class="ex-bloc ex-anecdote ex-duel-verdict" hidden></section>
      <footer class="ex-bloc ex-sources"></footer>
    </article>`;
    const ex = $('#ex'); couleurs(ex, '#2c6bed');
    const imgs = $$('.ex-duel-img', ex);
    imageWiki(a, 500).then(im => { if (g === generation) poserImage(imgs[0], im, { mode: 'contain', alt: a }); });
    imageWiki(b, 500).then(im => { if (g === generation) poserImage(imgs[1], im, { mode: 'contain', alt: b }); });
    const suivreS = R().suivreLigne(ex), statut = t => { if (g === generation) suivreS(t); };
    const r = { lignes: 0 }; let texte = '', image = 0;
    const ORDRE = ['titre', 'accroche', 'a', 'b', 'lignes', 'faits', 'entre', 'verdict'];
    const dessinerDuel = (d, fini) => {
      if (g !== generation || !d) return;
      if (d.accroche && !r.accroche) { r.accroche = 1; const p = $('.ex-accroche', ex); p.textContent = d.accroche; p.classList.add('apparait'); }
      for (const k of ['a', 'b']) {
        const o = d[k]; if (!o || r[k] || !ferme(d, k, ORDRE, fini)) continue; r[k] = 1;
        const c = $(`[data-cote="${k}"]`, ex);
        $('.ex-duel-annee', c).textContent = o.annee || ''; $('b', c).textContent = o.nom || (k === 'a' ? a : b); $('.ex-duel-prix', c).textContent = o.prix ? `Prix de lancement : ${o.prix}` : ''; $('p', c).textContent = o.resume || '';
        c.classList.add('apparait');
        if (o.image && !$('img', c)) imageWiki(o.image, 500).then(im => { if (im && g === generation) poserImage($('.ex-duel-img', c), im, { mode: 'contain', alt: o.nom }); });
      }
      if (d.a?.annee && d.b?.annee && !r.ecart) { const e = Math.abs(parseInt(d.b.annee) - parseInt(d.a.annee)); if (e) { r.ecart = 1; $('.ex-duel-ecart span', ex).textContent = `${e} an${e > 1 ? 's' : ''}`; ex.classList.add('avec-ecart'); } }
      const lignes = termines(d, 'lignes', ORDRE, fini).filter(l => l?.critere);
      const tb = $('.ex-duel-table tbody', ex);
      for (const l of lignes.slice(r.lignes)) {
        const tr = document.createElement('tr'); tr.className = `apparait gagne-${l.gagnant || 'egal'}`;
        tr.innerHTML = `<th scope="row">${esc(l.critere)}</th><td class="c-a">${esc(l.a)}</td><td class="c-f">${l.facteur ? `<span class="ex-facteur">${esc(l.facteur)}</span>` : ''}</td><td class="c-b">${esc(l.b)}</td>`;
        tb.appendChild(tr);
      }
      r.lignes = Math.max(r.lignes, lignes.length);
      const entre = termines(d, 'entre', ORDRE, fini).filter(e => e?.annee && e?.evenement), ol = $('.ex-duel-entre ol', ex);
      if (entre.length > ol.childElementCount) { for (const e of entre.slice(ol.childElementCount)) ol.insertAdjacentHTML('beforeend', `<li class="apparait"><b>${esc(e.annee)}</b><span>${esc(e.evenement)}</span></li>`); $('.ex-duel-entre', ex).hidden = false; }
      const faits = termines(d, 'faits', ORDRE, fini).filter(Boolean), ul = $('.ex-duel-faits ul', ex);
      if (faits.length > ul.childElementCount) { for (const f of faits.slice(ul.childElementCount)) ul.insertAdjacentHTML('beforeend', `<li class="apparait">${esc(f)}</li>`); $('.ex-duel-faits', ex).hidden = false; }
      if (d.verdict && fini && !r.verdict) { r.verdict = 1; const v = $('.ex-duel-verdict', ex); v.innerHTML = `<figure><span class="ex-anecdote-titre">Ce que l’écart raconte</span><blockquote>${esc(d.verdict)}</blockquote></figure>`; v.hidden = false; }
    };
    const cle = `d-${slug(`${a}--${b}`)}`;
    const fin = (d, instantane) => {
      if (instantane) ex.classList.add('ex-instantane');
      dessinerDuel(d, true);
      ex.classList.remove('ex-en-cours'); ex.removeAttribute('aria-busy');
      if (d.images) { if (d.images.a && !$('img', imgs[0])) poserImage(imgs[0], { url: d.images.a }, { mode: 'contain', alt: a }); if (d.images.b && !$('img', imgs[1])) poserImage(imgs[1], { url: d.images.b }, { mode: 'contain', alt: b }); }
      $('.ex-statut', ex).hidden = true;
      $('.ex-sources', ex).innerHTML = `<p class="mention-ia">Comparaison écrite par l’IA${d.le ? ` ${R().dateRelative(d.le)}` : ''}. Les caractéristiques anciennes viennent des fiches de l’époque.</p>${(d.sources || []).length ? `<ul>${d.sources.map(s => `<li><a href="${esc(R().lienSur(s.url))}" target="_blank" rel="noopener">${esc(s.titre)}</a></li>`).join('')}</ul>` : ''}
        <p class="ex-puces"><a href="#/explorer/${enc(a)}">Explorer ${esc(a)}</a><a href="#/explorer/${enc(b)}">Explorer ${esc(b)}</a></p>`;
      document.title = `${d.titre || `${a} et ${b}`} — Voyage dans le temps — Radar Futur`;
      historique.ajouter({ lien: `#/explorer/duel/${enc(`${a}|${b}`)}`, titre: d.titre || `${a} et ${b}`, type: 'duel', couleur: '#2c6bed', accroche: d.accroche });
    };
    const pret = memoExplo.lire(cle);
    if (pret) { fin(pret, true); return; }
    try {
      const d = await R().appelIA('duel', { a, b }, { surEtape: statut, surMorceau: (p, t) => { if (p !== 'd' || g !== generation) return; texte += t; if (!image) image = requestAnimationFrame(() => { image = 0; dessinerDuel(jsonPartiel(texte), false); }); } });
      memoExplo.ecrire(cle, d);
      if (g !== generation) return;
      cancelAnimationFrame(image); fin(d, false);
    } catch (e) {
      if (g !== generation) return;
      ex.classList.remove('ex-en-cours'); $('.ex-statut', ex).hidden = true;
      const zone = document.createElement('div'); zone.className = 'ex-bloc'; $('.ex-duel-scene', ex).after(zone);
      erreurCarte(zone, e.message || 'La comparaison n’a pas pu être écrite.', () => pageDuel(param));
    }
  }

  /* =====================================================================
     4. Conseiller d'achat : questionnaire sur mesure, puis les produits parfaits
     ===================================================================== */
  const RAYONS = [
    ['Smartphone', 'Photo, autonomie, budget'], ['Ordinateur portable', 'Travail, études, jeux'], ['Voiture', 'Citadine, familiale, électrique'], ['Téléviseur', 'Taille, image, salon'],
    ['Casque audio', 'Réduction de bruit, sport'], ['Tablette', 'Lecture, dessin, travail'], ['Montre connectée', 'Sport, santé, autonomie'], ['Aspirateur robot', 'Animaux, surface, lavage'],
    ['Vélo électrique', 'Ville, trajets, randonnée'], ['Console de jeux', 'Famille, solo, nomade'], ['Appareil photo', 'Voyage, vidéo, débutant'], ['Enceinte connectée', 'Maison, nomade, musique']
  ];
  const CAT_RAYON = { Smartphone: 'smartphone', 'Ordinateur portable': 'pc-portable', Voiture: 'voiture-electrique', 'Téléviseur': 'tv', 'Casque audio': 'casque', Tablette: 'tablette', 'Montre connectée': 'montre', 'Aspirateur robot': 'aspirateur-robot', 'Vélo électrique': 'velo-electrique', 'Console de jeux': 'console', 'Appareil photo': 'appareil-photo', 'Enceinte connectée': 'enceinte' };
  const NIVEAUX = ['Sans importance', 'Peu important', 'Important', 'Très important', 'Essentiel'];
  function pageConseiller(param) {
    const produit = String(param || '').trim();
    if (produit) { sessionConseiller(produit); return; }
    ++generation;
    const { main } = R();
    document.title = 'Conseiller d’achat — Radar Futur';
    const h = R().memoire.lire('conseils', []);
    main.innerHTML = `<div class="cs">
      <header class="cs-tete">
        <h1>Trouvons le produit fait pour vous</h1>
        <p>Dites ce que vous cherchez, même hors de la tech. L’IA vous pose les bonnes questions, regarde les modèles et les prix du moment, puis choisit pour vous.</p>
        <form class="ex-recherche cs-form" id="cs-form"><label class="cache" for="cs-produit">Ce que vous cherchez</label>
          <input class="champ" id="cs-produit" placeholder="Un smartphone, une citadine…" autocomplete="off" maxlength="80" enterkeyhint="go">
          <button class="bouton plein" type="submit">Commencer</button></form>
      </header>
      <section class="cs-rayons" aria-label="Rayons">${RAYONS.map(([n, d], i) => `<a class="cs-rayon" href="#/conseiller/${enc(n)}" data-rayon="${CAT_RAYON[n]}" style="--i:${i}"><b>${esc(n)}</b><small>${esc(d)}</small></a>`).join('')}</section>
      ${h.length ? `<section class="cs-historique"><div class="tete-section"><h2>Vos derniers conseils</h2></div><ul>${h.map((x, i) => `<li><button type="button" data-i="${i}"><b>${esc(x.produit)}</b><small>${esc(x.resultat?.recommandations?.[0]?.nom || '')} · ${R().dateRelative(new Date(x.quand).toISOString())}</small></button></li>`).join('')}</ul></section>` : ''}
      <p class="mention-ia">Conseils écrits par l’IA à partir de vos réponses et de recherches sur Internet. Vérifiez les prix avant d’acheter.</p>
    </div>`;
    window.RFProduits?.index().then(idx => { for (const a of $$('.cs-rayon')) { const i = window.RFProduits.photoRayon(a.dataset.rayon, idx); if (i && !a.querySelector('img')) a.insertAdjacentHTML('afterbegin', i); } }).catch(() => {});
    $('#cs-form').onsubmit = e => { e.preventDefault(); const v = $('#cs-produit').value.trim(); if (v.length > 1) location.hash = `#/conseiller/${enc(v)}`; };
    $('.cs-historique')?.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const x = h[Number(b.dataset.i)]; if (x) { sessionConseiller(x.produit, x); } });
  }

  function sessionConseiller(produit, ancien = null) {
    const { main } = R(), g = ++generation;
    document.title = `${produit} — Conseiller d’achat — Radar Futur`;
    main.innerHTML = `<div class="cs cs-session" id="cs">
      <div class="cs-barre"><button type="button" class="icone-bouton" id="cs-retour" aria-label="Question précédente"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
        <div class="cs-progression" aria-hidden="true"><span></span></div><span class="cs-etape"></span></div>
      <p class="cs-sujet"><a href="#/conseiller">Conseiller d’achat</a> · <b>${esc(produit)}</b></p>
      <div class="cs-scene" id="cs-scene" aria-live="polite"></div>
      <aside class="cs-recap" id="cs-recap" hidden><h2>Vos réponses</h2><ul></ul></aside>
    </div>`;
    const cs = $('#cs'), scene = $('#cs-scene');
    const s = { phase: 1, questions: [], i: 0, reponses: {}, attente: null, textes: { 1: '', 2: '' }, finies: { 1: false, 2: false }, titre: '' };
    const total = () => Math.max(12, s.questions.length + (s.finies[2] ? 0 : s.phase === 1 ? 6 : 0));
    const progression = () => {
      const p = Math.min(.96, s.i / total());
      $('.cs-progression span', cs).style.setProperty('--p', p);
      $('.cs-etape', cs).textContent = s.phase === 1 ? 'Vos besoins' : s.phase === 2 ? 'On affine' : 'Résultats';
      $('#cs-retour').disabled = s.i === 0 && s.phase !== 3;
    };
    const recap = () => {
      const l = Object.values(s.reponses); $('#cs-recap').hidden = !l.length;
      $('#cs-recap ul').innerHTML = l.map(r => `<li><small>${esc(r.question)}</small><b>${esc(texteReponse(r))}</b></li>`).join('');
    };
    const chargerPhase = phase => {
      s.textes[phase] = ''; s.finies[phase] = false;
      const prefixe = phase === 1 ? 'q' : 'p';
      return R().appelIA('questions', { produit, phase, reponses: phase === 2 ? lisible(s.reponses) : undefined }, {
        surMorceau: (p, t) => {
          if (p !== 'q' || g !== generation) return; s.textes[phase] += t;
          const d = jsonPartiel(s.textes[phase]); if (!d) return;
          if (d.titre && !s.titre) s.titre = d.titre;
          const prets = termines(d, 'questions', ['titre', 'intro', 'questions'], false);
          ajouter(prets.map((q, k) => ({ ...q, id: `${prefixe}${k + 1}`, phase })), phase);
        }
      }).then(r => { if (g !== generation) return; ajouter(r.questions.map(q => ({ ...q, phase })), phase, true); s.finies[phase] = true; if (s.attente === phase) montrer(); })
        .catch(e => { if (g !== generation) return; s.finies[phase] = true; if (phase === 2 && Object.keys(s.reponses).length >= 4) { if (s.attente === 2) resultats(); return; } if (s.attente === phase || !s.questions.length) erreurCarte(scene, e.message, () => sessionConseiller(produit)); });
    };
    // ajoute les questions arrivées (sans doublon : la version finale remplace la version partielle)
    const ajouter = (liste, phase, final = false) => {
      for (const q of liste) {
        if (!q?.question || !q.type) continue;
        if (['choix', 'multi'].includes(q.type) && (!Array.isArray(q.options) || q.options.length < 2)) continue;
        if (q.type === 'importance' && (!Array.isArray(q.criteres) || q.criteres.length < 2)) continue;
        const j = s.questions.findIndex(x => x.id === q.id);
        if (j < 0) s.questions.push(normaliser(q)); else if (final && j > s.i) s.questions[j] = normaliser(q);
      }
      if (s.attente === phase && s.questions[s.i]) montrer();
      progression();
    };
    const montrer = () => {
      if (g !== generation) return;
      const q = s.questions[s.i];
      if (!q) {
        if (s.phase === 1 && s.finies[1]) { s.phase = 2; s.attente = 2; attenteQuestion('Merci ! L’IA affine selon vos réponses…'); chargerPhase(2); return; }
        if (s.phase === 2 && s.finies[2]) { resultats(); return; }
        s.attente = s.phase; attenteQuestion(s.phase === 1 ? 'L’IA prépare la question suivante…' : 'L’IA affine selon vos réponses…'); return;
      }
      if (q.phase === 2 && s.phase === 1) s.phase = 2;
      s.attente = null; progression();
      scene.innerHTML = questionHTML(q, s.reponses[q.id], s.i === 0 && s.titre ? s.titre : '');
      const carte = $('.cs-question', scene); carte.classList.add('entre');
      brancherQuestion(carte, q, v => { s.reponses[q.id] = { question: q.question, type: q.type, valeur: v }; recap(); s.i++; montrer(); });
      setTimeout(() => $('.cs-question [autofocus], .cs-question button, .cs-question input', scene)?.focus({ preventScroll: true }), 60);
    };
    const attenteQuestion = t => { progression(); scene.innerHTML = `<div class="cs-question cs-attente"><span class="cs-orbe" aria-hidden="true"></span>${R().ligneIA(t)}</div>`; };
    const resultats = async () => {
      s.phase = 3; progression(); $('.cs-progression span', cs).style.setProperty('--p', 1);
      cs.classList.add('cs-fin');
      scene.innerHTML = `<div class="cs-resultats" id="cs-res"><header class="cs-res-tete"><span class="cs-res-sur">Sélection pour vous</span><h2>Les produits faits pour vous</h2><p class="cs-profil"></p>
        <div class="ex-statut">${R().ligneIA('Recherche des modèles et des prix actuels')}</div></header>
        <div class="cs-criteres"></div><div class="cs-recos"></div><div class="cs-plus"></div></div>`;
      const res = $('#cs-res'); let t = '', im = 0;
      const ORDRE = ['profil', 'criteres', 'recommandations', 'alternatives', 'conseils'];
      const rr = { recos: 0 };
      const peindre = (d, fini) => {
        if (!d || g !== generation) return;
        if (d.profil && !rr.profil && ferme(d, 'profil', ORDRE, fini)) { rr.profil = 1; const p = $('.cs-profil', res); p.textContent = d.profil; p.classList.add('apparait'); }
        if (!rr.criteres && ferme(d, 'criteres', ORDRE, fini) && d.criteres?.length) { rr.criteres = 1; const z = $('.cs-criteres', res); z.innerHTML = `<h3>Ce qui compte pour vous</h3><ul>${d.criteres.slice().sort((x, y) => y.poids - x.poids).map(c => `<li><span>${esc(c.nom)}</span><span class="cs-poids"><span style="--v:${Math.max(.04, Math.min(1, c.poids / 100))}"></span></span></li>`).join('')}</ul>`; z.classList.add('apparait'); }
        const recos = termines(d, 'recommandations', ORDRE, fini).filter(x => x?.nom);
        for (let k = rr.recos; k < recos.length; k++) $('.cs-recos', res).appendChild(recoEl(recos[k], k, produit));
        rr.recos = Math.max(rr.recos, recos.length);
      };
      try {
        const d = ancien?.resultat && ancien.produit === produit && !Object.keys(s.reponses).length ? ancien.resultat
          : await R().appelIA('recommandation', { produit, reponses: lisible(s.reponses) }, { surEtape: x => { if (g === generation) (res.suivreL ||= R().suivreLigne(res))(x); }, surMorceau: (p, m) => { if (p !== 'r' || g !== generation) return; t += m; if (!im) im = requestAnimationFrame(() => { im = 0; peindre(jsonPartiel(t), false); }); } });
        if (g !== generation) return;
        cancelAnimationFrame(im); peindre(d, true);
        $('.ex-statut', res).hidden = true;
        $('.cs-plus', res).innerHTML = `${d.alternatives?.length ? `<section><h3>À regarder aussi</h3><div class="ex-puces">${d.alternatives.map(a => `<a href="https://www.google.com/search?tbm=shop&q=${enc(a)}" target="_blank" rel="noopener">${esc(a)}</a>`).join('')}</div></section>` : ''}
          ${d.conseils?.length ? `<section><h3>Avant d’acheter</h3><ul class="cs-conseils">${d.conseils.map(c => `<li>${esc(c)}</li>`).join('')}</ul></section>` : ''}
          ${d.sources?.length ? `<section class="ex-sources"><p class="mention-ia">Sources consultées par l’IA :</p><ul>${d.sources.map(x => `<li><a href="${esc(R().lienSur(x.url))}" target="_blank" rel="noopener">${esc(x.titre)}</a></li>`).join('')}</ul></section>` : ''}
          <div class="cs-refaire"><button type="button" class="bouton" id="cs-modifier">Modifier mes réponses</button><a class="bouton discret" href="#/conseiller">Chercher autre chose</a></div>`;
        $('#cs-modifier').onclick = () => { s.phase = 2; s.i = Math.max(0, s.questions.length - 1); cs.classList.remove('cs-fin'); montrer(); };
        if (Object.keys(s.reponses).length) { const h = R().memoire.lire('conseils', []); R().memoire.ecrire('conseils', [{ produit, quand: Date.now(), resultat: d }, ...h.filter(x => x.produit !== produit)].slice(0, 8)); }
      } catch (e) { if (g === generation) erreurCarte($('.cs-recos', res), e.message, () => resultats()); $('.ex-statut', res).hidden = true; }
    };
    $('#cs-retour').onclick = () => {
      if (s.phase === 3) { s.phase = 2; s.i = Math.max(0, s.questions.length - 1); cs.classList.remove('cs-fin'); montrer(); return; }
      if (s.i > 0) { s.i--; montrer(); }
    };
    if (ancien?.resultat) { resultats(); return; }
    s.attente = 1; attenteQuestion(`L’IA prépare des questions sur mesure pour « ${produit} »…`);
    chargerPhase(1);
  }
  const normaliser = q => {
    const o = { ...q };
    if (o.type === 'curseur') { o.min = Number(o.min) || 0; o.max = Number(o.max) > o.min ? Number(o.max) : o.min + 100; o.pas = Number(o.pas) || Math.max(1, Math.round((o.max - o.min) / 50)); o.defaut = Math.min(o.max, Math.max(o.min, Number(o.defaut) || Math.round((o.min + o.max) / 2))); }
    if (Array.isArray(o.options)) o.options = o.options.map(x => typeof x === 'string' ? { label: x } : x).filter(x => x?.label);
    return o;
  };
  const texteReponse = r => r.type === 'curseur' ? `${nf(r.valeur.v)} ${r.valeur.u || ''}`.trim() : r.type === 'importance' ? Object.entries(r.valeur).filter(([, n]) => n >= 3).map(([k]) => k).join(', ') || 'Rien d’essentiel' : Array.isArray(r.valeur) ? r.valeur.join(', ') : String(r.valeur);
  const lisible = rep => Object.fromEntries(Object.values(rep).map(r => [r.question, r.type === 'importance' ? Object.fromEntries(Object.entries(r.valeur).map(([k, n]) => [k, NIVEAUX[n]])) : r.type === 'curseur' ? `${r.valeur.v} ${r.valeur.u || ''}`.trim() : r.valeur]));

  function questionHTML(q, deja, titre) {
    const v = deja?.valeur;
    const corps = {
      choix: () => `<div class="cs-options">${q.options.map((o, k) => `<button type="button" class="cs-option${v === o.label ? ' choisi' : ''}" data-v="${esc(o.label)}" style="--k:${k}">${o.emoji ? `<span class="cs-emoji" aria-hidden="true">${esc(o.emoji)}</span>` : ''}<b>${esc(o.label)}</b>${o.description ? `<small>${esc(o.description)}</small>` : ''}</button>`).join('')}</div>`,
      multi: () => `<div class="cs-options multi">${q.options.map((o, k) => `<button type="button" class="cs-option" aria-pressed="${Array.isArray(v) && v.includes(o.label)}" data-v="${esc(o.label)}" style="--k:${k}">${o.emoji ? `<span class="cs-emoji" aria-hidden="true">${esc(o.emoji)}</span>` : ''}<b>${esc(o.label)}</b>${o.description ? `<small>${esc(o.description)}</small>` : ''}</button>`).join('')}</div>
        <div class="cs-suite"><button type="button" class="bouton plein" data-ok>Continuer</button><button type="button" class="bouton discret" data-passer>Peu importe</button></div>`,
      curseur: () => { const val = v?.v ?? q.defaut; return `<div class="cs-curseur"><output class="cs-valeur">${nf(val)} <small>${esc(q.unite || '')}</small></output>
        <input type="range" min="${q.min}" max="${q.max}" step="${q.pas}" value="${val}" aria-label="${esc(q.question)}" style="--k:${(val - q.min) / (q.max - q.min)}"><div class="cs-bornes"><span>${nf(q.min)} ${esc(q.unite || '')}</span><span>${nf(q.max)} ${esc(q.unite || '')}</span></div></div>
        <div class="cs-suite"><button type="button" class="bouton plein" data-ok>Continuer</button></div>`; },
      importance: () => `<div class="cs-importance">${q.criteres.map(c => { const n = v?.[c] ?? 2; return `<div class="cs-crit" data-c="${esc(c)}"><span>${esc(c)}</span><div class="cs-niveaux" role="radiogroup" aria-label="${esc(c)}">${NIVEAUX.map((l, k) => `<button type="button" role="radio" aria-checked="${k === n}" data-n="${k}" title="${l}" aria-label="${esc(c)} : ${l}"${k <= n ? ' class="plein"' : ''}></button>`).join('')}</div><small>${NIVEAUX[n]}</small></div>`; }).join('')}</div>
        <div class="cs-suite"><button type="button" class="bouton plein" data-ok>Continuer</button></div>`,
      ouinon: () => `<div class="cs-options cs-deux"><button type="button" class="cs-option${v === 'Oui' ? ' choisi' : ''}" data-v="Oui"><b>Oui</b></button><button type="button" class="cs-option${v === 'Non' ? ' choisi' : ''}" data-v="Non"><b>Non</b></button></div>
        <div class="cs-suite"><button type="button" class="bouton discret" data-v="Je ne sais pas">Je ne sais pas</button></div>`
    }[q.type];
    return `<div class="cs-question">${titre ? `<p class="cs-titre-q">${esc(titre)}</p>` : ''}<h2>${esc(q.question)}</h2>${q.aide ? `<p class="cs-aide">${esc(q.aide)}</p>` : ''}${corps ? corps() : ''}</div>`;
  }
  function brancherQuestion(carte, q, valider) {
    if (q.type === 'choix' || q.type === 'ouinon') {
      carte.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; $$('.cs-option', carte).forEach(x => x.classList.toggle('choisi', x === b)); setTimeout(() => valider(b.dataset.v), reduit() ? 0 : 220); });
    } else if (q.type === 'multi') {
      carte.addEventListener('click', e => {
        const b = e.target.closest('.cs-option'); if (b) { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); return; }
        if (e.target.closest('[data-passer]')) { valider(['Peu importe']); return; }
        if (e.target.closest('[data-ok]')) { const l = $$('.cs-option[aria-pressed="true"]', carte).map(x => x.dataset.v); if (!l.length) { R().toast('Choisissez au moins une réponse, ou « Peu importe »'); return; } valider(l); }
      });
    } else if (q.type === 'curseur') {
      const r = $('input[type="range"]', carte), o = $('.cs-valeur', carte);
      r.addEventListener('input', () => { o.innerHTML = `${nf(Number(r.value))} <small>${esc(q.unite || '')}</small>`; r.style.setProperty('--k', (r.value - q.min) / (q.max - q.min)); });
      $('[data-ok]', carte).onclick = () => valider({ v: Number(r.value), u: q.unite || '' });
    } else if (q.type === 'importance') {
      carte.addEventListener('click', e => {
        const b = e.target.closest('[data-n]');
        if (b) { const c = b.closest('.cs-crit'), n = Number(b.dataset.n); $$('[data-n]', c).forEach(x => { x.setAttribute('aria-checked', String(x === b)); x.classList.toggle('plein', Number(x.dataset.n) <= n); }); $('small', c).textContent = NIVEAUX[n]; return; }
        if (e.target.closest('[data-ok]')) valider(Object.fromEntries($$('.cs-crit', carte).map(c => [c.dataset.c, Number($('[aria-checked="true"]', c)?.dataset.n ?? 2)])));
      });
    }
    carte.addEventListener('keydown', e => {
      if (/^[1-9]$/.test(e.key) && (q.type === 'choix' || q.type === 'ouinon')) { $$('.cs-option', carte)[Number(e.key) - 1]?.click(); }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') $('[data-ok]', carte)?.click();
    });
  }
  function recoEl(x, k, recherche) {
    const el = document.createElement('article'); el.className = `cs-reco apparait${k === 0 ? ' premier' : ''}`;
    const notes = Object.entries(x.notes && typeof x.notes === 'object' ? x.notes : {}).map(([n, v]) => [n, Number(v)]).filter(([, v]) => isFinite(v));
    const sc = Math.max(0, Math.min(100, Math.round(Number(x.score) || 0)));
    el.innerHTML = `<div class="cs-reco-img charge"></div>
      <div class="cs-reco-corps">
        <div class="cs-reco-tete"><span class="cs-reco-titre">${esc(x.titre || (k === 0 ? 'Le meilleur choix pour vous' : 'Une autre option'))}</span>
          ${sc ? `<span class="cs-score" style="--v:${sc / 100}" role="img" aria-label="Correspond à ${sc} % à vos réponses"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5"/><circle class="cs-score-arc" cx="18" cy="18" r="15.5" pathLength="100"/></svg><b>${sc}<small>%</small></b></span>` : ''}</div>
        <h3>${esc(x.nom)}</h3>${x.prix ? `<p class="cs-prix">${esc(x.prix)}</p>` : ''}
        ${Array.isArray(x.pourquoi) && x.pourquoi.length ? `<ul class="cs-pourquoi">${x.pourquoi.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
        ${x.compromis ? `<p class="cs-compromis"><b>À accepter :</b> ${esc(x.compromis)}</p>` : ''}
        ${x.idealSi ? `<p class="cs-ideal"><b>Idéal si</b> ${esc(x.idealSi)}</p>` : ''}
        ${notes.length ? `<dl class="cs-notes">${notes.map(([n, v]) => `<div><dt>${esc(n)}</dt><dd><span style="--v:${Math.max(0, Math.min(10, v)) / 10}"></span><b>${nf(v, v % 1 ? 1 : 0)}</b></dd></div>`).join('')}</dl>` : ''}
        <div class="cs-actions"><a class="bouton plein" href="https://www.google.com/search?tbm=shop&q=${enc(x.nom)}" target="_blank" rel="noopener">Voir les prix</a><a class="bouton" href="#/explorer/${enc(x.nom)}">Explorer ce produit</a></div>
      </div>`;
    imageWiki(x.nom, 500).then(im => poserImage($('.cs-reco-img', el), im, { mode: 'contain', alt: x.nom }));
    quandVisible(el, () => el.classList.add('vu'));
    return el;
  }

  /* ---------- Branchement dans le site ---------- */
  function pageExplorer(p) {
    const param = String(p || '').trim();
    if (!param) { ++generation; pageAccueilExplorer(); return; }
    if (param === 'voyage') { ++generation; pageAccueilExplorer(); $('.ex-modes [data-mode="duel"]')?.click(); document.activeElement?.blur(); return; }   // entrée directe depuis le menu
    if (param.startsWith('duel/')) { pageDuel(param.slice(5)); return; }
    pageExploration(param);
  }
  window.RFExtras = window.RFExtras || { pages: {} };
  Object.assign(window.RFExtras.pages, { explorer: pageExplorer, conseiller: pageConseiller });
  window.RFExplorer = { jsonPartiel, imageWiki };
  // page ouverte directement avant le chargement de ce fichier : on l'affiche maintenant
  if (/^#\/(explorer|conseiller)\b/.test(location.hash) && !document.querySelector('.ex, .ex-accueil, .cs')) setTimeout(() => dispatchEvent(new HashChangeEvent('hashchange')), 0);
})();
