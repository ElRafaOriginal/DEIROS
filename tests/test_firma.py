# PR 10 · Firma en pantalla del contrato y del acta (A3 de las propuestas del 23/12/2026; campos opcionales aprobados por Rafael el 24/12/2026).
# Comprueba: sección «Firmas» en la ficha del alquiler (contrato; acta de entrega si está entregado; acta de devolución si está devuelto);
# lienzo de firma con ratón y con eventos de puntero táctiles, «Limpiar», aviso si se guarda vacío, guardar y persistencia en data/main;
# tamaño compacto de la firma (trazos vectoriales); indicador «Firmado» + fecha/hora, «Ver firma» y «Volver a firmar» (con confirmación);
# PDF del contrato (firmas y recuadro de devolución del anexo) y de las actas de entrega y devolución, con firma y sin firma
# (pdfplumber: texto «Firmado dd/mm/aaaa hh:mm» y trazos de la firma); alquiler archivado (solo lectura: ver, no firmar);
# copia v4 con firmas, copia v4 antigua sin firmas y rechazo de firmas mal formadas o excesivas;
# touch-action: none en el lienzo, botones ≥ 44 px, sin desbordes a 390 y 1280 px, sin errores JS ni de CSP.
# Datos inventados (PRUEBA). Firebase simulado en memoria. Fecha fija: 20/11/2026 (Madrid). Uso: python3 tests/test_firma.py
import sys,os,json,copy,math,tempfile,base64
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
TMP=tempfile.mkdtemp(prefix='firma_')
CAP=os.environ.get('DEIROS_CAPTURAS','')

def datos():
    D=H.datos()
    for v in D['vehicles']:
        for b in v.get('bookings',[]):
            if not str(b.get('clientName','')).startswith('PRUEBA'):b['clientName']='PRUEBA '+str(b.get('clientName',''))
            if not b.get('clientDni'):b['clientDni']='00000041A'
    return D

def archivo():
    b80=H._bk(80,-480,-476,'PRUEBA Archivada Con Firma',210,returned=True,delivered=True,clientDni='00000080A')
    b80['startDate']='2025-03-10';b80['endDate']='2025-03-14'
    b80['firmas']={'contrato':{'at':'2025-03-10T09:15:00.000Z','r':1600,'p':[[100,600,200,300,300,650,400,280,500,620,650,350,800,500]]}}
    b81=H._bk(81,-470,-466,'PRUEBA Archivada Sin Firma',150,returned=True,delivered=True)
    b81['startDate']='2025-03-20';b81['endDate']='2025-03-24'
    return {'users/demo/data/archive_2025':{'year':2025,'vehicles':[{'id':'v3','name':'Renault','plate':'2222CCC','bookings':[b80,b81],'finances':[]}],'bizFinances':[],'quotes':[]}}

DIALOGS="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CFR=true;window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return window.__CFR};"
IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""
CAPT="window._savePDF=function(d,f){window.__PDF=[f,d.output('datauristring')]};true"

def abrir(br,w,h,errs):
    ctx,pg=H.open_app(br,data=datos(),actas=archivo(),extra=DIALOGS,errs=errs,viewport={'width':w,'height':h})
    pg.evaluate(CAPT)
    return ctx,pg

def shot(pg,name):
    if CAP:pg.screenshot(path=os.path.join(CAP,name+'.png'))

def trazo(pg,touch=False,fase=0.0):
    box=pg.locator('#fiCv').bounding_box()
    pts=[(box['x']+30+i*3.6, box['y']+box['height']*0.55-box['height']*0.22*math.sin(i/5+fase)-i*0.5) for i in range(70)]
    pts2=[(box['x']+60+i*5, box['y']+box['height']*0.62+8*math.sin(i/3+fase)) for i in range(40)]
    if not touch:
        for P in (pts,pts2):
            pg.mouse.move(*P[0]);pg.mouse.down()
            for q in P[1:]:pg.mouse.move(*q)
            pg.mouse.up()
    else:
        for P in (pts,pts2):
            ev=lambda t,q:pg.evaluate("""([t,x,y])=>{const c=document.getElementById('fiCv');c.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:x,clientY:y,buttons:t==='pointerup'?0:1}));}""",[t,q[0],q[1]])
            ev('pointerdown',P[0])
            for q in P[1:]:ev('pointermove',q)
            ev('pointerup',P[-1])
    pg.wait_for_timeout(100)

def tinta(pg):
    return pg.evaluate("""()=>{const c=document.getElementById('fiCv');if(!c)return -1;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4){if(d[i+3]>40&&d[i]<120)n++;}return n;}""")

def firmas(pg,bid):
    return pg.evaluate("b=>{const vb=_fxVB(b);return vb&&vb.b.firmas?JSON.parse(JSON.stringify(vb.b.firmas)):null}",bid)

def nube(pg,bid):
    return pg.evaluate("""b=>{const m=(window.__FS||{})['users/demo/data/main']||{};let r=null;(m.vehicles||[]).forEach(v=>(v.bookings||[]).forEach(x=>{if(x.id===b)r=x.firmas||null}));return r;}""",bid)

def pdf_contrato(pg,vid,bid,name):
    pg.evaluate("window.__PDF=null;window.__AL=[];closeSheet();openContractForm('%s','%s')"%(vid,bid));pg.wait_for_timeout(500)
    pg.evaluate("(()=>{const e=document.getElementById('ctClNac');if(e&&!e.value)e.value='1990-05-14';})()")
    pg.evaluate("generateContractPDF('%s','%s')"%(vid,bid));pg.wait_for_timeout(2500)
    r=pg.evaluate("window.__PDF")
    if not r:return None,pg.evaluate("window.__AL")
    f=os.path.join(TMP,name+'.pdf');open(f,'wb').write(base64.b64decode(r[1].split(',',1)[1]))
    return f,[]

def pdf_acta(pg,bid,fase,name):
    r=pg.evaluate("f=>_actaPDF(f[0],f[1]).then(r=>({name:r.name,u:r.doc.output('datauristring')}))",[bid,fase])
    f=os.path.join(TMP,name+'.pdf');open(f,'wb').write(base64.b64decode(r['u'].split(',',1)[1]))
    return f

def analiza(path):
    """Por página: texto y nº de segmentos curvos/diagonales oscuros (trazos de firma dibujados con doc.lines)."""
    import pdfplumber
    out=[]
    with pdfplumber.open(path) as pdf:
        for p in pdf.pages:
            t=p.extract_text() or ''
            n=0
            for c in p.curves:
                col=c.get('stroking_color')
                if isinstance(col,(list,tuple)) and len(col)==3 and max(col)<0.3:n+=1
            out.append((t,n,len(p.lines)))
    return out

def taps(pg,sel):
    return pg.evaluate("""s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [e.id||e.className||e.tagName,Math.round(r.height*10)/10,Math.round(r.width*10)/10];})""",sel)

def ficha(pg,bid):
    pg.evaluate("closeSheet();showBookingById('%s')"%bid);pg.wait_for_timeout(700)

def sec(pg):
    return pg.evaluate("(document.getElementById('fiSec')||{}).innerText||''")

with H.playwright() as p:
    br=H.launch(p)
    for w,h,modo in [(390,844,'móvil 390'),(1280,900,'escritorio 1280')]:
        errs=[]
        ctx,pg=abrir(br,w,h,errs)
        J=lambda js,a=None:pg.evaluate(js,a)
        # ── PDF sin firma (referencia) ──
        f0,al=pdf_contrato(pg,'v4','b41','contrato_sin_%d'%w)
        chk(f0 is not None,'%s · contrato sin firma: se genera'%modo,al)
        a_sin={fa:pdf_acta(pg,'b41',fa,'acta_%s_sin_%d'%(fa,w)) for fa in ('entrega','devolucion')}
        A0=analiza(f0) if f0 else []
        S0={fa:analiza(x) for fa,x in a_sin.items()}
        chk(f0 and not any('Firmado ' in t for t,_,_ in A0),'%s · contrato sin firma: no aparece «Firmado»'%modo)
        for fa in S0:chk(not any('Firmado ' in t for t,_,_ in S0[fa]),'%s · acta de %s sin firma: no aparece «Firmado»'%(modo,fa))

        # ── Ficha: sección Firmas ──
        ficha(pg,'b41')
        s=sec(pg)
        chk(all(x in s for x in ['Firmas','Contrato','Acta de entrega','Acta de devolución']) and s.count('SIN FIRMAR')==3,'%s · ficha de alquiler devuelto: Firmas con contrato y las dos actas, sin firmar'%modo,s)
        ficha(pg,'b3')
        s=sec(pg)
        chk('Acta de entrega' in s and 'Acta de devolución' not in s,'%s · alquiler entregado sin devolver: contrato y acta de entrega'%modo,s)
        ficha(pg,'b1')
        s=sec(pg)
        chk('Contrato' in s and 'Acta de entrega' not in s,'%s · alquiler sin entregar: solo el contrato'%modo,s)
        ficha(pg,'b41')
        t=taps(pg,'#fiSec button');chk(t and all(x[1]>=44 for x in t),'%s · botones «Firmar» de la ficha ≥ 44 px'%modo,t)
        chk(not J("document.getElementById('SH').scrollWidth>document.getElementById('SH').clientWidth+1"),'%s · ficha sin desbordes'%modo)
        shot(pg,'ficha_sin_firmar_%d'%w)

        # ── Lienzo del contrato ──
        pg.click('.fi-r[data-fi=contrato] button:has-text("Firmar")');pg.wait_for_timeout(400)
        chk(J("!!document.getElementById('fiOv')&&!!document.getElementById('fiCv')"),'%s · «Firmar» abre el lienzo'%modo)
        chk('CONTRATO' in J("document.getElementById('fiTit').textContent").upper(),'%s · el lienzo indica que se firma el contrato'%modo)
        ta=J("getComputedStyle(document.getElementById('fiCv')).touchAction")
        chk(ta=='none','%s · lienzo con touch-action: none'%modo,ta)
        chk(J("getComputedStyle(document.getElementById('fiOv')).touchAction")=='none','%s · fondo del diálogo sin gestos de desplazamiento'%modo)
        bg=J("getComputedStyle(document.querySelector('.fi-pad')).backgroundColor")
        chk(bg.replace(' ','') in ('rgb(251,250,246)',),'%s · fondo del lienzo claro tipo papel'%modo,bg)
        t=taps(pg,'#fiOv button');chk(len(t)==4 and all(x[1]>=44 and x[2]>=44 for x in t),'%s · Cancelar, Limpiar, Guardar y cerrar ≥ 44 px'%modo,t)
        chk(not J("document.getElementById('fiOv').scrollWidth>innerWidth+1") and not J("document.documentElement.scrollWidth>innerWidth+1"),'%s · lienzo sin desbordes'%modo)
        shot(pg,'lienzo_vacio_%d'%w)
        # guardar vacío
        pg.click('#fiGuardar');pg.wait_for_timeout(200)
        chk(J("!document.getElementById('fiW').hidden") and 'No hay ninguna firma' in J("document.getElementById('fiW').textContent") and J("!!document.getElementById('fiOv')"),'%s · Guardar sin trazar: aviso y no se guarda'%modo)
        chk(firmas(pg,'b41') is None,'%s · Guardar vacío no guarda nada'%modo)
        # un toque suelto tampoco es una firma
        bx=pg.locator('#fiCv').bounding_box();pg.mouse.click(bx['x']+80,bx['y']+80);pg.wait_for_timeout(100)
        pg.click('#fiGuardar');pg.wait_for_timeout(200)
        chk(firmas(pg,'b41') is None and J("!document.getElementById('fiW').hidden"),'%s · un toque suelto no cuenta como firma'%modo)
        # trazo con ratón
        trazo(pg,touch=False)
        n1=tinta(pg);chk(n1>200,'%s · el trazo con ratón se dibuja en el lienzo'%modo,n1)
        shot(pg,'lienzo_firmado_%d'%w)
        pg.click('#fiLimpiar');pg.wait_for_timeout(150)
        n2=tinta(pg);chk(n2==0,'%s · «Limpiar» borra el trazo'%modo,n2)
        pg.click('#fiGuardar');pg.wait_for_timeout(150)
        chk(firmas(pg,'b41') is None,'%s · tras Limpiar, Guardar vuelve a avisar y no guarda'%modo)
        # desplazamiento de la hoja mientras se firma: no cambia
        st0=J("[document.getElementById('SH').scrollTop,scrollY]")
        trazo(pg,touch=(w<768),fase=0.3)
        st1=J("[document.getElementById('SH').scrollTop,scrollY]")
        chk(st0==st1,'%s · firmar no desplaza la hoja ni la página'%modo,[st0,st1])
        pg.click('#fiGuardar');pg.wait_for_timeout(500)
        F=firmas(pg,'b41')
        chk(F and 'contrato' in F and not J("document.getElementById('fiOv')"),'%s · Guardar guarda la firma del contrato y cierra el lienzo'%modo,F and list(F))
        fc=(F or {}).get('contrato') or {}
        tam=len(json.dumps(fc,separators=(',',':')))
        chk(fc and tam<4000 and isinstance(fc.get('p'),list) and fc['p'] and all(isinstance(c,int) and 0<=c<=1000 for s_ in fc['p'] for c in s_),'%s · firma compacta: trazos enteros 0..1000, %s bytes'%(modo,tam))
        chk(str(fc.get('at','')).startswith('2026-11-20T'),'%s · la firma guarda su fecha y hora'%modo,fc.get('at'))
        pg.wait_for_timeout(1300)
        nb=nube(pg,'b41');chk(nb and 'contrato' in nb,'%s · la firma se guarda en data/main dentro del alquiler'%modo,nb and list(nb))
        s=sec(pg)
        chk('FIRMADO' in s and 'Firmado el 20/11/2026 10:00' in s and 'Ver firma' in s and 'Volver a firmar' in s,'%s · la ficha indica «Firmado» con fecha y hora, «Ver firma» y «Volver a firmar»'%modo,s)

        # ── Actas con eventos táctiles (pointerType touch) ──
        for fa,fase in (('entrega',1.1),('devolucion',2.2)):
            pg.click('.fi-r[data-fi=%s] button:has-text("Firmar")'%fa);pg.wait_for_timeout(400)
            chk(fa.replace('devolucion','DEVOLUCIÓN').replace('entrega','ENTREGA').upper() in J("document.getElementById('fiTit').textContent").upper(),'%s · el lienzo indica el acta de %s'%(modo,fa))
            trazo(pg,touch=True,fase=fase)
            pg.click('#fiGuardar');pg.wait_for_timeout(500)
            F=firmas(pg,'b41')
            chk(F and fa in F,'%s · firma del acta de %s guardada (eventos táctiles)'%(modo,fa),F and list(F))
        pg.wait_for_timeout(1300)
        nb=nube(pg,'b41');chk(nb and set(nb)=={'contrato','entrega','devolucion'},'%s · las tres firmas en data/main'%modo,nb and list(nb))
        t=taps(pg,'#fiSec button');chk(t and all(x[1]>=44 for x in t),'%s · botones «Ver firma» / «Volver a firmar» ≥ 44 px'%modo,t)
        chk(not J("document.getElementById('SH').scrollWidth>document.getElementById('SH').clientWidth+1"),'%s · ficha firmada sin desbordes'%modo)
        shot(pg,'ficha_firmada_%d'%w)

        # ── Ver firma ──
        pg.click('.fi-r[data-fi=entrega] button:has-text("Ver firma")');pg.wait_for_timeout(400)
        chk(J("!!document.getElementById('fiOv')") and 'Firmado el 20/11/2026' in J("document.getElementById('fiOv').innerText") and tinta(pg)>200,'%s · «Ver firma» muestra la firma guardada y su fecha'%modo)
        shot(pg,'ver_firma_%d'%w)
        pg.click('#fiCerrar');pg.wait_for_timeout(200)
        chk(not J("document.getElementById('fiOv')"),'%s · «Cerrar» cierra la vista de la firma'%modo)

        # ── Volver a firmar ──
        antes=firmas(pg,'b41')['contrato']
        J("window.__CFR=false;window.__CF=[]")
        pg.click('.fi-r[data-fi=contrato] button:has-text("Volver a firmar")');pg.wait_for_timeout(300)
        chk(J("window.__CF.length")==1 and not J("document.getElementById('fiOv')") and firmas(pg,'b41')['contrato']==antes,'%s · «Volver a firmar» pide confirmación; si se cancela, no cambia nada'%modo)
        J("window.__CFR=true")
        pg.click('.fi-r[data-fi=contrato] button:has-text("Volver a firmar")');pg.wait_for_timeout(300)
        chk(J("!!document.getElementById('fiOv')"),'%s · «Volver a firmar» confirmado abre el lienzo'%modo)
        pg.click('#fiCancelar');pg.wait_for_timeout(200)
        chk(not J("document.getElementById('fiOv')") and firmas(pg,'b41')['contrato']==antes,'%s · «Cancelar» no cambia la firma guardada'%modo)
        pg.click('.fi-r[data-fi=contrato] button:has-text("Volver a firmar")');pg.wait_for_timeout(300)
        trazo(pg,fase=1.7);pg.click('#fiGuardar');pg.wait_for_timeout(400)
        chk(firmas(pg,'b41')['contrato']!=antes and firmas(pg,'b41')['contrato']['p']!=antes['p'],'%s · volver a firmar sustituye la firma'%modo)

        # ── PDF con firma ──
        f1,al=pdf_contrato(pg,'v4','b41','contrato_con_%d'%w)
        chk(f1 is not None,'%s · contrato con firma: se genera'%modo,al)
        if f1:
            A1=analiza(f1)
            chk(len(A1)==len(A0),'%s · contrato con firma: mismas páginas que sin firma'%modo,[len(A0),len(A1)])
            pg3=[i for i,(t,_,_) in enumerate(A1) if 'EL ARRENDATARIO' in t and 'EL ARRENDADOR' in t]
            chk(any('Firmado 20/11/2026' in A1[i][0] for i in pg3),'%s · contrato: fecha y hora de la firma junto a «EL ARRENDATARIO»'%modo,[A1[i][0][-300:] for i in pg3])
            chk(pg3 and A1[pg3[0]][1]>A0[pg3[0]][1],'%s · contrato: trazos de la firma estampados'%modo,pg3 and [A0[pg3[0]][1],A1[pg3[0]][1]])
            pdev=[i for i,(t,_,_) in enumerate(A1) if 'en devolución' in t]
            chk(pdev and 'Firmado 20/11/2026' in A1[pdev[0]][0] and A1[pdev[0]][1]>A0[pdev[0]][1],'%s · contrato (anexo): firma de devolución en su recuadro con fecha'%modo,pdev)
            if CAP:
                import subprocess
                for i in pg3[:1]+pdev[:1]:subprocess.run(['pdftoppm','-r','80','-png','-f',str(i+1),'-l',str(i+1),f1,os.path.join(CAP,'pdf_contrato_p%d_%d'%(i+1,w))])
        for fa in ('entrega','devolucion'):
            f=pdf_acta(pg,'b41',fa,'acta_%s_con_%d'%(fa,w));A=analiza(f);B=S0[fa]
            chk(any('Firmado 20/11/2026' in t for t,_,_ in A),'%s · acta de %s: fecha y hora de la firma'%(modo,fa))
            chk(sum(x[1] for x in A)>sum(x[1] for x in B),'%s · acta de %s: trazos de la firma estampados'%(modo,fa),[sum(x[1] for x in B),sum(x[1] for x in A)])
            chk(len(A)==len(B),'%s · acta de %s con firma: mismas páginas'%(modo,fa))
            if CAP:
                import subprocess
                subprocess.run(['pdftoppm','-r','80','-png','-f','1','-l','1',f,os.path.join(CAP,'pdf_acta_%s_%d'%(fa,w))])
        # otro alquiler sin firmar: PDF limpio
        f2,_=pdf_contrato(pg,'v3','b3','contrato_b3_%d'%w)
        chk(f2 and not any('Firmado ' in t for t,_,_ in analiza(f2)),'%s · otro alquiler sin firmar: contrato sin cambios'%modo)

        # ── Archivado: solo lectura ──
        ficha(pg,'b80')
        s=sec(pg)
        chk('FIRMADO' in s and 'Ver firma' in s and 'Volver a firmar' not in s and 'solo lectura' in s,'%s · archivado firmado: se ve la firma, sin poder cambiarla'%modo,s)
        ficha(pg,'b81')
        s=sec(pg)
        chk('SIN FIRMAR' in s and 'Firmar' not in s.replace('SIN FIRMAR',''),'%s · archivado sin firmar: no ofrece firmar'%modo,s)
        J("_fiFirmar('b81','contrato')");pg.wait_for_timeout(200)
        chk(not J("document.getElementById('fiOv')") and firmas(pg,'b81') is None,'%s · archivado: firmar bloqueado'%modo)
        pg.evaluate(CAPT)
        r=J("_actaPDF('b80','entrega').then(r=>r.doc.output('datauristring'))")
        fa_=os.path.join(TMP,'acta_arch_%d.pdf'%w);open(fa_,'wb').write(base64.b64decode(r.split(',',1)[1]))
        chk(not any('Firmado ' in t for t,_,_ in analiza(fa_)),'%s · archivado: acta de entrega sin firma propia, limpia'%modo)

        # ── Copia v4 ──
        bo=J("JSON.parse(JSON.stringify(_backupObject()))")
        chk(J("_validateBackup(_backupObject())")=='','%s · copia v4 con firmas: válida'%modo,J("_validateBackup(_backupObject())"))
        bks=[b for v in bo['vehicles'] for b in v.get('bookings',[]) if b['id']=='b41']
        chk(bks and set(bks[0].get('firmas',{}))=={'contrato','entrega','devolucion'},'%s · la copia v4 exporta las firmas dentro del alquiler'%modo)
        chk(any(b['id']=='b80' and 'firmas' in b for v in bo['vehicles'] for b in v.get('bookings',[])),'%s · la copia v4 incluye las firmas de alquileres archivados'%modo)
        S_antes=J("JSON.stringify(_fxVB('b41').b.firmas)")
        J("(()=>{_fxVB('b41').b.firmas=null;delete _fxVB('b41').b.firmas;})()")
        J(IMP,bo);pg.wait_for_timeout(1500)
        chk(J("JSON.stringify(_fxVB('b41').b.firmas)")==S_antes,'%s · importar la copia v4 con firmas las restaura'%modo)
        vieja=copy.deepcopy(bo)
        for v in vieja['vehicles']:
            for b in v.get('bookings',[]):b.pop('firmas',None)
        chk(J("_validateBackup(%s)"%json.dumps(vieja))=='','%s · copia v4 antigua sin firmas: válida'%modo,J("_validateBackup(%s)"%json.dumps(vieja)))
        J(IMP,vieja);pg.wait_for_timeout(1500)
        chk(firmas(pg,'b41') is None and J("_fxVB('b41').b.clientName").startswith('PRUEBA'),'%s · importar copia antigua: alquileres sin firmas, sin errores'%modo)
        base=copy.deepcopy(bo)
        def con(fm):
            d=copy.deepcopy(base)
            for v in d['vehicles']:
                for b in v.get('bookings',[]):
                    if b['id']=='b41':b['firmas']=fm
            return d
        ok=bks[0]['firmas']['contrato']
        malos=[('firmas texto','firmas'),('firma lista',{'contrato':[1,2]}),('sin fecha',{'contrato':dict(ok,at='')}),('fecha mala',{'contrato':dict(ok,at='ayer')}),
               ('proporción texto',{'contrato':dict(ok,r='2')}),('sin trazos',{'contrato':dict(ok,p=[])}),('coordenada fuera',{'contrato':dict(ok,p=[[0,0,1200,5]])}),
               ('coordenada decimal',{'contrato':dict(ok,p=[[0,0,10.5,5]])}),('trazo impar',{'contrato':dict(ok,p=[[0,0,5]])}),
               ('tipo desconocido',{'recibo':ok}),('demasiados puntos',{'contrato':dict(ok,p=[[i%1000,i%997] for i in range(3100)])}),
               ('demasiados trazos',{'contrato':dict(ok,p=[[1,1,2,2]]*81)})]
        for nom,fm in malos:
            e=J("_validateBackup(%s)"%json.dumps(con(fm)))
            chk(bool(e) and 'firmas' in e,'%s · copia con firma mal formada (%s): rechazada'%(modo,nom),e)
        chk(J("_validateBackup(%s)"%json.dumps(con({'contrato':ok,'entrega':None})))=='','%s · firma nula en un documento: válida'%modo)
        chk(not errs,'%s · sin errores JS ni de CSP'%modo,errs[:5])
        ctx.close()
    br.close()
H.fin()
