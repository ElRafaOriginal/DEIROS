# Fotos sintéticas de coches con matrículas FICTICIAS de formato español (franja azul UE con «E», «0000 XXX»…), solo con Pillow.
# Nada real: coches dibujados, sin personas ni datos. Las usa test_matriculas.py (#172). Uso: fotos(carpeta) → {nombre: (ruta, [rect…])}
# donde cada rect (x0,y0,x1,y1) en píxeles de la foto de 1280×960 es dónde está de verdad cada matrícula.
import os,random
from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageChops,ImageEnhance
W,H=1280,960
def _font(sz):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
              '/System/Library/Fonts/Supplemental/Arial Bold.ttf','/Library/Fonts/Arial Bold.ttf','C:/Windows/Fonts/arialbd.ttf'):
        if os.path.isfile(p):return ImageFont.truetype(p,sz)
    return ImageFont.load_default(sz)
def placa(txt='0000 XXX',w=520,h=110):
    p=Image.new('RGB',(w,h),(245,245,240));d=ImageDraw.Draw(p)
    d.rectangle([0,0,w-1,h-1],outline=(20,20,20),width=4);d.rectangle([4,4,int(w*0.085),h-5],fill=(0,51,153))
    d.text((int(w*0.045),int(h*0.72)),'E',font=_font(int(h*0.33)),fill='white',anchor='mm')
    d.text((int(w*0.54),h//2+2),txt,font=_font(int(h*0.8)),fill=(15,15,15),anchor='mm')
    return p
def fondo():
    im=Image.new('RGB',(W,H));d=ImageDraw.Draw(im)
    for y in range(H):
        t=y/H;d.line([(0,y),(W,y)],fill=(int(150+60*t),int(180+40*t),int(215+20*t)) if y<H*0.45 else (int(95-20*t),int(95-20*t),int(100-20*t)))
    d.rectangle([0,int(H*0.2),W,int(H*0.45)],fill=(185,165,140))
    for x in range(0,W,90):d.line([(x,int(H*0.2)),(x,int(H*0.45))],fill=(160,140,118),width=3)
    return im
def coche(im,x,y,s,col,txt=None):
    d=ImageDraw.Draw(im);w,h=int(560*s),int(330*s);S=lambda v:int(v*s)
    d.rounded_rectangle([x+S(70),y,x+w-S(70),y+S(150)],radius=S(40),fill=col)
    d.polygon([(x+S(110),y+S(140)),(x+S(160),y+S(30)),(x+w-S(160),y+S(30)),(x+w-S(110),y+S(140))],fill=(40,55,70))
    d.rounded_rectangle([x,y+S(130),x+w,y+h],radius=S(45),fill=col)
    for a in (S(30),w-S(150)):d.rounded_rectangle([x+a,y+S(165),x+a+S(120),y+S(205)],radius=S(12),fill=(235,235,225))
    d.rounded_rectangle([x+S(190),y+S(170),x+w-S(190),y+S(215)],radius=S(10),fill=(30,30,30))
    for a in (S(20),w-S(110)):d.rectangle([x+a,y+h-S(10),x+a+S(90),y+h+S(45)],fill=(20,20,20))
    if txt is None:return None
    r=(x+w//2-S(130),y+S(240),x+w//2+S(130),y+S(295));im.paste(placa(txt).resize((r[2]-r[0],r[3]-r[1]),Image.LANCZOS),r[:2]);return r
def _solve(A,b):
    n=len(b);M=[A[i][:]+[b[i]] for i in range(n)]
    for c in range(n):
        p=max(range(c,n),key=lambda r:abs(M[r][c]));M[c],M[p]=M[p],M[c]
        for r in range(n):
            if r!=c:
                f=M[r][c]/M[c][c];M[r]=[a-f*bb for a,bb in zip(M[r],M[c])]
    return [M[i][n]/M[i][i] for i in range(n)]
def _persp(im,dst):
    # Deforma la foto: las esquinas (0,0),(W,0),(W,H),(0,H) van a dst. Devuelve la imagen y la función que lleva un punto al destino.
    src=[(0,0),(W,0),(W,H),(0,H)];A=[];b=[]
    for (x,y),(u,v) in zip(src,dst):  # coeficientes destino → origen (lo que pide Pillow)
        A.append([u,v,1,0,0,0,-x*u,-x*v]);b.append(x);A.append([0,0,0,u,v,1,-y*u,-y*v]);b.append(y)
    c=_solve(A,b);A=[];b=[]
    for (x,y),(u,v) in zip(src,dst):
        A.append([x,y,1,0,0,0,-u*x,-u*y]);b.append(u);A.append([0,0,0,x,y,1,-v*x,-v*y]);b.append(v)
    f=_solve(A,b)
    def P(x,y):z=f[6]*x+f[7]*y+1;return ((f[0]*x+f[1]*y+f[2])/z,(f[3]*x+f[4]*y+f[5])/z)
    return im.transform((W,H),Image.PERSPECTIVE,c,Image.BICUBIC,fillcolor=(90,90,95)),P
def _rect(r,P):
    pts=[P(r[0],r[1]),P(r[2],r[1]),P(r[2],r[3]),P(r[0],r[3])];return (int(min(p[0] for p in pts)),int(min(p[1] for p in pts)),int(max(p[0] for p in pts))+1,int(max(p[1] for p in pts))+1)
def _fin(im,noise=6):
    n=Image.effect_noise((W,H),noise*4).convert('RGB');return ImageChops.add(im,n,1.0,-128)
def fotos(out):
    os.makedirs(out,exist_ok=True);R={}
    def save(n,im,rs):p=os.path.join(out,n+'.jpg');im.save(p,'JPEG',quality=82);R[n]=(p,rs)
    im=fondo();r=coche(im,340,380,1.07,(150,20,40),'0000 XXX');save('frente',_fin(im.filter(ImageFilter.GaussianBlur(0.6))),[r])
    im=fondo();r2=coche(im,900,330,0.55,(200,200,205),'0000 ZZZ');r1=coche(im,250,400,1.0,(30,70,140),'0000 XXX')
    im,P=_persp(im,[(0,60),(W-140,0),(W-40,H),(60,H-40)]);save('esquinazo',_fin(im),[_rect(r1,P),_rect(r2,P)])
    im=fondo();r=coche(im,360,400,1.0,(60,60,65),'0000 XXX')
    dark=ImageEnhance.Brightness(im).enhance(0.22);glow=Image.new('L',(W,H),0);g=ImageDraw.Draw(glow)
    for cx in (450,830):g.ellipse([cx-70,515,cx+70,655],fill=255)
    glow=glow.filter(ImageFilter.GaussianBlur(45));dark=Image.composite(Image.new('RGB',(W,H),(255,245,210)),dark,glow)
    pl=ImageEnhance.Brightness(im.crop(r)).enhance(0.45);dark.paste(pl,r[:2]);save('noche',_fin(dark,10),[r])
    # Sin matrícula, pero con un cartel de texto y la rejilla del coche: el detector se confunde (falsos positivos, se quitan a mano)
    im=fondo();coche(im,340,380,1.07,(90,120,60));d=ImageDraw.Draw(im);d.rectangle([80,240,520,330],fill=(250,250,250),outline=(0,0,0),width=4)
    d.text((300,285),'SE ALQUILA 600',font=_font(60),fill=(10,10,10),anchor='mm');save('cartel',_fin(im),[])
    save('vacia',_fin(fondo()),[])   # calle sin coches: ninguna matrícula
    # «Interior» con una matrícula a la vista (por el parabrisas): en las fotos 7 y 8 no se busca
    im=Image.new('RGB',(W,H),(52,48,46));d=ImageDraw.Draw(im);d.rectangle([0,0,W,430],fill=(150,180,210));r=coche(im,380,90,0.9,(120,120,130),'0000 YYY')
    d.rectangle([0,430,W,H],fill=(40,36,34));d.ellipse([180,520,520,860],outline=(15,15,15),width=40);d.rectangle([700,560,1180,700],fill=(25,25,25))
    save('interior',_fin(im),[r])
    return R
if __name__=='__main__':
    import sys,json;print(json.dumps(fotos(sys.argv[1] if len(sys.argv)>1 else '/tmp/matriculas_fotos'),indent=1))
