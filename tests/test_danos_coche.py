# PR 17 · Marcar daños en un dibujo del coche (A10 de las propuestas del 23/12/2026; campo opcional b.danos aprobado por Rafael el 24/12/2026).
# Comprueba: dibujo SVG propio en la hoja «Entregar coche», en «Registrar devolución», en las fotos de entrega/devolución y en la ficha;
# tocar/clicar coloca marcas con coordenadas normalizadas 0..1; los 6 tipos de daño, nota opcional, editar tipo/nota y eliminar marca;
# en la devolución, marcas previas de la entrega con estilo distinto y protegidas, marcas nuevas diferenciadas, leyenda y contador;
# persistencia ligera en data/main (sin base64) y borrado limpio al quitar todas las marcas; alquiler archivado en solo lectura;
# PDF de las actas de entrega y devolución con el dibujo, la leyenda y la lista (pdfplumber), y actas sin marcas iguales que antes;
# copia v4 antigua sin «danos» válida, copia nueva que exporta e importa conservando entrega y devolución, y rechazo de copias mal formadas;
# diseño a 390 y 1280 px: texto ≥ 12 px, botones ≥ 44 px, sin desbordes, 0 errores JS/CSP.
# Datos inventados (PRUEBA). Firebase simulado en memoria. Uso: python3 tests/test_danos_coche.py
import sys,os,json,copy,tempfile,base64
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
TMP=tempfile.mkdtemp(prefix='danos_')
CAP=os.environ.get('DEIROS_CAPTURAS','')

def datos():
    D=H.datos()
    for v in D['vehicles']:
        for b in v.get('bookings',[]):
            if not str(b.get('clientName','')).startswith('PRUEBA'):b['clientName']='PRUEBA '+str(b.get('clientName',''))
    return D

def archivo():
    b80=H._bk(80,-480,-476,'PRUEBA Archivada Con Daños',210,returned=True,delivered=True)
    b80['startDate']='2025-03-10';b80['endDate']='2025-03-14'
    b80['danos']={'entrega':[{'x':0.3,'y':0.2,'t':'golpe','n':'PRUEBA aleta'}],'devolucion':[{'x':0.6,'y':0.7,'t':'rueda','n':'PRUEBA llanta'}]}
    return {'users/demo/data/archive_2025':{'year':2025,'vehicles':[{'id':'v3','name':'Renault','plate':'2222CCC','bookings':[b80],'finances':[]}],'bizFinances':[],'quotes':[]}}

DIALOGS="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return true};"
IMP=r"""o=>{window.__AL=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});} """

def shot(pg,name):
    if CAP:
        try:pg.screenshot(path=os.path.join(CAP,name+'.png'))
        except Exception:pass

def danos(pg,bid):
    return pg.evaluate("b=>{const vb=_fxVB(b);return vb&&vb.b.danos?JSON.parse(JSON.stringify(vb.b.danos)):null}",bid)

def nube(pg,bid):
    pg.wait_for_timeout(900)
    return pg.evaluate("""b=>{const m=(window.__FS||{})['users/demo/data/main']||{};let r=null;(m.vehicles||[]).forEach(v=>(v.bookings||[]).forEach(x=>{if(x.id===b)r=('danos' in x)?x.danos:null}));return r;}""",bid)

def visible_box(pg,sel):
    loc=pg.locator(sel).last
    loc.scroll_into_view_if_needed();pg.wait_for_timeout(200)
    # deja el dibujo por encima de la barra fija de abajo
    pg.evaluate("s=>{const e=[...document.querySelectorAll(s)].pop();const r=e.getBoundingClientRect();const sc=e.closest('.sheet')||document.scrollingElement;if(r.bottom>window.innerHeight-140)sc.scrollTop+=r.bottom-window.innerHeight+150;}",sel)
    pg.wait_for_timeout(200)
    return loc.bounding_box()

def tocar(pg,sel,fx,fy,touch=False):
    box=visible_box(pg,sel)
    x=box['x']+box['width']*fx;y=box['y']+box['height']*fy
    if touch:
        pg.evaluate("""([x,y])=>{const e=document.elementFromPoint(x,y);const o={bubbles:true,cancelable:true,pointerId:9,pointerType:'touch',isPrimary:true,clientX:x,clientY:y};
          e.dispatchEvent(new PointerEvent('pointerdown',o));e.dispatchEvent(new PointerEvent('pointerup',o));
          e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,clientX:x,clientY:y}));}""",[x,y])
    else: pg.mouse.click(x,y)
    pg.wait_for_timeout(300)

def pdf_acta(pg,bid,fase,name):
    pg.evaluate("ensureLib('jspdf')");pg.wait_for_timeout(1200)
    r=pg.evaluate("f=>_actaPDF(f[0],f[1]).then(r=>({name:r.name,u:r.doc.output('datauristring')}))",[bid,fase])
    f=os.path.join(TMP,name+'.pdf');open(f,'wb').write(base64.b64decode(r['u'].split(',',1)[1]))
    return f

def pdf_info(path):
    import pdfplumber
    with pdfplumber.open(path) as pdf:
        t='\n'.join((p.extract_text() or '') for p in pdf.pages)
        curvas=sum(len(p.curves) for p in pdf.pages);rects=sum(len(p.rects) for p in pdf.pages)
        return t,len(pdf.pages),curvas,rects

def medidas(pg,scope):
    return pg.evaluate("""s=>{const root=[...document.querySelectorAll(s)].pop();if(!root)return null;
      const vis=e=>e.getClientRects().length>0;
      const small=[...root.querySelectorAll('*')].filter(e=>vis(e)&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).map(e=>[e.className&&e.className.baseVal===undefined?String(e.className):e.tagName,parseFloat(getComputedStyle(e).fontSize)]).filter(x=>x[1]<12);
      const btns=[...root.querySelectorAll('button,input')].filter(vis).map(e=>{const r=e.getBoundingClientRect();return [e.className||e.tagName,Math.round(r.height),Math.round(r.width)];}).filter(x=>x[1]<44);
      const over=document.documentElement.scrollWidth>window.innerWidth+1||root.scrollWidth>root.clientWidth+1;
      return {small:small,btns:btns,over:over};}""",scope)

with H.playwright() as p:
    br=H.launch(p)
    for w,h,modo in [(390,844,'móvil 390'),(1280,900,'escritorio 1280')]:
        touch=(w==390)
        errs=[]
        ctx,pg=H.open_app(br,data=datos(),actas=archivo(),extra=DIALOGS,errs=errs,viewport={'width':w,'height':h})
        J=lambda js,a=None:pg.evaluate(js,a)
        pg.evaluate("ensureLib('jspdf')");pg.wait_for_timeout(1200)
        # PDF de referencia sin marcas
        ref={fa:pdf_info(pdf_acta(pg,'b41',fa,'ref_%s_%d'%(fa,w))) for fa in ('entrega','devolucion')}
        for fa in ref:chk('DIBUJO DE DAÑOS' not in ref[fa][0],'%s · acta de %s sin marcas: sin sección de dibujo (como antes)'%(modo,fa))

        # ── Entrega: dibujo y marcas ──
        J("_fxDeliver('b1')");pg.wait_for_timeout(900)
        chk(J("document.querySelectorAll('#SH .dn-box[data-fase=entrega] svg.dn-svg').length")==1,'%s · «Entregar coche»: dibujo SVG del coche presente'%modo)
        chk(J("(()=>{const s=document.querySelector('#SH .dn-svg');const t=s?s.textContent:'';return ['Frontal','Trasera','Izq.','Der.'].every(x=>t.includes(x))&&!document.querySelector('#SH .dn-svg image');})()"),'%s · dibujo con orientación Frontal/Trasera/Izq./Der., sin imágenes externas'%modo)
        chk(J("[...document.querySelectorAll('#SH .dn-tp .dn-tb')].map(b=>b.dataset.t).join(',')")=='aranazo,golpe,abolladura,cristal,rueda,otro','%s · los 6 tipos de daño seleccionables'%modo)
        shot(pg,'%d_entrega_vacia'%w)
        tocar(pg,'#SH .dn-svg',0.5,0.12,touch)
        d=danos(pg,'b1')
        chk(d and len(d.get('entrega',[]))==1,'%s · tocar el dibujo en la entrega coloca una marca'%modo,d)
        m=d['entrega'][0] if d else {}
        chk(all(isinstance(m.get(k),(int,float)) and 0<=m[k]<=1 for k in ('x','y')) and abs(m.get('x',0)-0.5)<0.02 and abs(m.get('y',0)-0.12)<0.02 and m.get('t')=='aranazo','%s · marca con coordenadas normalizadas 0..1 en el punto tocado'%modo,m)
        chk(J("document.querySelectorAll('#SH .dn-m').length")==1 and J("!!document.querySelector('#SH .dn-ed')"),'%s · la marca se dibuja numerada y se abre su editor'%modo)
        # tipo para la marca nueva
        pg.locator('#SH .dn-tp .dn-tb[data-t=cristal]').click();pg.wait_for_timeout(150)
        tocar(pg,'#SH .dn-svg',0.3,0.35,touch)
        pg.locator('#SH .dn-tp .dn-tb[data-t=rueda]').click();pg.wait_for_timeout(150)
        tocar(pg,'#SH .dn-svg',0.2,0.25,not touch)
        d=danos(pg,'b1')
        chk([x['t'] for x in d['entrega']]==['aranazo','cristal','rueda'],'%s · cada marca nueva toma el tipo elegido'%modo,d)
        chk(J("document.querySelectorAll('#SH .dn-l li').length")==3,'%s · lista numerada con las 3 marcas'%modo)
        # editar tipo y nota de la marca 1
        pg.locator('#SH .dn-l li').nth(0).locator('button').click();pg.wait_for_timeout(250)
        pg.locator('#SH .dn-ed .dn-tb[data-t=abolladura]').click();pg.wait_for_timeout(250)
        pg.locator('#SH .dn-ed .dn-in').fill('PRUEBA Paragolpes trasero derecho');pg.locator('#SH .dn-ed .dn-in').press('Tab');pg.wait_for_timeout(300)
        d=danos(pg,'b1')
        chk(d['entrega'][0]['t']=='abolladura' and d['entrega'][0].get('n')=='PRUEBA Paragolpes trasero derecho','%s · editar tipo y nota de una marca'%modo,d)
        shot(pg,'%d_entrega_edicion'%w)
        # nota larga recortada al máximo
        pg.locator('#SH .dn-l li').nth(1).locator('button').click();pg.wait_for_timeout(200)
        pg.locator('#SH .dn-ed .dn-in').fill('PRUEBA '+'x'*200);pg.locator('#SH .dn-ed button:has-text("Guardar nota")').click();pg.wait_for_timeout(300)
        d=danos(pg,'b1')
        chk(len(d['entrega'][1].get('n',''))<=140,'%s · nota limitada a 140 caracteres'%modo,len(d['entrega'][1].get('n','')))
        # eliminar la marca 3 desde el editor
        pg.locator('#SH .dn-m').nth(2).click();pg.wait_for_timeout(250)
        pg.locator('#SH .dn-ed .dn-del').click();pg.wait_for_timeout(300)
        d=danos(pg,'b1')
        chk(len(d['entrega'])==2 and [x['t'] for x in d['entrega']]==['abolladura','cristal'],'%s · eliminar una marca desde el dibujo y el editor'%modo,d)
        mm=medidas(pg,'#SH .dn-box')
        chk(mm and not mm['small'],'%s · entrega: texto ≥ 12 px en el bloque de daños'%modo,mm and mm['small'][:4])
        chk(mm and not mm['btns'],'%s · entrega: botones y campos ≥ 44 px'%modo,mm and mm['btns'][:4])
        chk(mm and not mm['over'] and not J("document.getElementById('SH').scrollWidth>document.getElementById('SH').clientWidth+1"),'%s · entrega: sin desborde horizontal'%modo)
        pg.locator('#SH .dn-stage').scroll_into_view_if_needed();shot(pg,'%d_entrega_marcas'%w)
        nb=nube(pg,'b1')
        chk(nb and len(nb.get('entrega',[]))==2,'%s · marcas guardadas en data/main dentro del alquiler'%modo,nb)
        chk(nb and 'base64' not in json.dumps(nb) and 'data:' not in json.dumps(nb) and len(json.dumps(nb))<600,'%s · solo metadatos ligeros (sin base64)'%modo,len(json.dumps(nb or {})))
        J("closeSheet()");pg.wait_for_timeout(300)

        # ── Devolución: previos vs nuevos ──
        J("(()=>{const b=_fxVB('b4').b;b.danos={entrega:[{x:0.3,y:0.15,t:'aranazo',n:'PRUEBA capó'},{x:0.75,y:0.8,t:'golpe'}]};})()")
        J("openReturnModal('b4')");pg.wait_for_timeout(1000)
        chk(J("document.querySelectorAll('#SH .dn-box[data-fase=devolucion] svg.dn-svg').length")==1,'%s · «Registrar devolución»: dibujo SVG presente'%modo)
        chk(J("document.querySelectorAll('#SH .dn-m.dn-prev').length")==2 and J("document.querySelectorAll('#SH .dn-m.dn-new').length")==0,'%s · devolución: las 2 marcas de la entrega se ven como previas'%modo)
        st=J("(()=>{const a=document.querySelector('#SH .dn-m.dn-prev span');if(!a)return null;const c=getComputedStyle(a);return [c.borderTopStyle,c.backgroundColor,c.color];})()")
        chk(st and st[0]=='dashed','%s · marcas previas con borde distinto (discontinuo)'%modo,st)
        s=J("(document.querySelector('#SH .dn-box')||{}).innerText||''")
        chk('Previos de entrega: 2' in s.replace('\n',' ') and 'Nuevos en devolución: 0' in s.replace('\n',' ') and 'Previo' in s,'%s · resumen «Previos de entrega: 2 · Nuevos en devolución: 0» y etiqueta Previo'%modo,s[:200])
        pg.locator('#SH .dn-tp .dn-tb[data-t=cristal]').click();pg.wait_for_timeout(150)
        tocar(pg,'#SH .dn-svg',0.5,0.5,touch)
        d=danos(pg,'b4')
        chk(d and len(d.get('devolucion',[]))==1 and d['devolucion'][0]['t']=='cristal' and len(d['entrega'])==2,'%s · devolución: tocar coloca una marca nueva sin tocar las de entrega'%modo,d)
        chk(J("document.querySelectorAll('#SH .dn-m.dn-new').length")==1,'%s · la marca nueva se dibuja con el estilo «Nuevo»'%modo)
        col=J("(()=>{const a=document.querySelector('#SH .dn-m.dn-new span'),b=document.querySelector('#SH .dn-m.dn-prev span');return a&&b?[getComputedStyle(a).backgroundColor,getComputedStyle(b).backgroundColor]:null})()")
        chk(col and col[0]!=col[1],'%s · nuevos y previos con colores distintos'%modo,col)
        s=J("(document.querySelector('#SH .dn-box')||{}).innerText||''").replace('\n',' ')
        chk('Previos de entrega: 2' in s and 'Nuevos en devolución: 1' in s and 'Nuevo' in s,'%s · resumen «Previos de entrega: 2 · Nuevos en devolución: 1»'%modo,s[:200])
        chk(J("document.querySelectorAll('#SH .dn-leg i').length")==2,'%s · leyenda visual previos / nuevos'%modo)
        # previo protegido
        pg.locator('#SH .dn-m.dn-prev').first.click();pg.wait_for_timeout(250)
        chk(J("!!document.querySelector('#SH .dn-ed')") and J("document.querySelectorAll('#SH .dn-ed .dn-del').length")==0 and J("document.querySelectorAll('#SH .dn-ed .dn-tb').length")==0,'%s · marca previa en la devolución: sin botones de borrar ni cambiar'%modo)
        J("(()=>{const id=document.querySelector('#SH .dn-box').id;_dnS[id].sel={f:'entrega',i:0};_dnDel(id);_dnSetTipo(id,'otro');})()");pg.wait_for_timeout(250)
        d=danos(pg,'b4')
        chk(len(d['entrega'])==2 and d['entrega'][0]['t']=='aranazo','%s · marca previa protegida frente a borrado o cambio desde la devolución'%modo,d)
        pg.locator('#SH .dn-m.dn-new').first.click();pg.wait_for_timeout(250)
        pg.locator('#SH .dn-ed .dn-in').fill('PRUEBA luna rota');pg.locator('#SH .dn-ed button:has-text("Guardar nota")').click();pg.wait_for_timeout(300)
        chk(danos(pg,'b4')['devolucion'][0].get('n')=='PRUEBA luna rota','%s · nota en la marca nueva de la devolución'%modo)
        mm=medidas(pg,'#SH .dn-box')
        chk(mm and not mm['small'],'%s · devolución: texto ≥ 12 px'%modo,mm and mm['small'][:4])
        chk(mm and not mm['btns'],'%s · devolución: botones ≥ 44 px'%modo,mm and mm['btns'][:4])
        chk(not J("document.getElementById('SH').scrollWidth>document.getElementById('SH').clientWidth+1"),'%s · devolución: sin desborde horizontal'%modo)
        pg.locator('#SH .dn-box').scroll_into_view_if_needed();shot(pg,'%d_devolucion_previos_nuevos'%w)
        J("closeSheet()");pg.wait_for_timeout(300)

        # ── Fotos de entrega y ficha ──
        J("_fxPhotos('b4','entrega')");pg.wait_for_timeout(900)
        chk(J("document.querySelectorAll('#SH .dn-box[data-fase=entrega] svg.dn-svg').length")==1 and J("document.querySelectorAll('#SH .dn-m').length")==2,'%s · fotos de entrega: dibujo con las marcas de entrega (editables después)'%modo)
        J("closeSheet()");pg.wait_for_timeout(300)
        J("closeSheet();showBookingById('b4')");pg.wait_for_timeout(900)
        chk(J("document.querySelectorAll('#SH .dn-box[data-modo=todo] svg.dn-svg').length")==1 and J("document.querySelectorAll('#SH .dn-box[data-modo=todo] .dn-m').length")==3,'%s · ficha del alquiler: dibujo con previos y nuevos'%modo)
        mm=medidas(pg,'#SH .dn-box')
        chk(mm and not mm['small'] and not mm['btns'] and not mm['over'],'%s · ficha: texto ≥ 12 px, botones ≥ 44 px, sin desborde'%modo,mm)
        pg.locator('#SH .dn-box').scroll_into_view_if_needed();shot(pg,'%d_ficha'%w)

        # ── PDF de las actas ──
        pe=pdf_info(pdf_acta(pg,'b4','entrega','ent_%d'%w));pd=pdf_info(pdf_acta(pg,'b4','devolucion','dev_%d'%w))
        chk('DIBUJO DE DAÑOS' in pe[0] and 'Arañazo' in pe[0] and 'PRUEBA capó' in pe[0] and 'Golpe' in pe[0] and 'FRONTAL' in pe[0],'%s · PDF acta de entrega: dibujo y lista de daños'%modo,pe[0][-300:])
        chk('PRUEBA luna rota' not in pe[0],'%s · PDF acta de entrega: no incluye los daños de la devolución'%modo)
        chk(pe[2]+pe[3]>ref['entrega'][2]+ref['entrega'][3]+5,'%s · PDF acta de entrega: el dibujo está trazado (vectores)'%modo,(pe[2],pe[3]))
        chk('DIBUJO DE DAÑOS' in pd[0] and 'PREVIO' in pd[0] and 'NUEVO' in pd[0] and 'Previo: ya estaba en la entrega (2)' in pd[0] and 'Nuevo: marcado en la devolución (1)' in pd[0] and 'PRUEBA luna rota' in pd[0],'%s · PDF acta de devolución: previos y nuevos con leyenda y lista'%modo,pd[0][-400:])
        chk('CONFORMIDAD' in pd[0].upper() and 'CARGOS Y FIANZA' in pd[0].upper(),'%s · PDF acta de devolución: conserva cargos, fianza y firmas'%modo)
        if CAP:
            import subprocess
            subprocess.run(['pdftoppm','-r','70','-png',os.path.join(TMP,'dev_%d.pdf'%w),os.path.join(CAP,'%d_pdf_devolucion'%w)])
            subprocess.run(['pdftoppm','-r','70','-png',os.path.join(TMP,'ent_%d.pdf'%w),os.path.join(CAP,'%d_pdf_entrega'%w)])
        sin={fa:pdf_info(pdf_acta(pg,'b41',fa,'sin_%s_%d'%(fa,w))) for fa in ('entrega','devolucion')}
        for fa in sin:chk(sin[fa][0]==ref[fa][0] and sin[fa][1]==ref[fa][1],'%s · acta de %s de un alquiler sin marcas: PDF sin cambios'%(modo,fa))

        # ── Borrado limpio ──
        J("(()=>{const b=_fxVB('b1').b;_dnSet(b,'entrega',[]);save();})()")
        chk(J("'danos' in _fxVB('b1').b")==False,'%s · al quitar todas las marcas se quita b.danos'%modo)
        chk(nube(pg,'b1') is None,'%s · data/main sin «danos» tras borrar todas las marcas'%modo)

        # ── Archivado: solo lectura ──
        J("closeSheet();showBookingById('b80')");pg.wait_for_timeout(900)
        chk(J("document.querySelectorAll('#SH .dn-box svg.dn-svg').length")==1 and J("document.querySelectorAll('#SH .dn-box .dn-m').length")==2,'%s · archivado: dibujo y marcas visibles'%modo)
        chk(J("document.querySelectorAll('#SH .dn-box .dn-tb').length")==0 and 'solo lectura' in (J("(document.querySelector('#SH .dn-box')||{}).innerText||''")),'%s · archivado: solo lectura'%modo)
        antes=danos(pg,'b80')
        tocar(pg,'#SH .dn-box .dn-svg',0.5,0.5,touch)
        chk(danos(pg,'b80')==antes,'%s · archivado: tocar el dibujo no añade marcas'%modo)
        pg.locator('#SH .dn-box .dn-m').first.click();pg.wait_for_timeout(200)
        chk(J("document.querySelectorAll('#SH .dn-box .dn-del').length")==0,'%s · archivado: sin botón de eliminar'%modo)
        pg.locator('#SH .dn-box').scroll_into_view_if_needed();shot(pg,'%d_archivado'%w)

        # ── Copia v4 ──
        bo=J("JSON.parse(JSON.stringify(_backupObject()))")
        chk(J("_validateBackup(_backupObject())")=='','%s · copia v4 exportada válida'%modo,J("_validateBackup(_backupObject())"))
        b4=[b for v in bo['vehicles'] for b in v.get('bookings',[]) if b['id']=='b4']
        chk(b4 and set(b4[0].get('danos',{}))=={'entrega','devolucion'},'%s · la copia v4 exporta los daños dentro del alquiler'%modo)
        chk(any(b['id']=='b80' and 'danos' in b for v in bo['vehicles'] for b in v.get('bookings',[])),'%s · la copia v4 incluye los daños de alquileres archivados'%modo)
        S=J("JSON.stringify(_fxVB('b4').b.danos)")
        J("(()=>{delete _fxVB('b4').b.danos;})()")
        J(IMP,bo);pg.wait_for_timeout(1500)
        chk(J("JSON.stringify(_fxVB('b4').b.danos)")==S,'%s · importar la copia v4 conserva daños de entrega y devolución'%modo)
        vieja=copy.deepcopy(bo)
        for v in vieja['vehicles']:
            for b in v.get('bookings',[]):b.pop('danos',None)
        chk(J("_validateBackup(%s)"%json.dumps(vieja))=='','%s · copia v4 antigua sin «danos»: válida'%modo,J("_validateBackup(%s)"%json.dumps(vieja)))
        J(IMP,vieja);pg.wait_for_timeout(1500)
        chk(danos(pg,'b4') is None and J("_fxVB('b4').b.clientName").startswith('PRUEBA'),'%s · importar copia antigua: sin daños y sin errores'%modo)
        J("closeSheet();showBookingById('b4')");pg.wait_for_timeout(700)
        chk(J("document.querySelectorAll('#SH .dn-box .dn-m').length")==0,'%s · copia antigua: el dibujo sale limpio, sin marcas'%modo)
        def con(dn):
            d=copy.deepcopy(bo)
            for v in d['vehicles']:
                for b in v.get('bookings',[]):
                    if b['id']=='b4':b['danos']=dn
            return d
        ok={'x':0.5,'y':0.5,'t':'golpe'}
        malos=[('danos texto','danos'),('danos lista',[ok]),('fase desconocida',{'contrato':[ok]}),('fase no lista',{'entrega':ok}),
               ('x fuera',{'entrega':[dict(ok,x=1.2)]}),('y negativa',{'entrega':[dict(ok,y=-0.1)]}),('x texto',{'entrega':[dict(ok,x='0.5')]}),
               ('x nula',{'entrega':[{'y':0.5,'t':'golpe'}]}),('tipo inválido',{'devolucion':[dict(ok,t='roto')]}),
               ('nota excesiva',{'entrega':[dict(ok,n='a'*141)]}),('nota no texto',{'entrega':[dict(ok,n=5)]}),
               ('nota base64',{'entrega':[dict(ok,n='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB')]}),
               ('base64 en otro campo',{'entrega':[dict(ok,img='data:image/jpeg;base64,'+'A'*80)]}),
               ('demasiadas marcas',{'entrega':[ok]*41}),('marca lista',{'entrega':[[0.1,0.2]]})]
        for nom,dn in malos:
            e=J("_validateBackup(%s)"%json.dumps(con(dn)))
            chk(bool(e) and 'daños' in e,'%s · copia con daños mal formados (%s): rechazada con aviso'%(modo,nom),e)
        buenos=[('válida',{'entrega':[dict(ok,n='PRUEBA nota')],'devolucion':[ok]}),('fase nula',{'entrega':None}),('vacía',{})]
        for nom,dn in buenos:
            chk(J("_validateBackup(%s)"%json.dumps(con(dn)))=='','%s · copia con daños %s: aceptada'%(modo,nom),J("_validateBackup(%s)"%json.dumps(con(dn))))
        malo=con({'entrega':[dict(ok,x=3)]})
        antes=J("JSON.stringify(V)")
        J(IMP,malo);pg.wait_for_timeout(1200)
        chk(J("JSON.stringify(V)")==antes,'%s · importar copia rechazada no cambia los datos'%modo)
        chk(not errs,'%s · sin errores JS ni de CSP'%modo,errs[:5])
        ctx.close()
    br.close()
H.fin()
