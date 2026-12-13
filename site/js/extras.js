/* Radar Futur — les fonctions « en plus » :
   · Stories : les actus du jour en plein écran, une photo et une phrase, on touche ou on glisse pour passer ;
   · Brief du matin (façon « Now Brief ») : bonjour, date, météo, point audio lu par la voix du site, actus clés, vos suivis ;
   · Suivi de produits : « Suivre » un produit, puis ses nouvelles actus arrivent dans « Vos suivis » (et une notification si l'appli est ouverte) ;
   · Le mot tech du jour ;
   · Alertes sur le téléphone (ntfy, gratuit) ;
   · Dictée vocale pour poser sa question à l'assistant. */
(function () {
  'use strict';
  const R = () => window.RF;
  const SUJET_NTFY = 'radar-futur-gpq8m9nf0ci0';
  const jour = (d = new Date()) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(d);
  const lireJSON = async f => { try { const r = await fetch(`${f}?v=${Date.now() / 6e4 | 0}`); return r.ok ? await r.json() : null; } catch { return null; } };
  const donnees = { brief: null, chargees: false };
  const charger = async () => { if (donnees.chargees) return; donnees.chargees = true; const b = await lireJSON('data/brief.json'); donnees.brief = Array.isArray(b?.sujets) && b.sujets.length ? b : null; };
  const age = a => (Date.now() - Date.parse(a.date)) / 36e5;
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
    const parRub = new Map();
    for (const a of [...pool].sort((x, y) => poids(y) - poids(x))) { if (!parRub.has(a.rubrique)) parRub.set(a.rubrique, []); if (parRub.get(a.rubrique).length < 5) parRub.get(a.rubrique).push(a); }
    const groupes = [...parRub.entries()].map(([rub, l]) => ({ rub, nom: R().rubrique(rub).court, articles: l }));
    const une = [...pool].sort((x, y) => poids(y) - poids(x)).slice(0, 6);
    return une.length ? [{ rub: 'une', nom: 'À la une', articles: une }, ...groupes] : groupes;
  }
  function bulles(z) {
    if (!z) return;
    const g = groupesStories(); if (g.length < 2) { z.innerHTML = ''; return; }
    const vues = R().memoire.lire('stories-vues', {}), { esc } = R();
    z.innerHTML = `<div class="x-bulles" role="list" aria-label="Stories du jour">${g.map((x, i) => {
      const toutVu = x.articles.every(a => vues[a.id]);
      return `<button type="button" role="listitem" class="x-bulle${toutVu ? ' vue' : ''}" data-groupe="${i}" data-rub="${esc(x.rub)}"><span class="x-anneau">${R().imgPhoto(x.articles[0].image.url, 160, 'loading="lazy"')}</span><small>${esc(x.nom)}</small></button>`;
    }).join('')}</div>`;
    z.querySelector('.x-bulles').addEventListener('click', e => { const b = e.target.closest('[data-groupe]'); if (b) ouvrirStories(g, +b.dataset.groupe); });
  }
  function ouvrirStories(groupes, gi, ai = 0) {
    const { esc, lienArticle, photo } = R();
    const vues = R().memoire.lire('stories-vues', {});
    const fond = document.createElement('div'); fond.className = 'x-stories'; fond.setAttribute('role', 'dialog'); fond.setAttribute('aria-modal', 'true'); fond.setAttribute('aria-label', 'Stories');
    document.body.appendChild(fond); document.body.classList.add('x-sans-defilement');
    const DUREE = 6500; let t0 = 0, pause = false, ecoule = 0, raf = 0;
    const rendre = () => {
      const g = groupes[gi], a = g.articles[ai];
      vues[a.id] = 1; R().memoire.ecrire('stories-vues', Object.fromEntries(Object.entries(vues).slice(-400)));
      fond.innerHTML = `<div class="x-story" data-rub="${esc(a.rubrique)}">
        <img class="x-story-fond" src="${esc(photo(a.image.url, 1100))}" alt="" referrerpolicy="no-referrer">
        <img class="x-story-img" src="${esc(photo(a.image.url, 1100))}" alt="" referrerpolicy="no-referrer">
        <div class="x-barres">${g.articles.map((_, k) => `<i><b style="--p:${k < ai ? 1 : 0}"></b></i>`).join('')}</div>
        <div class="x-story-tete"><span class="rub" data-rub="${esc(a.rubrique)}">${esc(g.nom)}</span><small>${R().dateRelative(a.date)}</small><button type="button" class="icone-bouton x-fermer" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
        <div class="x-story-texte"><h2>${esc(a.titre)}</h2><p>${esc(a.chapo || a.resume || '')}</p><a class="bouton plein" href="${lienArticle(a)}">Lire l’article</a></div>
        <button type="button" class="x-zone x-prec" aria-label="Précédente"></button><button type="button" class="x-zone x-suiv" aria-label="Suivante"></button></div>`;
      fond.querySelector('.x-fermer').onclick = fermer;
      fond.querySelector('.x-prec').onclick = () => aller(-1);
      fond.querySelector('.x-suiv').onclick = () => aller(1);
      fond.querySelector('.bouton').onclick = fermer;
      t0 = performance.now(); ecoule = 0;
    };
    const barre = () => fond.querySelectorAll('.x-barres b')[ai];
    const boucle = t => {
      if (!pause) { const p = Math.min(1, (ecoule + (t - t0)) / DUREE); barre()?.style.setProperty('--p', p); if (p >= 1) { aller(1); } }
      raf = requestAnimationFrame(boucle);
    };
    const aller = s => {
      ai += s;
      if (ai >= groupes[gi].articles.length) { gi++; ai = 0; }
      if (ai < 0) { gi--; if (gi < 0) { gi = 0; ai = 0; } else ai = groupes[gi].articles.length - 1; }
      if (gi >= groupes.length) return fermer();
      rendre();
    };
    function fermer() { cancelAnimationFrame(raf); fond.classList.add('x-sort'); document.body.classList.remove('x-sans-defilement'); removeEventListener('keydown', clavier); setTimeout(() => { fond.remove(); bulles(document.getElementById('x-stories')); }, 260); }
    const clavier = e => { if (e.key === 'Escape') fermer(); if (e.key === 'ArrowRight') aller(1); if (e.key === 'ArrowLeft') aller(-1); };
    addEventListener('keydown', clavier);
    // appui long : pause ; glisser vers le bas : fermer ; glisser sur le côté : rubrique suivante
    let x0 = 0, y0 = 0, appui = 0;
    fond.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; appui = setTimeout(() => { pause = true; ecoule += performance.now() - t0; fond.classList.add('x-pause'); }, 220); });
    fond.addEventListener('pointerup', e => {
      clearTimeout(appui);
      if (pause) { pause = false; t0 = performance.now(); fond.classList.remove('x-pause'); e.preventDefault(); return; }
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (dy > 90 && Math.abs(dy) > Math.abs(dx)) fermer();
      else if (Math.abs(dx) > 70) { gi += dx < 0 ? 1 : -1; ai = 0; if (gi < 0) gi = 0; if (gi >= groupes.length) fermer(); else rendre(); }
    });
    rendre(); raf = requestAnimationFrame(boucle);
  }

  /* =================== Mot tech du jour =================== */
  function motDuJour() {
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
      ${m ? `<div class="x-mot"><span class="x-etiquette">Le mot tech du jour</span><h3>${esc(m.terme)}</h3><p>${esc(m.definition)}</p><a class="lien-fleche" href="${lienArticle(m.article)}">Dans l’article : ${esc(m.article.titre)}</a></div>` : ''}
      <a class="x-tuile-accueil x-tuile-carte" href="#/carte"><span class="x-etiquette">La carte des actus</span><h3>Le monde de la tech</h3><p>${situes ? `${situes} actus de la semaine placées sur la carte` : 'Où se passe l’actualité tech, sur une carte'}</p></a>
      <a class="x-tuile-accueil x-tuile-histoire" href="#/histoire"><span class="x-etiquette">Frise de l’histoire</span><h3>D’où vient cette techno ?</h3><p>L’IA retrace l’histoire de n’importe quelle technologie</p></a>
      <a class="x-tuile-accueil x-tuile-prix" href="#/prix"><span class="x-etiquette">Baisses de prix</span><h3>Les bons prix du moment</h3><p>Les meilleurs prix repérés pour les produits du comparateur</p></a>
    </section>`;
  }

  /* =================== Brief du matin (façon « Now Brief ») =================== */
  const salut = () => { const h = new Date().getHours(); return h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'; };
  const pseudoArticle = b => ({ id: b.id, titre: b.titre, chapo: b.intro, resume: '', corps: [...b.sujets.map(s => s.texte), b.conclusion].filter(Boolean), rubrique: 'ia', date: b.le });
  function carteBrief(z) {
    if (!z) return;
    const b = donnees.brief; if (!b) { z.innerHTML = ''; return; }
    const { esc } = R(), duree = R().voix()[b.id]?.d;
    const aujourdhui = b.jour === jour();
    z.innerHTML = `<a class="x-brief-carte" href="#/brief"><div class="x-brief-gauche"><span class="x-etiquette">${aujourdhui ? 'Le brief du matin' : 'Le dernier brief'}</span><h2>${salut()} !</h2>
      <p>${esc(b.titre)} · ${b.sujets.length} sujets${duree ? ` · ${Math.max(1, Math.round(duree / 60))} min à écouter` : ''}</p></div>
      <div class="x-brief-vignettes">${b.sujets.filter(s => s.image).slice(0, 3).map(s => `<span>${R().imgPhoto(s.image, 200, 'loading="lazy"')}</span>`).join('')}</div>
      <span class="x-brief-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span></a>`;
  }
  const METEO = { 0: ['Grand soleil', '☀️'], 1: ['Plutôt ensoleillé', '🌤️'], 2: ['Éclaircies', '⛅'], 3: ['Couvert', '☁️'], 45: ['Brouillard', '🌫️'], 48: ['Brouillard givrant', '🌫️'], 51: ['Bruine', '🌦️'], 53: ['Bruine', '🌦️'], 55: ['Bruine', '🌦️'], 61: ['Pluie faible', '🌧️'], 63: ['Pluie', '🌧️'], 65: ['Forte pluie', '🌧️'], 71: ['Neige faible', '🌨️'], 73: ['Neige', '🌨️'], 75: ['Forte neige', '❄️'], 80: ['Averses', '🌦️'], 81: ['Averses', '🌧️'], 82: ['Fortes averses', '⛈️'], 95: ['Orages', '⛈️'], 96: ['Orages et grêle', '⛈️'], 99: ['Orages et grêle', '⛈️'] };
  async function meteo(zone) {
    const pos = R().memoire.lire('meteo-position', null);
    if (!pos) {
      zone.innerHTML = `<div class="x-meteo-vide"><span>Ajoutez la météo de chez vous à votre brief.</span><button type="button" class="bouton" id="x-meteo-ok">Afficher la météo</button></div>`;
      document.getElementById('x-meteo-ok').onclick = () => navigator.geolocation?.getCurrentPosition(p => { R().memoire.ecrire('meteo-position', { lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }); meteo(zone); }, () => R().toast('Position refusée : la météo reste masquée'), { timeout: 10000, maximumAge: 36e5 });
      return;
    }
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pos.lat}&longitude=${pos.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`);
      const j = await r.json(), c = j.current, d = j.daily, [txt, ico] = METEO[c.weather_code] || ['Temps variable', '🌡️'];
      zone.innerHTML = `<div class="x-meteo"><span class="x-meteo-ico" aria-hidden="true">${ico}</span><div><b>${Math.round(c.temperature_2m)}°</b><span>${txt}</span></div><small>Max ${Math.round(d.temperature_2m_max[0])}° · min ${Math.round(d.temperature_2m_min[0])}°${d.precipitation_probability_max?.[0] != null ? ` · pluie ${d.precipitation_probability_max[0]} %` : ''}</small><a class="x-credit" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></div>`;
    } catch { zone.innerHTML = ''; }
  }
  async function pageBrief() {
    const { main, esc, lienArticle, etat } = R();
    document.title = 'Le brief du matin — Radar Futur';
    main.innerHTML = '<div class="page-simple"><p>Chargement du brief…</p></div>';
    await charger();
    const b = donnees.brief;
    const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    const n = suivis.nouveautes().filter(x => x.nouveaux.length), m = motDuJour();
    main.innerHTML = `<div class="x-brief">
      <header class="x-brief-tete"><span class="x-etiquette">${esc(date)}</span><h1>${salut()} !</h1><p>${b ? esc(b.titre) : 'Le brief arrive chaque matin vers 6 h.'}</p></header>
      <div class="x-brief-grille">
        <div class="x-tuile lentille x-tuile-meteo" id="x-meteo"></div>
        ${b ? `<button type="button" class="x-tuile x-tuile-ecoute" id="x-ecouter"><span class="x-brief-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span><b>Écouter le brief</b><small>${R().voix()[b.id]?.d ? `${Math.max(1, Math.round(R().voix()[b.id].d / 60))} min, voix du site` : 'Lecture par la voix de l’appareil'}</small></button>` : ''}
        ${n.length ? `<a class="x-tuile lentille" href="#/suivis"><span class="x-etiquette">Vos suivis</span><b>${n.reduce((s, x) => s + x.nouveaux.length, 0)} nouvelle(s) actu(s)</b><small>${esc(n.map(x => x.p.nom).slice(0, 3).join(', '))}</small></a>` : ''}
        ${m ? `<a class="x-tuile lentille" href="${lienArticle(m.article)}"><span class="x-etiquette">Le mot du jour</span><b>${esc(m.terme)}</b><small>${esc(m.definition.slice(0, 90))}${m.definition.length > 90 ? '…' : ''}</small></a>` : ''}
      </div>
      ${b ? `${b.intro ? `<p class="x-brief-intro">${esc(b.intro)}</p>` : ''}
      <ol class="x-brief-sujets">${b.sujets.map((s, i) => { const a = etat.articles.find(x => x.id === s.id); return `<li class="lentille"><span class="x-num">${i + 1}</span>${s.image ? `<span class="x-sujet-img">${R().imgPhoto(s.image, 400, 'loading="lazy"')}</span>` : ''}<div><h2>${esc(s.titre)}</h2><p>${esc(s.texte)}</p>${a ? `<a class="lien-fleche" href="${lienArticle(a)}">Lire l’article</a>` : ''}</div></li>`; }).join('')}</ol>
      ${b.conclusion ? `<p class="x-brief-intro">${esc(b.conclusion)}</p>` : ''}
      <p class="mention-ia">Brief écrit par l’IA à partir des articles du site, ${R().dateRelative(b.le)}.</p>` : ''}
    </div>`;
    meteo(document.getElementById('x-meteo'));
    document.getElementById('x-ecouter')?.addEventListener('click', () => R().lecteur.basculer(pseudoArticle(b)));
  }
  function pageSuivis() {
    const { main, esc, lienArticle, dateRelative } = R();
    document.title = 'Vos suivis — Radar Futur';
    const n = suivis.nouveautes();
    const vus = R().memoire.lire('suivis-vus', {});
    main.innerHTML = `<header class="tete-page"><h1>Vos suivis</h1><p>Les produits que vous suivez et leurs dernières actus. Touchez « Suivre » sur la fiche d’un produit du comparateur pour l’ajouter.</p></header>
      ${n.length ? n.map(({ p, l }) => `<section class="section x-suivi-bloc"><div class="tete-section"><h2>${esc(p.nom)}</h2>${boutonSuivre(p.nom, p.cat, p.id)}</div>
        ${l.length ? `<ul class="x-suivi-liste">${l.slice(0, 8).map(a => `<li class="${vus[a.id] ? '' : 'neuf'}"><a href="${lienArticle(a)}"><b>${esc(a.titre)}</b><small>${dateRelative(a.date)}</small></a></li>`).join('')}</ul>` : '<p class="aide">Pas encore d’actu sur ce produit. Vous serez prévenu ici.</p>'}
        <a class="lien-fleche" href="#/produit/${esc(p.cat)}/${esc(p.id)}">Voir la fiche</a></section>`).join('') : '<div class="page-simple"><p>Vous ne suivez encore aucun produit. Ouvrez le <a href="#/comparateur">comparateur</a> et touchez « Suivre » sur un produit.</p></div>'}`;
    for (const { l } of n) for (const a of l) vus[a.id] = 1;
    R().memoire.ecrire('suivis-vus', Object.fromEntries(Object.entries(vus).slice(-1000)));
  }

  /* =================== Alertes sur le téléphone (ntfy) =================== */
  function reglagesAlertes() {
    const corps = document.querySelector('#reglages .feuille-corps'); if (!corps || document.getElementById('x-alertes')) return;
    const h = [...corps.querySelectorAll('h3')].find(x => /Mes données/.test(x.textContent));
    const bloc = document.createElement('div'); bloc.id = 'x-alertes';
    bloc.innerHTML = `<h3>Alertes sur le téléphone</h3>
      <p class="aide">Recevez les très grosses annonces tech (5 par jour au plus, jamais la nuit) grâce à l’application gratuite ntfy, sans compte.
      1. Installez ntfy (<a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Android</a> ou <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">iPhone</a>). 2. Touchez « + » et ajoutez le sujet ci-dessous.</p>
      <div class="x-sujet"><code>${SUJET_NTFY}</code><button type="button" class="bouton discret" id="x-copier-sujet">Copier</button></div>
      <a class="bouton" href="https://ntfy.sh/${SUJET_NTFY}" target="_blank" rel="noopener">Ou recevoir les alertes dans ce navigateur</a>
      <div class="reglage" style="margin-top:12px"><span>Actus de vos produits suivis<small>Notification quand le site est ouvert</small></span><button type="button" class="bouton discret" id="x-notif-ok">Autoriser</button></div>`;
    corps.insertBefore(bloc, h || null);
    document.getElementById('x-copier-sujet').onclick = async () => { try { await navigator.clipboard.writeText(SUJET_NTFY); R().toast('Sujet copié : collez-le dans ntfy'); } catch { R().toast('Copie impossible'); } };
    const b = document.getElementById('x-notif-ok');
    const maj = () => { if (!('Notification' in window)) { b.disabled = true; b.textContent = 'Non disponible'; } else if (Notification.permission === 'granted') { b.disabled = true; b.textContent = 'Autorisées'; } };
    maj(); b.onclick = () => Notification.requestPermission().then(maj);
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
      <form class="x-histoire-form lentille" id="x-histoire"><input class="champ" id="x-histoire-q" placeholder="Par exemple : la voiture électrique, le smartphone, ChatGPT…" value="${esc(p || '')}" autocomplete="off"><button class="bouton plein" type="submit">Raconter</button></form>
      <div class="x-suggestions">${['Le smartphone', 'La voiture électrique', 'L’IA générative', 'Les fusées réutilisables', 'La réalité virtuelle', 'Le Wi-Fi'].map(x => `<button type="button" class="bouton discret">${x}</button>`).join('')}</div>
      <div id="x-histoire-zone"></div>`;
    const lancer = q => { if (!q) return; history.replaceState(history.state, '', `#/histoire/${encodeURIComponent(q)}`); frise(document.getElementById('x-histoire-zone'), null, q); };
    document.getElementById('x-histoire').onsubmit = e => { e.preventDefault(); lancer(document.getElementById('x-histoire-q').value.trim()); };
    main.querySelector('.x-suggestions').onclick = e => { const b = e.target.closest('button'); if (b) { document.getElementById('x-histoire-q').value = b.textContent; lancer(b.textContent); } };
    if (p) lancer(p);
  }

  /* =================== Carte du monde des actus =================== */
  let leaflet = null;
  const chargerLeaflet = () => leaflet || (leaflet = new Promise((ok, ko) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(l);
    const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'; sc.onload = () => ok(window.L); sc.onerror = ko; document.head.appendChild(sc);
  }));
  const COULEURS = { ia: '#ff3d9a', robotique: '#13b5a6', informatique: '#3b82f6', electronique: '#f59e0b', automobile: '#ef4444', automatisation: '#8b5cf6', spatial: '#6366f1', emergentes: '#22c55e', telecom: '#06b6d4' };
  async function pageCarte(p) {
    const { main, esc, lienArticle, etat, rubrique, dateRelative } = R();
    document.title = 'La carte des actus — Radar Futur';
    const periodes = { '24h': 24, semaine: 168, mois: 720 };
    let periode = periodes[p] ? p : 'semaine';
    main.innerHTML = `<header class="tete-page x-carte-tete"><h1>La carte des actus</h1><p>Où se passe l’actualité tech dans le monde. Touchez un point pour lire les articles.</p>
      <div class="segments" id="x-carte-periode">${Object.keys(periodes).map(k => `<button type="button" data-p="${k}" aria-pressed="${k === periode}">${k === '24h' ? '24 h' : k === 'semaine' ? '7 jours' : '30 jours'}</button>`).join('')}</div></header>
      <div class="x-carte lentille"><div id="x-carte-map"></div><div class="x-carte-liste" id="x-carte-liste"><p class="aide">Touchez un point sur la carte.</p></div></div>`;
    let L;
    try { L = await chargerLeaflet(); } catch { document.getElementById('x-carte-map').innerHTML = '<p class="aide" style="padding:20px">La carte n’a pas pu se charger. Vérifiez la connexion.</p>'; return; }
    const sombre = document.documentElement.dataset.theme === 'sombre' || (document.documentElement.dataset.theme !== 'clair' && matchMedia('(prefers-color-scheme: dark)').matches);
    const carte = L.map('x-carte-map', { worldCopyJump: true, zoomControl: true, attributionControl: true, minZoom: 2 }).setView([30, 10], 2);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 12, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', className: sombre ? 'x-tuiles-sombres' : 'x-tuiles-claires' }).addTo(carte);
    const couche = L.layerGroup().addTo(carte);
    const liste = document.getElementById('x-carte-liste');
    const afficher = () => {
      couche.clearLayers();
      const arts = etat.articles.filter(a => a.lieu && (Date.now() - Date.parse(a.date)) / 36e5 < periodes[periode]);
      const lieux = new Map();
      for (const a of arts) { const k = `${a.lieu.lat.toFixed(1)},${a.lieu.lon.toFixed(1)}`; if (!lieux.has(k)) lieux.set(k, { lieu: a.lieu, arts: [] }); lieux.get(k).arts.push(a); }
      for (const { lieu, arts: l } of lieux.values()) {
        const c = COULEURS[l[0].rubrique] || '#7b52ff', taille = Math.min(46, 22 + l.length * 4);
        const icone = L.divIcon({ className: '', iconSize: [taille, taille], html: `<span class="x-point" style="--c:${c};--t:${taille}px">${l.length > 1 ? l.length : ''}</span>` });
        L.marker([lieu.lat, lieu.lon], { icon: icone, title: lieu.nom }).addTo(couche).on('click', () => {
          liste.innerHTML = `<h2>${esc(lieu.nom)}</h2>${l.sort((x, y) => Date.parse(y.date) - Date.parse(x.date)).map(a => `<a class="x-carte-art" href="${lienArticle(a)}">${a.image?.url ? R().imgPhoto(a.image.url, 200, 'loading="lazy"') : ''}<span><b>${esc(a.titre)}</b><small>${esc(rubrique(a.rubrique).court)} · ${dateRelative(a.date)}</small></span></a>`).join('')}`;
          liste.scrollTop = 0; if (matchMedia('(max-width: 760px)').matches) liste.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      if (!lieux.size) liste.innerHTML = '<p class="aide">Aucune actu située pour cette période : le robot place les articles sur la carte petit à petit.</p>';
      else liste.innerHTML = `<p class="aide">${arts.length} actu${arts.length > 1 ? 's' : ''} dans ${lieux.size} lieu${lieux.size > 1 ? 'x' : ''}. Touchez un point sur la carte.</p>`;
    };
    document.getElementById('x-carte-periode').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; periode = b.dataset.p; document.querySelectorAll('#x-carte-periode button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); afficher(); };
    afficher();
    setTimeout(() => carte.invalidateSize(), 200);
  }

  /* =================== Prix vus dans les bons plans =================== */
  let prixCache = null;
  const chargerPrix = async () => prixCache || (prixCache = (await lireJSON('data/prix.json')) || {});
  const euro = v => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: v % 1 ? 2 : 0 }).format(v);
  function resumePrix(e) {
    const recents = e.obs.filter(o => Date.now() - Date.parse(o.date) < 14 * 864e5);
    const meilleur = [...(recents.length ? recents : e.obs)].sort((a, b) => a.prix - b.prix)[0];
    const plusBas = Math.min(...e.obs.map(o => o.prix));
    const baisse = e.lancement && meilleur ? Math.round((1 - meilleur.prix / e.lancement) * 100) : null;
    return { meilleur, plusBas, baisse, recent: recents.length > 0 };
  }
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
    if (!e || !e.obs.length) { z.innerHTML = `<section class="pp-bloc x-prix lentille"><h2>Prix</h2><p class="aide">Aucun bon plan repéré pour l’instant. Le robot surveille Dealabs, Les Numériques, Frandroid, Numerama et Clubic${f.specs?.prix ? ` (prix de lancement : ${euro(f.specs.prix)})` : ''}.</p></section>`; return; }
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
    document.title = 'Baisses de prix — Radar Futur';
    main.innerHTML = '<div class="page-simple"><p>Chargement des prix…</p></div>';
    const base = await chargerPrix();
    const suivisIds = new Set(suivis.liste().map(x => x.id));
    const lignes = Object.entries(base).map(([id, e]) => ({ id, e, ...resumePrix(e) })).filter(x => x.recent)
      .sort((a, b) => (suivisIds.has(b.id) - suivisIds.has(a.id)) || ((b.baisse ?? -1) - (a.baisse ?? -1)));
    main.innerHTML = `<header class="tete-page"><h1>Baisses de prix</h1><p>Les meilleurs prix repérés ces 14 jours dans les bons plans, pour les produits du comparateur. Vos produits suivis apparaissent en premier.</p></header>
      ${lignes.length ? `<div class="x-prix-grille">${lignes.map(({ id, e, meilleur, baisse }) => `<article class="x-prix-carte lentille${suivisIds.has(id) ? ' suivi' : ''}">
        <div class="x-prix-haut"><b>${esc(e.nom)}</b>${baisse > 0 ? `<span class="x-baisse">−${baisse} %</span>` : ''}</div>
        <div class="x-prix-gros">${euro(meilleur.prix)}</div><small>${meilleur.marchand ? `${esc(meilleur.marchand)} · ` : ''}${esc(meilleur.source)} · ${dateRelative(meilleur.date)}${e.lancement ? ` · lancé à ${euro(e.lancement)}` : ''}</small>
        ${courbe(e)}<div class="x-actions"><a class="bouton plein" href="${esc(lienSur(meilleur.lien))}" target="_blank" rel="noopener noreferrer">Voir le bon plan</a>${e.cat ? `<a class="bouton" href="#/produit/${esc(e.cat)}/${esc(id)}">La fiche</a>` : ''}</div></article>`).join('')}</div>`
        : '<div class="page-simple"><p>Pas encore de prix repéré : le robot relève les bons plans à chaque passage, revenez un peu plus tard.</p></div>'}`;
  }

  /* =================== Branchements =================== */
  async function accueil() {
    bulles(document.getElementById('x-stories'));
    blocSuivis(document.getElementById('x-suivis'));
    await charger();
    carteBrief(document.getElementById('x-brief'));
    blocJeux(document.getElementById('x-jeux'));
    surveiller();
  }
  window.RFExtras = { pages: { brief: pageBrief, suivis: pageSuivis, carte: pageCarte, histoire: pageHistoire, prix: pagePrix, stories: () => { location.hash = '#/'; setTimeout(() => { const g = groupesStories(); if (g.length) ouvrirStories(g, 0); }, 300); } }, accueil, boutonSuivre, suivis, frise, blocPrix };
  const demarrer = () => { reglagesAlertes(); dictee(); };
  new MutationObserver(() => { if (document.getElementById('assistant-form') && !document.querySelector('.x-micro')) dictee(); }).observe(document.body, { childList: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
  if (document.getElementById('x-stories')) accueil();   // accueil déjà affiché avant le chargement de ce fichier
  setInterval(() => { if (!document.hidden) surveiller(); }, 120000);
})();
