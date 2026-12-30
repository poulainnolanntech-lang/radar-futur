import torch,numpy as np,time
from spandrel import ModelLoader
def modele(dn=0.5):
    a=torch.load('general.pth',map_location='cpu',weights_only=True); b=torch.load('generalwdn.pth',map_location='cpu',weights_only=True); a=a.get('params',a); b=b.get('params',b)
    m=ModelLoader().load_from_state_dict({k:dn*a[k]+(1-dn)*b[k] for k in a}); return m.model.eval()
def agrandir(m,img):  # HxWx3 uint8 -> x4
    with torch.inference_mode(): t=torch.from_numpy(img.copy()).permute(2,0,1)[None].float()/255; o=m(t).clamp(0,1)
    return (o[0].permute(1,2,0).numpy()*255+.5).astype('uint8')
