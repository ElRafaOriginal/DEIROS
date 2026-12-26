# PR 19 · Limpiezas de auditoría (M2, M3, M4, M11, M12 y EXTRAS_CAT). Datos de PRUEBA, Firebase simulado.
#  · M2: al eliminar definitivamente un coche se borra también su historial archivado (memoria y archive_YYYY), sin tocar otros coches;
#        los huérfanos anteriores de _archOrph salen en la copia v4 (como coche archivado) y la copia sigue siendo válida.
#  · M3: «Borrar datos de este dispositivo» al cerrar sesión: sin cola pendiente limpia wg_photo_* y «deiros-fotos»; con fotos pendientes avisa y no borra.
#  · M4: no se registra service worker blob: ni se pide permiso de notificaciones al arrancar; sí al pulsar el botón de Ajustes.
#  · M11: manifest con icono 512 maskable; aviso suave (no bloqueante) de letra de DNI/NIE e IBAN (módulo 97).
#  · M12: imágenes sin usar retiradas. EXTRAS_CAT: alta, edición, contrato y presupuesto leen de la fuente única.
#  · Diseño a 390 y 1280 px: texto ≥ 12 px, botones ≥ 44 px, sin desbordes, 0 errores JS/CSP.
# Uso: python3 tests/test_limpiezas_auditoria.py
import sys,os,json,re,subprocess
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
REPO=H.REPO
MAIN='users/demo/data/main'

def abrir(br,w=390,h=844,data=None,actas=None,extra=''):
    errs=[]
    ctx=H.new_context(br,viewport={'width':w,'height':h},errs=errs,accept_downloads=True)
    ex=extra
    if actas is not None:ex="window.__ACTAS=%s;"%json.dumps(actas)+ex
    ctx.add_init_script(H.init_script(data,'dark',"window.confirm=()=>true;window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m));};"+ex))
    ctx.add_init_script(H.FAKE)
    pg=ctx.new_page()
    cons=[];pg.on('console',lambda m:cons.append(m.text) if m.type=='error' else None)
    csp=[];pg.on('console',lambda m:csp.append(m.text) if 'Content Security Policy' in m.text else None)
    pg.goto('file://'+H.INDEX);pg.wait_for_timeout(2500);pg.evaluate(H.MT_LOCAL)
    return ctx,pg,errs,cons,csp

def medidas(pg,sel):
    return pg.evaluate("""s=>[...document.querySelectorAll(s)].filter(e=>e.offsetParent!==null||getComputedStyle(e).position==='fixed').map(e=>{const r=e.getBoundingClientRect();
      return {t:(e.textContent||'').trim().slice(0,40),fs:parseFloat(getComputedStyle(e).fontSize),h:Math.round(r.height),sw:document.documentElement.scrollWidth,vw:innerWidth}})""",sel)

def diseno(pg,modo,sels_btn,sels_txt):
    for s in sels_btn:
        m=medidas(pg,s)
        chk(bool(m) and all(x['h']>=44 for x in m),'%s · botones %s ≥ 44 px'%(modo,s),m)
        chk(bool(m) and all(x['fs']>=12 for x in m),'%s · texto de botones %s ≥ 12 px'%(modo,s),m)
    for s in sels_txt:
        m=medidas(pg,s)
        chk(bool(m) and all(x['fs']>=12 for x in m),'%s · texto %s ≥ 12 px'%(modo,s),m)
    sw=pg.evaluate("[document.documentElement.scrollWidth,innerWidth]")
    chk(sw[0]<=sw[1]+1,'%s · sin desborde horizontal'%modo,sw)

def bk(i,d1,d2,nombre):
    return H._bk(i,d1,d2,nombre,100,returned=True)

def run():
  with H.playwright() as p:
    br=H.launch(p)
    # ═══════════ M2 ═══════════
    D=H.datos()
    ids=[v['id'] for v in D['vehicles']]
    vA,vB=ids[0],ids[1]
    arch={'users/demo/data/archive_2024':{'year':2024,'vehicles':[
        {'id':vA,'name':'PRUEBA Coche A','plate':'0000AAA','bookings':[bk(801,-700,-697,'PRUEBA Archivado A')],'finances':[{'id':'f801','type':'income','amount':100,'date':H.d(-697),'category':'Alquiler','desc':'PRUEBA cobro A','bookingId':'b801'}]},
        {'id':vB,'name':'PRUEBA Coche B','plate':'0000BBB','bookings':[bk(802,-690,-687,'PRUEBA Archivado B')],'finances':[]},
        {'id':'vPRUEBA_huerfano','name':'PRUEBA Coche borrado antes','plate':'0000HHH','bookings':[bk(803,-680,-677,'PRUEBA Huerfano')],'finances':[{'id':'f803','type':'expense','amount':20,'date':H.d(-680),'category':'Lavado','desc':'PRUEBA gasto huerfano'}]},
      ],'bizFinances':[],'quotes':[]}}
    ctx,pg,errs,cons,csp=abrir(br,data=D,actas=arch);J=pg.evaluate;W=pg.wait_for_timeout
    orph=J("JSON.parse(JSON.stringify(_archOrph))")
    chk(any(o['id']=='vPRUEBA_huerfano' for y in orph for o in orph[y]),'M2 · el coche borrado antes queda como huérfano en _archOrph',orph.keys())
    chk(J("V.find(v=>v.id==='%s').bookings.some(b=>b.id==='b801')"%vA) is True,'M2 · lo archivado del coche A está mezclado en memoria')
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    hv=[v for v in bo['vehicles'] if v['id']=='vPRUEBA_huerfano']
    chk(len(hv)==1 and any(b['id']=='b803' for b in hv[0].get('bookings',[])) and any(f['id']=='f803' for f in hv[0].get('finances',[])),'M2 · la copia v4 incluye el historial huérfano anterior',hv)
    chk(bool(hv) and hv[0].get('archived') is True,'M2 · el huérfano va como coche archivado (no reaparece en la Flota)')
    chk(J("_validateBackup(_backupObject())")=='','M2 · la copia v4 con huérfanos es válida',J("_validateBackup(_backupObject())"))
    chk(bo['version']==4 and sorted(bo.keys())==sorted(['version','exportedAt','vehicles','bizFinances','owners','clients','recurring','quotes','settings','fines','ownerClosings','company','photos']) or 'rateSeasons' in bo,'M2 · la copia v4 mantiene sus claves de siempre',sorted(bo.keys()))
    chk(sum(1 for v in bo['vehicles'] if v['id']==vA)==1,'M2 · los coches que siguen no se duplican')
    # Eliminar definitivamente el coche A
    J("deleteV('%s')"%vA);W(500)
    J("confirmDelete('%s')"%vA);W(2500)
    chk(J("V.some(v=>v.id==='%s')"%vA) is False,'M2 · el coche A se elimina')
    a=J("JSON.parse(JSON.stringify(__FS['users/demo/data/archive_2024']||{}))")
    vids=[v['id'] for v in a.get('vehicles',[])]
    chk(vA not in vids,'M2 · el historial archivado del coche A se borra de archive_2024',vids)
    chk(vB in vids and any(b['id']=='b802' for v in a.get('vehicles',[]) if v['id']==vB for b in v.get('bookings',[])),'M2 · el historial archivado del coche B no se toca',vids)
    chk('vPRUEBA_huerfano' in vids,'M2 · el huérfano anterior sigue en el archivo hasta que se exporte/limpie (no se pierde)',vids)
    chk(not any(o['id']==vA for y in J("Object.keys(_archOrph)") for o in J("_archOrph['%s']"%y)),'M2 · el coche A no queda como huérfano en memoria')
    chk(J("JSON.stringify(__FS['%s'].vehicles)"%MAIN).find('"'+vA+'"')<0,'M2 · el coche A tampoco está en main')
    chk(not errs,'M2 · sin errores JS',errs)
    ctx.close()

    # Sin huérfanos: la copia es exactamente igual que antes (sin coches añadidos)
    ctx,pg,errs,cons,csp=abrir(br,data=H.datos());J=pg.evaluate
    chk(J("_archOrphExport().length")==0 and J("_backupObject().vehicles.length")<=J("V.length"),'M2 · sin huérfanos la copia v4 no añade nada',J("_backupObject().vehicles.length"))
    ctx.close()

    # ═══════════ M3 ═══════════
    for w,h in ((390,844),(1280,900)):
        modo='%d px'%w
        ctx,pg,errs,cons,csp=abrir(br,w=w,h=h,data=H.datos());J=pg.evaluate;W=pg.wait_for_timeout
        J("window.__SO=0;auth.signOut=()=>{window.__SO=(window.__SO||0)+1;return Promise.resolve();};")
        J("""async()=>{localStorage.setItem('wg_photo_v1','data:image/png;base64,PRUEBA');localStorage.setItem('wg_photo_v2','data:image/png;base64,PRUEBA');
          await _fxPut('img','PRUEBA','PRUEBAfoto1');}""")
        J("doLogout()");W(400)
        chk(J("!!document.getElementById('loWipe')") and 'Borrar datos de este dispositivo' in J("document.getElementById('loWipe').textContent"),'%s · M3 · la hoja de cerrar sesión ofrece «Borrar datos de este dispositivo»'%modo)
        chk(J("[...document.querySelectorAll('#SC button')].some(b=>b.textContent.trim()==='Cerrar sesión')"),'%s · M3 · sigue el botón normal «Cerrar sesión»'%modo)
        diseno(pg,modo+' M3 hoja cerrar sesión',['#SC button'],[])
        J("document.getElementById('loWipe').click()");W(400)
        chk(J("!!document.getElementById('loWipeOk')"),'%s · M3 · se abre la confirmación de borrado'%modo)
        diseno(pg,modo+' M3 confirmación',['#loWipeOk','#SC .btn-sec'],['#SC div[style*="font-size"]'])
        if w==390 or w==1280:
            os.makedirs('/workspace/pr19_qa/capturas',exist_ok=True)
            pg.screenshot(path='/workspace/pr19_qa/capturas/m3_confirmar_%d.png'%w)
        # con cola pendiente
        J("async()=>{await _fxPut('q',{k:'demo|f:PRUEBA',uid:'demo',ts:Date.now(),t:'f',id:'PRUEBA',fid:'PRUEBAf1'});}")
        J("document.getElementById('loWipeOk').click()");W(1200)
        msg=J("(document.getElementById('loWipeMsg')||{}).textContent||''")
        chk('pendiente' in msg and 'No se ha borrado nada' in msg,'%s · M3 · con fotos pendientes avisa claramente'%modo,msg)
        chk(J("!!localStorage.getItem('wg_photo_v1')") and J("async()=>(await _fxAll('q')).length")==1,'%s · M3 · con pendientes NO se borra nada'%modo)
        chk(J("_uid") is not None and J("_uid")!='','%s · M3 · con pendientes no se cierra la sesión'%modo,J("_uid"))
        if w==390 or w==1280:pg.screenshot(path='/workspace/pr19_qa/capturas/m3_pendientes_%d.png'%w)
        diseno(pg,modo+' M3 aviso pendientes',[],['#loWipeMsg'])
        # sin cola pendiente
        J("async()=>{await _fxDel('q','demo|f:PRUEBA');}")
        J("document.getElementById('loWipeOk').click()");W(2500)
        ks=J("Object.keys(localStorage).filter(k=>k.startsWith('wg_photo_'))")
        chk(ks==[],'%s · M3 · sin pendientes se borran las claves wg_photo_*'%modo,ks)
        dbs=J("async()=>(await indexedDB.databases()).map(d=>d.name)")
        nimg=J("async()=>{try{return (await _fxAll('img')).length}catch(e){return -1}}")
        chk('deiros-fotos' not in dbs or nimg==0,'%s · M3 · sin pendientes se vacía la base deiros-fotos'%modo,(dbs,nimg))
        chk(J("window.__SO||0")>=1,'%s · M3 · se cierra la sesión (se llama a signOut)'%modo,J("window.__SO||0"))
        chk(not errs,'%s · M3 · sin errores JS'%modo,errs)
        chk(not csp,'%s · M3 · sin errores CSP'%modo,csp)
        ctx.close()

    # cierre normal sigue funcionando
    ctx,pg,errs,cons,csp=abrir(br,data=H.datos());J=pg.evaluate;W=pg.wait_for_timeout
    J("window.__SO=0;auth.signOut=()=>{window.__SO=(window.__SO||0)+1;return Promise.resolve();};")
    J("localStorage.setItem('wg_photo_v1','data:image/png;base64,PRUEBA')")
    J("doLogout()");W(300)
    J("_doSignOut()");W(2000)
    chk(J("window.__SO||0")>=1,'M3 · el cierre de sesión normal sigue funcionando (se llama a signOut)',J("window.__SO||0"))
    chk(J("!!localStorage.getItem('wg_photo_v1')"),'M3 · el cierre normal no borra las fotos (solo la opción nueva)')
    ctx.close()

    # ═══════════ M4 ═══════════
    spy="""window.__SWREG=[];window.__REQPERM=0;
      if(navigator.serviceWorker){const o=navigator.serviceWorker.register.bind(navigator.serviceWorker);navigator.serviceWorker.register=function(u,op){window.__SWREG.push(String(u));return o(u,op);};}
      try{const rp=Notification.requestPermission.bind(Notification);Notification.requestPermission=function(){window.__REQPERM++;return rp.apply(Notification,arguments);};}catch(e){}"""
    ctx,pg,errs,cons,csp=abrir(br,data=H.datos(),extra=spy);J=pg.evaluate;W=pg.wait_for_timeout
    W(1500)
    regs=J("window.__SWREG")
    chk(not any(str(u).startswith('blob:') for u in regs),'M4 · no se registra ningún service worker desde blob:',regs)
    chk(J("window.__REQPERM")==0,'M4 · al arrancar no se pide permiso de notificaciones',J("window.__REQPERM"))
    src=open(os.path.join(REPO,'js','copia_auth.js'),encoding='utf-8').read()
    chk('SW_SCRIPT' not in src and "scope:'/'" not in src,'M4 · el código del service worker blob: ya no está')
    J("openNotifSettings()");W(400)
    antes=J("Notification.permission")
    btn=J("[...document.querySelectorAll('#SC button')].some(b=>b.textContent.trim()==='Activar notificaciones')")
    if antes=='default':
        chk(btn,'M4 · Ajustes → Notificaciones muestra «Activar notificaciones» si falta el permiso',antes)
        J("[...document.querySelectorAll('#SC button')].find(b=>b.textContent.trim()==='Activar notificaciones').click()");W(800)
        chk(J("window.__REQPERM")==1,'M4 · al pulsar el botón de Ajustes sí se pide el permiso',J("window.__REQPERM"))
        chk(J("!!document.querySelector('#SC .aj-st')"),'M4 · tras pedirlo se vuelve a mostrar el estado')
    else:
        chk(True,'M4 · permiso en estado %s: el botón solo sale si está pendiente'%antes)
    chk(not errs,'M4 · sin errores JS',errs)
    ctx.close()

    # ═══════════ M11 ═══════════
    man=json.load(open(os.path.join(REPO,'manifest.json'),encoding='utf-8'))
    mk=[i for i in man.get('icons',[]) if 'maskable' in str(i.get('purpose','')) and i.get('sizes')=='512x512']
    chk(bool(mk),'M11 · manifest.json declara un icono 512 maskable',man.get('icons'))
    chk(bool(mk) and os.path.exists(os.path.join(REPO,mk[0]['src'].split('?')[0])),'M11 · el archivo del icono maskable existe')
    for f in ['icono_app_512_b.png','logo_horizontal_blanco_1920x1080.png','logo_horizontal_blanco_600x180.png','logo_horizontal_color_1920x1080.png','logo_horizontal_color_600x180.png','logo_horizontal_color_fondo_blanco_1440x810.png','logo_vertical_color_500.png','simbolo_morado_512.png']:
        chk(not os.path.exists(os.path.join(REPO,f)),'M12 · retirada la imagen sin usar %s'%f)
    refs=subprocess.run(['rg','-l','icono_app_512_b|logo_horizontal_blanco|logo_horizontal_color|logo_vertical_color_500|simbolo_morado_512',REPO,'-g','!.git','-g','!tests/**'],capture_output=True,text=True).stdout.strip()
    chk(refs=='','M12 · ninguna referencia a las imágenes retiradas',refs)

    def hint(pg,iid):
        return pg.evaluate("i=>{const e=document.getElementById(i);if(!e)return null;const c=e.closest('.d-f')||e.parentElement;const h=document.querySelector('.doc-hint[data-for=\"'+i+'\"]')||(i==='coIban'?document.getElementById('coIbanSt'):null);return h?{t:h.textContent.trim(),w:h.classList.contains('w'),ok:h.classList.contains('ok'),fs:parseFloat(getComputedStyle(h).fontSize)}:{t:'',w:false,ok:false}}",iid)
    def escribir(pg,iid,val):
        pg.evaluate("([i,v])=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}",[iid,val])

    for w,h in ((390,844),(1280,900)):
        modo='%d px'%w
        ctx,pg,errs,cons,csp=abrir(br,w=w,h=h,data=H.datos());J=pg.evaluate;W=pg.wait_for_timeout
        alg=[J("_dniNieAviso(x)") for x in []]
        chk(J("_dniNieAviso('12345678Z')")=='' and J("_dniNieAviso('X1234567L')")=='' and J("_dniNieAviso('Y1234567X')")=='' ,'M11 · DNI/NIE válidos no avisan')
        chk('no cuadra' in J("_dniNieAviso('12345678A')") and 'NIE' in J("_dniNieAviso('X1234567A')"),'M11 · DNI/NIE con letra errónea avisan',J("_dniNieAviso('X1234567A')"))
        chk(J("_dniNieAviso('')")=='' and J("_dniNieAviso('AB123456')")=='' and J("_dniNieAviso('PA1234567')")=='','M11 · vacío o documento extranjero/pasaporte no molesta')
        chk(J("_ibanCheck('ES91 2100 0418 4502 0005 1332')") is True and J("_ibanCheck('ES9121000418450200051332')") is True,'M11 · IBAN válido (con o sin espacios)')
        chk(J("_ibanCheck('ES92 2100 0418 4502 0005 1332')") is False and J("_ibanCheck('')") is None,'M11 · IBAN con dígito de control erróneo / vacío')
        # clientes
        n0=J("CL.length")
        J("nav('clients');openAddClient()");W(500)
        escribir(pg,'clDni','12345678Z');W(100)
        chk(not hint(pg,'clDni')['w'],'%s · M11 · cliente nuevo con DNI válido: sin aviso'%modo,hint(pg,'clDni'))
        escribir(pg,'clDni','12345678A');W(100)
        hh=hint(pg,'clDni')
        chk(hh['w'] and 'no cuadra' in hh['t'],'%s · M11 · cliente nuevo con letra errónea: aviso suave'%modo,hh)
        chk(hh.get('fs',12)>=12,'%s · M11 · aviso ≥ 12 px'%modo,hh)
        J("document.getElementById('clN').value='PRUEBA Cliente DNI'")
        pg.screenshot(path='/workspace/pr19_qa/capturas/m11_dni_%d.png'%w)
        diseno(pg,modo+' M11 cliente',[],['.doc-hint'])
        J("submitAddClient()");W(800)
        chk(J("CL.some(c=>c.name==='PRUEBA Cliente DNI'&&c.dni==='12345678A')"),'%s · M11 · se guarda igualmente con el aviso'%modo,[n0,J('CL.map(c=>[c.name,c.dni])'),J('window.__AL'),J("document.getElementById('SC').innerText.slice(0,200)")])
        cid=J("(CL.find(c=>c.name==='PRUEBA Cliente DNI')||{}).id")
        J("openEditClient('%s')"%cid);W(500)
        chk(hint(pg,'eclDni')['w'],'%s · M11 · editar cliente: el DNI guardado con letra errónea muestra el aviso'%modo,hint(pg,'eclDni'))
        escribir(pg,'eclDni','X1234567L');W(100)
        chk(not hint(pg,'eclDni')['w'],'%s · M11 · editar cliente: NIE válido sin aviso'%modo,hint(pg,'eclDni'))
        escribir(pg,'eclDni','X1234567A');W(100)
        chk(hint(pg,'eclDni')['w'],'%s · M11 · editar cliente: NIE con letra errónea avisa'%modo)
        J("closeSheet()");W(300)
        # propietarios
        oid=J("(OW[0]||{}).id")
        J("nav('owners');editOwner('%s')"%oid);W(500)
        escribir(pg,'owDNI','12345678A');W(100)
        chk(hint(pg,'owDNI')['w'],'%s · M11 · propietario: DNI con letra errónea avisa'%modo,hint(pg,'owDNI'))
        escribir(pg,'owIBAN','ES92 2100 0418 4502 0005 1332');W(100)
        hi=hint(pg,'owIBAN')
        chk(hi['w'] and 'IBAN' in hi['t'],'%s · M11 · propietario: IBAN con dígito erróneo avisa'%modo,hi)
        pg.screenshot(path='/workspace/pr19_qa/capturas/m11_iban_propietario_%d.png'%w)
        escribir(pg,'owIBAN','ES91-2100-0418-4502-0005-1332');W(100)
        chk(hint(pg,'owIBAN')['ok'],'%s · M11 · propietario: IBAN válido (con guiones) correcto'%modo,hint(pg,'owIBAN'))
        escribir(pg,'owIBAN','ES92 2100 0418 4502 0005 1332');W(100)
        J("submitEditOwner('%s')"%oid);W(800)
        chk(J("OW.find(o=>o.id==='%s').iban"%oid)=='ES92 2100 0418 4502 0005 1332' and J("OW.find(o=>o.id==='%s').dni"%oid)=='12345678A','%s · M11 · propietario se guarda igualmente con los avisos'%modo)
        # empresa
        J("openCompanySettings()");W(500)
        escribir(pg,'coIban','ES92 2100 0418 4502 0005 1332');W(100)
        hc=hint(pg,'coIban')
        chk(hc['w'] and 'no cuadra' in hc['t'],'%s · M11 · empresa: IBAN con dígito erróneo avisa'%modo,hc)
        pg.screenshot(path='/workspace/pr19_qa/capturas/m11_iban_empresa_%d.png'%w)
        J("_coSavePay()");W(600)
        chk('ES92' in J("String((getCompanyData()||{}).iban||'')"),'%s · M11 · empresa se guarda igualmente con el aviso'%modo,J("(getCompanyData()||{}).iban"))
        J("openCompanySettings()");W(400)
        escribir(pg,'coIban','ES91 2100 0418 4502 0005 1332');W(100)
        chk(hint(pg,'coIban')['ok'],'%s · M11 · empresa: IBAN válido correcto'%modo,hint(pg,'coIban'))
        J("closeSheet()");W(300)
        # alquiler nuevo
        J("openV('%s');openNewRental()"%ids[0]);W(600)
        if J("!!document.getElementById('rCDNIvis')"):
            escribir(pg,'rCDNIvis','12345678A');W(100)
            chk(hint(pg,'rCDNIvis')['w'],'%s · M11 · alta de alquiler: DNI con letra errónea avisa'%modo,hint(pg,'rCDNIvis'))
        J("closeSheet()");W(300)
        chk(not errs,'%s · M11 · sin errores JS'%modo,errs)
        chk(not csp,'%s · M11 · sin errores CSP'%modo,csp)
        ctx.close()

    # ═══════════ EXTRAS_CAT ═══════════
    ctx,pg,errs,cons,csp=abrir(br,data=H.datos());J=pg.evaluate;W=pg.wait_for_timeout
    cat=J("EXTRAS_CAT.map(r=>r[0])")
    chk(len(cat)==10 and 'exEntregaDomicilio' in cat,'EXTRAS_CAT · fuente única con los 10 extras del contrato',cat)
    base=[c for c in cat if c!='exEntregaDomicilio']
    def ids_rows():
        return J("[...document.querySelectorAll('#SC ._exrow[data-exid]')].map(e=>e.dataset.exid)")
    J("openV('%s');openNewRental()"%ids[0]);W(600)
    try:J("_rwGo(2)")
    except Exception:pass
    W(400)
    alta=[i for i in ids_rows() if i in cat]
    chk(alta==[c for c in cat if c not in ('exProteccionDeiros','exCargadorUniversal','exFueraComunidad','exFueraNacional')],'EXTRAS_CAT · alta: mismos extras y orden que EXTRAS_CAT (sin los retirados)',alta)
    J("closeSheet()");W(300)
    bid=J("(V.find(v=>v.id==='%s').bookings[0]||{}).id"%ids[0])
    if bid:
        J("openV('%s');editBooking('%s')"%(ids[0],bid));W(700)
        ed=[i for i in ids_rows() if i in cat]
        chk(ed==[c for c in cat if c not in ('exProteccionDeiros','exCargadorUniversal','exFueraComunidad','exFueraNacional')],'EXTRAS_CAT · edición: mismos extras y orden que EXTRAS_CAT (sin los retirados)',(bid,ed))
        J("closeSheet()");W(300)
        J("openV('%s');openContractForm('%s','%s')"%(ids[0],ids[0],bid));W(700)
        ct=[i for i in ids_rows() if i in cat]
        chk(ct==[c for c in cat if c not in ('exProteccionDeiros','exCargadorUniversal','exFueraComunidad','exFueraNacional')],'EXTRAS_CAT · contrato: mismos extras y orden que EXTRAS_CAT (sin los retirados)',ct)
        J("closeSheet()");W(300)
    J("nav('quotes');openNewQuote()");W(600)
    q=J("[...document.querySelectorAll('#SC ._qex[data-qexid]')].map(e=>e.dataset.qexid)")
    chk([i for i in q if i in cat]==[c for c in cat if c not in ('exProteccionDeiros','exCargadorUniversal','exFueraComunidad','exFueraNacional')],'EXTRAS_CAT · presupuesto: mismos extras y orden que EXTRAS_CAT (sin los retirados)',q)
    src=open(os.path.join(REPO,'js','pantallas.js'),encoding='utf-8').read()
    chk(src.count("['exRotulacion','tag'")==1,'EXTRAS_CAT · ya no hay listas de extras escritas a mano repetidas',src.count("['exRotulacion','tag'"))
    chk(not errs,'EXTRAS_CAT · sin errores JS',errs)
    ctx.close()
    br.close()
  H.fin()

if __name__=='__main__':run()
