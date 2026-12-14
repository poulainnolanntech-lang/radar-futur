// Seule la fenêtre de prévisions charge une vidéo. Le poster reste sous le lecteur.
window.RFMeteoScene = {
  monter(zone, {url, nuit}) {
    const panneau = zone.closest('.xm-ciel');
    if (!panneau) return null;
    panneau.classList.add('vivant');
    const calme = matchMedia('(prefers-reduced-motion: reduce)');
    if (navigator.connection?.saveData) return null;
    const film = document.createElement('video');
    film.className = 'xm-scene' + (nuit ? ' xm-nuit' : '');
    film.muted = film.loop = film.playsInline = true;
    film.setAttribute('aria-hidden', 'true');
    let fini = false;
    function afficher() {
      if (fini) return;
      if (calme.matches || document.hidden) {
        film.pause();
        film.classList.remove('ok');
        return;
      }
      if (!film.src) film.src = url.replace(/\.webp$/, '.mp4');
      film.play().catch(() => film.classList.remove('ok'));
    }
    film.onplaying = () => film.classList.add('ok');
    film.onerror = () => film.classList.remove('ok');
    zone.append(film);
    document.addEventListener('visibilitychange', afficher);
    calme.addEventListener('change', afficher);
    afficher();
    return { arreter() {
      fini = true;
      calme.removeEventListener('change', afficher);
      document.removeEventListener('visibilitychange', afficher);
      film.pause();
      film.removeAttribute('src');
      film.load();
      film.remove();
    }};
  }
};
