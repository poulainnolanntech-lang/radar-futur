// Radar Futur : l'ouverture. Le radar balaie la nuit, la planète naît sous son faisceau, l'étoile s'allume, puis on la traverse.
// Dessinée par la carte graphique dans un fil à part : elle reste fluide pendant que la page se charge.
// L'appli Android utilise le même dessin (Ouverture.kt).
const SCENE = `precision highp float;
uniform vec2 taille; uniform vec3 v; uniform vec4 zone; uniform sampler2D T1, T2;
vec4 planete(vec2 p) { vec2 u = p + 0.5; return u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0 ? vec4(0.0) : texture2D(T1, u); }
vec4 etoile(vec2 p) { vec2 u = p * 4.0 + 0.5; return u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0 ? vec4(0.0) : texture2D(T2, u * vec2(0.25, 0.5)); }
float texte(vec2 p) { vec2 u = vec2(p.x, p.y * 4.0 + 0.5); return u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0 ? 0.0 : texture2D(T2, vec2(u.x, 0.5 + u.y * 0.5)).a; }
// Ouverture de Radar Futur. Repère : p = 0 au centre exact de l'écran, l'unité est le côté du logo.
// t : temps en secondes · e : sortie (0 → 1, on entre dans la planète) · coin : distance du centre au coin de l'écran.
const float PI = 3.14159265;
const vec3 NUIT = vec3(0.0, 0.0275, 0.1333);
const vec2 PLANETE = vec2(-0.0082, -0.0013);   // centre de la planète dans le logo
const float RAYON = 0.2760;                    // son rayon
const vec2 ANNEAU = vec2(-0.0014, 0.0108);
const vec2 AXES = vec2(0.3840, 0.1370);
const vec2 INCL = vec2(0.94928, -0.31442);     // cos et sin de l'inclinaison de l'anneau
const vec2 ETOILE = vec2(0.2695, -0.2988);

float doux(float a, float b, float x) { float k = clamp((x - a) / (b - a), 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
float sortie3(float x) { float k = 1.0 - clamp(x, 0.0, 1.0); return 1.0 - k * k * k; }
float ressort(float x) { return x <= 0.0 ? 0.0 : 1.0 - exp(-5.2 * x) * cos(8.6 * x); }
vec2 hasard(vec2 q) { vec3 a = fract(q.xyx * vec3(0.1031, 0.1030, 0.0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }

// étoiles : elles filent vers nous, ralentissent, puis flottent
vec3 etoiles(vec2 p, float avance, float vitesse, float t) {
  vec3 s = vec3(0.0); vec2 dir = normalize(p + 1e-4);
  for (int i = 0; i < 5; i++) {
    float f = float(i), z = fract(f / 5.0 + avance), ech = mix(17.0, 2.6, z);
    vec2 q = p * ech + f * 17.3, id = floor(q), h = hasard(id + f * 7.1), g = fract(q) - 0.5 - (h - 0.5) * 0.55;
    vec2 l = vec2(dot(g, dir) / (1.0 + vitesse * 9.0), dot(g, vec2(-dir.y, dir.x)));
    float d = length(l), vie = doux(0.0, 0.25, z) * (1.0 - doux(0.82, 1.0, z)), g4 = h.x * h.x * h.x * h.x, taille = 0.006 + 0.030 * g4;
    float eclat = taille * taille / (d * d + taille * taille * 0.6) * doux(0.42, 0.12, d) * step(0.50, h.y);
    s += eclat * vie * (0.45 + 0.55 * g4) * (0.65 + 0.35 * sin(t * (1.5 + 3.0 * h.x) + h.y * 40.0)) * mix(vec3(0.60, 0.80, 1.0), vec3(0.95, 0.90, 1.0), h.x);
  }
  return s;
}

vec4 ouverture(vec2 p, float t, float e, float coin) {
  // sortie : la planète grandit jusqu'à couvrir l'écran, on la traverse
  float k = e * e * (0.35 + 0.65 * e), zoom = 1.0 + k * (coin * 1.25 / RAYON - 1.0);
  vec2 c = p - PLANETE * (1.0 - e), q = p / zoom + PLANETE * (1.0 - 1.0 / zoom);
  float dist = length(p - PLANETE), arrivee = sortie3(t / 1.25);
  // fond : nuit, puis une lueur derrière la planète
  float lueur = doux(0.25, 1.5, t);
  vec3 col = NUIT + lueur * (vec3(0.02, 0.07, 0.22) * exp(-dist * dist * 5.0) + vec3(0.10, 0.02, 0.14) * exp(-dot(p - vec2(0.34, -0.42), p - vec2(0.34, -0.42)) * 4.5) + vec3(0.0, 0.10, 0.13) * exp(-dot(p - vec2(-0.30, 0.55), p - vec2(-0.30, 0.55)) * 3.6));
  float vit = exp(-t * 3.4) + e * e * 1.2, av = 0.62 * (1.0 - exp(-t * 3.4)) + t * 0.012 + e * e * 0.5;
  col += etoiles(p, av, vit, t) * doux(0.0, 0.22, t);

  // radar : trois cercles et un faisceau qui fait un tour ; ce qu'il a balayé apparaît
  float tour = -1.2 + 2.0 * PI * 1.62 * doux(0.0, 1.62, t), ang = atan(p.x - PLANETE.x, -(p.y - PLANETE.y)); if (ang < 0.0) ang += 2.0 * PI;
  float passe = mod(tour - ang, 2.0 * PI), chaud = exp(-passe * 1.55) * doux(2.0 * PI, 2.0 * PI - 0.05, passe);
  float presence = doux(0.12, 0.45, t) * (1.0 - doux(1.12, 1.66, t)),
    vu = clamp(doux(0.34, 1.16, t) * (0.35 + 0.65 * doux(0.75, 1.3, t)) + chaud * presence * 0.75 * doux(0.2, 0.6, t), 0.0, 1.0), rayonR = 0.70 * sortie3((t - 0.05) / 0.7);
  if (presence > 0.0 && dist < 0.80) {
  float cercles = 0.0; for (int i = 1; i < 4; i++) { float rr = rayonR * (0.40 + 0.20 * float(i)), l = abs(dist - rr); cercles += (0.0013 / (l + 0.0013)) * exp(-l * 60.0) * (0.10 + 1.1 * chaud); }
  float dansR = doux(rayonR + 0.004, rayonR - 0.004, dist), profil = 0.35 + 0.65 * doux(0.15, rayonR + 0.001, dist);
  float ligne = min(passe, 2.0 * PI - passe) * max(dist, 0.02), faisceau = (chaud * chaud * 0.42 * profil + (0.0030 / (ligne + 0.0030)) * exp(-ligne * 26.0) * 0.95) * dansR;
  col += presence * (cercles * vec3(0.45, 0.80, 1.0) + faisceau * mix(vec3(0.35, 0.86, 1.0), vec3(0.50, 0.42, 1.0), doux(0.15, 0.75, dist) * (1.0 - chaud * 0.6)));
  }

  // planète : elle prend forme derrière le faisceau, d'abord liquide, puis nette
  float flou = (1.0 - vu) + 0.9 * exp(-max(t - 0.2, 0.0) * 3.6), taille = mix(1.10, 1.0, arrivee) - 0.012 * sin(clamp((t - 1.30) / 0.45, 0.0, 1.0) * PI);
  vec2 u = q / taille; vec4 pl = vec4(0.0), st = vec4(0.0); vec3 brule = vec3(0.0), anneau = vec3(0.0), flash = vec3(0.0); float net = vu * (1.0 - doux(0.10, 0.62, e));
  if (max(abs(u.x), abs(u.y)) < 0.60 && e < 0.63) {
  vec2 onde = 0.017 * flou * vec2(sin(u.y * 9.0 + t * 7.0), cos(u.x * 8.0 - t * 6.0)), dr = normalize(u + 1e-4) * (0.0015 + 0.016 * flou * step(0.001, 1.0 - vu * 0.999));
  pl = planete(u + onde); vec4 r1 = planete(u + onde + dr), b1 = planete(u + onde - dr); pl.r = mix(pl.r, r1.r, 0.7); pl.b = mix(pl.b, b1.b, 0.7); pl.a = max(pl.a, max(pl.r, pl.b));
  brule = pl.rgb * chaud * presence * 0.75 + vec3(0.30, 0.75, 1.0) * pl.a * chaud * presence * 0.22;

  // lumière qui court sur l'anneau, de l'arrière vers l'étoile
  vec2 a = u - ANNEAU; a = vec2(a.x * INCL.x + a.y * INCL.y, -a.x * INCL.y + a.y * INCL.x) / AXES;
  float ra = length(a), rb = (ra - 1.0) * 9.0, aa = atan(a.y, a.x), cycle = t < 2.3 ? doux(0.92, 1.58, t) : fract((t - 2.3) / 2.6), phase = mix(3.55, -0.35, cycle), ec = abs(mod(aa - phase + PI, 2.0 * PI) - PI);
  float bande = exp(-rb * rb), devant = max(step(0.0, a.y), step(RAYON, length(u - PLANETE)));
  float gl = exp(-ec * ec * 16.0) * sin(clamp(cycle, 0.0, 1.0) * PI) * devant;
  anneau = (bande * 1.1 + exp(-abs(ra - 1.0) * 7.0) * 0.45) * gl * vec3(0.75, 0.92, 1.0) * vu;

  // étoile : elle s'allume quand la lumière l'atteint
  float te = t - 1.50, et = ressort(te * 1.25), scint = 1.0 + 0.05 * sin(t * 4.0);
  vec2 v = (u - ETOILE) / max(et * scint, 0.001); if (et > 0.01) st = etoile(v);
  }
  float ecl = t > 1.50 ? exp((1.50 - t) * 4.2) : 0.0;
  if (ecl > 0.004) { vec2 w = abs(u - ETOILE);
    flash = ecl * (vec3(0.85, 0.93, 1.0) * (exp(-w.y * 190.0 - w.x * 7.0) + exp(-w.x * 190.0 - w.y * 9.0)) + vec3(0.45, 0.65, 1.0) * exp(-dot(w, w) * 60.0) * 0.8 + vec3(0.12, 0.20, 0.42) * exp(-dot(w, w) * 5.0));
    float lo = length(w) - 1.35 * sortie3((t - 1.50) / 0.95); flash += ecl * ecl * exp(-lo * lo * 420.0) * vec3(0.22, 0.42, 0.85) * 0.55; }
  float couvre = pl.a * net;

  // nom : il se découvre de gauche à droite, avec un reflet
  vec2 n = p - vec2(0.0, 0.565 - 0.018 * (1.0 - sortie3((t - 1.18) / 0.6))); float x = n.x / 0.66 + 0.5, f = (t - 1.16) / 0.62 * 1.35, vuN = doux(x, x + 0.35, f) * (1.0 - doux(0.0, 0.22, e));
  float nom = vuN > 0.0 && abs(n.y) < 0.09 ? texte(vec2(x, n.y / 0.66)) * vuN : 0.0; float xr = (x - (f - 0.18)) * 7.0, reflet = exp(-xr * xr);
  vec3 cNom = mix(vec3(0.93, 0.96, 1.0), vec3(0.62, 0.88, 1.0), reflet);

  float reste = 1.0 - doux(0.0, 0.40, e);
  col = col * (1.0 - couvre) + pl.rgb * net + (brule + anneau * (1.0 - e)) * reste + flash * reste;
  col = col * (1.0 - st.a * reste) + st.rgb * reste;
  col = mix(col, cNom, nom) + vec3(0.25, 0.5, 0.9) * reflet * nom * 0.25;

  // le verre qu'on traverse : bord irisé, et le site derrière
  float bord = length(q - PLANETE) / RAYON, alpha = 1.0;
  if (e > 0.0) {
    float dedans = doux(1.004, 0.992, bord), transp = dedans * doux(0.06, 0.55, e), lisere = doux(0.80, 0.995, bord) * dedans; 
    float ai = atan(p.y, p.x), m1 = 0.5 + 0.5 * cos(ai - 0.7 + bord * 2.0), m2 = 0.5 + 0.5 * cos(ai + 0.9); vec3 iris = mix(mix(vec3(0.62, 0.58, 1.0), vec3(0.30, 0.92, 1.0), m1), vec3(1.0, 0.62, 0.88), m2 * m2);
    col = mix(col, iris, transp * (0.35 + 0.65 * lisere));
    float halo = exp(-max(bord - 1.0, 0.0) * 7.0) * (1.0 - dedans);
    col += (halo * vec3(0.25, 0.62, 1.0) * 0.55 + lisere * lisere * iris * 0.75) * doux(0.0, 0.16, e) * (1.0 - doux(0.72, 1.0, e));
    alpha = 1.0 - transp * (1.0 - lisere * lisere * 0.62 * (1.0 - doux(0.70, 1.0, e)));
    alpha *= 1.0 - doux(0.90, 1.0, e);
  }
  col = clamp(col, 0.0, 1.0) + (hasard(p * 913.7 + t).x - 0.5) / 255.0;
  return vec4(clamp(col, 0.0, 1.0) * alpha, alpha);
}
void main() { vec2 f = vec2(gl_FragCoord.x, taille.y - gl_FragCoord.y); vec2 p = (f - taille * 0.5) / v.z; gl_FragColor = ouverture(p, v.x, v.y, length(taille) * 0.5 / v.z); if (zone.w > 0.0) { vec2 b = zone.xy - abs(p - vec2(0.0, zone.z)); gl_FragColor *= doux(0.0, 0.10, min(b.x, b.y)) * zone.w; } }`;
const DUREE = 1.95, SORTIE = 0.68;   // secondes : la scène entière, puis la traversée (elle attend la page si elle n'est pas prête)

function moteurOuverture(toile, o, dire) {
  let fin = false, arret = false, permis = false;
  // Grand écran : le décor (étoiles, lueurs, radar) est calculé en petit, puis agrandi ; seuls la planète et le nom le sont en pleine finesse. Quatre fois moins de travail, aussi net.
  const deuxTemps = o.l >= 900;
  const image = async f => createImageBitmap(await (await fetch(o.base + f)).blob(), { premultiplyAlpha: 'premultiply' });
  (async () => {
    const gl = toile.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) throw 0;
    const images = Promise.all([image('ouverture-planete.webp'), image('ouverture-details.webp')]);
    const p = gl.createProgram(), piece = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); };
    piece(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }'); piece(gl.FRAGMENT_SHADER, SCENE); gl.linkProgram(p);
    (await images).forEach((m, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    });
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw 0;
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
    const u = n => gl.getUniformLocation(p, n), uT = u('taille'), uV = u('v'), uZ = u('zone'); gl.uniform1i(u('T1'), 0); gl.uniform1i(u('T2'), 1);
    let petite = null, cible = null, copie = null, fine = 0.42;
    if (deuxTemps) {
      copie = gl.createProgram(); const q = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(copie, s); }; q(gl.VERTEX_SHADER, 'attribute vec2 a; varying vec2 w; void main() { w = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }'); q(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 w; uniform sampler2D T3; void main() { gl_FragColor = texture2D(T3, w); }'); gl.bindAttribLocation(copie, 0, 'a'); gl.linkProgram(copie);
      gl.useProgram(copie); gl.uniform1i(gl.getUniformLocation(copie, 'T3'), 2); gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE2); petite = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, petite); for (const [k, x] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
      cible = gl.createFramebuffer(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    let echelle = o.dpr, t = 0, e = 0, avant = 0, images_ = 0, lent = 0, sorti = false, annonce = false;
    const cadrer = () => { toile.width = Math.round(o.l * echelle); toile.height = Math.round(o.h * echelle); gl.viewport(0, 0, toile.width, toile.height); gl.uniform2f(uT, toile.width, toile.height);
      if (cible) { cible.l = Math.round(toile.width * fine); cible.h = Math.round(toile.height * fine); gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cible.l, cible.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, cible); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, petite, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); } };
    const cote = (l, h) => Math.min(l * 0.66, h * 0.40);
    // zone : ce qui est redessiné en pleine finesse, avec des bords fondus
    const dessiner = () => {
      if (!cible) { gl.uniform4f(uZ, 0, 0, 0, 0); gl.uniform3f(uV, t, e, cote(toile.width, toile.height)); gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
      const l = toile.width, h = toile.height, c = cote(l, h), net = Math.max(0, 1 - e / 0.12);
      gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, cible); gl.viewport(0, 0, cible.l, cible.h); gl.disable(gl.BLEND); gl.uniform2f(uT, cible.l, cible.h); gl.uniform4f(uZ, 0, 0, 0, 0); gl.uniform3f(uV, t, e, cote(cible.l, cible.h)); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, l, h); gl.useProgram(copie); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (net > 0 && t > 0.25) { const zx = 0.54, zy = 0.62, dy = 0.10; gl.useProgram(p); gl.enable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(l / 2 - zx * c), Math.floor(h / 2 - (dy + zy) * c), Math.ceil(2 * zx * c), Math.ceil(2 * zy * c)); gl.uniform2f(uT, l, h); gl.uniform4f(uZ, zx, zy, dy, net * Math.min(1, (t - 0.25) / 0.3)); gl.uniform3f(uV, t, e, c); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); }
    };
    cadrer();
    // Départ : la première image est posée, puis la scène attend. Elle ne part que lorsque la page a vraiment affiché la toile
    // et que les images s'enchaînent : avant, le début se jouait pendant que le navigateur chargeait encore, et on le manquait.
    let calme = 0, attendu = 0;
    const suivante = self.requestAnimationFrame ? f => self.requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 16);
    const image1 = la => {
      if (arret) return;
      const ecart = avant ? (la - avant) / 1000 : 0; avant = la;
      if (calme >= 0) {
        attendu += ecart; calme = permis && ecart > 0 && ecart < 0.034 ? calme + 1 : 0;
        if (calme < 3 && attendu < (permis ? 0.45 : 1.2)) { if (attendu === 0) dessiner(); suivante(image1); return; }
        calme = -1;
      }
      const dt = Math.min(ecart, 0.034); t += dt;
      // appareil modeste : on baisse un peu la finesse plutôt que de saccader
      if (++images_ > 4 && images_ < 40) { lent += dt > 0.024 ? 1 : 0; if (lent > 5 && (cible ? fine > 0.3 : echelle > 0.6)) { if (cible) { fine = 0.28; echelle = Math.min(echelle, 0.85); } else echelle *= 0.66; lent = 0; cadrer(); } }
      if (fin && t >= DUREE) { if (!sorti) { sorti = true; dire('sort'); } e = Math.min(1, e + dt / SORTIE); }
      dessiner(); if (!annonce && t >= DUREE - 0.5) { annonce = true; dire('bientot'); }
      if (images_ === 1) dire('vit');
      if (e >= 1) { arret = true; dire('fini'); gl.getExtension('WEBGL_lose_context')?.loseContext(); return; }
      suivante(image1);
    };
    suivante(image1);
  })().catch(() => dire('panne'));
  return { fin: () => { fin = true; }, vu: () => { permis = true; } };
}
if (typeof WorkerGlobalScope !== 'undefined') { let m = null; self.onmessage = e => { if (e.data === 'fin') m?.fin(); else if (e.data === 'vu') m?.vu(); else m = moteurOuverture(e.data.toile, e.data, x => self.postMessage(x)); }; }
else window.RFMoteurOuverture = moteurOuverture;
