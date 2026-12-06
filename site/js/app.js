/* Radar Futur — application du site (sans bibliotheque externe).
   Pages : #/ (accueil), #/rubrique/<id>, #/article/<id>, #/recherche/<mots> */
(function () {
  'use strict';

  const RUBRIQUES_PAR_DEFAUT = [
    { id: 'ia', nom: 'Intelligence artificielle', court: 'IA' },
    { id: 'robotique', nom: 'Robotique', court: 'Robots' },
    { id: 'informatique', nom: 'Informatique', court: 'Informatique' },
    { id: 'electronique', nom: 'Électronique', court: 'Électronique' },
    { id: 'automobile', nom: 'Automobile high-tech', court: 'Auto' },
    { id: 'automatisation', nom: 'Automatisation', court: 'Automatisation' },
    { id: 'spatial', nom: 'Technologies spatiales', court: 'Espace' },
    { id: 'emergentes', nom: 'Technologies émergentes', court: 'Émergent' },
    { id: 'telecom', nom: 'Télécommunications', court: 'Télécoms' }
  ];
  const MATURITES = [
    ['concept', 'Concept'], ['prototype', 'Prototype'],
    ['experimentation', 'Expérimentation'], ['commercialise', 'Commercialisé']
  ];
  const PAR_PAGE = 12;

  const etat = { articles: [], rubriques: RUBRIQUES_PAR_DEFAUT, meta: null, filtres: { periode: 'tout', tri: 'date' }, affiches: PAR_PAGE };
  const $ = sel => document.querySelector(sel);
  const main = $('#contenu');

  /* ---------- Outils ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lienSur = u => (/^https?:\/\//i.test(u || '') ? u : '#');
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const rubrique = id => etat.rubriques.find(r => r.id === id) || { id, nom: id, court: id };
  const precise = s => s && !/^non pr[eé]cis[eé]/i.test(String(s).trim());

  function dateRelative(iso) {
    const d = new Date(iso), ecart = (Date.now() - d) / 1000;
    if (ecart < 3600) return `il y a ${Math.max(1, Math.round(ecart / 60))} min`;
    if (ecart < 86400) return `il y a ${Math.round(ecart / 3600)} h`;
    if (ecart < 7 * 86400) return `il y a ${Math.round(ecart / 86400)} j`;
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  const dateLongue = iso => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

  function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* ---------- Visuels generes (aucune image copiee) ---------- */
  const TEINTES = { ia: [265, 200], robotique: [190, 160], informatique: [210, 250], electronique: [330, 280], automobile: [20, 350], automatisation: [140, 180], spatial: [235, 285], emergentes: [45, 15], telecom: [175, 215] };
  const ICONES = {
    ia: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    robotique: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/>',
    informatique: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    electronique: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
    automobile: '<path d="M4 16v-4l2.5-4.5h11L20 12v4z"/><circle cx="8" cy="16.5" r="1.8"/><circle cx="16" cy="16.5" r="1.8"/>',
    automatisation: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    spatial: '<path d="M12 3c3 3 4 7 3 11H9C8 10 9 6 12 3z"/><path d="M9 14l-2 4 3-1M15 14l2 4-3-1M12 17v4"/>',
    emergentes: '<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(120 12 12)"/>',
    telecom: '<path d="M12 20v-7"/><circle cx="12" cy="11" r="1.5"/><path d="M8.5 7.5a5 5 0 0 0 0 7M15.5 7.5a5 5 0 0 1 0 7M5.5 4.5a9 9 0 0 0 0 13M18.5 4.5a9 9 0 0 1 0 13"/>'
  };
  function visuel(a, compact) {
    const [h1, h2] = TEINTES[a.rubrique] || [200, 240];
    const g = hash(a.id), id = 'g' + a.id;
    let points = '';
    for (let i = 0; i < 14; i++) {
      const x = (hash(a.id + i) % 320), y = (hash(i + a.id) % 180), r = 1 + (hash(a.id + 'r' + i) % 3);
      points += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity="${0.15 + (i % 4) * 0.1}"/>`;
    }
    const cx = 60 + g % 200, cy = 40 + (g >> 8) % 100;
    return `<div class="visuel" aria-hidden="true"><svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h1} 70% 32%)"/><stop offset="1" stop-color="hsl(${h2} 75% 14%)"/></linearGradient></defs>
      <rect width="320" height="180" fill="url(#${id})"/>
      <g fill="none" stroke="#fff" stroke-opacity=".18">${[30, 60, 95, 135].map(r => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join('')}</g>
      ${points}
      ${compact ? '' : `<g transform="translate(250 110) scale(2.4)" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${ICONES[a.rubrique] || ''}</g>`}
    </svg></div>`;
  }

  /* ---------- Morceaux d'interface ---------- */
  function etiquettes(a, avecRubrique = true) {
    let h = '';
    if (avecRubrique) h += `<span class="etiquette rubrique">${esc(rubrique(a.rubrique).court)}</span>`;
    if (a.niveau === 'exceptionnel') h += '<span class="etiquette exceptionnel">★ Exceptionnel</span>';
    if (a.meconnue) h += '<span class="etiquette">Pépite méconnue</span>';
    return `<div class="etiquettes">${h}</div>`;
  }
  const lienArticle = a => `#/article/${encodeURIComponent(a.id)}`;
  const nbSources = a => (a.sources || []).length;

  function carte(a) {
    return `<a class="carte" href="${lienArticle(a)}">${visuel(a)}<h3>${esc(a.titre)}</h3><p>${esc(a.resume)}</p>
      <div class="meta">${etiquettes(a)}<span>${dateRelative(a.date)}</span><span>${nbSources(a)} source${nbSources(a) > 1 ? 's' : ''}</span></div></a>`;
  }
  function carteCompacte(a) {
    return `<a class="carte carte-compacte" href="${lienArticle(a)}">${visuel(a, true)}<div><h3>${esc(a.titre)}</h3>
      <div class="meta">${etiquettes(a)}<span>${dateRelative(a.date)}</span></div></div></a>`;
  }
  const vide = (titre, texte) => `<div class="vide"><strong>${esc(titre)}</strong>${texte}</div>`;

  /* ---------- Selection editoriale ---------- */
  const age = a => (Date.now() - Date.parse(a.date)) / 36e5; // en heures
  // Importance du moment : la note du robot, attenuee avec le temps.
  const importance = a => a.score * Math.exp(-age(a) / 120) + (a.niveau === 'exceptionnel' ? 25 : 0);

  function selectionUne() {
    const recents = etat.articles.filter(a => age(a) < 24 * 10);
    const pool = recents.length ? recents : etat.articles;
    return [...pool].sort((a, b) => importance(b) - importance(a)).slice(0, 4);
  }

  function filtrer(liste) {
    const { periode, tri } = etat.filtres;
    const limites = { '24h': 24, '7j': 168, '30j': 720 };
    let r = periode in limites ? liste.filter(a => age(a) <= limites[periode]) : liste.slice();
    r.sort(tri === 'importance' ? (a, b) => importance(b) - importance(a) : (a, b) => Date.parse(b.date) - Date.parse(a.date));
    return r;
  }

  function recommandations(art, n = 4) {
    const mots = new Set(norm(art.titre).split(/\W+/).filter(m => m.length > 3));
    return etat.articles.filter(a => a.id !== art.id).map(a => {
      let s = importance(a) * 0.3;
      if (a.rubrique === art.rubrique) s += 30;
      for (const m of norm(a.titre).split(/\W+/)) if (mots.has(m)) s += 8;
      return [s, a];
    }).sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
  }

  /* ---------- Pages ---------- */
  function barreFiltres(total) {
    const { periode, tri } = etat.filtres;
    const opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`;
    return `<div class="filtres">
      <label class="cache" for="f-periode">Période</label>
      <select id="f-periode">${opt('tout', 'Toutes les dates', periode)}${opt('24h', 'Dernières 24 h', periode)}${opt('7j', '7 derniers jours', periode)}${opt('30j', '30 derniers jours', periode)}</select>
      <label class="cache" for="f-tri">Trier</label>
      <select id="f-tri">${opt('date', 'Les plus récentes', tri)}${opt('importance', 'Les plus importantes', tri)}</select>
      <span class="compteur">${total} article${total > 1 ? 's' : ''}</span></div>`;
  }

  function listeAvecPlus(liste) {
    if (!liste.length) return vide('Aucun article pour ces filtres', 'Essayez une autre période.');
    const montre = liste.slice(0, etat.affiches);
    return `<div class="grille">${montre.map(carte).join('')}</div>` +
      (liste.length > montre.length ? `<div class="centre"><button class="bouton" id="plus">Afficher plus d'articles</button></div>` : '');
  }

  function brancherFiltres(rerendre) {
    const p = $('#f-periode'), t = $('#f-tri'), plus = $('#plus');
    if (p) p.onchange = () => { etat.filtres.periode = p.value; etat.affiches = PAR_PAGE; rerendre(); };
    if (t) t.onchange = () => { etat.filtres.tri = t.value; etat.affiches = PAR_PAGE; rerendre(); };
    if (plus) plus.onclick = () => { etat.affiches += PAR_PAGE; rerendre(true); };
  }

  function pageAccueil(garderDefilement) {
    document.title = 'Radar Futur — les technologies qui arrivent';
    if (!etat.articles.length) {
      main.innerHTML = vide('Le radar démarre', 'Aucune actualité publiée pour l’instant. Le robot ajoutera les premiers articles lors de son prochain passage.');
      return;
    }
    const une = selectionUne();
    const [principal, ...autres] = une;
    const idsUne = new Set(une.map(a => a.id));
    const meconnues = etat.articles.filter(a => a.meconnue && !idsUne.has(a.id)).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 4);
    const liste = filtrer(etat.articles);
    const y = window.scrollY;

    main.innerHTML = `${banniereDemo()}
      <section class="une" aria-labelledby="t-une">
        <h2 class="cache" id="t-une">À la une</h2>
        <a class="une-principale" href="${lienArticle(principal)}">${visuel(principal)}
          <h3>${esc(principal.titre)}</h3><p>${esc(principal.resume)}</p>
          <div class="meta" style="margin:10px 4px 2px">${etiquettes(principal)}<span>${dateRelative(principal.date)}</span><span>${nbSources(principal)} source${nbSources(principal) > 1 ? 's' : ''}</span></div></a>
        <div class="une-liste">${autres.map(carteCompacte).join('')}</div>
      </section>
      ${meconnues.length ? `<section class="section"><div class="section-titre"><h2>Pépites méconnues</h2><p>Des avancées prometteuses encore peu relayées</p></div>
        <div class="grille">${meconnues.map(carte).join('')}</div></section>` : ''}
      <section class="section"><div class="section-titre"><h2>Toutes les actualités</h2></div>
        ${barreFiltres(liste.length)}${listeAvecPlus(liste)}</section>`;
    brancherFiltres(g => { pageAccueil(g); });
    if (garderDefilement) window.scrollTo(0, y);
  }

  function pageRubrique(id, garderDefilement) {
    const r = rubrique(id);
    document.title = `${r.nom} — Radar Futur`;
    const liste = filtrer(etat.articles.filter(a => a.rubrique === id));
    const y = window.scrollY;
    main.innerHTML = `${banniereDemo()}<section class="section"><div class="section-titre"><h2>${esc(r.nom)}</h2></div>
      ${barreFiltres(liste.length)}${listeAvecPlus(liste)}</section>`;
    brancherFiltres(g => pageRubrique(id, g));
    if (garderDefilement) window.scrollTo(0, y);
  }

  function pageRecherche(q) {
    document.title = `Recherche : ${q} — Radar Futur`;
    $('#champ-recherche').value = q;
    const termes = norm(q).split(/\s+/).filter(Boolean);
    const res = etat.articles.filter(a => {
      const t = norm([a.titre, a.titreOriginal, a.resume, rubrique(a.rubrique).nom, ...(a.sources || []).map(s => s.nom + ' ' + s.titre)].join(' '));
      return termes.every(m => t.includes(m));
    }).sort((a, b) => importance(b) - importance(a));
    main.innerHTML = `<section class="section"><div class="section-titre"><h2>Résultats pour « ${esc(q)} »</h2><p>${res.length} article${res.length > 1 ? 's' : ''}</p></div>
      ${res.length ? `<div class="grille">${res.map(carte).join('')}</div>` : vide('Aucun résultat', 'Essayez un autre mot, en français ou en anglais.')}</section>`;
  }

  function pageArticle(id) {
    const a = etat.articles.find(x => x.id === id);
    if (!a) { main.innerHTML = vide('Article introuvable', 'Il a peut-être été archivé. <a href="#/">Retour à l’accueil</a>'); return; }
    document.title = `${a.titre} — Radar Futur`;
    const r = rubrique(a.rubrique);
    const d = a.details || {};
    const fiche = [['fonctionnement', 'Comment ça marche'], ['innovation', 'Ce qui est nouveau'], ['applications', 'Applications possibles'], ['limites', 'Limites']]
      .filter(([k]) => precise(d[k])).map(([k, t]) => `<div><h2>${t}</h2><p>${esc(d[k])}</p></div>`).join('');
    const indexMat = MATURITES.findIndex(([k]) => norm(a.maturite).startsWith(k.slice(0, 6)));
    const maturite = indexMat >= 0 ? `<h2 style="font-size:1rem;margin:28px 0 0">Niveau de développement</h2>
      <div class="maturite">${MATURITES.map(([, t], i) => `<span class="${i === indexMat ? 'actif' : ''}">${t}</span>`).join('')}</div>` : '';
    const redaction = a.redaction === 'ia'
      ? 'Résumé rédigé automatiquement par une IA à partir des sources ci-dessous, sans ajout d’informations. En cas de doute, les sources font foi.'
      : 'Extrait de la source originale, en attendant un résumé en français.';
    const autres = recommandations(a);

    main.innerHTML = `<article class="article">
      <div class="fil"><a href="#/">Accueil</a> › <a href="#/rubrique/${esc(a.rubrique)}">${esc(r.nom)}</a></div>
      ${etiquettes(a)}
      <h1>${esc(a.titre)}</h1>
      <div class="meta">Publié ${dateLongue(a.date)}${a.majLe ? ` · mis à jour ${dateLongue(a.majLe)}` : ''} · ${nbSources(a)} source${nbSources(a) > 1 ? 's' : ''}${a.langueOrigine === 'en' ? ' · sources en anglais' : ''}</div>
      ${visuel(a)}
      <p class="chapeau">${esc(a.resume)}</p>
      ${fiche ? `<div class="fiche">${fiche}</div>` : ''}
      ${maturite}
      <h2 style="font-size:1rem;margin:32px 0 0">Sources</h2>
      <ul class="sources">${(a.sources || []).map(s => `<li><a href="${esc(lienSur(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.titre)}<small>${esc(s.nom)} · ${dateLongue(s.date)} ↗</small></a></li>`).join('')}</ul>
      <p class="avertissement" style="margin-top:16px">${redaction} Illustration générée automatiquement par le site.</p>
    </article>
    ${autres.length ? `<section class="section"><div class="section-titre"><h2>À lire aussi</h2></div><div class="grille">${autres.map(carte).join('')}</div></section>` : ''}`;
  }

  function banniereDemo() {
    return window.RADAR_DEMO ? '<p class="bandeau">Aperçu de démonstration : ces articles sont des exemples fictifs. Sur le vrai site, le robot les remplace par de vraies actualités avec leurs sources.</p>' : '';
  }

  /* ---------- Navigation ---------- */
  function navigation(courant) {
    $('#nav').innerHTML = `<a href="#/"${courant === '' ? ' aria-current="page"' : ''}>À la une</a>` +
      etat.rubriques.map(r => `<a href="#/rubrique/${esc(r.id)}"${courant === r.id ? ' aria-current="page"' : ''}>${esc(r.court)}</a>`).join('');
  }

  function router(garderDefilement) {
    const [, page, param] = (location.hash.replace(/^#\/?/, '#/').match(/^#\/([^/]*)\/?(.*)$/) || []);
    const p = decodeURIComponent(param || '');
    navigation(page === 'rubrique' ? p : page ? null : '');
    if (page === 'rubrique') pageRubrique(p, garderDefilement);
    else if (page === 'article') pageArticle(p);
    else if (page === 'recherche') pageRecherche(p);
    else pageAccueil(garderDefilement);
    if (!garderDefilement) window.scrollTo(0, 0);
  }

  /* ---------- Demarrage ---------- */
  async function charger(f, defaut) {
    try { const r = await fetch(`data/${f}?v=${Date.now() / 6e4 | 0}`); return r.ok ? await r.json() : defaut; } catch { return defaut; }
  }

  async function demarrer() {
    if (window.RADAR_DONNEES) {
      Object.assign(etat, window.RADAR_DONNEES);
    } else {
      const [articles, rubriques, meta] = await Promise.all([charger('articles.json', []), charger('rubriques.json', null), charger('meta.json', null)]);
      etat.articles = Array.isArray(articles) ? articles : [];
      if (Array.isArray(rubriques) && rubriques.length) etat.rubriques = rubriques;
      etat.meta = meta;
    }
    if (etat.meta && etat.meta.derniereMiseAJour) $('#maj').textContent = `Dernière mise à jour : ${dateLongue(etat.meta.derniereMiseAJour)}.`;
    window.addEventListener('hashchange', () => { etat.affiches = PAR_PAGE; router(false); });
    router(false);
  }

  $('#form-recherche').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#champ-recherche').value.trim();
    if (q) location.hash = `#/recherche/${encodeURIComponent(q)}`;
  });
  $('#bouton-theme').addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'clair' ? 'sombre' : 'clair';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('radar-theme', t); } catch (e) {}
  });

  demarrer();
})();
