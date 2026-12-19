/* Radar Futur — l'orbe de l'assistant, animé.
   C'est l'orbe d'origine (images-site/orbe-ia-grande.webp) qui prend vie en temps réel (WebGL, très léger) :
   ses rubans de lumière ondulent et coulent à l'intérieur du verre, les couleurs scintillent doucement,
   le reflet suit le pointeur, un halo aux couleurs de l'orbe respire autour.
   Au clic : une onde se propage dans le verre. Quand l'IA réfléchit : les rubans s'accélèrent et pulsent.
   Le liseré et le grand reflet restent fixes : on garde l'objet tel qu'il a été dessiné.
   Sans WebGL, ou avec « réduire les animations », le site garde l'image fixe. */
(function () {
  'use strict';
  const IMAGE = 'images-site/orbe-ia-grande.webp';
  const SOMMETS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const FRAGMENTS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex; uniform vec2 uRes; uniform float uT; uniform float uEveil; uniform float uReflexion; uniform float uPression;
uniform vec2 uPointeur; uniform vec3 uOnde; uniform float uPhase; uniform float uTeinte;
const float RAYON = 0.74;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
vec3 teinte(vec3 c, float a){   // rotation de teinte (garde la luminosite)
  const vec3 k=vec3(0.57735); float co=cos(a);
  return c*co + cross(k,c)*sin(a) + k*dot(k,c)*(1.0-co);
}
vec4 lire(vec2 q){ return texture2D(uTex, vec2(q.x, -q.y)*0.486 + 0.5); }
vec4 flou(vec2 q){ return texture2D(uTex, vec2(q.x, -q.y)*0.486 + 0.5, 5.0); }
void main(){
  vec2 p=(gl_FragCoord.xy*2.0-uRes)/min(uRes.x,uRes.y);
  float t=uT;
  float R=RAYON*(1.0 + 0.012*sin(t*1.15) + 0.045*uEveil + 0.07*uPression + 0.025*uReflexion*sin(t*4.0));
  float r=length(p);
  // silhouette légèrement liquide : le bord ondule très doucement, comme une goutte
  float angle=atan(p.y,p.x);
  R*=1.0 + 0.006*sin(3.0*angle + t*1.3) + 0.004*sin(5.0*angle - t*0.9);
  vec2 q=p/R; float d=length(q);
  float pixel=2.0/(min(uRes.x,uRes.y)*R);   // taille d'un pixel : bord lissé sans marches
  vec4 sortie=vec4(0.0);
  // halo : la couleur du bord de l'orbe, qui tourne lentement et respire
  if(d>0.9){
    float ang=atan(q.y,q.x) + t*0.12 + (uPhase-t)*0.6;
    vec3 cBord=flou(vec2(cos(ang),sin(ang))*0.82).rgb*1.6;
    float force=(0.30 + 0.55*uEveil + 0.6*uReflexion*(0.75+0.25*sin(t*5.0)) + 0.05*sin(t*1.7))*(1.0+1.5*uPression);
    float halo=exp(-max(r-R,0.0)*(9.0-3.0*uEveil-3.0*uReflexion))*force*smoothstep(0.97,1.02,d)*smoothstep(1.0,0.8,r);
    sortie=vec4(cBord*halo*1.4, halo);
  }
  if(d<1.0+pixel){
    float z=sqrt(max(0.0,1.0-d*d));
    // seul l'interieur bouge : le liseré et le grand reflet (en haut a gauche) restent nets
    float interieur=smoothstep(0.97,0.70,d)*smoothstep(0.10,0.36,length(q-vec2(-0.36,0.60)));
    float tv=uPhase;
    vec2 dq;
    dq.y = 0.050*sin(q.x*3.1 - tv*0.9) + 0.022*sin(q.x*6.3 + tv*1.3 + q.y*2.5);
    dq.x = 0.028*sin(q.y*4.2 + tv*0.7) + 0.012*sin(q.y*9.0 - tv*1.6);
    vec2 q2 = rot((0.05*sin(t*0.37) + 0.12*uEveil*sin(tv*0.5) + 0.9*uReflexion*sin(tv*0.35))*(1.0-d)) * q;
    q2 += dq*interieur*(1.0 + 0.5*uReflexion);
    // onde du clic
    float age=uOnde.z;
    float onde=0.0;
    if(age<2.0){
      vec2 dir=q-uOnde.xy; float dist=length(dir);
      onde=sin(dist*12.0-age*6.0)*exp(-age*1.4)*exp(-abs(dist-age*0.75)*3.5);
      q2 += normalize(dir+1e-4)*onde*0.04*smoothstep(1.0,0.85,d);
    }
    vec4 c=lire(q2);
    vec3 col=c.rgb;
    // scintillement des couleurs (leger), plus marque quand l'IA reflechit
    col=teinte(col, (0.22*sin(t*0.31) + 0.10*sin(t*0.83+q.x*2.0) + 0.45*uEveil*sin(tv*0.6+q.y*1.5) + uTeinte)*interieur);
    float lum=dot(col,vec3(0.30,0.59,0.11));
    float vague=0.5+0.5*sin(q.x*4.0 - tv*2.2 + q.y*1.5);
    col += col*smoothstep(0.30,0.85,lum)*(0.10 + 0.30*uEveil + 0.45*uReflexion)*vague*interieur;
    col *= 1.0 + 0.10*uEveil;
    col += col*abs(onde)*0.35;
    // reflets d'eau qui glissent dans le verre (caustiques)
    float caustique=pow(0.5+0.5*sin(q.x*6.5 + t*0.9 + 1.6*sin(q.y*4.5 - t*0.7)), 8.0)*pow(0.5+0.5*sin(q.y*5.5 - t*0.6 + 1.2*sin(q.x*3.5 + t*0.5)), 4.0);
    col += vec3(0.9,0.95,1.0)*caustique*0.16*interieur*z;
    // reflet qui suit le pointeur
    vec3 n=vec3(q,z);
    vec3 L=normalize(vec3(-0.35+uPointeur.x*0.5, 0.45+uPointeur.y*0.45, 0.85));
    col += vec3(1.0)*pow(max(dot(n,L),0.0),26.0)*0.14*uEveil*c.a;   // reflet doux, seulement quand on survole l'orbe
    col += uPression*(0.35*col + 0.12*vec3(1.0,0.9,1.0)*interieur);
    float bord=1.0-smoothstep(1.0-pixel*1.5, 1.0+pixel*0.5, d);
    vec4 orbe=vec4(col*bord, bord);   // bord lissé au pixel près
    sortie = orbe + sortie*(1.0-orbe.a);
  }
  gl_FragColor=sortie;
}`;

  // une seule image pour toutes les orbes, redimensionnée en 512 px (puissance de 2 : lissage parfait en petit)
  let source = null;
  const chargerImage = () => source || (source = new Promise((ok, ko) => {
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(im, 0, 0, 512, 512); ok(c); };
    im.onerror = ko; im.src = IMAGE;
  }));

  function monter(conteneur) {
    if (!conteneur || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const canvas = document.createElement('canvas');
    canvas.className = 'orbe-vivante';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = shader(gl.VERTEX_SHADER, SOMMETS), fs = shader(gl.FRAGMENT_SHADER, FRAGMENTS);
    if (!vs || !fs) return null;
    const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(prog, n);
    const u = { teinte: U('uTeinte'), phase: U('uPhase'), res: U('uRes'), t: U('uT'), eveil: U('uEveil'), reflexion: U('uReflexion'), pression: U('uPression'), pointeur: U('uPointeur'), onde: U('uOnde'), tex: U('uTex') };
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let pret = false;
    chargerImage().then(img => {
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(u.tex, 0);
      pret = true;
      conteneur.classList.add('orbe-gl');
      relancer();
    }).catch(() => canvas.remove());
    conteneur.appendChild(canvas);
    const cible = { eveil: 0, reflexion: 0, px: 0, py: 0, pression: 0 }, actuel = { ...cible };
    const onde = { x: 0, y: 0, debut: -10 };
    let teinteIA = 0, phase = Math.random() * 60, debut = performance.now() - Math.random() * 60, image = 0, visible = true, precedent = performance.now();
    // taille mesurée seulement quand elle change (avant : à chaque image, ce qui forçait le navigateur à tout recalculer)
    let taille = null;
    new ResizeObserver(e => { const b = e[0].contentRect; taille = [b.width, b.height]; }).observe(canvas);
    const dimension = calme => {
      if (!taille) { const r = canvas.getBoundingClientRect(); taille = [r.width, r.height]; }
      const dpr = Math.min(calme ? 1.25 : 2, devicePixelRatio || 1);
      const l = Math.max(2, Math.round(taille[0] * dpr)), h = Math.max(2, Math.round(taille[1] * dpr));
      if (canvas.width !== l || canvas.height !== h) { canvas.width = l; canvas.height = h; gl.viewport(0, 0, l, h); }
    };
    let dernierDessin = 0;
    const dessiner = maintenant => {
      image = 0;
      if (!visible || !pret) return;
      // au repos, l'orbe ondule doucement à 20 images/s seulement : elle ne coûte presque rien ;
      // dès qu'on la survole, qu'on la touche ou que l'IA réfléchit, elle repasse à pleine fluidité
      const calme = actuel.eveil < 0.02 && actuel.reflexion < 0.02 && actuel.pression < 0.02 && cible.eveil === 0 && cible.reflexion === 0 && cible.pression < 0.02;
      if (calme && maintenant - dernierDessin < 48) { image = requestAnimationFrame(dessiner); return; }
      dernierDessin = maintenant;
      // lissage independant de la frequence de l'ecran (60, 90, 120 Hz)
      const dt = Math.min(0.1, (maintenant - precedent) / 1000); precedent = maintenant;
      const k = 1 - Math.exp(-dt * 3.2), kp = 1 - Math.exp(-dt * 6);
      for (const c in cible) actuel[c] += (cible[c] - actuel[c]) * (c === 'pression' ? kp : k);
      cible.pression *= Math.exp(-dt * 2.2);
      dimension(calme);
      gl.uniform2f(u.res, canvas.width, canvas.height);
      // temps gardé petit (précision du GPU) et phase intégrée : l'animation accélère en douceur, sans saut
      phase += dt * (1 + 1.1 * actuel.eveil + 2.4 * actuel.reflexion + 1.5 * actuel.pression);
      if (phase > 3600) phase -= 3600;
      gl.uniform1f(u.t, ((maintenant - debut) / 1000) % 3600);
      gl.uniform1f(u.phase, phase);
      teinteIA = (teinteIA + dt * 1.4 * actuel.reflexion) % 6.2832;   // les couleurs tournent quand l'IA réfléchit
      gl.uniform1f(u.teinte, Math.sin(teinteIA) * 0.9 * Math.min(1, actuel.reflexion * 3));
      gl.uniform1f(u.eveil, actuel.eveil); gl.uniform1f(u.reflexion, actuel.reflexion); gl.uniform1f(u.pression, actuel.pression);
      gl.uniform2f(u.pointeur, actuel.px, actuel.py);
      gl.uniform3f(u.onde, onde.x, onde.y, (maintenant - onde.debut) / 1000);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      image = requestAnimationFrame(dessiner);
    };
    const relancer = () => { if (!image && visible && pret) { precedent = performance.now(); image = requestAnimationFrame(dessiner); } };
    document.addEventListener('visibilitychange', () => { visible = !document.hidden && document.contains(canvas); relancer(); });
    new IntersectionObserver(e => { visible = e[0].isIntersecting && !document.hidden; relancer(); }).observe(canvas);
    return {
      eveil(v) { cible.eveil = v ? 1 : 0; relancer(); },
      reflexion(v) { cible.reflexion = v ? 1 : 0; relancer(); },
      pointeur(x, y) { cible.px = Math.max(-1, Math.min(1, x)); cible.py = Math.max(-1, Math.min(1, y)); },
      // onde : depuis le point touché (coordonnées écran), sinon depuis le centre
      pression(ev) {
        cible.pression = 1;
        const r = canvas.getBoundingClientRect(), m = Math.min(r.width, r.height) / 2 * 0.74;
        onde.x = ev && ev.clientX != null ? Math.max(-0.9, Math.min(0.9, (ev.clientX - r.left - r.width / 2) / m)) : 0;
        onde.y = ev && ev.clientY != null ? Math.max(-0.9, Math.min(0.9, -(ev.clientY - r.top - r.height / 2) / m)) : 0;
        onde.debut = performance.now(); relancer();
      },
      canvas
    };
  }
  window.RFOrbe = { monter };
})();
