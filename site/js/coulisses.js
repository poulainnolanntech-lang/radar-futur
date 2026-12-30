// Radar Futur : la page « Comment ça marche » et le radar des notes (Labo IA).
// Tout ce qui est affiché vient des vrais fichiers du site : médias audités, classement des IA, dernier passage du robot.
(() => {
  const R = () => window.RF, lire = (f, d) => fetch(`data/${f}?v=${Date.now() / 6e5 | 0}`).then(r => r.ok ? r.json() : d).catch(() => d);
  let coulisses = null; const charger = () => coulisses || (coulisses = lire('coulisses.json', null));

  /* ---------- Le radar : les notes d'un vrai produit deviennent une forme, qui se transforme en celle du suivant ---------- */
  function radar(boite, produits) {
    const toile = document.createElement('canvas'), x = toile.getContext('2d'), carte = document.createElement('a'); toile.setAttribute('aria-hidden', 'true');
    carte.className = 'radar-nom'; boite.append(toile, carte);
    const N = 96, TOUR = Math.PI * 2, calme = R().mouvementReduit(); let l = 0, h = 0, k = 1, rang = 0, depuis = 0, avant = 0, vu = true, vivant = true, image = 0;
    // la forme d'un produit : un rayon pour chaque angle, arrondi entre les critères
    const forme = p => { const c = p.criteres, n = c.length; return Float32Array.from({ length: N }, (_, i) => { const a = i / N * n, j = Math.floor(a), f = a - j, v = q => Math.max(.12, (c[(q + n) % n][1] - 5) / 5), s = f * f * (3 - 2 * f), creux = Math.sin(f * Math.PI) * .1; return v(j) * (1 - s) + v(j + 1) * s - creux * (v(j) + v(j + 1)) / 2; }); };
    const formes = produits.map(forme); let ici = formes[0].slice();
    const vitesse = new Float32Array(N), taille = () => { const r = boite.getBoundingClientRect(); l = r.width; h = l < 430 ? 268 : Math.min(400, Math.max(300, l * .74)); k = Math.min(devicePixelRatio || 1, 2); toile.width = l * k; toile.height = h * k; toile.style.height = `${h}px`; };
    const ecrire = () => { const p = produits[rang]; carte.href = `#/produit/${p.cat}/${encodeURIComponent(p.id)}`; carte.innerHTML = `<b>${R().esc(p.nom)}</b><span>${R().esc(p.rayon)} · voir la fiche</span>`; if (!calme) carte.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' }); };
    const couleurs = () => { const s = getComputedStyle(document.documentElement); return { texte: s.getPropertyValue('--texte').trim() || '#fff', doux: s.getPropertyValue('--doux').trim() || '#aaa' }; };
    let teinte = couleurs(); const suivant = pas => { rang = (rang + pas + produits.length) % produits.length; depuis = 0; ecrire(); };
    function dessiner(t) {
      const cx = l / 2, cy = h / 2 + 2, G = Math.min(l * .3, h * .335), p = produits[rang], n = p.criteres.length, but = formes[rang]; x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, l, h);
      const point = (i, r) => { const a = i / N * TOUR - Math.PI / 2; return [cx + Math.cos(a) * r * G, cy + Math.sin(a) * r * G]; };
      // lumière de fond, puis les cercles du radar
      const g0 = x.createRadialGradient(cx, cy, 0, cx, cy, G * 1.5); g0.addColorStop(0, 'rgba(124, 77, 255, .22)'); g0.addColorStop(.6, 'rgba(255, 61, 154, .07)'); g0.addColorStop(1, 'rgba(0, 0, 0, 0)'); x.fillStyle = g0; x.fillRect(0, 0, l, h);
      x.lineWidth = 1; for (let r = 1; r <= 4; r++) { x.globalAlpha = r === 4 ? .34 : .16; x.strokeStyle = teinte.texte; x.beginPath(); x.arc(cx, cy, G * r / 4, 0, TOUR); x.stroke(); }
      x.globalAlpha = .1; for (let i = 0; i < n; i++) { const [a, b] = point(i / n * N, 1); x.beginPath(); x.moveTo(cx, cy); x.lineTo(a, b); x.stroke(); }
      // le faisceau : une traîne qui s'éteint
      const f = t * .9 % TOUR; x.globalCompositeOperation = 'lighter';
      if (!calme && x.createConicGradient) { const c = x.createConicGradient(f, cx, cy); c.addColorStop(0, 'rgba(95, 220, 255, 0)'); c.addColorStop(.78, 'rgba(95, 220, 255, 0)'); c.addColorStop(.997, 'rgba(110, 200, 255, .3)'); c.addColorStop(1, 'rgba(95, 220, 255, 0)'); x.globalAlpha = 1; x.fillStyle = c; x.beginPath(); x.arc(cx, cy, G, 0, TOUR); x.fill(); }
      x.globalCompositeOperation = 'source-over';
      // la forme, molle comme de l'eau : chaque point suit sa note avec un ressort, et le faisceau la fait frémir en passant
      const d = 1 / 60; for (let i = 0; i < N; i++) { const a = i / N * TOUR - Math.PI / 2, e = ((f - a) % TOUR + TOUR) % TOUR, onde = calme ? 0 : Math.exp(-e * 5) * .035 + Math.sin(t * 1.6 + i * .39) * .006; vitesse[i] += ((but[i] + onde - ici[i]) * 62 - vitesse[i] * 9.5) * d; ici[i] += vitesse[i] * d; }
      const trace = z => { x.beginPath(); for (let i = 0; i <= N; i++) { const [a, b] = point(i % N, ici[i % N] * z), [c, e] = point((i + 1) % N, ici[(i + 1) % N] * z); i ? x.quadraticCurveTo(a, b, (a + c) / 2, (b + e) / 2) : x.moveTo((a + c) / 2, (b + e) / 2); } x.closePath(); };
      const g1 = x.createLinearGradient(cx - G, cy - G, cx + G, cy + G); g1.addColorStop(0, '#5ad7ff'); g1.addColorStop(.38, '#7c4dff'); g1.addColorStop(.7, '#ff3d9a'); g1.addColorStop(1, '#ff8a3c');
      trace(1); x.fillStyle = g1; x.globalAlpha = .34; x.fill(); trace(.62); x.globalAlpha = .2; x.fill();
      trace(1); x.strokeStyle = g1; x.lineJoin = 'round'; for (const [e, o] of [[11, .08], [6, .14], [2.4, 1]]) { x.lineWidth = e; x.globalAlpha = o; x.stroke(); }
      x.globalAlpha = .5; x.lineWidth = 1; x.strokeStyle = '#fff'; trace(.985); x.stroke();
      // les critères et leurs notes
      const arrive = Math.min(1, depuis / .5); x.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const q = i / n * N, [a, b] = point(q, ici[Math.round(q) % N]), ang = i / n * TOUR - Math.PI / 2, ux = Math.cos(ang), uy = Math.sin(ang);
        x.globalAlpha = 1; x.fillStyle = '#fff'; x.beginPath(); x.arc(a, b, 2.6, 0, TOUR); x.fill();
        const X = cx + ux * (G + 15), Y = cy + uy * (G + (Math.abs(ux) < .3 ? 22 : 13)), place = Math.abs(ux) < .3 ? l * .6 : ux > 0 ? l - X - 4 : X - 4; x.textAlign = Math.abs(ux) < .3 ? 'center' : ux > 0 ? 'left' : 'right'; x.globalAlpha = arrive;
        const [nom, note] = p.criteres[i], mots = nom.split(' '), lignes = ['']; x.font = '500 12px "Schibsted Grotesk", system-ui, sans-serif'; for (const m of mots) { const u = lignes.at(-1) ? `${lignes.at(-1)} ${m}` : m; if (x.measureText(u).width > Math.min(place, 112) && lignes.at(-1)) lignes.push(m); else lignes[lignes.length - 1] = u; }
        x.fillStyle = teinte.doux; lignes.forEach((m, j) => x.fillText(m, X, Y + (j - lignes.length / 2) * 14 + (uy < -.8 ? -8 : 0)));
        x.font = '750 14px "Schibsted Grotesk", system-ui, sans-serif'; x.fillStyle = teinte.texte; x.fillText(String(note * arrive >= note ? note : (note * arrive).toFixed(1)).replace('.', ','), X, Y + lignes.length * 7 + 8 + (uy < -.8 ? -8 : 0));
      }
      x.globalAlpha = 1; x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '800 34px "Schibsted Grotesk", system-ui, sans-serif'; x.fillText((p.note * Math.min(1, depuis / .7)).toFixed(1).replace('.', ',').replace(/,0$/, ''), cx, cy + 1);
    }
    const boucle = t => { if (!vivant || !toile.isConnected) { vivant = false; return; } const dt = Math.min(.05, (t - (avant || t)) / 1000); avant = t; depuis += dt; if (depuis > 4.2 && !calme) suivant(1); dessiner(t / 1000); image = vu && !calme ? requestAnimationFrame(boucle) : 0; };
    taille(); ecrire(); if (calme) { depuis = 9; ici = formes[0].slice(); }
    new ResizeObserver(() => { if (toile.isConnected && Math.abs(boite.clientWidth - l) > 1) { taille(); if (!image) dessiner(performance.now() / 1000); } }).observe(boite);
    new IntersectionObserver(e => { vu = e[0].isIntersecting; if (vu && !image) { avant = 0; teinte = couleurs(); image = requestAnimationFrame(boucle); } }).observe(toile);
    let x0 = null; toile.style.touchAction = 'pan-y'; toile.addEventListener('pointerdown', e => { x0 = e.clientX; }); addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (toile.isConnected) suivant(dx > 24 ? -1 : 1); });
  }
  async function vedettes(boite) { const c = await charger(); if (c?.vedettes?.length && boite?.isConnected) radar(boite, c.vedettes); else boite?.remove(); }

  /* ---------- La page « Comment ça marche » ---------- */
  const IC = {
    lire: '<path d="M4 6h10M4 10h10M4 14h6"/><circle cx="17" cy="15" r="3.4"/><path d="m19.6 17.6 2 2"/>', trier: '<path d="M4 5h16l-6 7v6l-4 2v-8z"/>', verifier: '<path d="M12 3l7 3v5c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V6z"/><path d="m9 11.800 2.200 2.200L15.200 10"/>',
    ecrire: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="m14 7 3 3"/>', publier: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c2.600 2.400 3.800 5.300 3.800 8.500s-1.200 6.100-3.800 8.500c-2.600-2.400-3.800-5.300-3.800-8.500S9.400 5.900 12 3.500z"/>'
  };
  const nomIA = id => id.replace(/^gemini-/, 'Gemini ').replace(/^(qwen|openai)\//, '').replace(/^gemma-(\d+)-(\d+)b.*$/, 'Gemma $1 ($2 milliards)').replace(/^gpt-oss-(\d+)b$/, 'GPT-OSS $1B').replace(/^qwen([\d.]+)-(\d+)b$/, 'Qwen $1 ($2 milliards)').replace(/-/g, ' ').replace(/\b(flash|lite|helium|hydrogen|pro|preview)\b/g, m => m[0].toUpperCase() + m.slice(1));
  async function page() {
    const { main, esc, appelIA, toast } = R(); document.title = 'Comment ça marche — Radar Futur';
    main.innerHTML = '<div class="chargement"><span class="roue"></span>Chargement…</div>'; const ici = location.hash;
    const [c, ia, meta] = await Promise.all([charger(), lire('ia-modeles.json', null), lire('meta.json', null)]); if (location.hash !== ici) return;
    const medias = c?.sources || [], fr = medias.filter(s => s.langue === 'fr').length, heure = meta?.derniereMiseAJour ? new Date(meta.derniereMiseAJour).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '';
    // « gemini-helium » et « gemini-4-helium » sont un seul et même modèle
    const vus = new Set(), modeles = (ia?.modeles || []).filter(m => { const n = m.id.replace(/^gemini-(4-)?/, ''); if (vus.has(n) || /preview|allam/.test(n)) return false; vus.add(n); return true; }).sort((a, b) => b.note - a.note).slice(0, 9), haut = Math.max(1, ...modeles.map(m => m.note));
    const etape = (ic, titre, texte, chiffre) => `<li><span class="cm-ic"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[ic]}</svg></span><div><h3>${titre}</h3><p>${texte}</p></div>${chiffre ? `<b class="cm-chiffre">${chiffre}</b>` : ''}</li>`;
    main.innerHTML = `<div class="cm">
      <header class="tete-page cm-tete"><h1>Comment ça marche</h1><p>Radar Futur est écrit par des intelligences artificielles, à partir de vrais médias. Voici ce qu’elles lisent, comment elles travaillent, et ce qu’elles ne savent pas faire.</p>
        ${heure ? `<p class="cm-vivant"><span class="direct-point" aria-hidden="true"></span>Dernier passage à ${heure}, ${meta.sourcesLues || medias.length} médias lus</p>` : ''}</header>
      <section class="cm-bloc"><h2>Le trajet d’une actu</h2><ol class="cm-trajet">
        ${etape('lire', 'Lire', 'Trois fois par heure, un robot lit les nouvelles publications de médias spécialisés.', medias.length ? `${medias.length}<small>médias</small>` : '')}
        ${etape('trier', 'Trier', 'Il regroupe ceux qui parlent du même sujet, écarte les publicités et le hors-sujet, puis donne une note d’importance : nouveauté, fiabilité, nombre de sources. Le succès sur les réseaux ne compte pas.', '')}
        ${etape('verifier', 'Vérifier', 'Une annonce importante ou douteuse est recherchée ailleurs. Si elle n’est pas confirmée, elle attend.', meta?.enAttente ? `${meta.enAttente}<small>en attente</small>` : '')}
        ${etape('ecrire', 'Écrire', 'L’IA rédige l’article avec les informations des sources, et rien d’autre. Les liens vers les originaux sont toujours en bas.', '')}
        ${etape('publier', 'Publier', 'L’article reçoit son image, sa voix, sa place sur la carte du monde, et arrive chez vous.', meta?.articles ? `${meta.articles.toLocaleString('fr-FR')}<small>articles en ligne</small>` : '')}
      </ol></section>
      ${medias.length ? `<section class="cm-bloc"><h2>Les médias que le site lit</h2><p>Une IA les examine chaque mois : ils doivent parler de high-tech et publier des informations vraies. ${fr} sont français, les autres sont des références internationales. ${c.refusees ? `${c.refusees} ont été refusés.` : ''}</p>
        <ul class="cm-medias">${[...medias].sort((a, b) => (a.langue === 'fr' ? 0 : 1) - (b.langue === 'fr' ? 0 : 1) || a.nom.localeCompare(b.nom, 'fr')).map(s => `<li><a href="https://${esc(s.site)}" target="_blank" rel="noopener noreferrer"><i aria-hidden="true">${esc(s.nom.replace(/^(Le|Les|La|L’|L') ?/i, '')[0].toUpperCase())}</i><span>${esc(s.nom)}</span>${s.langue === 'fr' ? '' : '<small>en anglais</small>'}</a></li>`).join('')}</ul></section>` : ''}
      ${modeles.length ? `<section class="cm-bloc"><h2>Quelle IA vous répond</h2><p>Le site classe les IA gratuites de la meilleure à la plus légère. La première répond à l’assistant. Si elle tarde ou si son quota du jour est vide, la suivante prend le relais. Chaque nouveau modèle est essayé, noté et rangé tout seul.</p>
        <ol class="cm-ia">${modeles.map((m, i) => `<li style="--v:${(m.note / haut).toFixed(3)}"><b>${i + 1}</b><span>${esc(nomIA(m.id))}<i></i></span><em>${m.note}</em></li>`).join('')}</ol>
        <p class="cm-note">Notes d’après l’<a href="https://artificialanalysis.ai/leaderboards/models" target="_blank" rel="noopener noreferrer">Intelligence Index d’Artificial Analysis</a>. Les petits modèles servent aux tâches simples, où la vitesse compte plus.</p></section>` : ''}
      <section class="cm-bloc cm-deux">
        <div><h2>Les notes des produits</h2><p>Quand la presse a testé un produit, sa note est la moyenne des testeurs. Sinon, c’est l’avis de l’IA d’après la fiche technique et les articles, et c’est écrit à côté. Aucun produit n’est passé entre nos mains.</p><a class="lien-fleche" href="#/tests">Voir les tests</a></div>
        <div><h2>Ce que l’IA rate parfois</h2><p>Un chiffre mal repris, une date confondue, un sujet mal compris : ça arrive. En cas de doute, la source fait foi. Les images créées par IA portent la mention « Image générée par IA ».</p><a class="lien-fleche" href="https://github.com/poulainnolanntech-lang/radar-futur/issues" target="_blank" rel="noopener noreferrer">Signaler une erreur</a></div>
        <div><h2>Pourquoi ce site</h2><p>Suivre la high-tech demande de lire ${medias.length || 25} médias par jour. Radar Futur le fait à votre place, en français, gratuitement. C’est un site personnel : ni publicité, ni revenu, ni article sponsorisé.</p></div>
        <div><h2>Vos données</h2><p>Aucun compte, aucun cookie, aucune mesure d’audience. Vos favoris et réglages restent sur votre appareil. Seules vos questions à l’IA partent chez Google ou Groq, et la ville choisie chez Open-Meteo pour la météo.</p><a class="lien-fleche" href="mentions-legales.html">Mentions légales</a></div>
      </section>
      <section class="cm-bloc cm-rss"><h2>Recevoir les actus ailleurs</h2><p>Un flux RSS est une adresse à coller dans une appli de lecture d’actualités, comme Feedly ou Inoreader : les nouveaux articles y arrivent tout seuls. Si vous n’utilisez pas ce genre d’appli, vous n’en avez pas besoin.</p><button type="button" class="bouton" id="cm-copier">Copier l’adresse du flux</button></section>
      <section class="cm-bloc cm-question"><h2>Une autre question ?</h2><button type="button" class="bouton plein" id="cm-demander">Demander à l’assistant</button></section></div>`;
    main.querySelector('#cm-copier').onclick = async () => { try { await navigator.clipboard.writeText(new URL('rss.xml', location.href.split('#')[0]).href); toast('Adresse copiée'); } catch { toast('Copie impossible'); } };
    main.querySelector('#cm-demander').onclick = () => document.querySelector('#assistant-ouvrir')?.click();
    // la ligne du trajet et les barres se remplissent quand elles arrivent à l'écran
    const o = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vu'); o.unobserve(e.target); } }), { threshold: .35 }); main.querySelectorAll('.cm-trajet li, .cm-ia').forEach(e => o.observe(e));
  }
  window.RFCoulisses = { vedettes };
  if (window.RFExtras?.pages) window.RFExtras.pages.comment = page;
})();
