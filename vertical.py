# Scène verticale 1080x2340 pour le téléphone, à partir de la vidéo 1280x720 :
#  - la scène (ville, mer, promeneuse) est recalculée en haute définition, avec moins de zoom, posée en bas ;
#  - le haut est rempli par une autre partie du même ciel filmé (à droite, invisible sur le téléphone), dans la bonne lumière.
import sys,json,subprocess,numpy as np,cv2,os
from sr import modele,agrandir
import torch
L,H=1080,2340; S=2.30; HB=round(720*S); LS=L/S; Y0=H-HB; X0=390-LS/2   # la promeneuse au milieu
SE=3.0; LE=L/SE                                                      # le ciel du haut est plus près de nous : un peu plus grand
# ciel : (abscisse de départ dans la vidéo, part de détail repris, hauteur du fondu). Jamais assez bas pour attraper un immeuble.
CIEL={'soleil-nuit':(716,1.0,90),'lever':(500,.5,240),'orage':(560,1.0,230),'orage-nuit':(560,1.0,150)}
def reglage(n): return CIEL.get(n,(566,1.0,262))
def lire(f,deb=0.0,n=None):
    c=cv2.VideoCapture(f); fps=c.get(5); i0=round(deb*fps); i=0; o=[]
    while True:
        ok,x=c.read()
        if not ok: break
        if i>=i0: o.append(cv2.cvtColor(x,cv2.COLOR_BGR2RGB))
        i+=1
        if n and len(o)>=n: break
    return o
def lisse(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def bas(im,s): return cv2.GaussianBlur(im,(0,0),s,borderType=cv2.BORDER_REPLICATE)
def fondu(J): return lisse((np.arange(Y0+J)-Y0-6)/(J-12))[:,None,None].astype(np.float32)   # 0 = ciel ajouté, 1 = scène
def base_ciel(refscene,JOINT=262):
    HAUT=Y0+JOINT
    # lumière du ciel ajouté : on prolonge vers le haut le dégradé de la scène
    g=bas(refscene.astype(np.float32),60); prof=g.mean(1,keepdims=True)
    lat=(g-prof)                                                                    # différences gauche-droite du haut de la scène
    n=min(JOINT,g.shape[0]); y=np.arange(n)[:,None]; A=np.hstack([y,np.ones_like(y)]).astype(np.float32); co=np.linalg.lstsq(A,prof[:n,0],rcond=None)[0]
    yy=np.arange(-Y0,JOINT,dtype=np.float32)[:,None]; am=np.where(yy<0,yy/(1+np.abs(yy)/900),yy)   # la pente s'adoucit en montant
    p=am*co[0]+co[1]; p=np.clip(p,0,255)[:,None,:]
    l0=np.repeat(lat[:1],HAUT,0); f=np.exp(-np.maximum(0,-np.arange(-Y0,JOINT,dtype=np.float32))/500)[:,None,None]
    return p+l0*f
def composer(nom,scene,src,base,refbas):
    x0,part,JOINT=reglage(nom); HAUT=Y0+JOINT; masque=fondu(JOINT)
    M=np.float32([[SE,0,-x0*SE],[0,SE,0]]); e=cv2.warpAffine(src,M,(L,HAUT),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    ciel=base+(e-refbas)*part
    o=np.empty((H,L,3),np.float32); o[Y0:]=scene; h=o[:HAUT]; h[:Y0]=0
    z=np.zeros((HAUT,L,3),np.float32); z[Y0:]=scene[:JOINT]; o[:HAUT]=ciel*(1-masque)+z*masque
    return np.clip(o,0,255)
def refbas_ciel(nom,srcs):
    x0,_,JOINT=reglage(nom); HAUT=Y0+JOINT; m=np.mean([s.astype(np.float32) for s in srcs[::max(1,len(srcs)//8)]],0)
    M=np.float32([[SE,0,-x0*SE],[0,SE,0]]); e=cv2.warpAffine(m.astype(np.float32),M,(L,HAUT),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    b=bas(e,230); return b
def scene_hd(m,src,part=.88):
    a=max(0,int(np.floor(X0))-2); b=min(1280,int(np.ceil(X0+LS))+2); c=src[:,a:b]; g=agrandir(m,c)
    k=S/4; M=np.float32([[k,0,-(X0-a)*S],[0,k,0]]); hd=cv2.warpAffine(cv2.GaussianBlur(g,(0,0),.55*(1/k)*.5),M,(L,HB),flags=cv2.INTER_AREA if False else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    M2=np.float32([[S,0,-(X0-a)*S],[0,S,0]]); od=cv2.warpAffine(c,M2,(L,HB),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    return hd*part+od*(1-part)
if __name__=='__main__':
    nom,f,sortie=sys.argv[1:4]; deb=float(sys.argv[4]) if len(sys.argv)>4 else 0.0; retirer=int(sys.argv[5]) if len(sys.argv)>5 else 0
    ref=sys.argv[6] if len(sys.argv)>6 else f        # la lumière de référence vient toujours de la boucle : arrivée et boucle se raccordent
    torch.set_num_threads(os.cpu_count()); m=modele(0.6)
    srcs=lire(f,deb); srcs=srcs[:len(srcs)-retirer] if retirer else srcs; rs=lire(ref)
    base=base_ciel(scene_hd(m,rs[0]),reglage(nom)[2]); rb=refbas_ciel(nom,rs)
    # 1re passe : haute définition ; les parties immobiles sont stabilisées (aucun scintillement sur les immeubles)
    T='/tmp/hd'; os.makedirs(T,exist_ok=True); som=0; som2=0; n=len(srcs)
    for i,s in enumerate(srcs):
        x=scene_hd(m,s); np.save(f'{T}/{i:04}.npy',x.round().astype(np.uint8)); y=x.mean(2); som=som+x; som2=som2+y*y
        if i%20==0: print(nom,i,n,flush=True)
    moy=som/n; ec=np.sqrt(np.maximum(som2/n-moy.mean(2)**2,0)); vie=lisse((bas(ec,3)-2.2)/5.0)[...,None]
    e=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{L}x{H}','-r','24','-i','-','-an','-c:v','libx264','-preset','slow','-crf','23','-maxrate','7M','-bufsize','14M','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',sortie],stdin=subprocess.PIPE)
    for i,s in enumerate(srcs):
        x=np.load(f'{T}/{i:04}.npy').astype(np.float32); x=moy+(x-moy)*vie; o=composer(nom,x,s,base,rb)
        o=(o+np.random.default_rng(7).uniform(-.5,.5,o.shape[:2])[...,None]).clip(0,255).round().astype(np.uint8)
        if i==0: cv2.imwrite(sortie.replace('.mp4','.png'),cv2.cvtColor(o,cv2.COLOR_RGB2BGR))
        e.stdin.write(o.tobytes())
    e.stdin.close(); e.wait(); print('fini',nom,n)
