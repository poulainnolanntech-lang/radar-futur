// Radar Futur : l'eau de l'IA. L'orbe devient goutte, la goutte devient fenêtre, et la fenêtre repart en goutte.
// Dessinée par la carte graphique dans un fil à part : elle reste fluide même si la page travaille au même moment.
// Chaque grandeur (place, largeur, hauteur, lumière…) suit UNE courbe continue du début à la fin : aucune étape ne se voit, rien ne saute.
// Ce fichier sert deux fois : dans la page (il prépare la toile et donne les ordres) et dans le fil à part (il dessine).
const RFMoteurEau = (() => {
  const N = 18, VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;
uniform vec2 R;uniform float D,T,C,K,F,M,E,W,H,Z,Rm,V;uniform vec4 B,L,P;uniform vec3 G[${N}];uniform vec3 O,S;uniform sampler2D t1,t2;
// distance et direction du bord, calculées ensemble (une seule lecture par point au lieu de cinq)
vec3 boite(vec2 p,vec2 b,float r){vec2 s=vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.),q=abs(p)-b+r,m=max(q,0.);float g=max(q.x,q.y),l=length(m);
  return g>0.?vec3(l-r,s*m/max(l,1e-4)):vec3(g-r,s*(q.x>q.y?vec2(1.,0.):vec2(0.,1.)));}
vec3 fond(vec3 a,vec3 b,float k){float h=max(k-abs(a.x-b.x),0.)/k,m=h*h*k*.25,n=.5*h;return a.x<b.x?vec3(a.x-m,mix(a.yz,b.yz,n)):vec3(b.x-m,mix(b.yz,a.yz,n));}
vec3 champ(vec2 p){
  vec3 d=boite(p-B.xy,B.zw,C);
  if(L.w>.3)d=fond(d,boite(p-L.xy,L.zw,L.w),K);
  for(int i=0;i<${N};i++){vec3 g=G[i];if(g.z>.35){vec2 q=p-g.xy;float l=length(q);d=fond(d,vec3(l-g.z,q/max(l,1e-3)),K);}}
  return d;}
vec3 nette(vec2 q){return texture2D(t1,q*.486+.5).rgb;}
vec3 floue(vec2 q){return texture2D(t1,q*.486+.5,4.5).rgb*1.55;}
vec3 soie(vec2 p){
  // bleu, violet, rose, orange : toujours dans cet ordre, les teintes ne se salissent jamais entre elles
  float h=.5+.5*sin(p.x*.0165+p.y*.021+T*2.4+1.3*sin(p.y*.026-T*1.5));
  vec3 c=h<.38?mix(vec3(.05,.48,1.),vec3(.44,.16,1.),h/.38):h<.74?mix(vec3(.44,.16,1.),vec3(1.,.16,.62),(h-.38)/.36):mix(vec3(1.,.16,.62),vec3(1.,.40,.42),(h-.74)/.26);
  float v=1.-abs(sin(p.y*.085+1.5*sin(p.x*.031+T*2.2)-T*1.7));v*=v;v*=v;
  return c*(.80+.16*sin(p.y*.05-p.x*.03+T*4.))+v*mix(c,vec3(.85,.93,1.),.55)*.55;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/D;
  vec2 w=W*vec2(sin(p.y*.072+T*10.)+.5*sin(p.y*.131-T*13.),sin(p.x*.067-T*9.)+.5*sin(p.x*.118+T*12.));
  vec3 c=champ(p+w);float d=c.x;
  if(d>70.){gl_FragColor=vec4(0.);return;}
  vec2 n=normalize(c.yz+1e-5);
  float dans=clamp(.5-d*D*.8,0.,1.);
  vec4 s=vec4(0.);
  if(dans<1.){
    // dehors : la lueur de l'orbe, et l'ombre portée quand c'est une fenêtre
    float hal=E*exp(-max(d,0.)/(5.+12.*E));vec3 so=boite(p-B.xy-vec2(0.,13.),max(B.zw-9.,vec2(1.)),max(min(C,min(B.z,B.w))-9.,1.));
    float om=H*.44*exp(-pow(max(so.x+7.,0.)/21.,2.));
    s=vec4(floue(normalize(p-P.xy+1e-3)*.8)*hal,max(hal*.42,om));
  }
  if(dans>0.){
    float ep=min(26.,min(B.z,B.w)+2.),bord=1.-clamp(-d/ep,0.,1.),b3=bord*bord*bord;
    // l'intérieur : les rubans de lumière de l'orbe, courbés par le bord de verre, qui coulent avec la goutte
    vec2 q=(p-P.xy)/P.zw;q-=n*b3*.2;float ti=1.-smoothstep(.55,1.,length(q));
    q+=ti*vec2(.03*sin(q.y*4.2+T*2.6),.058*sin(q.x*3.1-T*3.4)+.022*sin(q.x*6.5+T*4.3));
    float r=length(q);vec3 fl=floue(q/max(r,1.)*.66),ma=mix(fl,soie(p),.85),lum=mix(nette(q),ma,max(smoothstep(mix(.88,.50,V),1.12,r),.5*smoothstep(1.7,4.5,P.z/max(P.w,1.))));
    // la lumière se retire vers l'icône et laisse la matière de la fenêtre derrière elle (ou l'inverse)
    vec2 v=p-O.xy;float dO=length(v),ro=mix(Rm+26.,O.z,F),dou=mix(26.,.55,F),av=F*(1.-F)*4.;
    float onde=av*(5.*sin(atan(v.y,v.x)*4.+T*7.)+3.*sin(atan(v.y,v.x)*7.-T*9.)),li=smoothstep(dou,-dou,dO-ro-onde);
    float ico=M*clamp(.5-(dO-O.z)*D*.8,0.,1.);vec4 im=texture2D(t2,v/O.z*.5+.5);
    vec3 surf=S+fl*exp(-abs(dO-ro-onde)/(5.+15.*(1.-F)))*av*.75;
    vec3 col=mix(surf,mix(lum,mix(S,im.rgb/max(im.a,.01),im.a),ico),max(li,ico));
    // le verre : deux éclats, une arête claire, un liseré de couleur
    float vie=1.-F,e1=pow(max(dot(n,vec2(-.55,-.835)),0.),3.),e2=pow(max(dot(n,vec2(.6,.8)),0.),4.);
    col+=b3*(.62*e1+.30*e2)*vie+exp(-abs(d+1.)/.95)*(mix(vec3(.92,.96,1.),fl,.45)*(.16+.56*vie)*(.45+.55*e1+.35*e2));
    s=vec4(col,1.)*dans+s*(1.-dans);
  }
  s.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)/255.*s.a;
  gl_FragColor=clamp(s,0.,1.)*Z;}`;
  const mel = (a, b, k) => a + (b - a) * k, borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), doux = x => { x = borne(x); return x * x * x * (x * (6 * x - 15) + 10); };
  /* une courbe qui passe par tous ses points sans jamais casser sa vitesse : [temps, valeur, pente voulue] */
  function piste(...k) {
    const n = k.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d[i] = (k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]);
    for (let i = 0; i < n; i++) m[i] = k[i][2] ?? (!i || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
    return t => {
      if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1];
      let i = 0; while (t > k[i + 1][0]) i++;
      const h = k[i + 1][0] - k[i][0], x = (t - k[i][0]) / h, x2 = x * x, x3 = x2 * x;
      return (2 * x3 - 3 * x2 + 1) * k[i][1] + (x3 - 2 * x2 + x) * h * m[i] + (3 * x2 - 2 * x3) * k[i + 1][1] + (x3 - x2) * h * m[i + 1];
    };
  }
  const RG = 31;   // rayon de la goutte
  /* la traînée : la goutte étire derrière elle son propre passé, qui la rattrape en douceur */
  function trainee(x, y, r, t0, t1, fin, nb = 7, ecart = 14.5) {
    const lag = piste([t0, 0], [mel(t0, t1, .55), 1], [t1 + 20, .7], [fin, 0]), vie = piste([t0, 0], [t0 + 90, 1], [t1 + 10, .9], [fin, 0]);
    const f = t => { const g = [], v = vie(t), l = lag(t); if (v > .01) for (let i = 1; i <= nb; i++) { const q = t - l * ecart * i * (1 - .055 * i); g.push([x(q) + Math.sin(i * 2.1 + t * .017) * 2.6 * v, y(q), r * (.93 - .115 * i) * v]); } return g; }; f.vie = vie; return f;
  }
  /* les éclaboussures : lancées par le choc, freinées par l'air, puis rappelées par la goutte */
  function eclats(cx, cy, sens, t0, cible, nb, force, retour = 380) {
    const p = Array.from({ length: nb }, (_, i) => { const a = Math.PI * (.07 + .86 * (i + .5) / nb), v = (70 + i * 53 % 62) * force; return { x: Math.cos(a) * v * 1.45, y: sens * (Math.sin(a) * v * .62 + 6), r: 3.2 + i * 5 % 6, d: i * 11 % 45 }; });
    return t => { const g = []; for (const q of p) { const s = t - t0 - q.d, fin = 130 + retour; if (s <= 0 || s >= fin) continue; const e = 1 - Math.exp(-s / 95), w = doux((s - 120) / retour), c = cible(t); g.push([mel(cx + q.x * e, c[0] + q.x * .42, w), mel(cy + q.y * e + sens * 26 * (s / 300) * (s / 300), c[1], w), q.r * doux(s / 60) * (1 - .8 * doux((s - fin * .72) / (fin * .28)))]); } return g; };
  }
  const duree = (dist, vite, a, b) => borne(Math.abs(dist) * vite, a, b);
  const SCENES = {
    /* La fenêtre se rassemble en goutte, file taper la barre du site, et la barre la boit : elle devient la perle de la barre.
       Téléphone : la perle est tout près du milieu, l'eau s'étale puis se rassemble dessous. Ordinateur (droit) : la goutte vise directement la place de la perle, tape juste dessous et s'y enfonce, sans aucun détour. */
    envol({ d, i0, but, plafond, px, py, vl, droit }) {
      const R = RG, A = d.l / 2, B = d.h / 2, cy = d.y + B, cx = droit ? px : but, u = droit ? .5 : 1, yg = d.y + d.h * .56, y2 = plafond + R * .72;
      const t1 = 255, vol = duree(Math.hypot(yg - y2, (d.x + A - cx) * .6), .56, 230, 380), t2 = t1 + vol, tv = t2 + (droit ? 78 : 118), tg = t2 + 240 * u, tm = t2 + (droit ? 176 : 330), th = t2 + (droit ? 268 : 430), tf = t2 + (droit ? 400 : 560), mi = t1 + vol * .5, vit = 1.75, large = Math.min(cx - 12, vl - cx - 12, droit ? 62 : 170);
      // Après le choc, l'eau ne s'arrête jamais : elle s'étale, se rassemble en glissant sous la barre jusqu'à la place de la perle, puis monte dedans.
      const x0 = d.x + A, xg = mel(x0, cx, droit ? .05 : Math.abs(x0 - cx) > 120 ? .1 : 1), x = piste([0, x0], [t1 - 30, xg, (cx - xg) / vol * .35], [t1 + vol * .62, mel(xg, cx, droit ? .74 : .78)], [t2, cx], [tv, mel(cx, px, .06)], [tg, mel(cx, px, .62)], [tm, px], [tf, px]);
      const b = piste([0, B], [55, B * .985], [t1 - 45, R * .9], [t1 + 30, R * .95], [mi, R * 1.12], [t2 - 22, R * 1.16], [t2, R * .72, -.62], [t2 + 60 * u, droit ? 13 : 9.5], [tv, droit ? 10 : 8], [tg, 9], [tm, 12.5], [th, 17], [tf, 18]);
      const a = piste([0, A], [55, A * .985], [t1 - 45, R * 1.1], [t1 + 30, R], [mi, R * .95], [t2 - 22, R * .96], [t2, R * 1.4, 1.1], [tv, large], [tg, large * (droit ? .62 : .42)], [tm, 23], [th, 17], [tf, 18]);
      const y1 = piste([0, cy], [t1 - 45, yg + 11], [t1 + 5, yg + 12], [t2 - 22, plafond + R * 1.16, -vit], [t2, y2, -.62]), monte = piste([tm - 40, 0], [th + 25, 1], [tf, 1]), y = t => { if (t < t2) return y1(t); const m = monte(t); return mel(plafond + b(t) * .86, py, m); };
      const fl = piste([t2 + 50 * u, large * .9], [t2 + 158 * u, large * .78], [t2 + 250 * u, large * .3], [tm, 12]), fh = piste([t2 + 40 * u, 0], [t2 + 95 * u, 6], [t2 + 200 * u, 4], [tm, 0]), fx = piste([tv, cx], [tm, px]);
      const queue = trainee(x, y, R, t1 + 5, t2, t2 + 130 * (droit ? .8 : 1)), gerbe = eclats(cx, plafond + 6, 1, t2, t => [x(t), plafond + 4], droit ? 6 : 8, droit ? .62 : .9, droit ? 120 : 200);
      const F = piste([0, 1], [25, 1], [200, 0]), M = piste([0, 1], [120, 0]), H = piste([0, 1], [170, 0]), E = piste([0, .08], [200, .75], [t2 - 40, 1.05], [t2 + 60 * u, 1.35], [t2 + 260 * u, .95], [tm, .8], [tf, .55]), W = piste([0, 0], [150, 1.1], [t1 + 80, .8], [t2 + 60 * u, 2.2], [t2 + 260 * u, 1.3], [tm, .6], [tf, .2]), K = piste([0, 12], [180, 26], [mi, 19], [t2, 24], [t2 + 250 * u, 30], [tm, 16], [tf, 12]);
      const ox = piste([0, i0.x - x0], [190, 0]), oy = piste([0, i0.y - cy], [190, 0]), oz = piste([0, i0.r], [160, R * .6]), c = piste([0, d.r], [100, Math.min(A, B) * .5], [180, R * 1.2], [tf, R]);
      return { duree: tf, sortie: [0, 260], faits: { choc: t2 - 8, perle: droit ? t2 + 62 : tm - 34 }, etat: t => { const X = x(t), Y = y(t); return { b: [X, Y, a(t), Math.max(.01, b(t))], c: c(t), l: [fx(t), plafond + fh(t), fl(t), fh(t)], g: [...queue(t), ...gerbe(t)], k: K(t), f: F(t), m: M(t), e: E(t), w: W(t), h: H(t), v: queue.vie(t), o: [X + ox(t), Y + oy(t), oz(t)] }; } };
    },
    /* La petite fenêtre se gonfle en goutte, tombe, et s'ouvre en grande fenêtre là où elle atterrit. */
    chute({ m, d, i1, i0, vl }) {
      const R = RG, A = d.l / 2, B = d.h / 2, cx = d.x + A, cy = d.y + B, lm = m.l / 2, hm = m.h / 2, xm = m.x + lm, ym = m.y + hm, t1 = 185, vol = duree(cy - ym, .55, 200, 320), t2 = t1 + vol, tf = t2 + 500, mi = t1 + vol * .5;
      const x = piste([0, xm], [t2, cx]), y = piste([0, ym], [t1 - 40, ym - 7], [t1 + 10, ym - 6], [t2, cy - 4, 1.5], [t2 + 80, cy + 16], [t2 + 220, cy - 6], [t2 + 350, cy + 1.5], [tf, cy]);
      const a = piste([0, lm], [t1 - 35, R * 1.08], [t1 + 25, R], [mi, R * .93], [t2, R * .97, .5], [t2 + 195, A * .93], [t2 + 295, A * 1.018], [t2 + 400, A * .996], [tf, A]), b = piste([0, hm], [t1 - 35, R * .92], [t1 + 25, R], [mi, R * 1.14], [t2, R * 1.1, -.1], [t2 + 65, R * .98], [t2 + 240, B * .92], [t2 + 340, B * 1.016], [t2 + 430, B * .997], [tf, B]);
      const queue = trainee(x, y, R, t1 + 5, t2, t2 + 150), gerbe = eclats(cx, cy + 18, -1, t2, t => [x(t), y(t)], 8, .95, 300);
      const F = piste([0, 1], [15, 1], [150, 0], [t2 + 55, 0], [tf - 60, 1]), M = piste([0, 1], [95, 0], [t2 + 200, 0], [tf - 40, 1]), H = piste([0, 1], [140, 0], [t2 + 200, 0], [tf, 1]), E = piste([0, .08], [160, .75], [t2, 1.2], [t2 + 200, .6], [tf - 40, .06]), W = piste([0, 0], [120, 1], [t2 + 50, 2.4], [t2 + 220, 1.4], [tf - 60, 0]), K = piste([0, 10], [150, 26], [mi, 19], [t2, 24], [t2 + 160, 34], [tf, 8]);
      const ox = piste([0, i1.x - xm], [140, 0], [t2 + 60, 0], [tf - 60, i0.x - cx]), oy = piste([0, i1.y - ym], [140, 0], [t2 + 60, 0], [tf - 60, i0.y - cy]), oz = piste([0, i1.r], [130, R * .6], [t2 + 60, R * .7], [tf - 60, i0.r]), c = piste([0, m.r], [120, R * 1.3], [t2 + 50, R * 1.3], [t2 + 180, Math.min(A, B) * .55], [tf - 60, d.r]);
      return { duree: tf, faits: { choc: t2 - 6, texte: tf - 250 }, etat: t => { const X = x(t), Y = y(t); return { b: [X, Y, a(t), b(t)], c: c(t), g: [...queue(t), ...gerbe(t)], k: K(t), f: F(t), m: M(t), e: E(t), w: W(t), h: H(t), v: queue.vie(t), o: [X + ox(t), Y + oy(t), oz(t)] }; } };
    },
    /* L'orbe s'enfonce sous le doigt, s'étire, et se verse dans la fenêtre. */
    ouvrir({ o, d, i0 }) {
      const r = o.r, A = d.l / 2, B = d.h / 2, cx = d.x + A, cy = d.y + B, tf = 720, s = Math.sign(cx - o.x) || 1;
      const x = piste([0, o.x], [70, o.x], [390, cx + s * 5], [520, cx - s], [tf, cx]), y = piste([0, o.y], [70, o.y + 4], [350, cy - 9], [480, cy + 3], [tf, cy]);
      const a = piste([0, r], [65, r * 1.1], [165, r * .93], [400, A * .95], [500, A * 1.016], [605, A * .997], [tf, A]), b = piste([0, r], [65, r * .88], [165, r * 1.2], [415, B * .94], [520, B * 1.014], [625, B * .998], [tf, B]);
      const reste = piste([90, 0], [150, r * .66], [260, r * .46], [400, 0]), glisse = piste([150, 0], [400, 1]), queue = trainee(x, y, r * .86, 80, 260, 430, 5, 20);
      const F = piste([0, 0], [170, 0], [tf - 120, 1]), M = piste([0, 0], [330, 0], [tf - 80, 1]), H = piste([0, 0], [300, 0], [tf, 1]), E = piste([0, .45], [110, .95], [330, .8], [tf - 60, .06]), W = piste([0, 0], [120, 1.3], [380, 1.8], [tf - 90, 0]), K = piste([0, 14], [150, 34], [tf, 8]);
      const ox = piste([0, 0], [170, 0], [tf - 120, i0.x - cx]), oy = piste([0, 0], [170, 0], [tf - 120, i0.y - cy]), oz = piste([0, r * .7], [tf - 120, i0.r]), c = piste([0, r * 1.3], [170, r * 1.4], [330, Math.min(A, B) * .62], [tf - 95, d.r]);
      return { duree: tf, faits: { texte: tf - 290 }, etat: t => { const X = x(t), Y = y(t), g = queue(t), q = reste(t); if (q > .3) g.push([mel(o.x, X, glisse(t)), mel(o.y, Math.min(o.y, Y + b(t) * .8), glisse(t)), q]); return { b: [X, Y, a(t), b(t)], c: c(t), g, k: K(t), f: F(t), m: M(t), e: E(t), w: W(t), h: H(t), v: queue.vie(t), o: [X + ox(t), Y + oy(t), oz(t)] }; } };
    },
    /* La fenêtre se rassemble en goutte et tombe à sa place. À l'instant du choc, c'est la vraie orbe qui encaisse et rebondit : on ne passe jamais d'un dessin à l'autre à l'arrêt. */
    fermer({ d, i0, o }) {
      const r = o.r, A = d.l / 2, B = d.h / 2, cx = d.x + A, cy = d.y + B, dist = Math.hypot(o.x - cx, o.y - cy), t1 = 240, vol = duree(dist, .62, 170, 380), t2 = t1 + vol, tf = t2 + 1, mi = t1 + vol * .45, loin = dist > 330, xg = mel(cx, o.x, loin ? .06 : .3), yg = mel(cy, o.y, loin ? .02 : .25);
      const x = piste([0, cx], [t1, xg, (o.x - xg) / vol * .5], [t2, o.x]), y = piste([0, cy], [t1 - 30, yg - 5], [t1, yg - 4], [t2, o.y, 1.1]);
      const a = piste([0, A], [55, A * .985], [t1 - 20, r * 1.03], [mi, r * .93], [t2, r * .96]), b = piste([0, B], [55, B * .985], [t1 - 20, r * .97], [mi, r * 1.13], [t2, r * 1.05]);
      const queue = trainee(x, y, r * .95, t1 - 25, t2 - 20, t2 + 60);
      const F = piste([0, 1], [20, 1], [185, 0]), M = piste([0, 1], [110, 0]), H = piste([0, 1], [160, 0]), E = piste([0, .08], [180, .75], [t2, .95]), W = piste([0, 0], [130, 1.2], [t2, .8]), K = piste([0, 12], [180, 26], [mi, 19], [t2, 16]);
      const ox = piste([0, i0.x - cx], [180, 0]), oy = piste([0, i0.y - cy], [180, 0]), oz = piste([0, i0.r], [160, r * .6]), c = piste([0, d.r], [95, Math.min(A, B) * .5], [170, r * 1.3]);
      return { duree: tf, sortie: [0, 90], faits: { choc: t2 - 16 }, etat: t => { const X = x(t), Y = y(t); return { b: [X, Y, a(t), b(t)], c: c(t), g: queue(t), k: K(t), f: F(t), m: M(t), e: E(t), w: W(t), h: H(t), v: queue.vie(t), o: [X + ox(t), Y + oy(t), oz(t)] }; } };
    },
  };
  /* Le dessin, une image par rafraîchissement de l'écran. `dire` prévient la page : debut, choc, texte, fin, vide, panne. */
  function moteur(toile, o, dire) {
    const portee = typeof self !== 'undefined' && self.requestAnimationFrame ? f => self.requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 8);
    const gl = toile.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('sans WebGL');
    const p = gl.createProgram(), piece = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); };
    piece(gl.VERTEX_SHADER, VS); piece(gl.FRAGMENT_SHADER, FS); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('programme');
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = {}; for (const n of ['R', 'D', 'T', 'C', 'K', 'F', 'M', 'E', 'W', 'H', 'Z', 'Rm', 'V', 'B', 'L', 'P', 'G', 'O', 'S', 't1', 't2']) u[n] = gl.getUniformLocation(p, n);
    gl.uniform1i(u.t1, 0); gl.uniform1i(u.t2, 1); gl.enable(gl.SCISSOR_TEST);
    const image = async (n, url, t, mip) => { const m = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'premultiply', resizeWidth: t, resizeHeight: t, resizeQuality: 'high' }); gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); m.close?.(); };
    const g = new Float32Array(N * 3); let finesse = Math.min(o.dpr, 2.5), tour = 0, pret = false, libre = 0;
    const cadrer = (l, h) => { const x = Math.round(l * finesse), y = Math.round(h * finesse); if (toile.width !== x || toile.height !== y) { toile.width = x; toile.height = y; gl.viewport(0, 0, x, y); } };
    const effacer = () => { gl.scissor(0, 0, toile.width, toile.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
    function peindre(s, t, voile) {
      const [bx, by, ba, bb] = s.b, l = s.l || [0, 0, 0, 0]; g.fill(0); let x0 = bx - ba, x1 = bx + ba, y0 = by - bb, y1 = by + bb;
      if (l[3] > .3) { x0 = Math.min(x0, l[0] - l[2]); x1 = Math.max(x1, l[0] + l[2]); y0 = Math.min(y0, l[1] - l[3]); y1 = Math.max(y1, l[1] + l[3]); }
      s.g.slice(0, N).forEach((q, i) => { if (!(q[2] > .35)) return; g.set(q, i * 3); x0 = Math.min(x0, q[0] - q[2]); x1 = Math.max(x1, q[0] + q[2]); y0 = Math.min(y0, q[1] - q[2]); y1 = Math.max(y1, q[1] + q[2]); });
      // on ne dessine que là où il y a de l'eau, sa lueur et son ombre
      const mg = 16 + 46 * Math.min(1.3, Math.max(s.e, .75 * s.h)), D = finesse, ax = Math.max(0, Math.floor((x0 - mg) * D)), bx_ = Math.min(toile.width, Math.ceil((x1 + mg) * D)), ay = Math.max(0, Math.floor(toile.height - (y1 + mg + 14 * s.h) * D)), by_ = Math.min(toile.height, Math.ceil(toile.height - (y0 - mg) * D));
      effacer(); gl.scissor(ax, ay, Math.max(1, bx_ - ax), Math.max(1, by_ - ay));
      gl.uniform2f(u.R, toile.width, toile.height); gl.uniform1f(u.D, D); gl.uniform1f(u.T, t / 1000 + 3); gl.uniform4f(u.B, bx, by, ba, bb); gl.uniform1f(u.C, Math.max(.5, Math.min(s.c, ba, bb))); gl.uniform4f(u.L, ...l); gl.uniform4f(u.P, bx, by, ba, bb); gl.uniform3fv(u.G, g); gl.uniform1f(u.K, Math.max(1, s.k)); gl.uniform1f(u.F, borne(s.f)); gl.uniform1f(u.M, borne(s.m)); gl.uniform1f(u.E, Math.max(.001, s.e)); gl.uniform1f(u.W, Math.max(0, s.w)); gl.uniform1f(u.H, borne(s.h)); gl.uniform1f(u.Z, voile); gl.uniform1f(u.V, borne(s.v || 0)); gl.uniform3f(u.O, ...s.o); gl.uniform1f(u.Rm, Math.hypot(Math.max(s.o[0] - x0, x1 - s.o[0]), Math.max(s.o[1] - y0, y1 - s.o[1])));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    const chargement = Promise.all([image(0, o.orbe, 512, true), image(1, o.icone, 192, false)]).then(() => {
      // un premier dessin à vide : la carte graphique a déjà tout traduit quand on touche l'orbe pour de vrai
      toile.width = toile.height = 64; gl.viewport(0, 0, 64, 64); peindre({ b: [16, 16, 9, 9], c: 9, g: [[20, 20, 4]], k: 10, f: .5, m: .5, e: 1, w: 1, h: .5, o: [16, 16, 5] }, 0, 1); gl.finish(); effacer(); pret = true; dire('pret');
    });
    return {
      chargement,
      jouer(nom, donnees, surface, id) {
        if (!pret) return dire('panne', id);
        const moi = ++tour, s = SCENES[nom](donnees), faits = Object.entries(s.faits).sort((a, b) => a[1] - b[1]); let t = 0, avant = 0, n = 0, lentes = 0, sortie = 0, debut = 0;
        cadrer(donnees.vl, donnees.vh); gl.uniform3f(u.S, ...surface);
        const image1 = la => {
          if (moi !== tour) return;
          // une image en retard ne fait pas sauter l'animation : elle reprend là où elle en était
          // et elle ne part que lorsque la page a fini de se préparer : le début n'est jamais avalé
          const part = libre === id || la - (debut ||= la) > 180, dt = avant && part ? Math.min(la - avant, 34) : 0; if (part && avant && la - avant > 21) lentes++; avant = la; n++; t += dt * (donnees.ralenti || 1);
          while (faits.length && t >= faits[0][1]) dire(faits.shift()[0], id);
          if (t >= s.duree && !sortie) { sortie = 1; dire('fin', id); }
          if (sortie) { sortie += dt; const [q0, q1] = s.sortie || [24, 230], v = 1 - doux((sortie - q0) / q1); if (v <= .004) { effacer(); if (lentes > n * .3 && finesse > 1.25) finesse = Math.max(1.25, finesse - .6); return dire('vide', id); } peindre(s.etat(s.duree), t, v); }
          else peindre(s.etat(t), t, 1);
          if (n === 2) dire('debut', id);
          portee(image1);
        };
        portee(image1);
      },
      partir(id) { libre = id; },
      arreter() { tour++; effacer(); },
    };
  }
  return { moteur, SCENES, piste };
})();

if (typeof WorkerGlobalScope !== 'undefined') {
  let m = null; const dire = (quoi, id) => self.postMessage({ quoi, id });
  self.onmessage = ({ data: x }) => { try { if (x.toile) { m = RFMoteurEau.moteur(x.toile, x, dire); m.chargement.catch(() => dire('panne')); } else if (x.partir) m?.partir(x.partir); else if (x.arret) m?.arreter(); else m?.jouer(x.nom, x.donnees, x.surface, x.id); } catch (e) { dire('panne'); console.warn('eau IA', e?.message); } };
} else (() => {
  const moi = document.currentScript?.src; let toile = null, poste = null, etat = 0, num = 0, enCours = null;   // etat : 0 rien, 1 se prépare, 2 prête, -1 impossible
  const abandon = () => { etat = -1; toile?.remove(); toile = null; const e = enCours; enCours = null; e?.terminer(true); };
  function recevoir({ quoi, id }) {
    if (quoi === 'pret') { etat = 2; return; } if (quoi === 'panne') return abandon();
    if (!enCours || id !== enCours.id) return;
    if (quoi === 'fin') enCours.terminer(); else if (quoi === 'vide') { if (toile) toile.style.visibility = 'hidden'; const e = enCours; enCours = null; e.faire('vide'); }
    else { enCours.faire(quoi); if (quoi === 'debut') requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => poste?.({ partir: id })))); }
  }
  const icone = () => { const e = document.createElement('span'); e.className = 'icone-ia'; const b = document.createElement('div'); b.className = 'ia-goutte'; b.style.visibility = 'hidden'; b.appendChild(e); document.body.appendChild(b); const u = getComputedStyle(e).backgroundImage.match(/url\("?(.+?)"?\)/)?.[1]; b.remove(); return u; };
  function preparer() {
    if (etat) return etat > 0;
    try {
      etat = 1; toile = document.createElement('canvas'); toile.className = 'eau-ia'; toile.setAttribute('aria-hidden', 'true'); toile.style.visibility = 'hidden'; toile.addEventListener('webglcontextlost', abandon); document.body.appendChild(toile);
      const o = { dpr: devicePixelRatio || 1, orbe: new URL('images-site/orbe-ia-grande.webp', document.baseURI).href, icone: icone() };
      if (toile.transferControlToOffscreen && window.Worker && moi) { const w = new Worker(moi), t = toile.transferControlToOffscreen(); w.onmessage = e => recevoir(e.data); w.onerror = abandon; w.postMessage({ toile: t, ...o }, [t]); poste = x => w.postMessage(x); }
      else { const m = RFMoteurEau.moteur(toile, o, (quoi, id) => recevoir({ quoi, id })); m.chargement.catch(abandon); poste = x => x.partir ? m.partir(x.partir) : x.arret ? m.arreter() : m.jouer(x.nom, x.donnees, x.surface, x.id); }
      return true;
    } catch (e) { abandon(); return false; }
  }
  const surface = () => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#111'; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x / 255); };
  /* jouer('ouvrir', { … }, { debut, choc, texte, fin }) : rend false si l'eau n'est pas prête, la page garde alors un mouvement simple. */
  function jouer(nom, donnees, gestes = {}) {
    if (etat === 0) preparer(); if (etat !== 2) return false;
    enCours?.terminer(true);   // une animation interrompue finit d'abord proprement son travail dans la page
    const id = ++num; let fini = false; const faits = new Set(), faire = q => { if (faits.has(q)) return; faits.add(q); gestes[q]?.(); };
    const terminer = coupe => { if (!fini) { fini = true; faire('debut'); faire('texte'); faire('fin'); } if (coupe) faire('vide'); };
    enCours = { id, faire, terminer }; toile.style.visibility = 'visible';
    poste({ nom, donnees: { ...donnees, vl: innerWidth, vh: innerHeight, ralenti: window.RFEau.ralenti }, surface: surface(), id });
    setTimeout(() => { if (enCours?.id === id && !fini) terminer(true); }, 2600);   // filet : la page n'attend jamais l'animation
    return true;
  }
  window.RFEau = { preparer, jouer, prete: () => etat === 2, toile: () => toile };
})();
