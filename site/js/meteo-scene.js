/* Radar Futur — la météo vivante.
   Les illustrations du ciel (images-site/meteo) prennent vie en temps réel (WebGL) :
   les nuages avancent vraiment dans le ciel (le paysage reste immobile), la pluie et la neige tombent en plusieurs
   couches de profondeur, les éclairs illuminent l'orage, les étoiles et les lumières de la ville scintillent,
   la brume glisse sur les collines, le soleil et la lune rayonnent doucement.
   Sans WebGL ou avec « réduire les animations » : l'image reste fixe (avec un léger mouvement en CSS). */
(function () {
  'use strict';
  const SOMMETS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const FRAGMENTS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex; uniform vec2 uRes; uniform float uImg; uniform vec2 uAncre; uniform float uT;
uniform float uFlux, uPluie, uNeige, uOrage, uEtoiles, uBrume, uVille, uNuit, uHorizon;
uniform vec3 uAstre;
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bruit(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*bruit(p); p*=2.03; a*=0.5; } return s; }
vec3 lire(vec2 uv){ return texture2D(uTex, clamp(uv, 0.001, 0.999)).rgb; }
// pluie : traits fins inclinés, une couche par profondeur
float pluie(vec2 p, float t, float dens, float vit, float lg){
  vec2 q = p*vec2(dens, dens*0.12); q.x += q.y*0.9*0.12; q.y += t*vit;
  vec2 id=floor(q), f=fract(q); float r=h1(id);
  float x=0.2+0.6*r; float on=step(0.55, h1(id+7.3));
  return on*smoothstep(0.06,0.0,abs(f.x-x))*smoothstep(0.0,lg,f.y)*smoothstep(1.0,1.0-lg*0.5,f.y);
}
// neige : flocons ronds qui tombent en se balançant
float neige(vec2 p, float t, float dens, float vit, float taille){
  vec2 q=p*dens; q.y+=t*vit; q.x+=sin(q.y*0.7+t*0.8)*0.35;
  vec2 id=floor(q), f=fract(q); vec2 c=vec2(h1(id), h1(id+3.7))*0.6+0.2;
  float on=step(0.45, h1(id+9.1));
  return on*smoothstep(taille, taille*0.2, length(f-c));
}
void main(){
  vec2 fr=gl_FragCoord.xy/uRes; fr.y=1.0-fr.y;
  float ra=uRes.x/uRes.y;
  vec2 taille = ra>uImg ? vec2(1.0, uImg/ra) : vec2(ra/uImg, 1.0);
  taille *= 0.94 - 0.03*(0.5+0.5*sin(uT*0.045));              // respiration lente de la « caméra »
  vec2 centre=clamp(uAncre, taille*0.5, 1.0-taille*0.5);
  vec2 uv=centre+(fr-0.5)*taille;
  // ---- le ciel avance (technique des deux phases fondues : mouvement continu, sans coupure)
  float ciel=smoothstep(uHorizon-0.005, uHorizon-0.09, uv.y);
  vec2 da=(uv-uAstre.xy)*vec2(uImg,1.0);
  float loinAstre=smoothstep(0.05, 0.16, length(da));
  float force=ciel*loinAstre*uFlux;
  vec2 dir=vec2(1.0, 0.08*sin(uv.x*3.0+uT*0.05)) * (0.55+0.45*(1.0-uv.y/uHorizon));
  dir += 0.35*vec2(fbm(uv*3.0+uT*0.02)-0.5, fbm(uv*3.0+9.0-uT*0.02)-0.5);
  float v=uT*0.035, ph0=fract(v), ph1=fract(v+0.5);
  vec3 a=lire(uv-dir*force*ph0*0.06), b=lire(uv-dir*force*ph1*0.06);
  vec3 col=mix(a, b, abs(ph0-0.5)*2.0);
  vec3 base=lire(uv);
  float lum=dot(base, vec3(0.3,0.59,0.11));
  // ---- étoiles qui scintillent (pixels fins et lumineux du ciel)
  if(uEtoiles>0.0){
    float tw=0.5+0.5*sin(uT*(2.0+3.0*h1(floor(uv*420.0)))+h1(floor(uv*420.0)+1.3)*6.28);
    col += col*uEtoiles*ciel*loinAstre*smoothstep(0.35,0.75,lum)*(tw-0.35)*1.3;
  }
  // ---- lumières de la ville : léger vacillement des points chauds
  if(uVille>0.0){
    float bande=smoothstep(uHorizon-0.06,uHorizon-0.01,uv.y)*smoothstep(uHorizon+0.14,uHorizon+0.05,uv.y);
    float chaud=smoothstep(0.05,0.25,base.r-base.b)*smoothstep(0.3,0.6,lum);
    float fl=0.5+0.5*sin(uT*(1.5+2.0*h1(floor(uv*300.0)))+h1(floor(uv*300.0)+4.0)*6.28);
    col *= 1.0 + uVille*bande*chaud*(fl-0.4)*0.6;
  }
  // ---- soleil / lune qui rayonnent
  if(uAstre.z>0.0){
    float d=length(da);
    col += vec3(1.0,0.92,0.75)*uAstre.z*(0.10+0.05*sin(uT*0.7))*exp(-d*7.0);
    col += vec3(1.0,0.95,0.85)*uAstre.z*0.06*(0.5+0.5*sin(uT*0.4+atan(da.y,da.x)*7.0))*exp(-d*3.5)*ciel;
  }
  // ---- brume qui glisse sur les collines
  if(uBrume>0.0){
    float bas=smoothstep(uHorizon-0.12, uHorizon+0.04, uv.y);
    float n=fbm(vec2(uv.x*2.5+uT*0.018, uv.y*9.0)) * fbm(vec2(uv.x*1.3-uT*0.011, uv.y*4.0+3.0));
    col=mix(col, vec3(0.86,0.89,0.95)*(1.0-0.55*uNuit), uBrume*bas*smoothstep(0.12,0.45,n)*0.55);
  }
  // ---- éclairs : double flash à intervalles irréguliers
  if(uOrage>0.0){
    float k=floor(uT/6.5), tt=uT-k*6.5-h1(vec2(k,1.0))*3.0;
    float flash = tt>0.0 ? exp(-tt*9.0) + 0.7*exp(-max(tt-0.18,0.0)*7.0)*step(0.18,tt) : 0.0;
    flash *= uOrage*(0.6+0.4*h1(vec2(k,2.0)));
    col += flash*(col*0.55 + vec3(0.55,0.5,0.8)*0.22*ciel + pow(lum,3.0)*vec3(0.9,0.85,1.0)*1.2);
  }
  // ---- nuit pour les images de jour (neige, brouillard la nuit)
  col = mix(col, col*vec3(0.42,0.46,0.62), uNuit);
  // ---- pluie et neige au premier plan (trois profondeurs)
  vec2 p=gl_FragCoord.xy/uRes.y; p.y=1.0-p.y;
  if(uPluie>0.0){
    float r=pluie(p,uT,70.0,2.6,0.6)*0.35 + pluie(p+3.1,uT,45.0,2.1,0.5)*0.5 + pluie(p+7.7,uT,28.0,1.6,0.45)*0.65;
    col = mix(col, vec3(0.82,0.88,1.0), clamp(r*uPluie,0.0,0.75)*0.55);
  }
  if(uNeige>0.0){
    float s=neige(p,uT,24.0,0.7,0.09)*0.55 + neige(p+2.3,uT,14.0,0.5,0.11)*0.8 + neige(p+5.9,uT,8.0,0.35,0.13);
    col = mix(col, vec3(1.0), clamp(s*uNeige,0.0,1.0)*0.85);
  }
  gl_FragColor=vec4(col,1.0);
}`;
  // réglages de chaque ciel (position du soleil ou de la lune dans l'image : x, y, intensité)
  const SCENES = {
    'soleil-jour': { flux: 0.7, astre: [0.10, 0.82, 0.8] },
    'nuages-soleil-jour': { flux: 1.0, astre: [0.84, 0.15, 1.0] },
    'soleil-nuit': { flux: 0.45, etoiles: 1, ville: 1, astre: [0.85, 0.11, 0.55] },
    'nuages-jour': { flux: 1.1 },
    'nuages-nuit': { flux: 0.9, etoiles: 0.7, ville: 1, astre: [0.82, 0.19, 0.4] },
    'pluie-jour': { flux: 0.55, pluie: 1, brume: 0.35 },
    'pluie-nuit': { flux: 0.55, pluie: 1, ville: 1, brume: 0.25 },
    neige: { flux: 0.45, neige: 1, ville: 0.6 },
    orage: { flux: 0.7, pluie: 1, orage: 1, ville: 1 },
    brouillard: { flux: 0.5, brume: 1, astre: [0.83, 0.66, 0.5] }
  };
  const images = new Map();
  const charger = url => images.get(url) || (images.set(url, new Promise((ok, ko) => { const im = new Image(); im.decoding = 'async'; im.onload = () => ok(im); im.onerror = ko; im.src = url; })), images.get(url));

  function monter(conteneur, { url, scene, nuit = false, ancre = [0.5, 0.5], intensite = 1 }) {
    if (!conteneur || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const canvas = document.createElement('canvas'); canvas.className = 'xm-scene'; canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
    const vs = sh(gl.VERTEX_SHADER, SOMMETS), fs = sh(gl.FRAGMENT_SHADER, FRAGMENTS); if (!vs || !fs) return null;
    const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(prog, n);
    const r = SCENES[scene] || {};
    let pret = false, image = 0, visible = true, debut = performance.now() - Math.random() * 20000, ratio = 2 / 3;
    charger(url).then(im => {
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
      ratio = im.naturalWidth / im.naturalHeight;
      gl.uniform1i(U('uTex'), 0); gl.uniform1f(U('uImg'), ratio); gl.uniform2f(U('uAncre'), r.astre && r.astre[2] > 0 ? 0.5 + (r.astre[0] - 0.5) * 0.5 : ancre[0], ancre[1]);   // le soleil ou la lune restent dans le cadre
      gl.uniform1f(U('uHorizon'), 0.835);
      gl.uniform1f(U('uFlux'), r.flux || 0); gl.uniform1f(U('uPluie'), (r.pluie || 0) * intensite); gl.uniform1f(U('uNeige'), (r.neige || 0) * intensite);
      gl.uniform1f(U('uOrage'), r.orage || 0); gl.uniform1f(U('uEtoiles'), r.etoiles || 0); gl.uniform1f(U('uBrume'), r.brume || 0);
      gl.uniform1f(U('uVille'), r.ville || 0); gl.uniform1f(U('uNuit'), nuit ? 1 : 0);
      const as = r.astre || [0, 0, 0]; gl.uniform3f(U('uAstre'), as[0], as[1], as[2]);
      pret = true; relancer();
      requestAnimationFrame(() => canvas.classList.add('ok'));
    }).catch(() => canvas.remove());
    conteneur.appendChild(canvas);
    const uRes = U('uRes'), uT = U('uT');
    const dessiner = maintenant => {
      image = 0; if (!visible || !pret || !canvas.isConnected) return;
      const b = canvas.getBoundingClientRect(), dpr = Math.min(1.5, devicePixelRatio || 1);
      const l = Math.max(2, Math.round(b.width * dpr)), h = Math.max(2, Math.round(b.height * dpr));
      if (canvas.width !== l || canvas.height !== h) { canvas.width = l; canvas.height = h; gl.viewport(0, 0, l, h); }
      gl.uniform2f(uRes, l, h); gl.uniform1f(uT, ((maintenant - debut) / 1000) % 3000);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      image = requestAnimationFrame(dessiner);
    };
    const relancer = () => { if (!image && visible && pret) image = requestAnimationFrame(dessiner); };
    new IntersectionObserver(e => { visible = e[0].isIntersecting && !document.hidden; relancer(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { visible = !document.hidden; relancer(); });
    return { canvas, arreter() { visible = false; cancelAnimationFrame(image); image = 0; gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); } };
  }
  window.RFMeteoScene = { monter, SCENES };
})();
