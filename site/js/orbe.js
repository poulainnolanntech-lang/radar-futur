/* Radar Futur — l'orbe vivante de l'assistant.
   Une sphère de verre dessinée en temps réel (WebGL) : un plasma de couleurs qui coule à l'intérieur,
   jamais deux fois pareil (bruit animé en 3D), avec reflet, liseré lumineux et halo.
   Elle respire au repos, s'éveille au survol, suit le pointeur, tourbillonne quand l'IA réfléchit.
   Sans WebGL (ou avec « réduire les animations »), le site garde l'orbe en image. */
(function () {
  'use strict';
  const SOMMETS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const FRAGMENTS = `
precision highp float;
uniform vec2 uRes; uniform float uT; uniform float uEveil; uniform float uReflexion; uniform vec2 uPointeur; uniform float uSombre; uniform float uPression;
// bruit simplexe 3D (Ashima Arts, licence MIT)
vec3 m289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;} vec4 m289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 perm(vec4 x){return m289(((x*34.0)+1.0)*x);} vec4 tis(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){ const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx); vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy; i=m289(i);
  vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx; vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y); vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0)); vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 nr=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3))); p0*=nr.x; p1*=nr.y; p2*=nr.z; p3*=nr.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3))); }
float fbm(vec3 p){ float f=0.0, a=0.6; for(int i=0;i<3;i++){ f+=a*snoise(p); p=p*1.9+vec3(1.7,9.2,3.1); a*=0.45; } return f; }
vec3 rotY(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z); }
vec3 rotX(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z); }
// palette de la marque : orange, rose, violet, turquoise
vec3 palette(float t){ t=fract(t);
  vec3 a=vec3(1.0,0.42,0.17), b=vec3(1.0,0.24,0.5), c=vec3(0.48,0.32,1.0), d=vec3(0.07,0.78,0.72);
  if(t<0.25) return mix(a,b,smoothstep(0.0,0.25,t)); if(t<0.5) return mix(b,c,smoothstep(0.25,0.5,t)); if(t<0.75) return mix(c,d,smoothstep(0.5,0.75,t)); return mix(d,a,smoothstep(0.75,1.0,t)); }
void main(){
  vec2 p=(gl_FragCoord.xy*2.0-uRes)/min(uRes.x,uRes.y);
  float t=uT;
  float R=0.74+0.018*sin(t*1.25)+0.012*sin(t*2.9+1.0)+0.05*uEveil+0.03*uReflexion*sin(t*6.0)-0.05*uPression;
  float r=length(p);
  vec4 sortie=vec4(0.0);
  // halo coloré autour de la sphère
  float ang=atan(p.y,p.x);
  vec3 cHalo=palette(ang/6.2831+t*0.05+0.3*uReflexion*t);
  float halo=exp(-max(r-R,0.0)*(7.5-2.5*uEveil-2.0*uReflexion))*(0.32+0.25*uEveil+0.35*uReflexion);
  halo*=smoothstep(R-0.02,R+0.01,r)*smoothstep(1.0,0.82,r);
  sortie+=vec4(cHalo*halo,halo);
  if(r<R+0.01){
    vec2 q=p/R; float z=sqrt(max(0.0,1.0-dot(q,q)));
    vec3 n=vec3(q,z);
    // la sphère tourne doucement, et penche vers le pointeur
    vec3 m=rotX(rotY(n,t*(0.18+0.5*uReflexion)+uPointeur.x*0.6),uPointeur.y*0.5+0.25*sin(t*0.3));
    float vitesse=0.12+0.18*uEveil+0.55*uReflexion;
    vec3 w=vec3(snoise(m*0.75+vec3(0.0,0.0,t*vitesse)),snoise(m*0.75+vec3(5.2,1.3,-t*vitesse)),snoise(m*0.75+vec3(2.1,7.7,t*vitesse*0.7)));
    float champ=fbm(m*0.85+w*0.9+vec3(0.0,t*vitesse*0.6,0.0));
    // rubans lumineux qui s'enroulent quand l'IA réfléchit
    float rubans=sin(atan(q.y,q.x)*2.0+t*4.0-length(q)*6.0+champ*3.0);
    vec3 couleur=palette(champ*0.55+t*0.035+w.x*0.18);
    vec3 couleur2=palette(champ*0.55+t*0.035+0.42+w.z*0.15);
    couleur=mix(couleur,couleur2,smoothstep(-0.45,0.55,w.y));
    // nappes de lumière douces (aucun grain)
    float nappe=smoothstep(-0.2,0.9,champ+0.35*w.z);
    couleur*=0.78+0.5*nappe;
    couleur=mix(couleur,vec3(1.0),0.12*nappe*nappe);
    couleur+=uReflexion*0.4*smoothstep(0.4,1.0,rubans)*palette(t*0.2+0.1);
    // profondeur : cœur lumineux, bords plus denses
    float coeur=pow(z,1.6);
    couleur=mix(couleur*0.72,couleur*1.08,coeur);
    // liseré de lumière (effet de verre)
    float fresnel=pow(1.0-z,2.6);
    couleur+=fresnel*mix(vec3(0.55,0.95,1.0),vec3(1.0,0.6,0.85),0.5+0.5*sin(ang+t*0.7))*(0.9+0.5*uEveil);
    // reflet principal qui suit le pointeur
    vec3 lum=normalize(vec3(-0.45+uPointeur.x*0.5,0.55+uPointeur.y*0.4,0.75));
    float spec=pow(max(dot(n,lum),0.0),38.0);
    couleur+=vec3(1.0)*spec*0.85;
    float reflet2=smoothstep(0.26,0.0,length(q-vec2(-0.38,0.46)))*0.35;
    couleur+=vec3(1.0)*reflet2*z;
    // petite onde quand on appuie
    couleur+=uPression*0.25*palette(t*0.5);
    float bord=smoothstep(R+0.008,R-0.012,r);
    sortie=vec4(couleur*bord,bord)+sortie*(1.0-bord);
  }
  gl_FragColor=sortie;
}`;

  function monter(conteneur, { taille = 1.6 } = {}) {
    if (!conteneur || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const canvas = document.createElement('canvas');
    canvas.className = 'orbe-vivante';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true, powerPreference: 'low-power' });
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
    const u = { res: U('uRes'), t: U('uT'), eveil: U('uEveil'), reflexion: U('uReflexion'), pointeur: U('uPointeur'), sombre: U('uSombre'), pression: U('uPression') };
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    conteneur.appendChild(canvas);
    conteneur.classList.add('orbe-gl');
    // état animé (valeurs lissées pour des transitions douces)
    const cible = { eveil: 0, reflexion: 0, px: 0, py: 0, pression: 0 }, actuel = { ...cible };
    let debut = performance.now() - Math.random() * 60000, image = 0, visible = true, dernier = 0;
    const dimension = () => {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      const l = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
      if (canvas.width !== l || canvas.height !== h) { canvas.width = l; canvas.height = h; gl.viewport(0, 0, l, h); }
    };
    const dessiner = maintenant => {
      image = 0;
      if (!visible) return;
      // 60 images par seconde au plus, 30 au repos sur petit appareil
      const ecart = maintenant - dernier;
      if (ecart < (actuel.reflexion > .1 || actuel.eveil > .1 ? 15 : 28)) { image = requestAnimationFrame(dessiner); return; }
      dernier = maintenant;
      for (const k in cible) actuel[k] += (cible[k] - actuel[k]) * (k === 'pression' ? .25 : .08);
      cible.pression *= .86;
      dimension();
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.t, (maintenant - debut) / 1000);
      gl.uniform1f(u.eveil, actuel.eveil); gl.uniform1f(u.reflexion, actuel.reflexion); gl.uniform1f(u.pression, actuel.pression);
      gl.uniform2f(u.pointeur, actuel.px, actuel.py);
      gl.uniform1f(u.sombre, document.documentElement.dataset.theme === 'sombre' ? 1 : 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      image = requestAnimationFrame(dessiner);
    };
    const relancer = () => { if (!image && visible) image = requestAnimationFrame(dessiner); };
    document.addEventListener('visibilitychange', () => { visible = !document.hidden && document.contains(canvas); relancer(); });
    new IntersectionObserver(e => { visible = e[0].isIntersecting && !document.hidden; relancer(); }).observe(canvas);
    relancer();
    return {
      eveil(v) { cible.eveil = v ? 1 : 0; relancer(); },
      reflexion(v) { cible.reflexion = v ? 1 : 0; relancer(); },
      pointeur(x, y) { cible.px = Math.max(-1, Math.min(1, x)); cible.py = Math.max(-1, Math.min(1, y)); },
      pression() { cible.pression = 1; relancer(); },
      canvas
    };
  }
  window.RFOrbe = { monter };
})();
