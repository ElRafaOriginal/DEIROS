# PR 13 · Claridad de textos, menús, «Antes de entregar» y letra mínima 12 px.
# Comprueba: aclaración visible del IVA estimado en Analítica (y que el cálculo «sin IVA (aprox.)» no cambia);
# línea aclaratoria de la cifra del mes en Resumen, Negocio y Analítica;
# menús coherentes en móvil (390 px) y escritorio (1280 px): «Resumen», «Flota», «Presupuestos» (sin «Dashboard» ni «Vehículos»);
# «Antes de entregar»: check manual persistente de DNI/NIE y carnet (b.preEntrega) y contrato firmado conectado con b.firmas.contrato;
# copia v4 con preEntrega, copia v4 antigua sin él y rechazo de preEntrega mal formado;
# placeholder «Tu contraseña» en el acceso;
# letra computada (getComputedStyle) ≥ 12 px en las pantallas principales, sin desborde horizontal y sin errores JS/CSP, a 390 y 1280 px.
# Datos inventados (PRUEBA). Firebase simulado en memoria. Uso: python3 tests/test_claridad_12px.py
import sys,os,json,copy,math
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
CAP=os.environ.get('DEIROS_CAPTURAS','')

def datos():
    D=H.datos()
    for v in D['vehicles']:
        for b in v.get('bookings',[]):
            if not str(b.get('clientName','')).startswith('PRUEBA'):b['clientName']='PRUEBA '+str(b.get('clientName',''))
    return D

DIALOGS="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CFR=true;window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return window.__CFR};"
IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""

SCAN=r"""()=>{
  const bad=[];
  for(const el of document.querySelectorAll('body *')){
    if(!el||el.closest('svg,script,style,noscript'))continue;
    const st=getComputedStyle(el);
    if(st.display==='none'||st.visibility==='hidden'||parseFloat(st.opacity)===0)continue;
    const r=el.getBoundingClientRect();
    if(r.width<0.5||r.height<0.5)continue;
    let own='';
    for(const n of el.childNodes){if(n.nodeType===3)own+=n.textContent;}
    if(el.placeholder)own+=' '+el.placeholder;
    if(/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)&&el.value)own+=' '+el.value;
    if(!own.replace(/\s+/g,''))continue;
    const fs=parseFloat(st.fontSize);
    if(fs>0&&fs<11.99){
      const cls=(typeof el.className==='string'?el.className:'').trim().slice(0,48);
      bad.push({tag:el.tagName,id:el.id||'',cls,fs:Math.round(fs*10)/10,t:own.trim().slice(0,48)});
    }
  }
  return bad;
}"""
# Desborde horizontal real: ¿se puede desplazar la página a la derecha? (en escritorio body.scrollWidth cuenta elementos
# desplazados fuera de pantalla que ya estaban en main y que no permiten desplazar: se comprueba con scrollX)
OVER=r"""()=>{const x0=window.scrollX;window.scrollTo(99999,0);const x=window.scrollX;window.scrollTo(x0,0);return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,x:x}}"""

VIEWS=[
    ('Resumen','nav("dashboard")'),
    ('Alquileres','nav("rentals")'),
    ('Flota','nav("vehicles")'),
    ('Flota extendida','_vListMode="extended";nav("vehicles")'),
    ('Ficha del coche','openV("v3")'),
    ('Presupuestos','nav("contracts")'),
    ('Negocio','nav("biz")'),
    ('Clientes','nav("clients")'),
    ('Agenda','nav("agenda")'),
    ('Propietarios','nav("owners")'),
    ('Analítica','nav("analytics")'),
    ('Archivo','nav("archive")'),
    ('Recurrentes','nav("recurring")'),
    ('Multas','nav("multas")'),
]

def shot(pg,name):
    if CAP:pg.screenshot(path=os.path.join(CAP,name+'.png'))

def trazo(pg):
    box=pg.locator('#fiCv').bounding_box()
    for k,(dy,n) in enumerate(((0.55,70),(0.62,40))):
        pts=[(box['x']+30+k*30+i*(3.6 if k==0 else 5), box['y']+box['height']*dy-box['height']*0.2*math.sin(i/5+k)) for i in range(n)]
        pg.mouse.move(*pts[0]);pg.mouse.down()
        for q in pts[1:]:pg.mouse.move(*q)
        pg.mouse.up()
    pg.wait_for_timeout(100)

def filas(pg):
    return pg.evaluate("[...document.querySelectorAll('#fxPre .fx-pr')].map(r=>[r.className.replace('fx-pr','').trim(),r.querySelector('span').textContent.replace(/\\s+/g,' ').trim(),((r.querySelector('button')||{}).textContent||'').trim()])")

def fila(pg,txt):
    return next((f for f in filas(pg) if txt in f[1]),None)

def nube_bk(pg,bid):
    return pg.evaluate("""b=>{const m=(window.__FS||{})['users/demo/data/main']||{};let r=null;(m.vehicles||[]).forEach(v=>(v.bookings||[]).forEach(x=>{if(x.id===b)r=JSON.parse(JSON.stringify(x))}));return r;}""",bid)

def abrir_entrega(pg,bid):
    pg.evaluate("closeSheet();_fxDeliver('%s')"%bid);pg.wait_for_timeout(700)

with H.playwright() as p:
    br=H.launch(p)
    for w,h,modo in [(390,844,'móvil 390'),(1280,900,'escritorio 1280')]:
        errs=[]
        ctx,pg=H.open_app(br,data=datos(),extra=DIALOGS,errs=errs,viewport={'width':w,'height':h})
        J=pg.evaluate
        desk=w>=1280

        # ── 1. Menús ──
        if desk:
            menu=J("[...document.querySelectorAll('#deskSidebar .desk-lbl')].map(e=>e.textContent.trim())")
        else:
            pg.evaluate("toggleHamburger()");pg.wait_for_timeout(500)
            menu=J("[...document.querySelectorAll('#hamburgerPanel .hmenu-lbl')].map(e=>e.textContent.trim())")
            shot(pg,'menu-movil-%d'%w)
            pg.evaluate("closeHamburger()");pg.wait_for_timeout(300)
        bajo=J("[...document.querySelectorAll('#BN .ni-lbl')].map(e=>e.textContent.trim())")
        chk('Presupuestos' in menu,'%s · el menú dice «Presupuestos»'%modo,menu)
        chk('Contratos' not in menu,'%s · el menú ya no dice «Contratos»'%modo,menu)
        chk(not any(x.lower() in ('dashboard','vehículos') for x in menu+bajo),'%s · ni «Dashboard» ni «Vehículos» en los menús'%modo,[menu,bajo])
        if desk:
            chk('Resumen' in menu and 'Flota' in menu,'%s · el menú lateral dice «Resumen» y «Flota»'%modo,menu)
            shot(pg,'menu-escritorio-%d'%w)
        else:
            chk(bajo[:4]==['RESUMEN','ALQUIL.','FLOTA','NEGOCIO'],'%s · la barra inferior sigue con Resumen y Flota'%modo,bajo)
            shot(pg,'barra-inferior-%d'%w)
        pg.evaluate("nav('contracts')");pg.wait_for_timeout(500)
        tit=J("(document.getElementById('%s')||{}).textContent"%('deskTitle' if desk else 'TT'))
        chk(tit=='Presupuestos','%s · el título de la pantalla de presupuestos es «Presupuestos»'%modo,tit)
        pg.evaluate("nav('contracts');0")
        chk(J("document.querySelectorAll('#PC .qt-e, #PC .d-list, #PC .ct-new').length>0"),'%s · la pantalla «Presupuestos» sigue abriendo los presupuestos'%modo)

        # ── 2. Analítica: IVA estimado ──
        pg.evaluate("nav('analytics')");pg.wait_for_timeout(600)
        si=J("(document.querySelector('.an-si')||{}).textContent||''")
        esp=J("(()=>{const X=new Map(),A=V.filter(v=>!v.archived),R=_anRange(A,X),S=_anStatsN(A,R.ms,X,_anGen());return 'sin IVA (aprox.) '+fmt(S.sin);})()")
        chk(si.strip()==esp.strip(),'%s · Analítica mantiene el mismo «sin IVA (aprox.)» calculado como antes'%modo,[si,esp])
        acl=J("(()=>{const e=document.getElementById('aclIvaAnalitica');if(!e)return null;const r=e.getBoundingClientRect();return {t:e.textContent,vis:r.width>0&&r.height>0,fs:parseFloat(getComputedStyle(e).fontSize)};})()")
        chk(acl and acl['vis'] and 'estimación aproximada' in acl['t'] and 'IVA real' in acl['t'] and 'Negocio' in acl['t'],
            '%s · Analítica aclara que el IVA es una estimación aproximada y que el IVA real por forma de pago está en Negocio'%modo,acl)
        s_=J("document.querySelector('.an-si')&&document.getElementById('aclIvaAnalitica')?document.querySelector('.an-si').compareDocumentPosition(document.getElementById('aclIvaAnalitica'))&4:0")
        chk(bool(s_),'%s · la aclaración del IVA está junto a la cifra «sin IVA (aprox.)»'%modo)
        shot(pg,'analitica-%d'%w)

        # ── 3. Línea aclaratoria del mes ──
        for nombre,js,eid,debe in [('Resumen','nav("dashboard")','aclResumen',['parte del propietario','Negocio']),
                                  ('Negocio','nav("biz")','aclNegocio',['comisión','propietario','Resumen']),
                                  ('Analítica','nav("analytics")','aclAnalitica',['Negocio','comisión'])]:
            pg.evaluate(js);pg.wait_for_timeout(600)
            a=J("(()=>{const e=document.getElementById('%s');if(!e)return null;const r=e.getBoundingClientRect();return {t:e.textContent,vis:r.width>0&&r.height>0,fs:parseFloat(getComputedStyle(e).fontSize)};})()"%eid)
            chk(a and a['vis'] and a['t'].startswith('Qué incluye') and all(x in a['t'] for x in debe) and a['fs']>=12,
                '%s · %s explica en una línea qué incluye la cifra del mes'%(modo,nombre),a)
            o=J(OVER)
            chk(o['sw']<=o['iw']+1 and o['x']==0,'%s · %s sin desborde horizontal'%(modo,nombre),o)
            if nombre!='Analítica':shot(pg,nombre.lower()+'-%d'%w)

        # ── 4. Antes de entregar ──
        abrir_entrega(pg,'b1')
        chk(J("!!document.getElementById('fxPre')"),'%s · se abre «Entregar coche» con «Antes de entregar»'%modo)
        f=fila(pg,'DNI/NIE y carnet')
        chk(f and f[0]=='w' and f[1]=='DNI/NIE y carnet sin comprobar' and f[2]=='Comprobado','%s · DNI/NIE y carnet: sin comprobar al principio, con botón «Comprobado»'%modo,f)
        f=fila(pg,'Contrato')
        chk(f and f[0]=='w' and f[1]=='Contrato sin firmar' and f[2]=='Firmar','%s · contrato sin firmar: pendiente, con botón «Firmar»'%modo,f)
        ch=J("(document.querySelector('#fxPre .fx-ph .chip')||{}).textContent||''")
        chk('por revisar' in ch,'%s · la cabecera cuenta los nuevos puntos pendientes'%modo,ch)
        shot(pg,'antes-entregar-sin-firmar-%d'%w)
        pg.evaluate("document.getElementById('fxKm').value='55555'")
        pg.click('#fxPreDocs');pg.wait_for_timeout(500)
        f=fila(pg,'DNI/NIE y carnet')
        chk(f and f[0]=='ok' and f[1]=='DNI/NIE y carnet comprobados' and f[2]=='Desmarcar','%s · «Comprobado» marca DNI/NIE y carnet en verde'%modo,f)
        b=J("JSON.parse(JSON.stringify(_fxVB('b1').b.preEntrega||null))")
        chk(b=={'docs':True},'%s · se guarda b.preEntrega = {docs:true} en el alquiler'%modo,b)
        pg.wait_for_timeout(1500)
        nb=nube_bk(pg,'b1')
        chk(nb and nb.get('preEntrega')=={'docs':True},'%s · b.preEntrega llega a la nube (data/main)'%modo,nb and nb.get('preEntrega'))
        chk(J("document.getElementById('fxKm').value")=='55555','%s · marcar no cierra la hoja ni pierde lo escrito'%modo)
        pg.evaluate("closeSheet()");pg.wait_for_timeout(300)
        abrir_entrega(pg,'b1')
        f=fila(pg,'DNI/NIE y carnet')
        chk(f and f[0]=='ok','%s · al volver a abrir la entrega, DNI/NIE y carnet siguen comprobados'%modo,f)
        pg.click('#fxPreDocs');pg.wait_for_timeout(500)
        f=fila(pg,'DNI/NIE y carnet')
        chk(f and f[0]=='w' and J("_fxVB('b1').b.preEntrega===undefined"),'%s · «Desmarcar» vuelve a pendiente y quita el campo'%modo,f)
        pg.click('#fxPreDocs');pg.wait_for_timeout(400)
        # Firmar el contrato desde la lista
        pg.click('#fxPre button:has-text("Firmar")');pg.wait_for_timeout(600)
        chk(J("!!document.getElementById('fiOv')&&!!document.getElementById('fxPre')"),'%s · «Firmar» abre el lienzo de firma del contrato sin cerrar la entrega'%modo)
        trazo(pg)
        pg.click('#fiGuardar');pg.wait_for_timeout(900)
        f=fila(pg,'Contrato')
        chk(f and f[0]=='ok' and f[1].startswith('Contrato firmado el ') and f[2]=='Ver firma','%s · al firmar el contrato, «Antes de entregar» lo marca firmado automáticamente'%modo,f)
        chk(J("!!_fiGet(_fxVB('b1').b,'contrato')"),'%s · la firma queda en b.firmas.contrato'%modo)
        shot(pg,'antes-entregar-firmado-%d'%w)
        pg.click('#fxPre button:has-text("Ver firma")');pg.wait_for_timeout(500)
        chk(J("!!document.getElementById('fiOv')"),'%s · «Ver firma» muestra la firma del contrato'%modo)
        pg.evaluate("_fiClose()");pg.wait_for_timeout(200)
        chk(J("[...document.querySelectorAll('#fxPre button')].every(b=>b.getBoundingClientRect().height>=44)"),'%s · botones de «Antes de entregar» ≥ 44 px'%modo)
        o=J(OVER);chk(o['sw']<=o['iw']+1 and o['x']==0,'%s · «Antes de entregar» sin desborde horizontal'%modo,o)
        bad=J(SCAN);chk(not bad,'%s · «Antes de entregar» sin texto por debajo de 12 px'%modo,bad[:8])
        # Firma puesta desde la ficha: también se refleja
        pg.evaluate("closeSheet();(()=>{const b=_fxVB('b31').b;b.firmas={contrato:JSON.parse(JSON.stringify(_fxVB('b1').b.firmas.contrato))};})()")
        abrir_entrega(pg,'b31')
        f=fila(pg,'Contrato')
        chk(f and f[0]=='ok' and f[1].startswith('Contrato firmado'),'%s · un contrato firmado antes (desde la ficha) sale firmado en «Antes de entregar»'%modo,f)
        pg.evaluate("closeSheet()")

        # ── 5. Copia v4 ──
        bo=J("JSON.parse(JSON.stringify(_backupObject()))")
        chk(J("_validateBackup(_backupObject())")=='','%s · copia v4 con preEntrega: válida'%modo,J("_validateBackup(_backupObject())"))
        bks=[b for v in bo['vehicles'] for b in v.get('bookings',[]) if b['id']=='b1']
        chk(bks and bks[0].get('preEntrega')=={'docs':True},'%s · la copia v4 exporta preEntrega dentro del alquiler'%modo,bks and bks[0].get('preEntrega'))
        vieja=copy.deepcopy(bo)
        for v in vieja['vehicles']:
            for b in v.get('bookings',[]):b.pop('preEntrega',None)
        chk(J("_validateBackup(%s)"%json.dumps(vieja))=='','%s · copia v4 antigua sin preEntrega: válida'%modo,J("_validateBackup(%s)"%json.dumps(vieja)))
        J(IMP,vieja);pg.wait_for_timeout(1500)
        chk(J("_fxVB('b1').b.preEntrega===undefined") and J("_fxVB('b1').b.clientName").startswith('PRUEBA'),'%s · importar copia antigua: alquileres sin preEntrega, sin errores'%modo)
        abrir_entrega(pg,'b1')
        f=fila(pg,'DNI/NIE y carnet')
        chk(f and f[0]=='w','%s · copia antigua: DNI/NIE y carnet salen sin comprobar'%modo,f)
        pg.evaluate("closeSheet()")
        J(IMP,bo);pg.wait_for_timeout(1500)
        chk(J("JSON.stringify(_fxVB('b1').b.preEntrega)")=='{"docs":true}','%s · importar la copia v4 con preEntrega lo restaura'%modo)
        for nom,val in [('texto','si'),('lista',[True]),('docs texto',{'docs':'si'}),('docs número',{'docs':1})]:
            d=copy.deepcopy(bo)
            for v in d['vehicles']:
                for b in v.get('bookings',[]):
                    if b['id']=='b1':b['preEntrega']=val
            e=J("_validateBackup(%s)"%json.dumps(d))
            chk(bool(e) and 'antes de entregar' in e,'%s · copia con preEntrega mal formado (%s): rechazada'%(modo,nom),e)
        d=copy.deepcopy(bo)
        for v in d['vehicles']:
            for b in v.get('bookings',[]):
                if b['id']=='b1':b['preEntrega']={'docs':False}
        chk(J("_validateBackup(%s)"%json.dumps(d))=='','%s · preEntrega con docs:false: válida'%modo)

        # ── 6. Letra mínima y desbordes en las pantallas principales ──
        for nombre,js in VIEWS:
            pg.evaluate("closeSheet();try{%s}catch(e){}"%js);pg.wait_for_timeout(500)
            bad=J(SCAN)
            chk(not bad,'%s · ningún texto visible por debajo de 12 px en %s'%(modo,nombre),bad[:8])
            o=J(OVER)
            chk(o['sw']<=o['iw']+1 and o['x']==0,'%s · sin desborde horizontal en %s'%(modo,nombre),o)
        if not desk:
            pg.evaluate("nav('dashboard');toggleHamburger()");pg.wait_for_timeout(500)
            bad=J(SCAN);chk(not bad,'%s · menú lateral sin texto por debajo de 12 px'%modo,bad[:8])
            pg.evaluate("closeHamburger()")
            nb=J("[...document.querySelectorAll('#BN .ni-lbl, #BN .ni-new span')].map(e=>{const r=e.getBoundingClientRect();return [e.textContent.trim(),Math.round(r.left),Math.round(r.right),e.scrollWidth>e.clientWidth+1]})")
            chk(all(x[1]>=0 and x[2]<=w and not x[3] for x in nb),'%s · barra inferior: etiquetas a 12 px sin recortes'%modo,nb)
        pg.evaluate("nav('vehicles');openV('v3')");pg.wait_for_timeout(500)
        ctx.close()

        # ── 7. Acceso ──
        ctx=H.new_context(br,viewport={'width':w,'height':h})
        pg=ctx.new_page()
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('file://'+H.INDEX);pg.wait_for_timeout(900)
        ph=pg.evaluate("(document.getElementById('loginPass')||{}).placeholder")
        chk(ph=='Tu contraseña','%s · el acceso pide la contraseña con «Tu contraseña»'%modo,ph)
        vis=pg.evaluate("getComputedStyle(document.getElementById('loginScreen')).display!=='none'")
        if vis:
            shot(pg,'login-%d'%w)
            bad=pg.evaluate(SCAN);chk(not bad,'%s · acceso sin texto por debajo de 12 px'%modo,bad[:8])
            o=pg.evaluate(OVER);chk(o['sw']<=o['iw']+1 and o['x']==0,'%s · acceso sin desborde horizontal'%modo,o)
        ctx.close()
        chk(not errs,'%s · sin errores JS ni de CSP'%modo,errs[:5])
H.fin()
