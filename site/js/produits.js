/* Radar Futur — comparateur, fiches produits et Labo IA.
   Pages : #/comparateur (catégories), #/comparateur/<catégorie> (liste filtrable), #/comparer/<catégorie>/<id,id,...>,
           #/produit/<catégorie>/<id>, #/labo[/noter/<produit> | /comparer/<a|b>]
   Règle d'or (comme Fnac, Boulanger ou Apple) : on ne compare que des produits d'une MÊME catégorie.
   Les outils communs (esc, appelIA, toast...) sont fournis par app.js dans window.RF. */
(function () {
  'use strict';
  const R = () => window.RF;
  const MAX = () => (matchMedia('(max-width: 640px)').matches ? 3 : 4);

  /* ---------- Icônes des catégories ---------- */
  const IC = {
    smartphone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    tablette: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M11 18h2"/>',
    'pc-portable': '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 18.5h18"/>',
    'mini-pc': '<rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 12.5h3M16 12.5h1"/>',
    'ecran-pc': '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16v4"/>',
    tv: '<rect x="2.5" y="5" width="19" height="12" rx="1.5"/><path d="M8 20h8"/>',
    ecouteurs: '<path d="M7 9a2.5 2.5 0 0 1 5 0v4a2.5 2.5 0 0 1-5 0zM8.5 15.5V20M15 9a2.5 2.5 0 0 1 5 0v4a2.5 2.5 0 0 1-5 0zM16.5 15.5V20"/>',
    casque: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
    enceinte: '<rect x="6" y="3" width="12" height="18" rx="3"/><circle cx="12" cy="14" r="3"/><path d="M12 7h.01"/>',
    montre: '<rect x="6.5" y="6.5" width="11" height="11" rx="3"/><path d="M9 6.5 9.5 3h5l.5 3.5M9 17.5l.5 3.5h5l.5-3.5M12 10v2.5l1.5 1"/>',
    console: '<path d="M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.6L14 15h-4l-1 .6A4 4 0 0 1 2 13v-1a4 4 0 0 1 4-4z"/><path d="M7 11v3M5.5 12.5h3M16 12h.01M18 13.5h.01"/>',
    'appareil-photo': '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    'voiture-electrique': '<path d="M4 16v-4l2.5-4.5h11L20 12v4z"/><circle cx="8" cy="16.5" r="1.8"/><circle cx="16" cy="16.5" r="1.8"/><path d="M12.5 9l-1.5 2.5h2L11.5 14"/>',
    'velo-electrique': '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9 8.5 6H7M15 9l1-3h2"/>',
    trottinette: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 18h8M16 18 13 5h3"/>',
    'aspirateur-robot': '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5v3"/>',
    'aspirateur-balai': '<path d="M15 3l-4 14M7 17h8l1.5 3.5h-11z"/><rect x="14" y="5" width="4" height="6" rx="1.5"/>',
    'robot-tondeuse': '<path d="M4 15l2-6h12l2 6z"/><circle cx="7" cy="16.5" r="2"/><circle cx="17" cy="16.5" r="2"/><path d="M3 21h18"/>',
    'carte-graphique': '<rect x="2.5" y="7" width="19" height="10" rx="1.5"/><circle cx="9" cy="12" r="2.5"/><circle cx="16" cy="12" r="2.5"/><path d="M5 17v3"/>',
    processeur: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    ssd: '<rect x="3" y="7" width="18" height="10" rx="1.5"/><path d="M6 10h6M6 13h4M18 12h.01"/>',
    liseuse: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8.5 7h7M8.5 10h7M8.5 13h5"/>',
    drone: '<circle cx="5.5" cy="5.5" r="2.5"/><circle cx="18.5" cy="5.5" r="2.5"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M7.5 7.5l2 2M16.5 7.5l-2 2M7.5 16.5l2-2M16.5 16.5l-2-2"/>',
    videoprojecteur: '<rect x="3" y="8" width="18" height="9" rx="2"/><circle cx="15.5" cy="12.5" r="2.5"/><path d="M6 11h4"/>',
    'routeur-wifi': '<rect x="3" y="13" width="18" height="6" rx="1.5"/><path d="M7 16h.01M10 16h.01M8 9a6 6 0 0 1 8 0M10.5 11a2.5 2.5 0 0 1 3 0"/>'
  };
  const iconeCat = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[id] || IC.smartphone}</svg>`;

  /* ---------- Données (chargées une fois) ---------- */
  const cache = { categories: null, index: null, fiches: {} };
  async function json(chemin, defaut) {
    try { const r = await fetch(chemin, { cache: 'no-cache' }); return r.ok ? await r.json() : defaut; } catch { return defaut; }
  }
  async function categories() {
    if (!cache.categories) cache.categories = await json('data/categories.json', []);
    return cache.categories;
  }
  // prix réellement vu en magasin ces 30 derniers jours (le plus bas) : c'est lui qu'on montre, avant le prix de lancement
  async function prixVus() {
    if (!cache.vus) { const b = await json('data/prix.json', {}), v = {}, limite = Date.now() - 30 * 864e5;
      for (const [id, e] of Object.entries(b)) { const l = (e.obs || []).filter(o => Date.parse(o.date) > limite); if (l.length) v[id] = Math.min(...l.map(o => o.prix)); } cache.vus = v; }
    return cache.vus;
  }
  // « 899 € » : prix du moment ; « 1 419 € au lancement » : prix d'origine d'un modèle qui n'est plus tout neuf
  const textePrix = f => { const p = f.prix ?? f.specs?.prix, s = String(f.sortie ?? f.specs?.sortie ?? ''), d = new Date(); d.setMonth(d.getMonth() - 6);
    return f.vu ? `dès ${euro(f.vu)}` : !p ? '' : f.aVenir ? `${euro(p)} attendu` : s && s >= d.toISOString().slice(0, 7) ? euro(p) : `${euro(p)} au lancement`; };
  const prixDe = f => f.vu ?? (typeof f.specs?.prix === 'number' ? f.specs.prix : null);
  async function index() {
    if (!cache.index) { const [l, vus] = await Promise.all([json('data/catalogue/index.json', []), prixVus()]); for (const p of l) if (vus[p.id]) p.vu = vus[p.id]; cache.index = l; }
    return cache.index;
  }
  async function fichesDe(cat) {
    if (!cache.fiches[cat]) { const [l, vus] = await Promise.all([json(`data/catalogue/${cat}.json`, []), prixVus()]); for (const p of l) if (vus[p.id]) p.vu = vus[p.id]; cache.fiches[cat] = l; }
    return [...cache.fiches[cat], ...Object.values(fichesLabo()).filter(f => f.categorie === cat && !cache.fiches[cat].some(x => x.id === f.id))];
  }
  const catDe = async id => (await categories()).find(c => c.id === id) || null;
  // fiches obtenues en direct par le Labo : gardées dans ce navigateur pour pouvoir les comparer
  const fichesLabo = () => R().memoire.lire('fiches-labo', {});
  function garderFicheLabo(f) {
    const toutes = fichesLabo(); toutes[f.id] = { ...f, aLaDemande: true };
    const cles = Object.keys(toutes); if (cles.length > 40) delete toutes[cles[0]];
    R().memoire.ecrire('fiches-labo', toutes);
  }

  /* ---------- Sélection du comparateur ---------- */
  const lireSelection = () => R().memoire.lire('comparateur', { cat: '', ids: [] });
  const ecrireSelection = s => { R().memoire.ecrire('comparateur', s); majBarre(); };
  async function basculer(cat, id) {
    const s = lireSelection();
    if (s.cat && s.cat !== cat && s.ids.length) {
      const c = await catDe(s.cat), n = await catDe(cat);
      if (!confirm(`Votre comparaison contient des ${c?.nom.toLowerCase() || 'produits'}. On ne peut comparer que des produits de la même catégorie.\n\nLa vider pour comparer des ${n?.nom.toLowerCase() || 'produits'} ?`)) return false;
      s.ids = [];
    }
    s.cat = cat;
    if (s.ids.includes(id)) s.ids = s.ids.filter(x => x !== id);
    else { if (s.ids.length >= MAX()) { R().toast(`${MAX()} produits au maximum dans une comparaison`); return false; } s.ids.push(id); }
    ecrireSelection(s);
    return true;
  }
  async function majBarre() {
    const s = lireSelection();
    let b = document.getElementById('barre-comparer');
    const pageOk = /^#\/(comparateur|produit|labo|tests|$)/.test(location.hash || '#/') || !location.hash;
    if (!s.ids.length || !pageOk) { b?.remove(); document.body.classList.remove('avec-barre-comparer'); return; }
    const toutes = await fichesDe(s.cat), c = await catDe(s.cat);
    const choisis = s.ids.map(id => toutes.find(f => f.id === id)).filter(Boolean);
    if (!b) { b = document.createElement('div'); b.id = 'barre-comparer'; b.className = 'barre-comparer lentille'; document.body.appendChild(b); }
    document.body.classList.add('avec-barre-comparer');
    const { esc } = R();
    b.innerHTML = `<div class="bc-produits">${choisis.map(f => `<span class="bc-puce">${vignette(f, 28)}<span>${esc(court(f.nom))}</span><button type="button" data-retirer="${esc(f.id)}" aria-label="Retirer ${esc(f.nom)}">×</button></span>`).join('')}${Array.from({ length: MAX() - choisis.length }, () => '<span class="bc-puce vide">+</span>').join('')}</div>
      <div class="bc-actions"><span class="bc-cat">${iconeCat(s.cat)}${esc(c?.nom || '')}</span><button type="button" class="bouton discret" data-vider>Vider</button>
      <a class="bouton plein" href="#/comparer/${s.cat}/${s.ids.map(encodeURIComponent).join(',')}" ${choisis.length < 2 ? 'aria-disabled="true" tabindex="-1"' : ''}>Comparer (${choisis.length})</a></div>`;
    b.onclick = e => {
      const r = e.target.closest('[data-retirer]'); if (r) { basculer(s.cat, r.dataset.retirer).then(() => document.querySelectorAll(`[data-cmp="${CSS.escape(r.dataset.retirer)}"]`).forEach(x => x.setAttribute('aria-pressed', 'false'))); }
      if (e.target.closest('[data-vider]')) { ecrireSelection({ cat: '', ids: [] }); document.querySelectorAll('[data-cmp]').forEach(x => x.setAttribute('aria-pressed', 'false')); }
      const a = e.target.closest('a[aria-disabled="true"]'); if (a) { e.preventDefault(); R().toast('Choisissez au moins deux produits'); }
    };
  }

  /* ---------- Petits morceaux ---------- */
  const court = nom => String(nom || '').replace(/\s+\(.*?\)\s*$/, '').slice(0, 34);
  const euro = v => typeof v === 'number' ? `${v.toLocaleString('fr-FR', { maximumFractionDigits: 0 }).replace(/\u202f/g, '\u00a0')}\u00a0€` : '';
  function vignette(f, t = 64) {
    const { esc } = R();
    return f.image ? `<span class="vignette" style="--t:${t}px"><img src="${esc((window.RFphoto || (x => x))(typeof f.image === 'string' ? f.image : f.image.url, 480))}" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async" onerror="this.parentNode.innerHTML='${iconeCat(f.categorie).replace(/"/g, '&quot;')}'"></span>`
      : `<span class="vignette sans" style="--t:${t}px">${iconeCat(f.categorie)}</span>`;
  }
  function valeur(spec, v) {
    if (v === undefined || v === null || v === '') return '<span class="nc">—</span>';
    const { esc } = R();
    if (spec.cle === 'sortie') return esc(moisLisible(String(v)));
    if (spec.type === 'oui') return v === true ? '<span class="oui">Oui</span>' : v === false ? '<span class="non">Non</span>' : esc(v);
    if (spec.type === 'nombre' && typeof v === 'number') return spec.cle === 'prix' ? euro(v) : `${v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}${spec.unite ? (/^[a-z%]/i.test(spec.unite) && spec.unite.length < 4 ? ' ' : ' ') + esc(spec.unite) : ''}`;
    return esc(v);
  }
  const barreNote = n => n === null || n === undefined ? '<span class="nc">—</span>' : `<span class="barre-note" style="--v:${n}"><i></i><b>${String(n).replace('.', ',')}</b></span>`;
  const moisLisible = v => /^\d{4}-\d{2}/.test(v) ? new Date(`${v.slice(0, 7)}-15`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : String(v);
  // prix et date : confirmés par au moins deux sites, sinon on le dit
  const doute = (f, cle) => !f.confirme ? '' : f.confirme[cle] ? ` <small class="sur" title="Même valeur sur ${R().esc(f.confirme[cle].join(', '))}">confirmé</small>` : ' <small class="doute" title="Un seul site le dit, ou les sites ne sont pas d’accord">à confirmer</small>';
  const sourcePrix = f => f.prixSource?.url ? ` <small class="sur"><a href="${R().esc(R().lienSur(f.prixSource.url))}" target="_blank" rel="noopener noreferrer">source : ${R().esc(f.prixSource.nom)}</a></small>` : '';
  const confiance = f => { if (!f.confiance) return ''; const t = f.trouvees ?? Object.keys(f.specs || {}).length, n = f.attendues;
    return `<span class="confiance ${f.confiance === 'élevée' ? 'haute' : f.confiance === 'faible' ? 'basse' : ''}" title="Caractéristiques trouvées dans les sources${f.manquants?.length ? `. Introuvables : ${R().esc(f.manquants.join(', '))}` : ''}">${n && t < n ? `${t} infos sur ${n}` : f.confiance === 'élevée' ? 'Fiche complète' : `${t} infos trouvées`}</span>`; };
  const boutonComparer = (f, s = lireSelection()) => `<button type="button" class="bouton-comparer" data-cmp="${R().esc(f.id)}" data-cat="${f.categorie}" aria-pressed="${s.cat === f.categorie && s.ids.includes(f.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M16 4v16M4 8h8M12 16h8"/></svg><span>Comparer</span></button>`;
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-cmp][data-cat]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (await basculer(b.dataset.cat, b.dataset.cmp)) {
      const s = lireSelection();
      document.querySelectorAll('[data-cmp]').forEach(x => x.setAttribute('aria-pressed', String(s.cat === x.dataset.cat && s.ids.includes(x.dataset.cmp))));
    }
  });
  // « Meilleur » veut dire meilleur aujourd'hui : un produit sorti depuis moins de 20 mois (à défaut, les autres)
  const recents = l => { const d = new Date(), a = new Date(d.getFullYear(), d.getMonth() - 20, 1).toISOString().slice(0, 7), z = d.toISOString().slice(0, 7);
    const bons = l.filter(p => p.note !== null && !p.aVenir && p.confiance !== 'faible').sort((x, y) => y.note - x.note), r = bons.filter(p => { const s = String(p.sortie || ''); return s && (s.length === 4 ? s >= a.slice(0, 4) && s <= z : s >= a && s <= z); }); return [...r, ...bons.filter(p => !r.includes(p))]; };
  function carteProduit(f) {
    const { esc, note } = R();
    return `<article class="carte-produit"><a class="cp-lien" href="#/produit/${f.categorie}/${encodeURIComponent(f.id)}">${vignette(f, 84)}<div class="cp-texte"><h3>${esc(f.nom)}</h3><div class="cp-meta">${f.gamme ? `<span>${esc(f.gamme)}</span>` : ''}${textePrix(f) ? `<span>${textePrix(f)}</span>` : ''}${f.sortie || f.specs?.sortie ? `<span>${esc(String(f.sortie || f.specs.sortie).slice(0, 4))}</span>` : ''}</div></div>${note(f.note, 46) || `<span class="note-vide">${f.aVenir ? 'Bientôt' : 'Note à venir'}</span>`}</a><div class="x-cp-actions">${boutonComparer(f)}${window.RFExtras ? window.RFExtras.boutonSuivre(f.nom, f.categorie, f.id) : ''}</div></article>`;
  }

  // La photo d'un rayon : un produit récent et bien noté de la catégorie, une autre chaque jour. Rien à tenir à jour : elle suit le catalogue.
  function photoRayon(cat, idx) {
    const mois = new Date().toISOString().slice(0, 7), l = idx.filter(p => p.categorie === cat && p.image && !p.aVenir && !(cat === 'casque' && /quest|vision pro|\bvr\b/i.test(p.nom)));
    l.sort((a, b) => String(b.sortie <= mois ? b.sortie : '').localeCompare(String(a.sortie <= mois ? a.sortie : ''))); const n = Math.min(5, l.length); if (!n) return '';
    const p = l.slice(0, n)[Math.floor(Date.now() / 864e5) % n]; return R().imgPhoto(p.image, 640, `loading="lazy" decoding="async" title="${R().esc(p.nom)}"`);
  }

  /* ---------- #/comparateur : les catégories ---------- */
  async function pageComparateur(param) {
    const { main, esc } = R();
    const [cat] = String(param || '').split('/');
    if (cat) return pageCategorie(cat);
    document.title = 'Comparateur — Radar Futur';
    main.innerHTML = `<div class="page-comparateur"><header class="tete-page hero-comparateur"><h1>Comparateur</h1><p>Choisissez une catégorie, cochez jusqu’à ${MAX()} produits et comparez leurs caractéristiques côte à côte. Les fiches sont construites à partir des fiches techniques et des tests de la presse.</p>
      <form class="recherche-produit lentille" id="rp-form" role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="rp-champ" type="search" placeholder="Pixel 11, LG C5, Kia EV3…" autocomplete="off" aria-label="Chercher un produit"><div class="rp-suggestions" id="rp-sugg" role="listbox"></div></form></header>
      <div class="grille-categories" id="grille-cat">${'<div class="squelette tuile-cat"></div>'.repeat(12)}</div>
      <section class="section"><div class="tete-section"><h2>Les mieux notés en ce moment</h2></div><div class="rangee" id="top-produits"></div></section></div>`;
    const [cats, idx] = await Promise.all([categories(), index()]);
    const familles = [...new Set(cats.map(c => c.famille))];
    document.getElementById('grille-cat').innerHTML = familles.map(fam => `<div class="famille" style="--n:${cats.filter(c => c.famille === fam).length}"><h2>${esc(fam)}</h2><div class="tuiles">${cats.filter(c => c.famille === fam).map(c => {
      const n = idx.filter(p => p.categorie === c.id).length;
      return `<a class="tuile-cat" data-fam="${esc(c.famille)}" href="#/comparateur/${c.id}">${photoRayon(c.id, idx) || iconeCat(c.id)}<span class="tc-nom">${esc(c.nom)}</span><span class="tc-n">${n ? `${n} produit${n > 1 ? 's' : ''}` : 'Bientôt'}</span></a>`;
    }).join('')}</div></div>`).join('') || '<p class="vide">Le catalogue se remplit : revenez dans quelques heures.</p>';
    const top = recents(idx).slice(0, 14);
    document.getElementById('top-produits').innerHTML = top.map(carteProduit).join('') || '<p class="vide">Les premières fiches arrivent.</p>';
    brancherRecherche(document.getElementById('rp-champ'), document.getElementById('rp-sugg'), idx, cats);
    majBarre();
  }
  function brancherRecherche(champ, zone, idx, cats, cat = '') {
    const { esc, norm } = R();
    const montrer = () => {
      const q = norm(champ.value).trim(); if (q.length < 2) { zone.innerHTML = ''; zone.hidden = true; return; }
      const mots = q.split(/\s+/);
      const res = idx.filter(p => (!cat || p.categorie === cat) && mots.every(m => norm(`${p.nom} ${p.marque}`).includes(m))).slice(0, 7);
      zone.hidden = false;
      zone.innerHTML = res.map(p => `<a role="option" href="#/produit/${p.categorie}/${encodeURIComponent(p.id)}">${vignette(p, 32)}<span>${esc(p.nom)}<small>${esc(cats.find(c => c.id === p.categorie)?.singulier || '')}</small></span>${p.note !== null ? `<b>${String(p.note).replace('.', ',')}</b>` : ''}</a>`).join('')
        + `<a role="option" class="rp-ia" href="#/labo/noter/${encodeURIComponent(champ.value.trim())}">${R().ORBE(22)}<span>Analyser « ${esc(champ.value.trim())} » avec l’IA<small>Recherche sur Internet, environ 20 secondes</small></span></a>`;
    };
    champ.addEventListener('input', montrer);
    champ.addEventListener('focus', montrer);
    champ.form?.addEventListener('submit', e => { e.preventDefault(); const premier = zone.querySelector('a'); if (premier) location.hash = premier.getAttribute('href'); });
    document.addEventListener('click', e => { if (!champ.form?.contains(e.target)) zone.hidden = true; });
  }

  /* ---------- #/comparateur/<cat> : liste filtrable ---------- */
  async function pageCategorie(catId) {
    const { main, esc } = R();
    const c = await catDe(catId);
    if (!c) { location.hash = '#/comparateur'; return; }
    document.title = `${c.nom} : comparateur — Radar Futur`;
    const etatF = R().memoire.lire(`filtres2-${catId}`, { tri: 'moment', gamme: '', marque: '', prixMax: '' });
    main.innerHTML = `<div class="page-categorie"><nav class="fil" aria-label="Fil d’Ariane"><a href="#/comparateur">Comparateur</a><span>${esc(c.nom)}</span></nav>
      <header class="tete-cat" data-fam="${esc(c.famille)}">${iconeCat(c.id)}<div><h1>${esc(c.nom)}</h1><p id="cat-resume">Chargement des fiches…</p></div></header>
      <div class="barre-filtres-produits lentille" id="filtres">
        <label><span>Trier</span><select data-f="tri"><option value="moment">Meilleurs du moment</option><option value="note">Mieux notés</option><option value="prix">Prix croissant</option><option value="prix-desc">Prix décroissant</option><option value="recent">Plus récents</option><option value="nom">Nom</option></select></label>
        <label><span>Gamme</span><select data-f="gamme"><option value="">Toutes</option><option>entrée de gamme</option><option>milieu de gamme</option><option>haut de gamme</option></select></label>
        <label><span>Marque</span><select data-f="marque" id="f-marque"><option value="">Toutes</option></select></label>
        <label><span>Budget max</span><select data-f="prixMax"><option value="">Sans limite</option>${[150, 300, 500, 800, 1200, 2000, 3500, 50000].map(v => `<option value="${v}">${v === 50000 ? '50 000 €' : euro(v)}</option>`).join('')}</select></label>
        <div class="champ-filtre"><input type="search" id="f-texte" placeholder="Filtrer par nom" aria-label="Filtrer par nom"></div>
      </div>
      <div class="liste-produits" id="liste-produits">${'<div class="squelette carte-produit"></div>'.repeat(6)}</div>
      <aside class="ajout-ia lentille"><div>${R().ORBE(36)}<p><b>Un modèle manque ?</b> L’IA le cherche sur Internet et crée sa fiche en direct.</p></div><form id="ajout-form"><input id="ajout-champ" placeholder="Nom exact du ${esc(c.singulier)}" aria-label="Nom du produit à ajouter"><button class="bouton plein">Analyser</button></form></aside></div>`;
    const fiches = await fichesDe(catId);
    const marques = [...new Set(fiches.map(f => f.marque).filter(Boolean))].sort();
    document.getElementById('f-marque').innerHTML += marques.map(m => `<option>${esc(m)}</option>`).join('');
    const filtres = document.getElementById('filtres');
    filtres.querySelectorAll('[data-f]').forEach(s => { s.value = etatF[s.dataset.f] || ''; });
    const dessiner = () => {
      const t = R().norm(document.getElementById('f-texte').value);
      let l = fiches.filter(f => (!etatF.gamme || f.gamme === etatF.gamme) && (!etatF.marque || f.marque === etatF.marque) && (!etatF.prixMax || (prixDe(f) !== null && prixDe(f) <= +etatF.prixMax)) && (!t || R().norm(f.nom).includes(t)));
      const prix = prixDe;
      const tris = { note: (a, b) => (b.note ?? -1) - (a.note ?? -1), prix: (a, b) => (prix(a) ?? 1e9) - (prix(b) ?? 1e9), 'prix-desc': (a, b) => (prix(b) ?? -1) - (prix(a) ?? -1), recent: (a, b) => String(b.specs?.sortie || '').localeCompare(String(a.specs?.sortie || '')), nom: (a, b) => a.nom.localeCompare(b.nom) };
      if (etatF.tri && etatF.tri !== 'moment') l.sort(tris[etatF.tri] || tris.note); else { const r = recents(l.map(f => f.sortie !== undefined ? f : Object.assign(f, { sortie: f.specs?.sortie || '' }))); l = [...r, ...l.filter(f => !r.includes(f))]; }
      document.getElementById('cat-resume').textContent = `${l.length} produit${l.length > 1 ? 's' : ''}${l.length !== fiches.length ? ` sur ${fiches.length}` : ''} · cochez « Comparer » sur ${MAX() > 3 ? '2 à 4' : '2 ou 3'} produits`;
      document.getElementById('liste-produits').innerHTML = l.map(carteProduit).join('') || `<p class="vide">${fiches.length ? 'Aucun produit ne correspond à ces filtres.' : 'Les fiches de cette catégorie sont en cours de création par le robot : revenez bientôt, ou analysez un modèle ci-dessous.'}</p>`;
    };
    filtres.addEventListener('change', e => { const s = e.target.closest('[data-f]'); if (!s) return; etatF[s.dataset.f] = s.value; R().memoire.ecrire(`filtres2-${catId}`, etatF); dessiner(); });
    document.getElementById('f-texte').addEventListener('input', dessiner);
    document.getElementById('ajout-form').onsubmit = e => { e.preventDefault(); const v = document.getElementById('ajout-champ').value.trim(); if (v) analyser(v, catId, document.querySelector('.ajout-ia')); };
    dessiner(); majBarre();
  }

  /* ---------- Analyse en direct par l'IA (produit absent du catalogue) ---------- */
  async function analyser(nom, catId, zoneApres, { allerALaFiche = true } = {}) {
    const { esc, etapesIA, animerEtapes, appelIA } = R();
    let zone = document.getElementById('analyse-ia');
    if (!zone) { zone = document.createElement('div'); zone.id = 'analyse-ia'; zone.className = 'analyse-ia'; zoneApres.after(zone); }
    // un modèle qui n'existe pas : rien à chercher, on le dit et on montre le dernier
    const faux = inexistant(nom, await index()); if (faux) { pageInexistante(nomPropre(nom.toLowerCase()), faux, zone); return null; }
    zone.innerHTML = `<div class="labo-carte">${etapesIA([`Recherche de « ${nom} » : fiches techniques, Wikipédia, tests de la presse`, 'Lecture des caractéristiques', 'Notation critère par critère', 'Création de la fiche'])}</div>`;
    zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const minuterie = animerEtapes(zone, 4500);
    document.body.classList.add('ia-reflechit');
    try {
      const r = await appelIA('fiche', { produit: nom, categorie: catId || undefined });
      if (!r?.fiche) throw new Error('L’IA n’a pas pu créer cette fiche.');
      if (!r.depuisCatalogue) garderFicheLabo(r.fiche);
      R().memoire.ecrire('labo', [{ type: 'fiche', titre: r.fiche.nom, cat: r.fiche.categorie, id: r.fiche.id, quand: Date.now() }, ...R().memoire.lire('labo', []).filter(x => x.id !== r.fiche.id)].slice(0, 12));
      if (allerALaFiche) { location.hash = `#/produit/${r.fiche.categorie}/${encodeURIComponent(r.fiche.id)}`; zone.remove(); }
      return r.fiche;
    } catch (e) { zone.innerHTML = `<div class="erreur">${esc(e.message)}</div>`; return null; }
    finally { R().arreterEtapes(minuterie); document.body.classList.remove('ia-reflechit'); }
  }

  /* ---------- Pas encore sorti, ou qui n'existe pas ---------- */
  const NUMEROTES = ['smartphone', 'tablette', 'montre', 'ecouteurs'];
  const numero = n => { n = String(n).trim().replace(/^[ld]['’]/i, ''); const m = n.match(/^(.*?[a-z])[\s-]?(\d{1,2})\b/i); return m ? { famille: R().norm(m[1]).replace(/-/g, ' ').trim(), n: +m[2], suite: R().norm(n.slice(m[0].length)).replace(/-/g, ' ').trim() } : null; };
  // « Galaxy S28 Ultra » quand le dernier sorti est le S26 : deux générations d'avance, donc personne n'en sait rien. Renvoie le vrai dernier modèle.
  function inexistant(nom, idx) {
    const k = numero(String(nom).trim()); if (!k) return null;
    const freres = idx.filter(p => NUMEROTES.includes(p.categorie)).map(p => ({ p, k: numero(p.nom) })).filter(x => x.k && (x.k.famille === k.famille || x.k.famille.endsWith(' ' + k.famille) && (k.famille.length > 1 || k.suite)));
    const sortis = freres.filter(x => !x.p.aVenir && x.p.sortie); if (!sortis.length || freres.some(x => x.k.n === k.n && x.p.sortie)) return null;
    const max = Math.max(...sortis.map(x => x.k.n)); if (k.n <= max + 1) return null;
    // le plus récent se juge à la date (le Galaxy A73 est plus vieux que le A57), puis au même suffixe
    const d = Math.max(...sortis.map(x => Date.parse(x.p.sortie.slice(0, 7)) || 0)), recentsF = sortis.filter(x => Date.parse(x.p.sortie.slice(0, 7)) > d - 200 * 864e5), g = Math.max(...recentsF.map(x => x.k.n)), derniers = sortis.filter(x => x.k.n === g).sort((a, b) => (b.k.suite === k.suite) - (a.k.suite === k.suite) || (b.p.prix || 0) - (a.p.prix || 0)); return derniers[0]?.p || null;
  }
  // le modèle d'avant, pour montrer ce qui changerait : même famille, même suffixe, une à trois générations plus tôt
  function modeleAvant(f, fiches) {
    const k = numero(f.nom); if (!k) return null;
    return fiches.filter(x => !x.aVenir && x.id !== f.id).map(x => ({ x, k: numero(x.nom) })).filter(y => y.k && y.k.suite === k.suite && (y.k.famille === k.famille || y.k.famille.endsWith(' ' + k.famille) || k.famille.endsWith(' ' + y.k.famille)) && y.k.n < k.n && y.k.n >= k.n - 3).sort((a, b) => b.k.n - a.k.n)[0]?.x || null;
  }
  const dansCombien = sortie => { const m = String(sortie || '').match(/^(\d{4})-(\d\d)$/); if (!m) return ''; const d = new Date(), n = (+m[1] - d.getFullYear()) * 12 + +m[2] - 1 - d.getMonth(); return n < 0 ? '' : !n ? 'ce mois-ci' : n === 1 ? 'le mois prochain' : `dans ${n} mois`; };
  const article = nom => /^(i(phone|pad|mac)|[aeiouyéè])/i.test(nom) && !/^(one|ui)/i.test(nom) ? `l’${nom}` : `le ${nom}`, sansMarque = nom => court(nom).replace(/^(Samsung|Apple|Google|Xiaomi) /, '');
  // « 48 MP » et « 48 Mpx », « FHD+ » et « FHD+ (1080p) » : la même chose écrite autrement
  const pareil = (a, b) => { const [x, y] = [a, b].map(t => R().norm(String(t)).replace(/\bmp\b/g, 'mpx').replace(/[^a-z0-9.,+]+/g, ' ').trim()); return x === y || typeof a === 'string' && typeof b === 'string' && Math.min(x.length, y.length) > 2 && (x.includes(y) || y.includes(x)); };
  const majuscule = t => t.charAt(0).toUpperCase() + t.slice(1);
  const nomPropre = id => String(id).replace(/-/g, ' ').replace(/\b[a-z]\d+\b/g, m => m.toUpperCase()).replace(/\b[a-z]/g, m => m.toUpperCase()).replace(/\bIphone\b/g, 'iPhone').replace(/\bIpad\b/g, 'iPad');
  function pageInexistante(nom, dernier, zone = R().main) {
    const { esc } = R();
    zone.innerHTML = `<section class="av-rien"><h1>${esc(majuscule(article(court(nom))))} n’existe pas</h1>
      <a class="av-dernier lentille" href="#/produit/${dernier.categorie}/${encodeURIComponent(dernier.id)}">${vignette(dernier, 132)}<span><small>Le plus récent</small><b>${esc(dernier.nom)}</b><em>${[moisLisible(dernier.sortie), textePrix(dernier)].filter(Boolean).map(esc).join(' · ')}</em></span></a></section>`;
  }
  // les articles du site qui parlent de ce modèle précis
  function articlesSur(f) {
    const { etat, norm } = R(), nom = norm(f.nom).replace(new RegExp('^' + norm(f.marque || '').replace(/[^a-z0-9 ]/g, '.') + ' '), ''), re = new RegExp(`(^|[^a-z0-9])${nom.replace(/[^a-z0-9]+/g, '[^a-z0-9]*')}(?![a-z0-9]|[^a-z0-9]?(ultra|plus|pro|max|fe|mini|lite)\\b)`);
    return nom.length > 2 ? etat.articles.filter(a => re.test(norm(a.titre))).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 6) : [];
  }
  function pageAVenir(f, c, fiches, idx) {
    const { main, esc, lienArticle, dateRelative, imgPhoto } = R(), avant = modeleAvant(f, fiches), rumeur = f.officiel === false, annonce = f.officiel === true, quand = dansCombien(f.specs?.sortie);
    document.title = `${f.nom} : ${rumeur ? 'les rumeurs' : 'ce qu’on en sait'} — Radar Futur`;
    const infos = c.specs.filter(s => !['prix', 'sortie'].includes(s.cle) && f.specs?.[s.cle] !== undefined && f.specs[s.cle] !== null && f.specs[s.cle] !== '').map(s => {
      const v = f.specs[s.cle], w = avant?.specs?.[s.cle], nb = typeof v === 'number' && typeof w === 'number', egal = w !== undefined && w !== null && pareil(v, w);
      return { s, v, w, egal, change: w !== undefined && w !== null && !egal, sens: nb && !egal && s.sens ? ((v > w) === (s.sens === 'haut') ? 'mieux' : 'moins') : '' }; });
    const tri = [...infos.filter(x => x.change), ...infos.filter(x => !x.change && !x.egal), ...infos.filter(x => x.egal)], l = articlesSur(f), photo = typeof f.image === 'string' ? f.image : f.image?.url;
    const autres = recents(idx.filter(p => p.categorie === f.categorie && p.id !== avant?.id && (p.gamme === f.gamme || !f.gamme))).slice(0, 6);
    main.innerHTML = `<article class="page-avenir${photo ? '' : ' sans-photo'}">
      <nav class="fil" aria-label="Fil d’Ariane"><a href="#/comparateur">Comparateur</a><a href="#/comparateur/${f.categorie}">${esc(c.nom)}</a><span>${esc(court(f.nom))}</span></nav>
      <header class="av-tete lentille">${photo ? `<div class="av-photo">${imgPhoto(photo, 1000, 'decoding="async"')}</div>` : `<div class="av-photo vide-photo">${iconeCat(f.categorie)}</div>`}
        <div class="av-texte"><p class="surtitre"><span class="av-etat ${annonce ? 'annonce' : 'rumeur'}">${rumeur ? 'Rumeur' : annonce ? 'Annoncé' : 'Pas encore sorti'}</span></p><h1>${esc(f.nom)}</h1>
          <dl class="av-reperes"><div><dt>Sortie</dt><dd>${f.specs?.sortie ? esc(majuscule(moisLisible(f.specs.sortie))) : 'Inconnue'}</dd>${quand ? `<dd class="petit">${quand}</dd>` : ''}</div>${f.specs?.prix ? `<div><dt>Prix attendu</dt><dd>${euro(f.specs.prix)}</dd>${avant?.specs?.prix ? `<dd class="petit">${euro(avant.specs.prix)} pour ${esc(article(sansMarque(avant.nom)))}</dd>` : ''}</div>` : ''}</dl>
          <div class="av-actions">${window.RFExtras ? window.RFExtras.boutonSuivre(f.nom, f.categorie, f.id) : ''}${avant ? `<a class="bouton" href="#/produit/${avant.categorie}/${encodeURIComponent(avant.id)}">Voir ${esc(article(sansMarque(avant.nom)))}</a>` : ''}<button type="button" class="bouton discret" id="pp-partager">Partager</button></div></div></header>
      ${tri.length ? `<section class="section"><div class="tete-section"><h2>${annonce ? 'Ce qu’on en sait' : 'Ce qui se dit'}</h2></div><ul class="av-infos">${tri.slice(0, 12).map(x => `<li class="${x.sens}"><small>${esc(x.s.nom)}</small><b>${valeur(x.s, x.v)}</b>${x.change ? `<span>${x.sens ? `<i aria-hidden="true"></i>` : ''}Avant : ${valeur(x.s, x.w)}</span>` : x.egal ? '<span>Inchangé</span>' : ''}</li>`).join('')}</ul></section>` : f.resume ? `<section class="pp-bloc"><p class="pp-resume" style="margin:0">${esc(f.resume)}</p></section>` : ''}
      ${l.length ? `<section class="section"><div class="tete-section"><h2>Les dernières nouvelles</h2></div><ul class="av-actus">${l.map(a => `<li><a class="lentille" href="${lienArticle(a)}">${a.image?.url || typeof a.image === 'string' ? imgPhoto(a.image?.url || a.image, 320, 'loading="lazy" decoding="async"') : ''}<span><b>${esc(a.titre)}</b><small>${dateRelative(a.date)}</small></span></a></li>`).join('')}</ul></section>` : ''}
      ${autres.length ? `<section class="section"><div class="tete-section"><h2>Déjà en vente</h2><a class="lien-fleche" href="#/comparateur/${f.categorie}">Tous les ${esc(c.nom.toLowerCase())}</a></div><div class="rangee">${autres.map(carteProduit).join('')}</div></section>` : ''}
      ${f.sources?.length ? `<details class="pp-bloc sources-produit av-sources"><summary>${R().pluriel(f.sources.length, 'source')}</summary><ul>${f.sources.map(s => `<li><a href="${esc(R().lienSur(s.url))}" target="_blank" rel="noopener">${esc(String(s.nom || '').replace(/^www\./, ''))}</a>${s.titre ? ` : ${esc(s.titre)}` : ''}</li>`).join('')}</ul>${f.image?.credit ? `<p class="avertissement">Photo : ${esc(f.image.credit)}.</p>` : ''}</details>` : ''}
    </article>`;
    // une photo en hauteur se montre en entier, sur elle-même en flou
    const im = main.querySelector('.av-photo img'), cadrer = () => { if (im.naturalWidth && im.naturalWidth / im.naturalHeight < 1.2) { const z = im.parentNode; z.classList.add('entiere'); z.style.setProperty('--photo', `url("${im.currentSrc || im.src}")`); } };
    if (im) { if (im.complete) cadrer(); im.addEventListener('load', cadrer); }
    document.getElementById('pp-partager').onclick = () => R().partagerLien(f.nom, location.href);
    majBarre();
  }

  /* ---------- #/produit/<cat>/<id> : fiche complète ---------- */
  async function pageProduit(param) {
    const { main, esc, note, texteIA } = R();
    const [catId, ...reste] = String(param || '').split('/');
    let id = reste.join('/'); try { id = decodeURIComponent(id); } catch { /* garde tel quel */ }
    const [c, fiches, idx] = await Promise.all([catDe(catId), fichesDe(catId), index()]);
    const f = fiches.find(x => x.id === id);
    const faux = (!f || f.aVenir && !f.specs?.sortie) && inexistant(f?.nom || nomPropre(id), idx);
    if (faux) { const nom = f?.nom || nomPropre(id); document.title = `${nom} — Radar Futur`; pageInexistante(nom, faux); majBarre(); return; }
    if (c && f?.aVenir) { pageAVenir(f, c, fiches, idx); return; }
    if (!c || !f) { main.innerHTML = `<div class="page-simple"><h1>Fiche introuvable</h1><p>Ce produit n’est pas (encore) dans le catalogue.</p><p><a class="bouton plein" href="#/labo/noter/${encodeURIComponent(id.replace(/-/g, ' '))}">L’analyser avec l’IA</a></p></div>`; return; }
    document.title = `${f.nom} : fiche, note et caractéristiques — Radar Futur`;
    const groupes = [...new Set(c.specs.map(s => s.groupe))];
    const an = s => { const m = String(s || '').match(/^(\d{4})(?:-(\d\d))?/); return m ? +m[1] + (+(m[2] || 6) - 1) / 12 : null; }, anF = an(f.specs?.sortie);
    // le bon rival : même gamme, sorti à la même époque (un modèle d'il y a trois ans n'est pas un concurrent)
    const sim = idx.filter(p => p.categorie === catId && p.id !== f.id && p.note !== null && !p.aVenir)
      .map(p => [(p.gamme === f.gamme ? 0 : 1) + (anF && an(p.sortie) ? Math.min(3, Math.abs(an(p.sortie) - anF)) * .9 : 1) - (p.note || 0) * .04 + (f.specs?.prix && p.prix ? Math.abs(Math.log(p.prix / f.specs.prix)) : .8), p]).sort((a, b) => a[0] - b[0]).slice(0, 6).map(x => x[1]);
    main.innerHTML = `<article class="page-produit">
      <nav class="fil" aria-label="Fil d’Ariane"><a href="#/comparateur">Comparateur</a><a href="#/comparateur/${catId}">${esc(c.nom)}</a><span>${esc(court(f.nom))}</span></nav>
      <header class="pp-tete lentille">${vignette(f, 168)}<div class="pp-titre"><p class="surtitre"><span class="rub">${esc(c.singulier)}</span>${f.gamme ? `<span class="marque">${esc(f.gamme)}</span>` : ''}${f.aLaDemande ? '<span class="marque">Analysé à la demande</span>' : ''}</p>
        <h1>${esc(f.nom)}</h1>${f.resume ? `<p class="pp-resume">${esc(f.resume)}</p>` : ''}
        <div class="pp-chiffres">${f.specs?.prix ? `<span><b>${euro(f.specs.prix)}</b> au lancement${sourcePrix(f) || doute(f, 'prix')}</span>` : ''}${f.specs?.sortie ? `<span>Sorti en <b>${esc(moisLisible(f.specs.sortie))}</b>${doute(f, 'sortie')}</span>` : ''}${confiance(f)}</div>
        <div class="pp-actions">${boutonComparer(f)}${window.RFExtras ? window.RFExtras.boutonSuivre(f.nom, catId, f.id) : ''}<a class="bouton pp-rival" href="#/comparer/${catId}/${encodeURIComponent(f.id)}${sim[0] ? ',' + encodeURIComponent(sim[0].id) : ''}">Comparer avec ${sim[0] ? esc(court(sim[0].nom)) : 'un autre'}</a><button type="button" class="bouton discret" id="pp-partager">Partager</button></div></div>
        <div class="pp-note">${note(f.note, 92) || `<span class="note-vide">${f.aVenir ? 'Pas encore sorti' : 'Note à venir'}</span>`}<small>${f.moyennePresse !== null && f.moyennePresse !== undefined ? `Presse ${String(f.moyennePresse).replace('.', ',')} · IA ${f.noteCriteres !== null && f.noteCriteres !== undefined ? String(f.noteCriteres).replace('.', ',') : '—'}` : 'Note de l’IA'}</small></div></header>
      <div id="x-achat"></div>
      <div id="x-prix"></div>
      <div class="pp-grille">
        <section class="pp-bloc"><h2>Notes par critère</h2><ul class="notes-criteres">${c.criteres.filter(k => f.notes?.[k.cle] != null).map(k => `<li><span>${esc(k.nom)}</span>${barreNote(f.notes[k.cle])}</li>`).join('') || '<li class="nc">Pas encore assez de tests pour noter ce produit.</li>'}</ul>
          ${f.notesPresse?.length ? `<h3>Ce qu’en dit la presse</h3><ul class="notes-presse">${f.notesPresse.map(n => `<li><b>${esc(n.media)}</b><span>${esc(n.note)}</span></li>`).join('')}</ul>` : ''}</section>
        <section class="pp-bloc"><h2>En bref</h2>${f.pourQui ? `<p class="pour-qui"><b>Pour qui ?</b> ${esc(f.pourQui)}</p>` : ''}
          <div class="forts-faibles"><div><h3>Points forts</h3><ul>${(f.pointsForts || []).map(x => `<li>${esc(x)}</li>`).join('') || '<li class="nc">Non précisés</li>'}</ul></div><div><h3>Points faibles</h3><ul>${(f.pointsFaibles || []).map(x => `<li>${esc(x)}</li>`).join('') || '<li class="nc">Non précisés</li>'}</ul></div></div>
          ${f.verdict ? `<div class="verdict-court">${texteIA(f.verdict)}</div>` : ''}</section>
      </div>
      <section class="pp-bloc"><h2>Fiche technique</h2><div class="fiche-technique">${groupes.map(g => {
        const lignes = c.specs.filter(s => s.groupe === g && s.cle !== 'prix' && s.cle !== 'sortie' && f.specs?.[s.cle] !== undefined && f.specs[s.cle] !== null && f.specs[s.cle] !== '');
        if (!lignes.length) return '';
        return `<div class="ft-groupe"><h3>${esc(g)}</h3><dl>${lignes.map(s => `<div><dt>${esc(s.nom)}</dt><dd>${valeur(s, f.specs?.[s.cle])}</dd></div>`).join('')}</dl></div>`;
      }).join('')}</div>${f.manquants?.length ? `<p class="avertissement">Pas encore trouvé dans les sources : ${esc(f.manquants.map(m => c.specs.find(s => s.cle === m || s.nom === m)?.nom || m).filter((m, i, l) => l.indexOf(m) === i).join(', ').toLowerCase())}.</p>` : ''}</section>
      ${sim.length ? `<section class="section"><div class="tete-section"><h2>À comparer avec</h2><a class="lien-fleche" href="#/comparateur/${catId}">Tous les ${esc(c.nom.toLowerCase())}</a></div><div class="rangee">${sim.map(carteProduit).join('')}</div></section>` : ''}
      <section class="pp-bloc sources-produit"><h2>Sources</h2><ul>${(f.sources || []).map(s => `<li><a href="${esc(R().lienSur(s.url))}" target="_blank" rel="noopener">${esc(String(s.nom || '').replace(/^www\./, ''))}</a>${s.titre ? ` : ${esc(s.titre)}` : ''}</li>`).join('') || '<li>Aucune source</li>'}</ul>
        <p class="avertissement">Fiche établie par l’IA à partir des sources ci-dessus${f.majLe ? `, mise à jour ${R().dateRelative(f.majLe).replace(/^(?=\d)/, 'le ')}` : ''}. Le produit n’a pas été eu en main par Radar Futur. ${f.image?.credit ? `Photo : ${esc(f.image.credit)}.` : ''}</p></section>
    </article>`;
    document.getElementById('pp-partager').onclick = () => R().partagerLien(f.nom, location.href);
    window.RFExtras?.blocPrix(document.getElementById('x-prix'), f);
    window.RFAchat?.brancher(document.getElementById('x-achat'), f, c, fiches);
    majBarre();
  }

  /* ---------- #/comparer/<cat>/<ids> : tableau comparatif ---------- */
  async function pageComparer(param) {
    const { main, esc, note } = R();
    const [catId, liste = ''] = String(param || '').split('/');
    let ids = liste.split(',').map(x => { try { return decodeURIComponent(x); } catch { return x; } }).filter(Boolean);
    const [c, fiches, idx] = await Promise.all([catDe(catId), fichesDe(catId), index()]);
    if (!c) { location.hash = '#/comparateur'; return; }
    ids = [...new Set(ids)].slice(0, 6);
    const choisis = ids.map(id => fiches.find(f => f.id === id)).filter(Boolean);
    ecrireSelection({ cat: catId, ids: choisis.map(f => f.id).slice(0, MAX()) });
    document.title = `${choisis.map(f => court(f.nom)).join(' vs ') || 'Comparaison'} — Radar Futur`;
    const memeVal = (s, vals) => vals.every(v => JSON.stringify(v ?? null) === JSON.stringify(vals[0] ?? null));
    const meilleurs = (s, vals) => {
      if (!s.sens || vals.filter(v => typeof v === 'number').length < 2) return [];
      const nums = vals.filter(v => typeof v === 'number'), cible = s.sens === 'haut' ? Math.max(...nums) : Math.min(...nums);
      return nums.every(v => v === cible) ? [] : vals.map((v, i) => v === cible ? i : -1).filter(i => i >= 0);
    };
    const ligne = (titre, cellules, classe = '', egal = false) => `<tr class="${classe}${egal ? ' egal' : ''}"><th scope="row">${titre}</th>${cellules.join('')}${choisis.length < MAX() ? '<td class="vide-col"></td>' : ''}</tr>`;
    const groupes = [...new Set(c.specs.map(s => s.groupe))];
    const corpsTableau = () => {
      let h = ligne('Note globale', choisis.map(f => `<td class="${choisis.length > 1 && f.note !== null && f.note === Math.max(...choisis.map(x => x.note ?? -1)) ? 'meilleur' : ''}">${note(f.note, 44) || '<span class="nc">—</span>'}</td>`), 'ligne-note');
      h += ligne('Prix de lancement', choisis.map(f => { const v = f.specs?.prix; const b = meilleurs({ sens: 'bas' }, choisis.map(x => x.specs?.prix)); return `<td class="${b.includes(choisis.indexOf(f)) ? 'meilleur' : ''}">${valeur({ cle: 'prix', type: 'nombre' }, v)}</td>`; }), 'ligne-prix');
      h += `<tr class="groupe"><th colspan="${choisis.length + 2}">Notes par critère</th></tr>`;
      for (const k of c.criteres) {
        const vals = choisis.map(f => f.notes?.[k.cle] ?? null); const b = meilleurs({ sens: 'haut' }, vals);
        h += ligne(esc(k.nom), vals.map((v, i) => `<td class="${b.includes(i) ? 'meilleur' : ''}">${barreNote(v)}</td>`), '', memeVal(k, vals));
      }
      for (const g of groupes) {
        const specs = c.specs.filter(s => s.groupe === g && s.cle !== 'prix');
        const rangs = specs.map(s => { const vals = choisis.map(f => f.specs?.[s.cle]); if (vals.every(v => v === undefined || v === null)) return ''; const b = meilleurs(s, vals); return ligne(esc(s.nom), vals.map((v, i) => `<td class="${b.includes(i) ? 'meilleur' : ''}">${valeur(s, v)}</td>`), '', memeVal(s, vals)); }).join('');
        if (rangs) h += `<tr class="groupe"><th colspan="${choisis.length + 2}">${esc(g)}</th></tr>${rangs}`;
      }
      h += `<tr class="groupe"><th colspan="${choisis.length + 2}">En bref</th></tr>`;
      h += ligne('Points forts', choisis.map(f => `<td class="liste">${(f.pointsForts || []).slice(0, 3).map(x => `<span>+ ${esc(x)}</span>`).join('')}</td>`));
      h += ligne('Points faibles', choisis.map(f => `<td class="liste">${(f.pointsFaibles || []).slice(0, 3).map(x => `<span>− ${esc(x)}</span>`).join('')}</td>`));
      return h;
    };
    main.innerHTML = `<div class="page-comparer"><nav class="fil" aria-label="Fil d’Ariane"><a href="#/comparateur">Comparateur</a><a href="#/comparateur/${catId}">${esc(c.nom)}</a><span>Comparaison</span></nav>
      <header class="tete-comparer"><h1>Comparer des ${esc(c.nom.toLowerCase())}</h1>
        <div class="outils-comparer"><label class="interrupteur"><input type="checkbox" id="diff-seules"><span></span>Afficher seulement les différences</label><button type="button" class="bouton" id="cmp-partager">Partager</button></div></header>
      ${choisis.length < 2 ? '<p class="info">Ajoutez au moins deux produits de la même catégorie pour les comparer.</p>' : ''}
      <div class="tableau-defilant"><table class="table-comparer" id="table-comparer">
        <thead><tr><th scope="col" class="coin">${iconeCat(catId)}<span>${choisis.length} / ${MAX()}</span></th>${choisis.map(f => `<th scope="col"><div class="tc-produit"><button type="button" class="tc-retirer" data-retirer-cmp="${esc(f.id)}" aria-label="Retirer ${esc(f.nom)}">×</button><a href="#/produit/${catId}/${encodeURIComponent(f.id)}">${vignette(f, 72)}<b>${esc(f.nom)}</b></a>${confiance(f)}</div></th>`).join('')}
          ${choisis.length < MAX() ? `<th scope="col" class="ajout-col"><div class="ajout-produit"><span class="plus">+</span><b>Ajouter un ${esc(c.singulier)}</b><div class="rp-zone"><input id="cmp-champ" placeholder="Nom du modèle" autocomplete="off" aria-label="Ajouter un produit"><div class="rp-suggestions" id="cmp-sugg" hidden></div></div></div></th>` : ''}</tr></thead>
        <tbody>${choisis.length ? corpsTableau() : ''}</tbody></table></div>
      ${choisis.length >= 2 ? `<section class="verdict-ia lentille" id="verdict-ia"><div class="vi-tete">${R().ORBE(30)}<div><h2>L’avis de l’IA</h2><p>Lequel choisir, et pour qui ? L’IA lit les fiches et vous conseille.</p></div></div><div class="vi-actions"><button type="button" class="bouton plein" id="vi-lancer">Demander le verdict</button><button type="button" class="bouton" id="vi-quest">Lequel est fait pour moi ?</button></div><div id="vi-zone" aria-live="polite"></div></section>` : ''}
    </div>`;
    document.getElementById('diff-seules').onchange = e => document.getElementById('table-comparer').classList.toggle('diff-seules', e.target.checked);
    document.getElementById('cmp-partager').onclick = () => R().partagerLien(document.title, location.href);
    main.querySelector('.table-comparer').addEventListener('click', e => {
      const r = e.target.closest('[data-retirer-cmp]'); if (!r) return;
      location.hash = `#/comparer/${catId}/${ids.filter(x => x !== r.dataset.retirerCmp).map(encodeURIComponent).join(',')}`;
    });
    const champ = document.getElementById('cmp-champ');
    if (champ) {
      const zone = document.getElementById('cmp-sugg');
      const ajouter = id => { location.hash = `#/comparer/${catId}/${[...ids, id].map(encodeURIComponent).join(',')}`; };
      champ.addEventListener('input', () => {
        const q = R().norm(champ.value).trim(); if (q.length < 2) { zone.hidden = true; return; }
        const res = fiches.filter(f => !ids.includes(f.id) && q.split(/\s+/).every(m => R().norm(f.nom).includes(m))).slice(0, 6);
        zone.hidden = false;
        zone.innerHTML = res.map(f => `<button type="button" data-ajout="${esc(f.id)}">${vignette(f, 28)}<span>${esc(f.nom)}</span></button>`).join('') + `<button type="button" class="rp-ia" data-ajout-ia="1">${R().ORBE(20)}<span>Analyser « ${esc(champ.value.trim())} » avec l’IA</span></button>`;
      });
      zone.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.ajout) return ajouter(b.dataset.ajout);
        zone.hidden = true;
        const f = await analyser(champ.value.trim(), catId, main.querySelector('.tableau-defilant'), { allerALaFiche: false });
        if (f) { if (f.categorie !== catId) { R().toast(`Ce produit n’est pas un ${c.singulier} : impossible de le comparer ici.`); return; } cache.fiches[catId] = null; ajouter(f.id); }
      });
    }
    const vi = document.getElementById('vi-lancer');
    if (vi) {
      vi.onclick = async () => {
        const zone = document.getElementById('vi-zone'); vi.disabled = true;
        zone.innerHTML = R().etapesIA(['Lecture des fiches', 'Comparaison des chiffres qui comptent', 'Verdict']);
        const m = R().animerEtapes(zone, 2500);
        try {
          const { verdict: v } = await R().appelIA('verdict', { categorie: catId, fiches: choisis });
          zone.innerHTML = `${v.titre ? `<h3>${esc(v.titre)}</h3>` : ''}${v.intro ? `<p>${esc(v.intro)}</p>` : ''}${v.differences?.length ? `<ul class="differences">${v.differences.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
            <div class="pour-qui-grille">${choisis.map((f, i) => `<div class="${v.gagnant === i ? 'gagnant' : ''}">${v.gagnant === i ? '<span class="badge-choix">Notre choix</span>' : v.meilleurPrix === i ? '<span class="badge-choix prix">Meilleur rapport qualité-prix</span>' : ''}<b>${esc(court(f.nom))}</b><p>${esc(v.pourQui[i] || '')}</p></div>`).join('')}</div>
            ${v.verdict ? `<p class="verdict-texte">${esc(v.verdict)}</p>` : ''}<p class="avertissement">Avis généré par l’IA à partir des fiches ci-dessus.</p>`;
        } catch (e) { zone.innerHTML = `<p class="erreur">${esc(e.message)}</p>`; vi.disabled = false; }
        finally { R().arreterEtapes(m); }
      };
      document.getElementById('vi-quest').onclick = () => R().questionnaire(choisis.map(f => ({ ...f, produit: f.nom })), document.getElementById('vi-zone'));
    }
    majBarre();
  }

  /* ---------- #/labo : noter n'importe quel produit, ou en comparer plusieurs ---------- */
  async function pageLabo(param) {
    const { main, esc } = R();
    const [mode0, ...reste] = String(param || '').split('/');
    let valeur = reste.join('/'); try { valeur = decodeURIComponent(valeur); } catch { /* garde tel quel */ }
    const mode = mode0 === 'comparer' ? 'comparer' : 'noter';
    document.title = 'Labo IA — Radar Futur';
    const historique = R().memoire.lire('labo', []).filter(x => x.type === 'fiche' || x.type === 'comparer');
    main.innerHTML = `<div class="labo">
      <header class="tete-page hero-labo"><h1>Labo IA</h1><p>Donnez un nom de produit : l’IA lit sa fiche technique et les tests de la presse, puis le note critère par critère.</p><div class="labo-radar" id="labo-radar"></div></header>
      <form class="labo-carte lentille" id="labo-form">
        <div class="segments" role="group" aria-label="Que voulez-vous faire ?"><button type="button" data-mode="noter" aria-pressed="${mode === 'noter'}">Noter un produit</button><button type="button" data-mode="comparer" aria-pressed="${mode === 'comparer'}">Comparer</button></div>
        <div id="labo-champs"></div>
        <div class="labo-actions"><button type="button" class="bouton discret" id="labo-ajouter" hidden>+ Ajouter un produit</button><button class="bouton plein" type="submit" id="labo-lancer">Lancer l’analyse</button></div>
        <p class="labo-aide">Écrivez le nom complet (marque et modèle), par exemple « Sony WH-1000XM6 ». Les ${(await index()).length} produits déjà fichés s’affichent instantanément ; les autres sont analysés en direct (environ 20 secondes chacun).</p>
      </form>
      <div id="labo-resultat" aria-live="polite"></div>
      ${historique.length ? `<section class="labo-historique"><div class="tete-section"><h2>Vos dernières analyses</h2></div><ul>${historique.map(x => `<li><a href="#/produit/${x.cat}/${encodeURIComponent(x.id)}">${esc(x.titre)}</a><small>${R().dateRelative(new Date(x.quand).toISOString())}</small></li>`).join('')}</ul></section>` : ''}
      <section class="labo-exemples"><h2>Idées d’analyses</h2><div class="puces">${['Google Pixel 11', 'Apple MacBook Air 13 pouces M5', 'Sony WH-1000XM6', 'Renault 5 E-Tech électrique', 'Nintendo Switch 2', 'Roborock Saros 10'].map(x => `<a class="puce" href="#/labo/noter/${encodeURIComponent(x)}">${esc(x)}</a>`).join('')}<a class="puce" href="#/labo/comparer/${encodeURIComponent('Samsung Galaxy S26')}|${encodeURIComponent('Google Pixel 11')}">Galaxy S26 contre Pixel 11</a></div></section>
      <section class="section" id="labo-fiches"></section></div>`;
    window.RFCoulisses?.vedettes(document.getElementById('labo-radar'));
    const idx = await index(), cats = await categories();
    const fraiches = idx.filter(p => p.note !== null && !p.aVenir && p.confiance !== 'faible').sort((a, b) => String(b.majLe || '').localeCompare(String(a.majLe || ''))).slice(0, 8);
    if (fraiches.length) document.getElementById('labo-fiches').innerHTML = `<div class="tete-section"><h2>Fiches récentes</h2><a class="lien-fleche" href="#/comparateur">Tout voir</a></div><div class="rangee">${fraiches.map(carteProduit).join('')}</div>`;
    let modeActuel = mode;
    const champs = document.getElementById('labo-champs');
    const ligne = (v, i) => `<div class="ligne-produit rp-zone"><input class="champ" data-i="${i}" value="${esc(v)}" placeholder="${i ? 'Un autre, de la même catégorie' : 'Nom du produit'}" autocomplete="off" aria-label="Produit ${i + 1}">${i > 1 ? `<button type="button" class="icone-bouton" data-retirer aria-label="Retirer">×</button>` : ''}<div class="rp-suggestions" hidden></div></div>`;
    const valeurs = () => [...champs.querySelectorAll('input')].map(x => x.value.trim());
    const dessiner = vals => {
      champs.innerHTML = vals.map(ligne).join('');
      document.getElementById('labo-ajouter').hidden = modeActuel !== 'comparer' || vals.length >= MAX();
      document.getElementById('labo-lancer').textContent = modeActuel === 'comparer' ? 'Comparer' : 'Noter ce produit';
      champs.querySelectorAll('input').forEach(inp => {
        const z = inp.parentNode.querySelector('.rp-suggestions');
        inp.addEventListener('input', () => {
          const q = R().norm(inp.value).trim(); if (q.length < 2) { z.hidden = true; return; }
          const res = idx.filter(p => q.split(/\s+/).every(m => R().norm(p.nom).includes(m))).slice(0, 6);
          z.hidden = !res.length; z.innerHTML = res.map(p => `<button type="button" data-nom="${esc(p.nom)}">${vignette(p, 26)}<span>${esc(p.nom)}<small>${esc(cats.find(c => c.id === p.categorie)?.singulier || '')}</small></span></button>`).join('');
        });
        z.addEventListener('click', e => { const b = e.target.closest('[data-nom]'); if (b) { inp.value = b.dataset.nom; z.hidden = true; } });
        inp.addEventListener('blur', () => setTimeout(() => { z.hidden = true; }, 200));
      });
    };
    dessiner(mode === 'comparer' ? (valeur ? valeur.split('|') : ['', '']).concat(['', '']).slice(0, Math.max(2, valeur.split('|').length)) : [valeur]);
    document.querySelector('#labo-form .segments').onclick = e => {
      const b = e.target.closest('[data-mode]'); if (!b) return;
      modeActuel = b.dataset.mode; document.querySelectorAll('#labo-form .segments button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const v = valeurs().filter(Boolean); dessiner(modeActuel === 'comparer' ? [...v, '', ''].slice(0, Math.max(2, v.length)) : [v[0] || '']);
    };
    document.getElementById('labo-ajouter').onclick = () => { dessiner([...valeurs(), '']); champs.querySelector('input:last-of-type')?.focus(); };
    champs.addEventListener('click', e => { if (e.target.closest('[data-retirer]')) { e.target.closest('.ligne-produit').remove(); dessiner(valeurs()); } });
    document.getElementById('labo-form').onsubmit = async e => {
      e.preventDefault();
      const v = valeurs().filter(Boolean);
      if (!v.length) { R().toast('Indiquez un produit'); return; }
      if (modeActuel === 'noter') return analyser(v[0], '', document.getElementById('labo-form'));
      if (v.length < 2) { R().toast('Indiquez au moins deux produits'); return; }
      // chaque produit : catalogue, sinon analyse en direct ; puis contrôle de la catégorie commune
      const bouton = document.getElementById('labo-lancer'); bouton.disabled = true;
      const trouvees = [];
      for (const nom of v) {
        const connu = idx.find(p => R().norm(p.nom) === R().norm(nom));
        const cat0 = trouvees[0]?.categorie || '';
        const f = connu ? { id: connu.id, categorie: connu.categorie, nom: connu.nom } : await analyser(nom, cat0, document.getElementById('labo-form'), { allerALaFiche: false });
        if (!f) { bouton.disabled = false; return; }
        if (cat0 && f.categorie !== cat0) {
          const a = cats.find(c => c.id === cat0), b = cats.find(c => c.id === f.categorie);
          document.getElementById('labo-resultat').innerHTML = `<div class="erreur">Impossible de comparer « ${esc(trouvees[0].nom)} » (${esc(a?.singulier || cat0)}) avec « ${esc(f.nom)} » (${esc(b?.singulier || f.categorie)}) : on ne compare que des produits de la même catégorie.</div>`;
          bouton.disabled = false; return;
        }
        trouvees.push(f);
      }
      document.getElementById('analyse-ia')?.remove();
      R().memoire.ecrire('labo', [{ type: 'comparer', titre: trouvees.map(f => f.nom).join(' vs '), cat: trouvees[0].categorie, id: trouvees[0].id, quand: Date.now() }, ...R().memoire.lire('labo', [])].slice(0, 12));
      cache.fiches[trouvees[0].categorie] = null;
      location.hash = `#/comparer/${trouvees[0].categorie}/${trouvees.map(f => encodeURIComponent(f.id)).join(',')}`;
    };
    if (valeur && mode === 'noter') analyser(valeur, '', document.getElementById('labo-form'));
    if (valeur && mode === 'comparer' && valeur.split('|').filter(Boolean).length >= 2) document.getElementById('labo-form').requestSubmit();
  }

  /* ---------- Bloc d'accueil : comparateur en un coup d'œil ---------- */
  async function blocAccueil(zone) {
    const [cats, idx] = await Promise.all([categories(), index()]);
    if (!zone || !cats.length) return;
    const { esc } = R();
    const top = recents(idx);
    const principales = ['smartphone', 'pc-portable', 'tv', 'ecouteurs', 'voiture-electrique', 'montre', 'console', 'aspirateur-robot'];
    zone.innerHTML = `<div class="tete-section"><h2>Le comparateur</h2><a class="lien-fleche" href="#/comparateur">${idx.length} produits fichés</a></div>
      <div class="ac"><nav class="ac-cats" aria-label="Catégories">${principales.map(id => cats.find(c => c.id === id)).filter(Boolean).map(c => `<a data-fam="${esc(c.famille)}" href="#/comparateur/${c.id}">${iconeCat(c.id)}<span>${esc({ 'pc-portable': 'PC', 'voiture-electrique': 'Voitures', montre: 'Montres', ecouteurs: 'Écouteurs', console: 'Consoles', 'aspirateur-robot': 'Robots', tv: 'Télés' }[c.id] || c.nom)}</span></a>`).join('')}</nav>
      <div class="ac-top">${principales.map(id => { const p = top.find(x => x.categorie === id), c = cats.find(x => x.id === id); return p ? `<a class="ac-meilleur" data-fam="${esc(c?.famille || '')}" href="#/produit/${id}/${encodeURIComponent(p.id)}">${R().note(p.note, 46)}<span><small>Meilleur${/^(paire|montre|voiture|console|télé$)/i.test(c?.singulier || '') ? 'e' : ''} ${esc(c?.singulier || '')}</small><b>${esc(court(p.nom))}</b></span></a>` : ''; }).join('')}</div>
      <a class="ac-tout" href="#/comparateur">Toutes les catégories</a></div>`;
  }

  window.RFProduits = { vignette, article, inexistant, pageInexistante, nomPropre, pageComparateur, pageProduit, pageComparer, pageLabo, blocAccueil, majBarre, index, categories, fichesDe, carteProduit, iconeCat, photoRayon };
})();
