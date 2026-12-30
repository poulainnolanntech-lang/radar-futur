// Les coordonnées des villes viennent d'une vraie base (GeoNames, par l'interface gratuite d'Open-Meteo), pas de la mémoire de l'IA.
// L'IA dit « Wolfsburg, Allemagne » ; ici on trouve où c'est. Chaque ville n'est cherchée qu'une fois, puis gardée.
const PAYS = { 'etats-unis': 'US', 'royaume-uni': 'GB', 'coree du sud': 'KR', 'coree du nord': 'KP', 'chine': 'CN', 'france': 'FR', 'allemagne': 'DE', 'japon': 'JP', 'taiwan': 'TW', 'inde': 'IN', 'belgique': 'BE', 'suisse': 'CH', 'espagne': 'ES', 'italie': 'IT', 'pays-bas': 'NL', 'suede': 'SE', 'canada': 'CA', 'russie': 'RU', 'ukraine': 'UA', 'israel': 'IL', 'australie': 'AU', 'irlande': 'IE', 'finlande': 'FI', 'norvege': 'NO', 'danemark': 'DK', 'autriche': 'AT', 'pologne': 'PL', 'portugal': 'PT', 'bresil': 'BR', 'mexique': 'MX', 'emirats arabes unis': 'AE', 'arabie saoudite': 'SA', 'singapour': 'SG', 'turquie': 'TR', 'hongrie': 'HU', 'republique tcheque': 'CZ', 'tchequie': 'CZ', 'guyane francaise': 'GF', 'hong kong': 'HK', 'maroc': 'MA', 'afrique du sud': 'ZA', 'vietnam': 'VN', 'indonesie': 'ID', 'thailande': 'TH', 'malaisie': 'MY', 'nouvelle-zelande': 'NZ', 'grece': 'GR', 'roumanie': 'RO', 'islande': 'IS', 'luxembourg': 'LU' };
const simple = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’]/g, "'").trim();
const km = (a, b) => { const p = Math.PI / 180, x = Math.sin((b[0] - a[0]) * p / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin((b[1] - a[1]) * p / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

export async function chercherVille(nom, pres) {
  const morceaux = nom.split(',').map(x => x.trim()).filter(Boolean), ville = morceaux[0], pays = simple(morceaux.at(-1)); if (morceaux.length < 2 || !ville) return null;   // « États-Unis » seul : pas une ville
  const rep = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(ville)}&count=20&language=fr&format=json`, { signal: AbortSignal.timeout(9000) }); if (!rep.ok) throw new Error(`villes : ${rep.status}`);
  const l = ((await rep.json()).results || []).filter(v => PAYS[pays] ? v.country_code === PAYS[pays] : simple(v.country) === pays); if (!l.length) return null;
  // plusieurs villes du même nom dans le pays : la plus peuplée, sauf si l'IA en visait clairement une autre (à moins de 60 km)
  const note = v => Math.log10((v.population || 300) + 1) + (pres && km(pres, [v.latitude, v.longitude]) < 60 ? 3 : 0) + (simple(v.name) === simple(ville) ? 1 : 0); l.sort((a, b) => note(b) - note(a));
  return [+l[0].latitude.toFixed(3), +l[0].longitude.toFixed(3)];
}

// Corrige les coordonnées des articles. memo : les villes déjà trouvées (gardées dans l'état du robot).
export async function verifierLieux(articles, memo, journal, max = 90) {
  let cherches = 0, corriges = 0, pannes = 0;
  for (const a of articles) {
    const l = a.lieu; if (!l || l.astre || l.sur) continue; const cle = simple(l.nom);
    if (!(cle in memo)) { if (cherches >= max || pannes > 2) continue; cherches++; try { memo[cle] = await chercherVille(l.nom, [l.lat, l.lon]); } catch { pannes++; continue; } }
    if (memo[cle]) { if (km(memo[cle], [l.lat, l.lon]) > 25) corriges++; [l.lat, l.lon] = memo[cle]; } l.sur = 1;
  }
  if (corriges) journal.push(`Carte : ${corriges} lieu(x) remis au bon endroit`);
  return corriges;
}
