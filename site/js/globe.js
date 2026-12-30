/* La Terre, la Lune et Mars de la carte des actus : vraies images de la NASA, jour et nuit en temps réel, frontières nettes à tous les zooms.
   De près, les images détaillées arrivent directement des serveurs de la NASA, seulement pour l'endroit regardé.
   WebGL2, sans bibliothèque. Ne dessine que lorsqu'il se passe quelque chose, et jamais hors de l'écran. */
(() => {
  const D = 'images-site/terre/', RAD = Math.PI / 180, { cos, sin, max, min, abs, sqrt, PI, exp, hypot } = Math;
  const vec = (lat, lon) => { const p = lat * RAD, l = lon * RAD; return [cos(p) * cos(l), cos(p) * sin(l), sin(p)]; };
  const SOMMET = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p; gl_Position=vec4(p,0.,1.); }`;
  const TERRE = `#version 300 es
precision highp float; in vec2 v; out vec4 sortie;
uniform vec2 taille, centre; uniform float R, zoom, temps, nuages, clair, monde, voile, finA, finL, finB; uniform vec3 E, N, C, S; uniform vec4 cadre; uniform sampler2D jour, nuit, ciel, fin, finN; uniform float largeur, finNA;
const float PI=3.14159265;
vec2 carte(vec3 n){ return vec2(atan(n.y,n.x)/(2.*PI)+.5, .5-asin(clamp(n.z,-1.,1.))/PI); }
void main(){
  bool terre=monde<.5, lune=monde>.5&&monde<1.5; vec2 q=(v*taille*.5-centre)/R; float r=length(q); vec3 sol=vec3(dot(S,E),dot(S,N),dot(S,C));
  vec4 air; {                                                  // l'air autour de la planète, plus lumineux du côté du soleil
    float d=max(0.,r-1.); vec3 b=vec3(q/max(r,.001),0.); float s=smoothstep(-.7,.9,dot(b,sol));
    float a=(exp(-d*26.)*.75+exp(-d*8.)*.28)*(.22+.78*s)*smoothstep(.32,.0,d);
    vec3 c=mix(vec3(.30,.46,1.),vec3(.45,.78,1.),s); air=vec4(c*a*mix(1.,.95,clair),a*mix(.55,1.,clair));
    if(lune) air=vec4(0.); else if(!terre){ a=(exp(-d*34.)*.5+exp(-d*12.)*.14)*(.12+.88*s)*smoothstep(.2,.0,d); air=vec4(mix(vec3(.72,.34,.22),vec3(1.,.66,.46),s)*a,a*mix(.5,1.,clair)); } air*=voile; }
  if(r>=1.){ sortie=air; return; }
  float z=sqrt(1.-r*r); vec3 n=q.x*E+q.y*N+z*C; vec2 uv=carte(n);
  float lod=max(0.,log2(largeur/(2.*PI*R)))+min(2.,-log2(max(z,.2))*.55);
  vec3 j=textureLod(jour,uv,lod).rgb; float lampes=0., kl=0.;
  if(finA>.002){                                               // de près : le relief vient de l'image détaillée, les couleurs restent celles du globe
    float dl=mod(uv.x*360.-180.-cadre.x+540.,360.)-180., la=90.-uv.y*180.; vec2 f=vec2(dl/cadre.z+.5,(cadre.y-la)/cadre.w), m=min(f,1.-f);
    float k=finA*smoothstep(0.,.05,min(m.x,m.y)); if(k>0.){ float t=min(2.,-log2(max(z,.2))*.55); vec4 d=textureLod(fin,f,finL+t), b=textureLod(fin,f,finB); k*=smoothstep(.6,1.,b.a); if(terre){ lampes=smoothstep(.17,.95,textureLod(finN,f,finL+t).r); kl=k*finNA; }
      vec3 g=clamp((d.rgb+.03)/(b.rgb+.03),.25,3.2); j=mix(j,clamp(terre?mix(j*g,d.rgb,.45):j*vec3(dot(g,vec3(.34))),0.,1.),k); } }
  float eau=terre?smoothstep(.02,.16,j.b-max(j.r,j.g)*.92):0.;
  if(lune) j=clamp((j-.55)*1.55+.60,0.,1.)*vec3(1.,.985,.955); else if(terre) j=pow(j,vec3(.80))*1.22; else j=pow(j,vec3(.92))*1.16; float g=dot(j,vec3(.3,.59,.11)); j=mix(vec3(g),j,lune?1.:1.22);
  j=mix(j,vec3(.035,.13,.30)+j*.55,eau*.55);
  float l=dot(n,S), lum=terre?smoothstep(-.10,.06,l):smoothstep(-.03,.12,l);
  if(!terre){                                                  // pas d'air (Lune) ou presque (Mars) : la nuit tombe net, à peine éclairée par le ciel
    float relief=.30+.86*pow(clamp(l,0.,1.),.62); vec3 c=mix(j*vec3(.17,.19,.25)+vec3(.006,.009,.018),j*relief,lum); if(!lune){ c+=vec3(.62,.30,.18)*smoothstep(.16,.0,abs(l-.02))*.10; c=mix(c,mix(vec3(.10,.05,.05),vec3(.92,.60,.42),lum),pow(1.-z,3.2)*.5); }
    float al=smoothstep(0.,1.6/R,1.-r)*voile; sortie=vec4(c*al,al)+air*(1.-al); return; }
  float ville=textureLod(nuit,uv,max(0.,lod-1.)).r; ville=mix(clamp(ville*1.7,0.,1.),lampes,kl); ville*=ville*(3.-2.*ville)*smoothstep(.0,-.11,l);   // allumées seulement une fois le soleil couché là-bas
  vec3 sombre=j*vec3(.36,.44,.66)+vec3(.014,.026,.062)+ville*vec3(1.,.74,.40)*1.25;
  float eclat=.42+.72*clamp(l*1.25,0.,1.);
  vec3 h=normalize(sol+vec3(0.,0.,1.)); float spec=pow(max(dot(vec3(q,z),h),0.),60.)*eau*lum;
  vec3 c=mix(sombre,j*eclat+vec3(1.,.88,.7)*spec*.42,lum);
  c+=vec3(.95,.36,.14)*smoothstep(.13,.0,abs(l-.01))*.10;     // l'aube et le crépuscule
  if(nuages>.01){ vec2 d=vec2(temps*.0011,0.); float o=textureLod(ciel,uv+d+vec2(.0016,.001),max(0.,lod-1.)).r, k=textureLod(ciel,uv+d,max(0.,lod-1.)).r;
    c*=1.-o*.30*nuages*lum; c=mix(c,mix(vec3(.07,.09,.15),vec3(1.)*(.55+.5*clamp(l*1.3,0.,1.)),lum),k*.80*nuages); }
  float bord=pow(1.-z,3.); c=mix(c,mix(vec3(.10,.18,.46),vec3(.46,.76,1.),lum),bord*.72);
  float al=smoothstep(0.,1.6/R,1.-r)*voile; sortie=vec4(c*al,al)+air*(1.-al);
}`;
  // les étoiles : de tout petits points fixes dans le ciel, qui défilent quand on tourne la planète
  const SE = `#version 300 es
precision highp float; in vec4 e; uniform vec3 E,N,C; uniform vec2 taille; uniform float f,dpr,temps; out float a;
void main(){ float z=-dot(e.xyz,C); vec2 p=vec2(dot(e.xyz,E),dot(e.xyz,N))/max(z,.05)*f; gl_Position=vec4(p*2./taille,z>.12?0.:2.,1.); gl_PointSize=(.95+e.w*e.w*1.7)*dpr; a=(.22+.78*e.w)*(.82+.18*sin(temps*(.8+e.w*1.6)+e.x*60.)); }`;
  const SEF = `#version 300 es
precision highp float; in float a; out vec4 o; void main(){ float k=smoothstep(.5,.08,length(gl_PointCoord-.5))*a; o=vec4(vec3(.86,.92,1.)*k,k); }`;
  const SV = `#version 300 es
precision highp float; in vec3 p; uniform vec3 E,N,C; uniform vec2 taille; uniform float R,cx; out float z;
void main(){ z=dot(p,C); gl_Position=vec4((vec2(dot(p,E),dot(p,N))*R+vec2(cx,0.))*2./taille,0.,1.); }`;
  const SF = `#version 300 es
precision highp float; in float z; uniform vec4 c; out vec4 o; void main(){ if(z<.02) discard; float a=c.a*smoothstep(.02,.35,z); o=vec4(c.rgb*a,a); }`;

  let donnees = null;                                            // gardées d'une visite à l'autre
  const image = f => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = D + f; });
  const charger = () => donnees || (donnees = Promise.all([image('jour-1k.webp'), image('nuit.webp'), fetch(`${D}contours.bin`).then(r => r.arrayBuffer()), fetch(`${D}pays.json`).then(r => r.json())]).catch(e => { donnees = null; throw e; }));

  // où est le soleil en ce moment (à moins d'un degré près)
  function soleil(d = new Date()) {
    const j = (d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5, g = 2 * PI * (j - .5) / 365.24;
    const dec = .006918 - .399912 * cos(g) + .070257 * sin(g) - .006758 * cos(2 * g) + .000907 * sin(2 * g);
    const eq = 229.18 * (.000075 + .001868 * cos(g) - .032077 * sin(g) - .014615 * cos(2 * g) - .040849 * sin(2 * g));
    return vec(dec / RAD, -((d.getUTCHours() * 60 + d.getUTCMinutes() + eq) / 4 - 180));
  }

  // la phase réelle de la Lune, et l'heure réelle sur Mars
  function soleilLune(d = new Date()) { const j = (d - Date.UTC(2000, 0, 1, 12)) / 864e5; return vec(0, 180 - ((297.85 + 12.19074912 * j) % 360 + 360) % 360); }
  function soleilMars(d = new Date()) {
    const j = (d - Date.UTC(2000, 0, 1, 12)) / 864e5, M = (19.3871 + .52402073 * j) * RAD, a = 270.3871 + .524038496 * j, nu = (10.691 + 3e-7 * j) * sin(M) + .623 * sin(2 * M) + .05 * sin(3 * M) + .005 * sin(4 * M), Ls = (a + nu) * RAD;
    const eot = 2.861 * sin(2 * Ls) - .071 * sin(4 * Ls) + .002 * sin(6 * Ls) - nu, mtc = 24 * ((((j + 2451545.0008) - 2405522.0028779) / 1.0274912517) % 1);
    return vec(Math.asin(.42565 * sin(Ls)) / RAD, -(mtc * 15 + eot - 180));
  }
  // Images détaillées de la NASA, en carreaux : S = largeur en degrés d'un carreau au niveau 0, P = sa taille en pixels
  const CARREAUX = {
    terre: { S: 288, P: 512, max: 7, px: 4096 / 360, nuit: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/VIIRS_Black_Marble/default/2016-01-01/500m/${z}/${y}/${x}.png`, u: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_NextGeneration/default/500m/${z}/${y}/${x}.jpeg` },
    lune: { S: 180, P: 256, max: 7, px: 2048 / 360, u: (z, x, y) => `https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/${z}/${y}/${x}.jpg` },
    mars: { S: 180, P: 256, max: 7, px: 2048 / 360, u: (z, x, y) => `https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm/${z}/${y}/${x}.jpg` }
  };
  const NOMS = { lune: [['Mer de la Tranquillité', 8.5, 31.4, 90], ['Océan des Tempêtes', 18.4, -57.4, 120], ['Mer des Pluies', 32.8, -15.6, 90], ['Mer de la Sérénité', 28, 17.5, 70], ['Mer des Crises', 17, 59.1, 60], ['Tycho', -43.3, -11.2, 40], ['Copernic', 9.6, -20.1, 34], ['Mer de la Fécondité', -7.8, 51.3, 60], ['Mer des Nuages', -21.3, -16.6, 50], ['Platon', 51.6, -9.4, 26], ['Mer d’Orient', -19.4, -92.8, 60], ['Tsiolkovski', -20.4, 129.1, 50], ['Pôle Sud', -88, 0, 60]],
    mars: [['Olympus Mons', 18.65, -133.8, 90], ['Valles Marineris', -13.9, -59.2, 120], ['Hellas', -42.4, 70.5, 90], ['Syrtis Major', 8.4, 69.5, 70], ['Elysium Mons', 25, 147.2, 60], ['Argyre', -49.7, -43.4, 60], ['Tharsis', 1, -100, 90], ['Utopia Planitia', 46.7, 117.5, 70], ['Arabia Terra', 21, 6, 80], ['Calotte polaire', 87, 0, 60]] };

  window.RFGlobe = (scene, { choix, calme }) => {
    const toile = document.createElement('canvas'), dessus = document.createElement('canvas'); toile.setAttribute('role', 'img'); toile.setAttribute('aria-label', 'Globe terrestre avec les lieux de l’actualité. La liste des lieux est aussi écrite à côté.');
    const gl = toile.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power' }); if (!gl) throw new Error('WebGL2 absent');
    scene.prepend(toile, dessus); const x = dessus.getContext('2d');
    let L = 0, H = 0, dpr = 1, lon = 12, lat = 26, zoom = 1, vLon = 0, vLat = 0, vol = null, lieux = [], groupes = [], pays = [], astre = 'terre', voyage = null, fin4 = null, finA = 0, finEnCours = '', finAttente = 0, lampesPretes = false, actif = null, visible = true, prete = false, touche = false, sale = true, dernier = 0, image1 = 0, zGroupes = 0, sol = soleil(), solT = 0, traits = null, largeur = 1024, fin = false, naissance = 0;
    const base = () => min(L * .435, H * .455), Rayon = () => base() * zoom, ZMAX = 14;

    const prog = (a, b) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
    const T = prog(SOMMET, TERRE), F = prog(SV, SF), Q = prog(SE, SEF), MONDE = { terre: 0, lune: 1, mars: 2 }, vues = { terre: null, lune: null, mars: null };
    const NE = 2600, vaE = gl.createVertexArray(); { let g = 7; const h = () => (g = (g * 16807) % 2147483647) / 2147483647, v = []; for (let i = 0; i < NE; i++) { const z = h() * 2 - 1, a = h() * 2 * PI, c = sqrt(1 - z * z); v.push(c * cos(a), c * sin(a), z, h() ** 3.2); } gl.bindVertexArray(vaE); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); const a = gl.getAttribLocation(Q.p, 'e'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 0, 0); }
    const vaT = gl.createVertexArray(); gl.bindVertexArray(vaT); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); { const a = gl.getAttribLocation(T.p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); }
    const textures = /* jour, nuit, nuages, détail, Lune, Mars, lumières de près */ [0, 1, 2, 3, 4, 5, 6].map(() => gl.createTexture());
    function poser(n, img) {
      gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, textures[n]);
      if (img) { gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); sale = true;
    }
    [0, 1, 2, 3, 4, 5, 6].forEach(n => poser(n)); let ciel = 0, cielPret = 0;
    const chargees = { terre: Promise.resolve() }, preparer = a => chargees[a] || (chargees[a] = image(`${a}.webp`).then(async i => { await i.decode?.().catch(() => {}); if (!fin) poser(a === 'lune' ? 4 : 5, i); }).catch(e => { delete chargees[a]; throw e; }));
    const soleilDe = a => a === 'lune' ? soleilLune() : a === 'mars' ? soleilMars() : soleil();

    // --- Le détail : seulement l'endroit regardé, à la finesse de l'écran, une fois le geste posé ---
    const carreaux = new Map();
    const carreau = u => { if (carreaux.has(u)) { const c = carreaux.get(u); carreaux.delete(u); carreaux.set(u, c); return c; } const c = new Promise(ok => { const i = new Image(), t = setTimeout(() => ok(null), 7000); i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); ok(null); }; i.src = u; }); carreaux.set(u, c); while (carreaux.size > 160) carreaux.delete(carreaux.keys().next().value); return c; };
    function cadreVoulu() {
      const c = CARREAUX[astre], R = Rayon(), ppd = R * dpr * RAD, ang = Math.asin(min(.94, hypot(L, H) / 2 / R)) / RAD, haut = min(90, lat + ang), bas = max(-90, lat - ang), demi = min(80, ang / max(.22, cos(min(80, max(abs(haut), abs(bas))) * RAD)));
      for (let z = max(2, min(c.max, Math.ceil(Math.log2(ppd * .72 * c.S / c.P)))); z >= 2; z--) {
        const d = c.S / 2 ** z, y0 = max(0, Math.floor((90 - haut) / d)), y1 = min(Math.ceil(180 / d) - 1, Math.floor((90 - bas) / d)), x0 = Math.floor((lon - demi + 180) / d), x1 = Math.floor((lon + demi + 180) / d), nx = x1 - x0 + 1, ny = y1 - y0 + 1;
        if (nx * ny <= 48 && max(nx, ny) * c.P <= 4096) return { c, z, d, x0, y0, nx, ny, cle: [astre, z, x0, y0, nx, ny].join('/') };
      }
      return null;
    }
    async function detailler() {
      if (zoom < 1.75 || voyage || navigator.connection?.saveData) return; const w = cadreVoulu(); if (!w || w.cle === finEnCours) return; finEnCours = w.cle; const moi = w.cle, tour = 360 / w.d, l = [];
      for (let y = 0; y < w.ny; y++) for (let x = 0; x < w.nx; x++) l.push(((w.x0 + x) % tour + tour) % tour);
      const prendre = u => Promise.all(l.map((xx, k) => xx < tour ? carreau(u(w.z, Math.floor(xx), w.y0 + Math.floor(k / w.nx))) : null)), nuit = w.c.nuit && dot(vec(lat, lon), sol) < .35 ? prendre(w.c.nuit) : null, im = await prendre(w.c.u); if (fin || finEnCours !== moi || !im.some(Boolean)) return;
      const coller = (n, l) => { const t = document.createElement('canvas'); t.width = w.nx * w.c.P; t.height = w.ny * w.c.P; const y = t.getContext('2d'); l.forEach((i, k) => { if (i) y.drawImage(i, k % w.nx * w.c.P, Math.floor(k / w.nx) * w.c.P); }); poser(n, t); gl.activeTexture(gl.TEXTURE0 + n); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); };
      const noires = nuit && await nuit; if (fin || finEnCours !== moi) return; coller(3, im); lampesPretes = !!noires?.every(Boolean); if (lampesPretes) coller(6, noires);
      if (!fin4 || fin4.astre !== astre) finA = 0; fin4 = { astre, cadre: [(w.x0 + w.nx / 2) * w.d - 180, 90 - w.y0 * w.d, w.nx * w.d, w.ny * w.d], ppd: w.c.P / w.d, px: w.c.px }; sale = true; reveiller();
    }
    const demanderDetail = () => { clearTimeout(finAttente); finAttente = setTimeout(detailler, 140); };
    function contours(buf) {
      const a = new Int16Array(buf), n0 = (a[0] + a[1] * 32768) * 2, faire = (i, f) => { const v = []; while (i < f) { const n = a[i + 1]; i += 2; let p = null; for (let k = 0; k < n; k++, i += 2) { const q = vec(a[i + 1] / 180, a[i] / 180); if (p) v.push(...p, ...q); p = q; } } return v; };
      return [faire(2, 2 + n0), faire(2 + n0, a.length)].map(v => { const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); const l = gl.getAttribLocation(F.p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); return { va, n: v.length / 3 }; });
    }
    const axes = (lo = lon, la = lat) => { const l = lo * RAD, p = la * RAD; return [[-sin(l), cos(l), 0], [-sin(p) * cos(l), -sin(p) * sin(l), cos(p)], [cos(p) * cos(l), cos(p) * sin(l), sin(p)]]; };
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const taille = () => { const r = scene.getBoundingClientRect(); L = r.width; H = r.height; dpr = min(2.5, devicePixelRatio || 1); for (const c of [toile, dessus]) { c.width = Math.round(L * dpr); c.height = Math.round(H * dpr); } zGroupes = 0; sale = true; reveiller(); };

    // les lieux trop proches à l'écran se rassemblent, et se séparent quand on s'approche
    function regrouper() {
      const R = Rayon(), pris = []; const avant = new Map(groupes.map(g => [g.cle, g]));
      for (const l of lieux) { const v = l.v, g = pris.find(g => hypot(v[0] - g.v[0], v[1] - g.v[1], v[2] - g.v[2]) < (pastille(g.n) + pastille(l.n) + 3) / R); if (g) { g.l.push(l); g.n += l.n; } else pris.push({ v, l: [l], n: l.n, cle: l.nom, couleur: l.couleur }); }
      for (const g of pris) { const a = avant.get(g.cle); g.ne = a ? a.ne : performance.now(); g.r = a ? a.r : 0; }
      groupes = pris; zGroupes = zoom;
    }
    const pastille = n => min(21, 9.5 + sqrt(n) * 2.1);

    // un astre, à sa place et à sa taille : pendant le voyage, il y en a deux à l'écran
    function planete(nom, [E, N, C], R, cx, voile, t) {
      gl.useProgram(T.p); const u = T.u, m = MONDE[nom], f = fin4 && fin4.astre === nom && !voyage ? fin4 : null; gl.uniform2f(u.taille, toile.width, toile.height); gl.uniform2f(u.centre, cx * dpr, 0); gl.uniform1f(u.R, R * dpr); gl.uniform1f(u.temps, calme ? 0 : t / 1000);
      gl.uniform1f(u.monde, m); gl.uniform1f(u.voile, voile); gl.uniform1f(u.nuages, cielPret * max(0, min(1, (2.6 - zoom) / 1.2))); gl.uniform1f(u.clair, clair() ? 1 : 0);
      gl.uniform1f(u.finA, f ? finA * max(0, min(1, (zoom - 1.6) / .8)) : 0); if (f) { gl.uniform4fv(u.cadre, f.cadre); gl.uniform1f(u.finL, max(0, Math.log2(f.ppd / (R * dpr * RAD)))); gl.uniform1f(u.finB, max(0, Math.log2(f.ppd / f.px))); }
      gl.uniform3fv(u.E, E); gl.uniform3fv(u.N, N); gl.uniform3fv(u.C, C); gl.uniform3fv(u.S, nom === astre ? sol : soleilDe(nom)); gl.uniform1i(u.jour, m ? m + 3 : 0); gl.uniform1i(u.nuit, 1); gl.uniform1i(u.ciel, 2); gl.uniform1i(u.fin, 3); gl.uniform1i(u.finN, 6); gl.uniform1f(u.finNA, lampesPretes ? 1 : 0); gl.uniform1f(u.largeur, m ? 2048 : largeur);
      gl.bindVertexArray(vaT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!m && traits) { gl.useProgram(F.p); const f = F.u; gl.uniform2f(f.taille, toile.width, toile.height); gl.uniform1f(f.R, R * dpr); gl.uniform1f(f.cx, cx * dpr); gl.uniform3fv(f.E, E); gl.uniform3fv(f.N, N); gl.uniform3fv(f.C, C);
        const k = max(0, min(1, (zoom - .9) / 2)); [[traits[0], .20 + .38 * k], [traits[1], .16 + .40 * k]].forEach(([g, a]) => { gl.uniform4f(f.c, .86, .93, 1, a * voile); gl.bindVertexArray(g.va); gl.drawArrays(gl.LINES, 0, g.n); }); }
    }
    const clair = () => document.documentElement.dataset.theme === 'clair' || (document.documentElement.dataset.theme !== 'sombre' && matchMedia('(prefers-color-scheme: light)').matches);

    function dessiner(t) {
      const [E, N, C] = axes(), R = Rayon(), ev = voyage ? doux(max(0, min(1, (t - voyage.t) / voyage.d))) : 0;
      gl.viewport(0, 0, toile.width, toile.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (!clair()) { const s = axes((lon + (voyage ? voyage.sens * ev * 70 : 0)) * .6 + (MONDE[astre] || 0) * 40 * .6, lat * .6), q = Q.u; gl.useProgram(Q.p); gl.uniform3fv(q.E, s[0]); gl.uniform3fv(q.N, s[1]); gl.uniform3fv(q.C, s[2]); gl.uniform2f(q.taille, toile.width, toile.height); gl.uniform1f(q.f, max(toile.width, toile.height) * .62); gl.uniform1f(q.dpr, dpr); gl.uniform1f(q.temps, calme ? 0 : t / 1000); gl.bindVertexArray(vaE); gl.drawArrays(gl.POINTS, 0, NE); }
      if (voyage) {
        const de = [voyage.de, axes(...voyage.vueDe), base() * (voyage.zoom * (1 - ev) + ev) * (1 - .86 * ev), -voyage.sens * ev * L * .8, 1 - max(0, (ev - .8) / .2)], vers = [voyage.vers, axes(...voyage.vueVers), base() * (.14 + .86 * ev), voyage.sens * (1 - ev) * L * .8, min(1, ev * 6)];
        (ev < .5 ? [vers, de] : [de, vers]).forEach(([n, ax, r, c, v]) => planete(n, ax, r, c, v, t));
      } else planete(astre, [E, N, C], R, 0, 1, t);
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, L, H); if (voyage) return; const cx = L / 2, cy = H / 2;
      const proj = v => ({ x: cx + dot(v, E) * R, y: cy - dot(v, N) * R, z: dot(v, C) }), pris = [];
      const libre = (a, b, l, h) => { if (pris.some(q => a < q[0] + q[2] && a + l > q[0] && b < q[1] + q[3] && b + h > q[1])) return false; pris.push([a, b, l, h]); return true; };
      const vus = []; for (const g of groupes) { const p = proj(g.v); g.p = p; if (p.z < .06 || p.x < -30 || p.x > L + 30 || p.y < -30 || p.y > H + 30) { g.vu = false; continue; } g.vu = true; vus.push(g); const r = pastille(g.n); pris.push([p.x - r - 2, p.y - r - 2, 2 * r + 4, 2 * r + 4]); }
      const ecrire = (s, a, b, op) => { x.globalAlpha = op; x.lineWidth = 3.2; x.strokeStyle = 'rgba(5,10,26,.62)'; x.lineJoin = 'round'; x.strokeText(s, a, b); x.fillText(s, a, b); x.globalAlpha = 1; };
      // noms de villes, puis de pays, seulement là où il y a la place
      x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = '600 13px Inter, system-ui, sans-serif'; x.fillStyle = '#fff'; const noms = [];
      for (const g of vus) { const s = g.cle.split(',')[0].replace('Vatican City', 'Vatican'), l = x.measureText(s).width, r = pastille(g.n), op = min(1, (g.p.z - .2) * 3); if (op <= .05) continue;
        for (const [a, b] of [[g.p.x + r + 7, g.p.y], [g.p.x - r - 7 - l, g.p.y], [g.p.x - l / 2, g.p.y + r + 12]]) if (a > 6 && a + l < L - 6 && Math.hypot(a - cx, b - cy) < R + 3 && Math.hypot(a + l - cx, b - cy) < R + 3 && libre(a - 3, b - 9, l + 6, 18)) { noms.push([s, a, b, op]); break; } }
      if (zoom > (astre === 'terre' ? 1.5 : 1.05)) { x.font = '600 11px Inter, system-ui, sans-serif'; x.fillStyle = 'rgba(214,230,255,.86)'; for (const [n, lo, la, tl, v] of astre === 'terre' ? pays : NOMS[astre]) { if (tl * zoom < 26) break; const p = proj(v); if (p.z < .3 || p.x < 0 || p.x > L || p.y < 0 || p.y > H) continue; const l = x.measureText(n).width; if (l > tl * zoom * R / zoom / 45 && tl * zoom < 90) continue; if (libre(p.x - l / 2 - 4, p.y - 8, l + 8, 16)) ecrire(n, p.x - l / 2, p.y, min(.9, (zoom - 1.5) * 1.6) * min(1, (p.z - .3) * 4)); } }
      for (const g of vus.reverse()) {
        const { p } = g, op = min(1, (p.z - .06) * 5), cible = pastille(g.n) * (actif && g.l.some(l => actif.includes(l)) ? 1.28 : 1), age = max(0, min(1, (t - g.ne) / 520)), e = calme ? 1 : 1 - (1 - age) ** 3; g.r += (cible - g.r) * (calme ? 1 : .22); if (abs(cible - g.r) > .1) sale = true; const r = g.r * e;
        if (age < 1) sale = true; x.globalAlpha = op;
        const o = calme ? .5 : ((t / 2600 + g.v[0] * 3 + g.v[1]) % 1 + 1) % 1, h = x.createRadialGradient(p.x, p.y, r * .6, p.x, p.y, r * 2.3); h.addColorStop(0, g.couleur + '99'); h.addColorStop(1, g.couleur + '00'); x.fillStyle = h; x.beginPath(); x.arc(p.x, p.y, r * 2.3, 0, 7); x.fill();
        if (g.n > 2 && !calme) { x.globalAlpha = op * (1 - o) * .8; x.strokeStyle = g.couleur; x.lineWidth = 1.6; x.beginPath(); x.arc(p.x, p.y, r + o * 15, 0, 7); x.stroke(); x.globalAlpha = op; }
        const b = x.createRadialGradient(p.x - r * .35, p.y - r * .45, r * .1, p.x, p.y, r); b.addColorStop(0, '#fff'); b.addColorStop(.28, g.couleur); b.addColorStop(1, g.couleur); x.fillStyle = b; x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fill();
        x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = actif && g.l.some(l => actif.includes(l)) ? 2.6 : 1.5; x.stroke();
        if (g.n > 1 && r > 7) { x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `700 ${Math.round(max(10, r * (g.n > 99 ? .7 : .86)))}px Inter, system-ui, sans-serif`; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 4; x.fillText(g.n, p.x, p.y + .5); x.shadowBlur = 0; x.textAlign = 'left'; }
      }
      x.globalAlpha = 1; x.font = '600 13px Inter, system-ui, sans-serif'; x.fillStyle = '#fff'; for (const [s, a, b, op] of noms) ecrire(s, a, b, op);
    }

    const doux = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
    function image_(t) {
      image1 = 0; if (fin) return; if (!scene.isConnected) { fin = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); ro.disconnect(); io.disconnect(); return; }
      if (!visible || document.hidden) return;
      const dt = min(50, t - dernier || 16), bouge = vol || doigts.size || abs(vLon) + abs(vLat) > .0004 || (!touche && !calme) || voyage || (fin4 && finA < 1);
      if (!bouge && !sale && t - dernier < 40) { reveiller(); return; }                    // au repos : 25 images par seconde, pour la batterie
      dernier = t; if (t - solT > 3e4) { sol = soleilDe(astre); solT = t; }
      if (voyage && t - voyage.t >= voyage.d) { astre = voyage.vers; [lon, lat] = voyage.vueVers; zoom = 1; voyage = null; finEnCours = ''; sol = soleilDe(astre); zGroupes = 0; groupes = []; for (const f of apres.splice(0)) f(); }
      if (fin4 && finA < 1) { finA = min(1, finA + dt / 380); sale = true; }
      if (vol) { const k = max(0, min(1, (t - vol.t) / vol.d)), e = doux(k); lon = vol.a[0] + vol.b[0] * e; lat = vol.a[1] + vol.b[1] * e; const z = Math.log(vol.a[2]) + (Math.log(vol.z) - Math.log(vol.a[2])) * e - sin(PI * e) * vol.recul; zoom = max(1, exp(z)); if (k >= 1) vol = null; }
      else if (!doigts.size) { if (!touche && !calme) lon += dt * .0035; lon += vLon * dt; lat += vLat * dt; const f = .9955 ** dt; vLon *= f; vLat *= f; }
      lat = max(-85, min(85, lat)); if (cielPret < ciel) cielPret = min(ciel, cielPret + dt / 1200);
      if (!zGroupes || abs(zoom / zGroupes - 1) > .05) regrouper();
      if (zoom > 1.75 && (sale || bouge)) demanderDetail();
      scene.classList.toggle('zoome', zoom > 1.25); sale = false; dessiner(t);
      if (!prete && traits) { prete = true; scene.classList.add('pret'); }
      if (calme && !bouge && !sale) return; reveiller();
    }
    const reveiller = () => { if (!image1 && !fin) image1 = requestAnimationFrame(image_); };
    const aller = (lo, la, z, d) => { touche = true; vLon = vLat = 0; const dl = ((lo - lon + 540) % 360 + 360) % 360 - 180, dist = hypot(dl, la - lat); vol = { t: performance.now(), a: [lon, lat, zoom], b: [dl, la - lat], z, d: calme ? 1 : d || min(1700, 650 + dist * 9), recul: min(1.1, dist / 90) * (min(zoom, z) > 1.6 ? 1 : .15) }; sale = true; reveiller(); };

    // doigts et souris
    const apres = [], doigts = new Map(); let ecart0 = 0, parcouru = 0, tDoigt = 0;
    const milieu = () => { const l = [...doigts.values()]; return { x: l.reduce((s, d) => s + d.x, 0) / l.length, y: l.reduce((s, d) => s + d.y, 0) / l.length, e: l.length > 1 ? hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0 }; };
    const sous = (cx, cy) => { const b = scene.getBoundingClientRect(), a = cx - b.left, c = cy - b.top; let m = null, dm = 1e9; for (const g of groupes) { if (!g.vu) continue; const d = hypot(g.p.x - a, g.p.y - c); if (d < max(24, pastille(g.n) + 8) && d < dm) { m = g; dm = d; } } return m; };
    scene.addEventListener('pointerdown', e => { if (e.target.closest('button') || voyage) return; if (!doigts.size) parcouru = 0; doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { scene.setPointerCapture(e.pointerId); } catch { /* pointeur déjà parti */ } touche = true; vol = null; vLon = vLat = 0; ecart0 = milieu().e; tDoigt = performance.now(); scene.classList.add('tenu'); reveiller(); });
    scene.addEventListener('pointermove', e => {
      if (!doigts.has(e.pointerId)) { if (e.pointerType === 'mouse') scene.classList.toggle('sur-point', !!sous(e.clientX, e.clientY)); return; }
      const a = milieu(); doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const b = milieu(), t = performance.now(), dt = max(4, t - tDoigt); tDoigt = t;
      const k = 1 / Rayon() / RAD, dl = -(b.x - a.x) * k / max(.35, cos(lat * RAD)), dp = (b.y - a.y) * k; lon += dl; lat += dp; parcouru += hypot(b.x - a.x, b.y - a.y);
      if (doigts.size > 1 && ecart0) { zoom = max(1, min(ZMAX, zoom * b.e / ecart0)); ecart0 = b.e; parcouru = 99; } else { vLon = vLon * .55 + dl / dt * .45; vLat = vLat * .55 + dp / dt * .45; } sale = true; reveiller();
    });
    const lever = e => { if (!doigts.delete(e.pointerId)) return; ecart0 = doigts.size > 1 ? milieu().e : 0; if (doigts.size) { vLon = vLat = 0; return; } scene.classList.remove('tenu'); if (performance.now() - tDoigt > 70) vLon = vLat = 0;
      if (e.type === 'pointerup' && parcouru < 9) { vLon = vLat = 0; const g = sous(e.clientX, e.clientY); if (g) { voler(g.l); choix(g.l); } } reveiller(); };
    scene.addEventListener('pointerup', lever); scene.addEventListener('pointercancel', lever); scene.addEventListener('dblclick', e => { if (!e.target.closest('button') && !sous(e.clientX, e.clientY)) zoomer(2); });
    let molette = false; scene.addEventListener('pointerdown', () => { molette = true; }); scene.addEventListener('pointerleave', () => { molette = false; });
    scene.addEventListener('wheel', e => { if (!molette && !e.ctrlKey) return; e.preventDefault(); touche = true; vol = null; zoom = max(1, min(ZMAX, zoom * exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)))); sale = true; reveiller(); }, { passive: false });
    const zoomer = k => aller(lon, lat, max(1, min(ZMAX, (vol ? vol.z : zoom) * k)), 420);
    // s'approche juste assez pour voir chaque lieu du groupe
    function voler(l) {
      actif = l; const v = [0, 0, 0]; for (const q of l) for (let i = 0; i < 3; i++) v[i] += q.v[i]; const n = hypot(...v), la = Math.asin(v[2] / n) / RAD, lo = Math.atan2(v[1], v[0]) / RAD;
      const etendue = max(0, ...l.map(q => hypot(q.v[0] - v[0] / n, q.v[1] - v[1] / n, q.v[2] - v[2] / n))); aller(lo, la, l.length > 1 ? max(2.4, min(ZMAX, min(L, H) * .34 / max(.004, etendue) / base())) : max(zoom, 3.2));
    }

    const ro = new ResizeObserver(taille); ro.observe(scene); const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sale = true; if (visible) reveiller(); }); io.observe(scene);
    document.addEventListener('visibilitychange', () => { sale = true; reveiller(); }); taille();
    const calmement = f => 'requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 1200 }) : setTimeout(f, 200);
    charger().then(([j, n, c, p]) => {
      if (fin) return; poser(0, j); poser(1, n); traits = contours(c); pays = p.map(q => [...q, vec(q[2], q[1])]); sale = true; reveiller();
      // l'image très détaillée arrive ensuite, sans bloquer l'affichage
      if (!navigator.connection?.saveData) calmement(() => { image('jour.webp').then(async i => { await i.decode?.().catch(() => {}); if (fin) return; if (gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096) { poser(0, i); largeur = 4096; } reveiller(); }).catch(() => {}); image('nuages.webp').then(i => { if (!fin) { poser(2, i); ciel = 1; reveiller(); } }).catch(() => {}); });
    }).catch(() => { scene.classList.add('sans-globe'); });

    return {
      donner(l) { lieux = l; for (const q of lieux) q.v = vec(q.lat, q.lon); actif = null; zGroupes = 0; if (!touche && l[0] && astre === 'terre' && !voyage) { const s = Math.atan2(sol[1], sol[0]) / RAD, e = ((s - 10 + 540) % 360 + 360) % 360 - 180; lon = 10 + max(-44, min(44, e)); lat = 26;   // l'Europe et le côté éclairé, ensemble
      } sale = true; reveiller(); },
      get astre() { return voyage ? voyage.vers : astre; }, preparer,
      // Le voyage : l'astre d'où l'on part s'éloigne, l'autre arrive de l'autre côté, face éclairée vers nous
      async voyager(vers) {
        if (voyage || vers === astre) return; await preparer(vers); if (fin || voyage || vers === astre) return; const s = soleilDe(vers), ls = Math.atan2(s[1], s[0]) / RAD, ordre = ['terre', 'lune', 'mars'];
        vues[astre] = [lon, lat]; vol = null; vLon = vLat = 0; actif = null;
        const vueVers = vues[vers] || (vers === 'lune' ? [max(-38, min(38, ((ls + 540) % 360) - 180)) * .8, 8] : vers === 'mars' ? [ls - 28, 12] : [12, 26]);
        voyage = { de: astre, vers, t: performance.now(), d: calme ? 1 : 1500, sens: ordre.indexOf(vers) > ordre.indexOf(astre) ? 1 : -1, vueDe: [lon, lat], vueVers, zoom }; touche = false; sale = true; reveiller(); return new Promise(ok => apres.push(ok));
      },
      aller: voler, zoomer, choisir(l) { actif = l; if (!l) aller(lon, max(-40, min(40, lat)), 1); }
    };
  };
})();
