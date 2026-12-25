# PR 12 · Cierre de mes con propietarios (A4 de las propuestas del 23/12/2026; campo opcional «ownerClosings» aprobado por Rafael el 24/12/2026).
# Comprueba:
#  · acceso desde Propietarios; panel por mes y año (por defecto, el mes anterior) con los coches en gestión y su importe a liquidar,
#    igual al cálculo actual de la liquidación del propietario (comisión decimal incluida); coches propios y archivados fuera del panel;
#    mes con alquileres del historial archivado (archive_YYYY);
#  · resumen del mes (faltan por pagar, pagadas, queda por pagar) que se actualiza al cambiar estados;
#  · automatismo: generar el PDF de liquidación (desde el panel, desde el informe del propietario o el informe mensual del coche) pasa
#    pendiente → generada; si ya está enviada o pagada, no la degrada;
#  · cambios manuales (enviada, pagada con fecha y nota, corregir / volver atrás) y persistencia en data/main y al volver a cargar;
#  · acciones rápidas: PDF, estado, contacto (llamar, WhatsApp, email) solo si el propietario tiene teléfono/email;
#  · copia v4 con cierres, copia v4 antigua sin el campo y rechazo de cierres mal formados;
#  · botones ≥ 44 px, sin desbordes a 390 y 1280 px, sin errores JS ni de CSP.
# Datos inventados (PRUEBA). Firebase simulado en memoria. Fecha fija: 20/11/2026 (Madrid). Uso: python3 tests/test_cierre_propietarios.py
import sys,os,json,copy,tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
CAP=os.environ.get('DEIROS_CAPTURAS','')
TMP=tempfile.mkdtemp(prefix='cierre_')
MES='2026-11';ANT='2026-10'

def datos():
    D=H.datos()
    v=lambda i:[x for x in D['vehicles'] if x['id']==i][0]
    for x in D['vehicles']:
        x['name']='PRUEBA '+x['name']
        for b in x.get('bookings',[]):b['clientName']='PRUEBA '+str(b.get('clientName',''))
    D['owners'][0]['name']='PRUEBA Ana Propietaria'
    # segundo coche de Ana con comisión decimal y gastos 5.3
    D['vehicles'].append({'id':'v7','name':'PRUEBA Kia Rio','plate':'7777GGG','model':'Rio','year':2020,'vtype':'managed','commission':12.5,'ownerId':'o1','color':'#14B8A6','vehicle_type':'turismo','fuel':'Gasolina','km':60000,
      'finances':[{'id':'e70','type':'expense','amount':40,'date':MES+'-06','category':'Limpieza','desc':'PRUEBA limpieza'},
                  {'id':'e71','type':'expense','amount':300,'date':MES+'-08','category':'Seguro','desc':'PRUEBA seguro (lo paga el propietario)'}],
      'bookings':[H._bk(70,-12,-8,'PRUEBA Cliente Siete',200,'sinapp',returned=True,delivered=True)]})
    # otro propietario sin teléfono ni email, con un coche
    D['owners'].append({'id':'o2','name':'PRUEBA Luis Sin Contacto','dni':'','phone':'','email':'','iban':''})
    D['vehicles'].append({'id':'v8','name':'PRUEBA Toyota Yaris','plate':'8888HHH','model':'Yaris','year':2019,'vtype':'managed','commission':25,'ownerId':'o2','color':'#14B8A6','vehicle_type':'turismo','fuel':'Gasolina','km':80000,
      'finances':[],'bookings':[H._bk(80,-6,-3,'PRUEBA Cliente Ocho',150,'sinapp',returned=True,delivered=True)]})
    # coche en gestión archivado: no sale en el panel
    D['vehicles'].append({'id':'v9','name':'PRUEBA Archivado Gestión','plate':'9999III','vtype':'managed','commission':30,'ownerId':'o1','archived':True,'archiveReason':'sold','finances':[],'bookings':[]})
    # octubre: movimiento en v2
    v('v2')['finances'].append({'id':'e20','type':'income','amount':90,'date':ANT+'-10','category':'Alquiler','desc':'PRUEBA octubre'})
    # ingresos de alquiler del mes (como los genera la app: autoFromBooking) para que los importes no sean 0
    v('v2')['finances'].append({'id':'e21','type':'income','amount':155,'date':MES+'-04','category':'Alquiler','bookingId':'b2','autoFromBooking':True})
    [x for x in D['vehicles'] if x['id']=='v7'][0]['finances'].append({'id':'e72','type':'income','amount':200,'date':MES+'-08','category':'Alquiler','bookingId':'b70','autoFromBooking':True})
    [x for x in D['vehicles'] if x['id']=='v8'][0]['finances'].append({'id':'e80','type':'income','amount':150,'date':MES+'-14','category':'Alquiler','bookingId':'b80','autoFromBooking':True})
    return D

def archivo():
    b=H._bk(85,-1,-1,'PRUEBA Archivada Marzo',300,returned=True,delivered=True)
    b['startDate']='2025-03-10';b['endDate']='2025-03-14'
    return {'users/demo/data/archive_2025':{'year':2025,'vehicles':[{'id':'v2','name':'Fiat','plate':'1111BBB','bookings':[b],
      'finances':[{'id':'af1','type':'income','amount':300,'date':'2025-03-10','category':'Alquiler','bookingId':'b85','autoFromBooking':True}]}],'bizFinances':[],'quotes':[]}}

DIALOGS="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CFR=true;window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return window.__CFR};"
IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""

def shot(pg,name,sel=None):
    if not CAP:return
    if sel:
        try:pg.locator(sel).scroll_into_view_if_needed()
        except Exception:pass
    pg.screenshot(path=os.path.join(CAP,name+'.png'))

def filas(pg):
    return pg.evaluate("[...document.querySelectorAll('#cierreOv .cm-row')].map(r=>[r.dataset.vid,r.dataset.st,r.querySelector('.cm-amt b').textContent.trim()])")
def estado(pg,vid,ym):
    return pg.evaluate("([v,m])=>_cmGet(v,m)",[vid,ym])
def resumen(pg):
    return pg.evaluate("(()=>{const g=id=>(document.getElementById(id)||{}).textContent;return {faltan:g('cmFaltan'),pagadas:g('cmPagadas'),porPagar:g('cmPorPagar')};})()")
def nube(pg):
    return pg.evaluate("JSON.parse(JSON.stringify(((window.__FS||{})['users/demo/data/main']||{}).ownerClosings||null))")
def botones(pg,sel):
    return pg.evaluate("s=>[...document.querySelectorAll(s)].filter(b=>b.offsetParent!==null).map(b=>{const r=b.getBoundingClientRect();return [b.textContent.trim()||b.getAttribute('aria-label'),Math.round(r.height*10)/10,Math.round(r.width*10)/10]})",sel)
def sin_desborde(pg):
    return pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1 && [...document.querySelectorAll('#cierreOv, #SH.open')].every(e=>e.scrollWidth<=e.clientWidth+1)")
def eur(pg,n):
    return pg.evaluate("n=>fmt(n)",n)

def pdf(pg,js):
    with pg.expect_download(timeout=25000) as dl:pg.evaluate(js)
    dest=os.path.join(TMP,dl.value.suggested_filename);dl.value.save_as(dest)
    return dl.value.suggested_filename,dest

def flujo(br,w,h):
    modo='%d px'%w
    errs=[]
    ctx,pg=H.open_app(br,data=datos(),actas=archivo(),extra=DIALOGS,errs=errs,accept_downloads=True,viewport={'width':w,'height':h})
    J=pg.evaluate
    H.esperar_carga(pg);pg.wait_for_timeout(500)

    # ── 1. Acceso desde Propietarios ──
    J("nav('owners')");pg.wait_for_timeout(400)
    chk(J("!!document.getElementById('cmOpenBtn')"),'%s · Propietarios: botón «Cierre de mes con propietarios»'%modo)
    b=botones(pg,'#cmOpenBtn')
    chk(b and b[0][1]>=44,'%s · botón de acceso ≥ 44 px'%modo,b)
    chk(sin_desborde(pg),'%s · Propietarios sin desbordes'%modo)
    shot(pg,'pr12_propietarios_%d'%w)
    pg.click('#cmOpenBtn');pg.wait_for_timeout(400)
    chk(J("!!document.getElementById('cierreOv')"),'%s · se abre el panel de cierre de mes'%modo)
    chk(J("document.getElementById('cmMes').value")==ANT,'%s · por defecto, el mes anterior (el que se cierra)'%modo,J("document.getElementById('cmMes').value"))
    J("_cmSetMes('%s')"%MES);pg.wait_for_timeout(300)

    # ── 2. Listado e importes exactos ──
    F=filas(pg);ids=sorted(f[0] for f in F)
    chk(ids==['v2','v7','v8'],'%s · lista los coches en gestión con propietario (v2, v7, v8); propios y archivados fuera'%modo,F)
    esp=J("""m=>_cmCars().map(v=>{const fins=_fzCompFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===m));return [v.id,fmt(_ownerSettle(v,fins,m).toOwner)]})""",MES)
    chk(all([e[0],e[1]] in [[f[0],f[2]] for f in F] for e in esp),'%s · importe de cada coche = cálculo actual de la liquidación'%modo,[F,esp])
    # el total por propietario coincide con el del informe de liquidación del propietario
    tot=J("""([o,m])=>{const vs=V.filter(v=>!v.archived&&v.ownerId===o);return vs.map(v=>{const fins=_fzCompFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&typeof e.date==='string'&&e.date.slice(0,7)===m));return _ownerSettle(v,fins,m).toOwner}).reduce((s,x)=>s+x,0)}""",['o1',MES])
    suma=J("m=>_cmRows(m).filter(r=>r.o.id==='o1').reduce((s,r)=>s+r.amount,0)",MES)
    chk(abs(tot-suma)<0.001 and tot>0,'%s · suma por propietario = total «A pagar al propietario» de su liquidación'%modo,[tot,suma])
    c7=J("m=>{const v=V.find(x=>x.id==='v7');return _cmSettle(v,m)}",MES)
    chk(abs(c7['comm']-12.5)<1e-9 and abs(c7['commAmt']-max(0,c7['tI']-c7['tE'])*0.125)<0.001,'%s · comisión decimal (12,5 %%) respetada'%modo,c7)
    chk(all(f[1]=='pendiente' for f in F),'%s · sin cierres guardados, todo «Pendiente»'%modo,F)
    grupos=J("[...document.querySelectorAll('#cierreOv .cm-oh')].map(e=>e.textContent.trim())")
    chk(len(grupos)==2,'%s · coches agrupados por propietario'%modo,grupos)
    shot(pg,'pr12_panel_pendiente_%d'%w)

    # mes archivado (archive_2025)
    J("_cmSetMes('2025-03')");pg.wait_for_timeout(300)
    F3=filas(pg);e3=J("_cmSettle(V.find(v=>v.id==='v2'),'2025-03')")
    f2=[f for f in F3 if f[0]=='v2']
    chk(f2 and e3['tI']>0 and f2[0][2]==eur(pg,e3['toOwner']),'%s · mes de un año archivado (archive_2025): importe con lo archivado'%modo,[f2,e3])
    J("_cmSetMes('%s')"%MES);pg.wait_for_timeout(300)

    # ── 3. Resumen del mes ──
    S=J("_cmSummary('%s')"%MES);R=resumen(pg)
    chk(R['faltan']=='3' and R['pagadas']=='0' and R['porPagar']==eur(pg,S['porPagar']),'%s · resumen: 3 faltan, 0 pagadas, queda por pagar el total'%modo,[R,S])

    # ── 4. Automatismo al generar el PDF ──
    fn,_=pdf(pg,"cmPdf('o1','%s')"%MES);pg.wait_for_timeout(600)
    chk(fn.startswith('Liquidacion') and fn.endswith('.pdf'),'%s · PDF de liquidación desde el panel'%modo,fn)
    chk(estado(pg,'v2',MES)['status']=='generada' and estado(pg,'v7',MES)['status']=='generada','%s · generar el PDF: los coches del propietario pasan de pendiente a generada'%modo,[estado(pg,'v2',MES),estado(pg,'v7',MES)])
    chk(estado(pg,'v2',MES)['date']=='2026-11-20','%s · generada guarda la fecha'%modo,estado(pg,'v2',MES))
    chk(estado(pg,'v8',MES)['status']=='pendiente','%s · el otro propietario sigue pendiente'%modo)
    F=filas(pg)
    chk(sorted(f[1] for f in F if f[0] in ('v2','v7'))==['generada','generada'],'%s · el panel se refresca solo tras generar el PDF'%modo,F)
    chk(estado(pg,'v2',ANT)['status']=='pendiente','%s · solo cambia el mes del PDF'%modo)
    shot(pg,'pr12_panel_generada_%d'%w)

    # desde el informe del propietario (botón de siempre)
    J("dlOwnerReport('o2','%s')"%MES);pg.wait_for_timeout(1500)
    chk(estado(pg,'v8',MES)['status']=='generada','%s · PDF desde el informe del propietario (botón existente): pendiente → generada'%modo,estado(pg,'v8',MES))

    # ── 5. Cambios manuales ──
    pg.click('.cm-row[data-vid="v2"] .cm-env');pg.wait_for_timeout(300)
    chk(estado(pg,'v2',MES)['status']=='enviada','%s · «Marcar enviada»'%modo,estado(pg,'v2',MES))
    pdf(pg,"dlOwnerReport('o1','%s')"%MES);pg.wait_for_timeout(500)
    chk(estado(pg,'v2',MES)['status']=='enviada','%s · volver a generar el PDF no degrada «enviada»'%modo,estado(pg,'v2',MES))
    pg.click('.cm-row[data-vid="v2"] .cm-pay');pg.wait_for_timeout(300)
    chk(J("document.getElementById('cmPayDate').value")=='2026-11-20','%s · marcar pagada: fecha por defecto hoy'%modo)
    chk(sin_desborde(pg),'%s · hoja de marcar pagada sin desbordes'%modo)
    bs=botones(pg,'#SC button, #SC input')
    chk(all(x[1]>=44 for x in bs),'%s · hoja de marcar pagada: controles ≥ 44 px'%modo,bs)
    shot(pg,'pr12_marcar_pagada_%d'%w)
    J("document.getElementById('cmPayDate').value='2026-11-18';document.getElementById('cmPayNote').value='PRUEBA Transferencia ref. 123'")
    pg.click('#cmPayOk');pg.wait_for_timeout(400)
    e=estado(pg,'v2',MES)
    chk(e['status']=='pagada' and e['date']=='2026-11-18' and e['note']=='PRUEBA Transferencia ref. 123','%s · pagada con fecha elegida y nota'%modo,e)
    chk(J("document.querySelector('.cm-row[data-vid=\"v2\"]').innerText").find('PRUEBA Transferencia ref. 123')>=0,'%s · la nota se ve en la fila'%modo)
    pdf(pg,"dlReport('v2','%s')"%MES);pg.wait_for_timeout(500)
    chk(estado(pg,'v2',MES)['status']=='pagada','%s · informe mensual del coche: no degrada «pagada»'%modo,estado(pg,'v2',MES))
    a7=J("_cmSettle(V.find(v=>v.id==='v7'),'%s').toOwner"%MES)
    R=resumen(pg);S=J("_cmSummary('%s')"%MES)
    chk(R['faltan']=='2' and R['pagadas']=='1' and R['porPagar']==eur(pg,S['porPagar']) and abs(S['porPagar']-(S['importe']-J("_cmSettle(V.find(v=>v.id==='v2'),'%s').toOwner"%MES)))<0.001,'%s · resumen actualizado: 2 faltan, 1 pagada, queda por pagar sin la pagada'%modo,[R,S,a7])
    shot(pg,'pr12_panel_estados_%d'%w, '.cm-row[data-vid="v2"]')

    # informe mensual del coche en gestión: pendiente → generada (octubre)
    pdf(pg,"dlReport('v7','%s')"%ANT);pg.wait_for_timeout(500)
    chk(estado(pg,'v7',ANT)['status']=='generada','%s · informe mensual del coche en gestión: pendiente → generada'%modo,estado(pg,'v7',ANT))
    pdf(pg,"dlReport('v3','%s')"%ANT);pg.wait_for_timeout(500)
    chk(J("Object.keys(OC).some(k=>k.startsWith('v3|'))") is False,'%s · informe de un coche propio: no crea cierres'%modo,J("OC"))

    # corregir / volver atrás
    pg.click('.cm-row[data-vid="v2"] .cm-chg');pg.wait_for_timeout(300)
    chk(J("document.querySelectorAll('#SC .cm-sb').length")==4,'%s · «Cambiar estado»: los 4 estados'%modo)
    bs=botones(pg,'#SC button, #SC input')
    chk(all(x[1]>=44 for x in bs),'%s · hoja de cambiar estado: controles ≥ 44 px'%modo,bs)
    shot(pg,'pr12_cambiar_estado_%d'%w)
    pg.click('#SC .cm-sb[data-st="enviada"]');pg.click('#cmStOk');pg.wait_for_timeout(300)
    chk(estado(pg,'v2',MES)['status']=='enviada','%s · corrección: de pagada vuelve a enviada'%modo,estado(pg,'v2',MES))
    pg.click('.cm-row[data-vid="v2"] .cm-chg');pg.wait_for_timeout(300)
    pg.click('#SC .cm-sb[data-st="pendiente"]');pg.click('#cmStOk');pg.wait_for_timeout(300)
    chk(estado(pg,'v2',MES)['status']=='pendiente' and J("!('%s' in OC)"%('v2|'+MES)),'%s · corrección: volver a pendiente (se borra la entrada)'%modo,J("OC"))
    # dejar v2 pagada otra vez para la persistencia
    J("cmEstado('v2','%s','pagada','2026-11-18','PRUEBA Transferencia ref. 123')"%MES);pg.wait_for_timeout(1300)
    N=nube(pg)
    chk(N and N.get('v2|'+MES,{}).get('status')=='pagada' and N['v2|'+MES].get('note')=='PRUEBA Transferencia ref. 123' and N.get('v7|'+MES,{}).get('status')=='generada','%s · los cierres se guardan en data/main (ownerClosings)'%modo,N)

    # ── 6. Acciones rápidas y contacto ──
    c1=J("[...document.querySelectorAll('.cm-row[data-vid=\"v7\"] .cm-ct a, .cm-row[data-vid=\"v7\"] .cm-ct button')].map(a=>[a.textContent.trim(),a.getAttribute('href')])")
    chk(any(x[1] and x[1].startswith('tel:+34') for x in c1) and any(x[0]=='WhatsApp' for x in c1) and any(x[1] and x[1].startswith('mailto:ana@ejemplo.es') for x in c1),'%s · contacto: llamar, WhatsApp y email si el propietario los tiene'%modo,c1)
    c2=J("[document.querySelectorAll('.cm-row[data-vid=\"v8\"] .cm-ct').length, document.querySelector('.cm-row[data-vid=\"v8\"]').innerText]")
    chk(c2[0]==0 and 'Sin datos de contacto' in c2[1] and 'mailto' not in J("document.querySelector('.cm-row[data-vid=\"v8\"]').innerHTML"),'%s · sin teléfono ni email: sin botones de contacto (no se inventan datos)'%modo,c2)
    acc=J("[...document.querySelectorAll('.cm-row[data-vid=\"v7\"] .cm-acts button')].map(b=>b.textContent.trim())")
    chk(any('PDF'==a for a in acc) and any('Marcar pagada' in a for a in acc) and any('Cambiar estado' in a for a in acc),'%s · acciones rápidas por fila: PDF, estado, pagada'%modo,acc)
    bs=botones(pg,'#cierreOv button, #cierreOv a, #cierreOv input')
    chk(bs and all(x[1]>=44 and x[2]>=44 for x in bs),'%s · panel: botones y controles ≥ 44 px'%modo,[x for x in bs if x[1]<44 or x[2]<44])
    chk(sin_desborde(pg),'%s · panel sin desbordes horizontales'%modo)
    # navegación de mes
    pg.click('#cmPrev');pg.wait_for_timeout(300)
    chk(J("_cmYM")==ANT and J("document.getElementById('cmMes').value")==ANT,'%s · botón «mes anterior»: pasa a octubre'%modo,J("_cmYM"))
    pg.click('#cmNext');pg.wait_for_timeout(300)
    chk(J("_cmYM")==MES,'%s · botón «mes siguiente»: vuelve a noviembre'%modo,J("_cmYM"))
    pg.click('#cmPrev');pg.wait_for_timeout(300)
    chk(J("_cmYM")==ANT and [f[0] for f in filas(pg)] and J("document.querySelector('.cm-row[data-vid=\"v7\"]').dataset.st")=='generada','%s · mes anterior: muestra el estado de ese mes'%modo,filas(pg))
    J("_cmSetMes('%s')"%MES);pg.wait_for_timeout(200)

    # ── 7. Persistencia al volver a cargar ──
    guardado=J("JSON.parse(JSON.stringify(OC))")
    # el Firebase simulado vuelve a los datos iniciales al recargar: se recarga con lo que había en data/main
    nube0=J("JSON.parse(JSON.stringify((window.__FS||{})['users/demo/data/main']||null))")
    ctx.close()
    ctx,pg=H.open_app(br,data=nube0,actas=archivo(),extra=DIALOGS,errs=errs,accept_downloads=True,viewport={'width':w,'height':h})
    J=pg.evaluate
    H.esperar_carga(pg);pg.wait_for_timeout(500)
    chk(J("JSON.parse(JSON.stringify(OC))")==guardado,'%s · al volver a cargar, los cierres siguen igual'%modo,[guardado,J("OC")])
    J("nav('owners')");pg.wait_for_timeout(300);J("openCierreMes('%s')"%MES);pg.wait_for_timeout(300)
    chk(J("document.querySelector('.cm-row[data-vid=\"v2\"]').dataset.st")=='pagada','%s · tras recargar, el panel muestra «Pagada»'%modo,filas(pg))

    # ── 8. Copia v4 ──
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    chk(bo.get('version')==4 and bo.get('ownerClosings')==guardado and J("_validateBackup(_backupObject())")=='','%s · la copia v4 exporta los cierres y es válida'%modo,bo.get('ownerClosings'))
    J("OC={}");J(IMP,bo);pg.wait_for_timeout(1500)
    chk(J("JSON.parse(JSON.stringify(OC))")==guardado,'%s · importar la copia v4 restaura los cierres'%modo,J("OC"))
    vieja=copy.deepcopy(bo);vieja.pop('ownerClosings',None)
    chk(J("_validateBackup(%s)"%json.dumps(vieja))=='','%s · copia v4 antigua sin ownerClosings: válida'%modo,J("_validateBackup(%s)"%json.dumps(vieja)))
    J(IMP,vieja);pg.wait_for_timeout(1500)
    chk(J("Object.keys(OC).length")==0 and J("V.length")==len(bo['vehicles']) and J("OW.length")==len(bo['owners']),'%s · importar copia antigua: cierre vacío, resto intacto'%modo,J("OC"))
    J(IMP,bo);pg.wait_for_timeout(1500)
    malos=[('lista',[]),('texto','x'),('clave sin mes',{'v2':{'status':'pagada'}}),('mes 13',{'v2|2026-13':{'status':'pagada'}}),('valor texto',{'v2|2026-11':'pagada'}),
           ('estado desconocido',{'v2|2026-11':{'status':'cobrada'}}),('estado pendiente guardado',{'v2|2026-11':{'status':'pendiente'}}),('fecha mala',{'v2|2026-11':{'status':'pagada','date':'18/11/2026'}}),
           ('fecha inexistente',{'v2|2026-11':{'status':'pagada','date':'2026-02-30'}}),('nota número',{'v2|2026-11':{'status':'pagada','note':5}})]
    for nom,val in malos:
        d=copy.deepcopy(bo);d['ownerClosings']=val
        e=J("_validateBackup(%s)"%json.dumps(d))
        chk(bool(e) and 'cierre de mes' in e,'%s · copia con cierres mal formados (%s): rechazada'%(modo,nom),e)
    d=copy.deepcopy(bo);d['ownerClosings']=None
    chk(J("_validateBackup(%s)"%json.dumps(d))=='','%s · ownerClosings nulo: válido'%modo)
    nr=J("(()=>{const r=_cmNorm({'v2|2026-11':{status:'pagada',date:'mal',note:'n'},'v7|2026-11':{status:'pendiente'},'malo':{status:'pagada'},'v8|2026-11':{status:'enviada',date:'2026-11-02'}});return [r,_cmNorm('x'),_cmNorm([])];})()")
    chk(nr[0]=={'v2|2026-11':{'status':'pagada','date':'','note':'n'},'v8|2026-11':{'status':'enviada','date':'2026-11-02','note':''}} and nr[1]=={} and nr[2]=={},'%s · al cargar de la nube: se descartan entradas no válidas'%modo,nr)
    pg.wait_for_timeout(1200)
    chk(nube(pg)==guardado,'%s · tras importar, los cierres vuelven a data/main'%modo,nube(pg))

    chk(not errs,'%s · sin errores JS ni de CSP'%modo,errs[:5])
    ctx.close()

def main():
    with H.playwright() as p:
        br=H.launch(p)
        flujo(br,390,844)
        flujo(br,1280,900)
        br.close()
    H.fin()

if __name__=='__main__':main()
