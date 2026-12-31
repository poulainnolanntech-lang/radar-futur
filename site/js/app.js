/* Radar Futur — application du site (sans bibliothèque externe).
   Pages : #/ (à la une), #/rubrique/<id>, #/article/<id>, #/recherche/<mots>, #/tests[/<catégorie>], #/test/<id>,
           #/comparatifs[/<catégorie>], #/comparatif/<id>, #/labo[/noter/<produit> | /comparer/<a|b|c>], #/favoris */
(function () {
  'use strict';

  /* ======================= Données de base ======================= */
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
  const MATURITES = [['concept', 'Concept'], ['prototype', 'Prototype'], ['experimentation', 'Expérimentation'], ['commercialise', 'Commercialisé']];
  const ICONES = {
    ia: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
    robotique: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/>',
    informatique: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    electronique: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
    automobile: '<path d="M4 16v-4l2.5-4.5h11L20 12v4z"/><circle cx="8" cy="16.5" r="1.8"/><circle cx="16" cy="16.5" r="1.8"/>',
    automatisation: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    spatial: '<path d="M12 3c3 3 4 7 3 11H9C8 10 9 6 12 3z"/><path d="M9 14l-2 4 3-1M15 14l2 4-3-1M12 17v4"/>',
    emergentes: '<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/>',
    telecom: '<path d="M12 20v-7"/><circle cx="12" cy="11" r="1.5"/><path d="M8.5 7.5a5 5 0 0 0 0 7M15.5 7.5a5 5 0 0 1 0 7M5.5 4.5a9 9 0 0 0 0 13M18.5 4.5a9 9 0 0 1 0 13"/>'
  };
  const PAR_PAGE = 12;
  const etat = { articles: [], tests: [], comparatifs: [], rubriques: RUBRIQUES_PAR_DEFAUT, meta: null, filtres: { periode: 'tout', tri: 'date', format: 'tout' }, affiches: PAR_PAGE };

  /* ======================= Outils ======================= */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const main = $('#contenu'), racine = document.documentElement;
  // « mot : », « 5 000 » : espaces insécables, un signe ne part jamais seul à la ligne
  // un nombre et son unité restent ensemble, l'apostrophe est courbe, « 3046 ch » s'écrit « 3 046 ch » et « <30 000 € » se lit « moins de 30 000 € »
  const UNITE = '(?:€|euros?|ch|km|kWh|Wh|kW|W|mAh|kg|g|cm|mm|m|Go|To|Mo|GHz|Hz|MHz|Mpx|Mp|pouces|dB|nits|fps|h|j|min|ms|s|secondes|minutes|heures|jours|mois|ans|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|millions?|milliards?)(?![\\p{L}\\d\'’])';   // « 2027 s\'annonce » : ce « s » n\'est pas des secondes
  const RE_UNITE = new RegExp(`(\\d) (?=${UNITE})`, 'gu'), RE_MILLIER = new RegExp(`(^|[^\\d.,\\p{L}-])(\\d{1,3})(\\d{3})(?=[ \u00a0]${UNITE})`, 'gu');
  const typo = s => /^(https?:|#|data:|images)/.test(s) ? s : s.replace(/(\p{L})'(?=[\p{L}\d])/gu, '$1’').replace(/(\d) ?%/g, '$1\u00a0%').replace(/(^|\s)<\s?(?=\d)/g, '$1moins de ').replace(/(^|\s)>\s?(?=\d)/g, '$1plus de ').replace(RE_MILLIER, '$1$2\u00a0$3').replace(RE_UNITE, '$1\u00a0')
    .replace(/Wi-Fi/g, 'Wi\u2011Fi').replace(/\bDM-(?=[ip]\b)/g, 'DM\u2011').replace(/-t-(?=(?:elle|il|on)s?\b)/g, '\u2011t\u2011').replace(/qualité-prix/g, 'qualité\u2011prix').replace(/\u202f/g, '\u00a0').replace(/ - (?=\S)/g, '\u00a0– ').replace(/ ([:;!?»%€])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(^|[^\w.,-])(\d{1,3}) (\d{3})(?!\w)/g, '$1$2\u00a0$3');
  const esc = s => typo(String(s ?? '')).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lienSur = u => (/^https?:\/\//i.test(u || '') ? u : '#');
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const rubrique = id => etat.rubriques.find(r => r.id === id) || { id, nom: id || 'Actualité', court: id || 'Actu' };
  const precise = s => s && !/^non pr[eé]cis[eé]/i.test(String(s).trim());
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const nombre = n => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 }).replace(/\u202f/g, '\u00a0');
  function dateRelative(iso) {
    const d = new Date(iso), ecart = (Date.now() - d) / 1000;
    if (!isFinite(ecart)) return '';
    if (ecart < 3600) return `il y a ${Math.max(1, Math.round(ecart / 60))} min`;
    if (ecart < 86400) return `il y a ${Math.round(ecart / 3600)} h`;
    if (ecart < 7 * 86400) return `il y a ${Math.round(ecart / 86400)} j`;
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  }
  const heure = iso => { const d = new Date(iso); return (Date.now() - d) < 86400e3 ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', ''); };
  const dateLongue = iso => { const d = new Date(iso); return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`; };
  const icone = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[id] || ICONES.ia}</svg>`;
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const mouvementReduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Mémoire locale (favoris, historique, réglages, analyses du Labo) : rien ne quitte ce navigateur
  const memoire = {
    lire(c, d) { try { return JSON.parse(localStorage.getItem('rf-' + c)) ?? d; } catch { return d; } },
    ecrire(c, v) { try { localStorage.setItem('rf-' + c, JSON.stringify(v)); } catch { /* stockage plein ou interdit */ } }
  };
  const favoris = new Set(memoire.lire('favoris', []));
  let copiesFavoris = memoire.lire('favoris-copies', {});      // copie des articles enregistrés : lisibles même archivés ou hors ligne
  const estFavori = id => favoris.has(id);
  // « Où en est cette technologie ? » : seulement quand l'article parle d'une technologie ou d'un produit. Le robot l'indique (sujet) ;
  // pour les articles d'avant, on se fie au titre : rachat, procès, loi, piratage, tir de fusée, chiffres… → rien.
  const PAS_TECHNO = /cyberattaqu|pirat|\bfaille|fuite|vulnérab|rançon|compromis|\bvol(?:s|é|ée|és|ées)?\b|malware|arnaque|\bpanne|hack|espionn|rach[eè]t|rachat|acqui(?:ert|sition)|\bfusion\b|\blève\b|levée|milliard|\bmillions?\b|bourse|actionnaire|chiffre d|résultats|licenci|supprim|recrut|nomm|\bpdg\b|patron|gouvernance|partenariat|\baccords?\b|\balliance|investi|procès|accus|condamn|plainte|justice|juge|tribunal|amende|enquête|autori[ts]|bruxelles|commission|\bue\b|union europ|\blois?\b|r[eéè]glement|interdi|\btax|sanction|régul|export|gouvernement|élection|états-unis|réussit|décoll|\btirs?\b|satellites?\b|mission|\bsalon\b|\bces\b|conférence|anniversaire|étude|sondage|\brapport\b|marché|ventes|part de|coûts?|pénurie|flambée|hausse|baisse|\bprix\b|\bannée|tensions|menace|concurren|stratégie|objectifs|réorganis|fermet|usine|emploi|démission|rumeur|clarifie|dépasse|devance|domine|bilan|histori|\bcontre\b|fin de|arrêt|abandon|propose|interpell|installe|assurance|guerre|débat|réclam|face (?:à|aux?)|\bquand\b|pourquoi|rappel|incendie|croissance|discussion|recommand|politique|maintient|renforce|bascule|inquiét|critiqu|danger|limites|résolu|normes|impose|certificat|enrager|bugs?\b|crible|vision|s'annonce|décisive|exploration|surpris|comportement|surveillance|question|retour|défend|étudiant|développeurs font/i, ARRIVE = /(?:^|[^a-zà-ü])(?:lance|dévoile|présente|annonce|arrive|débarque|disponible|sort|nouve(?:au|l|lle|aux|lles)|teste|prototype|premi(?:er|ère)|prépare|développe|crée|invente|met au point|robot|batterie|puce|processeur|écran|application|modèle)/i;
  const parleDeTechno = a => a.sujet ? a.sujet === 'technologie' || a.sujet === 'produit' : !PAS_TECHNO.test(a.titre || '') && ARRIVE.test(a.titre || '');
  const allege = a => ({ id: a.id, titre: a.titre, chapo: a.chapo, resume: a.resume, corps: a.corps, rubrique: a.rubrique, date: a.date, sources: a.sources, image: a.image, galerie: a.galerie, format: a.format, redaction: a.redaction, details: a.details, lexique: a.lexique, sujet: a.sujet, maturite: a.maturite, langueOrigine: a.langueOrigine });
  const basculerFavori = a => {
    if (favoris.has(a.id)) { favoris.delete(a.id); delete copiesFavoris[a.id]; } else { favoris.add(a.id); copiesFavoris[a.id] = allege(a); }
    memoire.ecrire('favoris', [...favoris]); memoire.ecrire('favoris-copies', copiesFavoris);
  };
  // produits enregistrés (fiches de test)
  const produitsFavoris = new Set(memoire.lire('favoris-produits', []));
  const basculerProduit = id => { if (produitsFavoris.has(id)) produitsFavoris.delete(id); else produitsFavoris.add(id); memoire.ecrire('favoris-produits', [...produitsFavoris]); };
  let lus = memoire.lire('lus', {});
  const masquees = new Set(memoire.lire('rubriques-masquees', []));     // rubriques que le lecteur ne veut pas voir à la une
  const visibles = liste => masquees.size ? liste.filter(a => !masquees.has(a.rubrique)) : liste;
  const marquerLu = id => { lus[id] = Date.now(); const cles = Object.keys(lus); if (cles.length > 400) cles.sort((a, b) => lus[a] - lus[b]).slice(0, cles.length - 400).forEach(k => delete lus[k]); memoire.ecrire('lus', lus); };

  // Petit message temporaire
  function toast(texte) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = texte; t.className = 'visible';
    clearTimeout(toast.minuterie); toast.minuterie = setTimeout(() => { t.className = ''; }, 2600);
  }

  /* ======================= IA (Worker Cloudflare, Groq gratuit) ======================= */
  const assistantURL = (window.RADAR_CONFIG && window.RADAR_CONFIG.assistant) || '';
  let appelsEnCours = 0;
  const suiviIA = new Set();   // affichages qui suivent les étapes réelles de l'IA
  const suiviTexte = new Set(); // affichages qui reçoivent la réponse mot par mot
  async function appelIA(action, donnees, options) {
    appelsEnCours++; document.body.classList.add('ia-reflechit');
    try { return await appelIABrut(action, donnees, options); }
    finally { if (--appelsEnCours <= 0) { appelsEnCours = 0; document.body.classList.remove('ia-reflechit'); } }
  }
  async function appelIABrut(action, donnees, { surMorceau = null, surEtape = null, surTexte = null } = {}) {
    if (!assistantURL) throw new Error('L’IA n’est pas branchée sur cette version du site.');
    let rep;
    try {
      rep = await fetch(assistantURL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...donnees, flux: true }) });
    } catch { throw new Error(navigator.onLine ? 'L’IA ne répond pas. Réessayez dans un instant.' : 'Pas de connexion : l’IA a besoin d’Internet.'); }
    // Réponse en direct : chaque ligne est une vraie étape du travail de l'IA, la dernière contient le résultat
    if (rep.ok && /ndjson/.test(rep.headers.get('Content-Type') || '') && rep.body) {
      const lecteurFlux = rep.body.getReader(), dec = new TextDecoder(); let reste = '', fin = null;
      const traiterLigne = l => { if (!l.trim()) return; let o; try { o = JSON.parse(l); } catch { return; }
        if (o.etape) { suiviIA.forEach(f => f(o.etape)); surEtape?.(o.etape); } if (o.texte !== undefined || o.nouveau) { const m = o.nouveau ? null : o.texte; if (surTexte) surTexte(m); else suiviTexte.forEach(f => f(m)); }
        if (o.morceau && surMorceau) surMorceau(o.morceau, o.t || '');
        if (o.erreur) throw new Error(o.erreur); if (o.fin) fin = o.fin; };
      for (;;) {
        const { value, done } = await lecteurFlux.read().catch(() => ({ done: true }));
        if (value) { reste += dec.decode(value, { stream: true }); const lignes = reste.split('\n'); reste = lignes.pop(); lignes.forEach(traiterLigne); }
        if (done) break;
      }
      traiterLigne(reste);
      if (!fin) throw new Error('L’IA a été interrompue. Réessayez dans un instant.');
      return fin;
    }
    let json = {};
    try { json = await rep.json(); } catch { /* réponse vide */ }
    if (!rep.ok) throw new Error(json.erreur || 'L’IA est indisponible pour le moment.');
    return json;
  }
  // Texte de l'IA -> HTML propre (listes à puces, paragraphes, gras léger)
  function texteIA(t) {
    const lignes = String(t || '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
    let html = '', liste = false;
    const enrichir = s => esc(s.replace(/^#+\s*/, '')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '$1');
    for (const l of lignes) {
      const puce = /^([•\-*–]|\d+[.)])\s+/.exec(l);
      if (puce) { if (!liste) { html += '<ul>'; liste = true; } html += `<li>${enrichir(l.slice(puce[0].length))}</li>`; }
      else { if (liste) { html += '</ul>'; liste = false; } html += `<p>${enrichir(l)}</p>`; }
    }
    return html + (liste ? '</ul>' : '');
  }
  // Réponse qui s'écrit sous les yeux, à vitesse régulière même si l'IA envoie de gros morceaux. zone() rend l'élément où écrire, au premier mot.
  function plumeIA(zone) {
    let brut = '', montre = 0, el = null, image = 0, neuf = false;
    const propre = t => t.replace(/\n?\s*(ARTICLES|RECHERCHE|WEB)\s*:?[^\n]*$/i, '');
    const dessiner = () => { image = 0; if (!el?.isConnected) return; const reste = brut.length - montre; if (reste > 0) montre += Math.max(2, Math.ceil(reste / 14)); el.innerHTML = texteIA(propre(brut.slice(0, montre))) + '<span class="curseur-ia" aria-hidden="true"></span>'; if (montre < brut.length) image = requestAnimationFrame(dessiner); };
    return {
      recevoir(m) { if (m === null) { neuf = true; return; } if (neuf) { neuf = false; brut = ''; montre = 0; } if (!el) { el = zone(); el.classList.add('en-direct'); } brut += m; if (!image) image = requestAnimationFrame(dessiner); },   // l'ancien texte reste affiché tant que le nouveau n'a pas commencé
      get ecrit() { return !!el; },
      fini: () => new Promise(ok => { const v = () => !el?.isConnected || montre >= brut.length ? (cancelAnimationFrame(image), ok()) : setTimeout(v, 40); v(); })
    };
  }
  const ORBE = (t = 20) => `<img src="images-site/orbe-ia.webp" alt="" width="${t}" height="${t}">`;

  /* ======================= Partage (pages d'aperçu générées par le robot) ======================= */
  const baseSite = () => location.href.split('#')[0].replace(/index\.html$/, '').replace(/\?.*$/, '');
  async function partager(titre, fichier) {
    const url = fichier && location.protocol === 'https:' ? `${baseSite()}a/${fichier}` : location.href;
    try {
      if (navigator.share) { await navigator.share({ title: titre, text: titre, url }); return; }
      await navigator.clipboard.writeText(url); toast('Lien copié : collez-le où vous voulez');
    } catch (e) { if (e && e.name !== 'AbortError') { try { await navigator.clipboard.writeText(url); toast('Lien copié'); } catch { toast('Copie impossible'); } } }
  }

  /* ======================= Morceaux d'interface ======================= */
  // Photos de presse : servies par le proxy d'images gratuit wsrv.nl (redimensionnées en WebP, en cache, sans blocage
  // des sites d'origine). Si le proxy échoue, on charge la photo directement, puis on affiche l'illustration de rubrique.
  const photo = (url, largeur = 960) => /^https:\/\//.test(url || '') && !/^https:\/\/wsrv\.nl/.test(url) ? `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=${largeur}&output=webp&q=80&we` : url;
  window.RFphoto = photo;
  const SECOURS_IMG = `if(!this.dataset.d&&this.dataset.o){this.dataset.d=1;this.referrerPolicy='no-referrer';this.src=this.dataset.o}else{this.replaceWith(Object.assign(document.createElement('div'),{className:'sans-image'}))}`;
  const imgPhoto = (url, largeur, attrs = '') => `<img src="${esc(photo(url, largeur))}" data-o="${/^https:/.test(url) ? esc(url) : ''}" alt="" referrerpolicy="no-referrer" ${attrs} onerror="${SECOURS_IMG}">`;
  window.RFimg = imgPhoto;
  function visuel(image, id, rub, opts = {}) {
    if (image && image.url && /^(https:\/\/|images\/)/.test(image.url)) {
      return `<div class="visuel">${imgPhoto(image.url, opts.prioritaire ? 1280 : 720, `${opts.prioritaire ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"`)}${image.ia && opts.badge ? '<span class="badge-ia">Image générée par IA</span>' : ''}</div>`;
    }
    return `<div class="visuel"><div class="sans-image" data-rub="${esc(rub)}">${opts.dessin || icone(rub)}</div></div>`;
  }
  const formatTexte = { complet: 'Dossier', breve: 'Brève' };
  const nbSources = a => a.nb ?? ((a.sources || []).filter(s => !s.verification).length || (a.sources || []).length);
  // un même article repris par deux flux (« ZDNet France » et « ZDNET ») ne compte qu'une fois
  const sourcesUniques = l => { const vues = new Set(); return (l || []).filter(s => { if (!s) return false; const k = norm(s.titre).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 45) || s.url; if (vues.has(k)) return false; vues.add(k); return true; }); };
  const tempsLecture = a => Math.max(1, Math.round((a.mots ?? [a.chapo, a.resume, ...(a.corps || [])].join(' ').split(/\s+/).length) / 220));
  const lienArticle = a => `#/article/${encodeURIComponent(a.id)}`;
  function surtitre(a, avecRub = true) {
    let h = avecRub ? `<span class="rub" data-rub="${esc(a.rubrique)}">${esc(rubrique(a.rubrique).court)}</span>` : '';
    if (a.niveau === 'exceptionnel') h += '<span class="marque fort">Majeur</span>';
    if (formatTexte[a.format]) h += `<span class="marque">${formatTexte[a.format]}</span>`;
    if (a.rumeur) h += '<span class="marque">Rumeur</span>'; if (a.meconnue) h += '<span class="marque">Peu relayé</span>';
    return `<div class="surtitre">${h}</div>`;
  }
  function meta(a) {
    const n = nbSources(a);
    return `<div class="meta"><span>${dateRelative(a.date)}</span><span>${tempsLecture(a)} min</span><span class="${n > 1 ? 'recoupe' : ''}">${n > 1 ? '✓ ' : ''}${pluriel(n, 'source')}</span>${estFavori(a.id) ? '<span aria-label="Dans vos favoris">★ Favori</span>' : ''}</div>`;
  }
  const carte = a => `<a class="carte${lus[a.id] ? ' lu' : ''}" href="${lienArticle(a)}">${visuel(a.image, a.id, a.rubrique)}${surtitre(a)}<h3>${esc(a.titre)}</h3><p>${esc(a.resume)}</p>${meta(a)}</a>`;
  const vide = (titre, texte) => `<div class="vide"><strong>${esc(titre)}</strong>${texte}</div>`;

  // Notes sur 10 : anneau sobre, couleur selon la note
  const num = v => { if (v === null || v === undefined || v === '') return null; const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : null; };
  const ix = v => { const x = Number(v); return Number.isInteger(x) ? x : -1; };
  const enTexte = v => typeof v === 'string' ? v : v && typeof v === 'object' ? String(v.texte || v.description || Object.values(v).find(x => typeof x === 'string') || '') : String(v ?? '');
  const couleurNote = n => n >= 8 ? 'var(--bon)' : n >= 6.5 ? 'var(--moyen)' : n >= 5 ? 'var(--faible)' : 'var(--mauvais)';
  function note(n, t = 52) {
    if (num(n) === null) return '';
    const v = Math.max(0, Math.min(10, num(n)));
    return `<span class="note" style="--t:${t}px;--v:${v};--nc:${couleurNote(v)}" role="img" aria-label="Note : ${nombre(v)} sur 10"><span>${nombre(v)}</span></span>`;
  }

  /* ======================= Sélection éditoriale ======================= */
  const age = a => (Date.now() - Date.parse(a.date)) / 36e5;
  const importance = a => (a.score || 30) * Math.exp(-age(a) / 120) + (a.niveau === 'exceptionnel' ? 25 : 0) + (a.image ? 6 : 0);
  const recentsDabord = l => [...l].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  function filtrer(liste) {
    const { periode, tri, format } = etat.filtres;
    const limites = { '24h': 24, '7j': 168, '30j': 720 };
    let r = periode in limites ? liste.filter(a => age(a) <= limites[periode]) : liste.slice();
    if (format === 'longs') r = r.filter(a => a.format === 'complet' || a.format === 'moyen');
    else if (format === 'breves') r = r.filter(a => a.format === 'breve');
    else if (format === 'recoupes') r = r.filter(a => nbSources(a) > 1);
    else if (format === 'non-lus') r = r.filter(a => !lus[a.id]);
    return tri === 'importance' ? r.sort((a, b) => importance(b) - importance(a)) : recentsDabord(r);
  }
  function recommandations(art, n = 3) {
    const mots = new Set(norm(art.titre).split(/\W+/).filter(m => m.length > 3));
    return etat.articles.filter(a => a.id !== art.id).map(a => {
      let s = importance(a) * .3 + (a.rubrique === art.rubrique ? 30 : 0) - (lus[a.id] ? 25 : 0);
      for (const m of norm(a.titre).split(/\W+/)) if (mots.has(m)) s += 8;
      return [s, a];
    }).sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
  }

  /* ======================= Listes avec filtres ======================= */
  function barreFiltres(total) {
    const f = etat.filtres, opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`;
    return `<div class="filtres">
      <label class="cache" for="f-periode">Période</label><select id="f-periode">${opt('tout', innerWidth < 600 ? 'Période' : 'Toutes les dates', f.periode)}${opt('24h', 'Dernières 24 h', f.periode)}${opt('7j', '7 derniers jours', f.periode)}${opt('30j', '30 derniers jours', f.periode)}</select>
      <label class="cache" for="f-tri">Trier</label><select id="f-tri">${opt('date', innerWidth < 600 ? 'Récentes' : 'Plus récentes', f.tri)}${opt('importance', innerWidth < 600 ? 'Majeures' : 'Plus importantes', f.tri)}</select>
      <label class="cache" for="f-format">Type</label><select id="f-format">${opt('tout', innerWidth < 600 ? 'Format' : 'Tous les articles', f.format)}${opt('non-lus', 'Non lus', f.format)}${opt('longs', 'Articles détaillés', f.format)}${opt('breves', 'Brèves', f.format)}${opt('recoupes', 'Plusieurs sources', f.format)}</select>
      <span class="compteur">${pluriel(total, 'article')}</span></div>`;
  }
  function listeAvecPlus(liste) {
    if (!liste.length) return vide('Aucun article pour ces filtres', 'Essayez une autre période ou un autre type.');
    return listePlus(liste, carte, 'd’articles');
  }
  // Longues listes : une douzaine de cartes, puis « Afficher plus » en ajoute à la suite sans toucher aux autres
  let listeEnCours = null;
  function listePlus(liste, dessin, nom) {
    listeEnCours = { liste, dessin };
    return `<div class="grille" id="liste-plus">${liste.slice(0, etat.affiches).map(dessin).join('')}</div>` + (liste.length > etat.affiches ? `<div class="centre"><button class="bouton" id="plus" type="button">Afficher plus ${nom}</button></div>` : '');
  }
  function brancherPlus() {
    const plus = $('#plus'); if (!plus || !listeEnCours) return;
    const { liste, dessin } = listeEnCours;
    plus.onclick = () => {
      const de = etat.affiches; etat.affiches += PAR_PAGE;
      $('#liste-plus').insertAdjacentHTML('beforeend', liste.slice(de, etat.affiches).map(dessin).join(''));
      if (etat.affiches >= liste.length) plus.parentNode.remove();
      brancherSelection();
    };
  }
  function brancherFiltres(rerendre) {
    for (const [id, cle] of [['f-periode', 'periode'], ['f-tri', 'tri'], ['f-format', 'format']]) {
      const el = $('#' + id); if (el) el.onchange = () => { etat.filtres[cle] = el.value; etat.affiches = PAR_PAGE; rerendre(true); };
    }
    brancherPlus();
  }
  const puceRubriques = courante => `<nav class="puces rubriques" aria-label="Rubriques"><a class="puce" href="#/"${!courante ? ' aria-current="true"' : ''}>Tout</a>${etat.rubriques.map(r => { const n = etat.articles.filter(a => a.rubrique === r.id).length; return n ? `<a class="puce" data-rub="${esc(r.id)}" href="#/rubrique/${esc(r.id)}"${courante === r.id ? ' aria-current="true"' : ''}>${esc(r.court)} <b>${n}</b></a>` : ''; }).join('')}</nav>`;
  const banniereDemo = () => window.RADAR_DEMO ? '<p class="vide" style="padding:12px;margin-bottom:16px">Aperçu de démonstration : articles fictifs.</p>' : '';

  /* ======================= Accueil ======================= */
  function exemplesLabo() {
    const t = etat.tests.slice(0, 3).map(x => x.produit), c = etat.comparatifs.map(normComparatif)[0];
    const ex = [];
    if (t[0]) ex.push([`Noter ${t[0]}`, t[0]]);
    if (c) ex.push([c.produits.map(p => p.nom).slice(0, 2).join(' vs '), c.produits.map(p => p.nom).slice(0, 3).join(' vs ')]);
    if (t[1]) ex.push([`Noter ${t[1]}`, t[1]]);
    for (let i = ex.length - 1; i >= 0; i--) if (ex[i][0].length > 44) ex.splice(i, 1);
    if (!ex.length) ex.push(['Un smartphone récent', 'Samsung Galaxy S25'], ['Deux ordinateurs portables', 'MacBook Air M4 vs Dell XPS 13']);
    return ex;
  }
  const blocLabo = (titre = 'Le Labo IA', texte = 'Notez n’importe quel produit high-tech, ou comparez-en plusieurs, même s’ils ne sont pas encore sur le site. L’IA va chercher les tests de la presse et les fiches techniques sur Internet.') => `
    <section class="labo-bandeau">
      <div><h2>${ORBE(30)}${esc(titre)}</h2><p>${esc(texte)}</p></div>
      <form class="demande-ia" data-labo>
        <div class="ligne"><label class="cache" for="labo-rapide">Produit à noter, ou produits à comparer</label>
          <input id="labo-rapide" list="liste-produits" placeholder="Un produit, ou « A vs B »" autocomplete="off">
          <button class="bouton plein" type="submit">Analyser</button></div>
        <div class="exemples">${exemplesLabo().map(([t, v]) => `<button type="button" data-valeur="${esc(v)}">${esc(t)}</button>`).join('')}</div>
      </form>
    </section>`;
  function brancherBlocLabo() {
    $$('form[data-labo]').forEach(f => {
      const champ = $('input', f);
      f.addEventListener('submit', e => { e.preventDefault(); lancerDepuisTexte(champ.value); });
      $('.exemples', f)?.addEventListener('click', e => { const b = e.target.closest('button'); if (b) lancerDepuisTexte(b.dataset.valeur); });
    });
  }
  function lancerDepuisTexte(texte) {
    const t = String(texte || '').trim(); if (!t) return;
    // « A vs B », « A ou B », « A, B, C », « A et B » (B commence par une majuscule ou un chiffre : « Pixel 10 et iPhone 17 »)
    const morceaux = t.split(/\s+(?:[vV][sS]\.?|versus|contre|ou)\s+|\s*[,;|]\s*|\s+et\s+(?=[A-ZÀ-Ý0-9]|i[A-Z])/).map(s => s.trim()).filter(s => s.length > 1);
    location.hash = morceaux.length >= 2 ? `#/labo/comparer/${morceaux.map(encodeURIComponent).join('|')}` : `#/labo/noter/${encodeURIComponent(t)}`;
  }

  function pointDuJour() {
    const jour = etat.articles.filter(a => age(a) < 24);
    const medias = new Set(etat.articles.flatMap(a => (a.sources || []).map(x => x.nom))).size;
    const recoupes = jour.filter(a => nbSources(a) > 1).length;
    const chiffres = [[jour.length, 'actus en 24 h'], [medias, 'médias suivis'], [recoupes, 'recoupées'], [etat.tests.length, 'produits notés'], [etat.comparatifs.length, 'comparatifs']];
    return `<section class="point-jour" aria-label="Le point du jour">${chiffres.map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('')}</section>`;
  }
  // Première visite : en quatre points, ce que le site sait faire
  const bienvenue = () => memoire.lire('bienvenue', false) ? '' : `<section class="bienvenue" id="bienvenue" aria-label="Bienvenue">
      <div class="bienvenue-tete"><h2>Bienvenue sur Radar Futur</h2><button type="button" class="icone-bouton" id="bienvenue-ok" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <ul>
        <li><b>L’actu high-tech, expliquée</b><span>L’IA lit les médias spécialisés, croise leurs infos et vous résume l’essentiel, sources à l’appui.</span></li>
        <li><b>Tests et comparatifs</b><span>Des produits notés sur 10 et comparés par gamme, avec un questionnaire pour choisir.</span></li>
        <li><b>Le Labo IA</b><span>Faites noter ou comparer n’importe quel produit, même absent du site.</span></li>
        <li><b>L’assistant</b><span>Touchez l’orbe en bas à droite pour poser une question sur l’actu.</span></li>
      </ul></section>`;
  function pageAccueil(garder) {
    document.title = 'Radar Futur — l’actualité high-tech expliquée par l’IA';
    if (!etat.articles.length) {
      main.innerHTML = navigator.onLine
        ? `${blocLabo()}${vide('Les premières actualités arrivent', 'Le robot lit les médias high-tech toutes les quelques minutes. Revenez dans un instant.')}`
        : vide('Pas de connexion', 'Les actualités s’afficheront dès que vous serez connecté. <br><button type="button" class="bouton" id="reessayer" style="margin-top:14px">Réessayer</button>');
      $('#reessayer')?.addEventListener('click', () => actualiser(false));
      brancherBlocLabo(); return;
    }
    const y = scrollY;
    const arts = visibles(etat.articles).length ? visibles(etat.articles) : etat.articles;
    const pool = arts.filter(a => age(a) < 72);
    const classes = [...(pool.length >= 4 ? pool : arts)].sort((a, b) => importance(b) - importance(a));
    const principal = classes.slice(0, 8).find(a => a.image && !a.image.texte) || classes.find(a => a.image) || classes[0];
    const secondaires = classes.filter(a => a !== principal).slice(0, 3);
    const pris = new Set([principal, ...secondaires].map(a => a.id));
    const derniers = recentsDabord(arts).filter(a => !pris.has(a.id)).slice(0, 6);
    const liste = filtrer(arts);
    const tests = etat.tests.slice(0, 8), comps = etat.comparatifs.slice(0, 6).map(normComparatif);
    main.innerHTML = `${banniereDemo()}${bienvenue()}${filDirect()}<div id="x-stories"></div>${puceRubriques('')}
      <div id="x-ciel-accueil"></div>
      <div id="x-brief"></div>
      ${depuisVisite(arts, principal)}
      <section class="une" aria-label="À la une">
        <a class="une-principale${lus[principal.id] ? ' lu' : ''}" href="${lienArticle(principal)}">${visuel(principal.image, principal.id, principal.rubrique, { prioritaire: true })}
          ${surtitre(principal)}<h2>${esc(principal.titre)}</h2><p>${esc(principal.chapo || principal.resume)}</p>${meta(principal)}</a>
        <div class="une-cote"><h2><span class="direct-point" aria-hidden="true"></span>Dernières actus</h2>
          <ol class="fil-recent">${derniers.map(a => `<li><a href="${lienArticle(a)}"><time datetime="${esc(a.date)}">${heure(a.date)}</time><span><b>${esc(a.titre)}</b><small>${esc(rubrique(a.rubrique).court)} · ${pluriel(nbSources(a), 'source')}</small></span></a></li>`).join('')}</ol></div>
      </section>
      <div class="une-secondaires">${secondaires.map(carte).join('')}</div>
      ${pointDuJour()}
      <section class="section duo">
        <div><div class="tete-section"><h2>Les plus importants</h2><span class="tete-note">sur 3 jours</span></div>
          <ol class="classement">${[...arts].filter(a => age(a) < 72).sort((a, b) => importance(b) - importance(a)).filter(a => !pris.has(a.id)).slice(0, 5).map((a, i) => `<li><a href="${lienArticle(a)}"><span class="rang">${i + 1}</span><span><b>${esc(a.titre)}</b><small>${esc(rubrique(a.rubrique).court)} · ${dateRelative(a.date)}</small></span>${a.image ? imgPhoto(a.image.url, 240, 'loading="lazy"') : ''}</a></li>`).join('')}</ol></div>
        <div><div class="tete-section"><h2>Les rubriques</h2></div>
          <div class="tuiles">${etat.rubriques.filter(r => !masquees.has(r.id)).map(r => { const l = recentsDabord(etat.articles.filter(a => a.rubrique === r.id)); return l.length ? `<a class="tuile" data-rub="${esc(r.id)}" href="#/rubrique/${esc(r.id)}"><span class="tuile-icone">${icone(r.id)}</span><span class="tuile-texte"><b>${esc(r.court || r.nom)}</b><small>${esc(l[0].titre)}</small></span><span class="tuile-n">${l.length}</span></a>` : ''; }).join('')}</div></div>
      </section>
      <div id="x-suivis"></div>
      <div id="x-jeux"></div>
      ${blocLabo()}
      <section class="section" id="bloc-comparateur"></section>
      <section class="section" id="bloc-videos" hidden></section>
      ${tests.length ? `<section class="section"><div class="tete-section"><h2>Derniers tests</h2><a class="lien-fleche" href="#/tests">Tous les tests</a></div><div class="rangee">${tests.map(carteTest).join('')}</div></section>` : ''}
      ${comps.length ? `<section class="section"><div class="tete-section"><h2>Comparatifs</h2><a class="lien-fleche" href="#/comparatifs">Tous les comparatifs</a></div><div class="rangee">${comps.map(carteComp).join('')}</div></section>` : ''}
      <section class="section">${radarHTML()}</section>
      <section class="section"><div class="tete-section"><h2>Toutes les actualités</h2><a class="lien-fleche" href="#/actus">L’historique complet</a>${masquees.size ? `<button type="button" class="lien-fleche bouton-texte" id="voir-masquees">${pluriel(masquees.size, 'rubrique')} masquée${masquees.size > 1 ? 's' : ''} · Modifier</button>` : ''}</div>${barreFiltres(liste.length)}${listeAvecPlus(liste)}</section>`;
    brancherFiltres(g => pageAccueil(g));
    $('#bienvenue-ok')?.addEventListener('click', () => { memoire.ecrire('bienvenue', true); $('#bienvenue').remove(); });
    $('#voir-masquees')?.addEventListener('click', () => $('#bouton-reglages').click());
    brancherBlocLabo(); brancherRadar(); brancherSelection();
    P()?.blocAccueil($('#bloc-comparateur'));
    blocVideos($('#bloc-videos'));
    window.RFExtras?.accueil(); directVivant($('.direct'));
    if (garder) scrollTo(0, y);
  }

  function pageRubrique(id, garder) {
    const r = rubrique(id), y = scrollY;
    document.title = `${r.nom} — Radar Futur`;
    const liste = filtrer(etat.articles.filter(a => a.rubrique === id));
    main.innerHTML = `${puceRubriques(id)}<header class="tete-page"><h1>${esc(r.nom)}</h1></header>${barreFiltres(liste.length)}${listeAvecPlus(liste)}`;
    brancherFiltres(g => pageRubrique(id, g));
    if (garder) scrollTo(0, y);
  }

  function pageRecherche(q) {
    document.title = `Recherche : ${q} — Radar Futur`;
    $('#champ-recherche').value = q;
    const termes = norm(q).split(/\s+/).filter(Boolean);
    const trouve = t => termes.every(m => norm(t).includes(m));
    const arts = etat.articles.filter(a => trouve([a.titre, a.titreOriginal, a.resume, rubrique(a.rubrique).nom, ...(a.sources || []).map(s => s.nom)].join(' '))).sort((a, b) => importance(b) - importance(a));
    const tests = etat.tests.filter(t => trouve([t.produit, t.categorie, t.marque].join(' ')));
    const comps = etat.comparatifs.map(normComparatif).filter(c => trouve([c.titre, ...c.produits.map(p => p.nom)].join(' ')));
    main.innerHTML = `<header class="tete-page"><h1>« ${esc(q)} »</h1><p>${pluriel(arts.length, 'article')}, ${pluriel(tests.length, 'test')}, ${pluriel(comps.length, 'comparatif')}</p></header>
      ${tests.length || comps.length ? `<div class="rangee" style="margin-bottom:32px">${tests.map(carteTest).join('')}${comps.map(carteComp).join('')}</div>` : ''}
      ${arts.length ? listePlus(arts, carte, 'd’articles') : vide('Aucun article trouvé', 'Essayez un autre mot, ou demandez au Labo IA de noter ce produit.')}
      <div class="centre"><a class="bouton" href="#/labo/noter/${encodeURIComponent(q)}">${ORBE(18)}Faire analyser « ${esc(q)} » par le Labo IA</a></div>`;
    brancherSelection(); brancherPlus();
  }

  /* ======================= Article ======================= */
  const archivesLues = new Map(), archivesVues = new Map();
  async function chercherArchive(id) {
    const seul = /^[\w-]+$/.test(id) ? await charger(`lire/${id}.json`, null) : null; if (seul?.id === id) return seul;
    const d = new Date();
    // le robot donne la liste des mois archivés ; sans elle, on essaie les deux derniers
    const moisConnus = etat.meta?.archives || [0, 1].map(k => { const m = new Date(d.getFullYear(), d.getMonth() - k, 1); return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`; });
    for (const cle of [...moisConnus].sort().reverse()) {
      if (!archivesLues.has(cle)) archivesLues.set(cle, await charger(`archives/${cle}.json`, []));
      const a = (archivesLues.get(cle) || []).find(x => x.id === id); if (a) return a;
    }
    return null;
  }
  function pageArticle(id) {
    let a = etat.articles.find(x => x.id === id) || archivesVues.get(id) || copiesFavoris[id];
    if (!a) {
      main.innerHTML = '<div class="chargement"><span class="roue"></span>Recherche de l’article dans les archives…</div>';
      chercherArchive(id).then(t => {
        if (!location.hash.includes(encodeURIComponent(id)) && !location.hash.includes(id)) return;
        if (t) { archivesVues.set(id, { ...t, archive: true }); pageArticle(id); }
        else main.innerHTML = vide('Article introuvable', 'Il a peut-être été retiré du site.<br><a class="bouton" style="margin-top:16px" href="#/">Retour à la une</a>');
      });
      return;
    }
    document.title = `${a.titre} — Radar Futur`;
    marquerLu(a.id);
    const r = rubrique(a.rubrique), d = a.details || {};
    const encadres = [['fonctionnement', 'Comment ça marche'], ['innovation', 'Ce qui est nouveau'], ['applications', 'À quoi ça sert'], ['limites', 'Les limites']]
      .filter(([k]) => precise(d[k] || a[k])).map(([k, t]) => `<div><h3>${t}</h3><p>${esc(d[k] || a[k])}</p></div>`).join('');
    const iMat = parleDeTechno(a) ? MATURITES.findIndex(([k]) => norm(a.maturite).startsWith(k.slice(0, 6))) : -1;
    const paragraphes = Array.isArray(a.corps) && a.corps.length ? a.corps : [a.resume];
    const test = etat.tests.find(x => (x.articles || []).includes(a.id));
    const videos = (a.videos || []).filter(v => /^[\w-]{11}$/.test(v));
    const n = nbSources(a);
    const credit = a.image && a.image.credit ? (a.image.lien ? `<a href="${esc(lienSur(a.image.lien))}" target="_blank" rel="noopener noreferrer">${esc(a.image.credit)}</a>` : esc(a.image.credit)) : '';
    main.innerHTML = `<article class="article">
      <nav class="fil-ariane" aria-label="Fil d’Ariane"><a href="#/">À la une</a><span aria-hidden="true">/</span><a class="rub" href="#/rubrique/${esc(a.rubrique)}">${esc(r.nom)}</a></nav>
      <h1>${esc(a.titre)}</h1>
      ${a.chapo ? `<p class="chapo">${esc(a.chapo)}</p>` : ''}
      <div class="meta"><span>${dateLongue(a.date)}</span>${a.majLe ? `<span>mis à jour ${dateRelative(a.majLe)}</span>` : ''}<span>${tempsLecture(a)} min de lecture</span><span class="${n > 1 ? 'recoupe' : ''}">${pluriel(n, 'source')}</span>${a.langueOrigine === 'en' ? '<span>traduit de l’anglais</span>' : ''}</div>
      <div class="barre-outils">
        <button type="button" class="bouton" id="b-ecouter" data-voix="${esc(a.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>Écouter${voixDispo(a) && voixSite[a.id].d ? ` <small class="duree">${Math.max(1, Math.round(voixSite[a.id].d / 60))} min</small>` : ''}</button>
        <button type="button" class="bouton bouton-ia" id="b-resumer">Résumer</button>
        <button type="button" class="bouton" id="b-favori" aria-pressed="${estFavori(a.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg><span>${estFavori(a.id) ? 'Enregistré' : 'Enregistrer'}</span></button>
        <button type="button" class="bouton" id="b-partager"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>Partager</button>
      </div>
      ${a.image ? `<figure>${visuel(a.image, a.id, a.rubrique, { prioritaire: true, badge: true })}${credit ? `<figcaption>${credit}</figcaption>` : ''}</figure>` : ''}
      ${n > 1 ? `<p class="recoupement">Informations recoupées entre ${n} médias${a.verifieWeb ? ', avec une vérification sur Internet' : ''}.</p>` : ''}
      ${test ? `<a class="recoupement" style="text-decoration:none" href="#/test/${esc(test.id)}">${note(test.noteGlobale, 34)}<span><b style="color:var(--texte)">Fiche notée : ${esc(test.produit)}</b> — note, points forts et points faibles</span></a>` : ''}
      <div class="texte" id="texte">
        <div class="texte-original">${a.chapo ? `<p class="resume-lead">${esc(a.resume)}</p>` : ''}${paragraphes.map((p, i) => `<p data-i="${i}">${esc(p)}</p>`).join('')}</div>
      </div>
      ${encadres ? `<div class="encadres">${encadres}</div>` : ''}
      ${iMat >= 0 ? `<h2 class="titre-bloc">Où en est ${a.sujet === 'produit' ? 'ce produit' : 'cette technologie'} ?</h2><div class="maturite">${MATURITES.map(([, t], i) => `<span class="${i === iMat ? 'actif' : i < iMat ? 'fait' : ''}">${t}</span>`).join('')}</div>` : ''}
      ${videos.length ? `<h2 class="titre-bloc">En vidéo</h2>${videos.map(v => `<div class="video"><button type="button" class="video-facade" data-video="${v}" style="background-image:url(https://i.ytimg.com/vi/${v}/hqdefault.jpg)" aria-label="Lire la vidéo"></button></div>`).join('')}` : ''}
      ${Array.isArray(a.galerie) && a.galerie.length ? `<h2 class="titre-bloc">En images</h2><div class="galerie${a.galerie.length === 1 ? ' seule' : ''}">${a.galerie.filter(g => /^https:\/\//.test(g.url || '')).map(g => `<figure><button type="button" class="galerie-img" data-grand="${esc(photo(g.url, 1800))}">${imgPhoto(g.url, 640, 'loading="lazy" decoding="async"')}</button><figcaption>${g.lien ? `<a href="${esc(lienSur(g.lien))}" target="_blank" rel="noopener noreferrer">${esc(g.credit || '')}</a>` : esc(g.credit || '')}</figcaption></figure>`).join('')}</div>` : ''}
      <div id="produits-cites"></div>
      ${Array.isArray(a.lexique) && a.lexique.length ? `<h2 class="titre-bloc">Les mots à connaître</h2><div class="lexique">${a.lexique.map(l => `<details><summary>${esc(l.terme)}</summary><p>${esc(l.definition)}</p></details>`).join('')}</div>` : ''}
      <section class="outils-ia" aria-labelledby="t-outils">
        <div class="outils-ia-tete">${ORBE(36)}<div><h2 id="t-outils">Aller plus loin avec l’IA</h2><p>À partir de l’article, complété par une recherche sur Internet si besoin.</p></div></div>
        <div class="onglets-ia" role="tablist" aria-label="Familles d’outils">
          <button type="button" role="tab" data-groupe="comprendre" aria-selected="true">Comprendre</button><button type="button" role="tab" data-groupe="analyser" aria-selected="false">Analyser</button><button type="button" role="tab" data-groupe="jouer" aria-selected="false">S’entraîner</button>
        </div>
        <div class="choix-ia" data-groupe="comprendre">
          <button type="button" data-ia="resume">Résumer<small>L’essentiel en quelques points</small></button>
          <button type="button" data-ia="simplifier">Expliquer simplement<small>Sans jargon, avec des exemples</small></button>
          <button type="button" data-ia="faq">Questions fréquentes<small>Ce que tout le monde se demande</small></button>
          <button type="button" data-ia="question">Poser une question<small>Sur ce sujet précis</small></button>
        </div>
        <div class="choix-ia" data-groupe="analyser" hidden>
          <button type="button" data-ia="impact">Ce que ça change pour moi<small>Concrètement, en France</small></button>
          <button type="button" data-ia="pour-contre">Pour et contre<small>Promesses, limites et risques</small></button>
          <button type="button" data-ia="frise">Frise de l’histoire<small>De l’invention de cette techno à aujourd’hui</small></button>
          <button type="button" data-ia="approfondir">Aller plus loin<small>Enjeux et questions à se poser</small></button>
        </div>
        <div class="choix-ia" data-groupe="jouer" hidden>
          <button type="button" data-ia="quiz">Quiz<small>4 questions pour tester ce que vous avez retenu</small></button>
          <button type="button" data-ia="anglais">Version anglaise<small>Titre, résumé et vocabulaire</small></button>
          <button type="button" data-ia="tweet">Message de partage<small>Un texte court, prêt à envoyer</small></button>
          <button type="button" data-ia="expliquer-selection">Expliquer un passage<small>Sélectionnez un mot ou une phrase du texte</small></button>
        </div>
        <div id="zone-ia"></div>
      </section>
      <h2 class="titre-bloc">Sources</h2>
      <ul class="sources">${sourcesUniques(a.sources).map(s => `<li><a href="${esc(lienSur(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.titre)}<small>${esc(s.nom)}${s.date ? ' · ' + dateLongue(s.date) : ''}${s.verification ? ' · vérification' : ''}</small></a></li>`).join('')}</ul>
      ${a.archive ? '<p class="avertissement">Cet article est archivé : il n’est plus mis à jour.</p>' : ''}
      <p class="avertissement">${a.redaction === 'ia' ? 'Article rédigé par l’IA de Radar Futur à partir des sources ci-dessus, sans ajout d’informations. En cas de doute, les sources font foi.' : 'Extrait de la source originale, en attendant un article rédigé en français.'} <a class="lien-discret" href="https://github.com/poulainnolanntech-lang/radar-futur/issues/new?title=${encodeURIComponent('Erreur dans l’article : ' + a.titre.slice(0, 80))}&body=${encodeURIComponent('Article : ' + baseSite() + '#/article/' + a.id + '\n\nCe qui est faux ou à corriger :\n')}" target="_blank" rel="noopener noreferrer">Signaler une erreur</a></p>
    </article>
    ${(() => { const autres = recommandations(a, 4); return autres.length ? `<section class="section"><div class="tete-section"><h2>À lire ensuite</h2></div><div class="grille">${autres.map(carte).join('')}</div></section>` : ''; })()}`;

    const bf = $('#b-favori');
    bf.onclick = () => { navigator.vibrate?.(8); basculerFavori(a); bf.setAttribute('aria-pressed', String(estFavori(a.id))); $('span', bf).textContent = estFavori(a.id) ? 'Enregistré' : 'Enregistrer'; toast(estFavori(a.id) ? 'Ajouté à vos favoris' : 'Retiré de vos favoris'); };
    $('#b-partager').onclick = () => partager(a.titre, `${a.id}.html`);
    $('#b-ecouter').onclick = () => lecteur.basculer(a); $('#b-ecouter').addEventListener('pointerdown', () => preparerVoix(a, true), { passive: true }); preparerVoix(a); majEcouter();
    $('#b-resumer').onclick = () => resumerArticle(a, true);
    $$('.video-facade').forEach(b => b.onclick = () => { b.parentNode.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.video}?autoplay=1" title="Vidéo liée à l’article" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`; });
    brancherOutilsIA(a);
  }

  // Résumé : une vague de flou traverse le texte, puis le résumé prend sa place
  async function resumerArticle(a, defiler) {
    const texte = $('#texte'); if (!texte || texte.dataset.etat === 'attente') return;
    if (texte.dataset.etat === 'resume') { $('#lire-tout')?.click(); return; }
    if (defiler) texte.scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth', block: 'start' });
    texte.dataset.etat = 'attente';
    if (!mouvementReduit()) { texte.classList.add('vague'); setTimeout(() => texte.classList.add('floute'), 250); }
    let html, mention = 'Résumé généré par IA à partir de l’article.', bloc = null;
    const vague = pause(mouvementReduit() ? 0 : 650);
    const poser = () => {   // le résumé prend la place de l'article dès le premier mot
      if (bloc) return bloc; texte.classList.remove('vague', 'floute'); $('.texte-original', texte).hidden = true;
      texte.insertAdjacentHTML('beforeend', `<div class="resume-ia"><h3>${ORBE(20)}L’essentiel en bref</h3><div class="corps-ia"></div><button type="button" class="bouton" id="lire-tout">Lire l’article complet</button><p class="mention-ia"></p></div>`);
      bloc = $('.resume-ia', texte); texte.dataset.etat = 'resume'; $('#b-resumer')?.setAttribute('aria-pressed', 'true');
      $('#lire-tout').onclick = () => { bloc.remove(); $('.texte-original', texte).hidden = false; texte.dataset.etat = ''; $('#b-resumer')?.setAttribute('aria-pressed', 'false'); };
      return bloc;
    };
    const plume = plumeIA(() => $('.corps-ia', poser())), retenus = []; let ouvert = false;
    vague.then(() => { ouvert = true; retenus.splice(0).forEach(plume.recevoir); });
    try {
      const [r] = await Promise.all([appelIA('resume', { article: articlePourIA(a) }, { surTexte: m => ouvert ? plume.recevoir(m) : retenus.push(m) }), vague]);
      await plume.fini(); html = texteIA(r.reponse);
    } catch (e) {
      html = `<p>${esc(a.resume)}</p>`; mention = `${e.message} Voici le résumé déjà rédigé pour cet article.`;
    }
    if (bloc && !bloc.isConnected) return;   // il est déjà retourné à l'article complet
    const deja = plume.ecrit; poser(); $('.corps-ia', bloc).innerHTML = html; $('.corps-ia', bloc).classList.remove('en-direct'); $('.mention-ia', bloc).textContent = mention;
    if (!deja) revelerTexte($('.corps-ia', bloc));
  }
  const articlePourIA = a => ({ titre: a.titre, chapo: a.chapo, resume: a.resume, corps: a.corps });
  function brancherOutilsIA(a) {
    const zone = $('#zone-ia');
    const attente = { simplifier: 'L’IA prépare une explication simple…', faq: 'L’IA prépare les questions…', impact: 'L’IA regarde ce que ça change pour vous…', 'pour-contre': 'L’IA pèse le pour et le contre…', contexte: 'L’IA retrace l’histoire…', approfondir: 'L’IA rassemble le contexte…', quiz: 'L’IA prépare le quiz…', anglais: 'L’IA traduit…', tweet: 'L’IA rédige le message…' };
    $('.onglets-ia').addEventListener('click', e => {
      const t = e.target.closest('[data-groupe]'); if (!t) return;
      $$('.onglets-ia [data-groupe]').forEach(x => x.setAttribute('aria-selected', String(x === t)));
      $$('.choix-ia').forEach(c => { c.hidden = c.dataset.groupe !== t.dataset.groupe; });
    });
    const lancer = async (type, extra = {}) => {
      zone.innerHTML = '<div class="reponse-ia"></div>';
      const finR = reflexionIA($('.reponse-ia', zone), [attente[type] || 'L’IA réfléchit…', 'Lecture de l’article et de ses sources…', 'Recherche sur Internet de ce qui manque…', 'Mise en forme…']);
      try {
        const cite = extra.passage ? `<p class="passage-cite">« ${esc(extra.passage)} »</p>` : '';
        const plume = plumeIA(() => { finR(); zone.innerHTML = `<div class="reponse-ia">${cite}<div class="corps-ia"></div></div>`; return $('.corps-ia', zone); });
        const r = await appelIA('outil', { type, article: articlePourIA(a), ...extra }, { surTexte: plume.recevoir }).finally(finR);
        await plume.fini();
        if (type === 'quiz') return afficherQuiz(r.quiz || []);
        zone.innerHTML = `<div class="reponse-ia">${cite}<div class="corps-ia">${texteIA(r.reponse)}</div>${sourcesWeb(r.sourcesWeb)}</div>${type === 'tweet' ? '<button type="button" class="bouton" id="copier-ia">Copier le message</button>' : ''}<p class="mention-ia">Généré par IA à partir de l’article : vérifiez les points importants dans les sources.</p>`;
        if (!plume.ecrit) revelerTexte($('.corps-ia', zone));
        $('#copier-ia')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${r.reponse.trim()} ${baseSite()}a/${a.id}.html`); toast('Message copié'); } catch { toast('Copie impossible'); } });
      } catch (err) { zone.innerHTML = `<div class="reponse-ia erreur">${esc(err.message)}</div>`; }
    };
    const afficherQuiz = quiz => {
      if (!quiz.length) { zone.innerHTML = '<div class="reponse-ia erreur">L’IA n’a pas pu préparer de quiz. Réessayez.</div>'; return; }
      let points = 0, repondu = 0;
      zone.innerHTML = `<div class="quiz">${quiz.map((q, i) => `<fieldset class="quiz-q" data-i="${i}"><legend>${i + 1}. ${esc(q.question)}</legend><div class="quiz-options">${q.options.map((o, k) => `<button type="button" data-k="${k}">${esc(o)}</button>`).join('')}</div><p class="quiz-expl" hidden>${esc(q.explication)}</p></fieldset>`).join('')}<p class="quiz-score" id="quiz-score" aria-live="polite"></p></div>`;
      zone.querySelector('.quiz').addEventListener('click', e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        const f = b.closest('.quiz-q'); if (f.dataset.fait) return;
        const q = quiz[+f.dataset.i], k = +b.dataset.k; f.dataset.fait = '1'; repondu++;
        f.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (+x.dataset.k === q.bonne) x.classList.add('juste'); });
        if (k === q.bonne) points++; else b.classList.add('faux');
        f.querySelector('.quiz-expl').hidden = false;
        if (repondu === quiz.length) $('#quiz-score').textContent = `Score : ${points} / ${quiz.length} — ${points === quiz.length ? 'parfait !' : points >= quiz.length / 2 ? 'bien joué.' : 'relisez l’article et réessayez.'}`;
      });
    };
    $$('.choix-ia').forEach(groupe => groupe.addEventListener('click', async e => {
      const b = e.target.closest('button[data-ia]'); if (!b) return;
      $$('.choix-ia button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const action = b.dataset.ia;
      if (action === 'resume') { zone.innerHTML = ''; resumerArticle(a, true); return; }
      if (action === 'frise') { window.RFExtras?.frise(zone, articlePourIA(a)); return; }
      if (action === 'expliquer-selection') {
        zone.innerHTML = '<div class="reponse-ia"><p>Sélectionnez un mot ou une phrase dans le texte de l’article : un bouton « Expliquer » apparaîtra juste à côté.</p></div>';
        $('#texte').scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth', block: 'start' }); return;
      }
      if (action === 'question') {
        zone.innerHTML = `<form class="question-article" id="q-article"><label class="cache" for="q-art">Votre question</label><input class="champ" id="q-art" placeholder="Par exemple : quand est-ce disponible en France ?" autocomplete="off"><button class="bouton plein" type="submit">Demander</button></form><div id="rep-question"></div>`;
        $('#q-art').focus();
        $('#q-article').onsubmit = async ev => {
          ev.preventDefault(); const q = $('#q-art').value.trim(); if (!q) return;
          const rep = $('#rep-question');
          rep.innerHTML = '<div class="reponse-ia"></div>';
          const finQ = reflexionIA($('.reponse-ia', rep), ['L’IA lit l’article…', 'Recherche sur Internet si l’article ne suffit pas…', 'Rédaction de la réponse…']);
          try {
            const plume = plumeIA(() => { finQ(); rep.innerHTML = '<div class="reponse-ia"><div class="corps-ia"></div></div>'; return $('.corps-ia', rep); });
            const r = await appelIA('question', { question: `${q} (à propos de l’article « ${a.titre} »)`, articles: [a.id] }, { surTexte: plume.recevoir }).finally(finQ);
            await plume.fini();
            rep.innerHTML = `<div class="reponse-ia"><div class="corps-ia">${texteIA(r.reponse)}</div>${sourcesWeb(r.sourcesWeb)}</div>`;
            if (!plume.ecrit) revelerTexte($('.corps-ia', rep));
          } catch (err) { rep.innerHTML = `<div class="reponse-ia erreur">${esc(err.message)}</div>`; }
        };
        return;
      }
      lancer(action);
    }));
    // Sélection d'un passage du texte : petite bulle « Expliquer avec l'IA »
    const texte = $('#texte');
    let bulle = null;
    const fermer = () => { bulle?.remove(); bulle = null; };
    texte.addEventListener('mouseup', montrerBulle); texte.addEventListener('touchend', () => setTimeout(montrerBulle, 250));
    function montrerBulle() {
      const sel = getSelection(), t = String(sel || '').trim();
      fermer(); if (t.length < 2 || t.length > 300 || !sel.rangeCount) return;
      const r = sel.getRangeAt(0).getBoundingClientRect();
      bulle = document.createElement('button'); bulle.type = 'button'; bulle.className = 'bulle-expliquer lentille';
      bulle.innerHTML = `${ORBE(16)}Expliquer`;
      bulle.style.left = `${Math.max(8, Math.min(innerWidth - 140, r.left + r.width / 2 - 60))}px`; bulle.style.top = `${scrollY + r.top - 46}px`;
      document.body.appendChild(bulle);
      bulle.onclick = () => { fermer(); $('.outils-ia').scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth', block: 'start' }); lancer('expliquer', { passage: t }); };
    }
    addEventListener('hashchange', fermer, { once: true });
    // Galerie : image en grand
    $$('.galerie-img').forEach(b => b.onclick = () => {
      const fond = document.createElement('div'); fond.className = 'visionneuse'; fond.innerHTML = `<img src="${esc(b.dataset.grand)}" alt=""><button type="button" class="icone-bouton" aria-label="Fermer">×</button>`;
      fond.onclick = () => fond.remove(); document.body.appendChild(fond);
    });
    // Produits du comparateur cités dans l'article
    P()?.index().then(idx => {
      const t = norm(`${a.titre} ${(a.corps || []).join(' ')}`);
      // un produit n'est « cité » que si son nom apparaît vraiment (mots entiers), pas un simple bout de mot
      // (avant : « Model » était trouvé dans « modèle », et des voitures s'affichaient sous des articles sans rapport)
      const mot = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const present = (txt, mots) => new RegExp(`(^|[^a-z0-9])${mots.map(mot).join('[\\s-]*')}($|[^a-z0-9])`).test(txt);
      const titreN = norm(a.titre), SUITE = '(?![\\s-]*(?:pro|max|ultra|plus|fe|mini|lite|air|fold|flip|xl|slim|se)(?![a-z0-9]))';
      const fois = (txt, mots) => (txt.match(new RegExp(`(?<![a-z0-9])${mots.map(mot).join('[\\s-]*')}(?![a-z0-9])${SUITE}`, 'g')) || []).length;
      const cites = idx.map(p => {
        const m = norm(p.nom).split(/[\s-]+/).filter(Boolean);
        if (m.length < 2) return null;
        const reste = m.slice(1), distinctif = reste.join('').length >= 4 || reste.some(x => /\d/.test(x));
        if (!distinctif || !present(t, reste) || !(present(t, [m[0]]) || reste.some(x => /\d/.test(x)) && reste.join('').length >= 3)) return null;
        // le sujet de l'article d'abord ; un produit juste évoqué une fois (« face à l'iPhone 18 ») n'est pas le sujet
        const dansTitre = fois(titreN, reste), n = fois(t, reste); return n && (dansTitre || n >= 3) ? { p, rang: dansTitre * 10 + n } : null;
      }).filter(Boolean).sort((x, y) => y.rang - x.rang).slice(0, 3).map(x => x.p);
      const z = $('#produits-cites'); if (!z || !cites.length) return;
      z.innerHTML = `<h2 class="titre-bloc">Les produits de l’article dans le comparateur</h2><div class="liste-produits compacte">${cites.map(P().carteProduit).join('')}</div>`;
    });
  }

  /* ======================= Lecture à voix haute =======================
     1. Voix du site : fichier audio créé à l'avance par une IA de voix libre (Pocket TTS de Kyutai), très naturelle.
     2. Sinon, voix installée sur l'appareil (la plus naturelle disponible). */
  let voixSite = {};                                   // articles qui ont leur fichier audio (audio/index.json)
  const voixDispo = a => !!voixSite[a.id];
  const adresseVoix = a => `audio/${encodeURIComponent(a.id)}.mp3?v=${voixSite[a.id]?.h || ''}`;
  // Le début du fichier est déjà là quand on appuie : la lecture part aussitôt.
  let pret = null;
  function preparerVoix(a, tout = false) {
    if (!voixDispo(a) || navigator.connection?.saveData && !tout) return;
    if (pret?.id !== a.id) { const x = new Audio(); x.preload = tout ? 'auto' : 'metadata'; x.src = adresseVoix(a); pret = { id: a.id, audio: x }; }
    else if (tout && pret.audio.preload !== 'auto') { pret.audio.preload = 'auto'; }
  }
  const lecteurAppareil = (() => {
    const ok = 'speechSynthesis' in window;
    let morceaux = [], i = 0, article = null, barre = null, actif = false, jeton = 0, dernierP = null, echecs = 0;   // jeton : ignore les fins de phrases annulées
    const voixFr = () => ok ? speechSynthesis.getVoices().filter(v => /^fr([-_]|$)/i.test(v.lang)) : [];
    // la voix la plus naturelle disponible : voix « Natural / Online / Premium / Google » d'abord, voix robotiques en dernier
    const note = v => (/natural|neural|online|network|réseau/i.test(v.name) ? 100 : 0) + (/premium|enhanced|améliorée|amelioree|siri/i.test(v.name) ? 80 : 0) + (/google/i.test(v.name) ? 60 : 0)
      + (/denise|vivienne|henri|remy|rémy|eloise|éloïse|amelie|amélie|thomas|audrey|aurelie|aurélie|marie|daniel/i.test(v.name) ? 15 : 0) + (/fr[-_]FR/i.test(v.lang) ? 10 : 0)
      - (/hortense|julie|paul|espeak|compact|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|jacques/i.test(v.name) ? 60 : 0);
    function voix() {
      const liste = voixFr(), choix = memoire.lire('voix', '');
      return liste.find(v => v.name === choix) || [...liste].sort((x, y) => note(y) - note(x))[0] || null;
    }
    function dire(texte, fin) {
      const u = new SpeechSynthesisUtterance(texte), v = voix(), j = jeton;
      if (v) u.voice = v; u.lang = v?.lang || 'fr-FR'; u.rate = Number(memoire.lire('vitesse', '1')) || 1; u.pitch = 1;
      let fini = false;
      const terminer = () => { if (fini || j !== jeton) return; fini = true; fin(); };
      u.onstart = () => { echecs = 0; };
      u.onend = terminer;
      u.onerror = e => {
        if (e.error === 'interrupted' || e.error === 'canceled' || j !== jeton) return;
        // la voix ne marche pas sur cet appareil : on n'enchaîne pas des phrases muettes
        if (++echecs >= 2 && actif) { arreter(); toast('La lecture à voix haute ne fonctionne pas sur cet appareil. Essayez une autre voix dans les réglages.'); return; }
        terminer();
      };
      speechSynthesis.speak(u);
    }
    const couper = () => { jeton++; if (ok) speechSynthesis.cancel(); };
    function suivant() {
      if (!actif) return;
      $$('.texte p.lu-maintenant').forEach(p => p.classList.remove('lu-maintenant'));
      if (i >= morceaux.length) { arreter(); return; }
      const m = morceaux[i];
      if (m.p != null) { const p = $(`.texte-original p[data-i="${m.p}"]`); if (p) { p.classList.add('lu-maintenant'); if (m.p !== dernierP && !mouvementReduit()) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
      dernierP = m.p;
      if (barre) $('.avance i', barre).style.width = `${Math.round(i / morceaux.length * 100)}%`;
      dire(m.t, () => { i++; suivant(); });
    }
    // Chrome coupe les textes trop longs : on lit phrase par phrase
    const phrases = t => String(t).match(/[^.!?…]+[.!?…]*\s*/g)?.reduce((acc, s) => { if (acc.length && (acc[acc.length - 1] + s).length < 220) acc[acc.length - 1] += s; else acc.push(s); return acc; }, []) || [t];
    function lancer(a) {
      if (!ok) { toast('La lecture à voix haute n’est pas disponible sur ce navigateur'); return; }
      if (!voixFr().length && speechSynthesis.getVoices().length) toast('Aucune voix française n’est installée sur cet appareil : la lecture risque d’avoir un accent.');
      const occupe = speechSynthesis.speaking || speechSynthesis.pending;
      couper();
      article = a; i = 0; actif = true; dernierP = null; echecs = 0;
      const paras = Array.isArray(a.corps) && a.corps.length ? a.corps : [a.resume];
      morceaux = [{ t: a.titre }, ...(a.chapo ? [{ t: a.chapo }] : []), ...paras.flatMap((p, k) => phrases(p).map(t => ({ t, p: k })))];
      afficher();
      // iPhone : la première phrase doit partir tout de suite (dans le geste du doigt), sinon Safari refuse de parler.
      // Chrome : juste après une annulation, il faut attendre un instant.
      if (occupe) setTimeout(suivant, 80); else suivant();
      $('#b-ecouter')?.setAttribute('aria-pressed', 'true');
    }
    function arreter() {
      actif = false; couper();
      $$('.texte p.lu-maintenant').forEach(p => p.classList.remove('lu-maintenant'));
      barre?.remove(); barre = null; $('#b-ecouter')?.setAttribute('aria-pressed', 'false');
    }
    function afficher() {
      barre?.remove();
      barre = document.createElement('div'); barre.className = 'lecteur lentille'; barre.setAttribute('role', 'region'); barre.setAttribute('aria-label', 'Lecture à voix haute');
      barre.innerHTML = `<button type="button" class="icone-bouton principal" data-l="pause" aria-label="Pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg></button>
        <div class="infos"><b>${esc(article.titre)}</b><small>${esc(voix()?.name?.replace(/\s*\(.*\)/, '') || 'Voix du téléphone')}</small><div class="avance"><i></i></div></div>
        <label class="cache" for="l-vitesse">Vitesse</label><select id="l-vitesse">${[['0.9', '0,9×'], ['1', '1×'], ['1.2', '1,2×'], ['1.4', '1,4×']].map(([v, t]) => `<option value="${v}"${String(memoire.lire('vitesse', '1')) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <button type="button" class="icone-bouton" data-l="stop" aria-label="Arrêter la lecture"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
      document.body.appendChild(barre);
      let enPause = false;
      barre.addEventListener('click', e => {
        const b = e.target.closest('[data-l]'); if (!b) return;
        if (b.dataset.l === 'stop') return arreter();
        if (!enPause) { actif = false; couper(); enPause = true; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'; b.setAttribute('aria-label', 'Reprendre'); }
        else { actif = true; enPause = false; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>'; b.setAttribute('aria-label', 'Pause'); suivant(); }
      });
      $('#l-vitesse', barre).onchange = e => { memoire.ecrire('vitesse', e.target.value); marquerReglages(); if (actif) { couper(); setTimeout(suivant, 60); } };
    }
    if (ok) { speechSynthesis.getVoices(); speechSynthesis.addEventListener?.('voiceschanged', () => remplirVoix()); }
    function remplirVoix() {
      const sel = $('#choix-voix'); if (!sel) return;
      const choix = memoire.lire('voix', ''), liste = [...voixFr()].sort((x, y) => note(y) - note(x));
      sel.innerHTML = `<option value="">Automatique (la plus naturelle)</option>${liste.map(v => `<option value="${esc(v.name)}"${v.name === choix ? ' selected' : ''}>${esc(v.name.replace(/^Microsoft\s+/, ''))}</option>`).join('')}`;
      if (!liste.length) sel.innerHTML = '<option value="">Aucune voix française sur cet appareil</option>';
    }
    return {
      basculer(a) { if (actif && article?.id === a.id) arreter(); else lancer(a); },
      arreter, remplirVoix, ouvert: () => !!barre, articleId: () => article?.id,
      essai() { if (!ok) return toast('Lecture à voix haute indisponible'); if (actif) arreter(); couper(); dire('Bonjour ! Voici la voix qui lira les articles de Radar Futur.', () => {}); },
      enCours: () => actif
    };
  })();

  const lecteurFichier = (() => {
    let audio = null, barre = null, article = null, segments = [], dernierP = null;
    const temps = s => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    // position approximative de chaque paragraphe dans l'audio (au prorata du nombre de lettres)
    function preparerSegments(a) {
      const paras = Array.isArray(a.corps) && a.corps.length ? a.corps : [a.resume];
      const parts = [[a.titre, null], ...(a.chapo ? [[a.chapo, null]] : []), ...paras.map((t, k) => [t, k])];
      const total = parts.reduce((n, [t]) => n + String(t || '').length, 0) || 1;
      let cumul = 0;
      segments = parts.map(([t, p]) => { cumul += String(t || '').length; return { p, fin: cumul / total }; });
    }
    function surligner() {
      if (!audio || !audio.duration) return;
      const r = audio.currentTime / audio.duration, seg = segments.find(x => r <= x.fin) || segments[segments.length - 1];
      if (seg.p === dernierP) return;
      dernierP = seg.p;
      $$('.texte p.lu-maintenant').forEach(p => p.classList.remove('lu-maintenant'));
      const el = seg.p != null && $(`.texte-original p[data-i="${seg.p}"]`);
      if (el) { el.classList.add('lu-maintenant'); if (!mouvementReduit() && !document.hidden) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    }
    function majBarre() {
      if (!barre || !audio) return;
      const d = audio.duration || voixSite[article.id]?.d || 0;
      $('.temps', barre).textContent = `${temps(audio.currentTime)} / ${temps(d)}`;
      const r = $('input[type=range]', barre); if (!r.matches(':active')) r.value = d ? Math.round(audio.currentTime / d * 1000) : 0;
      const bp = $('[data-l=pause]', barre), etatB = audio.paused ? 'arret' : 'joue'; if (bp.dataset.etat !== etatB) { bp.dataset.etat = etatB; bp.innerHTML = audio.paused ? ICONE_LECTURE : ICONE_PAUSE; }
      $('[data-l=pause]', barre).setAttribute('aria-label', audio.paused ? 'Lecture' : 'Pause');
    }
    function arreter() {
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
      audio = null; barre?.remove(); barre = null; dernierP = null; majEcouter();
      $$('.texte p.lu-maintenant').forEach(p => p.classList.remove('lu-maintenant'));
      $('#b-ecouter')?.setAttribute('aria-pressed', 'false');
      if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
    }
    // suite : quand la voix est faite à la demande, la première phrase part tout de suite et le reste s'enchaîne
    function lancer(a, source, suite) {
      arreter(); lecteurAppareil.arreter();
      article = a; preparerSegments(a);
      audio = !source && pret?.id === a.id ? pret.audio : new Audio(source || adresseVoix(a)); pret = null; let morceau = 0;
      audio.preload = 'auto'; audio.playbackRate = Number(memoire.lire('vitesse', '1')) || 1;
      barre = document.createElement('div'); barre.className = 'lecteur lecteur-fichier lentille'; barre.setAttribute('role', 'region'); barre.setAttribute('aria-label', 'Lecture de l’article');
      barre.innerHTML = `<button type="button" class="icone-bouton principal" data-l="pause" aria-label="Pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg></button>
        <div class="infos"><b>${esc(a.titre)}</b>${a.editions?.length > 1 ? `<div class="lecteur-editions" role="group" aria-label="Les éditions du jour">${a.editions.map(x => `<button type="button" data-edition="${esc(x.id)}" aria-label="${esc(x.dit)}" aria-pressed="${x.id === a.id}">${esc(x.nom)}</button>`).join('')}</div>` : ''}<div class="ligne-temps"><label class="cache" for="l-position">Position dans l’article</label><input type="range" id="l-position" min="0" max="1000" value="0"><small class="temps">0:00</small></div></div>
        <button type="button" class="icone-bouton" data-l="moins" aria-label="Reculer de 15 secondes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 7 6 12l5 5M18 7l-5 5 5 5"/></svg></button>
        <label class="cache" for="l-vitesse">Vitesse</label><select id="l-vitesse">${[['0.9', '0,9×'], ['1', '1×'], ['1.2', '1,2×'], ['1.4', '1,4×'], ['1.7', '1,7×']].map(([v, t]) => `<option value="${v}"${String(memoire.lire('vitesse', '1')) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <button type="button" class="icone-bouton" data-l="stop" aria-label="Arrêter la lecture"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
      document.body.appendChild(barre);
      barre.addEventListener('click', e => {
        const ed = e.target.closest('[data-edition]')?.dataset.edition; if (ed) { if (ed !== a.id) lecteur.basculer(a.editions.find(x => x.id === ed).article()); return; }
        const b = e.target.closest('[data-l]'); if (!b || !audio) return;
        if (b.dataset.l === 'stop') arreter();
        else if (b.dataset.l === 'moins') audio.currentTime = Math.max(0, audio.currentTime - 15);
        else if (audio.paused) audio.play().catch(() => {}); else audio.pause();
      });
      $('input[type=range]', barre).addEventListener('input', e => { if (audio?.duration) audio.currentTime = e.target.value / 1000 * audio.duration; });
      $('#l-vitesse', barre).onchange = e => { memoire.ecrire('vitesse', e.target.value); if (audio) audio.playbackRate = Number(e.target.value); };
      ['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach(t => audio.addEventListener(t, () => { majBarre(); surligner(); majEcouter(); }));
      audio.addEventListener('ended', async () => {
        const cet = audio, prochain = suite?.(++morceau); if (!prochain) return arreter();
        try { const u = await prochain; if (audio !== cet) return; cet.src = u; cet.playbackRate = Number(memoire.lire('vitesse', '1')) || 1; await cet.play(); } catch { if (audio === cet) arreter(); }
      });
      audio.addEventListener('error', () => { arreter(); toast('La voix du site n’a pas pu être chargée. Réessayez dans un instant.'); });
      audio.play().catch(() => { majBarre(); });
      $('#b-ecouter')?.setAttribute('aria-pressed', 'true');
      // commandes sur l'écran verrouillé et dans le centre de contrôle du téléphone
      if ('mediaSession' in navigator) {
        const image = a.image?.url ? new URL(a.image.url, location.href).href : new URL('icones/icone-512.png', location.href).href;
        navigator.mediaSession.metadata = new MediaMetadata({ title: a.titre, artist: 'Radar Futur', album: rubrique(a.rubrique).nom, artwork: [{ src: image, sizes: '512x512' }] });
        const act = (n, f) => { try { navigator.mediaSession.setActionHandler(n, f); } catch { /* action non gérée */ } };
        act('play', () => audio?.play()); act('pause', () => audio?.pause()); act('stop', arreter);
        act('seekbackward', () => { if (audio) audio.currentTime = Math.max(0, audio.currentTime - 15); });
        act('seekforward', () => { if (audio) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 15); });
      }
    }
    return { part: id => audio && article?.id === id && audio.duration ? audio.currentTime / audio.duration : -1, joue: id => !!audio && !audio.paused && article?.id === id,
      basculer(a, source, suite) { if (audio && article?.id === a.id) { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); } else lancer(a, source, suite); }, arreter, ouvert: () => !!barre, articleId: () => article?.id };
  })();

  // Façade. 1. Le fichier préparé à l'avance : il part tout de suite. 2. Pas encore prêt (article qui vient de sortir ou très ancien) :
  // la voix IA est faite par morceaux, en commençant par une phrase courte. La voix de l'appareil n'est plus jamais utilisée.
  const voixDemandees = new Map();
  function decouper(a) {
    const texte = [a.titre, a.chapo, ...(Array.isArray(a.corps) && a.corps.length ? a.corps : [a.resume])].filter(Boolean).join('. ').replace(/\bIA\b/g, 'I.A.').replace(/\s+/g, ' ');
    const phrases = texte.match(/[^.!?…]+[.!?…]+["»)]*\s*|[^.!?…]+$/g) || [texte], morceaux = ['']; let max = 160;
    for (const p of phrases) { if (morceaux.at(-1) && (morceaux.at(-1) + p).length > max) { morceaux.push(''); max = morceaux.length === 2 ? 500 : 1500; } morceaux[morceaux.length - 1] += p; }
    return morceaux.filter(m => m.trim());
  }
  function morceauVoix(a, k) {
    const l = decouper(a); if (k >= l.length) return null;
    const cle = `${a.id}/${k}`; if (!voixDemandees.has(cle)) { const p = creerVoix(l[k]); voixDemandees.set(cle, p); p.catch(() => voixDemandees.delete(cle)); }
    return voixDemandees.get(cle);
  }
  async function creerVoix(texte) {
    if (!assistantURL) throw new Error('La voix du site n’est pas disponible pour le moment.');
    const r = await fetch(assistantURL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'voix', texte }) });
    if (!r.ok) { let m = 'La voix du site n’est pas disponible pour le moment.'; try { m = (await r.json()).erreur || m; } catch { /* réponse audio vide */ } throw new Error(m); }
    return URL.createObjectURL(await r.blob());
  }
  // Les boutons « Écouter » de la page suivent toujours le son : triangle à l'arrêt, deux barres pendant la lecture.
  const ICONE_LECTURE = '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><path d="M8 5v14l11-7z"/></svg>';
  const ICONE_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><rect x="6" y="5" width="4.4" height="14" rx="1.6"/><rect x="13.6" y="5" width="4.4" height="14" rx="1.6"/></svg>';
  function majEcouter() {
    $$('[data-voix]').forEach(b => {
      const joue = lecteurFichier.joue(b.dataset.voix), svg = $('svg', b); if ((b.dataset.joue === '1') === joue) return;
      b.dataset.joue = joue ? '1' : ''; b.setAttribute('aria-pressed', joue); if (svg) svg.outerHTML = joue ? ICONE_PAUSE : ICONE_LECTURE;
    });
  }
  const lecteur = {
    majEcouter, part: id => lecteurFichier.part(id), joue: id => lecteurFichier.joue(id),
    async basculer(a) {
      if (lecteurFichier.ouvert() && lecteurFichier.articleId() === a.id) { lecteurFichier.basculer(a); return; }
      if (voixDispo(a)) { lecteurFichier.basculer(a); return; }
      const b = $('#b-ecouter'); b?.classList.add('chargement');
      try {
        if (!Object.keys(voixSite).length) { await chargerVoix(); if (voixDispo(a)) { lecteurFichier.basculer(a); return; } }
        toast('La voix de cet article arrive…');
        // le morceau suivant se prépare pendant qu'on écoute le précédent
        const premier = morceauVoix(a, 0); morceauVoix(a, 1)?.catch(() => {});
        lecteurFichier.basculer(a, await premier, k => { morceauVoix(a, k + 1)?.catch(() => {}); return morceauVoix(a, k); });
      } catch (e) { toast(e.message); }
      finally { b?.classList.remove('chargement'); }
    },
    arreter() { lecteurFichier.arreter(); lecteurAppareil.arreter(); },
    ouvert: () => lecteurFichier.ouvert() || lecteurAppareil.ouvert(),
    articleId: () => lecteurFichier.articleId() || lecteurAppareil.articleId(),
    remplirVoix: () => lecteurAppareil.remplirVoix(),
    essai: () => lecteurAppareil.essai()
  };

  /* ======================= Tests et comparatifs ======================= */
  // Les comparatifs à deux produits (ancien format) et à plusieurs produits ont la même forme ici
  function normComparatif(c) {
    if (Array.isArray(c.produits)) return c;
    const g = { a: 0, b: 1 };
    return { ...c, produits: [{ id: c.a, nom: c.produitA, note: c.noteA, image: c.imageA }, { id: c.b, nom: c.produitB, note: c.noteB, image: c.imageB }],
      tableau: (c.tableau || []).map(l => ({ critere: l.critere, valeurs: [l.a, l.b], meilleur: g[l.gagnant] ?? -1 })),
      pourQui: [c.pourA, c.pourB], gagnant: g[c.gagnant] ?? -1 };
  }
  const origineTest = t => t.aLaDemande ? 'Analyse du Labo IA' : t.origineNote === 'testeurs' ? 'Moyenne des testeurs' : 'Avis de l’IA';
  // sans photo : le dessin de la famille du produit (une voiture n'est plus illustrée par un téléphone)
  const FAMILLES = [[/robot.*tondeuse|tondeuse.*robot/, 'robot-tondeuse'], [/robot.*aspirateur|aspirateur.*robot/, 'aspirateur-robot'], [/aspirateur|d[ée]froisseur|balai/, 'aspirateur-balai'], [/vélo/, 'velo-electrique'], [/trottinette/, 'trottinette'],
    [/voiture|suv|pick-up|camion|utilitaire|citadine|berline/, 'voiture-electrique'], [/montre|bracelet/, 'montre'], [/smartphone|téléphone/, 'smartphone'], [/tablette/, 'tablette'], [/liseuse/, 'liseuse'], [/portable.*console|console|manette/, 'console'],
    [/mini-pc/, 'mini-pc'], [/ordinateur|pc portable/, 'pc-portable'], [/écouteur/, 'ecouteurs'], [/casque/, 'casque'], [/enceinte|barre de son/, 'enceinte'], [/projecteur/, 'videoprojecteur'], [/tv|télévis/, 'tv'], [/écran|moniteur/, 'ecran-pc'],
    [/photo|objectif|caméra/, 'appareil-photo'], [/drone/, 'drone'], [/ssd|disque/, 'ssd'], [/carte graphique/, 'carte-graphique'], [/processeur/, 'processeur'], [/routeur|wi-?fi|passerelle/, 'routeur-wifi']];
  function dessinTest(cat) {
    const c = String(cat || '').toLowerCase(), f = FAMILLES.find(([re]) => re.test(c));
    return f && window.RFProduits ? window.RFProduits.iconeCat(f[1]) : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>';
  }
  function carteTest(t) {
    const choisi = selection.has(t.id);
    return `<article class="carte-test"><a class="carte-test-lien" href="#/test/${esc(t.id)}">${visuel(t.image, t.id, 'electronique', { dessin: dessinTest(t.categorie) })}<span class="note-coin">${note(t.noteGlobale, 50)}</span>
      <div class="surtitre"><span class="rub">${esc(t.categorie || 'Produit')}</span><span>${origineTest(t)}</span></div><h3>${esc(t.produit)}</h3><p>${esc(t.verdict || t.resume)}</p></a>
      <div class="pied-carte"><span>${dateRelative(t.date)}</span><button type="button" class="bouton-comparer" data-comparer="${esc(t.id)}" aria-pressed="${choisi}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M16 4v16M4 8h8M12 16h8"/></svg>${choisi ? 'Sélectionné' : 'Comparer'}</button></div></article>`;
  }
  function carteComp(c) {
    c = normComparatif(c);
    return `<a class="carte-comp" href="#/comparatif/${esc(c.id)}"><div class="surtitre"><span class="rub">${esc(c.categorie || 'Comparatif')}</span><span>${c.produits.length} produits</span><span>${c.origine === 'presse' ? 'D’après la presse' : 'Analyse IA'}</span></div>
      <div class="participants">${c.produits.slice(0, 6).map((p, i) => `<span class="participant${i === c.gagnant ? ' gagne' : ''}">${note(p.note, 28)}<span class="nom">${esc(p.nom)}</span></span>`).join('')}${c.produits.length > 6 ? `<span class="participant">+${c.produits.length - 6}</span>` : ''}</div>
      <h3>${esc(c.titre)}</h3><p>${esc(c.intro)}</p></a>`;
  }
  // « écouteur », « écouteurs », « casque audio »... : un seul rayon, au lieu de soixante étiquettes d'un seul produit
  const RAYONS = [[/voiture|automobile|\bsuv\b|pick-?up|camion|berline|citadine/, 'voiture'], [/casque(?!.*(moto|v[ée]lo))|[ée]couteur/, 'casque et écouteurs'], [/t[ée]l[ée]viseur|^tv$|^t[ée]l[ée]$/, 'téléviseur'], [/^[ée]cran(?! connect)|moniteur/, 'écran'], [/ordinateur|mini-?pc|^pc/, 'ordinateur'], [/vid[ée]oprojecteur|^projecteur/, 'vidéoprojecteur'], [/robot tondeuse|tondeuse/, 'robot tondeuse'],
    [/aspirateur|lave-?vitre|nettoyeur/, 'aspirateur'], [/enceinte|barre de son/, 'enceinte'], [/montre|bracelet connect/, 'montre'], [/console|manette/, 'console et jeu'], [/appareil photo|objectif|cam[ée]ra(?! de surv)/, 'photo'], [/friteuse|airfryer|four|blender|caf[ée]|cuisine|robot cuis/, 'cuisine'], [/brosse|masque|rasoir|sant[ée]|[ée]pilateur|cheveux/, 'beauté et santé'], [/purificateur|d[ée]shumidificateur|radiateur|ventilateur|climatiseur|d[ée]froisseur|repass/, 'maison'],
    [/v[ée]lo|trottinette/, 'vélo et trottinette'], [/ssd|disque|carte graphique|processeur|clavier|souris|stylet|routeur|passerelle/, 'accessoire informatique'], [/surveillance|[ée]clairage|ampoule|objet connect|[ée]cran connect|serrure/, 'maison connectée'], [/batterie|centrale|chargeur/, 'batterie et énergie']];
  const rayon = c => { const t = String(c || '').toLowerCase().trim(); return RAYONS.find(([r]) => r.test(t))?.[1] || t; };
  // La photo d'un test vient parfois d'un article sans rapport (un portrait pour une bague connectée) : on ne la montre que si son
  // adresse ou sa page nomme le produit. Sinon, le dessin de la famille : mieux vaut aucune photo qu'une fausse.
  const BANALS = /^(pro|max|plus|ultra|mini|air|serie|series|edition|foundation|nouveau|nouvelle|galaxy|active|index|smart|the|avec|pour|gen|generation|electrique|connecte|connectee)$/;
  const photoSure = t => {
    if (!t.produit || !/^https/.test(t.image?.url || '')) return true;
    let ou = t.image.lien || ''; try { ou = decodeURIComponent(`${/wikimedia|wikipedia/.test(t.image.url) ? '' : t.image.url} ${ou}`); } catch { ou = `${t.image.url} ${ou}`; }
    ou = norm(ou).replace(/[^a-z0-9]+/g, '-');
    const mots = norm(t.produit).split(/[^a-z0-9]+/).filter(m => m.length > 2 && !BANALS.test(m) && !/^\d+$/.test(m));
    return !mots.length || mots.some(m => ou.includes(m));
  };
  const parRayon = l => l.map(x => ({ ...x, ...(x.categorie && { categorie: rayon(x.categorie) }), ...(!photoSure(x) && { image: null }) }));
  function puceCategories(liste, base, courante) {
    const nb = {}; for (const x of liste) if (x.categorie) nb[x.categorie] = (nb[x.categorie] || 0) + 1;
    const cats = Object.keys(nb).sort((a, b) => nb[b] - nb[a] || a.localeCompare(b, 'fr'));
    if (cats.length < 2) return '';
    return `<nav class="puces" style="margin-bottom:22px" aria-label="Catégories">${['', ...cats].map(c => `<a class="puce" href="#/${base}${c ? '/' + encodeURIComponent(c) : ''}"${c === (courante || '') ? ' aria-current="true"' : ''}>${c ? esc(c[0].toUpperCase() + c.slice(1)) : 'Tout'} <b>${c ? liste.filter(x => x.categorie === c).length : liste.length}</b></a>`).join('')}</nav>`;
  }
  function pageTests(cat) {
    document.title = 'Tests — Radar Futur';
    const tri = etat.triTests || 'date';
    cat = rayon(cat);
    const liste = etat.tests.filter(t => !cat || t.categorie === cat);
    if (tri === 'note') liste.sort((a, b) => (num(b.noteGlobale) ?? 0) - (num(a.noteGlobale) ?? 0));
    else if (tri === 'testeurs') liste.sort((a, b) => (b.origineNote === 'testeurs') - (a.origineNote === 'testeurs') || (num(b.noteGlobale) ?? 0) - (num(a.noteGlobale) ?? 0));
    main.innerHTML = `<header class="tete-page"><h1>Tests</h1><p>Chaque produit est noté sur 10, critère par critère. Quand des médias l’ont testé, la note est la moyenne de leurs notes ; sinon, c’est l’avis de notre IA à partir des fiches techniques. Sélectionnez plusieurs produits pour les comparer.</p></header>
      ${cat ? '' : '<section class="section" id="bloc-comparateur" style="margin-top:0"></section><div class="tete-section"><h2>Derniers tests</h2><a class="lien-fleche" href="#/comparatifs">Comparatifs</a></div>'}
      ${puceCategories(etat.tests, 'tests', cat)}
      ${liste.length > 1 ? `<div class="filtres"><label class="cache" for="tri-tests">Trier les tests</label><select id="tri-tests"><option value="date"${tri === 'date' ? ' selected' : ''}>Plus récents</option><option value="note"${tri === 'note' ? ' selected' : ''}>Mieux notés</option><option value="testeurs"${tri === 'testeurs' ? ' selected' : ''}>Notés par la presse d’abord</option></select><span class="compteur">${pluriel(liste.length, 'produit')}</span></div>` : ''}
      ${liste.length ? listePlus(liste, carteTest, 'de tests') : vide('Les premiers tests arrivent', 'Dès qu’un nouveau produit apparaît dans l’actualité, sa fiche notée est publiée ici.')}
      ${blocLabo('Un produit manque ?', 'Le Labo IA peut noter n’importe quel produit high-tech en quelques secondes, à partir des tests de la presse et de sa fiche technique.')}`;
    brancherBlocLabo(); brancherSelection(); brancherPlus(); P()?.blocAccueil($('#bloc-comparateur'));
    const st = $('#tri-tests'); if (st) st.onchange = () => { etat.triTests = st.value; etat.affiches = PAR_PAGE; pageTests(cat); };
  }
  function pageComparatifs(cat) {
    document.title = 'Comparatifs — Radar Futur';
    cat = rayon(cat);
    const liste = etat.comparatifs.map(normComparatif).filter(c => !cat || c.categorie === cat);
    main.innerHTML = `<header class="tete-page"><h1>Comparatifs</h1><p>Des produits de la même gamme comparés critère par critère, avec un verdict clair et un questionnaire pour savoir lequel est fait pour vous.</p></header>
      ${puceCategories(etat.comparatifs, 'comparatifs', cat)}
      ${liste.length ? listePlus(liste, carteComp, 'de comparatifs') : vide('Les premiers comparatifs arrivent', 'Ils sont écrits dès que plusieurs produits de la même gamme ont leur fiche notée.')}
      ${blocLabo('Comparer vos propres produits', 'Indiquez deux produits ou plus, séparés par « vs » : le Labo IA les compare, même s’ils ne sont pas sur le site.')}`;
    brancherBlocLabo(); brancherPlus();
  }

  // Contenu d'une fiche notée (pages Test et résultats du Labo)
  function contenuFiche(t, actions = '') {
    const nbPresse = (t.notesPresse || []).length;
    const sources = sourcesUniques(t.sources).filter(s => s.url);
    return `<div class="fiche-tete"><div><div class="surtitre">${t.gamme ? `<span class="marque">${esc(t.gamme)}</span>` : ''}<span class="etiquette-origine">${origineTest(t)}</span></div>
        <h1>${esc(t.titre || t.produit)}</h1>${t.resume ? `<p class="chapo">${esc(t.resume)}</p>` : ''}</div>
      <div class="note-bloc">${note(t.noteGlobale, 118)}<small>${t.origineNote === 'testeurs' ? `Moyenne de ${pluriel(nbPresse, 'test')} de la presse` : 'Note de l’IA, d’après les tests et la fiche technique'}${t.origineNote === 'testeurs' && t.noteIA ? `<br>Avis de l’IA : ${nombre(t.noteIA)}/10` : ''}</small></div></div>
      ${actions}
      ${t.image?.url ? `<figure class="fiche-photo">${imgPhoto(t.image.url, 900, 'loading="lazy" onload="this.parentNode.classList.add(\'ok\');this.parentNode.classList.toggle(\'large\',this.naturalWidth>this.naturalHeight*1.25)"').replace(/onerror="[^"]*"/, 'onerror="if(!this.dataset.d&amp;&amp;this.dataset.o){this.dataset.d=1;this.src=this.dataset.o}else{this.parentNode.remove()}"')}${t.image.auteur ? `<figcaption>${esc(t.image.auteur)}${t.image.licence ? ` · ${esc(t.image.licence)}` : ''}</figcaption>` : ''}</figure>` : ''}
      ${(t.criteres || []).length ? `<h2 class="titre-bloc">Les notes, critère par critère</h2><div class="criteres">${t.criteres.map(c => { const v = Math.max(0, Math.min(10, num(c.note) ?? 0)); return `<div class="critere"><div class="critere-ligne"><span>${esc(c.nom)}</span><span style="color:${couleurNote(v)}">${nombre(v)}/10</span></div><div class="jauge"><i style="width:${v * 10}%;background:${couleurNote(v)}"></i></div>${c.commentaire ? `<p>${esc(c.commentaire)}</p>` : ''}</div>`; }).join('')}</div>` : ''}
      ${(t.pointsForts || []).length || (t.pointsFaibles || []).length ? `<div class="pour-contre"><div class="pour"><h2>Points forts</h2><ul>${(t.pointsForts || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="contre"><h2>Points faibles</h2><ul>${(t.pointsFaibles || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : ''}
      ${(t.caracteristiques || []).length ? `<h2 class="titre-bloc">Fiche technique</h2><table class="table"><tbody>${t.caracteristiques.map(c => `<tr><th>${esc(c.nom)}</th><td>${esc(c.valeur)}</td></tr>`).join('')}${precise(t.prixIndicatif) ? `<tr><th>Prix indicatif</th><td>${esc(t.prixIndicatif)}</td></tr>` : ''}</tbody></table>` : ''}
      ${nbPresse ? `<h2 class="titre-bloc">Les notes des testeurs</h2><div class="notes-presse">${t.notesPresse.map(n => `<span><b>${esc(n.note)}</b>${esc(n.media)}</span>`).join('')}</div>` : ''}
      ${t.verdict ? `<div class="verdict"><h2>Verdict</h2><p>${esc(t.verdict)}</p>${t.pourQui ? `<p class="pour-qui"><b>Pour qui ?</b> ${esc(t.pourQui)}</p>` : ''}</div>` : ''}
      ${sources.length ? `<h2 class="titre-bloc">Sources</h2><ul class="sources">${sources.map(s => { const interne = String(s.url).startsWith('#'); return `<li><a href="${esc(interne ? s.url : lienSur(s.url))}"${interne ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(s.titre)}<small>${esc(s.nom)}</small></a></li>`; }).join('')}</ul>` : ''}`;
  }
  const METHODE = 'Fiche rédigée par l’IA de Radar Futur à partir des tests publiés par la presse, de la fiche technique et de nos articles. Quand des testeurs ont noté le produit, la note affichée est la moyenne de leurs notes ; sinon c’est l’avis de l’IA, qui n’a pas eu le produit en main.';
  function pageTest(id) {
    const t = etat.tests.find(x => x.id === id);
    if (!t) { main.innerHTML = vide('Test introuvable', 'Il a peut-être été retiré du site.<br><a class="bouton" style="margin-top:16px" href="#/tests">Voir tous les tests</a>'); return; }
    document.title = `${t.produit} : test et note — Radar Futur`;
    const comps = etat.comparatifs.map(normComparatif).filter(c => c.produits.some(p => p.id === t.id));
    const arts = etat.articles.filter(a => (t.articles || []).includes(a.id));
    main.innerHTML = `<article class="article" style="width:min(820px,100%)">
      <nav class="fil-ariane" aria-label="Fil d’Ariane"><a href="#/tests">Tests</a><span aria-hidden="true">/</span><a class="rub" href="#/tests/${encodeURIComponent(t.categorie || '')}">${esc(t.categorie || '')}</a></nav>
      ${contenuFiche(t, `<div class="actions-fiche">
        <button type="button" class="bouton" data-comparer="${esc(t.id)}" aria-pressed="${selection.has(t.id)}">${selection.has(t.id) ? 'Au comparateur ✓' : 'Au comparateur'}</button>
        <button type="button" class="bouton" id="b-garder-produit" aria-pressed="${produitsFavoris.has(t.id)}">${produitsFavoris.has(t.id) ? 'Enregistré' : 'Enregistrer'}</button>
        <a class="bouton" href="#/labo/comparer/${encodeURIComponent(t.produit)}|">Comparer à un autre</a>
        <button type="button" class="bouton" id="b-partager">Partager</button>
      </div>`)}
      ${comps.length ? `<h2 class="titre-bloc">Dans nos comparatifs</h2><div class="grille">${comps.map(carteComp).join('')}</div>` : ''}
      ${arts.length ? `<h2 class="titre-bloc">Dans l’actualité</h2><div class="grille">${arts.slice(0, 3).map(carte).join('')}</div>` : ''}
      <p class="avertissement">${METHODE}</p></article>`;
    $('#b-partager').onclick = () => partager(`${t.produit} : test et note`, `test-${t.id}.html`);
    const bg = $('#b-garder-produit');
    bg.onclick = () => { basculerProduit(t.id); const pris = produitsFavoris.has(t.id); bg.setAttribute('aria-pressed', String(pris)); bg.textContent = pris ? 'Enregistré' : 'Enregistrer'; toast(pris ? 'Produit ajouté à vos favoris' : 'Produit retiré de vos favoris'); };
    brancherSelection();
  }

  // Comparaison (comparatifs publiés, comparateur en direct, Labo IA)
  function contenuComparaison(c) {
    const n = c.produits.length;
    // pas de gagnant quand on ne connaît qu'une seule des valeurs ; « 8.5 » s'écrit « 8,5 »
    const compte = l => (l.valeurs || []).filter(v => precise(v) && v !== '—').length > 1, virgule = v => String(v).replace(/^(\d+)\.(\d+)(?=$|\s|\/)/, '$1,$2');
    const listeSources = sourcesUniques(c.sources).filter(s => s.url);
    const lienP = p => p.id && etat.tests.some(t => t.id === p.id) ? `href="#/test/${esc(p.id)}"` : '';
    return `<div class="podium" style="--n:${n}">${c.produits.map((p, i) => `<${lienP(p) ? 'a' : 'div'} ${lienP(p)} class="produit${i === c.gagnant ? ' gagne' : ''}">${i === c.gagnant ? '<span class="choix">Notre choix</span>' : ''}${note(p.note, 68)}<b>${esc(p.nom)}</b></${lienP(p) ? 'a' : 'div'}>`).join('')}</div>
      ${(c.tableau || []).length ? `<div class="table-defile"><table class="table-comp${n < 3 ? ' a-deux' : ''}"><thead><tr><th scope="col">Critère</th>${c.produits.map(p => `<th scope="col">${esc(p.nom)}</th>`).join('')}</tr></thead><tbody>
        ${c.tableau.map(l => `<tr><th scope="row">${esc(l.critere)}</th>${c.produits.map((_, i) => `<td class="${l.meilleur === i && compte(l) ? 'mieux' : ''}">${esc(virgule((l.valeurs || [])[i] ?? '—'))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
      ${(c.pourQui || []).some(Boolean) ? `<h2 class="titre-bloc">Lequel pour qui ?</h2><div class="pour-qui-liste">${c.produits.map((p, i) => c.pourQui[i] ? `<div><b>${esc(p.nom)}</b>${esc(c.pourQui[i])}</div>` : '').join('')}</div>` : ''}
      ${c.verdict ? `<div class="verdict"><h2>Verdict${c.gagnant >= 0 && c.produits[c.gagnant] ? ` : ${esc(c.produits[c.gagnant].nom)}` : ''}</h2><p>${esc(c.verdict)}</p></div>` : ''}
      ${listeSources.length ? `<h2 class="titre-bloc">Sources</h2><ul class="sources">${listeSources.map(s => `<li><a href="${esc(lienSur(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.titre)}<small>${esc(s.nom)}</small></a></li>`).join('')}</ul>` : ''}`;
  }
  function fichesDe(c) { return c.produits.map(p => etat.tests.find(t => t.id === p.id) || { produit: p.nom, noteGlobale: p.note }); }
  function pageComparatif(id) {
    const brut = etat.comparatifs.find(x => x.id === id);
    if (!brut) { main.innerHTML = vide('Comparatif introuvable', '<a href="#/comparatifs">Voir tous les comparatifs</a>'); return; }
    const c = normComparatif(brut);
    document.title = `${c.titre} — Radar Futur`;
    main.innerHTML = `<article class="article" style="width:min(980px,100%)">
      <nav class="fil-ariane" aria-label="Fil d’Ariane"><a href="#/comparatifs">Comparatifs</a><span aria-hidden="true">/</span><a class="rub" href="#/comparatifs/${encodeURIComponent(c.categorie || '')}">${esc(c.categorie || '')}</a></nav>
      <h1>${esc(c.titre)}</h1>${c.intro ? `<p class="chapo">${esc(c.intro)}</p>` : ''}
      <div class="actions-fiche"><button type="button" class="bouton plein" id="b-questionnaire">${ORBE(18)}Lequel est fait pour moi ?</button><button type="button" class="bouton" id="b-partager">Partager</button></div>
      ${contenuComparaison(c)}
      <section class="questionnaire" id="questionnaire" aria-labelledby="t-quest">
        <div class="outils-ia-tete">${ORBE(36)}<div><h2 id="t-quest">Lequel est fait pour moi ?</h2><p>Quelques questions créées par l’IA pour ce comparatif, puis un conseil personnalisé.</p></div></div>
        <div id="zone-quest"><button type="button" class="bouton" id="b-quest-lancer" style="margin-top:14px">Commencer le questionnaire</button></div>
      </section>
      <p class="avertissement">${c.origine === 'presse' ? 'Comparatif réécrit par l’IA de Radar Futur d’après les comparatifs publiés par les médias cités et les fiches notées des produits.' : 'Comparatif réalisé par l’IA de Radar Futur à partir des fiches notées des produits (tests de la presse, fiches techniques). Les produits n’ont pas été eus en main.'}</p></article>`;
    $('#b-partager').onclick = () => partager(c.titre, `comparatif-${c.id}.html`);
    const lancer = () => questionnaire(fichesDe(c), $('#zone-quest'));
    $('#b-questionnaire').onclick = () => { $('#questionnaire').scrollIntoView({ behavior: 'smooth', block: 'start' }); if ($('#b-quest-lancer')) lancer(); };
    $('#b-quest-lancer').onclick = lancer;
  }
  async function questionnaire(fiches, zone) {
    zone.innerHTML = `<div class="reponse-ia" style="margin-top:14px">${ligneIA('questions')}</div>`;
    try {
      const { questions } = await appelIA('formulaire', { produits: fiches });
      if (!Array.isArray(questions) || !questions.length) throw new Error('L’IA n’a pas pu préparer de questions. Réessayez.');
      questions.forEach(q => { q.question = enTexte(q.question); q.options = (Array.isArray(q.options) ? q.options : []).map(enTexte).filter(Boolean); });
      zone.innerHTML = `<form class="form-quest">${questions.map((q, i) => `<div class="question"><fieldset><legend>${esc(q.question)}</legend><div class="options">${q.options.map((o, k) => `<label><input type="radio" name="q${i}" value="${esc(o)}"${k === 0 ? ' required' : ''}><span>${esc(o)}</span></label>`).join('')}</div></fieldset></div>`).join('')}
        <button class="bouton plein" type="submit" style="margin-top:20px">Voir mon conseil</button></form><div class="conseil"></div>`;
      $('.form-quest', zone).onsubmit = async e => {
        e.preventDefault();
        const reponses = {}; questions.forEach((q, i) => { const v = $(`input[name="q${i}"]:checked`, e.target); if (v) reponses[q.question] = v.value; });
        const sortie = $('.conseil', zone);
        sortie.innerHTML = `<div class="reponse-ia" style="margin-top:16px">${ligneIA('selon vos réponses')}</div>`;
        try { const r = await appelIA('conseil', { produits: fiches, reponses }); sortie.innerHTML = `<div class="resume-ia" style="margin-top:16px"><h3>${ORBE(20)}Notre conseil pour vous</h3>${texteIA(r.reponse)}</div>`; sortie.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
        catch (err) { sortie.innerHTML = `<p class="erreur" style="margin-top:16px">${esc(err.message)}</p>`; }
      };
    } catch (e) { zone.innerHTML = `<p class="erreur" style="margin-top:14px">${esc(e.message)}</p><button type="button" class="bouton" style="margin-top:10px" id="b-quest-relance">Réessayer</button>`; $('#b-quest-relance').onclick = () => questionnaire(fiches, zone); }
  }

  /* ======================= Sélection de produits et comparateur en direct ======================= */
  const selection = new Set((memoire.lire('selection', []) || []).filter(Boolean));
  const sauverSelection = () => memoire.ecrire('selection', [...selection]);
  function brancherSelection() {
    $$('[data-comparer]').forEach(b => {
      if (b.dataset.branche) return; b.dataset.branche = '1';
      b.addEventListener('click', e => {
        e.preventDefault(); const id = b.dataset.comparer; navigator.vibrate?.(8);
        if (selection.has(id)) selection.delete(id); else selection.add(id);
        sauverSelection(); majBoutonsSelection(); majPanier();
      });
    });
    majPanier();
  }
  function majBoutonsSelection() {
    $$('[data-comparer]').forEach(b => {
      const pris = selection.has(b.dataset.comparer); b.setAttribute('aria-pressed', String(pris));
      if (b.classList.contains('bouton-comparer')) b.lastChild.textContent = pris ? 'Sélectionné' : 'Comparer';
      else b.textContent = pris ? 'Au comparateur ✓' : 'Au comparateur';
    });
  }
  function majPanier() {
    for (const id of [...selection]) if (!etat.tests.some(t => t.id === id)) selection.delete(id);
    let p = $('#panier');
    if (!selection.size) { p?.remove(); return; }
    if (!p) { p = document.createElement('div'); p.id = 'panier'; p.className = 'panier lentille'; document.body.appendChild(p); }
    const noms = [...selection].map(id => etat.tests.find(t => t.id === id)?.produit).filter(Boolean);
    p.innerHTML = `<span class="noms">${esc(noms.join(', '))}<br><small>${noms.length > 1 ? `${noms.length} produits sélectionnés` : 'Choisissez au moins un autre produit'}</small></span>
      <button type="button" class="icone-bouton" id="panier-vider" aria-label="Vider la sélection"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <button type="button" class="bouton plein" id="panier-comparer"${noms.length < 2 ? ' disabled title="Choisissez au moins deux produits"' : ''}>Comparer</button>`;
    $('#panier-vider').onclick = () => { selection.clear(); sauverSelection(); majBoutonsSelection(); majPanier(); };
    $('#panier-comparer').onclick = () => comparateur([...selection].map(id => etat.tests.find(t => t.id === id)).filter(Boolean));
  }
  async function comparateur(fiches) {
    const f = ouvrirFeuille('Comparateur IA', true);
    const corps = $('.feuille-corps', f);
    corps.innerHTML = etapesIA(['Lecture des fiches notées', 'Comparaison critère par critère', 'Verdict']);
    const minuterie = animerEtapes(corps);
    try {
      const { comparaison: r } = await appelIA('comparer', { produits: fiches });
      arreterEtapes(minuterie);
      if (!r || !Array.isArray(r.tableau)) throw new Error('L’IA n’a pas pu comparer ces produits. Réessayez.');
      const c = { titre: r.titre, intro: r.intro, produits: fiches.map(t => ({ id: t.id, nom: t.produit, note: t.noteGlobale })), tableau: (r.tableau || []).map(l => ({ critere: enTexte(l.critere), valeurs: (l.valeurs || []).map(enTexte), meilleur: ix(l.meilleur) })),
        pourQui: (Array.isArray(r.pourQui) ? r.pourQui : []).map(enTexte), verdict: enTexte(r.verdict), gagnant: ix(r.gagnant) };
      corps.innerHTML = `<h2 style="margin-top:18px;font-size:1.5rem">${esc(c.titre || 'Comparaison')}</h2>${c.intro ? `<p style="margin-top:8px;color:var(--doux)">${esc(c.intro)}</p>` : ''}${contenuComparaison(c)}
        <section class="questionnaire"><div class="outils-ia-tete">${ORBE(32)}<div><h2>Lequel est fait pour moi ?</h2><p>Répondez à quelques questions pour un conseil personnalisé.</p></div></div><div id="zone-quest-direct"><button type="button" class="bouton" style="margin-top:14px" id="quest-direct">Commencer</button></div></section>
        <p class="avertissement">Comparaison générée en direct par l’IA à partir des fiches notées du site.</p>`;
      $('#quest-direct').onclick = () => questionnaire(fiches, $('#zone-quest-direct'));
      enregistrerLabo({ type: 'comparer', titre: c.titre || c.produits.map(p => p.nom).join(' vs '), comparaison: c });
    } catch (e) { arreterEtapes(minuterie); corps.innerHTML = `<p class="erreur" style="margin-top:18px">${esc(e.message)}</p>`; }
  }
  /* Ce que fait l'IA, en une seule petite ligne qui change (« Recherche sur le web », « Réflexion »…). Jamais de liste, jamais le détail. */
  const enBref = e => { e = String(e || ''); return /internet|\bweb\b|presse|prix actuels|modèles et des prix/i.test(e) && !/rien d.utile/i.test(e) ? 'Recherche sur le web' : /je lis|lecture|\blit\b|ouvre ses sources/i.test(e) ? 'Lecture des sources' : /compar/i.test(e) ? 'Comparaison' : /notation|\bnote/i.test(e) ? 'Notation' : /affine|selon vos réponses|choisi/i.test(e) ? 'Personnalisation' : /question suivante|questions/i.test(e) ? 'Préparation des questions' : /cherche|recherche|trouvée|catalogue/i.test(e) ? 'Recherche' : /rédac|rédig|écri|mise en forme|dessin|ordre/i.test(e) ? 'Rédaction' : /connexion/i.test(e) ? 'Connexion' : 'Réflexion'; };
  const ligneIA = t => `<div class="ia-ligne" role="status"><span>${enBref(t)}</span></div>`;
  function suivreLigne(zone) {
    let depuis = performance.now(), minuteur = 0;   // chaque mot reste le temps d'être lu
    return e => { const m = enBref(e); clearTimeout(minuteur); minuteur = setTimeout(() => { const t = $('.ia-ligne span', zone); if (!t || t.textContent === m) return; depuis = performance.now(); if (mouvementReduit()) { t.textContent = m; return; } t.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-5px)' }], { duration: 130, easing: 'ease-in', fill: 'forwards' }).onfinish = x => { t.textContent = m; x.target.cancel(); t.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' }); }; }, Math.max(0, 1100 - (performance.now() - depuis))); };
  }
  const etapesIA = etapes => `<div class="ia-attend">${ligneIA(etapes[0])}</div>`;
  function animerEtapes(zone) { const suivre = suivreLigne(zone); suiviIA.add(suivre); return suivre; }
  const arreterEtapes = s => { if (s) suiviIA.delete(s); };

  /* ======================= Labo IA ======================= */
  let laboHistorique = memoire.lire('labo', []);
  function enregistrerLabo(entree) {
    laboHistorique = [{ ...entree, quand: Date.now(), cle: String(Date.now()) }, ...laboHistorique.filter(x => x.titre !== entree.titre)].slice(0, 12);
    memoire.ecrire('labo', laboHistorique);
  }
  function pageLabo(param) {
    document.title = 'Labo IA — Radar Futur';
    const brut = param.split('/').slice(1).join('/');
    let valeur = brut; try { valeur = decodeURIComponent(brut); } catch { /* lien mal formé */ }
    const mode0 = param.split('/')[0];
    const mode = mode0 === 'comparer' ? 'comparer' : 'noter';
    const produitsInit = mode === 'comparer' ? (valeur ? valeur.split('|') : ['', '']) : [];
    while (mode === 'comparer' && produitsInit.length < 2) produitsInit.push('');
    main.innerHTML = `<div class="labo">
      <header class="tete-page"><img src="images-site/orbe-ia-grande.webp" alt="" width="64" height="64"><h1>Labo IA</h1><p>Notez ou comparez n’importe quel produit high-tech. L’IA cherche les tests de la presse et les fiches techniques sur Internet, puis rédige une analyse.</p></header>
      <div class="labo-portails"><a class="labo-portail portail-explorer" href="#/explorer"><b>Explorer</b><span>Une entreprise, un produit ou une technologie racontés de A à Z : frise, chiffres, anatomie, voyage dans le temps.</span></a>
        <a class="labo-portail portail-conseil" href="#/conseiller"><b>Conseiller d’achat</b><span>Quelques questions sur mesure, et l’IA trouve le produit parfait pour vous : téléphone, voiture, aspirateur…</span></a></div>
      <form class="labo-carte" id="labo-form">
        <div class="segments" role="group" aria-label="Que voulez-vous faire ?"><button type="button" data-mode="noter" aria-pressed="${mode === 'noter'}">Noter un produit</button><button type="button" data-mode="comparer" aria-pressed="${mode === 'comparer'}">Comparer des produits</button></div>
        <div class="labo-champs" id="labo-champs"></div>
        <div class="labo-actions"><button type="button" class="bouton discret" id="labo-ajouter" hidden>+ Ajouter un produit</button><button class="bouton plein" type="submit" id="labo-lancer">Lancer l’analyse</button></div>
        <p class="labo-aide">Astuce : écrivez le nom complet (marque et modèle), par exemple « Samsung Galaxy S25 Ultra ». Les produits déjà testés sur le site sont proposés automatiquement.</p>
      </form>
      <div class="labo-resultat" id="labo-resultat" aria-live="polite"></div>
      <section class="labo-historique" id="labo-historique"></section></div>`;
    const champs = $('#labo-champs');
    let modeActuel = mode;
    const ligne = (v = '', i = 0) => `<div class="ligne-produit"><label class="cache" for="p${i}">Produit ${i + 1}</label><input class="champ" id="p${i}" list="liste-produits" value="${esc(v)}" placeholder="${i ? 'Autre produit' : 'Nom du produit'}" autocomplete="off" required>${modeActuel === 'comparer' && i > 1 ? `<button type="button" class="icone-bouton" data-retirer aria-label="Retirer ce produit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>` : ''}</div>`;
    const dessiner = vals => {
      champs.innerHTML = vals.map(ligne).join('');
      $('#labo-ajouter').hidden = modeActuel !== 'comparer' || vals.length >= 8;
      $('#labo-lancer').textContent = modeActuel === 'comparer' ? 'Comparer' : 'Noter ce produit';
    };
    const valeurs = () => $$('input', champs).map(i => i.value.trim());
    dessiner(mode === 'comparer' ? produitsInit : [valeur || '']);
    $('.segments', $('#labo-form')).addEventListener('click', e => {
      const b = e.target.closest('button[data-mode]'); if (!b) return;
      modeActuel = b.dataset.mode; $$('.segments button', $('#labo-form')).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const v = valeurs().filter(Boolean); dessiner(modeActuel === 'comparer' ? [...v, '', ''].slice(0, Math.max(2, v.length)) : [v[0] || '']);
    });
    $('#labo-ajouter').onclick = () => { dessiner([...valeurs(), '']); $$('input', champs).at(-1).focus(); };
    champs.addEventListener('click', e => { if (e.target.closest('[data-retirer]')) { e.target.closest('.ligne-produit').remove(); dessiner(valeurs()); } });
    $('#labo-form').onsubmit = e => { e.preventDefault(); const v = valeurs().filter(Boolean); if (modeActuel === 'comparer' && v.length < 2) { toast('Indiquez au moins deux produits'); return; } analyserLabo(modeActuel, v); };
    dessinerHistorique();
    if (valeur && (mode === 'noter' || produitsInit.filter(Boolean).length >= 2)) analyserLabo(mode, mode === 'noter' ? [valeur] : produitsInit.filter(Boolean));
  }
  function dessinerHistorique() {
    const h = $('#labo-historique'); if (!h) return;
    h.innerHTML = laboHistorique.length ? `<div class="tete-section"><h2>Vos dernières analyses</h2><button type="button" class="lien-fleche" style="border:0;background:none" id="labo-effacer">Effacer</button></div><ul>${laboHistorique.map(x => `<li><button type="button" class="ouvrir" data-cle="${esc(x.cle)}">${esc(x.titre)}<small>${x.type === 'noter' ? 'Note' : 'Comparaison'} · ${dateRelative(new Date(x.quand).toISOString())}</small></button></li>`).join('')}</ul>` : '';
    $('#labo-effacer')?.addEventListener('click', () => { laboHistorique = []; memoire.ecrire('labo', []); dessinerHistorique(); });
    h.onclick = e => { const b = e.target.closest('.ouvrir'); if (!b) return; const x = laboHistorique.find(y => y.cle === b.dataset.cle); if (x) { afficherResultatLabo(x); $('#labo-resultat').scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
  }
  function afficherResultatLabo(x) {
    const zone = $('#labo-resultat'); if (!zone) return;
    if (x.type === 'noter') {
      zone.innerHTML = `<article class="labo-carte">${contenuFiche(x.fiche)}<div class="actions-fiche"><a class="bouton" href="#/labo/comparer/${encodeURIComponent(x.fiche.produit)}|">Comparer à un autre</a><button type="button" class="bouton" data-partager-labo="#/labo/noter/${encodeURIComponent(x.fiche.produit)}">Partager</button></div><p class="avertissement">Analyse générée à la demande par l’IA, à partir des titres des tests publiés par la presse et de la fiche technique trouvés sur Internet. L’IA n’a pas eu le produit en main : vérifiez les sources.</p></article>`;
    } else {
      const c = x.comparaison;
      zone.innerHTML = `<article class="labo-carte"><h2 style="font-size:1.6rem">${esc(c.titre || 'Comparaison')}</h2>${c.intro ? `<p style="margin-top:8px;color:var(--doux)">${esc(c.intro)}</p>` : ''}${contenuComparaison(c)}<div class="actions-fiche"><button type="button" class="bouton" data-partager-labo="#/labo/comparer/${c.produits.map(p => encodeURIComponent(p.nom)).join('|')}">Partager cette comparaison</button></div><p class="avertissement">Comparaison générée par l’IA à partir des fiches du site et des informations trouvées sur Internet. Les produits n’ont pas été eus en main.</p></article>`;
    }
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-partager-labo]'); if (!b) return;
    const url = baseSite() + b.dataset.partagerLabo, titre = $('#labo-resultat h1, #labo-resultat h2')?.textContent || 'Analyse du Labo IA';
    try { if (navigator.share) await navigator.share({ title: titre, text: `${titre} — Labo IA de Radar Futur`, url }); else { await navigator.clipboard.writeText(url); toast('Lien copié : il relance la même analyse'); } } catch { /* partage annulé */ }
  });
  async function analyserLabo(mode, noms) {
    const zone = $('#labo-resultat'); if (!zone) return;
    const bouton = $('#labo-lancer'); bouton.disabled = true;
    zone.innerHTML = etapesIA(mode === 'noter'
      ? [`Recherche des tests de « ${noms[0]} » dans la presse`, 'Lecture de la fiche technique', 'Notation critère par critère', 'Rédaction de la fiche']
      : [`Recherche d’informations sur ${pluriel(noms.length, 'produit')}`, 'Lecture des tests et fiches techniques', 'Comparaison critère par critère', 'Verdict']);
    zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const minuterie = animerEtapes(zone, 3200);
    document.body.classList.add('ia-reflechit');
    try {
      if (mode === 'noter') {
        const r = await appelIA('noter', { produit: noms[0] });
        if (!r || !r.fiche) throw new Error('L’IA n’a pas pu analyser ce produit. Vérifiez son nom et réessayez.');
        if (r.dejaPublie && r.fiche?.id && etat.tests.some(t => t.id === r.fiche.id)) { location.hash = `#/test/${encodeURIComponent(r.fiche.id)}`; return; }
        const x = { type: 'noter', titre: r.fiche.produit || noms[0], fiche: r.fiche };
        enregistrerLabo(x); afficherResultatLabo(x);
      } else {
        const { comparaison: r } = await appelIA('comparer-libre', { produits: noms });
        if (!r || !Array.isArray(r.tableau)) throw new Error('L’IA n’a pas pu comparer ces produits. Réessayez.');
        const produits = (r.produits && r.produits.length === noms.length ? r.produits : noms.map(n => ({ nom: n }))).map((p, i) => {
          const t = etat.tests.find(x => norm(x.produit) === norm(noms[i]));
          return { id: t?.id, nom: p.nom || noms[i], note: p.note ?? t?.noteGlobale };
        });
        const c = { titre: r.titre, intro: r.intro, produits, tableau: (r.tableau || []).map(l => ({ critere: enTexte(l.critere), valeurs: (l.valeurs || []).map(enTexte), meilleur: ix(l.meilleur) })), pourQui: (r.pourQui || []).map(enTexte), verdict: enTexte(r.verdict), gagnant: ix(r.gagnant), sources: r.sources || [] };
        const x = { type: 'comparer', titre: c.titre || noms.join(' vs '), comparaison: c };
        enregistrerLabo(x); afficherResultatLabo(x);
      }
      dessinerHistorique();
    } catch (e) {
      zone.innerHTML = `<div class="erreur">${esc(e.message)}</div>`;
    } finally { arreterEtapes(minuterie); document.body.classList.remove('ia-reflechit'); if (bouton) bouton.disabled = false; }
  }

  /* ======================= Favoris et historique ======================= */
  function pageFavoris(onglet) {
    document.title = 'Mes favoris — Radar Futur';
    const histo = onglet === 'historique';
    const parId = new Map(etat.articles.map(a => [a.id, a]));
    const liste = histo
      ? etat.articles.filter(a => lus[a.id]).sort((a, b) => lus[b.id] - lus[a.id])
      : recentsDabord([...favoris].map(id => parId.get(id) || copiesFavoris[id]).filter(Boolean));
    const produits = [...produitsFavoris].map(id => etat.tests.find(t => t.id === id)).filter(Boolean);
    main.innerHTML = `<header class="tete-page"><h1>${histo ? 'Historique' : 'Mes favoris'}</h1><p>Gardés dans ce navigateur, sans compte.</p></header>
      <nav class="puces" style="margin-bottom:22px"><a class="puce" href="#/favoris"${!histo ? ' aria-current="true"' : ''}>Favoris <b>${favoris.size + produitsFavoris.size}</b></a><a class="puce" href="#/favoris/historique"${histo ? ' aria-current="true"' : ''}>Déjà lus <b>${Object.keys(lus).length}</b></a></nav>
      ${liste.length ? `<div class="grille">${liste.map(carte).join('')}</div>` : vide(histo ? 'Aucun article lu pour l’instant' : 'Aucun favori pour l’instant', histo ? 'Les articles que vous ouvrez apparaissent ici.' : 'Dans un article, touchez « Enregistrer » pour le retrouver ici, même sans connexion.')}
      ${!histo && produits.length ? `<section class="section"><div class="tete-section"><h2>Produits enregistrés</h2></div><div class="rangee">${produits.map(carteTest).join('')}</div></section>` : ''}
      ${selection.size ? `<section class="section"><div class="tete-section"><h2>Votre sélection à comparer</h2></div><div class="rangee">${[...selection].map(id => etat.tests.find(t => t.id === id)).filter(Boolean).map(carteTest).join('')}</div></section>` : ''}`;
    brancherSelection();
  }

  /* ======================= Le radar ======================= */
  let radarFiltre = null;
  function radarHTML() {
    radarFiltre = null;
    const C = 250, R = 210, rubs = etat.rubriques, n = rubs.length, pas = 360 / n;
    const recents = etat.articles.filter(a => age(a) < 24 * 10).slice(0, 140);
    const pol = (r, deg) => { const t = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(t), C + r * Math.sin(t)]; };
    let secteurs = '', noms = '', points = '';
    rubs.forEach((r, i) => {
      const [x, y] = pol(R, i * pas), [x2, y2] = pol(R, (i + 1) * pas), [lx, ly] = pol(R + 24, i * pas + pas / 2);
      secteurs += `<path class="secteur" data-rub="${esc(r.id)}" d="M${C} ${C}L${x.toFixed(1)} ${y.toFixed(1)}A${R} ${R} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}Z"/><line class="axe" x1="${C}" y1="${C}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
      noms += `<text class="secteur-nom" data-rub="${esc(r.id)}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="middle">${esc(r.court)}</text>`;
    });
    recents.forEach(a => {
      const i = Math.max(0, rubs.findIndex(r => r.id === a.rubrique));
      const [x, y] = pol(28 + Math.min(age(a) / 240, 1) * (R - 40), i * pas + 5 + (hash(a.id) % 1000) / 1000 * (pas - 10));
      points += `<g class="cible" data-rub="${esc(a.rubrique)}"><circle class="point${a.niveau === 'exceptionnel' ? ' fort' : ''}" tabindex="0" role="link" aria-label="${esc(a.titre)}" data-id="${esc(a.id)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(3 + (a.score || 30) / 28).toFixed(1)}"/></g>`;
    });
    const balai = `M${C} ${C}L${C} ${C - R}A${R} ${R} 0 0 1 ${(C + R * Math.sin(Math.PI / 5)).toFixed(1)} ${(C - R * Math.cos(Math.PI / 5)).toFixed(1)}Z`;
    const compte = id => etat.articles.filter(a => a.rubrique === id && age(a) < 240).length;
    return `<div class="radar-bloc">
      <div class="radar-texte"><h2>Le radar</h2><p>Chaque point est une actualité des dix derniers jours : plus il est près du centre, plus elle est récente. Touchez une zone pour voir ses articles.</p>
        <ul class="radar-liste">${rubs.map(r => `<li><button type="button" data-rub="${esc(r.id)}" aria-pressed="false">${esc(r.court)}<b>${compte(r.id)}</b></button></li>`).join('')}</ul>
        <div class="radar-resultats" id="radar-resultats"></div></div>
      <div class="radar" id="radar"><svg viewBox="-20 -20 540 540" role="group" aria-label="Radar des actualités">
        <defs><linearGradient id="radar-balai" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--accent)" stop-opacity="0"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".28"/></linearGradient></defs>
        ${[70, 140, R].map(r => `<circle class="anneau" cx="${C}" cy="${C}" r="${r}"/>`).join('')}${secteurs}${noms}
        <g class="balayage"><path class="balai-zone" d="${balai}"/><line class="balai-trait" x1="${C}" y1="${C}" x2="${C}" y2="${C - R}"/></g>
        ${points}<circle class="centre" cx="${C}" cy="${C}" r="5"/></svg>
        <div class="radar-bulle" id="radar-bulle" hidden></div></div></div>`;
  }
  function brancherRadar() {
    const radar = $('#radar'); if (!radar) return;
    const svg = $('svg', radar), bulle = $('#radar-bulle'), res = $('#radar-resultats');
    const filtrerRub = rub => {
      radarFiltre = radarFiltre === rub ? null : rub;
      $$('.secteur, .secteur-nom', svg).forEach(el => el.classList.toggle('actif', el.dataset.rub === radarFiltre));
      $$('.cible', svg).forEach(g => { g.classList.toggle('eteint', !!radarFiltre && g.dataset.rub !== radarFiltre); g.classList.toggle('allume', g.dataset.rub === radarFiltre); });
      $$('.radar-liste button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rub === radarFiltre)));
      const arts = radarFiltre ? recentsDabord(etat.articles.filter(a => a.rubrique === radarFiltre)).slice(0, 4) : [];
      res.innerHTML = arts.map(a => `<a href="${lienArticle(a)}">${esc(a.titre)}<small>${dateRelative(a.date)}</small></a>`).join('') + (radarFiltre ? `<a href="#/rubrique/${esc(radarFiltre)}" class="lien-fleche">Toute la rubrique ${esc(rubrique(radarFiltre).nom)}</a>` : '');
    };
    svg.addEventListener('click', e => {
      const p = e.target.closest('.point'); if (p) { location.hash = `#/article/${encodeURIComponent(p.dataset.id)}`; return; }
      const s = e.target.closest('.secteur'); if (s) filtrerRub(s.dataset.rub);
    });
    $('.radar-liste').addEventListener('click', e => { const b = e.target.closest('button'); if (b) filtrerRub(b.dataset.rub); });
    const montrer = el => {
      const a = etat.articles.find(x => x.id === el.dataset.id); if (!a) return;
      const r = radar.getBoundingClientRect(), p = el.getBoundingClientRect();
      bulle.innerHTML = `<small>${esc(rubrique(a.rubrique).court)} · ${dateRelative(a.date)}</small>${esc(a.titre)}`;
      bulle.style.left = `${p.left - r.left + p.width / 2}px`; bulle.style.top = `${p.top - r.top}px`; bulle.hidden = false;
    };
    svg.addEventListener('pointerover', e => { if (e.target.matches('.point')) montrer(e.target); });
    svg.addEventListener('focusin', e => { if (e.target.matches('.point')) montrer(e.target); });
    svg.addEventListener('pointerout', e => { if (e.target.matches('.point')) bulle.hidden = true; });
    svg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.point')) location.hash = `#/article/${encodeURIComponent(e.target.dataset.id)}`; });
    // le balayage ne tourne que lorsque le radar est visible à l'écran
    if (mouvementReduit()) return;
    const balayage = $('.balayage', svg);
    let angle = 0, dernier = 0, visible = false, boucle = 0;
    const tourner = t => { angle = (angle + (dernier ? Math.min(t - dernier, 100) : 0) * .045) % 360; dernier = t; balayage.setAttribute('transform', `rotate(${angle.toFixed(1)} 250 250)`); boucle = visible && document.contains(svg) ? requestAnimationFrame(tourner) : 0; };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !boucle) { dernier = 0; boucle = requestAnimationFrame(tourner); } }).observe(radar);
  }

  /* ======================= Feuilles (réglages, comparateur) ======================= */
  const voile = $('#voile');
  let feuilleOuverte = null, focusAvant = null;
  function ouvrirFeuille(titre, large) {
    fermerFeuille();
    focusAvant = document.activeElement;
    const f = document.createElement('section');
    f.className = `feuille${large ? ' large' : ''}`; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true'); f.setAttribute('aria-label', titre); f.dataset.temporaire = '1';
    f.innerHTML = `<div class="feuille-tete"><h2>${esc(titre)}</h2><button type="button" class="icone-bouton" data-fermer aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="feuille-corps"></div>`;
    document.body.appendChild(f); voile.hidden = false; feuilleOuverte = f; document.body.style.overflow = 'hidden';
    $('[data-fermer]', f).focus();
    return f;
  }
  let accueilARefaire = false;
  function montrerFeuille(f) { fermerFeuille(); focusAvant = document.activeElement; f.hidden = false; voile.hidden = false; feuilleOuverte = f; document.body.style.overflow = 'hidden'; $('[data-fermer]', f)?.focus(); }
  function fermerFeuille() {
    if (!feuilleOuverte) return;
    if (feuilleOuverte.dataset.temporaire) feuilleOuverte.remove(); else feuilleOuverte.hidden = true;
    feuilleOuverte = null; voile.hidden = true; document.body.style.overflow = '';
    if (accueilARefaire) { accueilARefaire = false; if (!location.hash || location.hash === '#/' || location.hash === '#') router(true); }
    $('#bouton-reglages').setAttribute('aria-expanded', 'false');
    focusAvant?.focus?.();
  }
  voile.addEventListener('click', fermerFeuille);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !feuilleOuverte) return;
    const f = $$('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])', feuilleOuverte).filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const premier = f[0], dernier = f[f.length - 1];
    if (!feuilleOuverte.contains(document.activeElement)) { e.preventDefault(); premier.focus(); }
    else if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
  });
  document.addEventListener('click', e => { if (e.target.closest('.feuille [data-fermer]')) fermerFeuille(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (feuilleOuverte) fermerFeuille(); else if (!$('#assistant')?.hidden) basculerAssistant(false); } });

  /* ======================= Réglages ======================= */
  const panneauReglages = $('#reglages');
  const valeurReglage = cle => cle === 'source-voix' ? memoire.lire('source-voix', 'site') : cle === 'vitesse' ? String(memoire.lire('vitesse', '1')) : (racine.dataset[cle] || { theme: 'auto', taille: 'normal', verre: 'oui', lecture: 'non', police: 'classique' }[cle]);
  function marquerReglages() {
    $$('.segments[data-reglage]', panneauReglages).forEach(s => $$('button', s).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.valeur === valeurReglage(s.dataset.reglage)))));
    const cc = $('#choix-couleur'), c = racine.dataset.couleur, demain = new Date(Date.now() + 864e5);
    if (cc) {
      cc.innerHTML = [['signal', 'D’origine', 'conic-gradient(from 210deg, #ff7a30, #ff3d9a, #7b52ff, #ff7a30)'], ['jour', 'Chaque jour', `conic-gradient(${[0, 45, 90, 135, 180, 225, 270, 315, 360].map(pastille).join(',')})`], ...COULEURS_SITE.map(([id, nom, h]) => [id, nom, pastille(h)])]
        .map(([id, nom, fond]) => `<button type="button" role="radio" data-couleur="${id}" aria-checked="${c === id}"><i style="background:${fond}"></i><span>${nom}</span></button>`).join('');
      $('#aide-couleur').innerHTML = c === 'jour' ? `Le site change de couleur tout seul, tous les matins. <span class="jour-couleur"><i style="background:${pastille(teinteDuJour())}"></i>aujourd’hui</span> <span class="jour-couleur"><i style="background:${pastille(teinteDuJour(demain))}"></i>demain</span>` : c === 'signal' ? 'Les couleurs du logo : orange, rose et violet.' : 'Cette couleur reste jusqu’à ce que vous en changiez.';
    }
    const cr = $('#choix-rubriques');
    if (cr) cr.innerHTML = etat.rubriques.map(r => `<button type="button" class="puce" data-rub="${esc(r.id)}" aria-pressed="${!masquees.has(r.id)}">${esc(r.court)}</button>`).join('');
  }
  /* Couleur du jour : la teinte avance de 24° chaque jour. Même clarté perçue quelle que soit la teinte (OKLCH),
     puis on ajuste jusqu'à un contraste d'au moins 4,6 : le texte reste lisible tous les jours. */
  const oklch = (l, c, h) => {
    const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180);
    const L = (l + .3963377774 * a + .2158037573 * b) ** 3, M = (l - .1055613458 * a - .0638541728 * b) ** 3, S = (l - .0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * L - 3.3077115913 * M + .2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - .3413193965 * S, -.0041960863 * L - .7034186147 * M + 1.707614701 * S];
  };
  const dansEcran = (l, c, h) => { let x = oklch(l, c, h); while (c > 0 && x.some(v => v < -.001 || v > 1.001)) { c -= .005; x = oklch(l, c, h); } return x.map(v => Math.max(0, Math.min(1, v))); };
  const eclatOk = x => .2126 * x[0] + .7152 * x[1] + .0722 * x[2];
  const contrasteOk = (x, y) => { const [a, b] = [eclatOk(x), eclatOk(y)].sort((p, q) => q - p); return (a + .05) / (b + .05); };
  const rvbOk = x => x.map(v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055))).join(', ');
  const FOND_CLAIR = [.84, .85, .86], FOND_SOMBRE = [.014, .016, .018];
  function lisible(l, c, h, fond, sens) { let x = dansEcran(l, c, h); while (contrasteOk(x, fond) < 4.6 && l > .2 && l < .97) { l += sens * .01; x = dansEcran(l, c, h); } return x; }
  function teinteDuJour(date = new Date()) {
    const n = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2026, 0, 1)) / 864e5), x = (45 + n * 24) % 300;
    return x < 68 ? x : x + 60;   // on saute les jaunes : foncés pour rester lisibles, ils virent au kaki
  }
  // Couleurs au choix : nom affiché et teinte
  const COULEURS_SITE = [['rouge', 'Rouge', 25], ['orange', 'Orange', 50], ['vert', 'Vert', 150], ['turquoise', 'Turquoise', 190], ['bleu', 'Bleu', 255], ['violet', 'Violet', 298], ['rose', 'Rose', 352]];
  const pastille = h => `rgb(${rvbOk(dansEcran(.68, .18, h))})`;
  function stylesCouleur(h) {
    const c = lisible(.55, .17, h, FOND_CLAIR, -1), s = lisible(.76, .15, h, FOND_SOMBRE, 1), v = d => rvbOk(dansEcran(.64, .19, h + d));
    const clair = `--accent: rgb(${rvbOk(c)}); --accent-texte: rgb(${rvbOk(c)}); --sur-accent: #fff; --accent-voile: rgba(${rvbOk(c)}, .1)`, sombre = `--accent: rgb(${rvbOk(s)}); --accent-texte: rgb(${rvbOk(s)}); --sur-accent: #101214; --accent-voile: rgba(${rvbOk(s)}, .14)`;
    const vives = `--c-cyan: ${v(-60)}; --c-violet: ${v(-25)}; --c-rose: ${v(25)}; --c-orange: ${v(0)}`;
    return `:root:not([data-couleur="signal"]) { ${clair}; ${vives} } @media (prefers-color-scheme: dark) { :root:not([data-couleur="signal"]):not([data-theme="clair"]) { ${sombre} } } :root:not([data-couleur="signal"])[data-theme="sombre"] { ${sombre} }`;
  }
  function appliquerCouleur() {
    let s = document.getElementById('couleur-jour');
    const c = racine.dataset.couleur, fixe = COULEURS_SITE.find(x => x[0] === c);
    if (c !== 'jour' && !fixe) { racine.dataset.couleur = 'signal'; s?.remove(); return; }
    const css = stylesCouleur(fixe ? fixe[2] : teinteDuJour()); if (!s) { s = document.createElement('style'); s.id = 'couleur-jour'; document.head.appendChild(s); }
    if (s.textContent !== css) s.textContent = css;
    memoire.ecrire('couleur-css', css);
  }
  appliquerCouleur();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) appliquerCouleur(); });   // une appli laissée ouverte change aussi de couleur le lendemain
  function appliquerTheme() {
    const t = racine.dataset.theme, sombre = t === 'sombre' || (t !== 'clair' && matchMedia('(prefers-color-scheme: dark)').matches);
    $$('meta[name="theme-color"]').forEach(m => { m.setAttribute('content', sombre ? '#050918' : '#eef1fa'); m.removeAttribute('media'); });
  }
  appliquerTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', appliquerTheme);
  $('#bouton-reglages').onclick = () => { marquerReglages(); lecteur.remplirVoix(); majAideInstaller(); montrerFeuille(panneauReglages); $('#bouton-reglages').setAttribute('aria-expanded', 'true'); };
  panneauReglages.addEventListener('click', e => {
    const r = e.target.closest('#choix-rubriques button[data-rub]');
    if (r) {
      if (masquees.has(r.dataset.rub)) masquees.delete(r.dataset.rub); else if (masquees.size < etat.rubriques.length - 1) masquees.add(r.dataset.rub); else return toast('Gardez au moins une rubrique');
      memoire.ecrire('rubriques-masquees', [...masquees]); marquerReglages();
      accueilARefaire = true;   // l'accueil sera remis à jour à la fermeture des réglages (pas pendant : la page sous le panneau disparaissait)
      return;
    }
    const teinte = e.target.closest('#choix-couleur button');
    if (teinte) { racine.dataset.couleur = teinte.dataset.couleur; memoire.ecrire('couleur', teinte.dataset.couleur); appliquerCouleur(); marquerReglages(); $(`#choix-couleur [data-couleur="${teinte.dataset.couleur}"]`)?.focus({ preventScroll: true }); return; }
    const b = e.target.closest('.segments button'); if (!b) return;
    const cle = b.closest('.segments').dataset.reglage, val = b.dataset.valeur;
    memoire.ecrire(cle, val);
    if (cle !== 'vitesse' && cle !== 'source-voix') racine.dataset[cle] = val;
    if (cle === 'source-voix') lecteur.arreter();
    if (cle === 'theme') appliquerTheme();
    if (cle === 'verre') lentilles.actualiser();
    marquerReglages();
  });
  const choixVoix = $('#choix-voix'); if (choixVoix) choixVoix.onchange = e => { memoire.ecrire('voix', e.target.value); lecteur.essai(); };
  $('#essai-voix')?.addEventListener('click', () => lecteur.essai());
  /* La fenêtre de partage d'Android montre l'icône que le téléphone a retenue pour l'adresse EXACTE du site.
     On se place un instant à cette adresse et on redéclare l'icône : il remplace alors l'ancienne. */
  const poserIcone = v => { document.querySelectorAll('link[rel="icon"]').forEach(l => l.remove()); for (const [f, t] of [['icone-192', '192x192'], ['favicon-64', '64x64']]) { const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/png'; l.sizes = t; l.href = `icones/${f}.png?v=${v}`; document.head.appendChild(l); } };
  async function rafraichirIcone() {
    const avant = location.href, etatAvant = history.state;
    try { history.replaceState(etatAvant, '', baseSite()); poserIcone(`planete-${Date.now()}`); await new Promise(ok => setTimeout(ok, 900)); } catch { /* sans gravité : seule l'icône du partage en dépend */ }
    finally { try { history.replaceState(etatAvant, '', avant.replace(/\?source=application/, '')); } catch { /* idem */ } }
  }
  // une seule fois par appareil, dès l'ouverture : l'icône est déjà bonne quand on partage
  addEventListener('load', () => { if (memoire.lire('icone-planete', 0) === 2 || (location.hash && location.hash !== '#/')) return; setTimeout(() => rafraichirIcone().then(() => memoire.ecrire('icone-planete', 2)), 2500); });
  $('#partager-site')?.addEventListener('click', async () => {
    const url = baseSite();
    await rafraichirIcone();
    try { if (navigator.share) await navigator.share({ title: 'Radar Futur', text: 'L’actualité high-tech expliquée par l’IA, avec des tests et un Labo pour comparer les produits.', url }); else { await navigator.clipboard.writeText(url); toast('Lien du site copié'); } } catch { /* partage annulé */ }
  });
  $('#effacer-historique').onclick = () => { lus = {}; memoire.ecrire('lus', {}); toast('Historique effacé'); };

  /* ======================= Verre liquide : vraie lentille =======================
     Pour chaque barre en verre, une carte de déplacement est calculée selon sa forme exacte :
     le fond est courbé près des bords comme à travers un verre épais (Chromium uniquement ; ailleurs, verre dépoli). */
  const lentilles = (() => {
    const possible = () => racine.dataset.verre !== 'non' && !matchMedia('(prefers-reduced-motion: reduce)').matches
      && CSS.supports('-webkit-app-region', 'inherit') && CSS.supports('backdrop-filter', 'url(#x)') && !matchMedia('(prefers-reduced-transparency: reduce)').matches
      && !(navigator.deviceMemory && navigator.deviceMemory < 4);   // petits téléphones : simple verre dépoli, plus fluide
    const cartes = new Map(); let num = 0;
    const sdf = (px, py, dx, dy, r) => { const qx = Math.abs(px) - dx + r, qy = Math.abs(py) - dy + r; return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; };
    const profil = x => Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 4)));
    function carte(L, H, R, bord) {
      const cle = `${L}x${H}x${R}x${bord}`; if (cartes.has(cle)) return cartes.get(cle);
      const k = Math.min(1, Math.sqrt(90000 / (L * H))), w = Math.max(8, Math.round(L * k)), h = Math.max(8, Math.round(H * k)), r = Math.min(R * k, w / 2, h / 2), b = Math.max(2, bord * k);
      const dx = w / 2, dy = h / 2, v = new Float32Array(w * h * 2); let max = 1e-4;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const cx = x + .5 - dx, cy = y + .5 - dy, d = sdf(cx, cy, dx, dy, r), t = -d / b; if (d > 0 || t >= 1) continue;
        const gx = sdf(cx + .5, cy, dx, dy, r) - sdf(cx - .5, cy, dx, dy, r), gy = sdf(cx, cy + .5, dx, dy, r) - sdf(cx, cy - .5, dx, dy, r), gl = Math.hypot(gx, gy) || 1;
        const pente = (profil(t + .001) - profil(t - .001)) / .002, t1 = Math.atan(Math.abs(pente)), dev = Math.sin(t1 - Math.asin(Math.sin(t1) / 1.5));
        const i = (y * w + x) * 2; v[i] = -(gx / gl) * dev; v[i + 1] = -(gy / gl) * dev; max = Math.max(max, Math.hypot(v[i], v[i + 1]));
      }
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), px = img.data;
      for (let i = 0; i < w * h; i++) { px[i * 4] = 128 + v[i * 2] / max * 127; px[i * 4 + 1] = 128 + v[i * 2 + 1] / max * 127; px[i * 4 + 2] = 128; px[i * 4 + 3] = 255; }
      ctx.putImageData(img, 0, 0); const url = cv.toDataURL(); cartes.set(cle, url); return url;
    }
    let bulleURL = null;
    function bulle() {
      if (bulleURL) return bulleURL;
      const n = 96, cv = document.createElement('canvas'); cv.width = cv.height = n;
      const ctx = cv.getContext('2d'), img = ctx.createImageData(n, n), d = img.data, c = n / 2;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const dx = (x + .5 - c) / c, dy = (y + .5 - c) / c, r = Math.hypot(dx, dy), i = (y * n + x) * 4, f = r >= 1 ? 0 : Math.sin(Math.PI * r) * (1 - r);
        d[i] = 128 - (r ? dx / r : 0) * f * 203; d[i + 1] = 128 - (r ? dy / r : 0) * f * 203; d[i + 2] = 128; d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0); return (bulleURL = cv.toDataURL());
    }
    const lisere = (L, H, R) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".45"/></linearGradient></defs><rect x="1" y="1" width="${L - 2}" height="${H - 2}" rx="${Math.max(0, R - 1)}" fill="none" stroke="url(#g)" stroke-width="1.5"/></svg>`)}`;
    function poser(el) {
      if (!possible()) { el.style.backdropFilter = ''; delete el.dataset.lentille; return; }
      const L = Math.round(el.offsetWidth), H = Math.round(el.offsetHeight); if (!L || !H || L * H > 160000) return;
      const rayon = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, L / 2, H / 2), bord = Math.max(8, Math.min(30, Math.min(L, H) * .45));
      const cle = `${L}x${H}x${Math.round(rayon)}`; if (el.dataset.lentille === cle) return; el.dataset.lentille = cle;
      let id = el.dataset.lentilleId; if (!id) { id = `lentille-${++num}`; el.dataset.lentilleId = id; }
      let defs = document.getElementById('defs-lentilles');
      if (!defs) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'filtres-svg'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<defs id="defs-lentilles"></defs>'; document.body.appendChild(s); defs = document.getElementById('defs-lentilles'); }
      let f = document.getElementById(id); if (!f) { f = document.createElementNS('http://www.w3.org/2000/svg', 'filter'); f.id = id; defs.appendChild(f); }
      const force = Math.min(40, bord * 1.2);
      for (const [k, v] of Object.entries({ x: 0, y: 0, width: L, height: H, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) f.setAttribute(k, v);
      f.innerHTML = `<feGaussianBlur in="SourceGraphic" stdDeviation="1" result="fond"/>
        <feImage href="${carte(L, H, Math.round(rayon), Math.round(bord))}" x="0" y="0" width="${L}" height="${H}" preserveAspectRatio="none" result="carte"/>
        <feDisplacementMap in="fond" in2="carte" scale="${(force * 1.06).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
        <feDisplacementMap in="fond" in2="carte" scale="${force.toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="dv"/>
        <feDisplacementMap in="fond" in2="carte" scale="${(force * .94).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="db"/>
        <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>
        <feColorMatrix in="dv" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="v"/>
        <feColorMatrix in="db" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>
        <feBlend in="r" in2="v" mode="screen" result="rv"/><feBlend in="rv" in2="b" mode="screen" result="refracte"/>
        <feImage href="${lisere(L, H, Math.round(rayon))}" x="0" y="0" width="${L}" height="${H}" result="bordure"/>
        <feFlood flood-color="rgb(128,128,128)" result="neutre"/>
        <feImage class="bulle" href="${bulle()}" x="-9999" y="-9999" width="${Math.round(Math.min(L, H) * 1.6)}" height="${Math.round(Math.min(L, H) * 1.6)}" preserveAspectRatio="none" result="bulle-img"/>
        <feComposite in="bulle-img" in2="neutre" operator="over" result="carte-bulle"/>
        <feDisplacementMap class="aspiration" in="refracte" in2="carte-bulle" scale="0" xChannelSelector="R" yChannelSelector="G" result="aspire"/>
        <feBlend in="aspire" in2="bordure" mode="screen"/>`;
      el.style.backdropFilter = `url(#${id}) blur(2px) saturate(170%)`;
    }
    // « aspiration » : une loupe liquide suit le doigt ou la souris sur la barre
    const aspi = new Map(); let boucle = 0;
    function animer() {
      boucle = 0;
      for (const [el, a] of aspi) {
        a.force += (a.cible - a.force) * .2;
        const f = document.getElementById(el.dataset.lentilleId);
        if (f) { const img = f.querySelector('.bulle'), dep = f.querySelector('.aspiration'), t = Number(img.getAttribute('width')); img.setAttribute('x', (a.x - t / 2).toFixed(1)); img.setAttribute('y', (a.y - t / 2).toFixed(1)); dep.setAttribute('scale', a.force.toFixed(1)); }
        if (a.cible === 0 && a.force < .3) { f?.querySelector('.aspiration')?.setAttribute('scale', '0'); aspi.delete(el); }
      }
      if (aspi.size) boucle = requestAnimationFrame(animer);
    }
    const viser = (el, e, force) => { const r = el.getBoundingClientRect(), a = aspi.get(el) || { force: 0, cible: 0 }; a.x = e.clientX - r.left; a.y = e.clientY - r.top; a.cible = force; aspi.set(el, a); if (!boucle) boucle = requestAnimationFrame(animer); };
    let survole = null;
    document.addEventListener('pointermove', e => {
      const el = e.target.closest?.('.lentille');
      if (survole && survole !== el) { const a = aspi.get(survole); if (a) a.cible = 0; if (!boucle) boucle = requestAnimationFrame(animer); }
      survole = el; if (!el || !el.dataset.lentille || el.id === 'entete') return;   // la barre du haut ne grossit pas ses boutons
      const r = el.getBoundingClientRect(); viser(el, e, Math.min(26, Math.min(r.width, r.height) * .42) * (e.buttons ? 1.5 : 1));
    }, { passive: true });
    document.addEventListener('pointerdown', e => { const el = e.target.closest?.('.lentille'); if (el?.dataset.lentille && el.id !== 'entete') { const r = el.getBoundingClientRect(); viser(el, e, Math.min(40, Math.min(r.width, r.height) * .65)); } }, { passive: true });
    document.addEventListener('pointerup', e => { for (const a of aspi.values()) a.cible = e.pointerType === 'mouse' ? a.cible * .5 : 0; if (!boucle) boucle = requestAnimationFrame(animer); }, { passive: true });
    const suivi = 'ResizeObserver' in window ? new ResizeObserver(es => es.forEach(x => poser(x.target))) : null;
    function brancher() { if (!suivi) return; $$('.lentille:not([data-lentille-suivi])').forEach(el => { el.dataset.lentilleSuivi = '1'; suivi.observe(el); }); }
    new MutationObserver(brancher).observe(document.body, { childList: true });
    brancher();
    return { actualiser() { $$('.lentille').forEach(el => { delete el.dataset.lentille; poser(el); }); } };
  })();

  /* ======================= Assistant (orbe) : retrouver et expliquer les articles ======================= */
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
    const d = document.createElement('div'); d.className = `bulle ${classe} bulle-entre`; d.innerHTML = html;
    d.addEventListener('animationend', () => d.classList.remove('bulle-entre'), { once: true });
    $('#assistant-messages').appendChild(d); $('#assistant-messages').scrollTop = 1e9; return d;
  }
  const liensArticles = liste => liste.length ? `<div class="liens">${liste.map(a => `<a href="${lienArticle(a)}">${esc(a.titre)}</a>`).join('')}</div>` : '';
  function reflexionIA(zone, etapes) { zone.innerHTML = ligneIA(etapes[0]); const suivre = suivreLigne(zone); suiviIA.add(suivre); return () => suiviIA.delete(suivre); }
  const sourcesWeb = l => Array.isArray(l) && l.length ? `<div class="sources-web"><span>Complété par une recherche sur Internet</span>${l.slice(0, 6).map(x => `<a href="${esc(lienSur(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.nom || 'source')}</a>`).join('')}</div>` : '';
  function revelerTexte(el, { suivre = null } = {}) {
    if (!el || mouvementReduit()) return;
    const marcheur = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const noeuds = []; while (marcheur.nextNode()) noeuds.push(marcheur.currentNode);
    let i = 0; const total = noeuds.reduce((n, x) => n + x.nodeValue.split(/\s+/).length, 0), pas = Math.max(9, Math.min(34, 2600 / Math.max(1, total)));
    for (const n of noeuds) {
      const frag = document.createDocumentFragment();
      for (const morceau of n.nodeValue.split(/(\s+)/)) {
        if (!morceau) continue;
        if (/^\s+$/.test(morceau)) { frag.appendChild(document.createTextNode(morceau)); continue; }
        const s = document.createElement('span'); s.className = 'mot-ia'; s.style.animationDelay = `${Math.round(i++ * pas)}ms`; s.textContent = morceau; frag.appendChild(s);
      }
      n.parentNode.replaceChild(frag, n);
    }
    el.classList.add('revelation-ia');
    // le texte reste visible pendant qu'il s'écrit
    if (suivre) { const fin = performance.now() + i * pas + 600; const bulle = el.closest('.bulle') || el; const boucle = () => { const c = cibleAncrage(suivre, bulle); if (c > suivre.scrollTop) suivre.scrollTop = c; if (performance.now() < fin) requestAnimationFrame(boucle); }; requestAnimationFrame(boucle); }
    setTimeout(() => el.classList.add('revelee'), i * pas + 900);
  }

  /* L'article répond déjà à la question ? On compare les mots importants de la question au titre et au résumé.
     Les questions larges (« quoi de neuf », comparer, résumer l'article ouvert…) restent dans la conversation. */
  const VIDES = new Set('les des une est que qui quoi pour par avec dans sur pas plus mais son ses leur cette ces etre avoir fait faire tout tous toute comme aussi bien tres peu moi toi lui nous vous ils elles mon ton mes tes notre votre quel quelle quels quelles quand comment pourquoi combien nouveau nouveaux nouvelle nouvelles nouveaute nouveautes dire dis parle parler explique expliquer raconte savoir sais sait info infos actu actus article articles site veux peux peut donne donner derniere dernieres dernier derniers sorti sortie sortir sort date prix annonce annonces'.split(' '));
  const LARGE = /quoi de neuf|derni[eè]res? (annonces?|nouvelles?|infos?|actus?)|que retenir|cette semaine|aujourd|r[ée]sum|compar|\bvs\b|versus|lequel|laquelle|conseill|acheter|choisir/i;
  function articleQuiRepond(q, lies) {
    if (!lies.length || LARGE.test(q)) return null;
    const mots = [...new Set(norm(q).split(/[^a-z0-9+]+/).filter(m => (m.length > 2 || /\d/.test(m)) && !VIDES.has(m)))]; if (!mots.length) return null;
    const entiers = t => new Set(norm(t).split(/[^a-z0-9+]+/));
    const notes = lies.map(a => { const t = entiers(a.titre), c = entiers(`${a.titre} ${a.chapo || ''} ${a.resume || ''}`); return { a, titre: mots.filter(m => t.has(m)).length, tout: mots.filter(m => c.has(m)).length / mots.length }; })
      // un modèle précis (S27, 17…) doit être celui de l'article, pas son voisin
      .filter(x => x.titre && x.tout >= .6 && mots.filter(m => /\d/.test(m)).every(m => entiers(`${x.a.titre} ${x.a.chapo || ''} ${x.a.resume || ''}`).has(m)));
    notes.sort((x, y) => y.tout - x.tout || y.titre - x.titre || Date.parse(y.a.date) - Date.parse(x.a.date));
    return notes[0]?.a || null;
  }
  // D'où vient vraiment la réponse : seulement les articles que l'IA dit avoir utilisés
  const nomIA = id => id ? id.replace(/^gemini-(4-)?(helium|hydrogen|carbon|neon)$/, (_, v, n) => `Gemini ${n[0].toUpperCase()}${n.slice(1)}`).replace(/^gemini-/, 'Gemini ').replace(/^(qwen|openai)\//, '').replace(/^gpt-oss-(\d+)b$/, 'GPT-OSS $1B').replace(/^qwen([\d.]+).*$/, 'Qwen $1').replace(/^gemma-(\d+).*$/, 'Gemma $1').replace(/-/g, ' ').replace(/\b(flash|lite)\b/g, m => m[0].toUpperCase() + m.slice(1)) : '';
  const origineReponse = (lies, web, modele) => `<p class="ia-origine">${lies.length ? `D’après ${lies.length === 1 ? 'cet article du site' : `ces ${lies.length} articles du site`}` : web?.length ? 'Avec une recherche sur Internet' : 'Réponse de l’IA, sans article du site'}${modele ? ` · ${esc(nomIA(modele))}` : ''}</p>`;
  // Un article du site répond déjà : on le donne tout de suite, sans faire réfléchir l'IA pour rien. Rien ne s'ouvre tout seul, on lit d'abord.
  const carteArticle = a => `<a class="ia-carte" href="${lienArticle(a)}">${a.image?.url ? `<img src="${esc(photo(a.image.url, 160))}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span><b>${esc(a.titre)}</b><small>${esc(rubrique(a.rubrique).court)} · ${dateRelative(a.date)}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>`;
  const enPhrases = (t, n) => (String(t || '').match(/[^.!?…]+[.!?…]+["»)]*\s*|[^.!?…]+$/g) || []).slice(0, n).join('').trim();
  function repondreAvecArticle(q, a, attente) {
    const vu = new Set(), dit = [a.chapo, enPhrases(a.resume, 4)].map(x => String(x || '').trim()).filter(x => x && !vu.has(x.slice(0, 40)) && vu.add(x.slice(0, 40)));
    attente.innerHTML = `<div class="corps-ia">${dit.map(x => `<p>${esc(x)}</p>`).join('')}</div>${carteArticle(a)}<div class="ia-actions"><button type="button" data-approfondir="${esc(a.id)}">Aller plus loin avec l’IA</button></div>`;
    revelerTexte($('.corps-ia', attente)); historique.push({ role: 'user', content: q }, { role: 'assistant', content: `D’après l’article « ${a.titre} » : ${dit.join(' ')}` });
  }
  function repondreAvecListe(q, l, titre, attente) {
    attente.innerHTML = `<div class="corps-ia"><p>${esc(titre)}</p></div>${l.map(a => carteArticle(a)).join('')}`;
    historique.push({ role: 'user', content: q }, { role: 'assistant', content: `${titre}\n${l.map(a => `• ${a.titre} : ${enPhrases(a.chapo || a.resume, 1)}`).join('\n')}` });
  }
  // Ce qu'on demande au chat et qui a sa propre page
  function ouAller(q) {
    const n = norm(q).replace(/[?!.]+/g, ' ').trim(), court = n.split(/\s+/).length <= 12, vers = (lien, dit, la = 'C’est ici') => ({ lien, dit, la }); if (!court) return null;
    const reste = (m, garde) => { const i = garde.search(m); return i < 0 ? '' : garde.slice(i).replace(m, '').replace(/^\s*(moi|un|une|le|la|les|l['’]|ce|cet|cette|des|du|produits?|appareils?|deux|plusieurs|autres?|entre eux)\b\s*/gi, '').replace(/^\s*(moi|un|une|le|la|les|l['’]|ce|cet|cette|des|du|produits?|appareils?|deux|plusieurs)\b\s*/gi, '').replace(/[?!.]+$/, '').trim(); };
    if (/\b(comparer|compare|comparaison|comparatif)\b/.test(n)) { const l = reste(/\b(comparer|compare[rz]?|comparaison|comparatif)\b( de| entre)?/i, q).split(/\s+(?:et|avec|contre|vs|ou)\s+|\s*,\s*/i).map(x => x.trim()).filter(x => x.length > 2 && /[A-Z0-9]/.test(x)); return vers(`#/labo/comparer/${l.length > 1 ? l.slice(0, 4).map(encodeURIComponent).join('|') : ''}`, l.length > 1 ? 'Je lance la comparaison dans le Labo.' : 'Le Labo IA compare tout ce que vous voulez. Donnez-lui les produits.', 'Écrivez vos produits ici'); }
    if (/^(peux tu |tu peux |je veux |je voudrais |j aimerais )?(noter?|notez|teste[rz]?|evalue[rz]?)\b/.test(n)) { const x = reste(/\b(noter?|notez|teste[rz]?|[ée]value[rz]?)\b/i, q); return vers(`#/labo/noter/${x.length > 2 ? encodeURIComponent(x) : ''}`, x.length > 2 ? `Je fais noter ${x} dans le Labo.` : 'Le Labo IA note n’importe quel produit.', 'La note arrive ici'); }
    if (/\b(quel(le)?s?|aide|conseil\w*|choisir|acheter|recommand\w*)\b/.test(n) && /\b(choisir|acheter|prendre|conseil\w*|recommand\w*)\b/.test(n) && !/\bpourquoi\b/.test(n)) return vers('#/conseiller', 'Quelques questions sur vos besoins, et le conseiller trouve le bon produit.', 'Répondez ici');
    if (/\b(carte|globe|planete|dans le monde)\b/.test(n) && /\b(montre|ouvre|voir|va|ou|carte|globe)\b/.test(n)) return vers('#/carte', 'Voici la carte des actus.', 'Tournez la Terre');
    if (/\b(mes )?favoris\b/.test(n)) return vers('#/favoris', 'Voici vos articles enregistrés.');
    if (/\b(le |mon )?brief\b/.test(n)) return vers('#/brief', 'Voici le brief du jour.');
    if (/comment (ca|tu|le site|radar futur) (marche|fonctionne)|qui (es tu|ecrit)|d ou viennent/.test(n)) return vers('#/comment', 'Tout est expliqué sur cette page.');
    return null;
  }
  // Il se range en goutte dans la barre, la page s'ouvre au moment où elle la touche, puis une étiquette sort de la perle : « C'est ici ».
  function guider(lien, la, no) {
    setTimeout(() => {
      if (no !== demandeNo || $('#assistant').hidden) return; sauverPosition(); let parti = false; const partir = () => { if (parti) return; parti = true; location.hash = lien; };
      ranger(partir); setTimeout(partir, 900);
      setTimeout(() => { const b = perle(); if (!b) return; $('.ia-etiquette')?.remove(); const e = document.createElement('div'); e.className = 'ia-etiquette'; e.setAttribute('role', 'status'); e.textContent = la; const q = b.getBoundingClientRect(), g = $('#entete').getBoundingClientRect(); document.body.append(e); const l = e.offsetWidth, x = Math.max(12, Math.min(innerWidth - l - 12, q.left + q.width / 2 - l / 2)); e.style.left = `${x}px`; e.style.top = `${g.bottom + 10}px`; e.style.setProperty('--px', `${q.left + q.width / 2 - x}px`); e.classList.add('la'); const fin = () => { e.classList.remove('la'); setTimeout(() => e.remove(), 300); }; setTimeout(fin, 3600); e.onclick = fin; }, mouvementReduit() ? 100 : 1500);
    }, 1050);
  }
  let demandeNo = 0;
  async function demander(q, { article = '', liste = '', ia = false } = {}) {
    const no = ++demandeNo;
    bulle('moi', esc(q));
    const attente = bulle('ia', '');
    const ancrer = () => { const z = $('#assistant-messages'); z.scrollTop = cibleAncrage(z, attente); };
    if (liste) {
      const [quoi, r] = liste.split(':'), jours = quoi === 'jour' ? 26 : 96, l = etat.articles.filter(a => age(a) < jours && (!r || a.rubrique === r)); l.sort((a, b) => quoi === 'jour' ? importance(b) - importance(a) : Date.parse(b.date) - Date.parse(a.date));
      if (l.length >= 3) { repondreAvecListe(q, l.slice(0, 4), quoi === 'jour' ? 'Voici ce qui a le plus compté ces dernières 24 heures.' : `Les dernières actus ${rubrique(r).nom ? `en ${rubrique(r).nom.toLowerCase()}` : ''}, de la plus récente à la plus ancienne.`, attente); ancrer(); return; }
    }
    const connu = !ia && article && etat.articles.find(a => a.id === article);   // seulement quand on a touché la suggestion de cet article
    if (connu && (connu.chapo || connu.resume)) { repondreAvecArticle(q, connu, attente); ancrer(); return; }
    // La page du site qui répond déjà (fiche, comparaison, dernier modèle, dossier d'une marque) s'ouvre sans attendre l'IA.
    let marques = null; const page = await Promise.resolve(P()?.index?.()).then(index => { marques = new Set((index || []).map(p => norm(p.marque)).filter(Boolean)); return window.RFTrouver?.(q, { index: index || [] }); }).catch(() => null);
    // un nom de produit tout seul, que le site n'a pas encore fiché : le Labo s'en occupe
    const motsQ = norm(q).split(/\s+/).filter(Boolean), inconnu = !page && marques && motsQ.length > 1 && motsQ.length < 7 && marques.has(motsQ[0]) && !/[?]/.test(q) && (/\d/.test(q) || /^[A-Z]/.test(q.trim().split(/\s+/)[1] || '')) && !/\b(actu|news|prix|quand|sortie|rumeur|bourse|usine|pdg)\w*\b/.test(norm(q));
    // Une page du site fait mieux que le chat : il le dit en une phrase, se range dans la barre et montre la page. Jamais une réponse ET une page.
    const faux = !ia && !page && motsQ.length < 9 ? await Promise.resolve(P()?.index?.()).then(idx => { const n = q.replace(/[?!.]+/g, ' ').trim().split(/\s+/), i = n.findIndex(m => /\d/.test(m)); for (let d = Math.max(0, i - 3); i >= 0 && d <= i; d++) { const nom = n.slice(d, i + (/^(ultra|pro|plus|max|air|fe|mini)$/i.test(n[i + 1] || '') ? 2 : 1)).join(' '), p = P().inexistant(nom, idx || []); if (p) return { nom: P().nomPropre(nom.replace(/^[ld]['’]/i, '').toLowerCase()), p }; } return null; }).catch(() => null) : null;
    if (faux) { const dit = `${P().article(faux.nom).replace(/^l/, 'L')} n’existe pas. Le plus récent est ${P().article(faux.p.nom)}.`; attente.innerHTML = `<div class="corps-ia"><p>${esc(dit)}</p></div><div class="ia-actions"><a href="#/produit/${faux.p.categorie}/${encodeURIComponent(faux.p.id)}">Voir ${esc(P().article(faux.p.nom))}</a></div>`; historique.push({ role: 'user', content: q }, { role: 'assistant', content: dit }); ancrer(); return; }
    const guide = ia ? null : page?.direct ? { lien: page.lien, dit: page.genre === 'comparaison' ? `Je vous montre ${page.nom} côte à côte.` : page.genre === 'classement' ? 'Voici le classement, du meilleur au moins bon.' : page.genre === 'dossier' ? `Voici tout ce que le site sait sur ${page.nom}.` : `Voici la fiche complète : ${page.nom}.`, la: page.genre === 'comparaison' ? 'La comparaison est ici' : 'C’est ici' } : inconnu ? { lien: `#/labo/noter/${encodeURIComponent(q.trim())}`, dit: `Je n’ai pas encore de fiche sur ${q.trim()} : le Labo la prépare.`, la: 'La fiche arrive ici' } : ouAller(q);
    if (guide && guide.lien !== location.hash) { attente.innerHTML = `<div class="corps-ia"><p>${esc(guide.dit)}</p></div>`; historique.push({ role: 'user', content: q }, { role: 'assistant', content: guide.dit }); guider(guide.lien, guide.la, no); return; }
    const finReflexion = reflexionIA(attente, ['Je lis votre question…']);
    document.body.classList.add('ia-reflechit');
    const trouves = rechercheLocale(q);
    const sujetQ = (() => { let t = q.replace(/[?!.]+$/, '').trim(); for (let k = 0; k < 3; k++) t = t.replace(/^(c['’]est quoi|qu['’]est-ce que( c['’]est)?|raconte[- ]moi|parle[- ]moi( de)?|explique[- ]moi|l['’]histoire( de| d['’])?|histoire( de| d['’])?|comment (fonctionne|marche)|qui est|présente[- ]moi)\s*/i, '').replace(/^(l['’]|la |le |les |de |du |des |d['’])/i, '').trim(); return t.split(/\s+/).length <= 4 && t.length >= 2 ? t : ''; })();
    const actionsIA = [
      /\b(acheter|achat|choisir|conseill?\w*|quel(le)?s? \w+ (prendre|acheter)|recommand\w*)\b/i.test(q) && `<a href="#/conseiller">Trouver le produit idéal</a>`,
      /\b(compar\w*|vs|versus|lequel|laquelle)\b/i.test(q) && `<a href="#/labo/comparer/">Comparer dans le Labo</a>`,
      /\b(note[rz]?|test\w*|vaut[- ]il)\b/i.test(q) && `<a href="#/labo/noter/">Noter un produit</a>`,
      sujetQ && /\b(histoire|c['’]est quoi|qu['’]est-ce|raconte|explique|fonctionne|marche|qui est|présente|entreprise|marque|société)\b/i.test(q) && `<a href="#/explorer/${encodeURIComponent(sujetQ)}">Explorer « ${esc(sujetQ)} »</a>`
    ].filter(Boolean);
    const versLabo = actionsIA.length ? `<div class="ia-actions">${actionsIA.join('')}</div>` : '';
    // la réponse s'écrit en direct, lettre par lettre et à vitesse régulière (même si l'IA envoie de gros morceaux)
    let brut = '', montre = 0, direct = null, image = 0;
    const zoneMsg = $('#assistant-messages');
    const propre = t => t.replace(/^\s*(ARTICLES|RECHERCHE|WEB)\s*:.*$/gim, '').replace(/\n?\s*(ARTICLES|RECHERCHE|WEB)\s*:?[^\n]*$/i, '');
    const suivre = () => { const c = cibleAncrage(zoneMsg, attente); if (c > zoneMsg.scrollTop) zoneMsg.scrollTop = c; };   // on suit l'écriture sans faire sortir le début de la réponse
    const dessiner = () => {
      image = 0; if (!direct) return;
      const reste = brut.length - montre;
      if (reste > 0) montre += Math.max(2, Math.ceil(reste / 14));
      direct.innerHTML = texteIA(propre(brut.slice(0, montre))) + '<span class="curseur-ia" aria-hidden="true"></span>';
      suivre();
      if (montre < brut.length) image = requestAnimationFrame(dessiner);
    };
    const recevoir = m => {
      if (m === null) { brut = ''; montre = 0; if (direct) direct.innerHTML = '<span class="curseur-ia" aria-hidden="true"></span>'; return; }
      if (!direct) { finReflexion(); attente.innerHTML = '<div class="corps-ia en-direct"></div>'; direct = $('.corps-ia', attente); }
      brut += m; if (!image) image = requestAnimationFrame(dessiner);
    };
    // attend que l'écriture affichée ait rattrapé le texte reçu avant de poser la version finale
    const rattrape = () => new Promise(ok => { const v = () => (!direct || montre >= brut.length) ? ok() : setTimeout(v, 50); v(); });
    suiviTexte.add(recevoir);
    try {
      const json = await appelIA('question', { question: q, historique: historique.slice(-6), articles: trouves.map(a => a.id) }).finally(() => suiviTexte.delete(recevoir));
      const lies = (json.articles || []).map(id => etat.articles.find(a => a.id === id)).filter(Boolean);
      await rattrape(); finReflexion(); cancelAnimationFrame(image);
      attente.innerHTML = `<div class="corps-ia">${texteIA(json.reponse)}</div>${sourcesWeb(json.sourcesWeb)}` + origineReponse(lies, json.sourcesWeb, json.modele) + lies.slice(0, 3).map(a => carteArticle(a)).join('') + versLabo;
      if (!direct) revelerTexte($('.corps-ia', attente), { suivre: $('#assistant-messages') });
      historique.push({ role: 'user', content: q }, { role: 'assistant', content: String(json.reponse || '') });
      // La réponse reste sous les yeux : la page qui en dit plus est proposée, jamais ouverte de force.
      if (page) attente.insertAdjacentHTML('beforeend', `<div class="ia-actions"><a href="${esc(page.lien)}">Ouvrir ${esc(page.nom)}</a></div>`);
      miniPrete();
    } catch (e) {
      finReflexion();
      attente.innerHTML = (trouves.length ? `<p>${esc(e.message)} Voici les articles du site qui en parlent :</p>` : `<p>${esc(e.message)}</p><p>Je n’ai pas trouvé d’article sur ce sujet. Essayez un autre mot.</p>`) + liensArticles(trouves) + versLabo;
    } finally { document.body.classList.remove('ia-reflechit'); const z = $('#assistant-messages'); z.scrollTop = cibleAncrage(z, attente); }
  }
  let orbes = [];
  // position de défilement qui montre la fin d'une réponse sans jamais en cacher le début
  function cibleAncrage(zone, el) {
    const zr = zone.getBoundingClientRect(), er = el.getBoundingClientRect();
    const haut = zone.scrollTop + er.top - zr.top - 12, bas = zone.scrollTop + er.bottom - zr.bottom + 12;
    return Math.max(0, Math.min(haut, bas));
  }
  /* Accueil de l'assistant. Les idées viennent de ce qui se passe maintenant et de la page ouverte ; elles changent à chaque ouverture, et un appui en donne d'autres.
     Chacune sait déjà quoi faire : lire un article, ouvrir une page, ou poser une vraie question à l'IA. */
  const DESSINS = { jour: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.400M5.6 18.4 7 17M17 7l1.4-1.4"/>', comparer: '<path d="M8 4v16M16 4v16M4 8h8M12 16h8"/>', choisir: '<path d="M5.5 8.500h13l1 11.500h-15z"/><path d="M9 11V7a3 3 0 0 1 6 0v4"/>', labo: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>', carte: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.500c3 2.5 3.5 5.5 3.5 8.500s-.5 6-3.5 8.500c-3-2.5-3.5-5.5-3.5-8.500s.5-6 3.5-8.500z"/>', mot: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h4"/>', question: '<path d="M9 9a3 3 0 1 1 4 2.800c-.7.3-1 .9-1 1.700v.5"/><path d="M12 17.500v.1"/><circle cx="12" cy="12" r="9"/>' };
  let idees = [], tourIdees = 0;
  const melanger = l => { const m = [...l]; for (let i = m.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [m[i], m[j]] = [m[j], m[i]]; } return m; };
  function preparerIdees() {
    const h = new Date().getHours(), recents = etat.articles.filter(a => age(a) < 40), forts = [...recents].sort((a, b) => importance(b) - importance(a)).slice(0, 14), [, page = '', id = ''] = location.hash.match(/^#\/([^/]*)\/?([^/]*)/) || [], ici = page === 'article' && etat.articles.find(a => a.id === decodeURIComponent(id)), l = [];
    const art = a => ({ t: a.titre, s: `${rubrique(a.rubrique).court} · ${dateRelative(a.date)}`, img: a.image?.url && !a.image.texte ? photo(a.image.url, 160) : '', d: 'question', article: a.id, q: `Explique-moi : ${a.titre}` });
    if (ici) {
      const sujet = `(à propos de l’article « ${ici.titre} »)`;
      l.push({ t: 'Pourquoi c’est important ?', s: 'Sur l’article ouvert', d: 'question', q: `Pourquoi c’est important ? ${sujet}`, ia: 1 }, { t: 'Qu’est-ce que ça change pour moi ?', s: 'Sur l’article ouvert', d: 'question', q: `Qu’est-ce que ça change concrètement pour moi en France ? ${sujet}`, ia: 1 }, { t: 'Que va-t-il se passer ensuite ?', s: 'Sur l’article ouvert', d: 'question', q: `Quelle est la suite probable ? ${sujet}`, ia: 1 });
      const mot = melanger(ici.lexique || [])[0]; if (mot) l.push({ t: `C’est quoi, ${mot.terme} ?`, s: 'Un mot de l’article', d: 'mot', q: `C’est quoi, ${mot.terme} ? ${sujet}`, ia: 1 });
      return l;
    }
    const produitIci = ['produit', 'test'].includes(page) && ($('main h1')?.textContent || '').trim();
    if (produitIci) l.push({ t: `${produitIci} est-il fait pour moi ?`, s: 'Dites-lui votre usage', d: 'question', q: `Le ${produitIci} est-il fait pour moi ? Pose-moi deux questions sur mon usage, puis tranche.`, ia: 1 }, { t: 'Quel est son vrai rival ?', s: produitIci, d: 'comparer', q: `Quel est le meilleur rival du ${produitIci}, et lequel prendre ?`, ia: 1 }, { t: 'L’acheter maintenant ou attendre ?', s: produitIci, d: 'choisir', q: `Faut-il acheter le ${produitIci} maintenant ou attendre ?`, ia: 1 });
    l.push({ t: h >= 18 || h < 5 ? 'Que retenir de la journée ?' : h < 12 ? 'Quoi de neuf ce matin ?' : 'Quoi de neuf aujourd’hui ?', s: `${recents.filter(a => age(a) < 24).length} actus en 24 h`, d: 'jour', liste: 'jour' });
    l.push(...melanger(forts).slice(0, 5).map(art));
    const duel = melanger(etat.comparatifs.filter(c => c.produitA && c.produitB)).slice(0, 2); duel.forEach(c => l.push({ t: `${c.produitA} ou ${c.produitB} ?`, s: 'Comparatif du site', d: 'comparer', lien: `#/comparatif/${encodeURIComponent(c.id)}`, dit: 'Voici le match, critère par critère.' }));
    const besoin = melanger([['un téléphone', 'Trois questions, un choix'], ['un ordinateur portable', 'Selon ce que vous en faites'], ['un casque', 'Confort, son, silence'], ['une voiture électrique', 'Selon vos trajets'], ['une télé', 'Selon votre pièce']])[0]; l.push({ t: `Aide-moi à choisir ${besoin[0]}`, s: besoin[1], d: 'choisir', lien: '#/conseiller', dit: 'Quelques questions sur vos besoins, et le conseiller trouve le bon produit.' });
    const mots = forts.flatMap(a => (a.lexique || []).map(x => ({ ...x, a }))), mot = melanger(mots)[0]; if (mot) l.push({ t: `C’est quoi, ${mot.terme} ?`, s: 'Un mot de l’actu', d: 'mot', q: `C’est quoi, ${mot.terme} ? Explique avec un exemple de tous les jours.`, ia: 1 });
    const lieux = new Set(recents.filter(a => a.lieu).map(a => a.lieu.nom)); if (lieux.size > 4) l.push({ t: 'Où ça bouge dans le monde ?', s: `${lieux.size} lieux ces deux derniers jours`, d: 'carte', lien: '#/carte', dit: 'Voici la carte des actus.' });
    const compte = {}; recents.forEach(a => { compte[a.rubrique] = (compte[a.rubrique] || 0) + 1; }); const top = melanger(Object.entries(compte).filter(([k, n]) => n > 5 && rubrique(k).nom))[0]; if (top) l.push({ t: `Les dernières annonces : ${rubrique(top[0]).nom.toLowerCase()}`, s: `${top[1]} actus récentes`, d: 'jour', liste: `rubrique:${top[0]}` });
    // les idées de la page d'abord, puis un mélange où deux idées du même genre ne se suivent pas
    const n = produitIci ? 3 : 1, suite = melanger(l.slice(n)), rang = l.slice(0, n); while (suite.length) { const i = Math.max(0, suite.findIndex(x => x.d !== rang.at(-1).d)); rang.push(...suite.splice(i, 1)); } return rang;
  }
  function montrerIdees() {
    const z = $('#assistant-accueil .idees'); if (!z) return; if (!idees.length || tourIdees * 4 >= idees.length) { idees = preparerIdees(); tourIdees = 0; }
    const l = idees.slice(tourIdees * 4, tourIdees * 4 + 4); tourIdees++;
    z.innerHTML = l.map((x, i) => `<button type="button" class="idee" data-idee="${idees.indexOf(x)}" style="--i:${i}">${x.img ? `<img src="${esc(x.img)}" alt="" onerror="this.remove()">` : `<i class="idee-${x.d}"><svg viewBox="0 0 24 24" aria-hidden="true">${DESSINS[x.d]}</svg></i>`}<span><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span></button>`).join('');
  }
  function suivreIdee(x) {
    if (x.lien) { const no = ++demandeNo; bulle('moi', esc(x.t)); const b = bulle('ia', `<div class="corps-ia"><p>${esc(x.dit)}</p></div>`); $('#assistant-messages').scrollTop = cibleAncrage($('#assistant-messages'), b); guider(x.lien, 'C’est ici', no); return; }
    demander(x.q || x.t, { article: x.article, liste: x.liste, ia: !!x.ia });
  }
  function accueilAssistant() {
    const z = $('#assistant-accueil'); if (!z) return; const h = new Date().getHours(), salut = h < 5 || h >= 18 ? 'Bonsoir' : h < 12 ? 'Bonjour' : 'Bon après-midi';
    if (!$('.idees', z)) z.innerHTML = '<p class="idees-salut"></p><div class="idees"></div><button type="button" class="idees-autres" data-autres><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.300L4 15M4 20v-5h5"/></svg>D’autres idées</button>';
    $('.idees-salut', z).textContent = `${salut} ! Qu’est-ce qui vous ferait plaisir ?`; idees = []; montrerIdees();
  }
  const petitEcran = () => matchMedia('(max-width: 860px)').matches;
  /* L'eau de l'IA (liquide.js) : l'orbe se verse dans la fenêtre, la fenêtre repart en goutte. La page ne fait que montrer et cacher au bon moment. */
  const centre = e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
  const cadre = (e, rayon) => { const q = e.getBoundingClientRect(); return { x: q.left, y: q.top, l: q.width, h: q.height, r: rayon }; };
  const lieuOrbe = () => { const o = $('#assistant-ouvrir'), c = centre(o); return { x: c.x, y: c.y, r: o.offsetWidth * .666 * (petitEcran() && document.body.classList.contains('barre-rangee') ? .84 : 1) }; };
  const eau = (nom, donnees, gestes) => !mouvementReduit() && !!window.RFEau?.jouer(nom, donnees, gestes);
  // ce qui est écrit s'efface en même temps que la fenêtre devient goutte
  const effacerContenu = (e, apres) => { e.classList.add('eau'); e.classList.remove('avant-eau'); const l = [...e.children].map(x => x.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration: 95, easing: 'ease-out', fill: 'forwards' })); setTimeout(() => { apres(); l.forEach(x => x.cancel()); e.classList.remove('eau'); }, 110); };
  const montrerContenu = e => ({ debut: () => {}, texte: () => e.classList.add('eau-texte'), fin: () => { e.classList.remove('eau', 'eau-texte'); e.classList.add('eau-fin'); }, vide: () => e.classList.remove('eau-fin') });
  // Ranger : la goutte tape la barre du site, la barre la boit et elle devient une perle, à côté des boutons. À l'ordinateur elle vise directement cette place. Un appui la fait retomber en fenêtre.
  const perle = () => $('#ia-perle');
  function ranger(auChoc) {
    const p = $('#assistant'), barre = $('#entete'); if (!p || p.hidden) return;
    const d = cadre(p, 26), i0 = centre($('.assistant-tete .icone-ia', p));
    $('#assistant-question').blur(); $('#assistant-ouvrir').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('assistant-ouvert'); document.body.classList.add('conversation-rangee'); orbes.forEach(x => x.eveil(false));
    const deja = !!perle(); perle()?.remove(); $('#bouton-chercher').insertAdjacentHTML('beforebegin', '<button type="button" class="ia-perle" id="ia-perle" aria-label="Reprendre la conversation" title="Reprendre la conversation"><span class="icone-ia" aria-hidden="true"></span></button>');
    const b = perle(); b.onclick = () => rouvrir(); b.classList.toggle('reflechit', document.body.classList.contains('ia-reflechit'));
    const q = barre.getBoundingClientRect(), but = q.left + q.width / 2, c = centre(b), naitre = () => { b.style.opacity = ''; if (!mouvementReduit()) sourdre($('.icone-ia', b), q.bottom - c.y); };
    if (!deja) placePerle(b, true);   // la barre lui fait de la place en douceur, pendant que la goutte arrive
    b.style.opacity = 0; p.classList.add('avant-eau');
    if (eau('envol', { d, i0, but, plafond: q.bottom - 1, px: c.x, py: c.y, droit: !petitEcran() }, { debut: () => effacerContenu(p, () => { p.hidden = true; p.style.translate = ''; }), choc: () => { navigator.vibrate?.(10); if (typeof auChoc === 'function') auChoc(); }, perle: naitre })) return;
    p.hidden = true; p.classList.remove('avant-eau'); p.style.translate = ''; naitre();
  }
  // la goutte arrive lancée : au moment du choc, la vraie orbe prend sa place et encaisse. Tout bouge encore, on ne voit pas d'échange
  const reveilOrbe = () => { document.body.classList.remove('orbe-eau'); if (!mouvementReduit()) $('#assistant-ouvrir').animate([{ transform: 'translateY(5px) scale(1.13, .85)' }, { transform: 'translateY(-4px) scale(.94, 1.07)', offset: .3 }, { transform: 'translateY(1px) scale(1.03, .975)', offset: .58 }, { transform: 'scale(.995, 1.005)', offset: .8 }, { transform: 'none' }], { duration: 620, easing: 'ease-out' }); };
  // La perle sort de l'eau : elle perce le bas de la barre, aplatie comme une bulle qui affleure, puis se redresse et se pose avec le ressort d'une vraie goutte.
  function sourdre(e, fond) {
    const n = 34, l = [], b = e.parentElement; b.style.clipPath = `inset(-40px -40px ${-(fond - b.offsetHeight / 2)}px -40px)`;
    for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - Math.exp(-6.2 * t) * (Math.cos(11.5 * t) + .54 * Math.sin(11.5 * t)), r = 1 - s; l.push({ transform: `translateY(${(fond + 5) * r}px) scale(${1 + .34 * r}, ${1 - .66 * Math.min(r, 1)})`, opacity: Math.min(1, t * 9) }); }
    e.animate(l, { duration: 640, easing: 'linear' }).finished.catch(() => {}).then(() => { b.style.clipPath = ''; });
  }
  // La place de la perle s'ouvre ou se referme doucement : la recherche se resserre avec elle, sans jamais sauter.
  function placePerle(e, ouvre) {
    if (mouvementReduit()) return ouvre ? null : e.remove();
    const trou = -(parseFloat(getComputedStyle(e.parentElement).columnGap) || 0), k = [{ width: '0px', marginLeft: `${trou}px`, marginRight: '0px' }, { width: '42px', marginLeft: '2px', marginRight: '2px' }];
    e.animate(ouvre ? k : k.reverse(), { duration: ouvre ? 460 : 380, easing: 'cubic-bezier(.45, 0, .15, 1)' }).finished.catch(() => {}).then(() => { if (!ouvre) e.remove(); });
  }
  const viderPlace = b => { const v = document.createElement('i'); v.className = 'ia-perle'; v.style.pointerEvents = 'none'; v.setAttribute('aria-hidden', 'true'); b.replaceWith(v); placePerle(v, false); };
  function rouvrir() {
    const b = perle(); if (!b) return basculerAssistant(true);
    const m = cadre(b, 19), i1 = centre($('.icone-ia', b)); b.removeAttribute('id');
    basculerAssistant(true, (d, i0, montre) => eau('chute', { m, d, i1, i0 }, { ...montre, debut: () => viderPlace(b), choc: () => navigator.vibrate?.(8) }) || (viderPlace(b), false));
    const z = $('#assistant-messages'); z.scrollTop = 1e9;
  }
  const miniPrete = () => { const b = perle(); if (b) { b.classList.remove('reflechit'); b.classList.add('prete'); b.title = 'Réponse prête'; b.setAttribute('aria-label', 'Réponse prête, reprendre la conversation'); } };
  let orbeX = 0, orbeY = 0;
  function placerOrbe(x, y) { orbeX = Math.round(x); orbeY = Math.round(y); $('#assistant-ouvrir').style.translate = x || y ? `${orbeX}px ${orbeY}px` : ''; $('#assistant-ouvrir').classList.toggle('a-gauche', x < -innerWidth / 3); }
  // Au téléphone, l'orbe se pose où l'on veut : elle rejoint seule le bord le plus proche.
  function orbeDeplacable(o) {
    let d = null;
    o.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') d = { x: e.clientX, y: e.clientY, ox: orbeX, oy: orbeY, bouge: false }; });
    addEventListener('pointermove', e => {
      if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.bouge && Math.hypot(dx, dy) < 9) return;
      if (!d.bouge) { d.bouge = true; o.classList.add('tenue'); o.classList.remove('parle'); }
      placerOrbe(d.ox + dx, d.oy + dy);
    }, { passive: true });
    const lacher = () => {
      if (!d) return; const b = d.bouge; d = null; o.classList.remove('tenue'); if (!b) return;
      lacher.vient = Date.now(); const r = o.getBoundingClientRect(), course = innerWidth - r.width - 28, gauche = r.left + r.width / 2 < innerWidth / 2;
      const base = r.top - orbeY; placerOrbe(gauche ? -course : 0, Math.min(0, Math.max(80 - base, orbeY)));
    };
    addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
    o.addEventListener('click', e => { if (Date.now() - (lacher.vient || 0) < 350) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }
  // La poignée du panneau : vers le haut il grandit, vers le bas il se range.
  function poigneePanneau(p) {
    let d = null; const z = $('.assistant-tete', p);
    // À l'ordinateur, on tire la fenêtre vers le bas par son en-tête : elle suit la souris, puis file se ranger sous la barre du haut.
    let g = null;
    z.addEventListener('pointerdown', e => { if (petitEcran() || e.button || e.target.closest('button')) return; g = { y: e.clientY, x: e.clientX, py: e.clientY, t: performance.now(), v: 0 }; z.setPointerCapture(e.pointerId); });
    z.addEventListener('pointermove', e => { if (!g) return; const dy = e.clientY - g.y, dx = e.clientX - g.x, t = performance.now(); g.v = g.v * .6 + (e.clientY - g.py) / Math.max(4, t - g.t) * .4; g.py = e.clientY; g.t = t; if (Math.hypot(dx, dy) < 4 && !g.tire) return; g.tire = true; const mou = v => Math.sign(v) * 46 * (1 - Math.exp(-Math.abs(v) / 120)); p.style.translate = `${mou(dx)}px ${dy > 0 ? dy * .82 : mou(dy)}px`; });
    const lacher = e => {
      if (!g) return; const dy = e.clientY - g.y, { v, tire } = g; g = null; if (!tire) return;
      if (dy > 80 || v > .55 && dy > 16) return ranger();
      const t0 = p.style.translate; p.style.translate = ''; if (!mouvementReduit()) p.animate([{ translate: t0 }, { translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(.2, 1.5, .4, 1)' });
    };
    z.addEventListener('pointerup', lacher); z.addEventListener('pointercancel', lacher);
    z.addEventListener('pointerdown', e => { if (!petitEcran() || e.target.closest('button')) return; d = { y: e.clientY, h: p.offsetHeight }; p.classList.add('tenu'); z.setPointerCapture(e.pointerId); });
    z.addEventListener('pointermove', e => { if (d) p.style.setProperty('--h-ia', `${Math.max(150, Math.min(innerHeight * .8, d.h + d.y - e.clientY))}px`); });
    const fin = e => {
      if (!d) return; const dy = e.clientY - d.y, h = d.h; d = null; p.classList.remove('tenu');
      if (h - dy < 215) { ranger(); setTimeout(() => p.style.removeProperty('--h-ia'), 400); return; }   // la goutte part de la taille que le doigt a donnée
      if (Math.abs(dy) < 6) { p.classList.toggle('grand'); p.style.removeProperty('--h-ia'); return; }
      p.classList.toggle('grand', h - dy > innerHeight * .58); p.style.removeProperty('--h-ia');
    };
    z.addEventListener('pointerup', fin); z.addEventListener('pointercancel', fin);
  }
  // Clavier ouvert : le panneau se pose juste au-dessus, sans jamais passer derrière.
  function suivreClavier(p) {
    const v = window.visualViewport; if (!v) return;
    const maj = () => { const k = Math.max(0, innerHeight - v.height - v.offsetTop); document.body.classList.toggle('clavier-ouvert', k > 120); p.style.setProperty('--clavier', `${Math.round(k)}px`); p.style.setProperty('--vue', `${Math.round(v.height)}px`); };
    v.addEventListener('resize', maj); v.addEventListener('scroll', maj); maj();
  }
  function basculerAssistant(vis, arrivee = null) {
    const p = $('#assistant'), o = $('#assistant-ouvrir'); if (!p || vis === !p.hidden) return;
    o.setAttribute('aria-expanded', String(vis)); orbes.forEach(x => x.eveil(vis));
    const libre = () => document.body.classList.remove('orbe-eau');
    if (!vis) {
      const d = cadre(p, 26), i0 = centre($('.assistant-tete .icone-ia', p)); document.body.classList.add('orbe-eau'); document.body.classList.remove('assistant-ouvert');
      p.classList.add('avant-eau'); if (eau('fermer', { d, i0, o: lieuOrbe() }, { debut: () => effacerContenu(p, () => { p.hidden = true; }), choc: () => { navigator.vibrate?.(8); reveilOrbe(); orbes.forEach(x => x.pression()); }, fin: libre })) return;
      libre(); if (mouvementReduit()) { p.hidden = true; return; }
      p.classList.add('se-ferme'); setTimeout(() => { p.hidden = true; p.classList.remove('se-ferme'); }, 200); return;
    }
    perle()?.remove(); document.body.classList.remove('conversation-rangee'); accueilAssistant();
    const orbe = lieuOrbe(); p.classList.remove('ouvre', 'se-ferme'); p.hidden = false; orbes.forEach(x => x.pression());
    const d = cadre(p, 26), i0 = centre($('.assistant-tete .icone-ia', p)), montre = montrerContenu(p); p.classList.add('eau');
    const versee = arrivee ? arrivee(d, i0, montre) : eau('ouvrir', { o: orbe, d, i0 }, { ...montre, debut: () => { document.body.classList.add('orbe-eau'); document.body.classList.add('assistant-ouvert'); }, fin: () => { montre.fin(); libre(); } });
    if (!versee || arrivee) document.body.classList.add('assistant-ouvert');
    if (!versee) {
      montre.fin(); montre.vide(); if (!mouvementReduit()) { void p.offsetWidth; p.classList.add('ouvre'); clearTimeout(basculerAssistant.fin); basculerAssistant.fin = setTimeout(() => p.classList.remove('ouvre'), 400); }
    }
    if (matchMedia('(min-width: 861px)').matches) $('#assistant-question').focus({ preventScroll: true });
  }
  function installerAssistant() {
    document.body.insertAdjacentHTML('beforeend', `
      <button class="orbe" id="assistant-ouvrir" type="button" aria-expanded="false" aria-controls="assistant" aria-label="Ouvrir l’assistant">
        <img class="orbe-img" src="images-site/orbe-ia.webp" alt="" width="128" height="128"><img class="orbe-img orbe-img-2" src="images-site/orbe-ia-2.webp" alt="" width="128" height="128"><span class="etiquette-orbe">Une question sur l’actu ?</span></button>
      <section class="assistant" id="assistant" hidden aria-label="Assistant Radar Futur">
        <div class="assistant-tete"><i class="assistant-poignee" aria-hidden="true"></i><span class="icone-ia" aria-hidden="true"></span><div><strong>Assistant</strong><small>Questions, notes de produits, comparatifs et conseils d’achat</small></div>
          <button class="icone-bouton" id="assistant-ranger" type="button" aria-label="Ranger la fenêtre en haut" title="Ranger en haut"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14M12 20V10M7.5 14.5 12 10l4.5 4.5"/></svg></button><button class="icone-bouton" id="assistant-fermer" type="button" aria-label="Fermer l’assistant"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
        <div class="assistant-messages" id="assistant-messages" aria-live="polite">
          <div class="bulle ia" id="assistant-accueil">
          <div class="suggestions"></div></div>
        </div>
        <form class="assistant-saisie" id="assistant-form"><label class="cache" for="assistant-question">Votre question</label>
          <textarea id="assistant-question" placeholder="Votre question…" maxlength="500" rows="1" enterkeyhint="send"></textarea>
          <button class="bouton plein" type="submit" aria-label="Envoyer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></form>
      </section>`);
    // Orbe vivante (WebGL) : sur le bouton et dans l'en-tête de l'assistant
    const bouton = $('#assistant-ouvrir');
    const grande = window.RFOrbe?.monter(bouton), petite = null;   // l'en-tête du panneau a sa propre icône (bulle de discussion), distincte de l'orbe
    orbes = [grande, petite].filter(Boolean);
    if (grande) {
      bouton.addEventListener('pointerenter', () => grande.eveil(true));
      bouton.addEventListener('pointerleave', () => grande.eveil(!$('#assistant').hidden));
      bouton.addEventListener('pointerdown', e => grande.pression(e));
      addEventListener('pointermove', e => {
        const r = bouton.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        grande.pointeur((e.clientX - cx) / 420, -(e.clientY - cy) / 420);
      }, { passive: true });
      // l'IA réfléchit (n'importe où sur le site) : l'orbe tourbillonne
      new MutationObserver(() => orbes.forEach(x => x.reflexion(document.body.classList.contains('ia-reflechit')))).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    if (!mouvementReduit()) setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(() => window.RFEau?.preparer()), 2500);
    bouton.onclick = () => basculerAssistant($('#assistant').hidden);
    $('#assistant-ranger').onclick = () => ranger();
    $('#assistant-fermer').onclick = () => petitEcran() && historique.length ? ranger() : basculerAssistant(false);
    orbeDeplacable(bouton); poigneePanneau($('#assistant')); suivreClavier($('#assistant'));
    $('#assistant-messages').addEventListener('click', e => {
      const idee = e.target.closest('[data-idee]'); if (idee) return suivreIdee(idees[idee.dataset.idee]);
      const autres = e.target.closest('[data-autres]'); if (autres) { $('svg', autres).animate([{ rotate: '0deg' }, { rotate: '180deg' }], { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' }); return montrerIdees(); }
      const plus = e.target.closest('[data-approfondir]'); if (plus) { const a = etat.articles.find(x => x.id === plus.dataset.approfondir); plus.remove(); if (a) demander(`Aide-moi à aller plus loin sur « ${a.titre} » : le contexte, ce que ça change et la suite probable.`, { ia: true }); }
      const versPage = e.target.closest('a[href^="#"]'); if (versPage) { if (petitEcran()) ranger(); else if (versPage.classList.contains('ia-carte')) { e.preventDefault(); sauverPosition(); const h = versPage.getAttribute('href'); let fait = false; const go = () => { if (!fait) { fait = true; location.hash = h; } }; ranger(go); setTimeout(go, 900); } }
    });
    const champ = $('#assistant-question');
    $('#assistant-form').addEventListener('submit', e => { e.preventDefault(); const q = champ.value.trim(); if (!q) return; champ.value = ''; champ.style.height = ''; demander(q); });
    champ.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#assistant-form').requestSubmit(); } });
    champ.addEventListener('input', () => { champ.style.height = ''; champ.style.height = `${Math.min(120, champ.scrollHeight)}px`; });
  }

  /* ======================= Navigation ======================= */
  // Chaque page de l'historique garde sa position de défilement : en revenant d'un article, on retombe au même endroit.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  let minuteriePosition = 0;
  const sauverPosition = () => { clearTimeout(minuteriePosition); try { history.replaceState({ ...(history.state || {}), y: Math.round(scrollY), affiches: etat.affiches }, ''); } catch { /* navigateur trop strict */ } };
  addEventListener('scroll', () => { clearTimeout(minuteriePosition); minuteriePosition = setTimeout(sauverPosition, 400); }, { passive: true });
  document.addEventListener('click', e => { if (e.target.closest?.('a[href^="#"]')) sauverPosition(); }, true);
  // Outils partagés avec site/js/produits.js (comparateur, fiches produits, Labo IA)
  window.RF = { ouvrirFeuille, fermerFeuille, $, $$, main, esc, norm, lienSur, appelIA, texteIA, toast, memoire, note, nombre, etapesIA, animerEtapes, arreterEtapes, enBref, ligneIA, suivreLigne, prechargerVoix: a => { if (voixDispo(a)) preparerVoix(a); else if (Object.keys(voixSite).length) morceauVoix(a, 0)?.catch(() => {}); }, dateRelative, pluriel, questionnaire,
    etat, lecteur, voix: () => voixSite, rubrique, lienArticle, icone, mouvementReduit, revelerTexte, reflexionIA, sourcesWeb, imgPhoto, photo,
    ORBE: (t = 20) => ORBE(t), poserQuestion: q => { basculerAssistant(true); setTimeout(() => demander(q), 280); },
    partagerLien: async (titre, url) => { try { if (navigator.share) await navigator.share({ title: titre, url }); else { await navigator.clipboard.writeText(url); toast('Lien copié'); } } catch { /* partage annulé */ } } };
  const P = () => window.RFProduits;

  /* Changer de page. L'ancienne page n'est pas effacée : elle recule derrière pendant que la nouvelle se prépare, donc jamais d'écran vide.
     La nouvelle arrive du côté où l'on va, ses blocs l'un après l'autre. Et la photo qu'on a touchée devient celle de l'article. L'en-tête et la barre du bas ne bougent pas. */
  const rangPage = p => { const l = [...document.querySelectorAll(petitEcran() ? '#barre-app a' : '#nav-principale > a')].map(a => a.dataset.page), i = l.indexOf(petitEcran() && ['comparateur', 'comparatifs'].includes(p) ? 'tests' : p === 'comparatifs' ? 'tests' : p); return i < 0 ? l.length + 1 : i; };   // l'ordre est celui des onglets que l'on voit
  const DETAIL = ['article', 'test', 'comparatif', 'produit', 'comparer', 'recherche'];
  const pageDe = h => (h.replace(/^#\/?/, '').split('/')[0] || '');
  let enRoute = 0, pageAvant = pageDe(location.hash);
  async function router(garder) {
    const ici = pageDe(location.hash), avant = pageAvant; pageAvant = ici;
    if (garder || !router.pret || mouvementReduit() || !main.animate) return routerSansTransition(garder);
    const moi = ++enRoute, entre = DETAIL.includes(ici) && !DETAIL.includes(avant), sort = DETAIL.includes(avant) && !DETAIL.includes(ici), sens = entre || sort ? 0 : Math.sign(rangPage(ici) - rangPage(avant));
    const lien = hashAvant; hashAvant = location.hash; const photoDe = entre ? touchee?.h === location.hash && touchee.i?.isConnected ? touchee.i : null : sort ? grandePhoto() : null, depart = photoDe && lieuPhoto(photoDe); touchee = null;
    majOnglets(ici);   // la goutte du menu part tout de suite, avant même que la page soit prête
    const partante = retirerPage(sens, entre, sort);
    requestAnimationFrame(() => {
      if (moi !== enRoute) return;
      try { routerSansTransition(garder); } finally {
        main.style.minHeight = '';
        const arrivee = depart && (entre ? grandePhoto() : [...main.querySelectorAll(`a[href="${CSS.escape ? lien.replace(/"/g, '') : lien}"] img`)].find(i => lieuPhoto(i)));
        if (depart && arrivee && lieuPhoto(arrivee)) porterPhoto(photoDe.currentSrc || photoDe.src, depart, arrivee, lieuPhoto(arrivee));
        // les premiers blocs visibles arrivent en cascade ; ce qui est plus bas est déjà en place
        let blocs = [...main.children]; while (blocs.length === 1 && blocs[0].children.length > 1) blocs = [...blocs[0].children];
        blocs.filter(e => { const q = e.getBoundingClientRect(); return q.height && q.top < innerHeight && q.bottom > 0 && getComputedStyle(e).position !== 'sticky'; }).slice(0, 8).forEach((e, i) => {
          const de = sens ? `translate3d(${sens * (Math.min(64, innerWidth * .11) + i * 10)}px, 0, 0)` : entre ? `translate3d(0, ${20 + i * 8}px, 0)` : 'scale(.975)';
          e.animate([{ opacity: 0, transform: de }, { opacity: 1, offset: .5 }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 120 + i * 30, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards', id: 'rf-page' });
        });
      }
    });
    setTimeout(() => partante.remove(), 260);
  }
  let touchee = null, hashAvant = location.hash;
  document.addEventListener('click', e => { const l = e.target.closest?.('a[href^="#/article/"], a[href^="#/test/"], a[href^="#/produit/"], a[href^="#/comparatif/"]'); touchee = l ? { h: l.getAttribute('href'), i: l.querySelector('img') } : null; }, true);
  const lieuPhoto = i => { const q = i.getBoundingClientRect(); return q.width > 40 && q.bottom > 70 && q.top < innerHeight - 40 && i.naturalWidth ? { x: q.left, y: q.top, l: q.width, h: q.height, r: parseFloat(getComputedStyle(i.closest('.visuel') || i).borderTopLeftRadius) || 14 } : null; };
  const grandePhoto = () => [...main.querySelectorAll('img')].slice(0, 6).find(i => { const q = i.getBoundingClientRect(); return q.width > Math.min(280, innerWidth * .7) && q.top < innerHeight; }) || null;
  function retirerPage(sens, entre, sort) {
    document.querySelectorAll('.page-qui-part').forEach(x => x.remove());
    const q = main.getBoundingClientRect(), s = getComputedStyle(main), o = document.createElement('div'), m = document.createElement('main'), glisses = [...main.querySelectorAll('*')].filter(e => e.scrollLeft).map(e => [e, e.scrollLeft]);
    o.className = 'page-qui-part'; o.inert = true; o.setAttribute('aria-hidden', 'true'); m.style.cssText = `position: absolute; left: ${q.left}px; top: ${q.top}px; width: ${q.width}px; margin: 0; padding: ${s.padding};`;
    main.style.minHeight = `${q.height}px`; m.append(...main.childNodes); m.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); o.append(m); main.after(o); glisses.forEach(([e, x]) => { e.scrollLeft = x; });
    o.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: sens ? `translate3d(${-sens * Math.min(40, innerWidth * .07)}px, 0, 0)` : entre ? 'scale(.97)' : 'scale(1.015)' }], { duration: 150, easing: 'cubic-bezier(.4, 0, .8, .6)', fill: 'forwards' });   // deux textes l'un sur l'autre ne se lisent pas : elle est partie avant que la suivante paraisse
    return o;
  }
  // La photo voyage d'un endroit à l'autre sans se déformer : on l'agrandit d'un bloc et son cadre s'ouvre en même temps
  function porterPhoto(src, a, arrivee, b) {
    const e = document.createElement('img'); e.src = src; e.alt = ''; e.className = 'photo-voyage'; e.style.cssText = `left: ${b.x}px; top: ${b.y}px; width: ${b.l}px; height: ${b.h}px;`; document.body.append(e);
    const s = Math.max(a.l / b.l, a.h / b.h), dx = a.x + a.l / 2 - b.x - b.l / 2, dy = a.y + a.h / 2 - b.y - b.h / 2, cache = arrivee.closest('.visuel') || arrivee; cache.style.opacity = 0;
    e.animate([{ transform: `translate3d(${dx}px, ${dy}px, 0) scale(${s})`, clipPath: `inset(${Math.max(0, (b.h - a.h / s) / 2)}px ${Math.max(0, (b.l - a.l / s) / 2)}px round ${a.r / s}px)` }, { transform: 'none', clipPath: `inset(0px 0px round ${b.r}px)` }], { duration: 460, easing: 'cubic-bezier(.2, .9, .2, 1)', fill: 'both' }).finished.catch(() => {}).then(() => { cache.style.opacity = ''; e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).finished.catch(() => {}).then(() => e.remove()); });
  }
  const SECTIONS = { test: 'tests', comparatif: 'tests', comparatifs: 'tests', produit: 'comparateur', comparer: 'comparateur', rubrique: '', recherche: null, article: null };
  function majOnglets(page) {
    const section = SECTIONS[page] === undefined ? page : SECTIONS[page]; $$('#nav-principale a, #barre-app a').forEach(a => a.toggleAttribute('aria-current', a.dataset.page === section));
    if (['actus', 'rubrique', 'article', 'recherche'].includes(page)) $('#barre-app a[data-page=""]')?.toggleAttribute('aria-current', true);
    if (['comparateur', 'produit', 'comparer'].includes(page)) $('#barre-app a[data-page="tests"]')?.toggleAttribute('aria-current', true);   // au téléphone, le comparateur vit dans l'onglet Tests
    if (page === 'explorer') $$('#barre-app a').forEach(a => a.toggleAttribute('aria-current', a.dataset.page === 'labo'));
    $('#barre-tout')?.toggleAttribute('aria-current', ['favoris', 'carte', 'suivis', 'histoire', 'prix', 'brief', 'comment'].includes(page));
    majIndicateur(); majPastille();
  }
  function routerSansTransition(garder) {
    const memo = !garder && history.state && typeof history.state.y === 'number' ? history.state : null;   // retour arrière ou rechargement
    etat.affiches = garder ? etat.affiches : (memo?.affiches || PAR_PAGE);
    const [, page = '', param = ''] = location.hash.replace(/^#\/?/, '#/').match(/^#\/([^/]*)\/?(.*)$/) || [];
    let p = param; try { p = decodeURIComponent(param); } catch { /* lien mal formé : on garde le texte tel quel */ }
    if (lecteur.ouvert() && !(page === 'article' && p === lecteur.articleId())) lecteur.arreter();
    fermerFeuille();
    majOnglets(page);
    if (page !== 'recherche' && document.activeElement !== $('#champ-recherche')) $('#champ-recherche').value = '';
    document.body.classList.toggle('page-article', page === 'article');
    if (page === 'article' && !memo) setTimeout(() => proposerReprise(p), 1200);
    $('#entete').classList.remove('recherche-ouverte');
    // ouverture rapide : l'accueil s'affiche avec le fichier léger ; une autre page attend le contenu complet (une seconde ou deux)
    // les listes se contentent du fichier léger ; un article ou un test n'attend que son propre petit fichier, pas les 6 Mo du site
    if (etat.leger && ['article', 'test', 'comparatif', 'recherche'].includes(page)) {
      const attendre = () => { completer.go(); return etat.complet; }, ici = location.hash;
      main.innerHTML = '<div class="chargement"><span class="roue"></span>Chargement…</div>';
      const x = { article: etat.articles, test: etat.tests, comparatif: etat.comparatifs }[page]?.find(e => e.id === p);
      (x?.entier ? Promise.resolve(x) : x ? charger(`lire/${encodeURIComponent(p)}.json`, null) : Promise.resolve(null)).then(async f => {
        // un article absent de la liste est dans les archives : pageArticle ira l'y chercher
        if (f?.id && x) Object.assign(x, page === 'article' ? f : parRayon([f])[0], { entier: true }); else if (page !== 'article' || (x && !copiesFavoris[p])) await attendre();
        if (location.hash === ici) routerSansTransition.suite(page, p, param, garder, memo);
      });
      return;
    }
    routerSansTransition.suite(page, p, param, garder, memo);
  }
  routerSansTransition.suite = (page, p, param, garder, memo) => {
    if (page === 'rubrique') pageRubrique(p, garder);
    else if (page === 'article') pageArticle(p);
    else if (page === 'recherche') pageRecherche(p);
    else if (page === 'favoris') pageFavoris(p);
    else if (page === 'tests') pageTests(p);
    else if (page === 'test') pageTest(p);
    else if (page === 'comparatifs') pageComparatifs(p);
    else if (page === 'comparatif') pageComparatif(p);
    else if (page === 'labo') P().pageLabo(param);
    else if (page === 'comparateur') P().pageComparateur(p);
    else if (page === 'produit') P().pageProduit(param);
    else if (page === 'comparer') P().pageComparer(param);
    else if (window.RFExtras?.pages?.[page]) window.RFExtras.pages[page](p);
    else pageAccueil(garder);
    if (memo) { scrollTo(0, memo.y); requestAnimationFrame(() => scrollTo(0, memo.y)); }
    else if (!garder) scrollTo(0, 0);
    brancherRangees();
    // bouton Retour sur les pages de détail (indispensable dans l'appli sur iPhone, qui n'a pas de bouton retour)
    const retour = $('#bouton-retour'); if (retour) retour.hidden = !['article', 'test', 'comparatif', 'recherche', 'rubrique', 'produit', 'comparer'].includes(page) && !(['explorer', 'conseiller'].includes(page) && p);
    if (page !== 'tests' && page !== 'test' && page !== 'favoris') $('#panier')?.remove(); else majPanier();
    P()?.majBarre();
    progression.hidden = !['article', 'produit'].includes(page); progression.style.setProperty('--p', 0);
    requestAnimationFrame(() => { majIndicateur(); majPastille(); });
  }

  function brancherRangees() {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    $$('.section .rangee').forEach(r => {
      const tete = r.closest('.section')?.querySelector('.tete-section'); if (!tete || $('.fleches', tete)) return;
      if (r.scrollWidth <= r.clientWidth + 4) return;
      tete.insertAdjacentHTML('beforeend', `<div class="fleches"><button type="button" class="icone-bouton" data-sens="-1" aria-label="Précédents"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" class="icone-bouton" data-sens="1" aria-label="Suivants"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>`);
      $('.fleches', tete).addEventListener('click', e => { const b = e.target.closest('[data-sens]'); if (b) r.scrollBy({ left: Number(b.dataset.sens) * r.clientWidth * .85, behavior: mouvementReduit() ? 'auto' : 'smooth' }); });
    });
  }

  // Liste des produits connus (saisie automatique du Labo)
  function listeProduits() {
    let dl = $('#liste-produits');
    if (!dl) { dl = document.createElement('datalist'); dl.id = 'liste-produits'; document.body.appendChild(dl); }
    dl.innerHTML = etat.tests.map(t => `<option value="${esc(t.produit)}">`).join('');
  }

  if ($('#bouton-retour')) $('#bouton-retour').onclick = () => { if (sessionStorage.getItem('rf-nav')) history.back(); else location.hash = '#/'; };
  addEventListener('hashchange', () => sessionStorage.setItem('rf-nav', '1'));

  // Nouveaux articles pendant que le site est ouvert : petit bouton pour les afficher (pas de rechargement surprise).
  // Vérifié toutes les 4 minutes, et dès qu'on revient dans l'appli après l'avoir quittée.
  let derniereVerif = Date.now(), enAttente = null;
  async function actualiser(discret) {
    const [m, articles, tests, comps] = await Promise.all([charger('meta.json', null), charger('articles.json', null), charger('tests.json', null), charger('comparatifs.json', null)]);
    if (!Array.isArray(articles)) { if (!discret) toast(navigator.onLine ? 'Impossible de charger les actualités' : 'Pas de connexion'); return; }
    const connus = new Set(etat.articles.map(a => a.id)), nouveaux = articles.filter(a => !connus.has(a.id)).length;
    etat.articles = articles; if (m) etat.meta = m;
    if (Array.isArray(tests)) etat.tests = parRayon(recentsDabord(tests));
    if (Array.isArray(comps)) etat.comparatifs = parRayon(recentsDabord(comps));
    $('#nouveautes')?.remove(); enAttente = null; listeProduits(); chargerVoix();
    if (etat.meta?.derniereMiseAJour) $('#maj').textContent = `Mis à jour ${dateRelative(etat.meta.derniereMiseAJour)}.`;
    if (!location.hash || location.hash === '#/' || /^#\/(rubrique|tests|comparatifs)/.test(location.hash)) router(true);
    if (!discret) toast(nouveaux ? `${nouveaux > 1 ? `${nouveaux} nouveaux articles` : '1 nouvel article'}` : 'Tout est à jour');
  }
  async function verifierNouveautes() {
    if (document.hidden || !navigator.onLine) return;
    derniereVerif = Date.now();
    if (etat.leger) return;
    const m = await charger('meta.json', null);
    if (!m?.derniereMiseAJour || m.derniereMiseAJour === etat.meta?.derniereMiseAJour || m.derniereMiseAJour === enAttente) return;
    const articles = (await charger('une.json', null))?.articles; if (!Array.isArray(articles)) return;
    const connus = new Set(etat.articles.map(a => a.id)), nouveaux = articles.filter(a => !connus.has(a.id)).length;
    if (!nouveaux) { etat.meta = m; return; }
    enAttente = m.derniereMiseAJour; boutonNouveautes(nouveaux);
  }
  function boutonNouveautes(nouveaux) {
    let b = $('#nouveautes');
    if (!b) { b = document.createElement('button'); b.id = 'nouveautes'; b.type = 'button'; document.body.appendChild(b); }
    b.textContent = `${nouveaux > 1 ? `${nouveaux} nouveaux articles` : '1 nouvel article'} · Afficher`;
    b.onclick = () => { b.remove(); actualiser(false).then(() => scrollTo({ top: 0, behavior: mouvementReduit() ? 'auto' : 'smooth' })); };
  }
  function surveillerNouveautes() {
    setInterval(verifierNouveautes, 4 * 60e3);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - derniereVerif > 60e3) verifierNouveautes(); });
    // Tirer pour actualiser : c'est le navigateur qui s'en charge, avec son propre indicateur. Le site n'ajoute rien.
  }

  /* ======================= Recherche (avec suggestions pendant la frappe) ======================= */
  const champRecherche = $('#champ-recherche'), boiteSugg = document.createElement('div');
  // Le texte d'aide tient toujours en entier dans le champ
  const textesRecherche = () => { const l = champRecherche.clientWidth || 340, t = l < 215 ? 'Rechercher' : l < 330 ? 'Actu, produit, test…' : 'Chercher une actu, un produit, un test…'; if (champRecherche.placeholder !== t) champRecherche.placeholder = t; };
  textesRecherche(); new ResizeObserver(textesRecherche).observe(champRecherche);
  boiteSugg.className = 'suggestions-recherche'; boiteSugg.id = 'suggestions-recherche'; boiteSugg.setAttribute('role', 'listbox'); boiteSugg.hidden = true;
  $('#form-recherche').appendChild(boiteSugg);
  champRecherche.setAttribute('aria-controls', 'suggestions-recherche'); champRecherche.setAttribute('aria-autocomplete', 'list');
  let minuterieSugg = 0, choixSugg = -1;
  function suggerer() {
    const q = champRecherche.value.trim(), termes = norm(q).split(/\s+/).filter(Boolean);
    if (q.length < 2) { boiteSugg.hidden = true; return; }
    const ok = t => termes.every(m => norm(t).includes(m));
    const arts = etat.articles.filter(a => ok(a.titre + ' ' + rubrique(a.rubrique).nom)).sort((a, b) => importance(b) - importance(a)).slice(0, 5);
    const tests = etat.tests.filter(t => ok(`${t.produit} ${t.categorie}`)).slice(0, 3);
    const lignes = [...tests.map(t => `<a role="option" href="#/test/${esc(t.id)}">${note(t.noteGlobale, 26)}<span><b>${esc(t.produit)}</b><small>Test · ${esc(t.categorie || '')}</small></span></a>`),
      ...arts.map(a => `<a role="option" href="${lienArticle(a)}"><span class="sugg-icone">${icone(a.rubrique)}</span><span><b>${esc(a.titre)}</b><small>${esc(rubrique(a.rubrique).court)} · ${dateRelative(a.date)}</small></span></a>`),
      `<a role="option" href="#/recherche/${encodeURIComponent(q)}" class="sugg-tout"><span class="sugg-icone"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span><span><b>Tous les résultats pour « ${esc(q)} »</b></span></a>`,
      `<a role="option" href="#/labo/noter/${encodeURIComponent(q)}" class="sugg-tout"><span class="sugg-icone">${ORBE(18)}</span><span><b>Faire noter « ${esc(q)} » par le Labo IA</b></span></a>`];
    boiteSugg.innerHTML = lignes.join(''); boiteSugg.hidden = false; choixSugg = -1;
  }
  champRecherche.addEventListener('input', () => { clearTimeout(minuterieSugg); minuterieSugg = setTimeout(suggerer, 110); });
  champRecherche.addEventListener('focus', () => { if (champRecherche.value.trim().length >= 2) suggerer(); });
  champRecherche.addEventListener('keydown', e => {
    const items = $$('a', boiteSugg); if (boiteSugg.hidden || !items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); choixSugg = (choixSugg + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, k) => x.setAttribute('aria-selected', String(k === choixSugg))); items[choixSugg].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && choixSugg >= 0) { e.preventDefault(); location.hash = items[choixSugg].getAttribute('href'); fermerSugg(); }
    else if (e.key === 'Escape') fermerSugg();
  });
  const fermerSugg = () => { boiteSugg.hidden = true; champRecherche.blur(); $('#entete').classList.remove('recherche-ouverte'); };
  boiteSugg.addEventListener('pointerdown', e => e.preventDefault());       // garde le champ actif pendant le clic
  boiteSugg.addEventListener('click', e => { if (e.target.closest('a')) setTimeout(fermerSugg, 0); });
  // raccourci clavier « / » pour chercher (ordinateur)
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
    e.preventDefault(); if (matchMedia('(max-width: 860px)').matches) $('#bouton-chercher').click(); else champRecherche.focus();
  });
  $('#form-recherche').addEventListener('submit', e => { e.preventDefault(); const q = champRecherche.value.trim(); if (q) { location.hash = `#/recherche/${encodeURIComponent(q)}`; fermerSugg(); } });
  $('#bouton-chercher').onclick = () => { $('#entete').classList.add('recherche-ouverte'); $('#champ-recherche').focus(); };
  champRecherche.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== champRecherche) { $('#entete').classList.remove('recherche-ouverte'); boiteSugg.hidden = true; } }, 150));

  /* ======================= Reprendre la lecture ======================= */
  // On retient où l'on s'est arrêté dans chaque article ; en y revenant, une pastille propose d'y retourner.
  let minuterieLecture = 0;
  function memoriserLecture(y) {
    clearTimeout(minuterieLecture);
    minuterieLecture = setTimeout(() => {
      const id = decodeURIComponent((location.hash.match(/^#\/article\/(.+)$/) || [])[1] || ''), h = document.documentElement.scrollHeight - innerHeight;
      if (!id || h < 400) return;
      const pos = memoire.lire('lecture-pos', {}), r = y / h;
      if (r > .12 && r < .9) pos[id] = { r: +r.toFixed(3), t: Date.now() }; else delete pos[id];
      const cles = Object.keys(pos).sort((a, b) => pos[b].t - pos[a].t).slice(0, 40), garde = {};
      cles.forEach(k => { garde[k] = pos[k]; }); memoire.ecrire('lecture-pos', garde);
    }, 400);
  }
  function proposerReprise(id) {
    const p = memoire.lire('lecture-pos', {})[id]; $('.reprise')?.remove();
    if (!p || Date.now() - p.t > 14 * 864e5) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'reprise lentille';
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>Reprendre où vous en étiez <small>${Math.round(p.r * 100)} %</small>`;
    b.onclick = () => { scrollTo({ top: p.r * (document.documentElement.scrollHeight - innerHeight), behavior: mouvementReduit() ? 'auto' : 'smooth' }); b.remove(); };
    document.body.appendChild(b);
    setTimeout(() => b.classList.add('part'), 9000); setTimeout(() => b.remove(), 9600);
    addEventListener('hashchange', () => b.remove(), { once: true });
  }
  // vibration très courte au toucher (Android) : sensation d'appli
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && e.target.closest('.barre-app a, .puce, .bouton, .x-meteo, .orbe')) navigator.vibrate?.(6);
  }, { passive: true });
  // « / » ouvre la recherche (ordinateur)
  addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
    const champ = $('.recherche input'); if (!champ) return;
    e.preventDefault(); if (!champ.offsetParent) $('#bouton-chercher')?.click(); setTimeout(() => champ.focus(), 50);
  });
  /* ======================= Défilement ======================= */
  const barreLecture = $('#progression');
  let dernierY = scrollY, attenteDefil = false;
  window.addEventListener('scroll', () => {
    if (attenteDefil) return; attenteDefil = true;
    requestAnimationFrame(() => {
      attenteDefil = false; const y = scrollY;
      if (document.body.classList.contains('page-article')) { const h = document.documentElement.scrollHeight - innerHeight; barreLecture.style.transform = `scaleX(${h > 0 ? Math.min(1, y / h) : 0})`; }
      if (document.body.classList.contains('page-article')) memoriserLecture(y);
      if (y > dernierY + 6 && y > 240) document.body.classList.add('barre-rangee'); else if (y < dernierY - 6) document.body.classList.remove('barre-rangee');
      dernierY = y;
    });
  }, { passive: true });

  /* ======================= Application installable ======================= */
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    // toujours vérifier s'il existe une nouvelle version ; dès qu'elle est prête, la page se recharge une fois toute seule
    const avait = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update().catch(() => {})).catch(() => {});
    let recharge = false;
    // nouvelle version du site : jamais pendant l'ouverture (elle rejouait deux fois) ; seulement, discrètement,
    // au prochain changement de page (plus de panneau qui se ferme tout seul pendant qu'on l'utilise)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!avait || recharge) return; recharge = true;
      // la page ouverte est déjà la nouvelle : rien à recharger
      const mienne = [...document.scripts].map(x => (x.src.match(/app\.js\?v=([\w-]+)/) || [])[1]).find(Boolean);
      caches.keys().then(k => k.includes(`rf-${mienne}`)).catch(() => false).then(aJour => { if (!aJour) preparerRechargement(); });
    });
    function preparerRechargement() {
      const libre = () => !document.querySelector('#assistant:not([hidden])');
      addEventListener('hashchange', () => { if (libre()) location.reload(); });
      // appli rangée en arrière-plan sur l'accueil : elle se met à jour sans qu'on la voie faire
      document.addEventListener('visibilitychange', () => { if (document.hidden && libre() && !document.querySelector('.lecteur') && !window.speechSynthesis?.speaking && /^#?\/?$/.test(location.hash)) location.reload(); });
    }
  }
  let invitation = null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safariIOS = ios && !/crios|fxios|edgios/i.test(navigator.userAgent);
  function majAideInstaller() {
    const aide = $('#aide-installer'), b = $('#reglages-installer');
    if (standalone) { b.hidden = true; aide.textContent = 'L’application est installée sur cet appareil.'; return; }
    b.hidden = !invitation;
    aide.textContent = invitation ? 'Ajoutez Radar Futur à votre écran d’accueil, comme une vraie application, lisible même sans connexion.'
      : ios ? (safariIOS ? 'Sur iPhone et iPad : touchez le bouton Partager de Safari (carré avec une flèche), puis « Sur l’écran d’accueil ».' : 'Sur iPhone et iPad, ouvrez ce site dans Safari, touchez Partager puis « Sur l’écran d’accueil ».')
      : /firefox/i.test(navigator.userAgent) && !/android/i.test(navigator.userAgent) ? 'Firefox sur ordinateur ne sait pas installer les sites : utilisez Chrome ou Edge.'
      : 'Ouvrez le menu de votre navigateur (⋮) puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».';
  }
  async function installer() {
    if (!invitation) { majAideInstaller(); montrerFeuille(panneauReglages); return; }
    invitation.prompt(); const r = await invitation.userChoice; invitation = null;
    $('#installer').hidden = true; if (r.outcome !== 'accepted') memoire.ecrire('installer-refuse', Date.now());
  }
  const proposer = () => { if (standalone || memoire.lire('installer-refuse', 0) > Date.now() - 14 * 864e5) return; if (ios && safariIOS) $('#installer-texte').textContent = 'Touchez Partager, puis « Sur l’écran d’accueil ».'; $('#installer').hidden = false; };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); invitation = e; majAideInstaller(); setTimeout(proposer, 20000); });
  if (safariIOS && !standalone) setTimeout(proposer, 25000);
  $('#installer-oui').onclick = () => { if (invitation) installer(); else { $('#installer').hidden = true; majAideInstaller(); montrerFeuille(panneauReglages); } };
  $('#reglages-installer').onclick = installer;
  $('#installer-non').onclick = () => { $('#installer').hidden = true; memoire.ecrire('installer-refuse', Date.now()); };
  window.addEventListener('appinstalled', () => { $('#installer').hidden = true; toast('Radar Futur est installé'); });

  // En-tête : toujours visible, un peu plus compact quand on fait défiler la page
  { let enCours = false; addEventListener('scroll', () => { if (enCours) return; enCours = true; requestAnimationFrame(() => { document.body.classList.toggle('defile', scrollY > 40); enCours = false; }); }, { passive: true }); }
  /* ======================= Démarrage ======================= */
  const debut = performance.now();
  // Fin de l'ouverture (js/ouverture.js) : quand la page est peinte derrière, on traverse la planète et on y est.
  // Dans l'appli Android, c'est le téléphone lui-même qui dessine l'ouverture : on lui dit seulement que la page est prête.
  function sortieDemarrage() {
    if (sortieDemarrage.fait) return; sortieDemarrage.fait = true;
    const d = $('#demarrage'), o = window.RFOuverture, reveler = () => racine.classList.remove('attend');
    const pret = () => window.RadarNatif?.postMessage('{"a":"pret"}');
    if (!d) { reveler(); pret(); return; }
    const fondu = () => { reveler(); d.classList.add('fini'); setTimeout(() => { d.remove(); pret(); }, 420); };
    const suivre = x => { if (x === 'sort') reveler(); else if (x === 'fini') { reveler(); d.remove(); pret(); } else if (x === 'panne') fondu(); };
    if (o?.etat === 'panne' || !o?.finir) return fondu();
    o.dire = suivre; o.finir();
    setTimeout(() => { if (o.etat === 'attente') { o.dire = null; fondu(); } }, 2500);   // carte graphique qui ne répond pas : simple fondu
  }
  // deux images de marge : la page est entièrement peinte avant que l'ouverture se termine
  const finirDemarrage = () => requestAnimationFrame(() => requestAnimationFrame(sortieDemarrage));
  setTimeout(sortieDemarrage, 9000);
  async function chargerVoix() {
    try { const r = await fetch(`audio/index.json?v=${Date.now() / 6e4 | 0}`); if (r.ok) voixSite = await r.json() || {}; } catch { /* pas encore de voix */ }
    const ouvertA = etat.articles.find(x => location.hash === lienArticle(x)); if (ouvertA) preparerVoix(ouvertA);
    // article déjà affiché : on indique la durée de la voix sur le bouton Écouter
    const b = $('#b-ecouter'), id = decodeURIComponent((location.hash.match(/^#\/article\/(.+)$/) || [])[1] || '');
    if (b && voixSite[id]?.d && !$('.duree', b)) b.insertAdjacentHTML('beforeend', ` <small class="duree">${Math.max(1, Math.round(voixSite[id].d / 60))} min</small>`);
  }
  async function charger(f, defaut) {
    const avance = f === 'une.json' && window.RADAR_UNE; if (avance) window.RADAR_UNE = null;
    const adresse = `data/${f}?v=${Date.now() / 6e4 | 0}`; charger.adresses[f] = adresse;
    const reseau = avance ? avance.then(d => d ?? defaut) : fetch(adresse).then(r => r.ok ? r.json() : defaut).catch(() => defaut);
    // ouverture de l'appli : si Internet traîne, la dernière version gardée en mémoire s'affiche tout de suite et la nouvelle suit
    if (racine.classList.contains('attend') && 'caches' in window) {
      const garde = new Promise(ok => setTimeout(() => ok(null), 220)).then(() => caches.match(new URL(`data/${f}`, location.href).href)).then(r => r?.ok ? r.json() : null).catch(() => null);
      const v = await Promise.race([reseau.then(d => ({ d })), garde.then(d => d ? { d, vieux: true } : reseau.then(x => ({ d: x })))]);
      return v.d;
    }
    return reseau;
  }
  charger.adresses = {};
  function horsLigne() {
    const maj = () => document.body.classList.toggle('hors-ligne', !navigator.onLine);
    addEventListener('online', maj); addEventListener('offline', () => { maj(); toast('Hors connexion : les articles déjà chargés restent lisibles'); }); maj();
    if (!('serviceWorker' in navigator) || !navigator.onLine) return;
    const lancer = () => etat.articles.slice(0, 30).map(a => a.image?.url && photo(a.image.url, 720)).filter(Boolean).forEach((u, i) => setTimeout(() => fetch(u, { mode: /^https?:/.test(u) ? 'no-cors' : 'same-origin' }).catch(() => {}), i * 300));
    ('requestIdleCallback' in window ? requestIdleCallback : f => setTimeout(f, 4000))(lancer);
    navigator.serviceWorker.ready.then(reg => reg.periodicSync?.register('articles', { minInterval: 4 * 3600e3 })).catch(() => {});
  }
  /* ======================= Effets et menus (Radar Futur 3) ======================= */
  // Fil « En direct » : les derniers titres défilent doucement (pause au survol)
  // Ce qui s'est passé depuis la dernière visite : les trois actus les plus importantes, et le nombre de nouvelles
  var visiteAvant = Number(memoire.lire('visite', 0)) || 0;
  const noterVisite = () => memoire.ecrire('visite', Date.now());
  setTimeout(noterVisite, 20000); document.addEventListener('visibilitychange', () => { if (document.hidden) noterVisite(); });
  function depuisVisite(arts, principal) {
    const ecart = (Date.now() - visiteAvant) / 36e5;
    if (!visiteAvant || ecart < 4 || ecart > 24 * 21) return '';
    const neufs = arts.filter(a => Date.parse(a.date) > visiteAvant); if (neufs.length < 3) return '';
    const d = new Date(visiteAvant), h = `${d.getHours()} h`, jours = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(visiteAvant).setHours(0, 0, 0, 0)) / 864e5);
    const quand = jours < 1 ? `${d.getHours() < 12 ? 'ce matin' : d.getHours() < 18 ? 'cet après-midi' : 'ce soir'}, ${h}` : jours === 1 ? `hier, ${h}` : jours < 7 ? d.toLocaleDateString('fr-FR', { weekday: 'long' }) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    const top = neufs.filter(a => a !== principal).sort((a, b) => importance(b) - importance(a)).slice(0, 3);
    return `<section class="visite lentille" aria-label="Depuis votre dernière visite"><header><div><span class="x-etiquette">Depuis votre dernière visite</span><h2>${neufs.length} nouvelles actus <small>depuis ${esc(quand)}</small></h2></div><a class="lien-fleche" href="#/actus">Tout voir</a></header>
      <ol>${top.map(a => `<li><a href="${lienArticle(a)}">${a.image ? imgPhoto(a.image.url || a.image, 160, 'loading="lazy" alt=""') : ''}<span><b>${esc(a.titre)}</b><small>${esc(rubrique(a.rubrique).court || rubrique(a.rubrique).nom)} · ${dateRelative(a.date)}</small></span></a></li>`).join('')}</ol></section>`;
  }
  // « En direct » : une petite pile de cartes au téléphone (elle tourne toute seule, ou au doigt), un tableau de trois cases à l'ordinateur.
  const listeDirect = () => recentsDabord(etat.articles).slice(0, 12);
  const carteDirect = a => `<a class="dr-carte" href="${lienArticle(a)}" data-rub="${esc(a.rubrique)}" draggable="false"><span class="dr-img">${a.image ? imgPhoto(a.image.url || a.image, 160, 'draggable="false"') : icone(a.rubrique)}</span><span class="dr-texte"><small><em>En direct</em><i></i>${esc(rubrique(a.rubrique).court || rubrique(a.rubrique).nom)} · ${dateRelative(a.date)}</small><b>${esc(a.titre)}</b></span><span class="dr-fil" aria-hidden="true"><b></b></span></a>`;
  function filDirect() {
    const l = listeDirect(); if (l.length < 6) return '';
    return `<section class="direct" aria-label="En direct, les dernières actualités"><span class="dr-titre"><i></i>En direct</span>${[0, 1, 2].map(k => `<div class="dr-case">${carteDirect(l[k])}</div>`).join('')}</section>`;
  }
  function directVivant(zone) {
    if (!zone) return;
    const l = listeDirect(), cases = $$('.dr-case', zone), un = petitEcran(), rang = cases.map((_, k) => k); let suivante = un ? 1 : 3, tour = 0, vu = true, arret = false, minuteur = 0;
    const occupee = i => !un && rang.includes(i);
    const poser = (c, k, i, sens = 0) => {   // sens : 0 la carte roule vers le haut, ±1 elle part du côté du doigt
      const vieille = $('.dr-carte', c); rang[k] = i; c.insertAdjacentHTML('afterbegin', carteDirect(l[i])); const neuve = c.firstElementChild;
      vieille.classList.add('part'); vieille.setAttribute('aria-hidden', 'true'); vieille.tabIndex = -1; const t0 = getComputedStyle(vieille).transform, depart = t0 === 'none' ? 'translateX(0)' : t0;
      if (un) { sens = sens || -1; for (const x of neuve.children) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 90, fill: 'backwards' }); }   // le contenu de la suivante n'apparaît qu'une fois la place libre
      vieille.animate(sens ? [{ transform: depart, opacity: 1 }, { transform: `translateX(${sens * 115}%) rotate(${sens * 5}deg)`, opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-46%) scale(.95)', opacity: 0 }], { duration: sens ? 260 : 300, easing: sens ? 'cubic-bezier(.3, .4, .6, 1)' : 'cubic-bezier(.5, 0, .8, .5)', fill: 'forwards' }).onfinish = () => vieille.remove();
      neuve.animate([{ transform: un ? 'translateY(8px) scale(.94)' : 'translateY(46%) scale(.95)', opacity: un ? .75 : 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: sens || un ? 0 : 130, easing: 'cubic-bezier(.2, 1.25, .35, 1)', fill: 'backwards' });
    };
    const avancer = (d = 1, sens = 0) => {
      const k = un ? 0 : tour++ % 3; let i = un ? (rang[0] + d + l.length) % l.length : suivante; if (!un) { while (occupee(i)) i = (i + 1) % l.length; suivante = (i + 1) % l.length; }
      poser(cases[k], k, i, sens);
    };
    // au téléphone, un fil de lumière se remplit au bas de la carte : quand il est plein, elle s'en va avec tout ce qu'elle porte et la suivante monte
    let fil = null; const DUREE = 4600;
    const remplir = () => { fil?.cancel(); fil = null; const b = $('.dr-carte:not(.part) .dr-fil b', cases[0]); if (!b || mouvementReduit()) return; fil = b.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: DUREE, fill: 'forwards' }); if (!vu || document.hidden) fil.pause(); const f = fil; f.onfinish = () => { if (fil !== f || !zone.isConnected) return; avancer(); remplir(); }; };
    const attendre = () => { if (un) return remplir(); clearTimeout(minuteur); if (mouvementReduit()) return; minuteur = setTimeout(() => { if (!zone.isConnected) return; if (vu && !arret && !document.hidden) avancer(); attendre(); }, 3600); };
    new IntersectionObserver(e => { vu = e[0].isIntersecting; if (fil) vu && !document.hidden ? fil.play() : fil.pause(); }).observe(zone); if (un) document.addEventListener('visibilitychange', () => { if (fil && zone.isConnected) document.hidden || !vu ? fil.pause() : fil.play(); });
    zone.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') arret = true; }); zone.addEventListener('pointerleave', () => { arret = false; }); zone.addEventListener('focusin', () => { arret = true; }); zone.addEventListener('focusout', () => { arret = false; });
    if (un) {
      const c = cases[0]; let g = null, bouge = false;
      c.addEventListener('pointerdown', e => { const x = $('.dr-carte:not(.part)', c); g = { e: x, x: e.clientX, px: e.clientX, t: performance.now(), v: 0 }; bouge = false; fil?.pause(); });
      c.addEventListener('pointermove', e => { if (!g) return; const dx = e.clientX - g.x, t = performance.now(); g.v = g.v * .5 + (e.clientX - g.px) / Math.max(4, t - g.t) * .5; g.px = e.clientX; g.t = t; if (!bouge && Math.abs(dx) < 7) return; if (!bouge) { bouge = true; c.setPointerCapture(e.pointerId); } g.e.style.transform = `translateX(${dx}px) rotate(${dx * .018}deg)`; });
      const fin = () => { if (!g) return; const dx = g.px - g.x, { v, e } = g; g = null; if (!bouge) { fil?.play(); return; } if (Math.abs(dx) > 70 || Math.abs(v) > .45 && Math.abs(dx) > 18) { avancer(dx < 0 ? 1 : -1, Math.sign(dx)); return remplir(); } fil?.play(); const t0 = e.style.transform; e.style.transform = ''; e.animate([{ transform: t0 }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2, 1.5, .4, 1)' }); };
      c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin); c.addEventListener('click', e => { if (bouge) { e.preventDefault(); bouge = false; } }, true);
    }
    attendre();
  }
  // Vidéos récentes des chaînes tech françaises (base entretenue par le robot)
  let videosBase = null;
  async function blocVideos(zone) {
    if (!zone) return;
    videosBase = videosBase || await charger('videos.json', []);
    const liste = (Array.isArray(videosBase) ? videosBase : []).filter(v => /^[\w-]{11}$/.test(v.id)).slice(0, 16);
    if (liste.length < 3 || !zone.isConnected) return;
    zone.hidden = false;
    zone.innerHTML = `<div class="tete-section"><h2>Les vidéos de la semaine</h2></div><div class="rangee">${liste.map(v => `<button type="button" class="carte-video" data-video-yt="${esc(v.id)}"><span class="vv" style="background-image:url(https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg)"></span><b>${esc(v.titre)}</b><small>${esc(v.chaine)} · ${dateRelative(v.date)}</small></button>`).join('')}</div>`;
    brancherRangees();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-video-yt]'); if (!b) return;
    const fond = document.createElement('div'); fond.className = 'visionneuse';
    fond.innerHTML = `<div style="width:min(1000px,100%);aspect-ratio:16/9"><iframe style="width:100%;height:100%;border:0;border-radius:14px" src="https://www.youtube-nocookie.com/embed/${b.dataset.videoYt}?autoplay=1" title="Vidéo" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div><button type="button" class="icone-bouton" aria-label="Fermer">×</button>`;
    fond.addEventListener('click', ev => { if (ev.target === fond || ev.target.closest('button')) fond.remove(); });
    document.body.appendChild(fond);
  });
  // L'onglet actif : une goutte de verre. Son bord avant file vers le nouvel onglet, son bord arrière le rattrape : elle s'étire, s'amincit, puis se repose.
  const gouttes = new WeakMap(), LG = 260;
  function goutteMenu(nav, actif, haut, ecart) {
    if (!nav?.offsetWidth) return;
    let g = gouttes.get(nav); if (!g) { const e = document.createElement('i'); e.className = 'goutte-menu'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = '<i></i>'; nav.prepend(e); gouttes.set(nav, g = { e, a: null, b: null, va: 0, vb: 0, film: null }); }
    if (!actif) { g.e.classList.remove('la'); g.a = null; return; }
    const A = actif.offsetLeft + ecart, B = actif.offsetLeft + actif.offsetWidth - ecart, H = nav.offsetHeight;
    const image = (a, b, v) => { const mince = Math.min(haut * .2, Math.abs(v) * .0052), y = (H - haut) / 2 + mince, x = Math.max(0, (LG - (b - a)) / 2); return { transform: `translate3d(${(a + b) / 2 - LG / 2}px, 0, 0)`, clipPath: `inset(${y}px ${x}px ${y}px ${x}px round ${haut}px)` }; };
    const poser = () => { Object.assign(g, { a: A, b: B, va: 0, vb: 0, film: null }); Object.assign(g.e.style, image(A, B, 0)); g.e.classList.add('la'); };
    if (g.a === null || mouvementReduit()) { g.e.getAnimations().forEach(x => x.cancel()); return poser(); }
    if (g.film) { const k = g.film[Math.min(g.film.length - 1, Math.round((performance.now() - g.t0) / 1000 * 60))]; [g.a, g.b, g.va, g.vb] = k; }   // reprise en plein mouvement, sans saut
    if (Math.abs(g.a - A) < .5 && Math.abs(g.b - B) < .5) return poser();
    const droite = (A + B) > (g.a + g.b), dur = [430, 34], mou = [190, 25.5], ra = droite ? mou : dur, rb = droite ? dur : mou, film = []; let { a, b, va, vb } = g;
    for (let i = 0; i < 90; i++) { film.push([a, b, va, vb]); for (let k = 0; k < 4; k++) { const d = 1 / 240; va += ((A - a) * ra[0] - va * ra[1]) * d; vb += ((B - b) * rb[0] - vb * rb[1]) * d; a += va * d; b += vb * d; } if (i > 12 && Math.abs(a - A) + Math.abs(b - B) < .3 && Math.abs(va) + Math.abs(vb) < 6) break; }
    film.push([A, B, 0, 0]); g.film = film; g.t0 = performance.now(); g.e.getAnimations().forEach(x => x.cancel()); Object.assign(g.e.style, image(A, B, 0));
    const f = g.e.animate(film.map(([x, y, u, w]) => image(x, y, (u + w) / 2)), { duration: (film.length - 1) * 1000 / 60, easing: 'linear' }); f.finished.then(() => { if (g.film === film) poser(); }, () => {});
  }
  const majIndicateur = () => { const n = $('#nav-principale'); goutteMenu(n, $(':scope > a[aria-current]', n), 38, 0); };
  const majPastille = () => { const n = $('#barre-app'), a = $('[aria-current]', n); goutteMenu(n, a?.classList.contains('barre-labo') ? null : a, 50, Math.max(0, ((a?.offsetWidth || 0) - 64) / 2)); };
  addEventListener('resize', () => { for (const n of [$('#nav-principale'), $('#barre-app')]) { const g = gouttes.get(n); if (g) g.a = null; } majIndicateur(); majPastille(); });
  // Menus déroulants : rubriques et catégories du comparateur
  function installerMenus() {
    const nav = $('#nav-principale'); if (!nav || $('.nav-menu', nav)) return;
    const fleche = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    nav.insertAdjacentHTML('beforeend', `<div class="nav-menu"><button type="button" aria-expanded="false" aria-controls="menu-rubriques">Rubriques${fleche}</button><div class="menu-deroulant lentille" id="menu-rubriques"></div></div>`);
    const bouton = $('.nav-menu > button', nav), menu = $('#menu-rubriques');
    const remplir = async () => {
      const cats = P() ? await P().categories() : [];
      menu.innerHTML = `<div class="md-grille">${etat.rubriques.map(r => { const d = recentsDabord(etat.articles.filter(a => a.rubrique === r.id))[0]; return `<a class="md-item" data-rub="${esc(r.id)}" href="#/rubrique/${esc(r.id)}">${icone(r.id)}<b>${esc(r.nom)}</b><small>${d ? esc(d.titre) : 'Bientôt'}</small></a>`; }).join('')}</div>
        ${cats.length ? `<div class="md-pied"><span>Comparateur : ${cats.slice(0, 6).map(c => `<a href="#/comparateur/${c.id}" style="font-weight:600;color:var(--texte)">${esc(c.nom)}</a>`).join(' · ')}</span><a class="lien-fleche" href="#/comparateur">Toutes les catégories</a></div>` : ''}`;
    };
    let minuterie, ouvertA = 0;
    const ouvrir = v => { clearTimeout(minuterie); if (v && !menu.classList.contains('ouvert')) { remplir(); ouvertA = performance.now(); } menu.classList.toggle('ouvert', v); bouton.setAttribute('aria-expanded', String(v)); };
    // Avec la souris, le menu s'ouvre au survol : le clic qui suit ne doit pas le refermer.
    bouton.onclick = () => ouvrir(!menu.classList.contains('ouvert') || performance.now() - ouvertA < 900);
    const zone = $('.nav-menu', nav);
    if (matchMedia('(hover: hover)').matches) { zone.addEventListener('mouseenter', () => { clearTimeout(minuterie); minuterie = setTimeout(() => ouvrir(true), 90); }); zone.addEventListener('mouseleave', () => { clearTimeout(minuterie); minuterie = setTimeout(() => ouvrir(false), 480); }); }
    menu.addEventListener('click', e => { if (e.target.closest('a')) ouvrir(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') ouvrir(false); });
    document.addEventListener('click', e => { if (!zone.contains(e.target)) ouvrir(false); });
  }
  // Reflet qui suit le pointeur sur les cartes
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.addEventListener('pointermove', e => {
      const c = e.target.closest?.('.carte-produit, .tuile-cat, .carte-test, .carte-comp, .ac-meilleur, .tuile, .une-cote, .section.duo > div, .point-jour'); if (!c) return;
      if (!c.classList.contains('reflet')) c.classList.add('reflet');
      const r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });
  }
  // Cartes qui s'inclinent légèrement vers le pointeur
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !mouvementReduit()) {
    let carteActive = null;
    document.addEventListener('pointermove', e => {
      const c = e.target.closest?.('.carte-produit, .tuile-cat, .carte-test, .carte-comp, .ac-meilleur, .carte-video');
      if (carteActive && carteActive !== c) { carteActive.style.removeProperty('--rx'); carteActive.style.removeProperty('--ry'); carteActive.style.removeProperty('--ty'); }
      carteActive = c; if (!c) return;
      c.classList.add('incline');
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      c.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`); c.style.setProperty('--ry', `${(x * 8).toFixed(2)}deg`); c.style.setProperty('--ty', '-3px');
    }, { passive: true });
  }
  // Apparitions au défilement, notes qui se remplissent, chiffres qui défilent
  const revelation = 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches ? new IntersectionObserver(entrees => {
    for (const e of entrees) {
      if (!e.isIntersecting) continue;
      const el = e.target; revelation.unobserve(el);
      el.classList.add('vu');
      el.querySelectorAll('.a-remplir').forEach((n, i) => setTimeout(() => n.classList.remove('a-remplir'), 80 + i * 60));
      el.querySelectorAll('[data-compte]').forEach(b => {
        const fin = +b.dataset.compte, t0 = performance.now();
        const pas = t => { const k = Math.min(1, (t - t0) / 900); b.textContent = Math.round(fin * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(pas); };
        requestAnimationFrame(pas);
      });
    }
  }, { rootMargin: '0px 0px -8% 0px' }) : null;
  if (revelation) document.documentElement.classList.add('js-revele');
  function preparerRevelations() {
    if (!revelation) return;
    const calme = racine.classList.contains('attend');   // première page de l'appli : ce qui est déjà à l'écran ne glisse pas
    $$('main .section, main .point-jour, main .une-secondaires, main .labo-bandeau, main .pp-bloc, main .famille, main .liste-produits, main .accueil-comparateur, main .tableau-defilant, main .verdict-ia, main .encadres, main .outils-ia, main .galerie')
      .forEach(el => { if (el.classList.contains('revele')) return; if (calme && el.getBoundingClientRect().top < innerHeight) { el.classList.add('revele', 'vu', 'calme'); return; } el.classList.add('revele'); revelation.observe(el); });
    $$('main .note, main .barre-note').forEach(n => { if (n.dataset.anime) return; n.dataset.anime = '1'; const bloc = n.closest('.revele'); if (bloc && !bloc.classList.contains('vu')) n.classList.add('a-remplir'); });
    $$('main .point-jour b').forEach(b => { if (!b.dataset.compte && /^\d+$/.test(b.textContent)) { b.dataset.compte = b.textContent; b.textContent = '0'; } });
  }
  // le contenu des pages arrive parfois en deux temps (comparateur, vidéos) : on observe main
  new MutationObserver(() => { clearTimeout(preparerRevelations.m); preparerRevelations.m = setTimeout(preparerRevelations, 30); }).observe(main, { childList: true, subtree: true });

  // Barre de progression de lecture (articles et fiches)
  const progression = document.createElement('div'); progression.className = 'progression-lecture'; progression.hidden = true; document.body.appendChild(progression);
  addEventListener('scroll', () => {
    if (progression.hidden) return;
    const h = document.documentElement.scrollHeight - innerHeight;
    progression.style.setProperty('--p', h > 0 ? Math.min(1, scrollY / h).toFixed(4) : 0);
  }, { passive: true });

  // Tout le contenu (textes, sources, fiches) : lu d'un coup, ou en arrière-plan quand l'accueil léger est déjà affiché
  async function chargerTout() {
    const [articles, rubriques, meta, tests, comparatifs] = await Promise.all([charger('articles.json', null), charger('rubriques.json', null), charger('meta.json', null), charger('tests.json', []), charger('comparatifs.json', [])]);
    if (!Array.isArray(articles)) return null;
    return { articles, rubriques: Array.isArray(rubriques) && rubriques.length ? rubriques : etat.rubriques, meta, tests: Array.isArray(tests) ? parRayon(recentsDabord(tests)) : [], comparatifs: Array.isArray(comparatifs) ? parRayon(recentsDabord(comparatifs)) : [] };
  }
  function completer() {
    etat.leger = true;
    const essayer = async (reste = 6) => {
      const t = await chargerTout();
      if (!t) { if (reste) { await new Promise(s => setTimeout(s, 4000)); return essayer(reste - 1); } return; }
      const connus = new Set(etat.articles.map(a => a.id)), nouveaux = t.articles.filter(a => !connus.has(a.id)).length, affichee = etat.meta?.derniereMiseAJour;
      Object.assign(etat, t); etat.leger = false; listeProduits();
      if (nouveaux && affichee !== t.meta?.derniereMiseAJour) boutonNouveautes(nouveaux);
      // première visite : ces gros fichiers sont rangés pour la lecture hors connexion, sans être retéléchargés
      navigator.serviceWorker?.ready.then(reg => reg.active?.postMessage({ lourdes: charger.adresses })).catch(() => {});
    };
    etat.complet = essayer();
  }
  async function demarrer() {
    const une = window.RADAR_DONNEES ? null : await charger('une.json', null);
    if (window.RADAR_DONNEES) Object.assign(etat, window.RADAR_DONNEES);
    else if (une?.articles?.length) {
      Object.assign(etat, { articles: une.articles, tests: parRayon(recentsDabord(une.tests || [])), comparatifs: parRayon(recentsDabord(une.comparatifs || [])), meta: une.meta });
      if (une.rubriques?.length) etat.rubriques = une.rubriques;
      etat.leger = true;
      // le gros du contenu part après le premier affichage, pour ne pas retarder l'ouverture
      etat.complet = new Promise(ok => { completer.go = () => { completer.go = () => {}; completer(); etat.complet.then(ok); }; });
    } else {
      const [articles, rubriques, meta, tests, comparatifs] = await Promise.all([charger('articles.json', []), charger('rubriques.json', null), charger('meta.json', null), charger('tests.json', []), charger('comparatifs.json', [])]);
      etat.articles = Array.isArray(articles) ? articles : [];
      etat.tests = Array.isArray(tests) ? parRayon(recentsDabord(tests)) : [];
      etat.comparatifs = Array.isArray(comparatifs) ? parRayon(recentsDabord(comparatifs)) : [];
      if (Array.isArray(rubriques) && rubriques.length) etat.rubriques = rubriques;
      etat.meta = meta;
    }
    // favoris enregistrés avant cette version : on fait leur copie tant que l'article est encore dans le fil
    let copiesAjoutees = false;
    for (const id of favoris) { const a = !copiesFavoris[id] && etat.articles.find(x => x.id === id); if (a) { copiesFavoris[id] = allege(a); copiesAjoutees = true; } }
    if (copiesAjoutees) memoire.ecrire('favoris-copies', copiesFavoris);
    if (etat.meta?.derniereMiseAJour) $('#maj').textContent = `Mis à jour ${dateRelative(etat.meta.derniereMiseAJour)}.`;
    listeProduits();
    chargerVoix();
    installerAssistant();
    installerMenus();
    addEventListener('hashchange', () => router(false));
    // Un lien direct (notification, partage) vers une page rangée dans extras.js ou explorer.js, lus après ce fichier : on les attend, sinon l'accueil s'affichait à la place.
    if (document.readyState === 'loading' && pageDe(location.hash)) await new Promise(ok => document.addEventListener('DOMContentLoaded', ok, { once: true }));
    router(false);
    router.pret = true;
    finirDemarrage();
    // les photos de la première page passent d'abord, les gros fichiers ensuite
    if (etat.leger) setTimeout(() => completer.go(), navigator.connection?.saveData ? 15000 : 2500);
    horsLigne();
    surveillerNouveautes();
  }
  demarrer();
})();
