/* Le système solaire de la carte des actus : vraies images (NASA, USGS, Solar System Scope), jour et nuit en temps réel sur Terre, nuages des satellites.
   De près, les images détaillées arrivent directement des serveurs de la NASA, seulement pour l'endroit regardé. D'un astre à l'autre, un vol comme au cinéma.
   WebGL2, sans bibliothèque. Ne dessine que lorsqu'il se passe quelque chose, et jamais hors de l'écran. */
(() => {
  const D = 'images-site/terre/', RAD = Math.PI / 180, { cos, sin, max, min, abs, sqrt, PI, exp, hypot } = Math;
  const vec = (lat, lon) => { const p = lat * RAD, l = lon * RAD; return [cos(p) * cos(l), cos(p) * sin(l), sin(p)]; };
  const SOMMET = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p; gl_Position=vec4(p,0.,1.); }`;
  /* monde : 0 la Terre, 1 la Lune, 2 Mars, 3 le Soleil, 4 une roche sans air, 5 des nuages (Vénus, planètes géantes) */
  const TERRE = `#version 300 es
precision highp float; in vec2 v; out vec4 sortie;
uniform vec2 taille, centre; uniform float R, zoom, temps, nuages, monde, voile, finA, finL, finB, anneaux; uniform vec3 E, N, C, S; uniform vec4 cadre, halo; uniform sampler2D jour, nuit, ciel, fin, finN, bagues; uniform float largeur, finNA;
const float PI=3.14159265;
vec2 carte(vec3 n){ return vec2(atan(n.y,n.x)/(2.*PI)+.5, .5-asin(clamp(n.z,-1.,1.))/PI); }
float bruit(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.98,78.23)),dot(i+vec2(1.,0.),vec2(12.98,78.23)),dot(i+vec2(0.,1.),vec2(12.98,78.23)),dot(i+vec2(1.),vec2(12.98,78.23))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
vec4 anneau(vec2 q, float z, float r, out float devant){       // les anneaux : un disque plat dans le plan de l'équateur, avec l'ombre de la planète
  float t=-(q.x*E.z+q.y*N.z)/(abs(C.z)<.02?.02*sign(C.z+1e-5):C.z); vec3 X=q.x*E+q.y*N+t*C; float d=length(X), k=(d-1.239)/(2.27-1.239); devant=r>=1.||t>z?1.:0.; if(k<0.||k>1.) return vec4(0.);
  vec4 b=texture(bagues,vec2(k,.5)); float l=dot(X,S), ombre=l<0.?smoothstep(.97,1.03,length(X-S*l)):1.; float a=b.a*.96; return vec4(pow(b.rgb,vec3(.9))*1.12*(.05+.95*ombre)*a,a); }
void main(){
  bool terre=monde<.5, lune=monde>.5&&monde<1.5, mars=monde>1.5&&monde<2.5, soleil=monde>2.5&&monde<3.5, roche=lune||(monde>3.5&&monde<4.5), geante=monde>4.5;
  vec2 q=(v*taille*.5-centre)/R; float r=length(q); if(r>(soleil?6.:anneaux>.5?2.4:1.5)){ sortie=vec4(0.); return; } vec3 sol=vec3(dot(S,E),dot(S,N),dot(S,C));
  if(soleil){                                                   // une boule de feu : deux couches qui se croisent, un bord incandescent, une couronne
    float an=atan(q.y,q.x), d=max(0.,r-1.), ray=bruit(vec2(an*5.+3.,temps*.10))*.6+bruit(vec2(an*13.,temps*.16+7.))*.4;
    vec3 cor=vec3(1.,.55,.18)*(exp(-d*9.)*.85+exp(-d*2.6)*.26*(.45+ray))+vec3(1.,.85,.6)*exp(-d*38.)*.7; cor*=smoothstep(6.,2.,r);
    if(r>=1.){ sortie=vec4(cor*voile,clamp(max(cor.r,cor.g),0.,1.)*.55*voile); return; }
    float z=sqrt(1.-r*r); vec2 uv=carte(q.x*E+q.y*N+z*C); float lod=max(0.,log2(largeur/(2.*PI*R))); vec2 w=vec2(bruit(uv*vec2(44.,22.)+temps*.11),bruit(uv*vec2(44.,22.)+9.-temps*.09))-.5;
    vec3 a=textureLod(jour,uv+w*.010,lod).rgb, b=textureLod(jour,uv*vec2(1.,1.)-w.yx*.014+vec2(.003*sin(temps*.12),0.),lod).rgb; vec3 c=max(a,b)*mix(.92,1.12,bruit(uv*vec2(120.,60.)+temps*.35)); c=pow(c,vec3(.86))*1.22; float bord=pow(1.-z,1.7); c=mix(c,vec3(1.,.66,.26)*1.25,bord*.72);
    float al=smoothstep(0.,1.6/R,1.-r); sortie=vec4(mix(cor,c,al)*voile,mix(.55,1.,al)*voile); return; }
  vec4 air=vec4(0.); if(!roche){                                 // l'air autour de la planète, plus lumineux du côté du soleil
    float d=max(0.,r-1.); vec3 b=vec3(q/max(r,.001),0.); float s=smoothstep(-.7,.9,dot(b,sol));
    if(terre){ float a=(exp(-d*26.)*.75+exp(-d*8.)*.28)*(.06+.94*s)*smoothstep(.32,.0,d); air=vec4(mix(vec3(.20,.34,.95),vec3(.45,.78,1.),s)*a,a*.55); }
    else { float a=(exp(-d*34.)*.5+exp(-d*12.)*.14)*(.05+.95*s)*smoothstep(.2,.0,d)*halo.a; air=vec4(halo.rgb*a,a*.5); } air*=voile; }
  vec4 bg=vec4(0.); float devant=0., z=r<1.?sqrt(1.-r*r):0.; if(anneaux>.5) bg=anneau(q,z,r,devant)*voile;
  if(r>=1.){ sortie=bg+air*(1.-bg.a); return; }
  vec3 n=q.x*E+q.y*N+z*C; vec2 uv=carte(n); if(geante) uv.x+=temps*.00016*(1.+1.6*cos(n.z*9.));   // les bandes glissent chacune à sa vitesse
  float lod=max(0.,log2(largeur/(2.*PI*R)))+min(2.,-log2(max(z,.2))*.55);
  vec3 j=textureLod(jour,uv,lod).rgb; float lampes=0., kl=0.;
  if(finA>.002){                                               // de près : le relief vient de l'image détaillée, les couleurs restent celles du globe
    float dl=mod(uv.x*360.-180.-cadre.x+540.,360.)-180., la=90.-uv.y*180.; vec2 f=vec2(dl/cadre.z+.5,(cadre.y-la)/cadre.w), m=min(f,1.-f);
    float k=finA*smoothstep(0.,.05,min(m.x,m.y)); if(k>0.){ float t=min(2.,-log2(max(z,.2))*.55); vec4 d=textureLod(fin,f,finL+t), b=textureLod(fin,f,finB); k*=smoothstep(.6,1.,b.a); if(terre){ lampes=smoothstep(.17,.95,textureLod(finN,f,finL+t).r); kl=k*finNA; }
      vec3 g=clamp((d.rgb+.03)/(b.rgb+.03),.25,3.2); j=mix(j,clamp(terre?mix(j*g,d.rgb,.45):j*vec3(dot(g,vec3(.34))),0.,1.),k); } }
  float eau=terre?smoothstep(.02,.16,j.b-max(j.r,j.g)*.92):0.;
  if(lune) j=clamp((j-.55)*1.55+.60,0.,1.)*vec3(1.,.985,.955); else if(terre) j=pow(j,vec3(.80))*1.22; else if(mars) j=pow(j,vec3(.92))*1.16; else if(geante) j=pow(j,vec3(.94))*1.12; else j=pow(j,vec3(.86))*1.12;
  float g=dot(j,vec3(.3,.59,.11)); j=mix(vec3(g),j,terre||mars?1.22:geante?1.12:1.);
  j=mix(j,vec3(.030,.12,.29)+j*.55,eau*.55);
  float l=dot(n,S), al=smoothstep(0.,1.6/R,1.-r)*voile; vec3 c;
  if(!terre){                                                  // sans air, la nuit tombe net ; dans les nuages, elle tombe doucement
    float lum=geante?smoothstep(-.12,.20,l):smoothstep(-.03,.12,l), relief=.30+.86*pow(clamp(l,0.,1.),.62); if(anneaux>.5&&S.z*n.z<0.){ vec3 p=n+S*(-n.z/S.z); float k=(length(p)-1.239)/(2.27-1.239); if(k>0.&&k<1.) relief*=1.-.62*texture(bagues,vec2(k,.5)).a; }
    c=mix(j*(roche?vec3(.10,.11,.16):vec3(.045,.05,.075))+vec3(.003,.005,.012),j*relief,lum);
    if(!roche){ c+=halo.rgb*smoothstep(.18,.0,abs(l-.02))*.09*halo.a; c=mix(c,mix(halo.rgb*.06,halo.rgb*.95,lum),pow(1.-z,geante?4.2:3.2)*.5*halo.a); }
  } else {
    // la frontière du jour et de la nuit : une bande étroite, dorée côté jour, puis la vraie nuit avec ses villes
    float lum=smoothstep(-.055,.085,l), ville=textureLod(nuit,uv,max(0.,lod-1.)).r; ville=mix(clamp(ville*1.8,0.,1.),lampes,kl); ville*=ville*(3.-2.*ville)*smoothstep(.02,-.09,l);
    vec3 sombre=j*vec3(.085,.115,.205)+vec3(.004,.010,.030)+ville*vec3(1.,.72,.36)*1.55; float eclat=.50+.72*clamp(l*1.35,0.,1.);
    vec3 h=normalize(sol+vec3(0.,0.,1.)); float spec=pow(max(dot(vec3(q,z),h),0.),60.)*eau*lum;
    c=mix(sombre,j*eclat+vec3(1.,.88,.7)*spec*.42,lum); c+=vec3(1.,.46,.18)*smoothstep(.07,.0,abs(l-.012))*.07;
    if(nuages>.01){ float o=textureLod(ciel,uv+vec2(.0016,.001),max(0.,lod-1.)).r, k=textureLod(ciel,uv,max(0.,lod-1.)).r; k=smoothstep(.10,.95,k);
      c*=1.-o*.34*nuages*lum; vec3 blanc=mix(vec3(.020,.030,.060),mix(vec3(1.,.70,.46),vec3(1.),smoothstep(.02,.22,l))*(.55+.5*clamp(l*1.3,0.,1.)),lum); c=mix(c,blanc,k*.86*nuages*mix(.72,1.,lum)); }
    c=mix(c,mix(vec3(.035,.07,.24),vec3(.46,.76,1.),lum),pow(1.-z,3.)*.72);
  }
  vec4 o=vec4(c*al,al)+air*(1.-al); sortie=devant>.5?bg+o*(1.-bg.a):o+bg*(1.-o.a);
}`;
  // la Voie lactée : une lueur, les étoiles nettes sont dessinées par-dessus
  const LACTEE = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec2 taille; uniform float f, force; uniform vec3 E,N,C; uniform sampler2D g; const float PI=3.14159265;
void main(){ vec2 p=v*taille*.5/f; vec3 d=normalize(p.x*E+p.y*N-C); d=vec3(d.x,d.y*.5+d.z*.866,d.z*.5-d.y*.866); vec2 uv=vec2(atan(d.y,d.x)/(2.*PI)+.5,.5-asin(clamp(d.z,-1.,1.))/PI); vec3 c=textureLod(g,uv,0.).rgb; c=pow(c,vec3(1.5))*vec3(.62,.66,.86)*force; o=vec4(vec3(.008,.011,.030)+c+(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5)/255.,1.); }`;
  // le vol : des filets de lumière qui foncent vers nous depuis le point où l'on va
  const TRAIT = `#version 300 es
precision highp float; in vec2 coin; in vec4 g; uniform vec2 taille, fuite; uniform float defil, traine, epais, f; out vec2 c; out float a; out vec3 t;
void main(){ float z=fract(g.z-defil)*1.0+.02, z2=z+traine*(.4+.6*g.w); vec2 q=(g.xy)*.9, p0=q/z*f, p1=q/z2*f, d=p0-p1; float L=max(length(d),1e-3); vec2 u=d/L, n=vec2(-u.y,u.x); float e=epais*(.35+.9*g.w)*min(3.2,.42/z+.35);
  vec2 p=mix(p1,p0+u*e,coin.x)+n*(coin.y)*e; c=coin; a=(.25+.75*g.w)*smoothstep(1.02,.72,z)*smoothstep(.02,.09,z); t=mix(vec3(.62,.78,1.),vec3(1.,.90,.80),step(.72,fract(g.w*7.3))); gl_Position=vec4((p+fuite)*2./taille,0.,1.); }`;
  const TRAITF = `#version 300 es
precision highp float; in vec2 c; in float a; in vec3 t; uniform float force; out vec4 o; void main(){ float k=(1.-c.y*c.y); k*=k*pow(c.x,1.6)*a*force; o=vec4(t*k,k*.4); }`;
  // l'éclat du Soleil dans l'objectif
  const ECLAT = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec2 taille, ou; uniform float force, large;
void main(){ vec2 p=(v*taille*.5-ou)/large; float d=length(p), a=atan(p.y,p.x); float coeur=exp(-d*26.)*2.2, lueur=.050/(d+.045)*exp(-d*1.7), fil=exp(-abs(p.y)*95.)*exp(-abs(p.x)*1.5)*.85, bran=pow(abs(cos(a*3.)),48.)*exp(-d*5.)*.55;
  vec3 c=vec3(1.,.90,.74)*(coeur+lueur)+vec3(.55,.72,1.)*fil+vec3(1.,.86,.66)*bran;
  vec2 q=v*taille*.5/large, s=-ou/large; for(int i=1;i<5;i++){ float k=float(i)*.42; vec2 g=q-s*(k*1.1-.25); float w=length(g), m=.035+.03*float(i); c+=(i%2==0?vec3(.35,.75,1.):vec3(1.,.55,.30))*smoothstep(m,m*.72,w)*.055; }
  c*=force; o=vec4(c,clamp(max(c.r,c.b),0.,1.)*.25); }`;
  // les étoiles : de tout petits points fixes dans le ciel, qui défilent quand on tourne la planète
  const SE = `#version 300 es
precision highp float; in vec4 e; uniform vec3 E,N,C; uniform vec2 taille; uniform float f,dpr,temps,plein; out float a; out vec3 t;
void main(){ float z=-dot(e.xyz,C); vec2 p=vec2(dot(e.xyz,E),dot(e.xyz,N))/max(z,.05)*f; gl_Position=vec4(p*2./taille,z>.10?0.:2.,1.); gl_PointSize=(1.25+e.w*e.w*3.6)*dpr; a=(.34+.66*e.w)*(.80+.20*sin(temps*(.8+e.w*1.6)+e.x*60.))*plein; float k=fract(e.y*91.7); t=k<.18?vec3(1.,.80,.62):k<.42?vec3(.70,.82,1.):vec3(.95,.97,1.); }`;
  const SEF = `#version 300 es
precision highp float; in float a; in vec3 t; out vec4 o; void main(){ float d=length(gl_PointCoord-.5), k=(smoothstep(.22,.05,d)+.38*smoothstep(.5,.0,d))*a; o=vec4(t*k,k*.6); }`;
  const SV = `#version 300 es
precision highp float; in vec3 p; uniform vec3 E,N,C; uniform vec2 taille,cx; uniform float R; out float z;
void main(){ z=dot(p,C); gl_Position=vec4((vec2(dot(p,E),dot(p,N))*R+cx)*2./taille,0.,1.); }`;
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
  // m : façon de le dessiner ; ech : sa taille à l'écran ; halo : la couleur de son air ; vue : ce qu'on voit en arrivant ; dit : une phrase vraie
  const ASTRES = {
    soleil: { n: 'Le Soleil', m: 3, ech: .78, halo: [0, 0, 0, 0], dit: 'Une étoile : 109 fois le diamètre de la Terre.' },
    mercure: { n: 'Mercure', m: 4, ech: .86, halo: [0, 0, 0, 0], vue: [30, 8], dit: 'La plus proche du Soleil : 430 °C le jour, −180 °C la nuit.' },
    venus: { n: 'Vénus', m: 5, ech: .94, halo: [1, .72, .38, 1.1], vue: [150, 6], dit: 'La plus chaude : 465 °C. Son sol, vu au radar sous les nuages.' },
    terre: { n: 'La Terre', m: 0, ech: 1, halo: [0, 0, 0, 0], dit: 'Jour, nuit et nuages en direct.' },
    lune: { n: 'La Lune', m: 1, ech: .9, halo: [0, 0, 0, 0], dit: 'Éclairée comme elle l’est en ce moment.' },
    mars: { n: 'Mars', m: 2, ech: .95, halo: [1, .66, .46, 1], dit: 'À l’heure qu’il y est vraiment.' },
    phobos: { n: 'Phobos', m: 4, ech: .72, halo: [0, 0, 0, 0], vue: [0, 6], dit: 'Une petite lune de Mars, 22 km de large.' },
    bennu: { n: 'Les astéroïdes', m: 4, ech: .7, halo: [0, 0, 0, 0], vue: [0, 8], dit: 'Ici Bennu, 490 m de large, visité par la sonde OSIRIS-REx.' },
    jupiter: { n: 'Jupiter', m: 5, ech: 1, halo: [.98, .80, .62, .7], vue: [-55, 6], dit: 'La plus grande : 11 fois la Terre en largeur.' },
    io: { n: 'Io', m: 4, ech: .86, halo: [0, 0, 0, 0], vue: [0, 6], dit: 'Lune de Jupiter, le monde le plus volcanique que l’on connaisse.' },
    ganymede: { n: 'Ganymède', m: 4, ech: .9, halo: [0, 0, 0, 0], vue: [0, 6], dit: 'Lune de Jupiter, la plus grande de toutes les lunes.' },
    saturne: { n: 'Saturne', m: 5, ech: .44, halo: [1, .88, .66, .6], vue: [0, 17], anneaux: 1, dit: 'Ses anneaux sont surtout faits de glace.' },
    titan: { n: 'Titan', m: 5, ech: .9, halo: [1, .72, .34, 1.7], vue: [0, 8], dit: 'Lune de Saturne : des lacs de méthane sous un ciel orange.' },
    uranus: { n: 'Uranus', m: 5, ech: .84, halo: [.66, .95, 1, .8], vue: [0, 24], dit: 'Elle roule sur le côté : son axe est presque couché.' },
    neptune: { n: 'Neptune', m: 5, ech: .86, halo: [.42, .62, 1, .9], vue: [20, 8], dit: 'La plus lointaine des planètes, et les vents les plus rapides.' },
    triton: { n: 'Triton', m: 4, ech: .8, halo: [0, 0, 0, 0], vue: [40, -12], dit: 'Lune de Neptune : elle tourne à l’envers.' },
    pluton: { n: 'Pluton', m: 4, ech: .78, halo: [0, 0, 0, 0], vue: [176, 16], dit: 'Une planète naine, avec un grand cœur de glace d’azote.' }
  };
  const RANG = ['soleil', 'mercure', 'venus', 'terre', 'lune', 'mars', 'phobos', 'bennu', 'jupiter', 'io', 'ganymede', 'saturne', 'titan', 'uranus', 'neptune', 'triton', 'pluton'];
  // où sont les planètes en ce moment (éléments moyens du JPL, 1800-2050) : de quoi donner leur vraie distance à la Terre
  const ORBITES = { mercure: [.38709927, .20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 149472.67411175], venus: [.72333566, .00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 58517.81538729], terre: [1.00000261, .01671123, -.00001531, 100.46457166, 102.93768193, 0, 35999.37244981], mars: [1.52371034, .0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 19140.30268499], jupiter: [5.202887, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, 3034.74612775], saturne: [9.53667594, .05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, 1222.49362201], uranus: [19.18916464, .04725744, .77263783, 313.23810451, 170.9542763, 74.01692503, 428.48202785], neptune: [30.06992276, .00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 218.45945325], pluton: [39.48211675, .2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684, 145.20780515] };
  const FOYER = { lune: 'terre', phobos: 'mars', io: 'jupiter', ganymede: 'jupiter', titan: 'saturne', triton: 'neptune' };
  function place(nom, d = new Date()) {
    const o = ORBITES[nom]; if (!o) return [0, 0, 0]; const T = (d - Date.UTC(2000, 0, 1, 12)) / 864e5 / 36525, [a, e, i, L, w, n, dl] = o, M = ((L + dl * T - w) % 360) * RAD; let E = M; for (let k = 0; k < 8; k++) E -= (E - e * sin(E) - M) / (1 - e * cos(E));
    const x = a * (cos(E) - e), y = a * sqrt(1 - e * e) * sin(E), o1 = (w - n) * RAD, n1 = n * RAD, i1 = i * RAD, c1 = cos(o1), s1 = sin(o1), c2 = cos(n1), s2 = sin(n1), ci = cos(i1), si = sin(i1);
    return [(c1 * c2 - s1 * s2 * ci) * x + (-s1 * c2 - c1 * s2 * ci) * y, (c1 * s2 + s1 * c2 * ci) * x + (-s1 * s2 + c1 * c2 * ci) * y, s1 * si * x + c1 * si * y];
  }
  // distance à la Terre, en millions de km
  const distance = nom => { if (nom === 'terre') return 0; if (nom === 'lune') return .3844; if (nom === 'bennu') return null; const a = place(FOYER[nom] || nom), t = place('terre'); return hypot(a[0] - t[0], a[1] - t[1], a[2] - t[2]) * 149.5978707; };
  const NOMS = { lune: [['Mer de la Tranquillité', 8.5, 31.4, 90], ['Océan des Tempêtes', 18.4, -57.4, 120], ['Mer des Pluies', 32.8, -15.6, 90], ['Mer de la Sérénité', 28, 17.5, 70], ['Mer des Crises', 17, 59.1, 60], ['Tycho', -43.3, -11.2, 40], ['Copernic', 9.6, -20.1, 34], ['Mer de la Fécondité', -7.8, 51.3, 60], ['Mer des Nuages', -21.3, -16.6, 50], ['Platon', 51.6, -9.4, 26], ['Mer d’Orient', -19.4, -92.8, 60], ['Tsiolkovski', -20.4, 129.1, 50], ['Pôle Sud', -88, 0, 60]],
    mars: [['Olympus Mons', 18.65, -133.8, 90], ['Valles Marineris', -13.9, -59.2, 120], ['Hellas', -42.4, 70.5, 90], ['Syrtis Major', 8.4, 69.5, 70], ['Elysium Mons', 25, 147.2, 60], ['Argyre', -49.7, -43.4, 60], ['Tharsis', 1, -100, 90], ['Utopia Planitia', 46.7, 117.5, 70], ['Arabia Terra', 21, 6, 80], ['Calotte polaire', 87, 0, 60]] };

  window.RFAstres = { ASTRES, RANG, FOYER, distance };
  window.RFGlobe = (scene, { choix, calme, arrive = null }) => {
    const toile = document.createElement('canvas'), dessus = document.createElement('canvas'); toile.setAttribute('role', 'img'); toile.setAttribute('aria-label', 'Globe terrestre avec les lieux de l’actualité. La liste des lieux est aussi écrite à côté.');
    const gl = toile.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power' }); if (!gl) throw new Error('WebGL2 absent');
    scene.prepend(toile, dessus); const x = dessus.getContext('2d');
    let L = 0, H = 0, dpr = 1, lon = 12, lat = 26, zoom = 1, vLon = 0, vLat = 0, vol = null, lieux = [], groupes = [], pays = [], astre = 'terre', voyage = null, fin4 = null, finA = 0, finEnCours = '', finAttente = 0, lampesPretes = false, actif = null, visible = true, prete = false, touche = false, sale = true, dernier = 0, image1 = 0, zGroupes = 0, sol = soleil(), solT = 0, traits = null, largeur = 1024, fin = false, naissance = 0, elan = 1, tRepos = 0, situe = false;
    const base = (a = astre) => min(L * .435, H * .455) * ASTRES[a].ech, Rayon = () => base() * zoom, ZMAX = 14;

    const prog = (a, b) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
    const T = prog(SOMMET, TERRE), F = prog(SV, SF), Q = prog(SE, SEF), G = prog(SOMMET, LACTEE), V = prog(TRAIT, TRAITF), K = prog(SOMMET, ECLAT), vues = {};
    const NE = 5200, vaE = gl.createVertexArray(); { let g = 7; const h = () => (g = (g * 16807) % 2147483647) / 2147483647, v = []; for (let i = 0; i < NE; i++) { const z = h() * 2 - 1, a = h() * 2 * PI, c = sqrt(1 - z * z); v.push(c * cos(a), c * sin(a), z, h() ** 3.2); } gl.bindVertexArray(vaE); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); const a = gl.getAttribLocation(Q.p, 'e'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 0, 0); }
    // les filets du vol : un même petit rectangle, dessiné 900 fois
    const NT = 900, vaV = gl.createVertexArray(); { gl.bindVertexArray(vaV); const coins = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, coins); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW); const a = gl.getAttribLocation(V.p, 'coin'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      const v = []; let g = 11; const h = () => (g = (g * 16807) % 2147483647) / 2147483647; for (let i = 0; i < NT; i++) { const an = h() * 2 * PI, d = .06 + .94 * sqrt(h()); v.push(d * cos(an), d * sin(an), h(), h() ** 2); } gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); const b = gl.getAttribLocation(V.p, 'g'); gl.enableVertexAttribArray(b); gl.vertexAttribPointer(b, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(b, 1); }
    const vaT = gl.createVertexArray(); gl.bindVertexArray(vaT); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); { const a = gl.getAttribLocation(T.p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); }
    /* 0 l'astre dessiné, 1 villes la nuit, 2 nuages, 3 détail, 4 anneaux, 5 Voie lactée, 6 lumières de près */
    const communes = [null, 1, 2, 3, 4, 5, 6].map(() => gl.createTexture()), corps = { terre: { t: communes[0], l: 1024 } }, dernierVu = {};
    function poser(n, img, t = communes[n]) {
      gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t);
      if (img) { gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, n === 4 ? gl.CLAMP_TO_EDGE : gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); sale = true;
    }
    [0, 1, 2, 3, 4, 5, 6].forEach(n => poser(n)); let ciel = 0, cielPret = 0, fondPret = 0, fondLa = false;
    // quatre astres au plus restent en mémoire, en plus de la Terre ; le plus ancien laisse sa place
    const chargees = { terre: Promise.resolve() };
    function preparer(a) {
      dernierVu[a] = performance.now(); if (chargees[a]) return chargees[a]; if (!ASTRES[a]) return Promise.reject(new Error('astre inconnu'));
      return chargees[a] = Promise.all([image(`${a}.webp`), ASTRES[a].anneaux ? image('anneaux.png') : null]).then(async ([i, an]) => {
        await i.decode?.().catch(() => {}); if (fin) return; const t = gl.createTexture(); poser(0, i, t); corps[a] = { t, l: i.naturalWidth }; if (an) poser(4, an);
        const l = Object.keys(corps).filter(k => k !== 'terre' && k !== a && k !== astre && k !== voyage?.de && k !== voyage?.vers).sort((x, y) => dernierVu[x] - dernierVu[y]); if (Object.keys(corps).length > 5 && l[0]) { gl.deleteTexture(corps[l[0]].t); delete corps[l[0]]; delete chargees[l[0]]; }
      }).catch(e => { delete chargees[a]; throw e; });
    }
    // la Terre, la Lune et Mars sont éclairées comme elles le sont vraiment ; les autres, de trois quarts
    const soleilDe = a => a === 'lune' ? soleilLune() : a === 'mars' || a === 'phobos' ? soleilMars() : a === 'terre' ? soleil() : vec(a === 'saturne' ? -9 : 7, (ASTRES[a].vue?.[0] || 0) - 48);

    // --- Le détail : seulement l'endroit regardé, à la finesse de l'écran, une fois le geste posé ---
    const carreaux = new Map();
    const carreau = u => { if (carreaux.has(u)) { const c = carreaux.get(u); carreaux.delete(u); carreaux.set(u, c); return c; } const c = new Promise(ok => { const i = new Image(), t = setTimeout(() => ok(null), 7000); i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); ok(null); }; i.src = u; }); carreaux.set(u, c); while (carreaux.size > 160) carreaux.delete(carreaux.keys().next().value); return c; };
    function cadreVoulu() {
      const c = CARREAUX[astre]; if (!c) return null; const R = Rayon(), ppd = R * dpr * RAD, ang = Math.asin(min(.94, hypot(L, H) / 2 / R)) / RAD, haut = min(90, lat + ang), bas = max(-90, lat - ang), demi = min(80, ang / max(.22, cos(min(80, max(abs(haut), abs(bas))) * RAD)));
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

    // un astre, à sa place et à sa taille : pendant le vol, il y en a plusieurs à l'écran
    function planete(nom, [E, N, C], R, cx, cy, voile, t, S = null) {
      const o = ASTRES[nom], c = corps[nom]; if (!c || R < .3) return; gl.useProgram(T.p); const u = T.u, f = fin4 && fin4.astre === nom && !voyage ? fin4 : null; gl.uniform2f(u.taille, toile.width, toile.height); gl.uniform2f(u.centre, cx * dpr, cy * dpr); gl.uniform1f(u.R, R * dpr); gl.uniform1f(u.temps, calme ? 0 : t / 1000 % 4000);
      gl.uniform1f(u.monde, o.m); gl.uniform1f(u.voile, voile); gl.uniform1f(u.nuages, cielPret * (voyage ? 1 : max(0, min(1, (2.6 - zoom) / 1.2)))); gl.uniform4fv(u.halo, o.halo); gl.uniform1f(u.anneaux, o.anneaux ? 1 : 0);
      gl.uniform1f(u.finA, f ? finA * max(0, min(1, (zoom - 1.6) / .8)) : 0); if (f) { gl.uniform4fv(u.cadre, f.cadre); gl.uniform1f(u.finL, max(0, Math.log2(f.ppd / (R * dpr * RAD)))); gl.uniform1f(u.finB, max(0, Math.log2(f.ppd / f.px))); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.t);
      gl.uniform3fv(u.E, E); gl.uniform3fv(u.N, N); gl.uniform3fv(u.C, C); gl.uniform3fv(u.S, S || (nom === astre ? sol : soleilDe(nom))); for (const [n, k] of [['jour', 0], ['nuit', 1], ['ciel', 2], ['fin', 3], ['bagues', 4], ['finN', 6]]) gl.uniform1i(u[n], k); gl.uniform1f(u.finNA, lampesPretes ? 1 : 0); gl.uniform1f(u.largeur, c.l);
      gl.bindVertexArray(vaT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!o.m && traits && R > 40) { gl.useProgram(F.p); const f = F.u; gl.uniform2f(f.taille, toile.width, toile.height); gl.uniform1f(f.R, R * dpr); gl.uniform2f(f.cx, cx * dpr, cy * dpr); gl.uniform3fv(f.E, E); gl.uniform3fv(f.N, N); gl.uniform3fv(f.C, C);
        const k = max(0, min(1, (zoom - .9) / 2)); [[traits[0], .20 + .38 * k], [traits[1], .16 + .40 * k]].forEach(([g, a]) => { gl.uniform4f(f.c, .86, .93, 1, a * voile); gl.bindVertexArray(g.va); gl.drawArrays(gl.LINES, 0, g.n); }); }
    }
    // le ciel : la Voie lactée, puis les étoiles. f : la focale, plus courte quand on va vite
    function etoiles([E, N, C], f, plein, t) {
      gl.useProgram(G.p); const g = G.u; gl.uniform2f(g.taille, toile.width, toile.height); gl.uniform1f(g.f, f); gl.uniform1f(g.force, .95 * fondPret); gl.uniform3fv(g.E, E); gl.uniform3fv(g.N, N); gl.uniform3fv(g.C, C); gl.uniform1i(g.g, 5); gl.bindVertexArray(vaT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const q = Q.u; gl.useProgram(Q.p); gl.uniform3fv(q.E, E); gl.uniform3fv(q.N, N); gl.uniform3fv(q.C, C); gl.uniform2f(q.taille, toile.width, toile.height); gl.uniform1f(q.f, f); gl.uniform1f(q.dpr, dpr); gl.uniform1f(q.temps, calme ? 0 : t / 1000 % 4000); gl.uniform1f(q.plein, plein); gl.bindVertexArray(vaE); gl.drawArrays(gl.POINTS, 0, NE);
    }

    const focale = () => max(toile.width, toile.height) * .62, cielDe = (a, lo, la) => [lo * .6 + RANG.indexOf(a) * 34, la * .6], pas = (a, b, x) => { const k = max(0, min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); }, ecartLon = (a, b) => ((b - a + 540) % 360 + 360) % 360 - 180;
    const eclat = (px, py, force, large) => { if (force < .01) return; gl.useProgram(K.p); const k = K.u; gl.uniform2f(k.taille, toile.width, toile.height); gl.uniform2f(k.ou, px * dpr, py * dpr); gl.uniform1f(k.force, force); gl.uniform1f(k.large, large * dpr); gl.bindVertexArray(vaT); gl.drawArrays(gl.TRIANGLES, 0, 3); };

    /* Le vol, d'un seul plan. 1. on décolle : l'astre passe sous nous et sort du cadre. 2. les étoiles deviennent des traits, on croise les planètes en chemin.
       3. l'autre astre naît d'un point, côté nuit, le Soleil caché derrière lui. 4. on freine, on fait le tour, le Soleil se lève au bord : on y est. */
    function voler3d(t) {
      const w = voyage, u = w.u, s = w.sens, vite = pas(.10, .34, u) * (1 - pas(.62, .84, u)), g = max(0, min(1, (u - .40) / .60)), e = doux(g), tour = 1 - (1 - max(0, min(1, (g - .42) / .58))) ** 3, m = min(L, H);
      const tremble = calme ? 0 : vite * 2.6, tx = tremble * sin(t * .071), ty = tremble * cos(t * .093);
      const c0 = cielDe(w.de, ...w.vueDe), c1 = cielDe(w.vers, ...w.vueVers), regard = .62 * pas(.03, .36, u) + .38 * pas(.70, 1, u), f = focale() * (1 - .40 * vite);
      etoiles(axes(c0[0] + (ecartLon(c0[0], c1[0]) + s * 0) * regard, c0[1] + (c1[1] - c0[1]) * regard - 14 * sin(PI * pas(0, .8, u))), f, 1 - .45 * vite, t);
      const fx = s * L * .11 * (1 - e), fy = H * .07 * (1 - e);
      if (vite > .01) { gl.useProgram(V.p); const k = V.u; gl.uniform2f(k.taille, toile.width, toile.height); gl.uniform2f(k.fuite, (fx + tx) * dpr, (fy + ty) * dpr); gl.uniform1f(k.defil, w.defil % 1000); gl.uniform1f(k.traine, .03 + .42 * vite); gl.uniform1f(k.epais, 1.15 * dpr); gl.uniform1f(k.f, max(toile.width, toile.height) * .34); gl.uniform1f(k.force, vite * .95); gl.bindVertexArray(vaV); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NT); }
      // l'arrivée : la vue part de la nuit et fait le tour jusqu'au jour ; le Soleil est là où il doit être
      const S1 = soleilDe(w.vers), ls = Math.atan2(S1[1], S1[0]) / RAD, d1 = ecartLon(ls, w.vueVers[0]) || 1, cote = Math.sign(d1), debut = cote * max(40, 164 - abs(d1)), A1 = axes(w.vueVers[0] + debut * (1 - tour), w.vueVers[1] - 9 * (1 - tour));
      const R1 = base(w.vers) * exp(-5.6 * (1 - e)) * (1 + .13 * sin(PI * max(0, min(1, (g - .70) / .30)))), x1 = fx + s * L * .16 * sin(PI * e) * (1 - e) + tx * (1 - e), y1 = fy - H * .09 * sin(PI * e) * (1 - e) + ty * (1 - e);
      const derriere = -dot(S1, A1[2]); let sx = 0, sy = 0, fs = 0;
      if (w.vers === 'soleil') { sx = x1; sy = y1; fs = pas(.16, .5, u) * (1 - pas(.5, 1, e)) * 1.1; }
      else if (derriere > .05) { const k = f / dpr * .62 / derriere; sx = x1 + dot(S1, A1[0]) * k; sy = y1 + dot(S1, A1[1]) * k; const ecart = hypot(sx - x1, sy - y1); fs = pas(.14, .40, u) * pas(R1 * .97, R1 * 1.05 + 3, ecart) * pas(.05, .30, derriere); }
      if (w.vers !== 'soleil') eclat(sx, sy, fs * pas(1.25, .85, abs(sx) / (L / 2)) * pas(1.25, .85, abs(sy) / (H / 2)), m * .62);
      // les planètes croisées en chemin
      w.route.forEach((n, i) => { const z = (.33 + .27 * (i + 1) / (w.route.length + 1) + .06 - u) / .15; if (z <= 0 || z >= 1) return; const q = 1 / (z * 3 + .12), c = i % 2 ? 1 : -1; planete(n, axes((ASTRES[n].vue?.[0] || 0) + c * 40 * (1 - z), 8), m * .034 * q * ASTRES[n].ech, fx + c * L * .17 * q + tx, fy + ((i % 3) - 1) * H * .045 * q + ty, pas(1, .75, z), t); });
      if (g > 0 && u > .41) planete(w.vers, A1, R1, x1, y1, pas(.41, .50, u), t, S1);
      if (w.vers === 'soleil') eclat(sx, sy, fs, m * .8);
      // le départ
      if (u < .34) { const k = pas(0, .34, u) ** 1.5, R0 = base(w.de) * w.zoom * (1 - .07 * sin(PI * min(1, u / .13))) * (1 + 3.6 * k * k); planete(w.de, axes(w.vueDe[0] - s * 80 * k, w.vueDe[1] + 14 * k), R0, -s * L * 1.5 * k * (1 + k), -H * .42 * k * (1 + k), 1, t); }
    }

    function dessiner(t) {
      const [E, N, C] = axes(), R = Rayon();
      gl.viewport(0, 0, toile.width, toile.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (voyage) voler3d(t); else { etoiles(axes(...cielDe(astre, lon, lat)), focale(), 1, t); planete(astre, [E, N, C], R, 0, 0, 1, t); }
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, L, H); if (voyage) return; const cx = L / 2, cy = H / 2;
      const proj = v => ({ x: cx + dot(v, E) * R, y: cy - dot(v, N) * R, z: dot(v, C) }), pris = [];
      const libre = (a, b, l, h) => { if (pris.some(q => a < q[0] + q[2] && a + l > q[0] && b < q[1] + q[3] && b + h > q[1])) return false; pris.push([a, b, l, h]); return true; };
      const vus = []; for (const g of groupes) { const p = proj(g.v); g.p = p; if (p.z < .06 || p.x < -30 || p.x > L + 30 || p.y < -30 || p.y > H + 30) { g.vu = false; continue; } g.vu = true; vus.push(g); const r = pastille(g.n); pris.push([p.x - r - 2, p.y - r - 2, 2 * r + 4, 2 * r + 4]); }
      const ecrire = (s, a, b, op) => { x.globalAlpha = op; x.lineWidth = 3.2; x.strokeStyle = 'rgba(5,10,26,.62)'; x.lineJoin = 'round'; x.strokeText(s, a, b); x.fillText(s, a, b); x.globalAlpha = 1; };
      // noms de villes, puis de pays, seulement là où il y a la place
      x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = '600 13px Inter, system-ui, sans-serif'; x.fillStyle = '#fff'; const noms = [];
      for (const g of vus) { const s = g.cle.split(',')[0].replace('Vatican City', 'Vatican'), l = x.measureText(s).width, r = pastille(g.n), op = min(1, (g.p.z - .2) * 3); if (op <= .05) continue;
        for (const [a, b] of [[g.p.x + r + 7, g.p.y], [g.p.x - r - 7 - l, g.p.y], [g.p.x - l / 2, g.p.y + r + 12]]) if (a > 6 && a + l < L - 6 && Math.hypot(a - cx, b - cy) < R + 3 && Math.hypot(a + l - cx, b - cy) < R + 3 && libre(a - 3, b - 9, l + 6, 18)) { noms.push([s, a, b, op]); break; } }
      if (zoom > (astre === 'terre' ? 1.5 : 1.05)) { x.font = '600 11px Inter, system-ui, sans-serif'; x.fillStyle = 'rgba(214,230,255,.86)'; for (const [n, lo, la, tl, v] of astre === 'terre' ? pays : NOMS[astre] || []) { if (tl * zoom < 26) break; const p = proj(v); if (p.z < .3 || p.x < 0 || p.x > L || p.y < 0 || p.y > H) continue; const l = x.measureText(n).width; if (l > tl * zoom * R / zoom / 45 && tl * zoom < 90) continue; if (libre(p.x - l / 2 - 4, p.y - 8, l + 8, 16)) ecrire(n, p.x - l / 2, p.y, min(.9, (zoom - 1.5) * 1.6) * min(1, (p.z - .3) * 4)); } }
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
      const dt = min(50, t - dernier || 16), bouge = vol || doigts.size || abs(vLon) + abs(vLat) > .0004 || elan > .02 || (!touche && !calme) || voyage || (fin4 && finA < 1);
      if (!bouge && !sale && t - dernier < 40) { reveiller(); return; }                    // au repos : 25 images par seconde, pour la batterie
      dernier = t; if (t - solT > 3e4) { sol = soleilDe(astre); solT = t; }
      if (voyage) { const v = pas(.10, .34, voyage.u) * (1 - pas(.62, .84, voyage.u)); voyage.u = min(1, voyage.u + min(80, t - (voyage.avant || t)) / voyage.d * (voyage.presse ? 5 : 1)); voyage.defil += dt * (.00006 + .00105 * v); voyage.avant = t; if (!voyage.dit && voyage.u > .74) { voyage.dit = true; arrive?.(voyage.vers); } }
      if (voyage && voyage.u >= 1) { astre = voyage.vers; [lon, lat] = voyage.vueVers; zoom = 1; voyage = null; scene.classList.remove('vol'); elan = 0; finEnCours = ''; sol = soleilDe(astre); zGroupes = 0; groupes = []; for (const f of apres.splice(0)) f(); }
      if (fin4 && finA < 1) { finA = min(1, finA + dt / 380); sale = true; }
      if (vol) { const k = max(0, min(1, (t - vol.t) / vol.d)), e = doux(k); lon = vol.a[0] + vol.b[0] * e; lat = vol.a[1] + vol.b[1] * e; const z = Math.log(vol.a[2]) + (Math.log(vol.z) - Math.log(vol.a[2])) * e - sin(PI * e) * vol.recul; zoom = max(1, exp(z)); if (k >= 1) vol = null; }
      else if (!doigts.size) { if (touche && !calme && !actif && zoom < 1.6 && t - tRepos > 3500) touche = false; elan += ((touche || calme ? 0 : 1) - elan) * min(1, dt / 1400); lon -= dt * .0024 * elan;
        if (!touche && !calme && elan < .9995) { const k = elan * dt / 1500, l0 = astre === 'terre' ? 26 : ASTRES[astre].vue?.[1] ?? 10; lat += (l0 - lat) * k; zoom += (1 - zoom) * k; } /* laissée tranquille, elle se remet droite tout doucement, puis reprend sa rotation */ lon += vLon * dt; lat += vLat * dt; const f = .9955 ** dt; vLon *= f; vLat *= f; }
      lat = max(-85, min(85, lat)); if (cielPret < ciel) cielPret = min(ciel, cielPret + dt / 1200); if (fondPret < 1 && fondLa) { fondPret = min(1, fondPret + dt / 900); sale = true; }
      if (!zGroupes || abs(zoom / zGroupes - 1) > .05) regrouper();
      if (zoom > 1.75 && (sale || bouge)) demanderDetail();
      scene.classList.toggle('zoome', zoom > 1.25); sale = false; dessiner(t);
      if (!prete && traits) { prete = true; scene.classList.add('pret'); }
      if (calme && !bouge && !sale) return; reveiller();
    }
    const reveiller = () => { if (!image1 && !fin) image1 = requestAnimationFrame(image_); };
    const aller = (lo, la, z, d) => { touche = true; tRepos = performance.now() + (d || 1700); vLon = vLat = 0; const dl = ((lo - lon + 540) % 360 + 360) % 360 - 180, dist = hypot(dl, la - lat); vol = { t: performance.now(), a: [lon, lat, zoom], b: [dl, la - lat], z, d: calme ? 1 : d || min(1700, 650 + dist * 9), recul: min(1.1, dist / 90) * (min(zoom, z) > 1.6 ? 1 : .15) }; sale = true; reveiller(); };

    // doigts et souris
    const apres = [], doigts = new Map(); let ecart0 = 0, parcouru = 0, tDoigt = 0;
    const milieu = () => { const l = [...doigts.values()]; return { x: l.reduce((s, d) => s + d.x, 0) / l.length, y: l.reduce((s, d) => s + d.y, 0) / l.length, e: l.length > 1 ? hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0 }; };
    const sous = (cx, cy) => { const b = scene.getBoundingClientRect(), a = cx - b.left, c = cy - b.top; let m = null, dm = 1e9; for (const g of groupes) { if (!g.vu) continue; const d = hypot(g.p.x - a, g.p.y - c); if (d < max(24, pastille(g.n) + 8) && d < dm) { m = g; dm = d; } } return m; };
    scene.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; if (voyage) { voyage.presse = true; return; } if (!doigts.size) parcouru = 0; doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { scene.setPointerCapture(e.pointerId); } catch { /* pointeur déjà parti */ } touche = true; vol = null; vLon = vLat = 0; ecart0 = milieu().e; tDoigt = performance.now(); scene.classList.add('tenu'); reveiller(); });
    scene.addEventListener('pointermove', e => {
      if (!doigts.has(e.pointerId)) { if (e.pointerType === 'mouse') scene.classList.toggle('sur-point', !!sous(e.clientX, e.clientY)); return; }
      const a = milieu(); doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const b = milieu(), t = performance.now(), dt = max(4, t - tDoigt); tDoigt = t;
      const k = 1 / Rayon() / RAD, dl = -(b.x - a.x) * k / max(.35, cos(lat * RAD)), dp = (b.y - a.y) * k; lon += dl; lat += dp; parcouru += hypot(b.x - a.x, b.y - a.y);
      if (doigts.size > 1 && ecart0) { zoom = max(1, min(ZMAX, zoom * b.e / ecart0)); ecart0 = b.e; parcouru = 99; } else { vLon = vLon * .55 + dl / dt * .45; vLat = vLat * .55 + dp / dt * .45; } sale = true; reveiller();
    });
    const lever = e => { if (!doigts.delete(e.pointerId)) return; ecart0 = doigts.size > 1 ? milieu().e : 0; if (doigts.size) { vLon = vLat = 0; return; } tRepos = performance.now(); scene.classList.remove('tenu'); if (performance.now() - tDoigt > 70) vLon = vLat = 0;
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
      if (fin) return; poser(0, j, corps.terre.t); poser(1, n); traits = contours(c); pays = p.map(q => [...q, vec(q[2], q[1])]); sale = true; reveiller();
      // l'image très détaillée arrive ensuite, sans bloquer l'affichage
      if (!navigator.connection?.saveData) calmement(() => { image('jour.webp').then(async i => { await i.decode?.().catch(() => {}); if (fin) return; if (gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096) { poser(0, i, corps.terre.t); corps.terre.l = 4096; } reveiller(); }).catch(() => {}); image('galaxie.webp').then(i => { if (!fin) { poser(5, i); fondLa = true; reveiller(); } }).catch(() => {});
        // les vrais nuages du moment (satellites, toutes les trois heures) ; sans réseau, ceux d'une image de la NASA
        const vrais = new Image(), t = setTimeout(() => secours(), 9000); let mis = false; const mettre = (i, direct) => { if (fin || mis) return; mis = true; clearTimeout(t); poser(2, i); ciel = 1; scene.classList.toggle('nuages-directs', direct); sale = true; reveiller(); }, secours = () => image('nuages.webp').then(i => mettre(i, false)).catch(() => {});
        vrais.crossOrigin = 'anonymous'; vrais.onload = () => mettre(vrais, true); vrais.onerror = secours; vrais.src = `https://clouds.matteason.co.uk/images/${matchMedia('(min-width: 900px)').matches ? '4096x2048' : '2048x1024'}/clouds.jpg?h=${Math.floor(Date.now() / 36e5)}`; });
    }).catch(() => { scene.classList.add('sans-globe'); });

    return window.RFVol = {
      donner(l) { lieux = l; for (const q of lieux) q.v = vec(q.lat, q.lon); actif = null; zGroupes = 0; if (!situe && l[0] && astre === 'terre' && !voyage) { situe = true; const s = Math.atan2(sol[1], sol[0]) / RAD, e = ((s - 10 + 540) % 360 + 360) % 360 - 180; lon = 10 + max(-44, min(44, e)); lat = 26;   // l'Europe et le côté éclairé, ensemble
      } sale = true; reveiller(); },
      get astre() { return voyage ? voyage.vers : astre; }, preparer, distance,
      figer(u) { if (voyage) { voyage.u = u; voyage.d = 1e9; } },   // pour les essais : arrêter le vol à un instant
      // Le voyage : on quitte un astre, on arrive sur l'autre, face éclairée vers nous. Un appui presse l'arrivée.
      async voyager(vers) {
        if (voyage || vers === astre) return; await preparer(vers); if (fin || voyage || vers === astre) return; const s = soleilDe(vers), ls = Math.atan2(s[1], s[0]) / RAD, i0 = RANG.indexOf(astre), i1 = RANG.indexOf(vers), sens = i1 > i0 ? 1 : -1;
        vues[astre] = [lon, lat]; vol = null; vLon = vLat = 0; actif = null;
        const vueVers = vers === 'terre' ? [12, 26] : vers === 'lune' ? [max(-38, min(38, ((ls + 540) % 360) - 180)) * .8, 8] : vers === 'mars' || vers === 'phobos' ? [ls - 28, 12] : ASTRES[vers].vue || [0, 6];
        const route = RANG.slice(min(i0, i1) + 1, max(i0, i1)).filter(n => corps[n] && !FOYER[n] && n !== 'soleil'); if (sens < 0) route.reverse();
        voyage = { de: astre, vers, u: 0, defil: 0, d: calme ? 1 : 4300 + 130 * min(9, abs(i1 - i0)), sens, vueDe: [lon, lat], vueVers, zoom, route: route.slice(0, 4) }; scene.classList.add('vol'); touche = false; sale = true; reveiller(); return new Promise(ok => apres.push(ok));
      },
      aller: voler, zoomer, choisir(l) { actif = l; if (!l) aller(lon, max(-40, min(40, lat)), 1); }
    };
  };
})();
