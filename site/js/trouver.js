/* Radar Futur : quelle page du site répond à cette question ? Fiche, comparaison, dernier modèle, classement ou dossier d'une marque.
   Fonction sans effet de bord (testée par robot/essais/trouver.mjs) : elle rend un lien, ou rien. */
(function (racine) {
  'use strict';
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const mots = s => norm(s).replace(/([a-z0-9])\+/g, '$1+ ').split(/[^a-z0-9+]+/).filter(Boolean);
  // façons courantes de nommer une catégorie
  const FAMILLES = { smartphone: 'telephone telephones smartphone smartphones portable mobile', 'voiture-electrique': 'voiture voitures auto autos vehicule vehicules bagnole', tablette: 'tablette tablettes', 'pc-portable': 'ordinateur ordinateurs laptop laptops', 'mini-pc': 'minipc', montre: 'montre montres smartwatch', tv: 'tele teles tv tvs televiseur televiseurs television', casque: 'casque casques', ecouteurs: 'ecouteurs ecouteur', console: 'console consoles', enceinte: 'enceinte enceintes', drone: 'drone drones', 'appareil-photo': 'camera appareil', 'robot-tondeuse': 'tondeuse tondeuses', trottinette: 'trottinette trottinettes', 'velo-electrique': 'velo velos', liseuse: 'liseuse liseuses', ssd: 'ssd', processeur: 'processeur processeurs', 'carte-graphique': 'gpu graphique', videoprojecteur: 'videoprojecteur projecteur', 'routeur-wifi': 'routeur routeurs', 'ecran-pc': 'moniteur moniteurs', 'aspirateur-robot': 'aspirateur', 'aspirateur-balai': 'balai' };
  const VIDES = new Set('le la les l un une des de du d et ou a au aux en dans sur pour par avec sans ce cet cette ces c est qu que qui quoi quel quelle quels quelles sont ai as avez me moi je tu il elle on nous vous ils mon ton son ma ta sa mes tes ses dit dis dire donne donner montre montrer parle parler explique expliquer ouvre ouvrir page fiche voir va sais savoir peux peut veux veut voudrais aimerais s il te plait stp svp ah ouais oui ok et tout truc trucs info infos information informations tout tous toutes sur propos ete a t y'.split(' '));
  // ce qu'une fiche contient : ces mots ne changent pas de sujet
  const DANS_FICHE = new Set('prix coute cout combien caracteristique caracteristiques technique techniques specs note notes avis test autonomie batterie ecran photo appareil camera poids taille puissance processeur puce memoire stockage charge sortie date vaut bien bon mieux dernier derniere derniers dernieres nouveau nouvelle recent recente plus modele version'.split(' '));
  const COMPARER = /\b(vs|versus|contre|compar\w*|difference|entre|ou bien|lequel|laquelle|(?:mieux|meilleure?|moins bien|plus \w+) que|ou (?:un |une |le |la |l )?\w+)\b/, DERNIER = /\b(derniers?|dernieres?|nouveau|nouvelle|plus recente?|tout recent)\b/, MEILLEUR = /\b(meilleurs?|meilleures?|top|classement)\b/;

  // « Pro », « Ultra »… changent le modèle : un iPhone 17 n'est pas la réponse à « iPhone 17 Pro »
  const VARIANTES = ['pro', 'max', 'ultra', 'plus', 'fe', 'mini', 'lite', 'air', 'fold', 'flip', 'xl', 'slim', 'se'], SUFFIXES = ['e', 'tech', 'electrique', 'electric', '5g', '4g', 'ev', 'edition', 'sans', 'fil'];
  const SEULS = ['iphone', 'galaxy', 'pixel', 'macbook', 'ipad', 'watch', 'model', 'phone', 'switch', 'xbox', 'playstation'];
  function produits(q, index) {
    const t = mots(norm(q).replace(/\bps ?([45])\b/g, 'playstation $1')), a = new Set(t), l = [], plusMot = /\bplus (recent|beau|cher|rapide|grand|puissant)/.test(norm(q));
    // les mots du modèle doivent se suivre dans la question ; « Pro » n'exclut un modèle que s'il est écrit juste après lui
    // (avant : « le Pixel 11 est mieux que l'iPhone 18 Pro ? » oubliait le Pixel et ouvrait l'iPhone)
    const place = base => { let mieux = null; t.forEach((x, i) => { if (!base.includes(x)) return; const vus = new Set(); for (let j = i; j < t.length && j < i + base.length + 2; j++) { if (base.includes(t[j])) vus.add(t[j]); if (vus.size === new Set(base).size) { if (!mieux || j - i < mieux[1] - mieux[0]) mieux = [i, j]; break; } } }); return mieux; };
    for (const p of index) {
      const nom = mots(p.nom), marque = mots(p.marque), sans = nom.filter(m => !marque.includes(m)), long = sans.length ? sans : nom, noyau = long.filter(m => !SUFFIXES.includes(m)), base = noyau.length ? noyau : long;
      if (base.length === 1 && SEULS.includes(base[0])) continue;
      const chiffres = base.filter(m => /\d/.test(m)), code = chiffres.find(m => /[a-z]/.test(m) && m.length >= 3 && a.has(m));
      const complet = base.every(m => a.has(m)) && (base.length > 1 || chiffres.length && marque.some(m => a.has(m)) || base[0].length > 4 || code);
      // « S26 » tout seul suffit à reconnaître le modèle, si rien d'autre ne manque que le nom de la gamme
      const court = !complet && code && chiffres.every(m => a.has(m)) && base.filter(m => !a.has(m)).length === 1 && base.indexOf(code) > 0 && base.indexOf(code) === base.length - 1;
      const ici = complet ? place(base) : court ? [t.indexOf(code), t.indexOf(code)] : null; if (!ici) continue;
      if (t.slice(ici[1] + 1, ici[1] + 3).some((v, k, s) => VARIANTES.includes(v) && (k === 0 || VARIANTES.includes(s[0]) || SUFFIXES.includes(s[0])) && !nom.includes(v) && !(v === 'plus' && plusMot))) continue;
      if (complet || court) l.push({ p, base, poids: base.length + (marque.some(m => a.has(m)) ? .5 : 0) - (court ? .6 : 0) });
    }
    // « Galaxy S26 Ultra » contient « Galaxy S26 » : on garde le plus précis
    return l.filter(x => !l.some(y => y !== x && y.base.length > x.base.length && x.base.every(m => y.base.includes(m)))).sort((x, y) => y.poids - x.poids || (y.p.note ?? 0) - (x.p.note ?? 0));
  }
  function trouver(q, { index = [], aujourdhui = new Date() } = {}) {
    const n = norm(q), t = mots(q), a = new Set(t), lienP = p => `#/produit/${p.categorie}/${encodeURIComponent(p.id)}`;
    const l = produits(q, index), paru = p => /^\d{4}(-\d{2})?/.test(p.sortie) && new Date(p.sortie.slice(0, 7)) <= aujourdhui;
    const reste = (...pris) => t.filter(m => !VIDES.has(m) && !DANS_FICHE.has(m) && !pris.some(p => p.includes(m))).length;
    if (l.length >= 2 && l[0].p.categorie === l[1].p.categorie && COMPARER.test(n)) {
      const m = l.filter(x => x.p.categorie === l[0].p.categorie).slice(0, 3).map(x => x.p);
      return { genre: 'comparaison', nom: m.map(p => p.nom).join(' et '), lien: `#/comparer/${m[0].categorie}/${m.map(p => encodeURIComponent(p.id)).join(',')}`, direct: true };
    }
    if (l.length) { const p = l[0].p; return { genre: 'produit', nom: p.nom, lien: lienP(p), direct: !(COMPARER.test(n) && /\b(vs|versus|contre|compar\w*|entre|que|ou)\b/.test(n) && !/\b(compare|comparer) (le|la|les|mon|ma)? ?prix/.test(n)) && !/nouveaut|rumeur|fuite|annonce|actu|news|quand/.test(n) && reste(mots(p.nom), mots(p.marque), ['ps5', 'ps4']) < 2 }; }
    const marques = new Map(index.filter(p => p.marque).map(p => [norm(p.marque), p.marque])), marque = [...marques.keys()].filter(m => m.length > 1 && (m.includes(' ') || m.includes('-') ? n.includes(m) : a.has(m))).sort((x, y) => y.length - x.length)[0];
    let cat = Object.keys(FAMILLES).find(c => FAMILLES[c].split(' ').some(m => a.has(m)) && index.some(p => p.categorie === c));
    if (cat === 'smartphone' && /ordinateur|\bpc\b/.test(n)) cat = 'pc-portable';
    if (/\bpc\b/.test(n) && !cat) cat = 'pc-portable';
    if (/\b(iphone|galaxy|pixel|macbook|ipad)\b/.test(n) && DERNIER.test(n)) {
      const g = n.match(/\b(iphone|galaxy|pixel|macbook|ipad)\b/)[1], m = index.filter(p => mots(p.nom).includes(g) && (!cat || p.categorie === cat)).filter(paru).sort(recent)[0];
      if (m) return { genre: 'dernier', nom: m.nom, lien: lienP(m), direct: true };
    }
    // « le dernier Samsung » : sans précision, on pense au téléphone, sinon à ce que la marque fait
    if (!cat && marque && DERNIER.test(n) && reste([marque]) === 0) { const l2 = index.filter(p => norm(p.marque) === marque); cat = l2.some(p => p.categorie === 'smartphone') ? 'smartphone' : l2[0]?.categorie; }
    if (cat && DERNIER.test(n)) {
      const m = index.filter(p => p.categorie === cat && (!marque || norm(p.marque) === marque)).filter(paru).sort(recent)[0];
      if (m) return { genre: 'dernier', nom: m.nom, lien: lienP(m), direct: true };
    }
    if (cat && MEILLEUR.test(n)) return { genre: 'classement', nom: 'le classement', lien: `#/comparateur/${cat}`, direct: true };
    if (cat && marque && COMPARER.test(n)) return { genre: 'classement', nom: 'le comparateur', lien: `#/comparateur/${cat}`, direct: false };
    // une marque ou une entreprise, seule : son dossier complet
    const seules = t.filter(m => !VIDES.has(m) && !['entreprise', 'marque', 'societe', 'histoire', 'raconte', 'presente'].includes(m));
    const entreprise = marque && seules.every(m => marque.split(/[^a-z0-9]+/).includes(m)) ? marques.get(marque) : seules.length === 1 && ENTREPRISES[seules[0]];
    if (entreprise) return { genre: 'dossier', nom: entreprise, lien: `#/explorer/${encodeURIComponent(entreprise)}`, direct: true };
    return null;
  }
  // le plus récent parmi les vrais produits connus : une fiche presque vide ne fait pas « le dernier téléphone »
  const solide = p => p.note !== null && p.note >= 7 && p.confiance !== 'faible' && p.image;
  const recent = (x, y) => !!solide(y) - !!solide(x) || String(y.sortie || '').localeCompare(String(x.sortie || '')) || (y.note ?? 0) - (x.note ?? 0);
  const ENTREPRISES = { google: 'Google', apple: 'Apple', microsoft: 'Microsoft', meta: 'Meta', amazon: 'Amazon', openai: 'OpenAI', anthropic: 'Anthropic', nvidia: 'Nvidia', tesla: 'Tesla', spacex: 'SpaceX', samsung: 'Samsung', intel: 'Intel', amd: 'AMD', tsmc: 'TSMC', nintendo: 'Nintendo', sony: 'Sony', mistral: 'Mistral AI', huawei: 'Huawei', xiaomi: 'Xiaomi', netflix: 'Netflix', byd: 'BYD', renault: 'Renault', qualcomm: 'Qualcomm', nasa: 'NASA', valve: 'Valve', tiktok: 'TikTok', bytedance: 'ByteDance', figure: 'Figure' };
  racine.RFTrouver = trouver;
})(typeof window === 'undefined' ? globalThis : window);
