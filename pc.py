# Grande scène de l'ordinateur en haute définition (1920x1080), parties immobiles stabilisées
import sys,os,subprocess,numpy as np,cv2,torch
from sr import modele,agrandir
from vertical import lire,lisse,bas
f,sortie=sys.argv[1:3]; deb=float(sys.argv[3]); retirer=int(sys.argv[4]); L,H=1920,1080
torch.set_num_threads(os.cpu_count()); m=modele(0.6); srcs=lire(f,deb); srcs=srcs[:len(srcs)-retirer] if retirer else srcs; n=len(srcs); os.makedirs('/tmp/pc',exist_ok=True); som=0; som2=0
for i,s in enumerate(srcs):
    g=np.vstack([agrandir(m,s[:376])[:360*4],agrandir(m,s[344:])[16*4:]]); x=cv2.resize(g,(L,H),interpolation=cv2.INTER_AREA).astype(np.float32)*.86+cv2.resize(s,(L,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)*.14
    np.save(f'/tmp/pc/{i:04}.npy',x.round().clip(0,255).astype(np.uint8)); y=x.mean(2); som=som+x; som2=som2+y*y
    if i%20==0: print(i,n,flush=True)
moy=som/n; ec=np.sqrt(np.maximum(som2/n-moy.mean(2)**2,0)); vie=lisse((bas(ec,3)-2.2)/5.0)[...,None]
e=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{L}x{H}','-r','24','-i','-','-an','-c:v','libx264','-preset','slow','-crf','22','-maxrate','8M','-bufsize','16M','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',sortie],stdin=subprocess.PIPE)
for i in range(n):
    x=np.load(f'/tmp/pc/{i:04}.npy').astype(np.float32); x=(moy+(x-moy)*vie+np.random.default_rng(7).uniform(-.5,.5,(H,L))[...,None]).clip(0,255).round().astype(np.uint8)
    if i==0: cv2.imwrite(sortie.replace('.mp4','.png'),cv2.cvtColor(x,cv2.COLOR_RGB2BGR))
    e.stdin.write(x.tobytes())
e.stdin.close(); e.wait(); print('fini')
