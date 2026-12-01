import sys,subprocess,glob,os
from PIL import Image
pdf=sys.argv[1]; pages=sys.argv[2] if len(sys.argv)>2 else None; r=sys.argv[3] if len(sys.argv)>3 else "55"
pre=os.path.join(os.path.dirname(os.path.abspath(__file__)),"previas")+"/"+os.path.basename(pdf)[:-4]
os.makedirs(os.path.dirname(pre),exist_ok=True)
for f in glob.glob(pre+"-*.png"): os.remove(f)
args=["pdftoppm","-r",r,"-png"]
if pages: a,b=pages.split("-"); args+=["-f",a,"-l",b]
subprocess.run(args+[pdf,pre],check=True)
fs=sorted(glob.glob(pre+"-*.png"))
ims=[Image.open(f) for f in fs]; w,h=ims[0].size; cols=min(4,len(ims)); rows=(len(ims)+cols-1)//cols
out=Image.new("RGB",(w*cols,h*rows),"white")
for i,im in enumerate(ims): out.paste(im,((i%cols)*w,(i//cols)*h))
tag=(pages or "all"); out.save(pre+f"_sheet_{tag}.png"); print(pre+f"_sheet_{tag}.png", out.size)
