# Datos de empresa sincronizados con Firebase (#177): documento users/{uid}/data/company (aparte de data/main), caché en
# localStorage deiros_company, migración y fusión al entrar, cierre de sesión y copia v4. Todos los datos son de PRUEBA.
# Uso: python3 tests/test_empresa_nube.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
CO='users/demo/data/company'
KEYS='version,exportedAt,vehicles,bizFinances,owners,clients,recurring,quotes,settings,company,photos'
def app(br,local=None,cloud=None):
    """local: dict de deiros_company (None = vacío); cloud: documento data/company ya existente (None = no existe)."""
    ex="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=()=>true;"
    if cloud is not None:ex+="window.__CLOUDCO=%s;"%json.dumps(cloud)
    if local is not None:ex+="localStorage.setItem('deiros_company',%s);"%json.dumps(json.dumps(local))
    ctx,pg=H.open_app(br,extra=ex,company=False,wait=2500)
    return ctx,pg
def cloud(pg):return pg.evaluate("(()=>{const d=window.__FS['%s'];return d?JSON.parse(JSON.stringify(d)):null})()"%CO)
def local(pg):return pg.evaluate("JSON.parse(localStorage.getItem('deiros_company')||'null')")
def pend(pg):return pg.evaluate("JSON.parse(localStorage.getItem('deiros_company_pend')||'null')")
def deny_set(pg):
    pg.evaluate("""()=>{const o=db.collection('users').doc('demo').collection('data').doc('company').constructor.prototype;
      if(!window.__setOrig)window.__setOrig=o.set;
      o.set=function(){return Promise.reject(new Error('x'))};return true;}""")
def allow_set(pg):
    pg.evaluate("""()=>{if(window.__setOrig)db.collection('users').doc('demo').collection('data').doc('company').constructor.prototype.set=window.__setOrig;}""")
def biz(o):return {k:v for k,v in (o or {}).items() if k!='updatedAt'}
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
    L={'nombre':'DEIROS','nif':'B00000000','telefono':'600 111 111','ciudad':'Pinto','updatedAt':'2026-10-01T10:00:00.000Z'}
    C={'nombre':'DEIROS','nif':'B00000000','email':'prueba@example.com','ciudad':'Madrid','updatedAt':'2026-11-01T10:00:00.000Z'}
    ctx,pg=app(br,L,C)
    M={'nombre':'DEIROS','nif':'B00000000','telefono':'600 111 111','email':'prueba@example.com','ciudad':'Madrid'}
    chk(biz(local(pg))==M,'Fusión: teléfono local, email de la nube y ciudad de la nube (más reciente) en la caché',local(pg))
    c=cloud(pg)
    chk(biz(c)==M and c['updatedAt']>C['updatedAt'],'…y la fusión se sube a la nube con updatedAt nuevo',c)
    ctx.close()
    # ── 4. Fusión sin fechas: gana lo local ──
    L={'nombre':'DEIROS LOCAL','nif':'B00000000','telefono':'600 111 111'}
    C={'nombre':'DEIROS OTRO','nif':'B00000000','email':'prueba@example.com'}
    ctx,pg=app(br,L,C)
    M={'nombre':'DEIROS LOCAL','nif':'B00000000','telefono':'600 111 111','email':'prueba@example.com'}
    chk(biz(local(pg))==M and biz(cloud(pg))==M and cloud(pg).get('updatedAt'),'Sin updatedAt en ningún lado: en el conflicto gana el valor local y se sube lo fusionado',[local(pg),cloud(pg)])
    ctx.close()
    # ── 5. Iguales: no se sube nada; sin updatedAt en la nube se rellena ──
    S={'nombre':'DEIROS','nif':'B00000000','ciudad':'Pinto'}
    ctx,pg=app(br,dict(S,updatedAt='2026-11-01T10:00:00.000Z'),dict(S,updatedAt='2026-11-01T10:00:00.000Z'))
    chk(pg.evaluate("window.__FSOPS.filter(p=>/data\\/company$/.test(p)).length")==0,'Ya migrado e igual: no hay escrituras de más')
    ctx.close()
    ctx,pg=app(br,S,S)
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
    chk(pg.evaluate("_validateBackup(_backupObject())")=='','_validateBackup en verde')
    bo['company']=dict(bo['company'],nombre='DEIROS RESTAURADA (prueba)',nif='B11111111')
    pg.evaluate("o=>{const f=new File([JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}",bo);pg.wait_for_timeout(2000)
    chk(local(pg)['nif']=='B11111111' and cloud(pg)['nombre']=='DEIROS RESTAURADA (prueba)','Restaurar una copia con company distinto: queda en local y en data/company',[local(pg),cloud(pg)])
    mn=pg.evaluate("JSON.parse(JSON.stringify(window.__FS['users/demo/data/main']))")
    chk('company' not in mn,'data/main sigue sin «company» tras restaurar')
    # copia antigua sin company: no borra los datos de empresa
    old=dict(bo);old.pop('company')
    pg.evaluate("o=>{const f=new File([JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}",old);pg.wait_for_timeout(2000)
    chk(local(pg) and local(pg)['nif']=='B11111111','Copia antigua sin company: se conservan los datos de empresa actuales',local(pg))
    ctx.close()
    # ── 9. Fallo de la nube: los datos se quedan en el móvil y no hay pantalla de error ──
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
    # ── 11. Cerrar sesión con subida fallida: se intenta otra vez; si sigue fallando, queda pendiente por uid ──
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
    # Al volver a entrar con el mismo uid: se adoptan, se fusionan y se suben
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
H.fin()
