# Datos de empresa sincronizados con Firebase (#177/#187): documento users/{uid}/data/company (aparte de data/main),
# caché en localStorage, migración y fusión por campo y fecha, cierre de sesión sin perder datos, copia v4.
# Todos los datos son de PRUEBA.
# Uso: python3 tests/test_empresa_nube.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
CO='users/demo/data/company'
KEYS='version,exportedAt,vehicles,bizFinances,owners,clients,recurring,quotes,settings,fines,ownerClosings,company,photos'
def app(br,local=None,cloud=None,extra='',confirm=True,**kw):
    """local: dict de deiros_company (None = vacío); cloud: documento data/company ya existente (None = no existe)."""
    ex="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return %s};"%('true' if confirm else 'false')+extra
    if cloud is not None:ex+="window.__CLOUDCO=%s;"%json.dumps(cloud)
    if local is not None:ex+="localStorage.setItem('deiros_company',%s);"%json.dumps(json.dumps(local))
    ctx,pg=H.open_app(br,extra=ex,company=False,wait=kw.get('wait',2500))
    return ctx,pg
def cloud(pg):return pg.evaluate("(()=>{const d=window.__FS['%s'];return d?JSON.parse(JSON.stringify(d)):null})()"%CO)
def local(pg):return pg.evaluate("JSON.parse(localStorage.getItem('deiros_company')||'null')")
def pend(pg):return pg.evaluate("JSON.parse(localStorage.getItem('deiros_company_pend')||'null')")
def legacy(pg):return pg.evaluate("JSON.parse(localStorage.getItem('deiros_company_legacy')||'null')")
def mine(d):
    o=dict(d);o['_coUid']='demo';return o
def deny_set(pg):
    pg.evaluate("()=>{window.__COSETDENY=true;}")
def hang_set(pg):
    pg.evaluate("()=>{window.__COSETHANG=true;}")
def allow_set(pg):
    pg.evaluate("""()=>{window.__COSETDENY=false;window.__COSETHANG=false;if(window.__TXHANGRES){const r=window.__TXHANGRES;window.__TXHANGRES=null;r();}}""")
def biz(o):
    return {k:v for k,v in (o or {}).items() if k not in ('updatedAt','fieldsAt','_coUid')}
with H.playwright() as p:
    br=H.launch(p)
    # ── 1. Local con datos y nube sin documento → se sube ──
    L={'nombre':'DEIROS (prueba)','nif':'B00000000','telefono':'600 000 000','ciudad':'Pinto'}
    ctx,pg=app(br,L)
    c=cloud(pg)
    chk(c is not None and biz(c)==L and c.get('updatedAt'),'Local con datos y sin documento en la nube: se sube a data/company con updatedAt',c)
    chk(biz(local(pg))==L,'La caché local conserva los datos',local(pg))
    mn=pg.evaluate("JSON.parse(JSON.stringify(window.__FS['users/demo/data/main']))")
    chk('company' not in mn and 'company' not in pg.evaluate("_cloudPayload(1)"),'data/main y _cloudPayload no llevan «company»')
    ops=pg.evaluate("window.__FSOPS.filter(p=>/data\\/company$/.test(p)).length")
    chk(ops==1,'Una sola escritura de la empresa al entrar',ops)
    ctx.close()
    # ── 2. Nube con datos y local vacío (otro dispositivo) ──
    C={'nombre':'DEIROS NUBE (prueba)','nif':'B00000000','email':'prueba@example.com','updatedAt':'2026-11-01T10:00:00.000Z'}
    for loc in (None,{}):
        ctx,pg=app(br,loc,C)
        chk(biz(local(pg))==biz(C) and pg.evaluate("getCompanyData().nombre")=='DEIROS NUBE (prueba)','Nube con datos y local %s: getCompanyData() devuelve lo de la nube'%('vacío' if loc is None else '{}'),local(pg))
        chk(cloud(pg)==C and pg.evaluate("window.__FSOPS.filter(p=>/data\\/company$/.test(p)).length")==0,'…y no se vuelve a subir nada')
        ctx.close()
    # ── 3. Fusión campo a campo con fechas ──
    L={'nombre':'DEIROS','nif':'B00000000','telefono':'600 111 111','ciudad':'Pinto','updatedAt':'2026-10-01T10:00:00.000Z','fieldsAt':{'nombre':'2026-10-01T10:00:00.000Z','nif':'2026-10-01T10:00:00.000Z','telefono':'2026-10-01T10:00:00.000Z','ciudad':'2026-10-01T10:00:00.000Z'}}
    C={'nombre':'DEIROS','nif':'B00000000','email':'prueba@example.com','ciudad':'Madrid','updatedAt':'2026-11-01T10:00:00.000Z','fieldsAt':{'nombre':'2026-10-01T10:00:00.000Z','nif':'2026-10-01T10:00:00.000Z','email':'2026-11-01T10:00:00.000Z','ciudad':'2026-11-01T10:00:00.000Z'}}
    ctx,pg=app(br,mine(L),C)
    M={'nombre':'DEIROS','nif':'B00000000','telefono':'600 111 111','email':'prueba@example.com','ciudad':'Madrid'}
    chk(biz(local(pg))==M,'Fusión: teléfono local, email de la nube y ciudad de la nube (más reciente) en la caché',local(pg))
    c=cloud(pg)
    chk(biz(c)==M and c['updatedAt']>C['updatedAt'],'…y la fusión se sube a la nube con updatedAt nuevo',c)
    ctx.close()
    # ── 4. Fusión sin fechas: gana lo local ──
    L={'nombre':'DEIROS LOCAL','nif':'B00000000','telefono':'600 111 111'}
    C={'nombre':'DEIROS OTRO','nif':'B00000000','email':'prueba@example.com'}
    ctx,pg=app(br,mine(L),C)
    M={'nombre':'DEIROS LOCAL','nif':'B00000000','telefono':'600 111 111','email':'prueba@example.com'}
    chk(biz(local(pg))==M and biz(cloud(pg))==M and cloud(pg).get('updatedAt'),'Sin updatedAt en ningún lado: en el conflicto gana el valor local y se sube lo fusionado',[local(pg),cloud(pg)])
    ctx.close()
    # ── 5. Iguales: no se sube nada; sin updatedAt en la nube se rellena ──
    S={'nombre':'DEIROS','nif':'B00000000','ciudad':'Pinto'}
    ctx,pg=app(br,mine(dict(S,updatedAt='2026-11-01T10:00:00.000Z')),dict(S,updatedAt='2026-11-01T10:00:00.000Z'))
    chk(pg.evaluate("window.__FSOPS.filter(p=>/data\\/company$/.test(p)).length")==0,'Ya migrado e igual: no hay escrituras de más')
    ctx.close()
    ctx,pg=app(br,mine(S),S)
    chk(cloud(pg).get('updatedAt') and biz(cloud(pg))==S,'Iguales pero la nube sin updatedAt: se rellena',cloud(pg))
    ctx.close()
    # ── 6. Ambos vacíos ──
    ctx,pg=app(br,None,None)
    chk(cloud(pg) is None,'Ambos vacíos: no se crea el documento')
    ctx.close()
    # ── 7. saveCompanyData actualiza caché y nube; «resenasUrl» no sube ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000'})
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{telefono:'600 222 222',resenasUrl:'https://g.page/r/PRUEBA/review'}))");pg.wait_for_timeout(300)
    c=cloud(pg)
    chk(c['telefono']=='600 222 222' and local(pg)['telefono']=='600 222 222','saveCompanyData actualiza la caché y data/company',c)
    chk('resenasUrl' not in c,'resenasUrl no se guarda en data/company',c)
    chk(pg.evaluate("typeof saveCompanyData({nombre:'X'})")=='undefined','saveCompanyData sigue siendo síncrona (no devuelve promesa)')
    # ── 8. Copia v4 ──
    bo=pg.evaluate("JSON.parse(JSON.stringify(_backupObject()))")
    chk(','.join(bo)==KEYS and bo['version']==4 and isinstance(bo['company'],dict),'Copia v4: mismas claves de siempre y company presente',','.join(bo))
    chk('_coUid' not in bo['company'] and 'updatedAt' not in bo['company'] and 'fieldsAt' not in bo['company'],'La copia v4 no lleva el uid interno ni updatedAt/fieldsAt de company')
    chk(pg.evaluate("_validateBackup(_backupObject())")=='','_validateBackup en verde')
    bo['company']=dict(bo['company'],nombre='DEIROS RESTAURADA (prueba)',nif='B11111111')
    pg.evaluate("o=>{const f=new File([JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}",bo);pg.wait_for_timeout(2000)
    chk(local(pg)['nif']=='B11111111' and cloud(pg)['nombre']=='DEIROS RESTAURADA (prueba)','Restaurar una copia con company distinto: queda en local y en data/company',[local(pg),cloud(pg)])
    mn=pg.evaluate("JSON.parse(JSON.stringify(window.__FS['users/demo/data/main']))")
    chk('company' not in mn,'data/main sigue sin «company» tras restaurar')
    # O3: restaurar con menos campos sustituye el documento (sin merge); company:{} también se sube
    pg.evaluate("window.__FS['users/demo/data/company'].email='viejo@example.com'")
    slim=dict(bo);slim['company']={'nombre':'DEIROS SLIM (prueba)','nif':'B22222222'}
    pg.evaluate("o=>{const f=new File([JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}",slim);pg.wait_for_timeout(2000)
    chk(cloud(pg).get('nombre')=='DEIROS SLIM (prueba)' and cloud(pg).get('email')=='' and (cloud(pg).get('fieldsAt') or {}).get('email'),'O3/N4: restaurar con menos campos deja el email en lápida («») con fecha',cloud(pg))
    empty=dict(bo);empty['company']={}
    pg.evaluate("o=>{const f=new File([JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}",empty);pg.wait_for_timeout(2000)
    chk(cloud(pg) is not None and all(v=='' for v in biz(cloud(pg)).values()) and (cloud(pg).get('fieldsAt') or {}),'O3/N4: company:{} escribe lápidas («») con fecha, no omite los campos',cloud(pg))
    old=dict(bo);old.pop('company')
    pg.evaluate("saveCompanyData({nombre:'DEIROS RESTAURADA (prueba)',nif:'B11111111'},{replace:true})");pg.wait_for_timeout(400)
    pg.evaluate("o=>{const f=new File([JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}",old);pg.wait_for_timeout(2000)
    chk(local(pg) and local(pg)['nif']=='B11111111','Copia antigua sin company: se conservan los datos de empresa actuales',local(pg))
    ctx.close()
    # ── 9. Fallo de la nube (rechazo): los datos se quedan en el móvil ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000'})
    deny_set(pg)
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{ciudad:'Getafe'}))");pg.wait_for_timeout(400)
    chk(local(pg)['ciudad']=='Getafe' and local(pg).get('updatedAt'),'Si falla la subida, los datos quedan en la caché con updatedAt',local(pg))
    chk('No se han podido subir los datos de empresa' in pg.evaluate("document.body.innerText"),'Aviso breve de que no se han podido subir')
    ctx.close()
    # ── 10. Cerrar sesión sin pendientes: se borra la caché ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000'})
    chk(local(pg) is not None and not pg.evaluate("_coDirty"),'Antes de salir hay caché y no hay subida pendiente',local(pg))
    ok0=pg.evaluate("()=>_coThenSignOut()");pg.wait_for_timeout(200)
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    chk(local(pg) is None and pend(pg) is None,'Sin pendientes: al cerrar sesión no quedan deiros_company ni deiros_company_pend',[local(pg),pend(pg)])
    ctx.close()
    # ── 11. Cerrar sesión con subida rechazada: pendiente por uid; al reabrir SIN entrar no se borra (F1) ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000'})
    deny_set(pg)
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{ciudad:'Getafe (prueba)'}))");pg.wait_for_timeout(400)
    ok=pg.evaluate("()=>_coFlushOnLogout()");pg.wait_for_timeout(400)
    chk(ok is False and pg.evaluate("_coDirty") and local(pg)['ciudad']=='Getafe (prueba)','El reintento al cerrar sesión sigue fallando y no se pierden los datos',[ok,local(pg)])
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(400)
    pe=pend(pg)
    chk(local(pg) is None,'La caché en vivo se borra para que otro usuario no la vea',local(pg))
    chk(pe and pe.get('uid')=='demo' and pe['company'].get('ciudad')=='Getafe (prueba)','Queda deiros_company_pend marcado para ese uid',pe)
    chk('Hay datos de empresa sin subir' in pg.evaluate("document.body.innerText"),'Aviso de que hay datos de empresa sin subir')
    # F1: un segundo arranque sin sesión (AUTHCB null otra vez) NO borra el pendiente
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    pe2=pend(pg)
    chk(pe2 and pe2.get('uid')=='demo' and pe2['company'].get('ciudad')=='Getafe (prueba)','F1: reabrir sin sesión no borra lo pendiente',pe2)
    chk(pg.evaluate("JSON.stringify(getCompanyData())")=='{}','Sin sesión, getCompanyData() no muestra los datos')
    allow_set(pg)
    pg.evaluate("__AUTHCB({uid:'demo'})");pg.wait_for_timeout(2800)
    chk(local(pg) and local(pg).get('ciudad')=='Getafe (prueba)','Al volver a entrar con el mismo uid, getCompanyData() recupera lo pendiente',local(pg))
    chk(cloud(pg) and cloud(pg).get('ciudad')=='Getafe (prueba)','…y se sube a data/company con la regla de fusión',cloud(pg))
    chk(pend(pg) is None and not pg.evaluate("_coDirty"),'Tras subirlos bien, se borra el pendiente',pend(pg))
    ctx.close()
    # ── 12. Cerrar sesión con pendiente: si el reintento sube bien, no queda nada local ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000'})
    deny_set(pg)
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{ciudad:'Leganés (prueba)'}))");pg.wait_for_timeout(400)
    allow_set(pg)
    ok=pg.evaluate("()=>_coFlushOnLogout()");pg.wait_for_timeout(400)
    chk(ok is True and cloud(pg).get('ciudad')=='Leganés (prueba)','El reintento al cerrar sesión sube los datos pendientes',cloud(pg))
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    chk(local(pg) is None and pend(pg) is None,'Tras subirlos, al salir no quedan caché ni pendiente',[local(pg),pend(pg)])
    ctx.close()
    # ── F2. Usuario de main, sesión cerrada: deiros_company se conserva y se sube al entrar ──
    ctx,pg=app(br,None,None)
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    pg.evaluate("localStorage.setItem('deiros_company',JSON.stringify({nombre:'DEIROS MAIN (prueba)',nif:'B00000000',telefono:'600 333 333'}))")
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    chk((legacy(pg) or local(pg) or {}).get('nombre')=='DEIROS MAIN (prueba)','F2: al arrancar sin sesión no se borra lo heredado',[local(pg),legacy(pg)])
    chk(pg.evaluate("JSON.stringify(getCompanyData())")=='{}','F2: sin sesión no se muestran en getCompanyData()')
    pg.evaluate("__AUTHCB({uid:'demo'})");pg.wait_for_timeout(2800)
    chk(pg.evaluate("getCompanyData().nombre")=='DEIROS MAIN (prueba)' and cloud(pg).get('telefono')=='600 333 333','F2: al entrar se adoptan y se suben a la nube',[local(pg),cloud(pg)])
    chk(not legacy(pg),'F2: tras subirlos se borra la clave legacy',legacy(pg))
    ctx.close()
    # ── F3. set() que nunca resuelve: aviso a los ~8 s y el cierre de sesión termina ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000'})
    hang_set(pg)
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{ciudad:'Parla (prueba)'}))")
    pg.wait_for_timeout(8500)
    chk('No se han podido subir los datos de empresa' in pg.evaluate("document.body.innerText"),'F3: con set() colgado sale el aviso al guardar')
    chk(pg.evaluate("_coDirty") is True and local(pg).get('ciudad')=='Parla (prueba)','F3: se marca como no subido y los datos siguen en el móvil',local(pg))
    t0=pg.evaluate("Date.now()")
    ok=pg.evaluate("()=>_coThenSignOut()")
    elapsed=pg.evaluate("Date.now()")-t0
    chk(elapsed<9000,'F3: _coThenSignOut no espera indefinidamente',elapsed)
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(400)
    pe=pend(pg)
    chk(pe and pe.get('uid')=='demo' and pe['company'].get('ciudad')=='Parla (prueba)','F3: al cerrar de verdad queda el pendiente',pe)
    chk('Hay datos de empresa sin subir' in pg.evaluate("document.body.innerText"),'F3: aviso al cerrar sesión')
    ctx.close()
    # ── F4. Falla la primera lectura de data/company: al salir la caché se trata como pendiente ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000','ciudad':'Fuenlabrada (prueba)'},extra='window.__COGETFAIL=1;')
    chk(pg.evaluate("_coUnread||_coDirty") and local(pg).get('ciudad')=='Fuenlabrada (prueba)','F4: si falla la lectura, la caché local sigue y se marca como pendiente',local(pg))
    ok=pg.evaluate("()=>_coFlushOnLogout()");pg.wait_for_timeout(400)
    chk(ok is True and cloud(pg).get('ciudad')=='Fuenlabrada (prueba)','F4: al cerrar sesión con red se sube la caché y no se pierde',cloud(pg))
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    chk(pend(pg) is None,'F4: tras subirlo no queda pendiente')
    ctx.close()
    # ── F5. Un campo vaciado a propósito gana por su fecha, también si es '' ──
    # variante a: la nube tiene email '' más reciente; la caché vieja no lo pisa
    C={'nombre':'DEIROS','nif':'B00000000','email':'','telefono':'600 000 000','updatedAt':'2026-11-20T12:00:00.000Z','fieldsAt':{'email':'2026-11-20T12:00:00.000Z','telefono':'2026-10-01T10:00:00.000Z'}}
    L={'nombre':'DEIROS','nif':'B00000000','email':'viejo@example.com','telefono':'600 000 000','updatedAt':'2026-10-01T10:00:00.000Z'}
    ctx,pg=app(br,mine(L),C)
    chk(local(pg).get('email')=='' and cloud(pg).get('email')=='','F5a: el email vaciado en la nube no resucita al recargar con caché vieja',[local(pg),cloud(pg)])
    ctx.close()
    # variante b: se vacía en local (sin red) y al sincronizar se sube el vacío
    C={'nombre':'DEIROS','nif':'B00000000','email':'viejo@example.com','updatedAt':'2026-10-01T10:00:00.000Z'}
    L={'nombre':'DEIROS','nif':'B00000000','email':'','updatedAt':'2026-11-20T12:00:00.000Z','fieldsAt':{'email':'2026-11-20T12:00:00.000Z'}}
    ctx,pg=app(br,mine(L),C)
    chk(local(pg).get('email')=='' and cloud(pg).get('email')=='','F5b: vaciar el email en local (con fecha) lo deja vacío en la nube',[local(pg),cloud(pg)])
    ctx.close()
    # ── O4. Al volver la red se reintenta la subida pendiente ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000'})
    deny_set(pg)
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{ciudad:'Coslada (prueba)'}))");pg.wait_for_timeout(400)
    allow_set(pg)
    pg.evaluate("window.dispatchEvent(new Event('online'))");pg.wait_for_timeout(600)
    chk(cloud(pg).get('ciudad')=='Coslada (prueba)' and not pg.evaluate("_coDirty"),'O4: al evento online se sube lo pendiente',cloud(pg))
    ctx.close()
    # ── O2 (comprobación): A cambia el teléfono (delta) y no pisa un email que solo está en la nube ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000','email':'queda@example.com','telefono':'600 000 000'})
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{telefono:'600 444 444'}))");pg.wait_for_timeout(400)
    chk(cloud(pg).get('telefono')=='600 444 444' and cloud(pg).get('email')=='queda@example.com','O2: un guardado parcial no borra campos que este dispositivo no ha tocado',cloud(pg))
    ctx.close()

    # ── N2. Un reintento no pisa el cambio de otro dispositivo ──
    # A cambia el teléfono sin red; B cambia el email con red; A recupera la red: quedan ambos.
    L={'nombre':'DEIROS','nif':'B00000000','telefono':'600 000 000','email':'viejo@example.com',
       'updatedAt':'2026-10-01T10:00:00.000Z',
       'fieldsAt':{'nombre':'2026-10-01T10:00:00.000Z','nif':'2026-10-01T10:00:00.000Z','telefono':'2026-10-01T10:00:00.000Z','email':'2026-10-01T10:00:00.000Z'}}
    ctx,pg=app(br,mine(L),L)
    deny_set(pg)
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{telefono:'600 999 999'}))");pg.wait_for_timeout(400)
    # Dispositivo B escribe el email nuevo directamente en la nube (y su fieldsAt)
    pg.evaluate("""()=>{const p='users/demo/data/company';const c=Object.assign({},window.__FS[p]);c.email='nuevo@example.com';c.updatedAt='2026-12-02T12:00:00.000Z';c.fieldsAt=Object.assign({},c.fieldsAt||{},{email:'2026-12-02T12:00:00.000Z'});window.__FS[p]=c;}""")
    allow_set(pg)
    pg.evaluate("window.dispatchEvent(new Event('online'))");pg.wait_for_timeout(800)
    c=cloud(pg)
    chk(c.get('telefono')=='600 999 999' and c.get('email')=='nuevo@example.com','N2: al reintentar se fusiona con la nube (teléfono de A, email de B)',c)
    ctx.close()
    # ── N3. Campo sin fieldsAt propio cuenta como fecha 0, no la del documento ──
    C={'nombre':'DEIROS','nif':'B00000000','ciudad':'Madrid','telefono':'600 000 000',
       'updatedAt':'2026-11-01T09:03:00.000Z',
       'fieldsAt':{'nombre':'2026-10-01T10:00:00.000Z','nif':'2026-10-01T10:00:00.000Z','ciudad':'2026-11-01T09:03:00.000Z','telefono':'2026-10-01T10:00:00.000Z'}}
    L={'nombre':'DEIROS','nif':'B00000000','ciudad':'Pinto','telefono':'600 000 000',
       'updatedAt':'2026-11-01T09:05:00.000Z'}  # sin fieldsAt: fecha 0 en todos los campos
    ctx,pg=app(br,mine(L),C)
    chk(local(pg).get('ciudad')=='Madrid' and cloud(pg).get('ciudad')=='Madrid','N3: la ciudad de B (con fieldsAt) gana a la de A aunque el documento de A sea más reciente',[local(pg),cloud(pg)])
    # A, ya sincronizado, no recarga; B cambia la ciudad otra vez en la nube; A solo toca el teléfono
    pg.evaluate("""()=>{const p='users/demo/data/company';const c=Object.assign({},window.__FS[p]);c.ciudad='Coslada';c.updatedAt='2026-11-01T09:06:00.000Z';c.fieldsAt=Object.assign({},c.fieldsAt||{},{ciudad:'2026-11-01T09:06:00.000Z'});window.__FS[p]=c;}""")
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{telefono:'600 555 555'}))");pg.wait_for_timeout(600)
    c=cloud(pg)
    chk(c.get('telefono')=='600 555 555' and c.get('ciudad')=='Coslada','N3: al editar solo el teléfono se sella ese campo y no se pisa la ciudad nueva de B',c)
    ctx.close()
    # ── N4. Los borrados se propagan: B recarga con caché vieja y no resucita el campo ──
    C={'nombre':'DEIROS SLIM (prueba)','nif':'B22222222','email':'','telefono':'',
       'updatedAt':'2026-12-02T12:00:00.000Z',
       'fieldsAt':{'nombre':'2026-12-02T12:00:00.000Z','nif':'2026-12-02T12:00:00.000Z','email':'2026-12-02T12:00:00.000Z','telefono':'2026-12-02T12:00:00.000Z'}}
    L={'nombre':'DEIROS','nif':'B00000000','email':'viejo@example.com','telefono':'600 000 000',
       'updatedAt':'2026-10-01T10:00:00.000Z',
       'fieldsAt':{'nombre':'2026-10-01T10:00:00.000Z','nif':'2026-10-01T10:00:00.000Z','email':'2026-10-01T10:00:00.000Z','telefono':'2026-10-01T10:00:00.000Z'}}
    ctx,pg=app(br,mine(L),C)
    chk(local(pg).get('email')=='' and local(pg).get('telefono')=='' and cloud(pg).get('email')=='','N4: al recargar, las lápidas de la nube ganan a la caché vieja de B',[local(pg),cloud(pg)])
    ctx.close()
    # ── N5. Un set() viejo en cola no pisa un cambio posterior de otro dispositivo ──
    L={'nombre':'DEIROS','nif':'B00000000','telefono':'600 000 000','email':'viejo@example.com',
       'updatedAt':'2026-10-01T10:00:00.000Z',
       'fieldsAt':{'nombre':'2026-10-01T10:00:00.000Z','nif':'2026-10-01T10:00:00.000Z','telefono':'2026-10-01T10:00:00.000Z','email':'2026-10-01T10:00:00.000Z'}}
    ctx,pg=app(br,mine(L),L)
    hang_set(pg)
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{telefono:'600 888 888'}))");pg.wait_for_timeout(500)
    # B escribe el email (cambia el documento: la transacción colgada debe reintentar)
    pg.evaluate("""()=>{const p='users/demo/data/company';const c=Object.assign({},window.__FS[p]);c.email='despues@example.com';c.updatedAt='2026-12-02T13:00:00.000Z';c.fieldsAt=Object.assign({},c.fieldsAt||{},{email:'2026-12-02T13:00:00.000Z'});window.__FS[p]=c;}""")
    allow_set(pg);pg.wait_for_timeout(800)
    c=cloud(pg)
    chk(c.get('telefono')=='600 888 888' and c.get('email')=='despues@example.com','N5: la transacción relee la nube al descolgarse y no pisa el email de B',c)
    ctx.close()
    # ── N6 / R3-2. Datos heredados de main: se adoptan sin preguntar si la cuenta no tiene empresa en la nube (opción B) ──
    L={'nombre':'DEIROS AJENA (prueba)','nif':'B00000000','telefono':'600 333 333'}
    ctx,pg=app(br,L)
    cf=pg.evaluate("window.__CF||[]")
    chk(not any('¿Quieres usarlos en esta cuenta' in (m or '') for m in cf),'N6: no se pregunta al adoptar lo heredado de main',cf)
    chk(cloud(pg) and cloud(pg).get('nombre')=='DEIROS AJENA (prueba)' and cloud(pg).get('telefono')=='600 333 333','N6: se adoptan y se suben sin preguntar',cloud(pg))
    chk(cloud(pg).get('fieldsAt') and cloud(pg)['fieldsAt'].get('telefono'),'N6: la adopción sella fieldsAt con la fecha de adopción',cloud(pg).get('fieldsAt'))
    chk(pg.evaluate("getCompanyData().nombre")=='DEIROS AJENA (prueba)','N6: esta cuenta los muestra')
    chk(not legacy(pg),'N6: la clave legacy se borra solo cuando la subida se confirma',legacy(pg))
    # R3-2c: tras adoptar, un campo nuevo no borra el resto de lo heredado
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{email:'libre@example.test'}))");pg.wait_for_timeout(600)
    chk(local(pg).get('nombre')=='DEIROS AJENA (prueba)' and local(pg).get('telefono')=='600 333 333' and local(pg).get('email')=='libre@example.test','R3-2c: guardar un campo no borra el resto de lo heredado',local(pg))
    chk(cloud(pg).get('nombre')=='DEIROS AJENA (prueba)' and cloud(pg).get('email')=='libre@example.test','R3-2c: en la nube queda lo heredado y el campo nuevo',cloud(pg))
    ctx.close()
    # R3-2a: si la subida no se confirma, lo heredado sobrevive al cierre de sesión y se adopta al volver
    ctx,pg=app(br,L,extra="window.__COSETDENY=true;")
    pg.evaluate("()=>_coThenSignOut()");pg.wait_for_timeout(400)
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    chk((legacy(pg) or {}).get('nombre')=='DEIROS AJENA (prueba)','R3-2a: al cerrar sesión no se borra deiros_company_legacy',legacy(pg))
    pg.evaluate("window.__COSETDENY=false");
    pg.evaluate("__AUTHCB({uid:'demo'})");pg.wait_for_timeout(2800)
    chk(cloud(pg) and cloud(pg).get('telefono')=='600 333 333' and pg.evaluate("getCompanyData().nombre")=='DEIROS AJENA (prueba)','R3-2a: al volver se adoptan y se suben',[local(pg),cloud(pg)])
    chk(cloud(pg).get('fieldsAt') and cloud(pg)['fieldsAt'].get('telefono'),'R3-2a: la adopción sella fieldsAt con la fecha de adopción',cloud(pg).get('fieldsAt'))
    chk(not legacy(pg),'R3-2a: la clave legacy se borra solo cuando la subida se confirma',legacy(pg))
    ctx.close()
    # R3-2b: otra cuenta que ya tiene empresa en la nube no se los queda; el dueño los adopta al entrar
    ctx,pg=app(br,None,None)
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    pg.evaluate("localStorage.setItem('deiros_company',JSON.stringify({nombre:'DEIROS AJENA (prueba)',nif:'B00000000',telefono:'600 333 333'}))")
    pg.evaluate("window.__FS['users/otro/data/company']={nombre:'OTRO SL (prueba)',nif:'B11111111'}")
    pg.evaluate("__AUTHCB({uid:'otro'})");pg.wait_for_timeout(2500)
    chk((legacy(pg) or {}).get('nombre')=='DEIROS AJENA (prueba)','R3-2b: la otra cuenta no borra lo heredado',legacy(pg))
    o=pg.evaluate("(()=>{const x=window.__FS['users/otro/data/company'];return x?JSON.parse(JSON.stringify(x)):null})()")
    chk(o and o.get('nombre')=='OTRO SL (prueba)' and o.get('telefono') in (None,''),'R3-2b: la otra cuenta no se los sube ni los mezcla',o)
    pg.evaluate("()=>_coThenSignOut()");pg.wait_for_timeout(300)
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    pg.evaluate("__AUTHCB({uid:'demo'})");pg.wait_for_timeout(2800)
    chk(cloud(pg) and cloud(pg).get('nombre')=='DEIROS AJENA (prueba)','R3-2b: el dueño los adopta al entrar',cloud(pg))
    chk(not legacy(pg),'R3-2b: la clave legacy se borra al confirmarse la subida del dueño',legacy(pg))
    ctx.close()
    # ── R3-3. Si la cuenta ya tiene empresa en la nube, no se mezcla lo heredado ──
    C={'nombre':'OTRO SL (prueba)','nif':'B11111111'}
    L={'nombre':'DEIROS AJENA (prueba)','nif':'B00000000','telefono':'600000999','direccion':'Calle X','email':'a@b.c','ciudad':'Pinto','fianza':'200'}
    ctx,pg=app(br,L,C,confirm=True)
    cf=pg.evaluate("window.__CF||[]")
    chk(not any('¿Quieres usarlos en esta cuenta' in (m or '') for m in cf),'R3-3: no se pregunta si la cuenta ya tiene empresa en la nube',cf)
    chk(biz(cloud(pg))==C and cloud(pg).get('telefono') in (None,''),'R3-3: lo heredado no se mezcla en la nube',cloud(pg))
    chk((legacy(pg) or {}).get('telefono')=='600000999','R3-3: lo heredado se queda en la clave legacy',legacy(pg))
    chk(pg.evaluate("getCompanyData().nombre")=='OTRO SL (prueba)','R3-3: getCompanyData() muestra lo de la nube')
    ctx.close()
    # Variante de actualización: A adoptó (nube con fieldsAt); B tiene un dato heredado más antiguo y no lo pisa
    CA={'nombre':'DEIROS','nif':'B00000000','telefono':'600000111','updatedAt':'2026-11-15T10:00:00.000Z','fieldsAt':{'nombre':'2026-11-15T10:00:00.000Z','nif':'2026-11-15T10:00:00.000Z','telefono':'2026-11-15T10:00:00.000Z'}}
    LB={'nombre':'DEIROS','nif':'B00000000','telefono':'600000999'}
    ctx,pg=app(br,LB,CA,confirm=True)
    chk(cloud(pg).get('telefono')=='600000111' and (legacy(pg) or {}).get('telefono')=='600000999','R3-3: el dato heredado más antiguo de B no pisa la nube de A',[cloud(pg),legacy(pg)])
    ctx.close()
    # ── R3-1. Dos cambios seguidos con latencia no pierden el segundo ──
    L={'nombre':'DEIROS','nif':'B00000000','telefono':'600 000 000','email':'prueba@example.test'}
    ctx,pg=app(br,mine(L),L)
    pg.evaluate("window.__COSETDELAY=500");
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{telefono:'600000092'}))");
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{email:'carrera2@example.test'}))");
    pg.wait_for_timeout(2000)
    chk(local(pg).get('telefono')=='600000092' and local(pg).get('email')=='carrera2@example.test','R3-1: los dos cambios siguen en el navegador',local(pg))
    chk(cloud(pg).get('telefono')=='600000092' and cloud(pg).get('email')=='carrera2@example.test','R3-1: los dos cambios quedan en la nube',cloud(pg))
    chk(not pg.evaluate("_coDirty"),'R3-1: al terminar no queda sucio')
    ctx.close()
    # ── R3-4. Una transacción que no termina no bloquea los guardados siguientes ──
    ctx,pg=app(br,mine(L),L)
    pg.evaluate("window.__COTXNEVER=true");
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{telefono:'600000001'}))");
    pg.wait_for_timeout(8500)
    chk(pg.evaluate("_coWriting") in (0,None,False),'R3-4: a los 8 s se libera _coWriting',pg.evaluate("_coWriting"))
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{email:'libre@example.test'}))");
    pg.wait_for_timeout(800)
    chk(cloud(pg).get('email')=='libre@example.test' and local(pg).get('telefono')=='600000001','R3-4: el guardado siguiente se sube y no se pierde el cambio local',[local(pg),cloud(pg)])
    ctx.close()
    # ── R4-1. Si el SDK repite el callback tras cambiar de cuenta, no se mezclan datos de «otro» en demo ──
    L={'nombre':'PRUEBA Alquileres (prueba)','nif':'B00000000','telefono':'600000000'}
    C_otro={'nombre':'PRUEBA Otra SL','nif':'B00000099','telefono':'600000099'}
    ctx,pg=app(br,mine(L),L)
    pg.evaluate("o=>{window.__FS['users/otro/data/company']=o;}",C_otro)
    pg.evaluate("window.__COTXREPLAY=14000");
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{telefono:'600000095'}))");
    pg.wait_for_timeout(400)
    pg.evaluate("()=>_coThenSignOut()");pg.wait_for_timeout(400)
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    pg.evaluate("__AUTHCB({uid:'otro'})");pg.wait_for_timeout(14500)
    d=pg.evaluate("(()=>{const x=window.__FS['users/demo/data/company'];return x?JSON.parse(JSON.stringify(x)):null})()")
    o=pg.evaluate("(()=>{const x=window.__FS['users/otro/data/company'];return x?JSON.parse(JSON.stringify(x)):null})()")
    chk(d and d.get('nombre')=='PRUEBA Alquileres (prueba)' and d.get('nif')=='B00000000','R4-1: la empresa de demo no queda con el nombre o el NIF de «otro»',d)
    chk(o and o.get('nombre')=='PRUEBA Otra SL' and o.get('nif')=='B00000099','R4-1: en la empresa de «otro» no se escribe nada de demo',o)
    ctx.close()
H.fin()
