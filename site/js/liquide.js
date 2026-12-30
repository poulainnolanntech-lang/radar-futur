// Radar Futur : l'eau de l'IA. Une seule goutte de lumière, dessinée par la carte graphique, qui s'étire, tape, éclabousse et se reforme.
// Tout tient dans une image par rafraîchissement : aucune mise en page, aucun flou CSS. Sans WebGL, app.js garde l'ancien effet.
(() => {
  const N = 12, VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;
uniform vec2 R;uniform float D,T,C,K,E,F;uniform vec4 B;uniform vec3 G[${N}];uniform vec3 O;uniform vec3 c1,c2,c3,c4,S;
float boite(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float fond(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float champ(vec2 p){
  float d=boite(p-B.xy,B.zw,C);
  for(int i=0;i<${N};i++){vec3 g=G[i];if(g.z>.5)d=fond(d,length(p-g.xy)-g.z,K);}
  return d;}
vec3 plasma(vec2 u){
  float t=T*1.9;
  u+=.55*vec2(sin(u.y*1.9+t),cos(u.x*1.7-t*.9));
  u+=.35*vec2(sin(u.y*3.1-t*1.3),cos(u.x*3.3+t));
  float a=.5+.5*sin(u.x*1.5+u.y*.7+t),b=.5+.5*sin(u.y*1.8-u.x*.6-t*.8),c=.5+.5*sin((u.x+u.y)*1.2+t*1.4);
  vec3 k=mix(mix(c1,c2,a),mix(c3,c4,c),b);
  float veine=pow(1.-abs(sin(u.x*2.2+u.y*1.4+t*1.1)),7.);
  return k*(.42+.62*c)+veine*vec3(.75,.85,1.)*.8;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/D;
  float d=champ(p);
  if(d>70.){gl_FragColor=vec4(0.);return;}
  vec2 e=vec2(1.2,0.);
  vec2 n=normalize(vec2(champ(p+e.xy)-champ(p-e.xy),champ(p+e.yx)-champ(p-e.yx))+1e-5);
  float dans=smoothstep(.7,-.7,d),prof=clamp(-d/16.,0.,1.),bord=1.-prof;
  // l'intérieur se voit à travers un bord de verre : il se courbe près du contour
  vec2 u=(p-B.xy)/46.-n*bord*bord*1.1;
  vec3 lum=plasma(u);
  vec3 col=mix(lum,S,F);
  // le cœur : la lumière se rassemble dans l'icône pendant que la goutte devient fenêtre
  float o=length(p-O.xy)-O.z;
  vec3 coeur=plasma((p-O.xy)/18.)*(1.15-.5*smoothstep(-O.z,0.,o))+.35*exp(-length(p-O.xy+vec2(O.z*.35))/(O.z*.35));
  col=mix(col,coeur,smoothstep(.8,-.8,o)*F);
  float eclat=pow(max(dot(n,normalize(vec2(-.55,-.83))),0.),3.),contre=pow(max(dot(n,normalize(vec2(.6,.8))),0.),4.);
  float lisere=exp(-abs(d+1.1)/1.15);
  col+=bord*bord*bord*(.95*eclat+.4*contre)*vec3(1.)*(1.-F*.55)+lisere*mix(vec3(.9,.95,1.),c2,.35)*(.75-F*.35);
  float halo=exp(-max(d,0.)/(7.+15.*E))*(1.-dans)*(.18+.62*E);
  vec3 lh=mix(c2,c1,.5+.5*sin(p.x*.03+T*2.));
  gl_FragColor=vec4(col*dans+lh*halo,dans+halo*.55);}`;
  let toile = null, gl = null, prog = null, u = {}, mort = false, enCours = 0;
  function preparer() {
    if (toile || mort) return !mort;
    try {
      toile = document.createElement('canvas'); toile.className = 'eau-ia'; toile.setAttribute('aria-hidden', 'true'); toile.hidden = true;
      gl = toile.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!gl) throw 0;
      const s = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      prog = gl.createProgram(); gl.attachShader(prog, s(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, s(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw 0;
      gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['R', 'D', 'T', 'C', 'K', 'E', 'F', 'B', 'G', 'O', 'c1', 'c2', 'c3', 'c4', 'S']) u[n] = gl.getUniformLocation(prog, n);
      toile.addEventListener('webglcontextlost', () => { mort = true; toile.remove(); toile = null; });
      document.body.appendChild(toile); taille(); gl.viewport(0, 0, toile.width, toile.height); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();   // premier dessin à vide : la carte graphique est prête avant le premier usage
      return true;
    } catch (e) { mort = true; toile?.remove(); toile = null; if (e?.message) console.warn('eau IA', e.message); return false; }
  }
  let finesse = 1.5;
  function taille() { const D = Math.min(devicePixelRatio || 1, finesse), l = Math.round(innerWidth * D), h = Math.round(innerHeight * D); if (toile.width !== l || toile.height !== h) { toile.width = l; toile.height = h; } return D; }
  const doux = x => x * x * (3 - 2 * x), mel = (a, b, k) => a + (b - a) * k, borne = x => Math.max(0, Math.min(1, x)), pas = (a, b, t) => borne((t - a) / (b - a));
  // ressort amorti : 0 → 1 avec un léger dépassement
  const ressort = (k, a = 5.2, w = 8.2) => k >= 1 ? 1 : 1 - Math.exp(-a * k) * (Math.cos(w * k) + a / w * Math.sin(w * k)) * (1 - k * k * k);
  const couleur = n => { const v = getComputedStyle(document.documentElement).getPropertyValue(n).match(/[\d.]+/g)?.slice(0, 3).map(x => x / 255); return v?.length === 3 ? v : [.5, .4, 1]; };
  const surface = () => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#111'; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x / 255); };
  /* scene(ms) → { x, y, a, b, r, g: [[x,y,r]…], k, e, f, o: [x,y,r] } en pixels ; duree en ms */
  function jouer(scene, duree, { quand = [], fin } = {}) {
    if (!preparer()) return false;
    const moi = ++enCours, D = taille(); toile.hidden = false; gl.viewport(0, 0, toile.width, toile.height); gl.useProgram(prog);
    gl.uniform2f(u.R, toile.width, toile.height); gl.uniform1f(u.D, D);
    gl.uniform3fv(u.c1, couleur('--c-rose')); gl.uniform3fv(u.c2, couleur('--c-violet')); gl.uniform3fv(u.c3, couleur('--c-cyan')); gl.uniform3fv(u.c4, couleur('--c-orange')); gl.uniform3fv(u.S, surface());
    const g = new Float32Array(N * 3), suite = [...quand].sort((x, y) => x[0] - y[0]); let t0 = 0, avant = 0, lentes = 0, n = 0;
    const image = t => {
      if (moi !== enCours || !toile) return;
      if (!t0) t0 = t; const ms = t - t0; if (avant && t - avant > 22) lentes++; avant = t; n++;
      while (suite.length && ms >= suite[0][0]) suite.shift()[1]();
      if (ms >= duree) { fin?.(); requestAnimationFrame(() => { if (moi === enCours && toile) toile.hidden = true; }); if (lentes > n * .3 && finesse > 1) finesse = 1; return; }
      const s = scene(ms); g.fill(0); (s.g || []).slice(0, N).forEach((q, i) => g.set(q, i * 3));
      gl.uniform4f(u.B, s.x, s.y, s.a, s.b); gl.uniform1f(u.C, Math.min(s.r, s.a, s.b)); gl.uniform3fv(u.G, g); gl.uniform1f(u.K, s.k ?? 26); gl.uniform1f(u.E, s.e ?? .5); gl.uniform1f(u.F, s.f ?? 0); gl.uniform3f(u.O, ...(s.o || [s.x, s.y, 1])); gl.uniform1f(u.T, ms / 1000 + 3);
      gl.drawArrays(gl.TRIANGLES, 0, 3); requestAnimationFrame(image);
    };
    requestAnimationFrame(image); return true;
  }
  /* Le chat se rassemble en goutte, file vers la barre du site, y tape, éclabousse, puis se reforme en petite fenêtre. */
  function envol(d, m, barre, { choc, fin }) {
    const plafond = barre.getBoundingClientRect().bottom + 2, R = 30, cx = innerWidth / 2, dx = d.left + d.width / 2 - cx, A = 170, V = 165, S = 120, F = 470, tape = A + V, duree = A + V + S + F;
    const y0 = Math.min(innerHeight - 90, d.top + d.height * .55) + 16, large = Math.min(innerWidth / 2 - 12, m.l / 2 + 34), hy = k => mel(y0, plafond + R, Math.pow(k, 2.3));
    const eclats = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (.06 + .88 * (i + .5) / 9), v = 90 + (i * 53 % 70); return { x: Math.cos(a) * v * 1.35, y: Math.abs(Math.sin(a)) * v * .62 + 12, r: 4 + i * 5 % 7, d: i * 7 % 40 }; });
    return jouer(ms => {
      if (ms < A) { const k = doux(ms / A), s = Math.sin(k * Math.PI); return { x: cx + dx * (1 - k), y: mel(d.top + d.height / 2, y0, k), a: mel(d.width / 2, R * 1.14, k), b: mel(d.height / 2, R * .88, k) - 3 * s, r: mel(26, R, k), k: 20, e: .25 + .6 * k, f: 1 - pas(.05, .55, k), o: [cx, mel(d.top + 30, y0, k), mel(17, 20, k)] }; }
      if (ms < tape) { const k = (ms - A) / V, v = Math.min(1, k * 1.7), y = hy(k), g = [];
        for (let i = 1; i < 8; i++) { const q = Math.max(0, k - i * .075), yy = hy(q); if (k > i * .05) g.push([cx + Math.sin(i * 2.1 + ms * .02) * 3.2 * v, yy + i * 3.4 * v, Math.max(0, R * (.72 - i * .085))]); }
        return { x: cx, y, a: R * (1 - .3 * v), b: R * (1 + .62 * v), r: R, g, k: 30, e: 1 }; }
      const t = ms - tape, y1 = m.y + m.h / 2, g = [];
      // les éclaboussures partent en éventail puis reviennent se fondre dans la fenêtre
      for (const q of eclats) { const k = pas(q.d, 430 + q.d, t); if (k > 0 && k < 1) { const s = 1 - Math.pow(1 - Math.min(1, k * 1.9), 2.4), r = doux(pas(.42, 1, k)); g.push([cx + q.x * s * (1 - r * .55), mel(plafond + 4 + q.y * s, y1, r), q.r * (1 - .35 * r) * Math.min(1, k * 7)]); } }
      if (t < S) { const k = t / S, e = 1 - Math.pow(1 - k, 2.8), b = mel(R * 1.55, 9, Math.min(1, e * 1.06)); return { x: cx, y: plafond + b - 3 * (1 - e), a: mel(R * .72, large, e), b, r: mel(R * .72, 9, e), g, k: 34, e: 1.25 - .3 * k, o: [cx, plafond + b, 18] }; }
      const k = (t - S) / F, v = ressort(k, 4.8, 7.4), h = ressort(borne(k * 1.02), 5.6, 9.5), bas = doux(borne(k * 1.9)), c = doux(pas(.04, .62, k));
      return { x: cx, y: mel(plafond + 9, y1, bas), a: mel(large, m.l / 2, v), b: mel(9, m.h / 2, h), r: mel(9, 27, borne(k * 2)), g, k: 30 * (1 - k) + 6, e: .95 * (1 - doux(k)) + .12, f: doux(pas(.12, .72, k)), o: [mel(cx, m.x + 28, c), mel(plafond + 9, y1, bas), mel(19, 17, c)] };
    }, duree, { quand: [[tape - 6, choc]], fin });
  }
  /* La petite fenêtre se laisse tomber et s'ouvre en chat. */
  function chute(m, d, { fin }) {
    const R = 29, cx = innerWidth / 2, mx = m.left + m.width / 2, my = m.top + m.height / 2, A = 130, V = 140, F = 380, yb = d.top + Math.min(d.height * .35, 120), hy = k => mel(my + 4, yb, Math.pow(k, 1.9));
    return jouer(ms => {
      if (ms < A) { const k = doux(ms / A); return { x: mel(mx, cx, k), y: my + 4 * k, a: mel(m.width / 2, R, k), b: mel(m.height / 2, R, k), r: 27, k: 20, e: .2 + .7 * k, f: 1 - pas(0, .8, k), o: [mel(m.left + 28, cx, k), my + 4 * k, mel(17, 20, k)] }; }
      if (ms < A + V) { const k = (ms - A) / V, v = Math.min(1, k * 1.8), g = []; for (let i = 1; i < 7; i++) if (k > i * .06) g.push([cx + Math.sin(i * 2 + ms * .02) * 3 * v, hy(Math.max(0, k - i * .08)) - i * 3 * v, R * (.7 - i * .09)]); return { x: cx, y: hy(k), a: R * (1 - .28 * v), b: R * (1 + .6 * v), r: R, g, k: 30, e: 1 }; }
      const k = (ms - A - V) / F, v = ressort(k, 5.6, 6.4), h = ressort(borne(k * 1.05), 6, 6.8);
      return { x: mel(cx, d.left + d.width / 2, doux(borne(k * 1.6))), y: mel(yb, d.top + d.height / 2, h), a: mel(R * .8, d.width / 2, v), b: mel(R * 1.3, d.height / 2, h), r: mel(R, 26, borne(k * 2)), e: .95 * (1 - doux(k)) + .1, f: doux(pas(.1, .7, k)), k: 20, o: [mel(cx, d.left + 33, doux(borne(k * 1.4))), mel(yb, d.top + 33, doux(borne(k * 1.4))), mel(18, 16, k)] };
    }, A + V + F, { fin });
  }
  window.RFEau = { preparer, envol, chute, jouer, toile: () => toile };
})();
