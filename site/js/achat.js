/* Fiche produit : « Est-il fait pour vous ? » (calculé ici, sans IA, avec les notes du catalogue) et « Quelle version prendre ? » (versions, prix du moment, vérifiés dans les pages lues). */
(() => {
  const R = () => window.RF, NB = '\u00a0';
  const euro = v => `${v.toLocaleString('fr-FR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: v % 1 ? 2 : 0 }).replace(/[\u202f\s]/g, NB)}${NB}€`;
  const virgule = n => String(Math.round(n * 10) / 10).replace('.', ',');
  const age = s => { const m = String(s || '').match(/^(\d{4})(?:-(\d\d))?/); return m ? (Date.now() - new Date(+m[1], +(m[2] || 7) - 1, 1)) / 3.156e10 : null; };
  const court = nom => String(nom || '').replace(/\s+\(.*?\)\s*$/, '').slice(0, 40);

  /** L'avis, à partir de ce qui compte pour lui et de son budget. Rien n'est inventé : tout vient des notes et des prix du catalogue. */
  function juger(f, c, fiches, choix, budget, prixDuJour) {
    const voulus = choix.filter(k => c.criteres.some(x => x.cle === k)), cles = voulus.filter(k => typeof f.notes?.[k] === 'number'), sansNote = voulus.filter(k => !cles.includes(k)), rien = voulus.length > 0 && !cles.length, poids = k => c.criteres.find(x => x.cle === k)?.poids || 1;
    const score = x => { const l = (cles.length ? cles : c.criteres.map(k => k.cle)).filter(k => typeof x.notes?.[k] === 'number'); if (!l.length || cles.length && l.length < cles.length) return null;
      const p = l.map(k => cles.length ? 1 : poids(k)), t = p.reduce((a, b) => a + b, 0); return l.reduce((a, k, i) => a + x.notes[k] * p[i], 0) / t; };
    const nomDe = k => c.criteres.find(x => x.cle === k).nom, prix = prixDuJour || f.specs?.prix || null, s = rien ? null : score(f), trop = !!(budget && prix && prix > budget * 1.03);
    const rivaux = fiches.filter(x => x.id !== f.id && !x.aVenir && x.note != null && x.confiance !== 'faible' && (age(x.specs?.sortie) ?? 0) < 3.2).map(x => ({ f: x, s: score(x) })).filter(x => x.s !== null);
    const rang = s === null ? 0 : 1 + rivaux.filter(x => x.s > s + 0.049).length, total = rivaux.length + 1, dansLeHaut = total >= 8 && rang <= Math.max(3, Math.round(total * 0.1));
    const plafond = budget || (prix ? prix * 1.1 : Infinity);
    const possibles = rivaux.filter(x => x.f.specs?.prix && x.f.specs.prix <= plafond && sansNote.every(k => typeof x.f.notes?.[k] === 'number' && x.f.notes[k] >= 7) && (trop || s === null ? x.s >= 7 : x.s >= s + 0.3)).sort((a, b) => b.s - a.s || a.f.specs.prix - b.f.specs.prix);
    const mieux = possibles[0] || null;
    const place = k => { const v = f.notes[k], l = rivaux.filter(x => typeof x.f.notes?.[k] === 'number'), r = 1 + l.filter(x => x.f.notes[k] > v).length; return { cle: k, nom: nomDe(k), note: v, rang: r, total: l.length + 1 }; };
    const notes = c.criteres.map(k => k.cle).filter(k => typeof f.notes?.[k] === 'number').map(place);
    const vus = cles.length ? notes.filter(x => cles.includes(x.cle)) : [...notes].sort((a, b) => b.note - a.note).slice(0, 2);
    const faible = [...notes].filter(x => !cles.length || !vus.some(v => v.cle === x.cle)).sort((a, b) => a.note - b.note)[0];
    const raisons = vus.map(x => ({ sens: x.note >= 8 ? 'bien' : x.note >= 7 ? 'moyen' : 'mal', titre: x.nom, note: x.note, texte: x.total < 6 ? '' : x.rang === 1 ? `la meilleure note des ${x.total} ${c.nom.toLowerCase()} récents` : x.rang <= Math.max(3, x.total * 0.15) ? `${x.rang}e sur ${x.total}` : x.rang <= x.total / 2 ? 'mieux que la moyenne' : 'sous la moyenne' }));
    if (faible && faible.note < 7.5 && !raisons.some(x => x.titre === faible.nom)) raisons.push({ sens: 'mal', titre: faible.nom, note: faible.note, texte: 'son point faible' });
    let etat, titre, phrase = '';
    if (s === null) { etat = 'inconnu'; titre = 'Pas encore assez de tests pour le dire'; }
    else if (trop) { etat = 'non'; titre = 'Au-dessus de votre budget'; phrase = `${euro(prix)}, soit ${euro(Math.round(prix - budget))} de plus que votre maximum.`; }
    else if (s >= 8.6 || dansLeHaut && s >= 8) { etat = 'oui'; titre = cles.length ? 'Oui, il coche vos cases' : 'Oui, une valeur sûre'; }
    else if (s >= 7.6) { etat = 'moyen'; titre = !mieux ? 'Un bon choix, sans être le meilleur' : voulus.length ? 'Correct, mais il y a mieux pour vous' : 'Un bon choix, mais un autre fait mieux'; }
    else { etat = 'non'; titre = 'Plutôt non'; phrase = cles.length ? 'Ce qui compte pour vous n’est pas son fort.' : ''; }
    if (sansNote.length) phrase = `${phrase} Pas encore de note fiable pour : ${sansNote.map(k => nomDe(k).toLowerCase()).join(', ')}.`.trim();
    return { etat, titre, phrase, raisons, score: s, prix, mieux: etat === 'oui' ? null : mieux };
  }

  /** Quatre paliers ronds, tirés des vrais prix de la catégorie. */
  function paliers(fiches) {
    const l = fiches.map(f => f.specs?.prix).filter(p => p > 0).sort((a, b) => a - b); if (l.length < 6) return [];
    const rond = p => { const u = p < 60 ? 10 : p < 300 ? 50 : p < 2000 ? 100 : p < 12000 ? 500 : 5000; return Math.max(u, Math.round(p / u) * u); };
    return [...new Set([.2, .42, .64, .86].map(q => rond(l[Math.floor(q * (l.length - 1))])))];
  }

  async function brancher(z, f, c, fiches) {
    if (!z) return;
    const { esc, note, memoire } = R(), cle = `achat-${c.id}`, garde = memoire.lire(cle, { choix: [], budget: 0 });
    let choix = garde.choix.filter(k => c.criteres.some(x => x.cle === k)), budget = garde.budget || 0;
    const jour = await window.RFExtras?.prixDuJour?.(f.id).catch(() => null) || null, pal = paliers(fiches);
    if (budget && !pal.includes(budget)) budget = 0;
    const notables = c.criteres.filter(k => typeof f.notes?.[k.cle] === 'number' || fiches.filter(x => typeof x.notes?.[k.cle] === 'number').length > 5);
    z.innerHTML = `${notables.length ? `<section class="pp-bloc ach lentille"><h2>Est-il fait pour vous ?</h2>
        <div class="ach-ligne"><span id="ach-q1">Ce qui compte le plus</span><div class="ach-puces" role="group" aria-labelledby="ach-q1">${notables.map(k => `<button type="button" class="puce" data-critere="${esc(k.cle)}" aria-pressed="${choix.includes(k.cle)}">${esc(k.nom)}</button>`).join('')}</div></div>
        ${pal.length > 1 ? `<div class="ach-ligne"><span id="ach-q2">Votre budget</span><div class="ach-puces" role="group" aria-labelledby="ach-q2">${[0, ...pal].map(p => `<button type="button" class="puce" data-budget="${p}" aria-pressed="${budget === p}">${p ? `Jusqu’à ${euro(p)}` : 'Peu importe'}</button>`).join('')}</div></div>` : ''}
        <div class="ach-avis" id="ach-avis" aria-live="polite"></div></section>` : ''}
      <section class="pp-bloc ach-versions lentille" id="ach-versions"></section>`;
    let versions = null, prise = -1;
    const repondre = () => {
      const zone = document.getElementById('ach-avis'); if (!zone) return;
      const a = juger(f, c, fiches, choix, budget, jour);
      zone.className = `ach-avis e-${a.etat}`;
      zone.innerHTML = `<div class="ach-tete"><i aria-hidden="true"></i><b>${esc(a.titre)}</b></div>${a.phrase ? `<p>${esc(a.phrase)}</p>` : ''}${!choix.length && !budget && f.pourQui ? `<p>${esc(f.pourQui)}</p>` : ''}
        ${a.raisons.length ? `<ul>${a.raisons.map(r => `<li class="${r.sens}"><b>${esc(r.titre)}</b><span>${virgule(r.note)}<small>/10</small></span>${r.texte ? `<em>${esc(r.texte)}</em>` : ''}</li>`).join('')}</ul>` : ''}
        ${a.mieux ? `<a class="ach-mieux" href="#/produit/${a.mieux.f.categorie}/${encodeURIComponent(a.mieux.f.id)}">${window.RFProduits.vignette(a.mieux.f, 56)}<span><small>${a.etat === 'non' && budget && a.prix > budget ? 'Le meilleur dans votre budget' : choix.length ? 'Mieux pour vous' : 'Mieux noté, dans les mêmes prix'}</small><b>${esc(court(a.mieux.f.nom))}</b><em>${virgule(a.mieux.s)}/10${choix.length ? ' sur vos critères' : ''} · ${euro(a.mieux.f.specs.prix)} au lancement</em></span></a>` : ''}`;
    };
    z.onclick = e => {
      const k = e.target.closest('[data-critere]'), b = e.target.closest('[data-budget]'), q = e.target.closest('[data-reponse]');
      if (k) { const v = k.dataset.critere; choix = choix.includes(v) ? choix.filter(x => x !== v) : [...choix, v].slice(-3); z.querySelectorAll('[data-critere]').forEach(x => x.setAttribute('aria-pressed', String(choix.includes(x.dataset.critere)))); }
      if (b) { budget = +b.dataset.budget; z.querySelectorAll('[data-budget]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }
      if (k || b) { memoire.ecrire(cle, { choix, budget }); repondre(); if (versions) dessiner(); }
      if (q) { prise = +q.dataset.reponse; dessiner(q.dataset.texte); }
      if (e.target.closest('#ach-chercher')) chercher();
    };
    repondre();

    // --- Les versions et le prix du moment ---
    const bloc = document.getElementById('ach-versions'), lien = s => s ? `<a href="${esc(R().lienSur(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.nom)}</a>` : '';
    const attente = message => { bloc.innerHTML = `<div class="ach-tete-v"><h2>Quelle version prendre ?</h2><button type="button" class="bouton plein" id="ach-chercher">Voir les versions et les prix</button></div>${message ? `<p class="erreur">${esc(message)}</p>` : ''}`; };
    function dessiner(reponse = '') {
      const v = versions, choisie = prise >= 0 ? prise : v.prise?.version ?? -1, plusieurs = v.versions.length > 1;
      bloc.innerHTML = `<h2>${plusieurs ? 'Quelle version prendre ?' : 'Prix du moment'}</h2>
        ${v.maintenant || v.moment ? `<div class="ach-moment">${v.maintenant ? `<div><small>Le moins cher en ce moment</small><b>${euro(v.maintenant.prix)}</b><em>${v.maintenant.marchand ? `${esc(v.maintenant.marchand)} · ` : ''}vu sur ${lien(v.maintenant.source)}</em></div>` : ''}${v.moment ? `<div class="${v.moment.avis}"><small>Bon moment ?</small><b>${v.moment.avis === 'acheter' ? 'Vous pouvez acheter' : 'Mieux vaut attendre'}</b><em>${esc(v.moment.pourquoi)}</em></div>` : ''}</div>` : ''}
        ${plusieurs && v.choix ? `<div class="ach-ligne"><span>${esc(v.choix.question)}</span><div class="ach-puces">${v.choix.reponses.map(r => `<button type="button" class="puce" data-reponse="${r.version}" data-texte="${esc(r.texte)}" aria-pressed="${reponse === r.texte}">${esc(r.texte)}</button>`).join('')}</div></div>` : ''}
        ${plusieurs ? `<ul class="ach-liste">${v.versions.map((x, i) => { const cher = budget && x.prix && x.prix > budget * 1.03, bonne = i === choisie;
          return `<li class="${bonne ? 'bonne' : ''}${cher ? ' cher' : ''}"><div class="ach-nom"><b>${esc(x.nom)}</b><span>${x.prix ? euro(x.prix) : 'Prix non trouvé'}</span></div>
            <p class="ach-verdict">${bonne ? `${prise >= 0 ? 'Celle-là vous va' : 'Celle qu’il faut à la plupart des gens'}${cher ? ', mais elle dépasse votre budget' : ''}` : cher ? 'Au-dessus de votre budget' : prise >= 0 ? 'Pas celle-là' : ''}</p>
            ${x.pour ? `<p><i class="plus" aria-label="Pour vous si"></i>${esc(x.pour)}</p>` : ''}${x.pasPour ? `<p><i class="moins" aria-label="Pas la peine si"></i>${esc(x.pasPour)}</p>` : ''}${x.source ? `<small>Prix lu sur ${lien(x.source)}${x.source.date ? `, ${new Date(x.source.date).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : ''}</small>` : ''}</li>`; }).join('')}</ul>
          ${v.prise?.pourquoi && prise < 0 ? `<p class="ach-pourquoi">${esc(v.prise.pourquoi)}</p>` : ''}` : v.versions[0] ? `<p class="ach-pourquoi">Une seule version est vendue${v.versions[0].prix ? `, à ${euro(v.versions[0].prix)} (${lien(v.versions[0].source)})` : ''}.</p>` : ''}
        <p class="avertissement">Prix lus ${R().dateRelative(v.quand).replace(/^(?=\d)/, 'le ')} dans ${R().pluriel(v.sources.length, 'page')} : vérifiez chez le marchand avant de payer.</p>`;
    }
    async function chercher() {
      bloc.innerHTML = `<h2>Quelle version prendre ?</h2><div id="ach-etapes">${R().etapesIA(['Recherche des versions', 'Lecture des prix', 'Comparaison'])}</div>`;
      const m = R().animerEtapes(document.getElementById('ach-etapes'), 3000);
      try { versions = await R().appelIA('achat', { produit: f.nom, categorie: c.id, id: f.id }); if (bloc.isConnected) dessiner(); }
      catch (e) { if (bloc.isConnected) attente(e.message); }
      finally { R().arreterEtapes(m); }
    }
    attente('');
    const deja = await fetch(window.RADAR_CONFIG.assistant, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'achat', id: f.id, memo: true }) }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (deja?.versions && bloc.isConnected) { versions = deja; dessiner(); }
  }
  window.RFAchat = { juger, paliers, brancher };
})();
