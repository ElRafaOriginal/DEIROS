# Matrículas tapadas al «Enviar fotos» de la galería del coche (#172, PR 1): detector en el móvil (YOLOv9-t de matrículas en
# modelos/matriculas.onnx + onnxruntime-web desde la caché de pruebas), etiquetas de la hoja, editor de recuadros (mover, cambiar
# tamaño, quitar y añadir), bloqueo de «Revisa», «Sin tapar», censura irreversible en el fichero enviado (solo quedan 3 colores
# medios por recuadro), la foto guardada no cambia, primera vez sin conexión, después sin conexión desde la caché, detector que no
# coincide con su SHA-256 y las actas de entrega y devolución sin tocar. Fotos sintéticas de matriculas_fotos.py (matrículas
# ficticias, nada real). Guardar y leer «mat» (PR 2) se prueba a fondo en test_matriculas_guardar.py; aquí, que al enviar tapado solo
# cambia el «mat» de las fotos revisadas y que la segunda vez no se buscan. Uso: python3 tests/test_matriculas.py
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from galeria_comun import *
import matriculas_fotos as MF
FT=MF.fotos(os.path.join(TMP,'matriculas'))
def jpg(path,q=80):
    im=Image.open(path).convert('RGB');b=io.BytesIO();im.save(b,'JPEG',quality=q);big='data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
    t=im.copy();t.thumbnail((240,240));return big,th(im),len(b.getvalue())//1024
# Galería de v1 en la nube: 1 frente, 2 esquinazo (2 matrículas, de lado), 3 noche, 4 cartel (falsos positivos), 5 calle vacía, 7 interior
POS={1:'frente',2:'esquinazo',3:'noche',4:'cartel',5:'vacia',7:'interior'}
SEEDM={};G1=[];IMG={}
for pos,n in POS.items():
    big,tb,kb=jpg(FT[n][0]);fid='m%d'%pos;IMG[pos]=big
    SEEDM['users/demo/vehiculos/v1/fotos/'+fid]={'v':1,'vid':'v1','pos':pos,'at':'2026-11-10T10:00:00.000Z','kb':kb,'img':big}
    G1.append({'id':fid,'pos':pos,'at':'2026-11-10T10:00:00.000Z','kb':kb,'th':tb})
SEEDM['users/demo/vehiculos/v1']={'v':1,'vid':'v1','kb':sum(f['kb'] for f in G1),'fotos':G1,'subida':{'seconds':1}}
# Acta de entrega de b3 (v3) con una foto en la que se ve una matrícula: las actas NO se tapan
ab,at_,akb=jpg(FT['frente'][0],70)
SEEDM['users/demo/actas/b3__entrega']={'v':1,'bid':'b3','vid':'v3','fase':'entrega','at':'2026-10-19T20:00:00.000Z','km':140100,'combustible':'Lleno (100%)','lugar':'Pinto','nota':'','keep':False,'kb':akb,
  'fotos':[{'id':'ae1','tipo':'frontal','n':1,'at':'2026-10-19T20:00:00.000Z','nota':'','kb':akb,'th':at_}],'subida':{'seconds':1}}
SEEDM['users/demo/actas/b3__entrega/fotos/ae1']={'v':1,'bid':'b3','fase':'entrega','tipo':'frontal','at':'2026-10-19T20:00:00.000Z','kb':akb,'img':ab}
DET={'n':0,'block':False,'bad':False}
def open_ctx(b):
    ctx,pg=new_page(b,NEW,seed=SEEDM,old=False)
    base=H.make_route(STUB);ctx.unroute('**/*')
    def route(r):
        u=r.request.url
        if u.startswith('https://cdn.jsdelivr.net/npm/onnxruntime-web@') or u==H.MODELO_URL:
            DET['n']+=1
            if DET['block']:return r.abort('internetdisconnected')
            if DET['bad'] and u==H.MODELO_URL:
                b0=open(H.MODELO,'rb').read();return r.fulfill(body=b0[:-1]+bytes([b0[-1]^1]),content_type='application/octet-stream',headers={'Access-Control-Allow-Origin':'*'})
        return base(r)
    ctx.route('**/*',route)
    pg.evaluate("window.__MC={det:0,cen:0};const _d=_mtDetect;_mtDetect=function(){window.__MC.det++;return _d.apply(this,arguments)};const _c=_mtCensor;_mtCensor=function(){window.__MC.cen++;return _c.apply(this,arguments)};0")
    return ctx,pg
def tags(pg):return pg.evaluate("[...document.querySelectorAll('#gxSG .mt-tag')].map(b=>b.textContent.trim())")
def btn(pg):return pg.evaluate("(document.querySelector('#gxSB .btn-pri')||{}).textContent||''").strip()
def done(pg,t=90000):pg.wait_for_function("(()=>{const b=document.querySelector('#gxSB .btn-pri');return b&&!/Buscando|Preparando/.test(b.textContent)})()",timeout=t);wait(pg,300)
def st(pg):return pg.evaluate("Object.fromEntries(_mt.F.map(f=>[f.pos,{s:_mt.B[f.id].s,rev:_mt.B[f.id].rev,b:_mt.B[f.id].b}]))")
def send_open(pg):
    info(pg,'v1');wait(pg,1500)
    pg.locator('#gxSec .gx-b button',has_text='Enviar fotos').click();wait(pg,300)
def cubre(boxes,r,W=1280,H=960,tol=4):
    # algún recuadro (relativo) tapa entera la matrícula r (px)
    return any(b['x']*W<=r[0]+tol and b['y']*H<=r[1]+tol and (b['x']+b['w'])*W>=r[2]-tol and (b['y']+b['h'])*H>=r[3]-tol for b in boxes)
def edges(im):
    g=im.convert('L');px=g.load();w,h=g.size
    return sum(abs(px[x+1,y]-px[x,y]) for y in range(h) for x in range(w-1))/max(1,(w-1)*h)
def vdev(im):
    # variación dentro de cada columna (lo que queda de las letras): media de |píxel − media de su columna|
    g=im.convert('L');px=g.load();w,h=g.size;s=0
    for x in range(w):
        c=[px[x,y] for y in range(h)];m=sum(c)/h;s+=sum(abs(v-m) for v in c)/h
    return s/max(1,w)
def shot(pg,name):
    if SHOTS:pg.screenshot(path=os.path.join(SHOTS,name))
with sync_playwright() as p:
    br=H.launch(p)
    ok('Modelo en el repo: modelos/matriculas.onnx (%s)'%H.MODELO,bool(H.MODELO) and os.path.getsize(H.MODELO)<10*1024*1024)
    import hashlib
    ok('SHA-256 del modelo = el de MT_CFG',hashlib.sha256(open(H.MODELO,'rb').read()).hexdigest()=='746fdd358ec110418775d7c9d8d07910d48b1a21471f92bf4421f6510d6daade')
    ok('onnxruntime-web en la caché de pruebas (tests/.cache)',H.vendor.have('ort.wasm.bundle.min.mjs') and H.vendor.have('ort-wasm-simd-threaded.wasm'))
    # ───────────── 0 · Formato preparado para la PR 2 (sin guardar nada todavía)
    ctx,pg=open_ctx(br)
    M0=pg.evaluate("JSON.stringify(window.__FS['users/demo/data/main'])");IDX0=json.dumps(fs(pg,'users/demo/vehiculos/v1'),sort_keys=True)
    r=pg.evaluate("[_mtMat({b:[{x:0.123456,y:0.5,w:0.2,h:0.05,c:0.8}]}),_mtFromMat({rev:true,b:[{x:0.1,y:0.2,w:0.3,h:0.04}]}),_mtFromMat({rev:true,b:[{x:0.9,y:0.2,w:0.3,h:0.04}]}),_mtFromMat({b:[]}),_mtFromMat({rev:true,b:[]}),_mtSaved({mat:{rev:true,b:[]}})]")
    ok('_mtMat: {rev:true,b:[{x,y,w,h}]} con 4 decimales y sin confianza',r[0]=={'rev':True,'b':[{'x':0.1235,'y':0.5,'w':0.2,'h':0.05}]},r[0])
    ok('_mtFromMat: válido, fuera de la foto (null), sin rev (null), lista vacía (revisada sin matrículas)',r[1]=={'rev':True,'b':[{'x':0.1,'y':0.2,'w':0.3,'h':0.04}]} and r[2] is None and r[3] is None and r[4]=={'rev':True,'b':[]},r[1:5])
    ok('PR 2: _mtSaved lee «mat» válido (revisada sin matrículas)',r[5]=={'rev':True,'b':[]},r[5])
    # ───────────── 1 · Primera vez sin conexión: sin detector, las fotos 1–5 en «Revisa» y Enviar no deja seguir
    DET['block']=True
    send_open(pg);done(pg)
    T=tags(pg)
    ok('Sin detector: etiquetas «Revisa» en 1–5 e «Interior» en la 7 (%s)'%T,T==['Revisa']*5+['Interior'],T)
    ok('Aviso «hace falta conexión la primera vez» y «Revisa 5 fotos para enviar»','hace falta conexión la primera vez' in pg.evaluate("document.getElementById('gxSB').textContent") and btn(pg)=='Revisa 5 fotos para enviar',btn(pg))
    ok('Etiquetas con texto e icono y de al menos 44 px',pg.evaluate("[...document.querySelectorAll('#gxSG .mt-tag')].every(b=>b.querySelector('svg')&&b.getBoundingClientRect().height>=44)"))
    ok('El texto más largo de una etiqueta cabe entero a 390 px («6 tapadas»)',pg.evaluate("(()=>{const b=document.getElementById('mtT1'),s=b.querySelector('span'),o=s.textContent;s.textContent='6 tapadas';const r=s.scrollWidth<=s.clientWidth+1;s.textContent=o;return r})()"))
    pg.evaluate("document.getElementById('SH').scrollTop=0");wait(pg,200);shot(pg,'mat1-3-revisa.png')
    pg.locator('#gxSB .btn-pri').click();wait(pg,500)
    ok('«Revisa…» no comparte: abre el editor en la foto 01',pg.evaluate("window.__SH.length")==0 and pg.evaluate("!!document.getElementById('mtE')") and pg.evaluate("_mt.ep")==1)
    pg.evaluate("_gxSendGo()");wait(pg,300)
    ok('_gxSendGo con fotos en «Revisa» tampoco comparte',pg.evaluate("window.__SH.length")==0)
    pg.locator('#mtE button',has_text='Añadir').click();wait(pg,200)
    ok('Añadir: un recuadro con forma de matrícula en el centro, seleccionado',pg.evaluate("_mtCur().b.length")==1 and pg.evaluate("_mt.sel")==0 and pg.evaluate("!!document.querySelector('#mtBx .mt-b.on .mt-h')"))
    pg.locator('#mtE button',has_text='Listo').click();wait(pg,600)
    T=tags(pg)
    ok('Listo: la 01 queda revisada («1 tapada») y faltan 4',T[0]=='1 tapada' and btn(pg)=='Revisa 4 fotos para enviar',(T,btn(pg)))
    # «Sin tapar»: se puede enviar sin revisar; el fichero va sin tapar
    pg.locator('#mtSeg button',has_text='Sin tapar').click();done(pg)
    ok('«Sin tapar»: «Enviar 6 fotos sin tapar», sin bloqueo',btn(pg)=='Enviar 6 fotos sin tapar' and not pg.evaluate("document.querySelector('#gxSB .btn-pri').disabled"),btn(pg))
    pg.locator('#gxSB .btn-pri').click();pg.wait_for_function("window.__SH.length>0",timeout=20000)
    sh=pg.evaluate("window.__SH[0]");s1=img_of(sh['first']).convert('RGB');o1=img_of(IMG[1]).convert('RGB');r1=FT['frente'][1][0]
    ok('Sin tapar: 6 fotos y la matrícula de la 01 se ve igual que en la guardada',sh['n']==6 and edges(s1.crop(r1))>0.6*edges(o1.crop(r1)),(sh['n'],round(edges(s1.crop(r1)),1),round(edges(o1.crop(r1)),1)))
    ok('Sin detector: se intenta cargar una sola vez en la hoja (1 búsqueda, ≤ 3 peticiones)',pg.evaluate("window.__MC.det")==1 and DET['n']<=3,(pg.evaluate("window.__MC.det"),DET['n']))
    # ───────────── 2 · Con conexión: descarga (una vez), busca y propone recuadros
    DET['block']=False;DET['n']=0;pg.evaluate("window.__SH=[];window.__MC.det=0")
    send_open(pg)
    ok('La hoja empieza siempre en «Tapar matrículas»',pg.evaluate("document.querySelector('#mtSeg button[aria-pressed=true]').textContent.trim()")=='Tapar matrículas')
    done(pg)
    S=st(pg);T=tags(pg)
    ok('Detector descargado: 3 ficheros (motor, wasm y modelo)',DET['n']==3,DET['n'])
    ok('Caché «deiros-detector-v1» con los 3 ficheros',pg.evaluate("caches.open('deiros-detector-v1').then(c=>c.keys()).then(k=>k.length)")==3)
    ok('01 frente: 1 recuadro que tapa la matrícula',len(S['1']['b'])==1 and cubre(S['1']['b'],FT['frente'][1][0]),S['1'])
    ok('02 esquinazo: tapa las 2 matrículas (de lado y lejos)',cubre(S['2']['b'],FT['esquinazo'][1][0]) and cubre(S['2']['b'],FT['esquinazo'][1][1]),S['2'])
    ok('03 noche: 1 recuadro que tapa la matrícula',cubre(S['3']['b'],FT['noche'][1][0]),S['3'])
    ok('05 calle vacía: ninguna («Ninguna»)',S['5']['b']==[] and T[4]=='Ninguna',(S['5'],T[4]))
    ok('07 interior: no se busca aunque se vea una matrícula («Interior»)',S['7']['s']=='int' and S['7']['b']==[] and T[5]=='Interior',S['7'])
    ok('Detector llamado solo en las fotos 1–5 (5 veces)',pg.evaluate("window.__MC.det")==5,pg.evaluate("window.__MC.det"))
    ok('Estado = confianza: «dud» si algún recuadro < 50 %, si no «ok»/«none»',all((v['s']=='dud')==any(b['c']<0.5 for b in v['b']) for k,v in S.items() if k!='7'),{k:(v['s'],[b['c'] for b in v['b']]) for k,v in S.items()})
    rv=[k for k,v in S.items() if v['s']=='dud']
    ok('Etiqueta «Revisa» exactamente en las dudosas %s'%rv,all((T[list(POS).index(int(k))]=='Revisa')==(k in rv) for k in S),T)
    if SHOTS:pg.evaluate("document.getElementById('SH').scrollTop=0");wait(pg,200);shot(pg,'mat1-1-lista.png')
    # Bloqueo de «Revisa» con todas dudosas (umbral 0,99): el botón lleva a la primera; al revisarlas, Enviar
    pg.evaluate("closeSheet();MT_CFG.dud=0.99");send_open(pg);done(pg)
    n_rv=len([t for t in tags(pg) if t=='Revisa'])
    ok('Umbral 0,99: «Revisa» en las 4 con recuadros y «Revisa 4 fotos para enviar»',n_rv==4 and btn(pg)=='Revisa 4 fotos para enviar',(tags(pg),btn(pg)))
    pg.locator('#gxSB .btn-pri').click();wait(pg,400)
    ok('El botón abre la primera dudosa (01) y no comparte',pg.evaluate("_mt.ep")==1 and pg.evaluate("window.__SH.length")==0)
    ok('Editor: «Matrícula dudosa (…%)», recuadro discontinuo','Matrícula dudosa' in pg.evaluate("document.getElementById('mtEM').textContent") and pg.evaluate("!!document.querySelector('#mtBx .mt-b.d')"))
    for _ in range(4):pg.locator('#mtE button[aria-label="Foto siguiente"]').click();wait(pg,250)
    pg.locator('#mtE button',has_text='Listo').click();wait(pg,400)
    ok('Al pasar por las fotos con ‹ › y «Listo» quedan revisadas: Enviar',btn(pg).startswith('Enviar 6 fotos') and 'Revisa' not in tags(pg),(btn(pg),tags(pg)))
    pg.evaluate("closeSheet();MT_CFG.dud=0.5")
    # ───────────── 3 · Editor: mover, cambiar tamaño, quitar y añadir (04 cartel: falsos positivos)
    DET['n']=0;send_open(pg);done(pg);DET0=DET['n']
    ok('Segunda vez: el detector sale de la caché (0 descargas)',DET0==0,DET0)
    n4=len(st(pg)['4']['b'])
    pg.locator('#mtT4').click();wait(pg,700)
    ok('Editor de la 04: foto, %d recuadros y botones de 44 px'%n4,pg.evaluate("document.querySelectorAll('#mtBx .mt-b').length")==n4 and min(pg.evaluate("[...document.querySelectorAll('#mtE button')].map(b=>b.getBoundingClientRect().height)"))>=44)
    def bx(i):return pg.evaluate("i=>Object.assign({},_mtCur().b[i])",i)
    def rect(i):return pg.evaluate("i=>{const r=document.querySelector('#mtBx .mt-b[data-i=\"'+i+'\"]').getBoundingClientRect();return [r.x,r.y,r.width,r.height]}",i)
    IW=pg.evaluate("document.getElementById('mtImg').getBoundingClientRect().width")
    if n4:
        b0=bx(0);x,y,w,h=rect(0);v0=pg.evaluate("_mt.ver['m4']")
        pg.mouse.move(x+w/2,y+h/2);pg.mouse.down();pg.mouse.move(x+w/2+20,y+h/2+10,steps=5);pg.mouse.move(x+w/2+40,y+h/2+20,steps=5);pg.mouse.up();wait(pg,300)
        b1=bx(0)
        ok('Mover: arrastrar el recuadro 40 px a la derecha (Δx ≈ %.3f)'%(b1['x']-b0['x']),abs((b1['x']-b0['x'])-40/IW)<0.01 and abs(b1['w']-b0['w'])<1e-6 and pg.evaluate("_mt.ver['m4']")>v0,(b0,b1))
        hs=pg.evaluate("[...document.querySelectorAll('#mtBx .mt-b.on .mt-h')].map(h=>{const r=h.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width,r.height]})")
        ok('Recuadro seleccionado: 4 tiradores con zona táctil de 44 px',len(hs)==4 and all(h[2]>=44 and h[3]>=44 for h in hs),hs)
        se=hs[3];pg.mouse.move(se[0],se[1]);pg.mouse.down();pg.mouse.move(se[0]+30,se[1]+12,steps=6);pg.mouse.up();wait(pg,300)
        b2=bx(0)
        ok('Cambiar tamaño (tirador abajo a la derecha): más ancho y más alto, misma esquina de arriba',b2['w']>b1['w']+0.015 and b2['h']>b1['h']+0.005 and abs(b2['x']-b1['x'])<1e-6 and abs(b2['y']-b1['y'])<1e-6,(b1,b2))
        pg.locator('#mtE button',has_text='Quitar').click();wait(pg,250)
        ok('Quitar: un recuadro menos y nada seleccionado («Quitar» desactivado)',len(pg.evaluate("_mtCur().b"))==n4-1 and pg.evaluate("document.getElementById('mtDel').disabled"))
    while pg.evaluate("_mtCur().b.length"):
        pg.evaluate("_mt.sel=0;_mtBoxes()");pg.locator('#mtE button',has_text='Quitar').click();wait(pg,150)
    ok('Sin recuadros: «Sin matrículas. Si ves alguna, pulsa «Añadir».»','Sin matrículas' in pg.evaluate("document.getElementById('mtEM').textContent"))
    pg.locator('#mtE button',has_text='Añadir').click();wait(pg,200)
    ok('Añadir otra vez: 1 recuadro',pg.evaluate("_mtCur().b.length")==1)
    pg.locator('#mtE button',has_text='Ampliar').click();wait(pg,300)
    ok('Ampliar: la foto a 2,5× con desplazamiento y «Entera»',pg.evaluate("document.getElementById('mtW').classList.contains('z')") and pg.evaluate("document.getElementById('mtW').scrollWidth")>2*pg.evaluate("document.getElementById('mtW').clientWidth") and 'Entera' in pg.evaluate("document.getElementById('mtZ').textContent"))
    pg.locator('#mtE button',has_text='Entera').click();wait(pg,200)
    pg.locator('#mtE button',has_text='Ver cómo sale').click();wait(pg,400)
    ok('«Ver cómo sale»: la foto tapada (lienzo) y sin recuadros',pg.evaluate("!document.getElementById('mtPv').hidden&&document.getElementById('mtBx').hidden") and pg.evaluate("document.getElementById('mtAdd').disabled"))
    pg.locator('#mtE button',has_text='Ver recuadros').click();wait(pg,200)
    pg.locator('#mtE button',has_text='Listo').click();wait(pg,300)
    pg.evaluate("_mtEdit(2)");wait(pg,700);pg.evaluate("_mt.sel=0;_mtBoxes()");wait(pg,300)
    ok('Editor de la 02 (esquinazo): un recuadro por matrícula y el seleccionado con tiradores',pg.evaluate("document.querySelectorAll('#mtBx .mt-b').length")==len(st(pg)['2']['b']) and pg.evaluate("document.querySelectorAll('#mtBx .mt-b.on .mt-h').length")==4)
    shot(pg,'mat1-2-editor.png');pg.locator('#mtE button',has_text='Listo').click();wait(pg,300)
    ok('Al volver: la 04 con «1 tapada» y su miniatura tapada',tags(pg)[3]=='1 tapada' and pg.evaluate("document.querySelector('#gxSG img[data-f=\"m4\"]').src.startsWith('data:image/jpeg')") and pg.evaluate("document.querySelector('#gxSG img[data-f=\"m4\"]').src")!=G1[3]['th'])
    # ───────────── 4 · Enviar tapado: fichero censurado (irreversible) + sello; la foto guardada no cambia
    for k in [k for k,v in st(pg).items() if v['s']=='dud' and not v['rev']]:
        pg.evaluate("p=>_mtEdit(p)",int(k));wait(pg,300);pg.locator('#mtE button',has_text='Listo').click();wait(pg,200)
    done(pg)
    ok('Todo revisado: «Enviar 6 fotos»',btn(pg)=='Enviar 6 fotos',btn(pg))
    S4=st(pg);RV4=sorted(int(k) for k,v in S4.items() if v['rev']);MAT4=pg.evaluate("Object.fromEntries(_mt.F.map(f=>[f.pos,_mtMat(_mt.B[f.id])]))")
    pg.locator('#gxSG label').nth(5).click();wait(pg,200)   # quita la 07 (interior)
    pg.locator('#gxSB .btn-pri').click();pg.wait_for_function("window.__SH.length>0",timeout=20000)
    sh=pg.evaluate("window.__SH[0]")
    ok('Comparte en el mismo toque 5 JPEG (sin la 07)',sh['n']==5 and sh['act'] is not False and sh['names'][0].endswith('-01.jpg'),sh['names'])
    s1=img_of(sh['first']).convert('RGB');o1=img_of(IMG[1]).convert('RGB');r1=FT['frente'][1][0]
    e_s,e_o,v_s,v_o=edges(s1.crop(r1)),edges(o1.crop(r1)),vdev(s1.crop(r1)),vdev(o1.crop(r1))
    ok('Matrícula de la 01 tapada: sin letras (bordes %.1f → %.1f; variación en columna %.1f → %.1f)'%(e_o,e_s,v_o,v_s),e_s<3 and v_s<5 and e_o>15 and v_o>30)
    far=(40,40,300,200)
    ok('Fuera de los recuadros, la foto igual que la guardada',ImageChops.difference(s1.crop(far),o1.crop(far)).convert('L').getextrema()[1]<40)
    crop=s1.crop((s1.size[0]-260,s1.size[1]-70,s1.size[0],s1.size[1])).convert('L');ref=o1.crop((s1.size[0]-260,s1.size[1]-70,s1.size[0],s1.size[1])).convert('L')
    ok('Con el sello «DEIROS» abajo a la derecha',ImageChops.difference(crop,ref).getextrema()[1]>80)
    # Irreversible: el resultado dentro del recuadro solo depende de 3 colores medios (misma salida con la matrícula que con 3 franjas lisas)
    irr=pg.evaluate("""async src=>{const im=await new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.src=src;});
      const mk=()=>{const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);return c;};
      const B=[{x:0.38,y:0.65,w:0.24,h:0.09}],A=mk(),F=mk(),W=A.width,H=A.height,x0=Math.floor(B[0].x*W),y0=Math.floor(B[0].y*H),x1=Math.ceil((B[0].x+B[0].w)*W),y1=Math.ceil((B[0].y+B[0].h)*H),w=x1-x0;
      const g=F.getContext('2d'),d=g.getImageData(x0,y0,w,y1-y0),M=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];
      for(let y=0;y<y1-y0;y++)for(let x=0;x<w;x++){const s=Math.min(2,Math.floor(x*3/w)),i=(y*w+x)*4;M[s][0]+=d.data[i];M[s][1]+=d.data[i+1];M[s][2]+=d.data[i+2];M[s][3]++;}
      for(let y=0;y<y1-y0;y++)for(let x=0;x<w;x++){const s=Math.min(2,Math.floor(x*3/w)),i=(y*w+x)*4;for(let c=0;c<3;c++)d.data[i+c]=Math.round(M[s][c]/M[s][3]);}
      g.putImageData(d,x0,y0);_mtCensor(A,B);_mtCensor(F,B);
      const a=A.getContext('2d').getImageData(x0,y0,w,y1-y0).data,f=F.getContext('2d').getImageData(x0,y0,w,y1-y0).data,o=mk().getContext('2d').getImageData(x0,y0,w,y1-y0).data;let mx=0,mo=0;
      for(let i=0;i<a.length;i+=4)for(let c=0;c<3;c++){mx=Math.max(mx,Math.abs(a[i+c]-f[i+c]));mo=Math.max(mo,Math.abs(a[i+c]-o[i+c]));}return [mx,mo];}""",IMG[1])
    ok('Irreversible: tapar la matrícula o 3 franjas lisas de sus colores medios da lo mismo (dif. máx. %d; con la original %d)'%tuple(irr),irr[0]<=2 and irr[1]>100,irr)
    # La foto guardada no cambia (nube y este móvil); el índice solo gana el «mat» de las fotos revisadas (PR 2)
    wait(pg,800);pg.evaluate("_fxKick(true)");[wait(pg,500) for _ in range(30) if qn(pg) or pg.evaluate("_fx.busy")]
    ok('La foto guardada en la nube no cambia',fs(pg,'users/demo/vehiculos/v1/fotos/m1')['img']==IMG[1])
    ok('Ni la de este móvil (IndexedDB)',pg.evaluate("_fxGet('img','m1').then(x=>x||null)") in (None,IMG[1]))
    I1=fs(pg,'users/demo/vehiculos/v1');I0=json.loads(IDX0)
    ok('Índice: «mat» solo en las fotos revisadas %s (incluida la 07 sin enviar si se revisó), igual que sus recuadros'%RV4,sorted(f['pos'] for f in I1['fotos'] if 'mat' in f)==RV4 and all(f['mat']==MAT4[str(f['pos'])] for f in I1['fotos'] if 'mat' in f),[(f['pos'],f.get('mat')) for f in I1['fotos']])
    ok('Índice: el resto de cada foto igual (id, posición, fecha, tamaño y miniatura)',[{k:v for k,v in f.items() if k!='mat'} for f in I1['fotos']]==I0['fotos'] and I1['kb']==I0['kb'])
    ok('En la nube de la galería solo se escribe el índice (ninguna foto)',set(k for k in pg.evaluate("window.__FSOPS") if '/vehiculos/' in k)=={'users/demo/vehiculos/v1'},[k for k in pg.evaluate("window.__FSOPS") if '/vehiculos/' in k])
    ok('data/main sin cambios',pg.evaluate("JSON.stringify(window.__FS['users/demo/data/main'])")==M0)
    # ───────────── 5 · Después, sin conexión: el detector sale de la caché
    pg.evaluate("window.__SH=[];window.__MC.det=0");DET['block']=True;DET['n']=0;pg.evaluate("_mtFree()")
    send_open(pg);done(pg)
    NB=5-len([p for p in RV4 if p<=5])
    ok('Sin conexión tras la primera descarga: busca desde la caché solo las no revisadas (%d fotos, 0 descargas, sin aviso); las guardadas no se buscan'%NB,pg.evaluate("window.__MC.det")==NB and all(st(pg)[str(p)]['s']=='sv' for p in RV4) and 'hace falta conexión' not in pg.evaluate("document.getElementById('gxSB').textContent") and cubre(st(pg)['1']['b'],FT['frente'][1][0]),(pg.evaluate("window.__MC.det"),DET['n']))
    pg.evaluate("closeSheet()");DET['block']=False
    # ───────────── 6 · Actas: no se tapan ni pasan por el detector
    pg.evaluate("window.__MC={det:0,cen:0};window.__SH=[]");n0=DET['n']
    pg.evaluate("_gxVClose();closeSheet();showBookingById('b3')");wait(pg,2500)
    pg.locator('#fxSec .ac-r',has_text='Entrega').locator('button',has_text='Enviar acta').click()
    pg.wait_for_function("window.__SH.length>0",timeout=30000)
    ok('Enviar acta (con una matrícula en la foto): ni detector ni censura',pg.evaluate("window.__MC")=={'det':0,'cen':0} and DET['n']==n0 and pg.evaluate("window.__SH[0].names[0]").endswith('.pdf'),pg.evaluate("window.__MC"))
    ok('La foto del acta no cambia',fs(pg,'users/demo/actas/b3__entrega/fotos/ae1')['img']==ab)
    ctx.close()
    # ───────────── 7 · Detector que no coincide con su SHA-256: no se usa ni se guarda
    DET['bad']=True;DET['block']=False
    ctx,pg=open_ctx(br);send_open(pg);done(pg)
    ok('Modelo alterado: aviso «no es el esperado», «Revisa» en 1–5 y nada en la caché','no es el esperado' in pg.evaluate("document.getElementById('gxSB').textContent") and tags(pg)==['Revisa']*5+['Interior'] and pg.evaluate("caches.open('deiros-detector-v1').then(c=>c.keys()).then(k=>k.map(r=>r.url).filter(u=>/model/.test(u)).length)")==0,tags(pg))
    ctx.close()
    br.close()
H.fin()
