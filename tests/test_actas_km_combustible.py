# Actas con 7 fotos: «06 Cuadro» → «06 Kilómetros» + «07 Combustible» (petición de Rafael, 12/2026).
# Cubre: acta nueva con 7 huecos (iconos, contador «N de 7», barra del pulgar, Saltar, tocar un hueco vacío, lo guardado en
# users/{uid}/actas/…: clave «tipo» y posición «n», sin campos nuevos en el alquiler), acta antigua con «Cuadro» (6 huecos,
# «6 de 6», visor, ficha, «Repetir» sigue siendo la 06, aviso y borrado a 6 meses), Comparar mixto (entrega antigua y
# devolución nueva) y antiguo, guía en gris en la devolución nueva con entrega antigua, y el acta en PDF (7 fotos, antigua
# con «06 CUADRO» y 7 + 6 daños en 3 páginas, < 1 MB). Fotos sintéticas del arnés. Uso: python3 tests/test_actas_km_combustible.py
import sys,os,json,base64,io,re,subprocess,tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
from PIL import Image
from playwright.sync_api import sync_playwright
NEW=H.INDEX;SHOTS=H.CAPTURAS;d=H.d;iso=H.iso
TMP=tempfile.mkdtemp(prefix='actas7_')
FOTOS=H.fotos_prueba();M=FOTOS+'/'
D=H.datos();VV={v['id']:v for v in D['vehicles']}
NUEVA=['frontal','lat_der','trasera','lat_izq','interior','km','combustible']
VIEJA=['frontal','lat_der','trasera','lat_izq','interior','cuadro']
def b64(path,L=1280):
    im=Image.open(path).convert('RGB');im.thumbnail((L,L));b=io.BytesIO();im.save(b,'JPEG',quality=65 if L>300 else 60)
    return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode(),len(b.getvalue())//1024
ACTAS={}
def acta(bid,fase,tipos,km,comb,at,danos=()):
    F=[];k=0
    for i,t in enumerate(list(tipos)+['dano']*len(danos)):
        src=M+fase+'_'+(t if t!='dano' else 'dano%d'%(1+(k%2)))+'.jpg';big,kb=b64(src);th,_=b64(src,240)
        if t=='dano':k+=1
        f={'id':'%s%s%d'%(bid,fase[0],i),'tipo':t,'n':k if t=='dano' else (VIEJA if 'cuadro' in tipos else NUEVA).index(t)+1,'at':at,'nota':danos[k-1] if t=='dano' else '','kb':kb,'th':th}
        if t=='dano' and fase=='devolucion':f['nuevo']=True
        F.append(f);ACTAS['users/demo/actas/%s__%s/fotos/%s'%(bid,fase,f['id'])]={'v':1,'bid':bid,'fase':fase,'tipo':t,'at':at,'kb':kb,'img':big}
    ACTAS['users/demo/actas/%s__%s'%(bid,fase)]={'v':1,'bid':bid,'vid':'','fase':fase,'at':at,'km':km,'combustible':comb,'lugar':'','nota':'','keep':False,'kb':sum(f['kb'] for f in F),'fotos':F,'subida':{'seconds':1}}
def bk(i,**k):
    b={'id':i,'platform':'sinapp','amount':150,'finance':[],'extras':[],'startTime':'10:00','endTime':'10:00'};b.update(k);return b
# bN7: empieza hoy, sin entregar (acta nueva desde la hoja «Entregar coche»)
VV['v1']['bookings'].append(bk('bN7',startDate=d(0),endDate=d(3),clientName='Lucía Prueba Siete',clientPhone='600 000 077',fianza=200))
# bMIX: entrega ANTIGUA (con Cuadro) y devolución NUEVA (Km + Combustible), ya devuelto
VV['v4']['bookings'].append(bk('bMIX',startDate=d(-9),endDate=d(-7),clientName='Cliente Mixto Ejemplo',clientDni='00000012D',delivered=True,deliveredAt=iso(-9,10,5),kmStart=47000,deliveredFuelLevel='Lleno (100%)',returned=True,returnedAt=iso(-7,10,20),kmEnd=47300,returnedFuelLevel='1/2',fianza=200,fianzaStatus='returned'))
acta('bMIX','entrega',VIEJA,47000,'Lleno (100%)',iso(-9,10,5));acta('bMIX','devolucion',NUEVA,47300,'1/2',iso(-7,10,20))
# bOO: las dos antiguas
VV['v4']['bookings'].append(bk('bOO',startDate=d(-20),endDate=d(-18),clientName='Cliente Antiguo Ambas',delivered=True,deliveredAt=iso(-20),kmStart=46000,deliveredFuelLevel='3/4',returned=True,returnedAt=iso(-18),kmEnd=46200,returnedFuelLevel='3/4'))
acta('bOO','entrega',VIEJA,46000,'3/4',iso(-20));acta('bOO','devolucion',VIEJA,46200,'3/4',iso(-18))
# bRUN: en curso, entrega antigua: la devolución nueva lleva la guía en gris
VV['v5']['bookings'].append(bk('bRUN',startDate=d(-2),endDate=d(2),clientName='Cliente En Curso',delivered=True,deliveredAt=iso(-2),kmStart=77000,deliveredFuelLevel='Lleno (100%)',fianza=200))
acta('bRUN','entrega',VIEJA,77000,'Lleno (100%)',iso(-2))
# bMAX: devolución nueva con 7 + 6 daños (3 páginas)
VV['v3']['bookings'].append(bk('bMAX',startDate=d(-6),endDate=d(-4),clientName='Cliente Trece Fotos',delivered=True,deliveredAt=iso(-6),kmStart=143000,deliveredFuelLevel='Lleno (100%)',returned=True,returnedAt=iso(-4,18,0),kmEnd=143400,returnedFuelLevel='3/4'))
acta('bMAX','devolucion',NUEVA,143400,'3/4',iso(-4,18,0),danos=['Arañazo puerta','Golpe aleta','Roce llanta','Cristal piloto','Tapicería','Suciedad maletero'])
# bVJ: cerrado hace > 6 meses, acta antigua de 6 fotos (aviso de limpieza)
VV['v4']['bookings'].append(bk('bVJ',startDate=d(-230),endDate=d(-222),clientName='Cliente Muy Antiguo',delivered=True,returned=True,returnedAt=iso(-222),fianza=200,fianzaStatus='returned',fianzaReturnedAt=iso(-220),cobrado=True,paid=True))
acta('bVJ','entrega',VIEJA,45000,'Lleno (100%)',iso(-230))
ERR=H.ERRS
def ok(name,cond,info=''):H.chk(cond,name,info)
def wait(pg,ms=600):pg.wait_for_timeout(ms)
def txt(pg,sel):return pg.evaluate("s=>(document.querySelector(s)||{}).textContent||''",sel)
def bar(pg):return pg.evaluate("document.querySelector('#fxBar .btn-pri').textContent.trim()")
def labels(pg):return pg.evaluate("[...(document.querySelector('#fxGrid .ph-g')||document).querySelectorAll('.ph-t .l')].map(e=>e.textContent)")
def shoot(pg,loc,path,aid):
    n0=pg.evaluate("a=>(_fx.A[a]&&_fx.A[a].fotos.length)||0",aid)
    with pg.expect_file_chooser() as fc: loc.click()
    fc.value.set_files(path)
    pg.wait_for_function("([a,n])=>_fx.A[a]&&_fx.A[a].fotos.length!==n||document.getElementById('fxV')",arg=[aid,n0],timeout=15000);wait(pg,300)
def ico_html(pg,n):return pg.evaluate("n=>{const d=document.createElement('div');d.innerHTML=ico(n);return d.firstChild.innerHTML}",n)
def pdf_of(pg,bid,fase):
    r=pg.evaluate("([b,f])=>_actaPDF(b,f).then(r=>({name:r.name,n:r.n,u:r.doc.output('datauristring')}))",[bid,fase])
    p=os.path.join(TMP,bid+'-'+fase+'.pdf');open(p,'wb').write(base64.b64decode(r['u'].split(',',1)[1]));return p,r
def flat(s):return re.sub(r'\s+',' ',s)
def pdftext(p):return flat(subprocess.run(['pdftotext','-layout',p,'-'],capture_output=True,text=True).stdout)
def pages(p):return int(re.search(r'Pages:\s+(\d+)',subprocess.run(['pdfinfo',p],capture_output=True,text=True).stdout).group(1))
def nimgs(p):return len([l for l in subprocess.run(['pdfimages','-list',p],capture_output=True,text=True).stdout.splitlines()[2:] if l.strip()])
EXTRA=("localStorage.setItem('deiros_fx_day','demo|'+(d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))(new Date()));"
       "window.alert=m=>{(window.__AL=window.__AL||[]).push(m)};window.confirm=m=>{(window.__CF=window.__CF||[]).push(m);return true};")
with sync_playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,actas=ACTAS,extra=EXTRA,wait=2200)
    pg.evaluate("ensureLib('jspdf')")
    # ───────────── 1 · Acta nueva: 7 huecos
    b0=pg.evaluate("JSON.parse(JSON.stringify(_fxVB('bN7').b))")
    pg.evaluate("openV('v1')");wait(pg,700);pg.evaluate("toggleDelivery('bN7')");wait(pg,1200)
    ok('«Entregar coche»: 7 huecos «01 Frontal … 06 Km · 07 Combustible»',labels(pg)==['01Frontal','02Lat. dcho.','03Trasera','04Lat. izdo.','05Interior','06Km','07Combustible'],labels(pg))
    I=pg.evaluate("[...document.querySelectorAll('#fxGrid .ph-g .ph-t')].map(t=>(t.querySelector('svg.vx')||{}).innerHTML||'')")
    ok('Huecos vacíos con icono: 06 cuentakilómetros, 07 surtidor (7 distintos)',len(I)==7 and I[5]==ico_html(pg,'odometer') and I[6]==ico_html(pg,'fuel') and len(set(I))==7)
    ok('Contador «0 de 7» y barra «Foto 1 de 7 · Frontal»',txt(pg,'#fxGrid .ph-pr span').startswith('0 de 7') and bar(pg)=='Foto 1 de 7 · Frontal',(txt(pg,'#fxGrid .ph-pr span'),bar(pg)))
    hh=pg.evaluate("[...document.querySelectorAll('#fxGrid .ph-t')].map(t=>Math.round(t.getBoundingClientRect().height))")
    ok('Huecos de al menos 44 px de alto',min(hh)>=44,hh)
    for t in NUEVA[:5]:shoot(pg,pg.locator('#fxBar .btn-pri'),M+'entrega_'+t+'.jpg','bN7__entrega')
    ok('Tras 5 fotos: «Foto 6 de 7 · Kilómetros» y «5 de 7»',bar(pg)=='Foto 6 de 7 · Kilómetros' and txt(pg,'#fxGrid .ph-pr span').startswith('5 de 7'),(bar(pg),txt(pg,'#fxGrid .ph-pr span')))
    ok('Las fotos siguen siendo opcionales: «Confirmar entrega ya» a la vista',pg.locator('#fxBar .btn-txt',has_text='Confirmar entrega ya').count()==1)
    pg.locator('#fxBar .btn-txt',has_text='Confirmar entrega ya').click();wait(pg,1800)
    b1=pg.evaluate("JSON.parse(JSON.stringify(_fxVB('bN7').b))")
    nuevos=sorted(set(b1)-set(b0))
    ok('Entregar solo escribe campos que ya existían (ningún campo nuevo en el alquiler)',set(nuevos)<={'delivered','deliveredAt','kmStart','deliveredFuelLevel','deliveryPlace'},nuevos)
    pg.evaluate("document.getElementById('actaOf')&&document.getElementById('actaOf').remove();showBookingById('bN7')");wait(pg,1500)
    ok('Ficha: entrega «Faltan 2»','Faltan 2' in txt(pg,'#fxSec'),txt(pg,'#fxSec')[:120])
    pg.locator('#fxSec .btn-sec',has_text='Ver y añadir fotos').first.click();wait(pg,1200)
    ok('Hoja «Fotos de entrega»: «Foto 6 de 7 · Kilómetros»',txt(pg,'#SC .stitle')=='Fotos de entrega' and bar(pg)=='Foto 6 de 7 · Kilómetros',bar(pg))
    if SHOTS:
        wait(pg,600);pg.screenshot(path=os.path.join(SHOTS,'1-fotos-entrega-7-huecos.png'))
    pg.locator('#fxBar .btn-txt',has_text='Saltar esta').click();wait(pg,300)
    ok('«Saltar esta» → «Foto 7 de 7 · Combustible»',bar(pg)=='Foto 7 de 7 · Combustible',bar(pg))
    shoot(pg,pg.locator('#fxBar .btn-pri'),M+'entrega_combustible.jpg','bN7__entrega')
    ok('Con Km saltada: «6 de 7» y «Listo»',txt(pg,'#fxGrid .ph-pr span').startswith('6 de 7') and bar(pg)=='Listo',(txt(pg,'#fxGrid .ph-pr span'),bar(pg)))
    pg.locator('#fxGrid .ph-t',has_text='06Km').click();wait(pg,300)
    ok('Tocar el hueco vacío: «Foto 06 · Kilómetros» con Cámara y Galería',txt(pg,'#fxPick .grow')=='Foto 06 · Kilómetros',txt(pg,'#fxPick'))
    shoot(pg,pg.locator('#fxPick .btn-pri',has_text='Cámara'),M+'entrega_km.jpg','bN7__entrega')
    ok('Con las 7: «7 de 7» y «Listo»',txt(pg,'#fxGrid .ph-pr span').startswith('7 de 7') and bar(pg)=='Listo')
    wait(pg,1500)
    ac=pg.evaluate("JSON.parse(JSON.stringify(window.__FS['users/demo/actas/bN7__entrega']))")
    ok('Acta en la nube: tipo y posición de cada foto (km → 06, combustible → 07)',sorted((f['n'],f['tipo']) for f in ac['fotos'])==[(i+1,t) for i,t in enumerate(NUEVA)],[(f['n'],f['tipo']) for f in ac['fotos']])
    ok('Acta: mismos campos de siempre (v, bid, vid, fase, at, km, combustible, lugar, nota, keep, kb, fotos, subida)',set(ac)<={'v','bid','vid','fase','at','km','combustible','lugar','nota','keep','kb','fotos','subida'},sorted(ac))
    ok('Cada foto: mismas claves de siempre (id, tipo, n, at, nota, kb, th)',all(set(f)<={'id','tipo','n','at','nota','kb','th'} for f in ac['fotos']))
    ok('data/main sin fotos ni actas',not re.search(r'data:image|"fotos"',json.dumps(pg.evaluate("window.__FS['users/demo/data/main']"))))
    pg.locator('#fxGrid .ph-t',has_text='07Combustible').click();wait(pg,500)
    ok('Visor: «07 Combustible · Entrega»',txt(pg,'#fxV .d-ch .q').startswith('07 Combustible · Entrega'),txt(pg,'#fxV .d-ch .q'))
    pg.evaluate("_fxVClose();showBookingById('bN7')");wait(pg,1500)
    ok('Ficha: entrega «7 fotos» (verde)',pg.evaluate("[...document.querySelectorAll('#fxSec .chip-green')].some(c=>c.textContent==='7 fotos')"))
    pg.evaluate("closeSheet()");wait(pg,300)
    # ───────────── 2 · Acta antigua con «Cuadro»: se ve como siempre (6 huecos)
    pg.evaluate("openV('v4');showBookingById('bOO')");wait(pg,1500)
    ok('Ficha de un alquiler antiguo: entrega y devolución «6 fotos» (sin «Faltan»)',pg.evaluate("[...document.querySelectorAll('#fxSec .chip-green')].filter(c=>c.textContent==='6 fotos').length")==2 and 'Faltan' not in txt(pg,'#fxSec'),txt(pg,'#fxSec')[:160])
    pg.locator('#fxSec .ac-r',has_text='Entrega').locator('.btn-sec',has_text='Ver y añadir fotos').click();wait(pg,1200)
    ok('Acta antigua: 6 huecos «… 05 Interior · 06 Cuadro», sin Km ni Combustible',labels(pg)==['01Frontal','02Lat. dcho.','03Trasera','04Lat. izdo.','05Interior','06Cuadro'],labels(pg))
    ok('Acta antigua: «6 de 6» y «Listo» (no pide Km ni Combustible)',txt(pg,'#fxGrid .ph-pr span').startswith('6 de 6') and bar(pg)=='Listo',(txt(pg,'#fxGrid .ph-pr span'),bar(pg)))
    pg.locator('#fxGrid .ph-t',has_text='06Cuadro').click();wait(pg,500)
    ok('Visor: «06 Cuadro · Entrega»',txt(pg,'#fxV .d-ch .q').startswith('06 Cuadro · Entrega'),txt(pg,'#fxV .d-ch .q'))
    with pg.expect_file_chooser() as fc: pg.locator('#fxV .btn-sec',has_text='Repetir').click()
    fc.value.set_files(M+'entrega_cuadro.jpg')
    pg.wait_for_function("!_fx.A['bOO__entrega'].fotos.some(f=>f.id==='bOOe5')",timeout=15000);wait(pg,600)
    f6=pg.evaluate("_fx.A['bOO__entrega'].fotos.filter(f=>f.tipo==='cuadro').map(f=>[f.n,f.id])")
    ok('«Repetir» la Cuadro: sigue siendo la 06 «cuadro» (una sola) y el acta sigue con 6 huecos',len(f6)==1 and f6[0][0]==6 and f6[0][1]!='bOOe5' and labels(pg)[-1]=='06Cuadro',f6)
    pg.evaluate("closeSheet()");wait(pg,300)
    # ───────────── 3 · Comparar
    pg.evaluate("_fxCompare('bOO')");wait(pg,2500)
    rows=pg.evaluate("[...document.querySelectorAll('#fxC .cp-row .cp-h')].map(e=>e.textContent.trim())")
    cap=pg.evaluate("[...document.querySelectorAll('#fxC .cp-row')].map(r=>[...r.querySelectorAll('figcaption')].map(c=>c.textContent))")
    ok('Comparar dos actas antiguas: 6 filas, la 06 «Cuadro» con km y combustible al pie',rows==['01Frontal','02Lateral derecho','03Trasera','04Lateral izquierdo','05Interior','06Cuadro'] and cap[5]==['46.000 km · ¾','46.200 km · ¾'],(rows,cap[5:]))
    pg.evaluate("_fxCClose();_fxCompare('bMIX')");wait(pg,2500)
    rows=pg.evaluate("[...document.querySelectorAll('#fxC .cp-row .cp-h')].map(e=>e.textContent.trim())")
    cap=pg.evaluate("[...document.querySelectorAll('#fxC .cp-row')].map(r=>[...r.querySelectorAll('figcaption')].map(c=>c.textContent))")
    box=pg.evaluate("[...document.querySelectorAll('#fxC .cp-row')].map(r=>[...r.querySelectorAll('.cp-g>figure>.f')].map(f=>f.tagName==='BUTTON'?'foto':f.textContent))")
    ok('Comparar mixto: 7 filas (… 06 Kilómetros · 07 Combustible), sin fila «Cuadro»',rows==['01Frontal','02Lateral derecho','03Trasera','04Lateral izquierdo','05Interior','06Kilómetros','07Combustible'],rows)
    ok('Mixto 06: la Cuadro de la entrega frente a la foto de km («Cuadro · 47.000 km · Lleno» | «47.300 km»)',box[5]==['foto','foto'] and cap[5]==['Cuadro · 47.000 km · Lleno','47.300 km'],(box[5],cap[5]))
    ok('Mixto 07: «En la foto del cuadro» | foto de combustible «½»',box[6]==['En la foto del cuadro','foto'] and cap[6]==['Lleno','½'],(box[6],cap[6]))
    ok('Mixto: la foto Cuadro sale una sola vez en el visor (14 → 13 fotos)',pg.evaluate("_fx.cl.length")==13 and len(set(map(tuple,pg.evaluate("_fx.cl"))))==13,pg.evaluate("_fx.cl.length"))
    pg.locator('#fxC .d-pills button',has_text='Entrega').click();wait(pg,1200)
    ok('Pestaña «Entrega» (antigua): «06 Cuadro · hh:mm»',any(c.startswith('06 Cuadro · ') for c in pg.evaluate("[...document.querySelectorAll('#fxC figcaption')].map(c=>c.textContent)")))
    pg.locator('#fxC .d-pills button',has_text='Devolución').click();wait(pg,1200)
    cs=pg.evaluate("[...document.querySelectorAll('#fxC figcaption')].map(c=>c.textContent)")
    ok('Pestaña «Devolución» (nueva): «06 Km · …» y «07 Combustible · …»',any(c.startswith('06 Km · ') for c in cs) and any(c.startswith('07 Combustible · ') for c in cs),cs)
    pg.evaluate("_fxCClose()");wait(pg,300)
    # Devolución nueva con entrega antigua: guía en gris (la Cuadro en Km y en Combustible)
    pg.evaluate("openV('v5');openReturnModal('bRUN')");wait(pg,1500)
    gh=pg.evaluate("[...document.querySelector('#fxGrid .ph-g').querySelectorAll('.ph-t')].map(t=>!!t.querySelector('img.gh'))")
    ok('Devolución nueva con entrega antigua: 7 huecos con guía en gris (Km y Combustible con la Cuadro)',gh==[True]*7 and labels(pg)[5:]==['06Km','07Combustible'],(gh,labels(pg)))
    ok('Devolución: «Faltan 7 fotos»','Faltan 7 fotos' in txt(pg,'#fxGrid'))
    pg.evaluate("closeSheet()");wait(pg,400)
    # ───────────── 4 · Acta en PDF
    path,r=pdf_of(pg,'bN7','entrega');t=pdftext(path)
    ok('PDF acta nueva (7 fotos): 2 páginas, 7 imágenes (+ logo ×2), «06 KILÓMETROS» y «07 COMBUSTIBLE»',pages(path)==2 and nimgs(path)==9 and '06 KILÓMETROS' in t and '07 COMBUSTIBLE' in t and 'y en sus 7 fotos' in t and 'CUADRO' not in t,(pages(path),nimgs(path)))
    path,r=pdf_of(pg,'bOO','entrega');t=pdftext(path)
    ok('PDF acta antigua: «06 CUADRO», 6 fotos y sin Km/Combustible',pages(path)==2 and nimgs(path)==8 and '06 CUADRO' in t and 'y en sus 6 fotos' in t and '06 KILÓMETROS' not in t and '07 COMBUSTIBLE' not in t)
    path,r=pdf_of(pg,'bMIX','devolucion');t=pdftext(path)
    ok('PDF devolución nueva de un alquiler con entrega antigua: «06 KILÓMETROS», «07 COMBUSTIBLE»','06 KILÓMETROS' in t and '07 COMBUSTIBLE' in t and nimgs(path)==9)
    path,r=pdf_of(pg,'bMAX','devolucion');t=pdftext(path);kb=os.path.getsize(path)//1024
    need=['01 FRONTAL','05 INTERIOR','06 KILÓMETROS','07 COMBUSTIBLE','D1 DAÑO NUEVO','D6 DAÑO NUEVO','Fotos (sigue)'.upper(),'y en sus 13 fotos','DAÑOS NUEVOS: 6']
    ok('PDF con 7 + 6 daños: 3 páginas (12 fotos por página), 13 imágenes, todas las etiquetas, %d KB (< 1 MB)'%kb,pages(path)==3 and nimgs(path)==16 and kb<1024 and not [s for s in need if s not in t],(pages(path),nimgs(path),kb,[s for s in need if s not in t]))
    if SHOTS:
        p1,_=pdf_of(pg,'bN7','entrega')
        subprocess.run(['pdftoppm','-png','-f','2','-l','2','-singlefile','-scale-to-x','390','-scale-to-y','-1',p1,os.path.join(SHOTS,'2-acta-pdf-fotos')])
    # ───────────── 5 · Limpieza a 6 meses con un acta antigua
    pg.evaluate("_fxDaily(true)");wait(pg,1500)
    tt=txt(pg,'#fxOld')
    ok('Aviso a 6 meses: «Hay fotos de 1 alquiler cerrado…» (acta antigua)','1 alquiler cerrado' in tt,tt)
    pg.locator('#fxOld .btn-pri',has_text='Revisar').click();wait(pg,700)
    ok('Revisar: el alquiler antiguo con «6 fotos»',pg.evaluate("[...document.querySelectorAll('#SC .ac-r')].map(r=>r.textContent)")[0].find('6 fotos')>0)
    pg.locator('#SC .btn-dang',has_text='Borrar las fotos').click();wait(pg,3000)
    a=pg.evaluate("JSON.parse(JSON.stringify(window.__FS['users/demo/actas/bVJ__entrega']))")
    ok('Borradas: el acta antigua se queda (km, «cuadro» en la lista, sin miniaturas) y sin fotos en la nube',a.get('borradas') and a['km']==45000 and [f['tipo'] for f in a['fotos']][-1]=='cuadro' and all('th' not in f for f in a['fotos']) and not pg.evaluate("Object.keys(window.__FS).some(k=>k.startsWith('users/demo/actas/bVJ__entrega/fotos/'))"))
    ctx.close();br.close()
H.fin()
