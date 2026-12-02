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
    pg.evaluate("window.__FSDENY=false;const o=db.collection('users').doc('demo').collection('data').doc('company').constructor.prototype;window.__setOrig=o.set;o.set=function(){return Promise.reject(new Error('x'))};true")
    pg.evaluate("saveCompanyData(Object.assign(getCompanyData(),{ciudad:'Getafe'}))");pg.wait_for_timeout(400)
    chk(local(pg)['ciudad']=='Getafe' and local(pg).get('updatedAt'),'Si falla la subida, los datos quedan en la caché con updatedAt',local(pg))
    chk('No se han podido subir los datos de empresa' in pg.evaluate("document.body.innerText"),'Aviso breve de que no se han podido subir')
    ctx.close()
    # ── 10. Cerrar sesión (rama sin usuario) borra la caché ──
    ctx,pg=app(br,{'nombre':'DEIROS','nif':'B00000000'})
    chk(local(pg) is not None,'Antes de salir hay caché local')
    pg.evaluate("__AUTHCB(null)");pg.wait_for_timeout(300)
    chk(local(pg) is None,'Al cerrar sesión (rama sin usuario) ya no queda deiros_company en localStorage',local(pg))
    ctx.close()
H.fin()
