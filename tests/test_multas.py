# PR 9 · Gestión de multas (A1 de las propuestas del 23/12/2026; campo opcional «fines» aprobado por Rafael el 24/12/2026).
# Comprueba: acceso desde el menú (móvil) y la barra lateral (escritorio); alta, edición, cambio de estado y borrado (con confirmación);
# localización automática del alquiler en alquileres actuales (en curso y terminados), en el historial archivado (archive_YYYY),
# desambiguación con dos alquileres el mismo día (sin hora y con hora, con preselección si la hora encaja con uno solo) y caso sin alquiler;
# aviso si el archivo no se pudo cargar; texto de identificación del conductor (datos del alquiler y de la ficha del cliente) y copia;
# PDF «Identificación de conductor» (pdfplumber: contenido, nombre y márgenes); descuento de la fianza en coche propio y en coche en gestión
# (no se descuenta al propietario ni suma IVA), sin doble descuento, deshacer, alquiler archivado, fianza devuelta o sin fianza;
# persistencia en data/main (Firebase simulado); copia v4 con multas, copia antigua sin «fines» y rechazo de multas mal formadas;
# objetivos táctiles ≥ 44 px, sin desbordes a 390 y 1280 px, sin errores JS ni de CSP.
# Datos inventados (PRUEBA). Firebase simulado en memoria. Fecha fija: 20/11/2026 (Madrid). Uso: python3 tests/test_multas.py
import sys,os,json,copy,tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
TMP=tempfile.mkdtemp(prefix='multas_')

def datos():
    D=H.datos()
    v=lambda i:[x for x in D['vehicles'] if x['id']==i][0]
    # v1 (propio): devolución y nueva entrega el mismo día 05/11/2026
    a=H._bk(90,-25,-15,'PRUEBA Sale Uno',100,'sinapp','09:00','10:00',returned=True,delivered=True,fianza=200,fianzaStatus='returned')
    b=H._bk(91,-15,-12,'PRUEBA Entra Dos',100,'sinapp','12:00','10:00',returned=True,delivered=True,fianza=200)
    a['endDate']='2026-11-05';b['startDate']='2026-11-05'
    v('v1')['bookings']+= [a,b]
    # v4: terminado en main con fianza ya devuelta; y uno sin fianza
    v('v4')['bookings'][1]['fianza']=200;v('v4')['bookings'][1]['fianzaStatus']='returned'
    # v5: terminado con fianza pendiente (para deshacer)
    return D

def archivo():
    b80=H._bk(80,-480,-476,'PRUEBA Ángela Archivada',210,returned=True,delivered=True,fianza=200,fianzaStatus='pending',clientDni='00000080A')
    b80['startDate']='2025-03-10';b80['endDate']='2025-03-14';b80['startTime']='10:00';b80['endTime']='10:00'
    return {'users/demo/data/archive_2025':{'year':2025,'vehicles':[{'id':'v3','name':'Renault','plate':'2222CCC','bookings':[b80],'finances':[]}],'bizFinances':[],'quotes':[]}}

DIALOGS="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CFR=true;window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return window.__CFR};window.prompt=(m,d)=>{(window.__PR=window.__PR||[]).push(String(d));return d};"
IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""

def abrir(br,w,h,D=None,ar=None):
    ctx,pg=H.open_app(br,data=D if D is not None else datos(),actas=ar if ar is not None else archivo(),extra=DIALOGS,accept_downloads=True,viewport={'width':w,'height':h})
    return ctx,pg

def ir(pg):
    pg.evaluate("nav('multas')");pg.wait_for_timeout(300)

def alta(pg,vid,fecha,hora='',importe='90',exp='',org='',pick=None):
    pg.evaluate("_muOpenForm()");pg.wait_for_timeout(300)
    pg.select_option('#muCar',vid);pg.fill('#muDate',fecha)
    if hora:pg.fill('#muTime',hora)
    pg.evaluate("_muDraftCh()");pg.wait_for_timeout(200)
    pg.fill('#muAmt',importe)
    if exp:pg.fill('#muExp',exp)
    if org:pg.fill('#muOrg',org)
    if pick is not None:
        pg.click('.mu-cand[data-bid="%s"]'%pick);pg.wait_for_timeout(150)
    pg.click('.mu-form .btn-pri');pg.wait_for_timeout(400)

def cands(pg):
    return pg.evaluate("[...document.querySelectorAll('#muCands .mu-cand')].map(e=>[e.dataset.bid,e.getAttribute('aria-pressed')])")

def abrir_form(pg,vid,fecha,hora=''):
    pg.evaluate("_muOpenForm()");pg.wait_for_timeout(300)
    pg.select_option('#muCar',vid);pg.fill('#muDate',fecha)
    if hora:pg.fill('#muTime',hora)
    pg.evaluate("_muDraftCh()");pg.wait_for_timeout(200)

def taps(pg,sel):
    return pg.evaluate("""s=>[...document.querySelectorAll(s)].filter(e=>e.offsetParent!==null||e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [e.id||e.className||e.tagName,Math.round(r.height*10)/10,Math.round(r.width*10)/10];})""",sel)

def pdf_text(path):
    import pdfplumber
    with pdfplumber.open(path) as pdf:return '\n'.join((p.extract_text() or '') for p in pdf.pages),len(pdf.pages)

def pdf_margenes(path):
    import pdfplumber
    MM=72/25.4;mal=[]
    with pdfplumber.open(path) as pdf:
        for n,p in enumerate(pdf.pages,1):
            objs=[c for c in p.chars if c['text'].strip()]+p.lines+p.curves+[i for i in p.images]
            objs+=[r for r in p.rects if r.get('stroke') or not (r.get('fill') and r.get('non_stroking_color') in (1,(1,1,1),[1,1,1]))]
            for o in objs:
                if o['x0']<24.5*MM or o['x1']>198.5*MM:mal.append('p%d %.1f–%.1f mm'%(n,o['x0']/MM,o['x1']/MM))
    return mal

LIQ="(()=>{const v=V.find(x=>x.id==='v2');const f=_getVehicleAllFinances(v);const ms=[...new Set(f.map(e=>String(e.date||'').slice(0,7)).filter(Boolean))];return ms.sort().map(m=>[m,_ownerSettle(v,f.filter(e=>String(e.date||'').slice(0,7)===m),m)].map((x,i)=>i?Object.fromEntries(Object.entries(x).map(([k,y])=>[k,Math.round(y*100)/100])):x));})()"
IVA="(()=>{const v=V.find(x=>x.id==='v2');const b=v.bookings.find(x=>x.id==='b2');return JSON.stringify(_ivaBkParts(v,b));})()"

with H.playwright() as p:
    br=H.launch(p)
    for w,h,modo in [(390,844,'móvil 390'),(1280,900,'escritorio 1280')]:
        ctx,pg=abrir(br,w,h)
        J=lambda js,a=None:pg.evaluate(js,a)
        # acceso
        if w<768:
            J("openHamburger()");pg.wait_for_timeout(400)
            m=pg.locator('#hni-multas');chk(m.count()==1 and m.is_visible(),'%s · «Multas» está en el menú'%modo)
            r=m.bounding_box();chk(r and r['height']>=44,'%s · entrada «Multas» del menú ≥ 44 px'%modo,r and r['height'])
            m.click();pg.wait_for_timeout(400)
        else:
            m=pg.locator('#dni-multas');chk(m.count()==1 and m.is_visible(),'%s · «Multas» está en la barra lateral'%modo)
            m.click();pg.wait_for_timeout(400)
            chk(J("document.getElementById('dni-multas').classList.contains('active')"),'%s · la barra lateral marca «Multas»'%modo)
        chk(J("CV")=='multas' and 'Sin multas' in J("document.getElementById('PC').innerText"),'%s · se abre la pantalla Multas (vacía al principio)'%modo,J("CV"))
        t=taps(pg,'.mu-new');chk(t and all(x[1]>=44 for x in t),'%s · botón «Nueva multa» ≥ 44 px'%modo,t)
        chk(not J("document.documentElement.scrollWidth>innerWidth+1"),'%s · sin desbordes (lista vacía)'%modo)

        # localización: en curso (b3, v3, 19/10 → 07/12)
        abrir_form(pg,'v3','2026-11-10')
        c=cands(pg);chk(['b3','true'] in c and ['','false'] in c,'%s · en curso: encuentra el alquiler de ese coche y lo preselecciona (único ese día)'%modo,c)
        tt=taps(pg,'#muCands .mu-cand, .mu-form .d-in, .mu-form button');chk(tt and all(x[1]>=43.9 for x in tt),'%s · formulario: campos, candidatos y botones ≥ 44 px'%modo,[x for x in tt if x[1]<43.9])
        chk(not J("document.getElementById('SH').scrollWidth>document.getElementById('SH').clientWidth+1"),'%s · formulario sin desbordes'%modo)
        pg.screenshot(path=os.path.join(TMP,'form_%d.png'%w))
        pg.fill('#muAmt','90');pg.fill('#muExp','PRUEBA-EXP-1');pg.fill('#muOrg','Ayuntamiento PRUEBA')
        pg.click('.mu-form .btn-pri');pg.wait_for_timeout(500)
        F=J("JSON.parse(JSON.stringify(FN))")
        chk(len(F)==1 and F[0]['bookingId']=='b3' and F[0]['status']=='pendiente' and F[0]['amount']==90 and F[0]['expediente']=='PRUEBA-EXP-1' and F[0]['vehicleId']=='v3','%s · alta: multa guardada, pendiente y vinculada a b3'%modo,F)
        pg.wait_for_timeout(1200)
        mn=J("JSON.parse(JSON.stringify((window.__FS||{})['users/demo/data/main']||{}))")
        chk(isinstance(mn.get('fines'),list) and len(mn['fines'])==1 and mn['fines'][0]['bookingId']=='b3','%s · la multa se guarda en data/main (fines)'%modo,mn.get('fines'))
        chk('PRUEBA-EXP-1' in J("document.getElementById('PC').innerText"),'%s · la multa sale en el listado'%modo)
        rows=taps(pg,'.mu-r, .mu-pill');chk(rows and all(x[1]>=44 for x in rows),'%s · filas y filtros ≥ 44 px'%modo,[x for x in rows if x[1]<44])
        pg.screenshot(path=os.path.join(TMP,'lista_%d.png'%w))

        # terminado en main (b41, v4, 11/10 → 14/10)
        abrir_form(pg,'v4',J("V.find(v=>v.id==='v4').bookings.find(b=>b.id==='b41').startDate"))
        c=cands(pg);chk(['b41','true'] in c,'%s · terminado en main: se localiza'%modo,c)
        J("closeSheet()");pg.wait_for_timeout(200)

        # archivado (b80, v3, 10/03/2025 → 14/03/2025)
        abrir_form(pg,'v3','2025-03-12','11:00')
        c=cands(pg);chk(['b80','true'] in c,'%s · archivado (archive_2025): se localiza y se preselecciona'%modo,c)
        chk('archivado 2025' in J("document.getElementById('muCands').innerText").lower(),'%s · el candidato archivado lleva su etiqueta'%modo,J("document.getElementById('muCands').innerText"))
        pg.fill('#muAmt','60');pg.click('.mu-form .btn-pri');pg.wait_for_timeout(400)
        F=J("JSON.parse(JSON.stringify(FN))");fa=[f for f in F if f['bookingId']=='b80']
        chk(len(fa)==1 and fa[0]['bookingArch']=='2025','%s · multa vinculada a un alquiler archivado: guarda el año del archivo'%modo,fa)
        J("_muOpen('%s')"%fa[0]['id']);pg.wait_for_timeout(300)
        dt=J("document.getElementById('SC').innerText")
        chk('Ángela' in dt and 'archivado 2025' in dt.lower() and 'solo de lectura' in dt,'%s · detalle de multa archivada: conductor y aviso de solo lectura para la fianza'%modo,dt)
        chk(J("[...document.querySelectorAll('#SC button')].some(b=>/Descontar/.test(b.textContent))")==False,'%s · archivado: no ofrece descontar de la fianza'%modo)
        txt=J("_muTexto(_muGet('%s'))"%fa[0]['id']);chk('PRUEBA Ángela Archivada' in txt and '00000080A' in txt,'%s · identificación del archivado con su nombre y DNI'%modo,txt)
        J("closeSheet()");pg.wait_for_timeout(200)

        # dos alquileres el mismo día (v1, 05/11/2026: b90 termina 10:00, b91 empieza 12:00)
        abrir_form(pg,'v1','2026-11-05')
        c=cands(pg);chk(sorted(x[0] for x in c)==['','b90','b91'] and all(x[1]=='false' for x in c if x[0]),'%s · dos alquileres el mismo día sin hora: salen los dos, sin preselección'%modo,c)
        pg.fill('#muTime','09:00');pg.evaluate("_muDraftCh()");pg.wait_for_timeout(200)
        c=cands(pg);chk(['b90','true'] in c and ['b91','false'] in c,'%s · con hora 09:00: se preselecciona el que la tenía (b90)'%modo,c)
        pg.fill('#muTime','15:00');pg.evaluate("_muDraftCh()");pg.wait_for_timeout(200)
        c=cands(pg);chk(['b91','true'] in c and ['b90','false'] in c,'%s · con hora 15:00: se preselecciona el otro (b91)'%modo,c)
        pg.fill('#muTime','11:00');pg.evaluate("_muDraftCh()");pg.wait_for_timeout(200)
        c=cands(pg);chk(all(x[1]=='false' for x in c if x[0]) and 'elige' in J("document.getElementById('muCands').innerText").lower(),'%s · hora en el hueco entre los dos: ninguno preseleccionado y se pide elegir'%modo,c)
        pg.click('.mu-cand[data-bid="b91"]');pg.wait_for_timeout(150)
        chk(['b91','true'] in cands(pg),'%s · se puede elegir a mano el alquiler'%modo,cands(pg))
        pg.screenshot(path=os.path.join(TMP,'dos_%d.png'%w))
        pg.fill('#muAmt','45');pg.click('.mu-form .btn-pri');pg.wait_for_timeout(400)
        chk(any(f['bookingId']=='b91' for f in J("JSON.parse(JSON.stringify(FN))")),'%s · se guarda con el alquiler elegido'%modo)

        # sin alquiler
        abrir_form(pg,'v1','2026-11-19')
        c=cands(pg);chk([x[0] for x in c]==[''] and 'No hay ningún alquiler' in J("document.getElementById('muCands').innerText"),'%s · sin alquiler ese día: aviso y se puede guardar sin conductor'%modo,c)
        pg.fill('#muAmt','30');pg.click('.mu-form .btn-pri');pg.wait_for_timeout(400)
        F=J("JSON.parse(JSON.stringify(FN))");sin=[f for f in F if f['vehicleId']=='v1' and not f['bookingId']]
        chk(len(sin)==1,'%s · multa sin conductor vinculado guardada'%modo,F)
        chk('Sin conductor vinculado' in J("document.getElementById('PC').innerText"),'%s · el listado dice «Sin conductor vinculado»'%modo)

        # detalle, estados, edición
        fid=J("FN.find(f=>f.bookingId==='b3').id")
        pg.click('.mu-r[data-fid="%s"]'%fid);pg.wait_for_timeout(300)
        dt=J("document.getElementById('SC').innerText")
        chk('Alejandro' in dt and 'Ayuntamiento PRUEBA' in dt,'%s · detalle: conductor y organismo'%modo,dt)
        st=taps(pg,'#SC button, #SC .mu-pill');chk(st and all(x[1]>=43.9 for x in st),'%s · detalle: botones ≥ 44 px'%modo,[x for x in st if x[1]<43.9])
        pg.screenshot(path=os.path.join(TMP,'detalle_%d.png'%w))
        pg.click('#SC .mu-pill:has-text("Identificado")');pg.wait_for_timeout(300)
        chk(J("FN.find(f=>f.bookingId==='b3').status")=='identificado','%s · cambio rápido de estado a «identificado»'%modo)
        pg.click('#SC .mu-pill:has-text("Cerrada")');pg.wait_for_timeout(300)
        chk(J("FN.find(f=>f.bookingId==='b3').status")=='cerrada','%s · cambio rápido de estado a «cerrada»'%modo)
        # filtros
        J("closeSheet()");pg.wait_for_timeout(200)
        pg.click('.mu-fil .mu-pill:has-text("Cerradas")');pg.wait_for_timeout(200)
        ids=J("[...document.querySelectorAll('.mu-r')].map(e=>e.dataset.fid)")
        chk(ids==[fid],'%s · filtro por estado «Cerradas»'%modo,ids)
        pg.click('.mu-fil .mu-pill:has-text("Todas")');pg.wait_for_timeout(200)
        chk(J("document.querySelectorAll('.mu-r').length")==4,'%s · filtro «Todas» enseña las 4'%modo)
        pg.select_option('#muFCar','v1');pg.wait_for_timeout(200)
        chk(J("document.querySelectorAll('.mu-r').length")==2,'%s · filtro por coche'%modo,J("document.querySelectorAll('.mu-r').length"))
        J("_muFilt('vid','')");pg.wait_for_timeout(200)
        chk(not J("document.documentElement.scrollWidth>innerWidth+1"),'%s · listado sin desbordes'%modo)
        # edición
        J("_muOpen('%s')"%fid);pg.wait_for_timeout(300)
        pg.click('#SC button:has-text("Editar")');pg.wait_for_timeout(300)
        chk(J("document.getElementById('muAmt').value")=='90' and ['b3','true'] in cands(pg),'%s · editar: carga importe y alquiler vinculado'%modo,cands(pg))
        pg.fill('#muAmt','95,5'.replace(',','.'));pg.fill('#muExp','PRUEBA-EXP-2');pg.fill('#muNotes','PRUEBA nota')
        pg.click('.mu-form .btn-pri');pg.wait_for_timeout(400)
        f=J("JSON.parse(JSON.stringify(FN.find(f=>f.id==='%s')))"%fid)
        chk(f['amount']==95.5 and f['expediente']=='PRUEBA-EXP-2' and f['notes']=='PRUEBA nota' and f['status']=='cerrada' and f['bookingId']=='b3','%s · edición: importe, expediente y notas cambian; estado y vínculo se mantienen'%modo,f)
        # validación
        pg.evaluate("_muOpenForm()");pg.wait_for_timeout(300)
        J("window.__AL=[]");pg.click('.mu-form .btn-pri');pg.wait_for_timeout(200)
        chk(J("window.__AL.length")==1 and J("FN.length")==4,'%s · alta sin coche: avisa y no guarda'%modo,J("window.__AL"))
        J("closeSheet()");pg.wait_for_timeout(200)

        # identificación: texto
        txt=J("_muTexto(_muGet('%s'))"%fid)
        for s_ in ['IDENTIFICACIÓN DEL CONDUCTOR','Alejandro José Martínez de la Fuente','00000001R','00000001R','C/ Ejemplo 1, 28320 Pinto','600 000 002','alejandro@ejemplo.es','2222CCC','Clio','19/10/2026 21:00','07/12/2026 20:00','PRUEBA-EXP-2','Ayuntamiento PRUEBA']:
            chk(s_ in txt,'%s · texto de identificación incluye «%s»'%(modo,s_),txt)
        chk(txt.count('Nº permiso de conducir')==1,'%s · nº de permiso (de la ficha del cliente)'%modo,txt)
        # copia
        J("window.__CP=null;try{Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__CP=t;}},configurable:true});}catch(e){}")
        J("_muOpen('%s')"%fid);pg.wait_for_timeout(300)
        pg.click('#SC button:has-text("Copiar datos")');pg.wait_for_timeout(300)
        chk(J("window.__CP") and 'Alejandro' in J("window.__CP"),'%s · «Copiar datos» copia el texto al portapapeles'%modo)
        # copia con fallo del portapapeles → alternativa
        J("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{throw new Error('PRUEBA sin permiso');}},configurable:true});window.__EX=0;document.execCommand=(c)=>{if(c==='copy'){window.__EX++;return true;}return false;}")
        pg.click('#SC button:has-text("Copiar datos")');pg.wait_for_timeout(300)
        chk(J("window.__EX")>=1,'%s · si el portapapeles falla, se usa la alternativa (execCommand)'%modo,J("window.__EX"))
        J("document.execCommand=()=>false");pg.click('#SC button:has-text("Copiar datos")');pg.wait_for_timeout(300)
        chk(J("(()=>{const t=document.getElementById('muTxt');return !!t&&!t.hidden&&t.value.includes('Alejandro');})()"),'%s · si tampoco se puede, se enseña el texto para copiarlo a mano'%modo)
        # PDF
        with pg.expect_download(timeout=25000) as dl:pg.click('#SC button:has-text("PDF de identificación")')
        fn=dl.value.suggested_filename;dest=os.path.join(TMP,'ident_%d.pdf'%w);dl.value.save_as(dest)
        ptxt,npg=pdf_text(dest)
        chk(fn.startswith('Identificacion-conductor') and fn.endswith('.pdf'),'%s · nombre del PDF'%modo,fn)
        for s_ in ['Identificación de conductor','DATOS DE LA EMPRESA','DEIROS','B00000000','DATOS DEL VEHÍCULO','2222CCC','DATOS DE LA INFRACCIÓN','PRUEBA-EXP-2','Ayuntamiento PRUEBA','DATOS DEL CONDUCTOR','Alejandro José Martínez de la Fuente','00000001R','C/ Ejemplo 1','PERIODO DEL ALQUILER','19/10/2026','07/12/2026']:
            chk(s_ in ptxt,'%s · PDF incluye «%s»'%(modo,s_),ptxt[:600])
        mal=pdf_margenes(dest);chk(not mal,'%s · PDF dentro de los márgenes'%modo,mal[:4])
        J("closeSheet()");pg.wait_for_timeout(200)

        # borrado con confirmación
        sid=sin[0]['id']
        J("_muOpen('%s')"%sid);pg.wait_for_timeout(300)
        J("window.__CFR=false;window.__CF=[]");pg.click('#SC button:has-text("Eliminar")');pg.wait_for_timeout(300)
        chk(J("window.__CF.length")==1 and J("FN.some(f=>f.id==='%s')"%sid),'%s · eliminar pide confirmación; si se cancela, no se borra'%modo)
        J("window.__CFR=true");pg.click('#SC button:has-text("Eliminar")');pg.wait_for_timeout(300)
        chk(not J("FN.some(f=>f.id==='%s')"%sid) and J("FN.length")==3,'%s · eliminar confirmado borra la multa'%modo)
        pg.wait_for_timeout(1200)
        chk(J("((window.__FS||{})['users/demo/data/main']||{}).fines.length")==3,'%s · el borrado se guarda en data/main'%modo)
        ctx.close()

    # ── Fianza: coche propio ──
    ctx,pg=abrir(br,390,844)
    J=lambda js,a=None:pg.evaluate(js,a)
    ir(pg)
    alta(pg,'v3','2026-11-10',importe='80')
    fid=J("FN[0].id")
    antes=J("JSON.stringify(V.find(v=>v.id==='v3').bookings.find(b=>b.id==='b3'))")
    J("_muOpen('%s')"%fid);pg.wait_for_timeout(300)
    chk('Descontar 80,00' in H.N(J("document.getElementById('SC').innerText")),'Propio · ofrece descontar la multa de la fianza',H.N(J("document.getElementById('SC').innerText")))
    J("window.__CF=[]");pg.click('#SC button:has-text("Descontar")');pg.wait_for_timeout(400)
    b=J("JSON.parse(JSON.stringify(V.find(v=>v.id==='v3').bookings.find(b=>b.id==='b3')))")
    chk(J("window.__CF.length")>=1 and 'fianza' in J("window.__CF[0]"),'Propio · descontar pide confirmación',J("window.__CF"))
    chk(b.get('fianzaStatus')=='partial' and b.get('fianzaRetainedAmount')==80,'Propio · la fianza queda retenida en parte (80 de 200)',[b.get('fianzaStatus'),b.get('fianzaRetainedAmount')])
    chk('Multa del' in (b.get('fianzaRetainedReason') or '') and 'descontada de la fianza' in (b.get('fianzaRetainedReason') or ''),'Propio · trazabilidad: el motivo de la retención nombra la multa',b.get('fianzaRetainedReason'))
    fzr=[x for x in b.get('finance',[]) if x.get('concept')=='Fianza retenida']
    chk(len(fzr)==1 and fzr[0]['amount']==80,'Propio · movimiento «Fianza retenida» de 80 € (sin IVA, como siempre)',fzr)
    chk(J("FN[0].dep&&FN[0].dep.amount")==80,'Propio · la multa queda marcada como descontada de la fianza',J("JSON.stringify(FN[0].dep)"))
    dt=H.N(J("document.getElementById('SC').innerText"))
    chk('Descontada de la fianza' in dt and not J("[...document.querySelectorAll('#SC button')].some(b=>/^Descontar/.test(b.textContent.trim()))"),'Propio · el detalle enseña el descuento y no deja descontar otra vez',dt)
    r=J("_muDepCheck(FN[0])");chk(r['ok']==False and 'ya se descontó' in r['motivo'],'Propio · doble descuento impedido',r)
    J("_muDescontarFianza('%s')"%fid);pg.wait_for_timeout(300)
    b2=J("JSON.parse(JSON.stringify(V.find(v=>v.id==='v3').bookings.find(b=>b.id==='b3')))")
    chk(b2.get('fianzaRetainedAmount')==80,'Propio · volver a llamar al descuento no cambia la fianza',b2.get('fianzaRetainedAmount'))
    # segunda multa del mismo alquiler: solo queda disponible 120
    J("closeSheet()");pg.wait_for_timeout(200)
    alta(pg,'v3','2026-11-11',importe='150')
    fid2=J("FN[1].id");r=J("_muDepCheck(FN[1])")
    chk(r['ok'] and r['importe']==120,'Propio · otra multa: solo se puede descontar lo que queda de fianza (120)',r)
    # deshacer
    J("_muOpen('%s')"%fid);pg.wait_for_timeout(300)
    pg.click('#SC button:has-text("Deshacer el descuento")');pg.wait_for_timeout(400)
    b3=J("JSON.parse(JSON.stringify(V.find(v=>v.id==='v3').bookings.find(b=>b.id==='b3')))")
    chk(b3.get('fianzaStatus')=='pending' and not J("FN[0].dep") and not [x for x in b3.get('finance',[]) if x.get('concept')=='Fianza retenida'],'Propio · deshacer: la fianza vuelve a pendiente y la multa deja de estar marcada',[b3.get('fianzaStatus'),J("FN[0].dep")])
    # multa mayor que la fianza
    J("closeSheet()");pg.wait_for_timeout(200)
    alta(pg,'v3','2026-11-12',importe='500')
    r=J("_muDepCheck(FN[2])");chk(r['ok'] and r['importe']==200,'Propio · multa mayor que la fianza: se descuenta como mucho la fianza (200)',r)
    J("_muDescontarFianza(FN[2].id)");pg.wait_for_timeout(300)
    chk(J("V.find(v=>v.id==='v3').bookings.find(b=>b.id==='b3').fianzaStatus")=='retained','Propio · al descontar la fianza entera queda «retenida»')

    # fianza devuelta (b41) y sin fianza (b1)
    alta(pg,'v4',J("V.find(v=>v.id==='v4').bookings.find(b=>b.id==='b41').startDate"),importe='50')
    fx=[f for f in J("JSON.parse(JSON.stringify(FN))") if f['bookingId']=='b41']
    r=J("_muDepCheck(FN.find(f=>f.bookingId==='b41'))") if fx else {'ok':None,'motivo':'no vinculada'}
    chk(fx and r['ok']==False and 'devolvió' in r['motivo'],'Fianza devuelta: aviso y no se descuenta',r)
    b41=J("JSON.stringify(V.find(v=>v.id==='v4').bookings.find(b=>b.id==='b41'))")
    if fx:J("_muDescontarFianza('%s')"%fx[0]['id']);pg.wait_for_timeout(200)
    chk(J("JSON.stringify(V.find(v=>v.id==='v4').bookings.find(b=>b.id==='b41'))")==b41,'Fianza devuelta: el alquiler no cambia')
    alta(pg,'v1',J("V.find(v=>v.id==='v1').bookings[0].startDate"),importe='50')
    r=J("(()=>{const f=FN.find(f=>f.bookingId==='b1');return f?_muDepCheck(f):null;})()")
    chk(r and r['ok']==False and 'no tiene fianza' in r['motivo'],'Alquiler sin fianza: aviso y no se descuenta',r)
    ctx.close()

    # ── Fianza: coche en gestión ──
    ctx,pg=abrir(br,1280,900)
    J=lambda js,a=None:pg.evaluate(js,a)
    ir(pg)
    liq0=J(LIQ);iva0=J(IVA)
    alta(pg,'v2',J("V.find(v=>v.id==='v2').bookings[0].startDate"),importe='70')
    chk(J("FN[0].bookingId")=='b2','Gestión · la multa se vincula al alquiler del coche en gestión',J("JSON.stringify(FN)"))
    J("_muOpen(FN[0].id)");pg.wait_for_timeout(300)
    chk('no se descuenta al propietario' in J("document.getElementById('SC').innerText"),'Gestión · el detalle avisa de que la multa la paga el cliente')
    pg.click('#SC button:has-text("Descontar")');pg.wait_for_timeout(400)
    b=J("JSON.parse(JSON.stringify(V.find(v=>v.id==='v2').bookings.find(b=>b.id==='b2')))")
    chk(b.get('fianzaRetainedAmount')==70 and J("FN[0].dep.amount")==70,'Gestión · se descuenta de la fianza del cliente',[b.get('fianzaStatus'),b.get('fianzaRetainedAmount')])
    liq1=J(LIQ);iva1=J(IVA)
    chk(liq1==liq0,'Gestión · la liquidación con el propietario no cambia (ni facturado, ni comisión, ni pago al propietario)',[liq0,liq1])
    chk(iva1==iva0,'Gestión · el IVA del alquiler no cambia (la fianza retenida no lleva IVA)')
    chk(not any((x.get('category')=='Multa') for x in J("JSON.parse(JSON.stringify(V.find(v=>v.id==='v2').finances))")),'Gestión · no se apunta ningún gasto «Multa» al coche')
    ctx.close()

    # ── Archivo no cargado ──
    ctx,pg=abrir(br,390,844)
    J=lambda js,a=None:pg.evaluate(js,a)
    J("""(()=>{V.forEach(v=>{v.bookings=(v.bookings||[]).filter(b=>!_ARCH.b.has(b.id));v.finances=(v.finances||[]).filter(f=>!_ARCH.f.has(f.id));});
      _ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()};_archOrph={};_archState='error';
      const cp=Object.getPrototypeOf(db.collection('users').doc(_uid).collection('data'));const og=cp.get;
      cp.get=function(){if(this.path!=='users/'+_uid+'/data')return og.apply(this,arguments);return Promise.reject(Object.assign(new Error('PRUEBA sin conexión'),{code:'unavailable'}));};})()""")
    ir(pg);pg.wait_for_timeout(600)
    chk('No se ha podido cargar el historial archivado' in J("document.getElementById('PC').innerText"),'Archivo no cargado: aviso discreto en Multas',J("document.getElementById('PC').innerText"))
    ctx.close()

    # ── Copia v4 ──
    ctx,pg=abrir(br,390,844)
    J=lambda js,a=None:pg.evaluate(js,a)
    ir(pg)
    alta(pg,'v3','2026-11-10',importe='90',exp='PRUEBA-EXP-1')
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    chk(bo.get('version')==4 and len(bo.get('fines',[]))==1 and bo['fines'][0]['bookingId']=='b3','Copia v4: exporta las multas en «fines»',bo.get('fines'))
    chk(J("_validateBackup(_backupObject())")=='','Copia v4 con multas: válida')
    S0=J("JSON.stringify(FN.map(f=>Object.keys(f).sort().map(k=>[k,f[k]])))")
    J("FN=[]")
    J(IMP,bo);pg.wait_for_timeout(1800)
    chk(J("JSON.stringify(FN.map(f=>Object.keys(f).sort().map(k=>[k,f[k]])))")==S0,'Copia v4 con multas: al importarla vuelven las multas',J("JSON.stringify(FN)"))
    vieja=copy.deepcopy(bo);vieja.pop('fines',None)
    chk(J("_validateBackup(%s)"%json.dumps(vieja))=='','Copia v4 antigua sin «fines»: válida')
    J(IMP,vieja);pg.wait_for_timeout(1800)
    chk(J("JSON.stringify(FN.map(f=>Object.keys(f).sort().map(k=>[k,f[k]])))")==S0,'Copia antigua sin «fines»: se conservan las multas actuales',J("JSON.stringify(FN)"))
    vacia=copy.deepcopy(bo);vacia['fines']=[]
    J(IMP,vacia);pg.wait_for_timeout(1800)
    chk(J("FN.length")==0,'Copia con «fines» vacío: se queda sin multas',J("FN.length"))
    J(IMP,bo);pg.wait_for_timeout(1800)
    malas=[('no lista','x','lista'),('elemento texto',['x'],'objeto'),('sin id',[dict(bo['fines'][0],id='')],'id'),
           ('fecha mala',[dict(bo['fines'][0],date='10/11/2026')],'fecha'),('importe texto',[dict(bo['fines'][0],amount='90')],'importe'),
           ('importe negativo',[dict(bo['fines'][0],amount=-1)],'importe'),('estado raro',[dict(bo['fines'][0],status='pagada')],'estado'),
           ('hora mala',[dict(bo['fines'][0],time='25:99')],'hora'),('descuento mal',[dict(bo['fines'][0],dep={'amount':-3})],'descuento')]
    for nom,val,frag in malas:
        m=copy.deepcopy(bo);m['fines']=val
        J("window.__AL=[]");J(IMP,m);pg.wait_for_timeout(700)
        al=J("window.__AL")
        chk(al and al[0].startswith('Fichero inválido') and J("JSON.stringify(FN.map(f=>Object.keys(f).sort().map(k=>[k,f[k]])))")==S0,'Copia con multas mal formadas (%s): se rechaza sin tocar nada'%nom,al)
    ctx.close()
    H.fin()
