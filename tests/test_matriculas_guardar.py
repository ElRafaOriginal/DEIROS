# Matrículas tapadas, PR 2 de #172: los recuadros revisados se guardan en fotos[i].mat del índice de la galería
# (users/{uid}/vehiculos/{idCoche}, fuera de data/main) y se leen al abrir «Enviar fotos». Comprueba: lectura y validación de «mat»
# (válido → no se busca; no válido → como la PR 1), solo se guarda al enviar con «Tapar matrículas» (cancelar o «Sin tapar» no
# guardan), b:[] = revisada sin matrículas, solo cambia el índice (ninguna foto, ni data/main, ni la copia v4), la segunda vez no se
# busca ni se pide revisar, corregir una guardada desde su etiqueta, sustituir o borrar la foto quita su «mat», sin conexión (móvil +
# cola «deiros-fotos», se sube al volver) y la «copia con fotos» (#126) con «mat», sin él (copia antigua) y con «mat» no válido.
# Fotos sintéticas de matriculas_fotos.py (matrículas ficticias). Uso: python3 tests/test_matriculas_guardar.py
import sys,os,copy,time
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from galeria_comun import *
import matriculas_fotos as MF
FT=MF.fotos(os.path.join(TMP,'matriculas'))
def jpg(path,q=80):
    im=Image.open(path).convert('RGB');b=io.BytesIO();im.save(b,'JPEG',quality=q)
    return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode(),th(im),len(b.getvalue())//1024
POS={1:'frente',2:'esquinazo',3:'noche',4:'cartel',5:'vacia',7:'interior'}
SV3={'rev':True,'b':[{'x':0.05,'y':0.05,'w':0.2,'h':0.06}]}                       # guardada y válida
BAD={4:{'rev':True,'b':[{'x':0.9,'y':0.2,'w':0.3,'h':0.04}]},5:{'rev':'si','b':[]}}  # no válidas: se ignoran
SEED={};G1=[]
for pos,n in POS.items():
    big,tb,kb=jpg(FT[n][0]);fid='m%d'%pos
    SEED['users/demo/vehiculos/v1/fotos/'+fid]={'v':1,'vid':'v1','pos':pos,'at':'2026-11-10T10:00:00.000Z','kb':kb,'img':big}
    f={'id':fid,'pos':pos,'at':'2026-11-10T10:00:00.000Z','kb':kb,'th':tb}
    if pos==3:f['mat']=copy.deepcopy(SV3)
    if pos in BAD:f['mat']=copy.deepcopy(BAD[pos])
    G1.append(f)
SEED['users/demo/vehiculos/v1']={'v':1,'vid':'v1','kb':sum(f['kb'] for f in G1),'fotos':G1,'subida':{'seconds':1}}
FOTOS0={k:v['img'] for k,v in SEED.items() if '/fotos/' in k}
def tags(pg):return pg.evaluate("[...document.querySelectorAll('#gxSG .mt-tag')].map(b=>b.textContent.trim())")
def btn(pg):return pg.evaluate("(document.querySelector('#gxSB .btn-pri')||{}).textContent||''").strip()
def done(pg,t=90000):pg.wait_for_function("(()=>{const b=document.querySelector('#gxSB .btn-pri');return b&&!/Buscando|Preparando/.test(b.textContent)})()",timeout=t);wait(pg,300)
def st(pg):return pg.evaluate("Object.fromEntries(_mt.F.map(f=>[f.pos,{s:_mt.B[f.id].s,rev:_mt.B[f.id].rev,b:_mt.B[f.id].b}]))")
def mats(pg):return pg.evaluate("Object.fromEntries(_mt.F.map(f=>[f.pos,_mtMat(_mt.B[f.id])]))")
def send_open(pg):
    pg.evaluate("window.__MC.det=0");info(pg,'v1');wait(pg,800)
    pg.locator('#gxSec .gx-b button',has_text='Enviar fotos').click();wait(pg,300);done(pg)
def listo(pg,p):pg.evaluate("p=>_mtEdit(p)",p);wait(pg,500);pg.locator('#mtE button',has_text='Listo').click();wait(pg,250)
def revisa_todo(pg):
    for k in [k for k,v in st(pg).items() if v['s'] in ('dud','err') and not v['rev']]:listo(pg,int(k))
def enviar(pg):
    n=pg.evaluate("window.__SH.length");pg.locator('#gxSB .btn-pri').click();pg.wait_for_function("n=>window.__SH.length>n",arg=n,timeout=30000);wait(pg,500)
def vacia(pg,ms=20000):
    t=time.time()
    while time.time()-t<ms/1000:
        if qn(pg)==0 and not pg.evaluate("_fx.busy"):return True
        pg.evaluate("_fxKick(true)");wait(pg,600)
    return False
def vops(pg):return [k for k in pg.evaluate("window.__FSOPS") if '/vehiculos/' in k]
def idx(pg):return fs(pg,'users/demo/vehiculos/v1')
def imat(I):return {f['pos']:f.get('mat') for f in I['fotos']}
def shot(pg,name):
    if SHOTS:pg.screenshot(path=os.path.join(SHOTS,name))
def nomat(o):return '"mat"' not in json.dumps(o)
with sync_playwright() as p:
    br=H.launch(p)
    ctx,pg=new_page(br,NEW,seed=SEED,old=False)
    pg.evaluate("window.__MC={det:0};const _d=_mtDetect;_mtDetect=function(){window.__MC.det++;return _d.apply(this,arguments)};0")
    M0=pg.evaluate("JSON.stringify(window.__FS['users/demo/data/main'])");V40=bko(pg)
    # ───────────── 0 · Formato y validación
    r=pg.evaluate("""[_mtSaved({mat:{rev:true,b:[{x:0.1,y:0.2,w:0.3,h:0.04}]}}),_mtSaved({mat:{rev:true,b:[]}}),_mtSaved({}),_mtSaved(null),
      _mtSaved({mat:'x'}),_mtSaved({mat:{rev:1,b:[]}}),_mtSaved({mat:{rev:true,b:{}}}),_mtSaved({mat:{rev:true,b:[{x:NaN,y:0,w:0.1,h:0.1}]}}),
      _mtSaved({mat:{rev:true,b:[{x:'0.1',y:0,w:0.1,h:0.1}]}}),_mtSaved({mat:{rev:true,b:[{x:0.1,y:0.1,w:0,h:0.1}]}}),
      _mtSaved({mat:{rev:true,b:Array(7).fill({x:0.1,y:0.1,w:0.1,h:0.1})}}),
      _mtFromMat(_mtMat({b:[{x:0.66666,y:0.94444,w:0.33334,h:0.05556,c:0.9}]})),_mtMat({b:Array(8).fill({x:0.1,y:0.1,w:0.1,h:0.1})}).b.length]""")
    ok('_mtSaved: válido → sus recuadros; revisada sin matrículas → b:[]',r[0]=={'rev':True,'b':[{'x':0.1,'y':0.2,'w':0.3,'h':0.04}]} and r[1]=={'rev':True,'b':[]},r[:2])
    ok('_mtSaved: sin «mat», foto nula, texto, rev≠true, b no lista, NaN, número en texto, ancho 0 o 7 recuadros → null (como la PR 1)',all(x is None for x in r[2:11]),r[2:11])
    ok('_mtMat redondea sin salirse de la foto (x+w ≤ 1 tras redondear: se vuelve a leer) y guarda como mucho 6',r[11] is not None and r[12]==6,r[11:])
    # ───────────── 1 · Leer: la 3 (guardada) no se busca; la 4 y la 5 («mat» no válido) se buscan como siempre
    send_open(pg);S=st(pg);T=tags(pg)
    ok('Foto 3 con «mat» válido: estado guardado, revisada y con sus recuadros («1 tapada»)',S['3']['s']=='sv' and S['3']['rev'] and S['3']['b']==SV3['b'] and T[2]=='1 tapada',(S['3'],T))
    ok('Fotos 4 y 5 con «mat» no válido: se buscan (no «sv»)',S['4']['s']!='sv' and S['5']['s']!='sv',(S['4']['s'],S['5']['s']))
    ok('Detector solo en 1, 2, 4 y 5 (4 veces; la 3 guardada y la 7 interior no)',pg.evaluate("window.__MC.det")==4,pg.evaluate("window.__MC.det"))
    ok('Miniatura de la 3 ya tapada al abrir la hoja',pg.evaluate("document.querySelector('#gxSG img[data-f=\"m3\"]').src")!=G1[2]['th'])
    pg.locator('#mtT3').click();wait(pg,600)
    ok('Editor de una guardada: «Revisada en otro envío: si la cambias, se guarda al enviar.»','Revisada en otro envío: si la cambias, se guarda al enviar.' in pg.evaluate("document.getElementById('mtEM').textContent"),pg.evaluate("document.getElementById('mtEM').textContent"))
    shot(pg,'mat2-2-editor-guardada.png')
    pg.locator('#mtE button',has_text='Listo').click();wait(pg,300)
    ok('Abrir la hoja y el editor no escribe nada en la nube',not vops(pg))
    # ───────────── 2 · Revisar y cancelar, o enviar «Sin tapar»: no se guarda
    listo(pg,1);listo(pg,5);revisa_todo(pg);pg.evaluate("closeSheet()");wait(pg,800)
    ok('Revisar y «Cancelar»: no se guarda nada',not vops(pg) and qn(pg)==0)
    send_open(pg);listo(pg,1)
    pg.locator('#mtSeg button',has_text='Sin tapar').click();done(pg);enviar(pg);wait(pg,800)
    ok('Revisar y enviar «Sin tapar»: no se guarda nada',not vops(pg) and qn(pg)==0 and imat(idx(pg))[1] is None)
    # ───────────── 3 · Enviar con «Tapar»: se guarda el «mat» de cada foto revisada, solo en el índice
    send_open(pg);listo(pg,1);listo(pg,5);listo(pg,7);revisa_todo(pg);done(pg)
    S=st(pg);MT=mats(pg);RV=sorted(int(k) for k,v in S.items() if v['rev'])
    ok('Todo revisado: «Enviar 6 fotos»',btn(pg)=='Enviar 6 fotos',btn(pg))
    pg.locator('#gxSG label').nth(5).click();wait(pg,200)   # la 07 sin marcar: revisada, se guarda igual
    enviar(pg);ok('Se sube la cola',vacia(pg))
    I=idx(pg);IM=imat(I)
    ok('«mat» en las fotos revisadas %s y en ninguna otra'%RV,sorted(k for k,v in IM.items() if v)==RV,IM)
    ok('Cada «mat» = sus recuadros revisados (4 decimales, sin confianza)',all(IM[k]==MT[str(k)] for k in RV),[(k,IM[k],MT[str(k)]) for k in RV])
    ok('Foto 5 revisada sin matrículas → mat {rev:true,b:[]}; la 7 interior también',IM[5]=={'rev':True,'b':[]} and IM[7]=={'rev':True,'b':[]},(IM[5],IM[7]))
    ok('Foto 3 (ya guardada, sin cambios) conserva su «mat»',IM[3]==SV3,IM[3])
    ok('El resto de cada foto, igual (id, posición, fecha, tamaño, miniatura) y el mismo kb',[{k:v for k,v in f.items() if k!='mat'} for f in I['fotos']]==[{k:v for k,v in f.items() if k!='mat'} for f in G1] and I['kb']==SEED['users/demo/vehiculos/v1']['kb'])
    ok('En la nube solo se escribe el índice de v1 (ninguna foto) y las fotos no cambian',set(vops(pg))=={'users/demo/vehiculos/v1'} and all(fs(pg,k)['img']==v for k,v in FOTOS0.items()),vops(pg))
    ok('data/main sin cambios y copia v4 idéntica (sin «mat»)',pg.evaluate("JSON.stringify(window.__FS['users/demo/data/main'])")==M0 and bko(pg)==V40 and nomat(json.loads(bko(pg))))
    # ───────────── 4 · Segunda vez: las guardadas no se buscan ni piden revisión; sin cambios no se escribe
    n0=len(vops(pg));pg.evaluate("window.__SH=[]")
    send_open(pg);S=st(pg)
    NB=len([k for k in (1,2,4,5) if k not in RV])
    ok('Guardadas %s: estado «sv», sin «Revisa»; el detector solo en las demás (%d)'%(RV,NB),all(S[str(k)]['s']=='sv' for k in RV) and pg.evaluate("window.__MC.det")==NB and 'Revisa' not in tags(pg),(S,pg.evaluate("window.__MC.det"),tags(pg)))
    ok('Listo para enviar sin revisar nada: «Enviar 6 fotos»',btn(pg)=='Enviar 6 fotos',btn(pg))
    pg.evaluate("document.getElementById('SH').scrollTop=0");wait(pg,200);shot(pg,'mat2-1-hoja-guardadas.png')
    enviar(pg);wait(pg,800);pg.evaluate("_fxKick(true)");wait(pg,800)
    ok('Enviar otra vez sin cambios: 6 fotos y ninguna escritura',pg.evaluate("window.__SH[0].n")==6 and len(vops(pg))==n0 and qn(pg)==0)
    # ───────────── 5 · Corregir una guardada desde su etiqueta: se guarda el cambio al enviar
    send_open(pg);pg.locator('#mtT5').click();wait(pg,600)
    pg.locator('#mtE button',has_text='Añadir').click();wait(pg,200);pg.locator('#mtE button',has_text='Listo').click();wait(pg,300)
    ok('La 5 corregida: «1 tapada»',tags(pg)[4]=='1 tapada',tags(pg))
    m5=mats(pg)['5'];enviar(pg);vacia(pg)
    ok('Al enviar se guarda la corrección (la 5 con 1 recuadro)',imat(idx(pg))[5]==m5 and len(m5['b'])==1,imat(idx(pg))[5])
    # ───────────── 6 · Sustituir o borrar la foto: su «mat» desaparece con ella
    pg.evaluate("closeSheet();_gxView('v1',1)");wait(pg,300)
    with pg.expect_file_chooser() as fc:pg.locator('#gxV button',has_text='Repetir').click()
    fc.value.set_files(FOT[1]);pg.wait_for_function("()=>!_gx.busy&&_fx.A['veh:v1'].fotos.find(f=>f.pos===1).id!=='m1'",timeout=30000);wait(pg,300)
    pg.evaluate("_gxVClose()");pg.evaluate("_gxRemove('v1',5)");wait(pg,500);vacia(pg)
    I=idx(pg);f1=[f for f in I['fotos'] if f['pos']==1][0]
    ok('Foto 1 sustituida: la nueva sin «mat» y la antigua fuera (índice y nube)',f1['id']!='m1' and 'mat' not in f1 and fs(pg,'users/demo/vehiculos/v1/fotos/m1') is None,f1.get('mat'))
    ok('Foto 5 borrada: fuera del índice con su «mat»',5 not in imat(I),sorted(imat(I)))
    send_open(pg);S=st(pg)
    ok('La nueva foto 1 se busca como siempre (no «sv»)',S['1']['s']!='sv',S['1'])
    pg.evaluate("closeSheet()")
    # ───────────── 7 · Sin conexión: se guarda en el móvil y en la cola, y se sube al volver
    I0=idx(pg);ctx.set_offline(True);wait(pg,300)
    send_open(pg);listo(pg,2);listo(pg,1);revisa_todo(pg);done(pg);m2=mats(pg)['2'];enviar(pg);wait(pg,1000)
    q=pg.evaluate("_fxGet('q','demo|a:veh:v1').then(i=>i?i.doc:null)");loc=pg.evaluate("_fxGet('acta','demo|veh:v1')")
    ok('Sin red: la nube no cambia',idx(pg)==I0)
    ok('Sin red: el índice con el «mat» de la 2 en el móvil (IndexedDB) y en la cola',q and loc and imat(q)[2]==m2 and imat(loc)[2]==m2,(q and imat(q)[2]))
    send_open(pg)
    ok('Sin red, al volver a abrir: la 2 ya guardada («sv»)',st(pg)['2']['s']=='sv')
    pg.evaluate("closeSheet()");ctx.set_offline(False);wait(pg,500)
    ok('Al volver la red se sube y la nube tiene el «mat» de la 2',vacia(pg) and imat(idx(pg))[2]==m2,imat(idx(pg)))
    # ───────────── 8 · Copia con fotos (#126): lleva «mat» y al restaurar se recupera; antigua o no válida, sin romper
    IC=idx(pg);pg.evaluate("openBackup()");wait(pg,300)
    with pg.expect_download(timeout=60000) as dl:pg.locator('#SC button',has_text='Exportar copia con fotos').click()
    wait(pg,800);BK=json.load(open(dl.value.path(),encoding='utf-8'));e1=[e for e in BK['fotosGaleria'] if e['id']=='veh:v1'][0]
    ok('La copia con fotos lleva el «mat» de cada foto (igual que la nube)',imat(e1['galeria'])==imat(IC),imat(e1['galeria']))
    ok('La copia v4 de esa copia no lleva «mat»',nomat({k:v for k,v in BK.items() if k not in ('fotosGaleria',)}))
    ctx.close()
    B2=copy.deepcopy(BK);g2=[e for e in B2['fotosGaleria'] if e['id']=='veh:v1'][0]['galeria']
    for f in g2['fotos']:
        if f['pos']==2:f['mat']={'rev':True,'b':[{'x':2,'y':0,'w':0.1,'h':0.1}]}   # no válido
        if f['pos']==3:f.pop('mat',None)                                           # copia antigua (sin «mat»)
    FB=os.path.join(TMP,'copia_mat.json');json.dump(B2,open(FB,'w',encoding='utf-8'))
    ctx,pg=new_page(br,NEW,old=False)
    pg.evaluate("window.__MC={det:0};const _d=_mtDetect;_mtDetect=function(){window.__MC.det++;return _d.apply(this,arguments)};0")
    pg.evaluate("window.__CF=[];window.__toasts=[];openBackup()");wait(pg,300)
    pg.set_input_files('#SC input[type=file][accept=\".json\"]',FB);wait(pg,2500)
    ok('Restaurar: se sube todo',vacia(pg))
    IR=imat(idx(pg));EX={k:v for k,v in imat(IC).items() if k not in (2,3)}
    ok('Restaurado: cada foto con su «mat» de la copia; la 2 («mat» no válido) y la 3 (sin «mat») sin él',{k:v for k,v in IR.items() if v}==EX and IR.get(2) is None and IR.get(3) is None,IR)
    ok('Restaurado: las 5 fotos de la galería y un aviso de restauración normal',sorted(IR)==sorted(imat(IC)) and any('Galería: 5 fotos restauradas en 1 coche' in x for x in pg.evaluate("window.__toasts||[]")),pg.evaluate("window.__toasts||[]"))
    pg.evaluate("closeSheet()");send_open(pg);S=st(pg)
    ok('Tras restaurar, las fotos con «mat» no se buscan (sv) y la 2 y la 3 sí',all(S[str(k)]['s']=='sv' for k in EX) and S['2']['s']!='sv' and S['3']['s']!='sv',S)
    ok('Copia v4 tras restaurar, sin «mat»',nomat(json.loads(bko(pg))))
    ctx.close()
    br.close()
H.fin()
