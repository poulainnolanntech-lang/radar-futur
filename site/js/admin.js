/* Radar Futur — page d'administration.
   Aucune donnee secrete ici : les decisions passent par des "issues" GitHub,
   que seul le proprietaire du depot peut faire appliquer. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lienSur = u => (/^https?:\/\//i.test(u || '') ? u : '#');
  const date = iso => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

  // Devine le depot a partir de l'adresse pseudo.github.io/radar-futur
  function depotParDefaut() {
    try { const d = localStorage.getItem('radar-depot'); if (d) return d; } catch (e) {}
    const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
    const nom = location.pathname.split('/').filter(Boolean)[0];
    return m ? `${m[1]}/${nom && !nom.endsWith('.html') ? nom : m[1] + '.github.io'}` : '';
  }
  const champ = $('#depot');
  champ.value = depotParDefaut();
  champ.addEventListener('change', () => { try { localStorage.setItem('radar-depot', champ.value.trim()); } catch (e) {} });

  function bouton(action, id, texte, plein) {
    return `<button class="bouton${plein ? ' plein' : ''}" data-action="${action}" data-id="${esc(id)}">${texte}</button>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-action]');
    if (!b) return;
    const depot = champ.value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(depot)) { alert('Indiquez d’abord le dépôt GitHub, par exemple pseudo/radar-futur.'); champ.focus(); return; }
    const titre = `RADAR ${b.dataset.action} ${b.dataset.id}`;
    const corps = 'Consigne pour le robot Radar Futur. Cliquez sur « Submit new issue » pour l’appliquer.';
    window.open(`https://github.com/${depot}/issues/new?title=${encodeURIComponent(titre)}&body=${encodeURIComponent(corps)}`, '_blank', 'noopener');
  });

  function fiche(a, boutons, raisons) {
    return `<div class="bloc">
      <div class="meta" style="margin-bottom:6px">${esc(a.rubrique)} · note ${a.score}/100 · ${(a.sources || []).length} source(s) · ${date(a.date)}</div>
      <strong>${esc(a.titre)}</strong>
      <p style="margin:6px 0;color:var(--texte-doux)">${esc(a.resume)}</p>
      ${raisons ? `<p style="margin:6px 0"><span class="etiquette attention">À vérifier</span> ${raisons.map(esc).join(' · ')}</p>` : ''}
      <div style="font-size:.88rem">${(a.sources || []).map(s => `<a href="${esc(lienSur(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.nom)} ↗</a>`).join(' · ')}</div>
      <div class="actions">${boutons}</div></div>`;
  }

  async function charger(f) {
    try { const r = await fetch(`data/${f}?v=${Date.now()}`); return r.ok ? r.json() : null; } catch { return null; }
  }

  (async () => {
    const [attente, publies, meta] = await Promise.all([charger('en-attente.json'), charger('articles.json'), charger('meta.json')]);
    $('#etat-robot').innerHTML = meta
      ? `<strong>Dernier passage du robot :</strong> ${date(meta.derniereMiseAJour)}<br>
         Sources lues : ${meta.sourcesLues} · IA utilisée : ${meta.iaUtilisee ? 'oui' : 'non'} · articles : ${meta.articles}
         ${meta.sourcesEnErreur && meta.sourcesEnErreur.length ? `<br><span class="etiquette attention">Sources en erreur</span> ${meta.sourcesEnErreur.map(e => `${esc(e.source)} (${esc(e.erreur)})`).join(' · ')}` : ''}`
      : 'Le robot n’a pas encore tourné.';
    $('#attente').innerHTML = (attente || []).length
      ? attente.map(a => fiche(a, bouton('valider', a.id, 'Valider et publier', true) + bouton('rejeter', a.id, 'Rejeter'), a.aVerifier)).join('')
      : '<p class="vide">Rien à vérifier pour le moment.</p>';
    $('#publies').innerHTML = (publies || []).slice(0, 30)
      .map(a => fiche(a, (a.niveau !== 'exceptionnel' ? bouton('une', a.id, 'Mettre à la une') : '<span class="etiquette exceptionnel">★ À la une</span>') + bouton('retirer', a.id, 'Retirer du site'))).join('')
      || '<p class="vide">Aucun article publié.</p>';
  })();
})();
