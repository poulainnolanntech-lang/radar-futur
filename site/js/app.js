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
  const COULEURS = { ia: '#8b5cff', robotique: '#3ee6ff', informatique: '#4d8bff', electronique: '#ff4fd8', automobile: '#ff9a3c', automatisation: '#3cffa0', spatial: '#a98bff', emergentes: '#ffd23c', telecom: '#2ce5c4' };
  const couleur = id => COULEURS[id] || '#3ee6ff';

  const etat = { articles: [], tests: [], comparatifs: [], rubriques: RUBRIQUES_PAR_DEFAUT, meta: null, filtres: { periode: 'tout', tri: 'date' }, affiches: PAR_PAGE };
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
    if (a.image && a.image.url && /^(https:\/\/|images\/)/.test(a.image.url)) {
      return `<div class="visuel"><img src="${esc(a.image.url)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">${a.image.ia && !compact ? '<span class="badge-ia">Image IA</span>' : ''}</div>`;
    }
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
    if (a.format && formatTexte[a.format] && a.format !== 'moyen') h += `<span class="etiquette format-${a.format}">${formatTexte[a.format]}</span>`;
    return `<div class="etiquettes">${h}</div>`;
  }
  const lienArticle = a => `#/article/${encodeURIComponent(a.id)}`;
  // Reglages et favoris memorises dans ce navigateur (sans compte)
  const memoire = { lire(c, d) { try { return JSON.parse(localStorage.getItem('rf-' + c)) ?? d; } catch { return d; } }, ecrire(c, v) { try { localStorage.setItem('rf-' + c, JSON.stringify(v)); } catch { /* stockage indisponible */ } } };
  let favoris = new Set(memoire.lire('favoris', []));
  const estFavori = id => favoris.has(id);
  const basculerFavori = id => { if (favoris.has(id)) favoris.delete(id); else favoris.add(id); memoire.ecrire('favoris', [...favoris]); };
  const tempsLecture = a => Math.max(1, Math.round([a.chapo, a.resume, ...(a.corps || [])].join(' ').split(/\s+/).length / 220));
  const formatTexte = { complet: 'Dossier', moyen: 'Article', breve: 'Brève' };
  const nbSources = a => (a.sources || []).length;

  function carte(a) {
    return `<a class="carte verre revele" style="--c:${couleur(a.rubrique)}" href="${lienArticle(a)}">${visuel(a)}<h3>${esc(a.titre)}</h3><p>${esc(a.resume)}</p>
      <div class="meta">${etiquettes(a)}<span>${dateRelative(a.date)}</span><span>${tempsLecture(a)} min</span><span class="${nbSources(a) > 1 ? 'recoupe' : ''}">${nbSources(a) > 1 ? '✓ ' : ''}${nbSources(a)} source${nbSources(a) > 1 ? 's' : ''}</span>${estFavori(a.id) ? '<span class="coeur" aria-label="Dans vos favoris">♥</span>' : ''}</div></a>`;
  }
  function carteCompacte(a) {
    return `<a class="carte carte-compacte verre revele" style="--c:${couleur(a.rubrique)}" href="${lienArticle(a)}">${visuel(a, true)}<div><h3>${esc(a.titre)}</h3>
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
    const { periode, tri, format } = etat.filtres;
    const limites = { '24h': 24, '7j': 168, '30j': 720 };
    let r = periode in limites ? liste.filter(a => age(a) <= limites[periode]) : liste.slice();
    if (format === 'longs') r = r.filter(a => a.format === 'complet' || a.format === 'moyen');
    else if (format === 'breves') r = r.filter(a => a.format === 'breve');
    else if (format === 'recoupes') r = r.filter(a => nbSources(a) > 1);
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
      <label class="cache" for="f-format">Type d'article</label>
      <select id="f-format">${opt('tout', 'Tous les formats', etat.filtres.format || 'tout')}${opt('longs', 'Articles détaillés', etat.filtres.format)}${opt('breves', 'Brèves', etat.filtres.format)}${opt('recoupes', 'Plusieurs sources', etat.filtres.format)}</select>
      <span class="compteur">${total} article${total > 1 ? 's' : ''}</span></div>`;
  }

  function listeAvecPlus(liste) {
    if (!liste.length) return vide('Aucun article pour ces filtres', 'Essayez une autre période.');
    const montre = liste.slice(0, etat.affiches);
    return `<div class="grille">${montre.map(carte).join('')}</div>` +
      (liste.length > montre.length ? `<div class="centre"><button class="bouton" id="plus">Afficher plus d'articles</button></div>` : '');
  }

  function brancherFiltres(rerendre) {
    const p = $('#f-periode'), t = $('#f-tri'), plus = $('#plus'), f = $('#f-format');
    if (f) f.onchange = () => { etat.filtres.format = f.value; etat.affiches = PAR_PAGE; rerendre(); };
    if (p) p.onchange = () => { etat.filtres.periode = p.value; etat.affiches = PAR_PAGE; rerendre(); };
    if (t) t.onchange = () => { etat.filtres.tri = t.value; etat.affiches = PAR_PAGE; rerendre(); };
    if (plus) plus.onclick = () => { etat.affiches += PAR_PAGE; rerendre(true); };
  }

  function pageAccueil(garderDefilement) {
    document.title = 'Radar Futur';
    if (!etat.articles.length) {
      main.innerHTML = `<section class="hero">
        <div class="revele"><h1>Le radar s’allume.</h1>
          <p class="intro">Une IA lit pour vous les meilleurs médias high-tech, croise leurs informations et vous explique l’essentiel en français, en quelques minutes de lecture. Les premiers articles arrivent dans un instant.</p>
          <div class="idees">${etat.rubriques.slice(0, 6).map(r => `<a href="#/rubrique/${esc(r.id)}" style="--c:${couleur(r.id)}">${esc(r.nom)}</a>`).join('')}</div></div>
        ${radarHTML()}</section>`;
      brancherRadar();
      return;
    }
    const une = selectionUne();
    const [principal, ...autres] = une;
    const idsUne = new Set(une.map(a => a.id));
    const meconnues = etat.articles.filter(a => a.meconnue && !idsUne.has(a.id)).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 4);
    const liste = filtrer(etat.articles);
    const y = window.scrollY;

    main.innerHTML = `${banniereDemo()}
      <section class="hero">
        <div class="revele">
          <h1>Ce qui arrive demain, repéré aujourd’hui.</h1>
          <p class="intro">Une IA lit pour vous les meilleurs médias high-tech, croise leurs informations et vous explique l’essentiel en français, en quelques minutes de lecture.</p>
          <form class="demande" id="demande-hero"><label class="cache" for="question-hero">Votre question à l’IA</label>
            <input id="question-hero" placeholder="Demandez à l’IA : quoi de neuf en IA ?" autocomplete="off">
            <button type="submit"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></svg>Demander</button></form>
          <div class="idees">${['Les nouveautés en IA', 'Les derniers smartphones', 'Les voitures électriques', 'Les robots humanoïdes'].map(t => `<button type="button">${t}</button>`).join('')}</div>
        </div>
        ${radarHTML()}
      </section>
      <section class="une" aria-labelledby="t-une">
        <h2 class="cache" id="t-une">À la une</h2>
        <a class="une-principale verre" style="--c:${couleur(principal.rubrique)}" href="${lienArticle(principal)}">${visuel(principal)}
          <h3>${esc(principal.titre)}</h3><p>${esc(principal.resume)}</p>
          <div class="meta" style="margin:10px 4px 2px">${etiquettes(principal)}<span>${dateRelative(principal.date)}</span><span>${nbSources(principal)} source${nbSources(principal) > 1 ? 's' : ''}</span></div></a>
        <div class="une-liste">${autres.map(carteCompacte).join('')}</div>
      </section>
      ${sectionDossiers()}
      <section class="section"><div class="section-titre"><h2>Explorer par rubrique</h2><p>${etat.articles.length} articles sur le radar</p></div>
        <div class="mosaique">${etat.rubriques.map(r => `<a class="tuile verre revele" style="--c:${couleur(r.id)}" href="#/rubrique/${esc(r.id)}">${icone(r.id)}<div><strong>${esc(r.nom)}</strong><small>${etat.articles.filter(a => a.rubrique === r.id).length} articles</small></div></a>`).join('')}</div></section>
      ${meconnues.length ? `<section class="section"><div class="section-titre"><h2>Pépites méconnues</h2><p>Des avancées prometteuses encore peu relayées</p></div>
        <div class="grille">${meconnues.map(carte).join('')}</div></section>` : ''}
      <section class="section"><div class="section-titre"><h2>Toutes les actualités</h2></div>
        ${barreFiltres(liste.length)}${listeAvecPlus(liste)}</section>`;
    brancherFiltres(g => { pageAccueil(g); });
    brancherRadar();
    $('#demande-hero').addEventListener('submit', e => { e.preventDefault(); const q = $('#question-hero').value.trim(); if (q) { $('#question-hero').value = ''; ouvrirAssistant(); demander(q); } });
    main.querySelector('.idees').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { ouvrirAssistant(); demander(b.textContent); } });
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
    const corps = Array.isArray(a.corps) && a.corps.length ? `<div class="corps">${a.corps.map(p => `<p>${esc(p)}</p>`).join('')}</div>` : '';
    const lexique = Array.isArray(a.lexique) && a.lexique.length
      ? `<h2 class="titre-bloc" style="margin-top:28px">Les mots à connaître</h2><div class="lexique">${a.lexique.map(l => `<details><summary>${esc(l.terme)}</summary><p>${esc(l.definition)}</p></details>`).join('')}</div>` : '';
    const videos = (a.videos || []).filter(v => /^[\w-]{11}$/.test(v))
      .map(v => `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${v}" title="Vidéo liée à l'article" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`).join('');
    const credit = a.image && a.image.credit
      ? `<p class="credit">${a.image.lien ? `<a href="${esc(lienSur(a.image.lien))}" target="_blank" rel="noopener noreferrer">${esc(a.image.credit)}</a>` : esc(a.image.credit)}</p>`
      : '<p class="credit">Illustration générée automatiquement par le site.</p>';

    main.innerHTML = `<article class="article verre" style="--c:${couleur(a.rubrique)}">
      <div class="fil"><a href="#/">Accueil</a> › <a href="#/rubrique/${esc(a.rubrique)}">${esc(r.nom)}</a></div>
      ${etiquettes(a)}
      <h1>${esc(a.titre)}</h1>
      <div class="meta">Publié ${dateLongue(a.date)}${a.majLe ? ` · mis à jour ${dateLongue(a.majLe)}` : ''} · ${tempsLecture(a)} min de lecture · ${nbSources(a)} source${nbSources(a) > 1 ? 's' : ''}${a.langueOrigine === 'en' ? ' · sources en anglais' : ''}</div>
      <div class="actions-article">
        <button type="button" class="action lentille lentille-claire" id="b-favori" aria-pressed="${estFavori(a.id)}">${estFavori(a.id) ? '♥ Dans vos favoris' : '♡ Ajouter aux favoris'}</button>
        <button type="button" class="action lentille lentille-claire" id="b-partager">↗ Partager</button>
        <button type="button" class="action lentille lentille-claire" id="b-ecouter">▶ Écouter</button>
      </div>
      ${(() => { const t = etat.tests.find(x => (x.articles || []).includes(a.id)); return t ? `<a class="lien-test" href="#/test/${esc(t.id)}">${noteAnneau(t.noteGlobale, 44)}<span><b>Fiche notée : ${esc(t.produit)}</b><small>Notre note, points forts et points faibles</small></span></a>` : ''; })()}
      ${nbSources(a) > 1 ? `<p class="recoupement">✓ Informations croisées entre ${nbSources(a)} sources${a.verifieWeb ? ', dont une vérification sur Internet' : ''}.</p>` : ''}
      ${visuel(a)}
      ${credit}
      ${a.chapo ? `<p class="chapo">${esc(a.chapo)}</p>` : ''}
      <p class="${a.chapo ? 'resume' : 'chapo'}">${esc(a.resume)}</p>
      ${corps}
      ${videos ? `<h2 class="titre-bloc">En vidéo</h2>${videos}` : ''}
      ${fiche ? `<div class="fiche">${fiche}</div>` : ''}
      ${maturite}
      ${lexique}
      <h2 style="font-size:1rem;margin:32px 0 0">Sources</h2>
      <ul class="sources">${(a.sources || []).map(s => `<li><a href="${esc(lienSur(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.titre)}<small>${esc(s.nom)} · ${dateLongue(s.date)} ↗</small></a></li>`).join('')}</ul>
      <p class="avertissement" style="margin-top:16px">${redaction}</p>
    </article>
    ${autres.length ? `<section class="section"><div class="section-titre"><h2>À lire aussi</h2></div><div class="grille">${autres.map(carte).join('')}</div></section>` : ''}`;
    const bf = $('#b-favori');
    bf.onclick = () => { basculerFavori(a.id); bf.setAttribute('aria-pressed', String(estFavori(a.id))); bf.textContent = estFavori(a.id) ? '♥ Dans vos favoris' : '♡ Ajouter aux favoris'; };
    $('#b-partager').onclick = async () => {
      const url = location.href;
      try { if (navigator.share) await navigator.share({ title: a.titre, url }); else { await navigator.clipboard.writeText(url); $('#b-partager').textContent = '✓ Lien copié'; } } catch { /* partage annule */ }
    };
    const be = $('#b-ecouter');
    if (!('speechSynthesis' in window)) be.remove();
    else be.onclick = () => {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); be.textContent = '▶ Écouter'; return; }
      const u = new SpeechSynthesisUtterance([a.titre, a.chapo, a.resume, ...(a.corps || [])].filter(Boolean).join('. '));
      u.lang = 'fr-FR'; u.onend = () => { be.textContent = '▶ Écouter'; };
      speechSynthesis.speak(u); be.textContent = '■ Arrêter';
    };
  }

  /* ---------- Tests et comparatifs (ecrits par l'IA) ---------- */
  const couleurNote = n => n >= 8 ? '#3cffa0' : n >= 6.5 ? '#ffd23c' : n >= 5 ? '#ff9a3c' : '#ff5c7a';
  function noteAnneau(n, taille = 64) {
    const v = Math.max(0, Math.min(10, Number(n) || 0)), r = 26, c = 2 * Math.PI * r;
    return `<svg class="note-anneau" width="${taille}" height="${taille}" viewBox="0 0 64 64" role="img" aria-label="Note : ${v.toLocaleString('fr-FR')} sur 10">
      <circle cx="32" cy="32" r="${r}" fill="rgba(8,9,24,.55)" stroke="rgba(255,255,255,.12)" stroke-width="5"/>
      <circle cx="32" cy="32" r="${r}" fill="none" stroke="${couleurNote(v)}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(c * v / 10).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 32 32)" style="filter:drop-shadow(0 0 4px ${couleurNote(v)})"/>
      <text x="32" y="37" text-anchor="middle" fill="#fff" font-size="16" font-weight="800">${v.toLocaleString('fr-FR')}</text></svg>`;
  }
  const visuelDossier = (img, id, rub) => visuel({ image: img, id, rubrique: rub || 'electronique' }, true);
  const rubriqueCategorie = cat => /voiture|auto|vehicule|véhicule|moto|vélo|velo/i.test(cat) ? 'automobile' : /robot/i.test(cat) ? 'robotique' : /processeur|carte graphique|ordinateur|pc|ssd/i.test(cat) ? 'informatique' : 'electronique';
  function carteTest(t) {
    return `<a class="carte carte-dossier verre revele" style="--c:${couleurNote(t.noteGlobale)}" href="#/test/${esc(t.id)}">${visuelDossier(t.image, t.id, rubriqueCategorie(t.categorie))}
      <div class="dossier-note">${noteAnneau(t.noteGlobale, 58)}</div><span class="etiquette dossier">${t.origineNote === 'testeurs' ? 'Note des testeurs' : 'Avis de l’IA'} · ${esc(t.categorie)}</span><h3>${esc(t.produit)}</h3><p>${esc(t.verdict || t.resume)}</p></a>`;
  }
  function carteComparatif(c) {
    return `<a class="carte carte-dossier carte-vs verre revele" href="#/comparatif/${esc(c.id)}"><div class="vs-tete"><div>${noteAnneau(c.noteA, 52)}<b>${esc(c.produitA)}</b></div><span class="vs">VS</span><div>${noteAnneau(c.noteB, 52)}<b>${esc(c.produitB)}</b></div></div>
      <span class="etiquette dossier">${c.origine === 'presse' ? 'D’après la presse' : 'Comparatif IA'} · ${esc(c.categorie)}</span><h3>${esc(c.titre)}</h3><p>${esc(c.intro)}</p></a>`;
  }
  const METHODE = 'Fiche rédigée par l’IA de Radar Futur à partir des tests publiés par la presse, de la fiche technique et de nos articles. Quand des testeurs ont noté le produit, la note affichée est la moyenne de leurs notes ; sinon c’est l’avis de l’IA, qui n’a pas eu le produit en main.';
  function sectionDossiers() {
    if (!etat.tests.length && !etat.comparatifs.length) return '';
    return `<section class="section dossiers-accueil"><div class="section-titre"><h2>Tests et comparatifs</h2><p><a href="#/tests">Tous les tests</a> · <a href="#/comparatifs">Tous les comparatifs</a></p></div>
      <div class="grille">${[...etat.comparatifs.slice(0, 2).map(carteComparatif), ...etat.tests.slice(0, 4).map(carteTest)].slice(0, 6).join('')}</div></section>`;
  }
  function puceCategories(liste, base, courante) {
    const cats = [...new Set(liste.map(x => x.categorie).filter(Boolean))].sort();
    if (cats.length < 2) return '';
    return `<div class="idees categories">${['', ...cats].map(c => `<a href="#/${base}${c ? '/' + encodeURIComponent(c) : ''}"${c === courante ? ' aria-current="true"' : ''}>${c ? esc(c) : 'Tout'}</a>`).join('')}</div>`;
  }
  function pageTests(cat) {
    document.title = 'Tests — Radar Futur';
    const liste = etat.tests.filter(t => !cat || t.categorie === cat);
    main.innerHTML = `<section class="section"><div class="entete-dossiers"><span class="badge-dossier">★ Tests</span><h1>Les produits high-tech notés</h1><p>Pour chaque nouveauté, notre IA rassemble les tests de la presse et la fiche technique, puis attribue une note sur 10, critère par critère.</p></div>
      ${puceCategories(etat.tests, 'tests', cat)}
      ${liste.length ? `<div class="grille">${liste.map(carteTest).join('')}</div>` : vide('Les premiers tests arrivent', 'Dès qu’un nouveau produit apparaît dans l’actualité, sa fiche notée est publiée ici.')}</section>`;
  }
  function pageComparatifs(cat) {
    document.title = 'Comparatifs — Radar Futur';
    const liste = etat.comparatifs.filter(c => !cat || c.categorie === cat);
    main.innerHTML = `<section class="section"><div class="entete-dossiers"><span class="badge-dossier">⇄ Comparatifs</span><h1>Lequel choisir ?</h1><p>Deux produits de la même gamme, comparés critère par critère par notre IA, avec un verdict clair.</p></div>
      ${puceCategories(etat.comparatifs, 'comparatifs', cat)}
      ${liste.length ? `<div class="grille">${liste.map(carteComparatif).join('')}</div>` : vide('Les premiers comparatifs arrivent', 'Ils sont écrits dès que deux produits de la même gamme ont leur fiche notée.')}</section>`;
  }
  function pageTest(id) {
    const t = etat.tests.find(x => x.id === id);
    if (!t) { main.innerHTML = vide('Test introuvable', '<a href="#/tests">Voir tous les tests</a>'); return; }
    document.title = `${t.produit} : test et note — Radar Futur`;
    const comps = etat.comparatifs.filter(c => c.a === t.id || c.b === t.id);
    main.innerHTML = `<article class="article dossier verre" style="--c:${couleurNote(t.noteGlobale)}">
      <div class="fil"><a href="#/">Accueil</a> › <a href="#/tests">Tests</a> › ${esc(t.categorie)}</div>
      <div class="test-tete"><div><span class="badge-dossier">★ Test · ${esc(t.categorie)}${t.gamme ? ' · ' + esc(t.gamme) : ''}</span><h1>${esc(t.titre)}</h1><p class="chapo">${esc(t.resume)}</p></div><div class="note-bloc">${noteAnneau(t.noteGlobale, 132)}<small>${t.origineNote === 'testeurs' ? `Moyenne des testeurs<br>(${t.notesPresse.length} test${t.notesPresse.length > 1 ? 's' : ''} de la presse)` : 'Avis de l’IA<br>(aucun testeur n’a encore noté)'}</small>${t.origineNote === 'testeurs' && t.noteIA ? `<small class="note-ia">Avis de l’IA : ${Number(t.noteIA).toLocaleString('fr-FR')}/10</small>` : ''}</div></div>
      ${t.image ? visuelDossier(t.image, t.id) : ''}
      <h2 class="titre-bloc">Les notes, critère par critère</h2>
      <div class="criteres">${t.criteres.map(c => `<div class="critere"><div class="critere-ligne"><b>${esc(c.nom)}</b><span style="color:${couleurNote(c.note)}">${Number(c.note).toLocaleString('fr-FR')}/10</span></div><div class="jauge"><i style="width:${c.note * 10}%;background:${couleurNote(c.note)}"></i></div><p>${esc(c.commentaire)}</p></div>`).join('')}</div>
      <div class="pour-contre"><div class="pour"><h2>Points forts</h2><ul>${t.pointsForts.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="contre"><h2>Points faibles</h2><ul>${t.pointsFaibles.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
      ${t.caracteristiques.length ? `<h2 class="titre-bloc">Fiche technique</h2><table class="table-dossier"><tbody>${t.caracteristiques.map(c => `<tr><th>${esc(c.nom)}</th><td>${esc(c.valeur)}</td></tr>`).join('')}<tr><th>Prix indicatif</th><td>${esc(t.prixIndicatif)}</td></tr></tbody></table>` : ''}
      ${t.notesPresse.length ? `<h2 class="titre-bloc">Les notes des testeurs</h2><div class="notes-presse">${t.notesPresse.map(n => `<span><b>${esc(n.note)}</b>${esc(n.media)}</span>`).join('')}</div>` : ''}
      <div class="verdict"><h2>Notre verdict</h2><p>${esc(t.verdict)}</p>${t.pourQui ? `<p class="pour-qui"><b>Pour qui ?</b> ${esc(t.pourQui)}</p>` : ''}</div>
      ${comps.length ? `<h2 class="titre-bloc">Comparatifs</h2><div class="grille">${comps.map(carteComparatif).join('')}</div>` : ''}
      <h2 style="font-size:1rem;margin:32px 0 0">Sources</h2>
      <ul class="sources">${t.sources.map(s => `<li><a href="${esc(s.url.startsWith('#') ? s.url : lienSur(s.url))}"${s.url.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(s.titre)}<small>${esc(s.nom)}${s.url.startsWith('#') ? '' : ' ↗'}</small></a></li>`).join('')}</ul>
      <p class="avertissement" style="margin-top:16px">${METHODE}</p></article>`;
  }
  function pageComparatif(id) {
    const c = etat.comparatifs.find(x => x.id === id);
    if (!c) { main.innerHTML = vide('Comparatif introuvable', '<a href="#/comparatifs">Voir tous les comparatifs</a>'); return; }
    document.title = `${c.produitA} ou ${c.produitB} ? — Radar Futur`;
    const nom = k => k === 'a' ? c.produitA : k === 'b' ? c.produitB : 'Égalité';
    main.innerHTML = `<article class="article dossier verre">
      <div class="fil"><a href="#/">Accueil</a> › <a href="#/comparatifs">Comparatifs</a> › ${esc(c.categorie)}</div>
      <span class="badge-dossier">⇄ Comparatif · ${esc(c.categorie)}</span><h1>${esc(c.titre)}</h1><p class="chapo">${esc(c.intro)}</p>
      <div class="duel"><a href="#/test/${esc(c.a)}" class="${c.gagnant === 'a' ? 'gagnant' : ''}">${noteAnneau(c.noteA, 96)}<b>${esc(c.produitA)}</b>${c.gagnant === 'a' ? '<span>Notre choix</span>' : ''}</a><span class="vs">VS</span><a href="#/test/${esc(c.b)}" class="${c.gagnant === 'b' ? 'gagnant' : ''}">${noteAnneau(c.noteB, 96)}<b>${esc(c.produitB)}</b>${c.gagnant === 'b' ? '<span>Notre choix</span>' : ''}</a></div>
      <div class="table-defile"><table class="table-dossier table-duel"><thead><tr><th>Critère</th><th>${esc(c.produitA)}</th><th>${esc(c.produitB)}</th></tr></thead><tbody>
        ${c.tableau.map(l => `<tr><th>${esc(l.critere)}</th><td class="${l.gagnant === 'a' ? 'mieux' : ''}">${esc(l.a)}</td><td class="${l.gagnant === 'b' ? 'mieux' : ''}">${esc(l.b)}</td></tr>`).join('')}</tbody></table></div>
      <div class="pour-contre"><div class="pour"><h2>Choisir ${esc(c.produitA)} si…</h2><p>${esc(c.pourA)}</p></div><div class="pour"><h2>Choisir ${esc(c.produitB)} si…</h2><p>${esc(c.pourB)}</p></div></div>
      <div class="verdict"><h2>Verdict : ${esc(nom(c.gagnant))}</h2><p>${esc(c.verdict)}</p></div>
      ${(c.sources || []).length ? `<h2 style="font-size:1rem;margin:32px 0 0">Comparatifs et tests de la presse utilisés</h2><ul class="sources">${c.sources.map(s => `<li><a href="${esc(lienSur(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.titre)}<small>${esc(s.nom)} ↗</small></a></li>`).join('')}</ul>` : ''}
      <p class="avertissement" style="margin-top:16px">${c.origine === 'presse' ? 'Comparatif réécrit par l’IA de Radar Futur d’après les comparatifs publiés par les médias cités ci-dessus et les fiches notées des deux produits.' : 'Comparatif réalisé par l’IA de Radar Futur à partir des fiches notées des deux produits (tests de la presse, fiches techniques). Les produits n’ont pas été eus en main.'}</p></article>`;
  }

  function pageFavoris() {
    document.title = 'Mes favoris — Radar Futur';
    const liste = etat.articles.filter(a => estFavori(a.id)).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    main.innerHTML = `<section class="section"><div class="section-titre"><h2>Mes favoris</h2><p>${liste.length} article${liste.length > 1 ? 's' : ''} gardé${liste.length > 1 ? 's' : ''} dans ce navigateur</p></div>
      ${liste.length ? `<div class="grille">${liste.map(carte).join('')}</div>` : vide('Aucun favori pour l’instant', 'Ouvrez un article et touchez « Ajouter aux favoris » pour le retrouver ici.')}</section>`;
  }

  function banniereDemo() {
    return window.RADAR_DEMO ? '<p class="bandeau">Aperçu de démonstration : ces articles sont des exemples fictifs. Sur le vrai site, le robot les remplace par de vraies actualités avec leurs sources.</p>' : '';
  }

  /* ---------- Le radar ---------- */
  const icone = id => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[id] || ''}</svg>`;
  let radarAngle = 0, radarFiltre = null, radarJours = 10;
  const radarCaches = new Set();
  function radarHTML() {
    const C = 250, rubs = etat.rubriques, n = rubs.length, pas = 360 / n;
    const recents = etat.articles.filter(a => age(a) < 24 * 10).slice(0, 120);
    const pol = (r, deg) => { const t = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(t), C + r * Math.sin(t)]; };
    let axes = '', noms = '', points = '', secteurs = '';
    rubs.forEach((r, i) => {
      const [x, y] = pol(222, i * pas); axes += `<line class="axe" x1="${C}" y1="${C}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
      const [x2, y2] = pol(222, (i + 1) * pas);
      secteurs += `<path class="secteur" data-rub="${esc(r.id)}" style="--c:${couleur(r.id)}" d="M${C} ${C} L${x.toFixed(1)} ${y.toFixed(1)} A222 222 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z"><title>${esc(r.nom)} : cliquer pour filtrer</title></path>`;
      const [lx, ly] = pol(240, i * pas + pas / 2);
      noms += `<text class="secteur-nom" data-rub="${esc(r.id)}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" style="fill:${couleur(r.id)}">${esc(r.court)}</text>`;
    });
    recents.forEach(a => {
      const i = Math.max(0, rubs.findIndex(r => r.id === a.rubrique));
      const angle = i * pas + 6 + (hash(a.id) % 1000) / 1000 * (pas - 12);
      const rayon = 34 + Math.min(age(a) / 240, 1) * 180;
      const [x, y] = pol(rayon, angle), c = couleur(a.rubrique), taille = 3.5 + a.score / 30;
      points += `<g class="cible" data-rub="${esc(a.rubrique)}" data-age="${Math.round(age(a))}">${a.niveau === 'exceptionnel' ? `<circle class="halo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${taille}" fill="${c}"/>` : ''}<circle class="point" tabindex="0" role="link" aria-label="${esc(a.titre)}" data-id="${esc(a.id)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${taille.toFixed(1)}" fill="${c}" style="filter:drop-shadow(0 0 6px ${c})"/></g>`;
    });
    return `<div class="radar verre revele" id="radar">
      <svg viewBox="0 0 500 500" role="group" aria-label="Radar des actualités : chaque point est un article, plus il est près du centre, plus il est récent. Cliquez une zone pour filtrer, faites glisser pour tourner.">
        <defs><radialGradient id="radar-fond"><stop offset="0" stop-color="#8b5cff" stop-opacity=".25"/><stop offset="1" stop-color="#04050d" stop-opacity="0"/></radialGradient>
          <linearGradient id="radar-balai" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3ee6ff" stop-opacity="0"/><stop offset="1" stop-color="#3ee6ff" stop-opacity=".55"/></linearGradient></defs>
        <circle cx="${C}" cy="${C}" r="222" fill="url(#radar-fond)"/>
        <g class="tournant">${secteurs}
        ${[60, 110, 165, 222].map(r => `<circle class="anneau" cx="${C}" cy="${C}" r="${r}"/>`).join('')}${axes}${noms}${points}</g>
        <g class="balayage"><path d="M${C} ${C} L${C} ${C - 222} A222 222 0 0 1 ${(C + 222 * Math.sin(Math.PI / 4)).toFixed(1)} ${(C - 222 * Math.cos(Math.PI / 4)).toFixed(1)} Z" fill="url(#radar-balai)" opacity=".7"/><line x1="${C}" y1="${C}" x2="${C}" y2="${C - 222}" stroke="#3ee6ff" stroke-width="2" style="filter:drop-shadow(0 0 6px #3ee6ff)"/></g>
        <g class="pings"></g>
        <circle class="centre" cx="${C}" cy="${C}" r="14"><title>Accélérer le balayage</title></circle><circle cx="${C}" cy="${C}" r="5" fill="#fff" pointer-events="none"/>
      </svg>
      <button type="button" class="radar-agrandir lentille lentille-claire" aria-label="Ouvrir le radar en grand" title="Ouvrir en grand"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
      <div class="radar-bulle verre" id="radar-bulle" hidden></div>
      <div class="radar-panneau verre" id="radar-panneau" hidden></div>
      <div class="radar-commandes" hidden>
        <div class="legende-bascules">${rubs.map(r => `<button type="button" class="lentille lentille-claire" aria-pressed="true" data-rub="${esc(r.id)}" style="--c:${couleur(r.id)}">${esc(r.court)}</button>`).join('')}</div>
        <label class="periode">Période : <input type="range" min="1" max="10" value="10" step="1"> <output>10 jours</output></label>
        <p>Glissez pour faire tourner · cliquez une zone pour la filtrer · cliquez le centre pour accélérer</p>
      </div>
    </div>`;
  }
  function brancherRadar() {
    const radar = $('#radar'); if (!radar) return;
    const svg = radar.querySelector('svg'), tournant = svg.querySelector('.tournant'), pings = svg.querySelector('.pings');
    const bulle = $('#radar-bulle'), panneau = $('#radar-panneau'), commandes = radar.querySelector('.radar-commandes');
    const C = 250;
    const versSVG = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 500, (e.clientY - r.top) / r.height * 500]; };
    const appliquerRotation = () => {
      tournant.setAttribute('transform', `rotate(${radarAngle.toFixed(2)} ${C} ${C})`);
      tournant.querySelectorAll('.secteur-nom').forEach(t => t.setAttribute('transform', `rotate(${(-radarAngle).toFixed(2)} ${t.getAttribute('x')} ${t.getAttribute('y')})`));
    };
    const appliquerFiltres = () => {
      tournant.querySelectorAll('.cible').forEach(g => {
        const cache = radarCaches.has(g.dataset.rub) || Number(g.dataset.age) > radarJours * 24;
        g.classList.toggle('masque', cache);
        g.classList.toggle('eteint', !cache && radarFiltre && g.dataset.rub !== radarFiltre);
      });
      tournant.querySelectorAll('.secteur, .secteur-nom').forEach(el => el.classList.toggle('actif', el.dataset.rub === radarFiltre));
    };
    const ping = (x, y, c = '#3ee6ff') => {
      if (mouvementReduit) return;
      const ns = 'http://www.w3.org/2000/svg';
      for (let k = 0; k < 3; k++) {
        const o = document.createElementNS(ns, 'circle');
        o.setAttribute('cx', x); o.setAttribute('cy', y); o.setAttribute('r', 4);
        o.setAttribute('class', 'onde-ping'); o.style.stroke = c; o.style.animationDelay = `${k * 160}ms`;
        pings.appendChild(o); setTimeout(() => o.remove(), 1400 + k * 160);
      }
    };
    const montrerPanneau = (rub, x, y) => {
      const pts = [...tournant.querySelectorAll('.cible:not(.masque)')].filter(g => g.dataset.rub === rub).map(g => {
        const p = g.querySelector('.point'), b = p.getBoundingClientRect(), r = svg.getBoundingClientRect();
        const px = (b.left + b.width / 2 - r.left) / r.width * 500, py = (b.top + b.height / 2 - r.top) / r.height * 500;
        return [Math.hypot(px - x, py - y), p.dataset.id];
      }).sort((m, n) => m[0] - n[0]).slice(0, 4);
      const R = rubrique(rub), arts = pts.map(([, id]) => etat.articles.find(a => a.id === id)).filter(Boolean);
      panneau.style.setProperty('--c', couleur(rub));
      panneau.innerHTML = `<div class="panneau-tete"><span class="pastille">${icone(rub)}</span><b>${esc(R.nom)}</b><button type="button" class="fermer-panneau" aria-label="Fermer">×</button></div>
        ${arts.length ? `<p class="panneau-aide">Les plus proches de votre clic :</p>${arts.map(a => `<a href="${lienArticle(a)}"><i style="background:${couleur(a.rubrique)}"></i>${esc(a.titre)}<small>${dateRelative(a.date)}</small></a>`).join('')}` : '<p class="panneau-aide">Rien dans cette zone pour la période choisie. De nouveaux articles arrivent toutes les quelques minutes.</p>'}
        <a class="panneau-tout" href="#/rubrique/${esc(rub)}">Toute la rubrique ${esc(R.nom)}</a>`;
      panneau.hidden = false;
    };
    const fermerPanneau = () => { panneau.hidden = true; radarFiltre = null; appliquerFiltres(); };
    const montrerBulle = el => {
      const a = etat.articles.find(x => x.id === el.dataset.id); if (!a) return;
      const r = radar.getBoundingClientRect(), p = el.getBoundingClientRect();
      bulle.style.setProperty('--c', couleur(a.rubrique));
      bulle.innerHTML = `<b>${esc(rubrique(a.rubrique).nom)} · ${dateRelative(a.date)}</b>${esc(a.titre)}`;
      bulle.style.left = `${p.left - r.left + p.width / 2}px`; bulle.style.top = `${p.top - r.top}px`;
      bulle.hidden = false;
    };
    radar.addEventListener('pointerover', e => { if (e.target.matches('.point')) montrerBulle(e.target); });
    radar.addEventListener('focusin', e => { if (e.target.matches('.point')) montrerBulle(e.target); });
    radar.addEventListener('pointerout', e => { if (e.target.matches('.point')) bulle.hidden = true; });
    radar.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.point')) location.hash = `#/article/${encodeURIComponent(e.target.dataset.id)}`; });

    // Glisser pour tourner, cliquer pour filtrer
    let glisse = null;
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const [x, y] = versSVG(e);
      glisse = { depart: Math.atan2(y - C, x - C) * 180 / Math.PI, angle0: radarAngle, bouge: false };
    });
    svg.addEventListener('pointermove', e => {
      if (!glisse) return;
      const [x, y] = versSVG(e);
      let d = Math.atan2(y - C, x - C) * 180 / Math.PI - glisse.depart;
      if (!glisse.bouge && Math.abs(d) > 4) { glisse.bouge = true; svg.setPointerCapture(e.pointerId); radar.classList.add('glisse'); bulle.hidden = true; }
      if (glisse.bouge) { radarAngle = glisse.angle0 + d; appliquerRotation(); }
    });
    const lacher = e => {
      if (!glisse) return;
      const g = glisse; glisse = null; radar.classList.remove('glisse');
      if (g.bouge || e.type === 'pointercancel') return;
      const [x, y] = versSVG(e), t = e.target;
      if (t.matches('.point')) { location.hash = `#/article/${encodeURIComponent(t.dataset.id)}`; return; }
      if (t.matches('.centre')) {
        ping(C, C, '#ff4fd8'); accelererBalayage(); return;
      }
      const secteur = t.closest('.secteur');
      if (!secteur) { fermerPanneau(); return; }
      const rub = secteur.dataset.rub;
      ping(x, y, couleur(rub));
      if (radarFiltre === rub && !panneau.hidden) { fermerPanneau(); return; }
      radarFiltre = rub; appliquerFiltres(); montrerPanneau(rub, x, y);
    };
    svg.addEventListener('pointerup', lacher);
    svg.addEventListener('pointercancel', lacher);
    panneau.addEventListener('click', e => { if (e.target.closest('.fermer-panneau')) fermerPanneau(); });

    // Mode exploration en grand
    const agrandir = radar.querySelector('.radar-agrandir');
    const basculerPlein = vis => {
      radar.classList.toggle('plein', vis); document.body.classList.toggle('sans-defilement', vis);
      commandes.hidden = !vis; agrandir.setAttribute('aria-label', vis ? 'Fermer le radar en grand' : 'Ouvrir le radar en grand');
      if (vis) ping(C, C, '#8b5cff');
    };
    agrandir.addEventListener('click', () => basculerPlein(!radar.classList.contains('plein')));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && radar.classList.contains('plein')) basculerPlein(false); });
    commandes.querySelector('.legende-bascules').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const actif = b.getAttribute('aria-pressed') === 'true';
      b.setAttribute('aria-pressed', String(!actif));
      if (actif) radarCaches.add(b.dataset.rub); else radarCaches.delete(b.dataset.rub);
      appliquerFiltres();
    });
    const curseur = commandes.querySelector('input'), sortie = commandes.querySelector('output');
    curseur.value = radarJours;
    curseur.addEventListener('input', () => { radarJours = Number(curseur.value); sortie.textContent = `${radarJours} jour${radarJours > 1 ? 's' : ''}`; appliquerFiltres(); });
    commandes.querySelectorAll('.legende-bascules button').forEach(b => b.setAttribute('aria-pressed', String(!radarCaches.has(b.dataset.rub))));
    appliquerRotation(); appliquerFiltres();
  }

  /* ---------- Menus : mega-menu et fil d'infos ---------- */
  function installerMenus() {
    const compte = id => etat.articles.filter(a => a.rubrique === id).length;
    const exceptionnels = etat.articles.filter(a => a.niveau === 'exceptionnel').length;
    const pepites = etat.articles.filter(a => a.meconnue).length;
    $('#mega').innerHTML = `<div><h2>Rubriques</h2><div class="mega-rubriques">${etat.rubriques.map(r => `<a href="#/rubrique/${esc(r.id)}" style="--c:${couleur(r.id)}"><span class="pastille">${icone(r.id)}</span><span>${esc(r.nom)}<small>${compte(r.id)} articles</small></span></a>`).join('')}</div></div>
      <div><h2>Raccourcis</h2><div class="mega-liens">
        <a href="#/" style="--c:#ffd23c">Les innovations exceptionnelles<small>${exceptionnels} en ce moment</small></a>
        <a href="#/" style="--c:#3cffa0">Les pépites méconnues<small>${pepites} découvertes peu relayées</small></a>
        <a href="#/recherche/IA" style="--c:#8b5cff">Tout sur l’intelligence artificielle<small>Recherche dans tous les articles</small></a>
        <a href="mentions-legales.html" style="--c:#3ee6ff">Comment fonctionne le site<small>Sources, IA et vérifications</small></a></div></div>`;
    const bouton = $('#bouton-explorer'), mega = $('#mega');
    const basculer = vis => { mega.hidden = !vis; bouton.setAttribute('aria-expanded', String(vis)); };
    bouton.onclick = () => basculer(mega.hidden);
    mega.addEventListener('click', e => { if (e.target.closest('a')) basculer(false); });
    document.addEventListener('click', e => { if (!mega.hidden && !mega.contains(e.target) && !bouton.contains(e.target)) basculer(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') basculer(false); });
    const derniers = [...etat.articles].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 12);
    if (derniers.length) {
      const liens = derniers.map(a => `<a href="${lienArticle(a)}" style="--c:${couleur(a.rubrique)}"><b>${esc(rubrique(a.rubrique).court)}</b>${esc(a.titre)}</a>`).join('');
      $('#fil-direct').innerHTML = `<span class="direct">En direct</span><div class="piste"><div class="defile">${liens}${liens.replace(/<a /g, '<a tabindex="-1" aria-hidden="true" ')}</div></div>`;
      $('#fil-direct').hidden = false;
    }
  }

  /* ---------- Effets vivants ---------- */
  const racine = document.documentElement;
  const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches || racine.dataset.effets === 'reduits';

  /* ---------- Reglages d'affichage (memorises dans ce navigateur) ---------- */
  const panneauReglages = $('#reglages'), boutonReglages = $('#bouton-reglages');
  const valeursReglages = () => ({ taille: racine.dataset.taille || 'normal', effets: racine.dataset.effets || 'complets', transparence: racine.dataset.reducedTransparency === 'true' ? 'reduite' : 'normale' });
  function marquerReglages() {
    const v = valeursReglages();
    panneauReglages.querySelectorAll('.choix').forEach(c => c.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.valeur === v[c.dataset.reglage]))));
  }
  if (panneauReglages && boutonReglages) {
    marquerReglages();
    boutonReglages.addEventListener('click', () => { const ouvert = panneauReglages.hidden; panneauReglages.hidden = !ouvert; boutonReglages.setAttribute('aria-expanded', String(ouvert)); });
    document.addEventListener('click', e => { if (!panneauReglages.hidden && !e.target.closest('#reglages, #bouton-reglages')) { panneauReglages.hidden = true; boutonReglages.setAttribute('aria-expanded', 'false'); } });
    panneauReglages.addEventListener('click', e => {
      const b = e.target.closest('.choix button'); if (!b) return;
      const cle = b.closest('.choix').dataset.reglage, val = b.dataset.valeur;
      memoire.ecrire(cle, val);
      if (cle === 'taille') racine.dataset.taille = val;
      if (cle === 'transparence') { if (val === 'reduite') racine.dataset.reducedTransparency = 'true'; else delete racine.dataset.reducedTransparency; }
      if (cle === 'effets' || cle === 'transparence') { location.reload(); return; }   // les effets se rechargent proprement
      marquerReglages();
    });
  }
  // Barre de progression de lecture sur les articles
  const barreLecture = $('#progression');
  window.addEventListener('scroll', () => {
    if (!barreLecture || !document.body.classList.contains('page-article')) return;
    const h = document.documentElement.scrollHeight - innerHeight;
    barreLecture.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`;
  }, { passive: true });
  const pointeurFin = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const observateur = 'IntersectionObserver' in window
    ? new IntersectionObserver(entrees => entrees.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); observateur.unobserve(e.target); } }), { rootMargin: '0px 0px -40px 0px' })
    : null;
  function animer() {
    document.querySelectorAll('.revele:not(.visible)').forEach((el, i) => {
      if (!observateur || mouvementReduit) { el.classList.add('visible'); return; }
      el.style.transitionDelay = `${Math.min(i % 8, 7) * 45}ms`;
      observateur.observe(el);
    });
  }
  document.addEventListener('pointermove', e => {
    const fond = document.querySelector('.fond-anime');
    if (fond) { fond.style.setProperty('--cx', e.clientX + 'px'); fond.style.setProperty('--cy', e.clientY + 'px'); }
    const v = e.target.closest && e.target.closest('.verre');
    if (!v) return;
    const r = v.getBoundingClientRect();
    v.style.setProperty('--mx', `${e.clientX - r.left}px`);
    v.style.setProperty('--my', `${e.clientY - r.top}px`);
    if (pointeurFin && !mouvementReduit && v.matches('.carte, .une-principale')) {
      const rx = ((e.clientY - r.top) / r.height - .5) * -6, ry = ((e.clientX - r.left) / r.width - .5) * 6;
      v.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
    }
  }, { passive: true });
  /* ---------- Balayage du radar et du logo ----------
     Un seul moteur : l'angle avance en continu, un clic donne un elan qui retombe
     doucement. Aucune remise a zero, donc aucun saut quand l'acceleration s'arrete. */
  const balayage = { angle: 0, elan: 0, dernier: 0 };
  function accelererBalayage() { balayage.elan = Math.min(balayage.elan + 900, 1800); }
  function tourner(t) {
    const dt = balayage.dernier ? Math.min((t - balayage.dernier) / 1000, .1) : 0;
    balayage.dernier = t;
    balayage.angle = (balayage.angle + (60 + balayage.elan) * dt) % 360;   // 60 degres par seconde au repos
    balayage.elan *= Math.pow(.25, dt);                                    // l'elan retombe en douceur
    if (balayage.elan < 1) balayage.elan = 0;
    document.querySelectorAll('.balai').forEach(g => g.setAttribute('transform', `rotate(${balayage.angle.toFixed(2)} 16 16)`));
    const b = document.querySelector('#radar .balayage');
    if (b) b.setAttribute('transform', `rotate(${balayage.angle.toFixed(2)} 250 250)`);
    requestAnimationFrame(tourner);
  }
  if (!mouvementReduit) requestAnimationFrame(tourner);

  /* ---------- Verre liquide : vraie lentille ----------
     Pour chaque surface, une carte de deplacement est calculee selon sa forme exacte
     (rectangle arrondi) : le fond est courbe pres des bords comme a travers un verre epais.
     Navigateurs Chromium seulement ; ailleurs, simple verre depoli. */
  // Garde officieuse Chromium : backdrop-filter: url() n'est rendu que par Chromium (Safari/Firefox l'ignorent et perdent meme le flou).
  const lentilleOK = !mouvementReduit && CSS.supports('-webkit-app-region', 'inherit') && CSS.supports('backdrop-filter', 'url(#x)')
    && !matchMedia('(prefers-reduced-transparency: reduce)').matches && racine.dataset.reducedTransparency !== 'true';
  const cartesLentille = new Map();
  let numLentille = 0;
  const sdfArrondi = (px, py, dx, dy, r) => { const qx = Math.abs(px) - dx + r, qy = Math.abs(py) - dy + r; return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; };
  const profilSquircle = x => Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 4)));   // biseau "squircle" d'Apple
  // Carte de deplacement physique : profil squircle du biseau + loi de Snell-Descartes (indice 1,5), R = axe X, G = axe Y, 128 = neutre
  function carteLentille(L, H, R, bord) {
    const cle = `${L}x${H}x${R}x${bord}`;
    if (cartesLentille.has(cle)) return cartesLentille.get(cle);
    const k = Math.min(1, Math.sqrt(90000 / (L * H)));          // au plus ~90 000 pixels calcules, lisse a l'agrandissement
    const w = Math.max(8, Math.round(L * k)), h = Math.max(8, Math.round(H * k)), r = Math.min(R * k, w / 2, h / 2), b = Math.max(2, bord * k);
    const dx = w / 2, dy = h / 2, ior = 1.5, pas = .001;
    const v = new Float32Array(w * h * 2); let max = 1e-4;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const cx = x + .5 - dx, cy = y + .5 - dy, d = sdfArrondi(cx, cy, dx, dy, r);
      const t = -d / b; if (d > 0 || t >= 1) continue;
      const gx = sdfArrondi(cx + .5, cy, dx, dy, r) - sdfArrondi(cx - .5, cy, dx, dy, r);
      const gy = sdfArrondi(cx, cy + .5, dx, dy, r) - sdfArrondi(cx, cy - .5, dx, dy, r);
      const gl = Math.hypot(gx, gy) || 1;
      const pente = (profilSquircle(t + pas) - profilSquircle(t - pas)) / (2 * pas);
      const t1 = Math.atan(Math.abs(pente)), t2 = Math.asin(Math.sin(t1) / ior), dev = Math.sin(t1 - t2);
      const i = (y * w + x) * 2;
      v[i] = -(gx / gl) * dev; v[i + 1] = -(gy / gl) * dev;     // la lumiere est ramenee vers l'interieur, comme dans un verre bombe
      max = Math.max(max, Math.hypot(v[i], v[i + 1]));
    }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), px = img.data;
    for (let i = 0; i < w * h; i++) { px[i * 4] = 128 + v[i * 2] / max * 127; px[i * 4 + 1] = 128 + v[i * 2 + 1] / max * 127; px[i * 4 + 2] = 128; px[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    const res = cv.toDataURL();
    cartesLentille.set(cle, res);
    return res;
  }
  // Liseré speculaire : lumiere venant du haut a gauche, plus sombre en bas a droite
  // Carte d'« aspiration » : une bulle qui grossit ce qu'il y a sous le doigt ou la souris (verre qui se deforme)
  let carteBulleURL = null;
  function carteBulle() {
    if (carteBulleURL) return carteBulleURL;
    const n = 96, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(n, n), d = img.data, c = n / 2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (x + .5 - c) / c, dy = (y + .5 - c) / c, r = Math.hypot(dx, dy), i = (y * n + x) * 4;
      const f = r >= 1 ? 0 : Math.sin(Math.PI * r) * (1 - r);      // nul au centre et au bord : loupe douce
      d[i] = 128 - (r ? dx / r : 0) * f * 127 * 1.6; d[i + 1] = 128 - (r ? dy / r : 0) * f * 127 * 1.6; d[i + 2] = 128; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return (carteBulleURL = cv.toDataURL());
  }
  function lisere(L, H, R) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".45" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient></defs><rect x="1" y="1" width="${L - 2}" height="${H - 2}" rx="${Math.max(0, R - 1)}" fill="none" stroke="url(#g)" stroke-width="2"/></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
  function poserLentille(el) {
    const L = Math.round(el.offsetWidth), H = Math.round(el.offsetHeight);
    if (!L || !H) return;
    // tres grands panneaux (assistant, menu) : verre depoli simple, la refraction des bords y est invisible et couteuse
    if (L * H > 160000) { el.style.backdropFilter = 'blur(18px) saturate(170%)'; el.dataset.lentille = 'simple'; return; }
    const rayon = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, L / 2, H / 2);
    const bord = Math.max(8, Math.min(36, Math.min(L, H) * .5));
    const cle = `${L}x${H}x${Math.round(rayon)}`;
    if (el.dataset.lentille === cle) return;
    el.dataset.lentille = cle;
    let id = el.dataset.lentilleId;
    if (!id) { id = `lentille-${++numLentille}`; el.dataset.lentilleId = id; }
    let defs = document.getElementById('defs-lentilles');
    if (!defs) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'filtres-svg'); svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = '<defs id="defs-lentilles"></defs>';
      document.body.appendChild(svg); defs = document.getElementById('defs-lentilles');
    }
    let f = document.getElementById(id);
    if (!f) { f = document.createElementNS('http://www.w3.org/2000/svg', 'filter'); f.id = id; defs.appendChild(f); }
    const force = Math.min(48, bord * 1.25), claire = el.classList.contains('lentille-claire');
    f.setAttribute('x', 0); f.setAttribute('y', 0); f.setAttribute('width', L); f.setAttribute('height', H);
    f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse');
    f.setAttribute('color-interpolation-filters', 'sRGB');
    // Refraction avec aberration chromatique (rouge et bleu devies un peu differemment), puis liseré speculaire en mode "ecran"
    f.innerHTML = `<feGaussianBlur in="SourceGraphic" stdDeviation="${claire ? .4 : 1.2}" result="fond"/>
      <feImage href="${carteLentille(L, H, Math.round(rayon), Math.round(bord))}" x="0" y="0" width="${L}" height="${H}" preserveAspectRatio="none" result="carte"/>
      <feDisplacementMap in="fond" in2="carte" scale="${(force * 1.08).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
      <feDisplacementMap in="fond" in2="carte" scale="${force.toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="dv"/>
      <feDisplacementMap in="fond" in2="carte" scale="${(force * .92).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="db"/>
      <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>
      <feColorMatrix in="dv" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="v"/>
      <feColorMatrix in="db" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>
      <feBlend in="r" in2="v" mode="screen" result="rv"/><feBlend in="rv" in2="b" mode="screen" result="refracte"/>
      <feColorMatrix in="refracte" type="saturate" values="1.5" result="vif"/>
      <feImage href="${lisere(L, H, Math.round(rayon))}" x="0" y="0" width="${L}" height="${H}" result="bordure"/>
      <feGaussianBlur in="bordure" stdDeviation="1" result="bordure-douce"/>
      <feFlood flood-color="rgb(128,128,128)" result="neutre"/>
      <feImage class="bulle" href="${carteBulle()}" x="-9999" y="-9999" width="${Math.round(Math.min(L, H) * 1.6)}" height="${Math.round(Math.min(L, H) * 1.6)}" preserveAspectRatio="none" result="bulle-img"/>
      <feComposite in="bulle-img" in2="neutre" operator="over" result="carte-bulle"/>
      <feDisplacementMap class="aspiration" in="vif" in2="carte-bulle" scale="0" xChannelSelector="R" yChannelSelector="G" result="aspire"/>
      <feBlend in="aspire" in2="bordure-douce" mode="screen"/>`;
    el.style.backdropFilter = `url(#${id}) blur(${claire ? .6 : 3}px) saturate(160%) brightness(1.06)`;
  }
  // Reflet qui suit le pointeur et verre qui « aspire » ce qu'il y a dessous (loupe liquide sous le doigt ou la souris)
  const aspirations = new Map();   // element -> { force, cible, x, y }
  let boucleAspiration = 0;
  function animerAspiration() {
    boucleAspiration = 0;
    for (const [el, a] of aspirations) {
      a.force += (a.cible - a.force) * .18;
      const f = document.getElementById(el.dataset.lentilleId);
      if (f) {
        const img = f.querySelector('.bulle'), dep = f.querySelector('.aspiration'), t = Number(img.getAttribute('width'));
        img.setAttribute('x', (a.x - t / 2).toFixed(1)); img.setAttribute('y', (a.y - t / 2).toFixed(1));
        dep.setAttribute('scale', a.force.toFixed(1));
      }
      if (a.cible === 0 && a.force < .3) { if (f) f.querySelector('.aspiration').setAttribute('scale', '0'); aspirations.delete(el); }
    }
    if (aspirations.size) boucleAspiration = requestAnimationFrame(animerAspiration);
  }
  function viser(el, e, force) {
    const r = el.getBoundingClientRect(), a = aspirations.get(el) || { force: 0, cible: 0, x: 0, y: 0 };
    a.x = e.clientX - r.left; a.y = e.clientY - r.top; a.cible = force;
    aspirations.set(el, a);
    if (!boucleAspiration) boucleAspiration = requestAnimationFrame(animerAspiration);
  }
  if (!mouvementReduit) {
    let survole = null;
    document.addEventListener('pointermove', e => {
      const el = e.target.closest?.('.lentille');
      if (survole && survole !== el) { const a = aspirations.get(survole); if (a) a.cible = 0; if (!boucleAspiration) boucleAspiration = requestAnimationFrame(animerAspiration); }
      survole = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
      if (lentilleOK && el.dataset.lentilleId) viser(el, e, Math.min(30, Math.min(r.width, r.height) * .45) * (e.buttons ? 1.6 : 1));
    }, { passive: true });
    document.addEventListener('pointerdown', e => { const el = e.target.closest?.('.lentille'); if (el && lentilleOK && el.dataset.lentilleId) { const r = el.getBoundingClientRect(); viser(el, e, Math.min(44, Math.min(r.width, r.height) * .7)); } }, { passive: true });
    document.addEventListener('pointerup', e => { for (const a of aspirations.values()) a.cible = e.pointerType === 'mouse' ? a.cible * .55 : 0; if (!boucleAspiration) boucleAspiration = requestAnimationFrame(animerAspiration); }, { passive: true });
    document.addEventListener('pointercancel', () => { for (const a of aspirations.values()) a.cible = 0; }, { passive: true });
    document.addEventListener('pointerleave', () => { for (const a of aspirations.values()) a.cible = 0; }, { passive: true });
  }
  const surveillanceLentilles = lentilleOK && 'ResizeObserver' in window ? new ResizeObserver(e => e.forEach(x => poserLentille(x.target))) : null;
  function lentilles() {
    if (!surveillanceLentilles) return;
    document.querySelectorAll('.lentille:not([data-lentille-suivi])').forEach(el => { el.dataset.lentilleSuivi = '1'; surveillanceLentilles.observe(el); });
  }
  new MutationObserver(lentilles).observe(document.body, { childList: true, subtree: true });
  lentilles();

  const ECLATS = ['#8b5cff', '#3ee6ff', '#ff4fd8', '#ff9a3c', '#3cffa0', '#ffd23c'];
  // Onde de choc et particules a chaque clic, ondulation liquide dans les surfaces de verre
  document.addEventListener('pointerdown', e => {
    if (mouvementReduit || e.button !== 0) return;
    const onde = document.createElement('span');
    onde.className = 'onde-clic'; onde.style.left = `${e.clientX}px`; onde.style.top = `${e.clientY}px`;
    document.body.appendChild(onde); setTimeout(() => onde.remove(), 800);
    for (let k = 0; k < 9; k++) {
      const p = document.createElement('span'), ang = Math.random() * Math.PI * 2, dist = 30 + Math.random() * 60;
      p.className = 'particule';
      p.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;--dx:${(Math.cos(ang) * dist).toFixed(0)}px;--dy:${(Math.sin(ang) * dist).toFixed(0)}px;background:${ECLATS[k % ECLATS.length]}`;
      document.body.appendChild(p); setTimeout(() => p.remove(), 900);
    }
    const v = e.target.closest && e.target.closest('.verre:not(.radar):not(.assistant)');
    if (v) {
      const r = v.getBoundingClientRect(), o = document.createElement('span');
      o.className = 'ondulation'; o.style.left = `${e.clientX - r.left}px`; o.style.top = `${e.clientY - r.top}px`;
      o.style.setProperty('--taille', `${Math.max(r.width, r.height) * 2.2}px`);
      v.appendChild(o); setTimeout(() => o.remove(), 900);
      v.classList.remove('presse'); void v.offsetWidth; v.classList.add('presse');
    }
  }, { passive: true });
  // Le logo : un clic accelere le balayage
  document.addEventListener('click', e => {
    const logo = e.target.closest && e.target.closest('.logo');
    if (!logo) return;
    accelererBalayage();
  });
  document.addEventListener('pointerout', e => {
    const v = e.target.closest && e.target.closest('.carte, .une-principale');
    if (v && !v.contains(e.relatedTarget)) v.style.transform = '';
  });

  /* ---------- Assistant ---------- */
  const assistantURL = (window.RADAR_CONFIG && window.RADAR_CONFIG.assistant) || '';
  const historique = [];
  function rechercheLocale(q) {
    const termes = norm(q).split(/\W+/).filter(m => m.length > 2);
    return etat.articles.map(a => {
      const t = norm([a.titre, a.titreOriginal, a.resume, (a.corps || []).join(' '), rubrique(a.rubrique).nom].join(' '));
      let s = 0; for (const m of termes) if (t.includes(m)) s += 1;
      return [s + (s ? importance(a) / 200 : 0), a];
    }).filter(x => x[0] >= 1).sort((x, y) => y[0] - x[0]).slice(0, 5).map(x => x[1]);
  }
  function bulle(classe, html) {
    const d = document.createElement('div');
    d.className = `bulle ${classe}`;
    d.innerHTML = html;
    $('#assistant-messages').appendChild(d);
    $('#assistant-messages').scrollTop = 1e9;
    return d;
  }
  async function ecrire(cible, texte, apres) {
    const paragraphes = texte.split(/\n+/).filter(Boolean);
    if (mouvementReduit) { cible.innerHTML = paragraphes.map(p => `<p>${esc(p)}</p>`).join('') + apres; return; }
    cible.innerHTML = '';
    for (const p of paragraphes) {
      const el = document.createElement('p'); cible.appendChild(el);
      for (let i = 0; i <= p.length; i += 3) { el.textContent = p.slice(0, i); $('#assistant-messages').scrollTop = 1e9; await new Promise(r => setTimeout(r, 12)); }
    }
    cible.insertAdjacentHTML('beforeend', apres);
  }
  const liensArticles = liste => liste.length ? `<p>${liste.map(a => `<a href="${lienArticle(a)}">→ ${esc(a.titre)}</a>`).join('<br>')}</p>` : '';
  async function demander(q) {
    bulle('moi', esc(q));
    const attente = bulle('ia', '<span class="points"><span></span><span></span><span></span></span>');
    document.body.classList.add('ia-reflechit');
    const trouves = rechercheLocale(q);
    try {
      if (!assistantURL) throw new Error('local');
      const rep = await fetch(assistantURL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, historique: historique.slice(-6), articles: trouves.map(a => a.id) })
      });
      const json = await rep.json();
      if (!rep.ok) throw new Error(json.erreur || 'indisponible');
      const lies = (json.articles || []).map(id => etat.articles.find(a => a.id === id)).filter(Boolean);
      await ecrire(attente, String(json.reponse || ''), liensArticles(lies.length ? lies : trouves.slice(0, 3)));
      historique.push({ role: 'user', content: q }, { role: 'assistant', content: String(json.reponse || '') });
    } catch (e) {
      attente.innerHTML = (trouves.length
        ? `<p>${e.message === 'local' ? 'Voici les articles du site qui en parlent :' : 'L’assistant IA est indisponible pour le moment, mais voici les articles du site qui en parlent :'}</p>`
        : '<p>Je n’ai pas trouvé d’article sur ce sujet. Essayez avec un autre mot, par exemple « robot », « Mars » ou « quantique ».</p>') + liensArticles(trouves);
    } finally { document.body.classList.remove('ia-reflechit'); }
  }
  // Lueur colorée sur les bords de l'écran quand l'IA s'ouvre (inspirée des assistants vocaux récents)
  function lueurIA() {
    let l = $('#lueur-ia');
    if (!l) {
      l = document.createElement('div'); l.id = 'lueur-ia'; l.setAttribute('aria-hidden', 'true');
      l.innerHTML = '<i class="haut"></i><i class="droite"></i><i class="bas"></i><i class="gauche"></i>';
      document.body.appendChild(l);
    }
    l.classList.remove('allume'); void l.offsetWidth; l.classList.add('allume');
    if (mouvementReduit) return;
    // l'ecran « respire » comme quand on appelle un assistant vocal, et une grande orbe jaillit du bouton
    document.body.classList.remove('ia-appel'); void document.body.offsetWidth; document.body.classList.add('ia-appel');
    setTimeout(() => document.body.classList.remove('ia-appel'), 900);
    const o = $('#assistant-ouvrir'), r = o.getBoundingClientRect();
    const g = document.createElement('img'); g.src = 'images-site/orbe-ia-grande.webp'; g.alt = ''; g.className = 'orbe-jaillit';
    g.style.left = `${r.left + r.width / 2}px`; g.style.top = `${r.top + r.height / 2}px`;
    document.body.appendChild(g); setTimeout(() => g.remove(), 1100);
  }
  function ouvrirAssistant() { const p = $('#assistant'); if (p && p.hidden) $('#assistant-ouvrir').click(); }
  function installerAssistant() {
    document.body.insertAdjacentHTML('beforeend', `
      <button class="orbe" id="assistant-ouvrir" type="button" aria-expanded="false" aria-controls="assistant" aria-label="Ouvrir l’assistant IA">
        <span class="orbe-halo" aria-hidden="true"></span><img class="orbe-img" src="images-site/orbe-ia.webp" alt="" width="128" height="128"><span class="etiquette-orbe">Demander à l’IA</span></button>
      <section class="assistant verre lentille" id="assistant" hidden aria-label="Assistant Radar Futur">
        <div class="assistant-tete"><span class="mini-orbe"><img class="orbe-img" src="images-site/orbe-ia.webp" alt="" width="34" height="34"></span><div><strong>Assistant Radar Futur</strong><small>${assistantURL ? 'IA gratuite, répond à partir des articles du site' : 'Recherche dans les articles du site'}</small></div>
          <button class="fermer" id="assistant-fermer" type="button" aria-label="Fermer l’assistant">✕</button></div>
        <div class="assistant-messages" id="assistant-messages" aria-live="polite">
          <div class="bulle ia"><p>Bonjour ! Je connais tous les articles du radar. Posez-moi une question ou demandez-moi de retrouver un sujet.</p>
          <div class="suggestions"><button type="button">Quoi de neuf en IA ?</button><button type="button">Les nouveaux smartphones</button><button type="button">Des robots humanoïdes ?</button></div></div>
        </div>
        <form class="assistant-saisie" id="assistant-form"><label class="cache" for="assistant-question">Votre question</label>
          <textarea id="assistant-question" placeholder="Votre question…" maxlength="500"></textarea>
          <button class="bouton plein" type="submit">Envoyer</button></form>
      </section>`);
    const panneau = $('#assistant'), ouvrir = $('#assistant-ouvrir');
    const basculer = vis => { panneau.hidden = !vis; ouvrir.setAttribute('aria-expanded', String(vis)); if (vis) { lueurIA(); $('#assistant-question').focus(); } };
    ouvrir.onclick = () => basculer(panneau.hidden);
    $('#assistant-fermer').onclick = () => basculer(false);
    $('#assistant-messages').addEventListener('click', e => { const b = e.target.closest('.suggestions button'); if (b) demander(b.textContent); });
    $('#assistant-form').addEventListener('submit', e => {
      e.preventDefault();
      const q = $('#assistant-question').value.trim();
      if (!q) return;
      $('#assistant-question').value = '';
      demander(q);
    });
    $('#assistant-question').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#assistant-form').requestSubmit(); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panneau.hidden) basculer(false); });
  }

  /* ---------- Navigation ---------- */
  function navigation(courant) {
    const nav = $('#nav');
    nav.innerHTML = `<span class="loupe lentille" aria-hidden="true"></span><a href="#/" style="--c:#ffffff"${courant === '' ? ' aria-current="page"' : ''}>À la une</a>` +
      `<a class="nav-dossier" href="#/tests" style="--c:#ffd23c"${courant === 'tests' ? ' aria-current="page"' : ''}>★ Tests</a><a class="nav-dossier" href="#/comparatifs" style="--c:#ffd23c"${courant === 'comparatifs' ? ' aria-current="page"' : ''}>⇄ Comparatifs</a><span class="nav-separateur" aria-hidden="true"></span>` +
      etat.rubriques.map(r => `<a href="#/rubrique/${esc(r.id)}" style="--c:${couleur(r.id)}"${courant === r.id ? ' aria-current="page"' : ''}>${esc(r.court)}</a>`).join('') +
      `<a href="#/favoris" style="--c:#ff4fd8"${courant === 'favoris' ? ' aria-current="page"' : ''}>♥ Favoris</a>`;
    placerLoupe(true);
  }
  // Loupe de verre liquide qui glisse sous l'onglet actif (comme les barres d'onglets d'Apple)
  let loupePrecedente = null;
  function placerLoupe(depuisAvant) {
    const nav = $('#nav'), loupe = nav.querySelector('.loupe'), actif = nav.querySelector('a[aria-current="page"]');
    if (!loupe) return;
    if (!actif) { loupe.style.opacity = '0'; loupePrecedente = null; return; }
    if (depuisAvant && loupePrecedente) { loupe.style.transition = 'none'; loupe.style.transform = `translateX(${loupePrecedente.x}px)`; loupe.style.width = `${loupePrecedente.l}px`; loupe.getBoundingClientRect(); loupe.style.transition = ''; }
    loupe.style.opacity = '1';
    loupe.style.setProperty('--c', actif.style.getPropertyValue('--c'));
    loupe.style.transform = `translateX(${actif.offsetLeft}px)`; loupe.style.width = `${actif.offsetWidth}px`;
    loupePrecedente = { x: actif.offsetLeft, l: actif.offsetWidth };
    if (actif.scrollIntoView && !depuisAvant) actif.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  window.addEventListener('resize', () => placerLoupe(false), { passive: true });

  function router(garderDefilement) {
    const [, page, param] = (location.hash.replace(/^#\/?/, '#/').match(/^#\/([^/]*)\/?(.*)$/) || []);
    const p = decodeURIComponent(param || '');
    navigation(page === 'rubrique' ? p : ['favoris', 'tests', 'comparatifs'].includes(page) ? page : page === 'test' ? 'tests' : page === 'comparatif' ? 'comparatifs' : page ? null : '');
    if (page === 'rubrique') pageRubrique(p, garderDefilement);
    else if (page === 'article') pageArticle(p);
    else if (page === 'recherche') pageRecherche(p);
    else if (page === 'favoris') pageFavoris();
    else if (page === 'tests') pageTests(p);
    else if (page === 'test') pageTest(p);
    else if (page === 'comparatifs') pageComparatifs(p);
    else if (page === 'comparatif') pageComparatif(p);
    else pageAccueil(garderDefilement);
    if (!garderDefilement) window.scrollTo(0, 0);
    if ('speechSynthesis' in window && page !== 'article') speechSynthesis.cancel();
    document.body.classList.toggle('page-article', page === 'article');
    const actifBarre = page === 'test' ? 'tests' : page === 'comparatif' ? 'comparatifs' : (['tests', 'comparatifs', 'favoris'].includes(page) ? page : (!page ? '' : null));
    document.querySelectorAll('#barre-app a').forEach(a => a.toggleAttribute('aria-current', a.dataset.page === actifBarre));
    animer();
  }

  /* ---------- Demarrage ---------- */
  async function charger(f, defaut) {
    try { const r = await fetch(`data/${f}?v=${Date.now() / 6e4 | 0}`); return r.ok ? await r.json() : defaut; } catch { return defaut; }
  }

  /* ---------- Logo en relief : il s'incline vers la souris ou le doigt, un reflet le traverse ---------- */
  const logo3d = $('#logo-3d');
  if (logo3d && !mouvementReduit) {
    const incliner = e => { const r = logo3d.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      logo3d.style.setProperty('--rx', `${(-y * 22).toFixed(1)}deg`); logo3d.style.setProperty('--ry', `${(x * 22).toFixed(1)}deg`); logo3d.style.setProperty('--lx', `${((x + .5) * 100).toFixed(0)}%`); };
    logo3d.addEventListener('pointermove', incliner);
    logo3d.addEventListener('pointerleave', () => { logo3d.style.setProperty('--rx', '0deg'); logo3d.style.setProperty('--ry', '0deg'); });
  }

  /* ---------- Ecran de demarrage anime ---------- */
  const debutDemarrage = performance.now();
  function finirDemarrage() {
    const d = $('#demarrage'); if (!d || racine.classList.contains('sans-demarrage')) { d?.remove(); return; }
    const attente = Math.max(0, (racine.classList.contains('mode-app') ? 1500 : 1100) - (performance.now() - debutDemarrage));
    setTimeout(() => { d.classList.add('fini'); setTimeout(() => d.remove(), 900); }, attente);
  }
  setTimeout(() => { const d = $('#demarrage'); if (d && !d.classList.contains('fini')) { d.classList.add('fini'); setTimeout(() => d.remove(), 900); } }, 5000);   // jamais bloque

  /* ---------- Hors ligne : les articles deja recus restent lisibles sans connexion ---------- */
  function preparerHorsLigne() {
    const bandeau = () => document.body.classList.toggle('hors-ligne', !navigator.onLine);
    window.addEventListener('online', bandeau); window.addEventListener('offline', bandeau); bandeau();
    if (!('serviceWorker' in navigator) || !navigator.onLine) return;
    // en tache de fond : on met en memoire les illustrations des articles les plus recents
    const lancer = () => etat.articles.slice(0, 40).map(a => a.image?.url).filter(Boolean).forEach((u, i) => setTimeout(() => fetch(u, { mode: /^https?:/.test(u) ? 'no-cors' : 'same-origin' }).catch(() => {}), i * 250));
    ('requestIdleCallback' in window ? requestIdleCallback : f => setTimeout(f, 3000))(lancer);
    // mise a jour en arriere-plan (Android, application installee) : les nouveaux articles arrivent meme sans ouvrir l'appli
    navigator.serviceWorker.ready.then(reg => reg.periodicSync?.register('articles', { minInterval: 4 * 3600e3 })).catch(() => {});
  }

  async function demarrer() {
    if (window.RADAR_DONNEES) {
      Object.assign(etat, window.RADAR_DONNEES);
    } else {
      const [articles, rubriques, meta, tests, comparatifs] = await Promise.all([charger('articles.json', []), charger('rubriques.json', null), charger('meta.json', null), charger('tests.json', []), charger('comparatifs.json', [])]);
      etat.tests = Array.isArray(tests) ? tests.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)) : [];
      etat.comparatifs = Array.isArray(comparatifs) ? comparatifs.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)) : [];
      etat.articles = Array.isArray(articles) ? articles : [];
      if (Array.isArray(rubriques) && rubriques.length) etat.rubriques = rubriques;
      etat.meta = meta;
    }
    if (etat.meta && etat.meta.derniereMiseAJour) $('#maj').textContent = `Dernière mise à jour : ${dateLongue(etat.meta.derniereMiseAJour)}.`;
    installerMenus();
    installerAssistant();
    window.addEventListener('hashchange', () => { etat.affiches = PAR_PAGE; router(false); });
    router(false);
    finirDemarrage();
    preparerHorsLigne();
  }

  /* ---------- Application installable (PWA) ---------- */
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  racine.classList.toggle('mode-app', standalone);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const bandeau = $('#installer'), boutonReglageInstaller = $('#reglages-installer');
  let invitation = null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  const montrerInstaller = () => {
    if (standalone) return;
    if (boutonReglageInstaller) boutonReglageInstaller.hidden = false;
    if (memoire.lire('installer-refuse', 0) > Date.now() - 14 * 864e5) return;   // pas plus d'une proposition tous les 15 jours
    if (ios) $('#installer-texte').textContent = 'Sur iPhone : touchez Partager, puis « Sur l’écran d’accueil ».';
    bandeau.hidden = false;
  };
  const installer = async () => {
    if (invitation) { invitation.prompt(); const r = await invitation.userChoice; invitation = null; bandeau.hidden = true; if (r.outcome !== 'accepted') memoire.ecrire('installer-refuse', Date.now()); }
    else if (ios) alert('Sur iPhone ou iPad : touchez le bouton Partager de Safari (carré avec une flèche), puis « Sur l’écran d’accueil ».');
    else alert('Ouvrez le menu de votre navigateur puis choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».');
  };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); invitation = e; setTimeout(montrerInstaller, 8000); });
  if (ios && !standalone) setTimeout(montrerInstaller, 12000);
  $('#installer-oui')?.addEventListener('click', installer);
  boutonReglageInstaller?.addEventListener('click', installer);
  $('#installer-non')?.addEventListener('click', () => { bandeau.hidden = true; memoire.ecrire('installer-refuse', Date.now()); });
  window.addEventListener('appinstalled', () => { bandeau.hidden = true; if (boutonReglageInstaller) boutonReglageInstaller.hidden = true; });
  // Bouton « Chercher » de la barre du bas : remonte et ouvre la recherche
  $('#barre-recherche')?.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => $('#champ-recherche').focus(), 250); });
  // La barre du bas se range quand on descend dans la page et revient quand on remonte (comme sur iPhone)
  let dernierY = scrollY;
  window.addEventListener('scroll', () => { const y = scrollY; document.body.classList.toggle('barre-rangee', y > dernierY + 4 && y > 200); if (y < dernierY - 4) document.body.classList.remove('barre-rangee'); dernierY = y; }, { passive: true });

  $('#form-recherche').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#champ-recherche').value.trim();
    if (q) location.hash = `#/recherche/${encodeURIComponent(q)}`;
  });
  demarrer();
})();
