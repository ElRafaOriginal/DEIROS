# PR 11 · Mantenimiento más claro y bloqueo de varios días (M2, M3 y M4 de «Qué mejorar», propuestas del 23/12/2026).
# Comprueba:
#  · alertas por km con los km que faltan / pasados / límite alcanzado (nunca «En 0d»), agrupación por coche en Inicio (móvil y escritorio)
#    y en Notificaciones, botones «Hecho» y «Recordármelo en una semana» (≥ 44 px);
#  · posponer: la alerta desaparece durante la semana y vuelve al pasar la fecha; en la ficha del coche se ven las pospuestas y se pueden reactivar;
#  · «Mantenimiento hecho» desde la alerta y desde la ficha: ITV, seguro, revisión por fecha y por km, gasto opcional, cuentakilómetros;
#    coche propio: el gasto cuenta en Negocio; coche en gestión: no se descuenta al propietario ni cuenta como gasto del gestor;
#  · bloqueo de varios días (desde–hasta) como mantenimiento o bloqueado, aviso si hay alquileres en medio, desbloquear rango,
#    y el bloqueo de un solo día sigue igual;
#  · copia v4 con alertas pospuestas, copia v4 antigua sin el campo, datos mal formados y normalización al cargar;
#  · sin desbordes a 390 y 1280 px, sin errores JS ni de CSP.
# Datos inventados (PRUEBA). Firebase simulado en memoria. Fecha fija: 20/11/2026 (Madrid). Uso: python3 tests/test_mantenimiento_bloqueos.py
import sys,os,json,copy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
CAP=os.environ.get('DEIROS_CAPTURAS','')

def datos():
    D=H.datos()
    for v in D['vehicles']:
        v['name']='PRUEBA '+v['name']
        for b in v.get('bookings',[]):
            if not str(b.get('clientName','')).startswith('PRUEBA'):b['clientName']='PRUEBA '+str(b.get('clientName',''))
    return D

DIALOGS="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CFR=true;window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return window.__CFR};"
IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""

def shot(pg,name):
    if CAP:pg.screenshot(path=os.path.join(CAP,name+'.png'))

def abrir_alertas(pg,w):
    pg.evaluate("nav('dashboard')");pg.wait_for_timeout(300)
    if w<768:
        pg.evaluate("(()=>{const d=document.querySelector('#PC details.dh-al');if(d)d.open=true;})()")
    pg.wait_for_timeout(200)

def alertas(pg):
    return pg.evaluate("getAlerts().map(a=>[a.vid,a.key,_alChip(a),a.label])")

def veh(pg,vid):
    return pg.evaluate("id=>{const v=V.find(x=>x.id===id);return JSON.parse(JSON.stringify(v))}",vid)

def nube(pg,vid):
    return pg.evaluate("id=>{const m=(window.__FS||{})['users/demo/data/main']||{};return JSON.parse(JSON.stringify((m.vehicles||[]).find(v=>v.id===id)||null))}",vid)

def botones_ok(pg,sel):
    return pg.evaluate("s=>[...document.querySelectorAll(s)].filter(b=>b.offsetParent!==null).map(b=>{const r=b.getBoundingClientRect();return [b.textContent.trim(),Math.round(r.height*10)/10,Math.round(r.width*10)/10]})",sel)

def sin_desborde(pg):
    return pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1 && (!document.getElementById('SH')||!document.getElementById('SH').classList.contains('open')||document.getElementById('SH').scrollWidth<=document.getElementById('SH').clientWidth+1)")

def reloj(pg,fecha):
    # cambia el «hoy» de la app sin recargar: se fija Date a otra fecha
    pg.evaluate("""f=>{const t=new Date(f+'T10:00:00').getTime();const R=Date;if(!window.__RD)window.__RD=R;
      const D=function(...a){return a.length?new R(...a):new R(t)};D.prototype=R.prototype;D.now=()=>t;D.parse=R.parse;D.UTC=R.UTC;window.Date=D;}""",fecha)

def flujo(br,w,h):
    modo='%d px'%w
    errs=[]
    ctx,pg=H.open_app(br,data=datos(),extra=DIALOGS,errs=errs,viewport={'width':w,'height':h})
    J=pg.evaluate
    pg.wait_for_timeout(500)

    # ── 1. Alertas por km ──
    al=alertas(pg)
    km=[a for a in al if a[1]=='km']
    chk(len(km)==1 and km[0][0]=='v4' and km[0][2]=='Faltan 1.290 km','%s · alerta por km (8.710 km desde el último): «Faltan 1.290 km»'%modo,km)
    chips=J("[[8000,'Faltan 2.000 km'],[9500,'Faltan 500 km'],[10000,'Límite alcanzado'],[11200,'Pasado por 1.200 km']].map(([d,e])=>[_alChip({kmAlert:true,kmDiff:d}),e])")
    chk(all(a==b for a,b in chips),'%s · por km: faltan / límite alcanzado / pasado por X km'%modo,chips)
    abrir_alertas(pg,w)
    txt=J("document.getElementById('PC').innerText").lower()
    chk('en 0d' not in txt and 'faltan 1.290 km' in txt,'%s · Inicio: la alerta por km no dice «En 0d» y muestra los km que faltan'%modo)
    grupos=J("[...document.querySelectorAll('#PC .al-g')].map(g=>[g.dataset.vid,g.querySelectorAll('.al-gi').length])")
    n_al=len(J("getAlerts()"))
    vis=min(n_al,5 if w<768 else 8)
    chk(len(grupos)>=2 and sum(g[1] for g in grupos)==vis and len(set(g[0] for g in grupos))==len(grupos),'%s · Inicio: alertas agrupadas por coche (cada coche una sola vez)'%modo,grupos)
    peu=[g for g in grupos if g[0]=='v4']
    chk(peu and peu[0][1]==2,'%s · Peugeot: sus 2 alertas (km y seguro) van juntas'%modo,grupos)
    filas=J("document.querySelectorAll('#PC details.dh-al .dh-row').length") if w<768 else None
    if w<768:chk(filas==vis,'%s · móvil: se mantienen las filas de alerta de siempre (.dh-row)'%modo,filas)
    bs=botones_ok(pg,'#PC .al-ac button')
    chk(len(bs)==2*vis and all(b[1]>=44 and b[2]>=44 for b in bs),'%s · cada alerta visible tiene «Hecho» y «Recordármelo en una semana» de ≥ 44 px'%modo,bs[:4])
    chk(any(b[0]=='Hecho' for b in bs) and any('Recordármelo en una semana' in b[0] for b in bs),'%s · textos de los botones'%modo)
    chk(sin_desborde(pg),'%s · Inicio sin desbordes horizontales'%modo)
    shot(pg,'pr11_alertas_%d'%w)

    # pasado por km
    J("(()=>{const v=V.find(x=>x.id==='v4');v.km=Number(v.maint_km)+11200;render();})()");pg.wait_for_timeout(200)
    abrir_alertas(pg,w)
    txt=J("document.getElementById('PC').innerText").lower()
    chk('pasado por 1.200 km' in txt and 'en 0d' not in txt,'%s · alerta por km pasada: «Pasado por 1.200 km»'%modo)
    J("(()=>{const v=V.find(x=>x.id==='v4');v.km=Number(v.maint_km)+8710;render();})()");pg.wait_for_timeout(200)

    # Notificaciones
    J("openNotifSettings()");pg.wait_for_timeout(300)
    nt=J("document.getElementById('SC').innerText").lower()
    ng=J("document.querySelectorAll('#SC .al-g').length")
    chk('faltan 1.290 km' in nt and 'en 0d' not in nt and ng>=2,'%s · Notificaciones: km claros y agrupadas por coche'%modo,[ng])
    chk(sin_desborde(pg),'%s · Notificaciones sin desbordes'%modo)
    J("closeSheet()");pg.wait_for_timeout(200)

    # ── 2. Posponer ──
    abrir_alertas(pg,w)
    pg.locator('#PC .al-g[data-vid="v4"] .al-gi').first.locator('.al-bs').click();pg.wait_for_timeout(400)
    v4=veh(pg,'v4')
    chk(v4.get('alertSnooze')=={'km':H.d(7)},'%s · «Recordármelo en una semana»: guarda v.alertSnooze.km = hoy + 7'%modo,v4.get('alertSnooze'))
    chk(not any(a[0]=='v4' and a[1]=='km' for a in alertas(pg)) and any(a[0]=='v4' and a[1]=='seguro' for a in alertas(pg)),'%s · la alerta por km pospuesta desaparece; las demás del coche siguen'%modo,alertas(pg))
    pg.wait_for_timeout(1200)
    nv=nube(pg,'v4')
    chk(nv and nv.get('alertSnooze')=={'km':H.d(7)},'%s · la posposición se guarda en la nube (data/main)'%modo,nv and nv.get('alertSnooze'))
    reloj(pg,H.d(6))
    chk(not any(a[0]=='v4' and a[1]=='km' for a in alertas(pg)),'%s · a los 6 días sigue pospuesta'%modo)
    reloj(pg,H.d(7))
    chk(any(a[0]=='v4' and a[1]=='km' for a in alertas(pg)),'%s · al pasar la semana (día 7) la alerta vuelve a salir'%modo,alertas(pg))
    reloj(pg,H.d(0))
    # ficha: pospuestas visibles y reactivar
    J("openV('v4');switchTab('info')");pg.wait_for_timeout(300)
    it=J("document.getElementById('PC').innerText")
    chk('Alertas pospuestas' in it and 'Mantenimiento por km' in it and 'Reactivar' in it,'%s · ficha del coche: se ven las alertas pospuestas con «Reactivar»'%modo)
    rb=botones_ok(pg,'#PC .al-sr button, #mhOpen')
    chk(len(rb)>=2 and all(b[1]>=44 for b in rb),'%s · ficha: «Mantenimiento hecho» y «Reactivar» ≥ 44 px'%modo,rb)
    chk(sin_desborde(pg),'%s · ficha sin desbordes'%modo)
    shot(pg,'pr11_ficha_pospuesta_%d'%w)
    pg.locator('#PC .al-sr button').first.click();pg.wait_for_timeout(300)
    v4=veh(pg,'v4')
    chk('alertSnooze' not in v4 and any(a[0]=='v4' and a[1]=='km' for a in alertas(pg)),'%s · «Reactivar»: vuelve la alerta y se quita el campo (sin dejar datos vacíos)'%modo,v4.get('alertSnooze'))

    # ── 3. Mantenimiento hecho ──
    # 3a. Desde la alerta «Hecho» de la ITV del Fiat (en gestión), con gasto
    abrir_alertas(pg,w)
    antes=J("(()=>{const v=V.find(x=>x.id==='v2');const t=_settleTotals(v,_getVehicleAllFinances(v));return {own:t.toOwner,mgr:t.mgr,tE:t.tE,biz:_getBizEntries().filter(e=>e.type==='expense').reduce((s,e)=>s+Number(e.amount||0),0),exp:tExp(v)};})()")
    pg.locator('#PC .al-g[data-vid="v2"] .al-gi').first.locator('.al-bh').click();pg.wait_for_timeout(400)
    chk(J("document.getElementById('mhTipo')&&document.getElementById('mhTipo').value")=='itv','%s · «Hecho» en la alerta de ITV abre «Mantenimiento hecho» con ITV preseleccionada'%modo)
    chk(J("document.getElementById('mhFecha').value")==H.d(0),'%s · fecha por defecto: hoy'%modo)
    chk(J("!!document.getElementById('mhOwn')"),'%s · coche en gestión: nota de que lo paga el propietario'%modo)
    bs=botones_ok(pg,'#SC button')
    chk(all(b[1]>=44 for b in bs if b[0] in ('Guardar','Cancelar')),'%s · hoja «Mantenimiento hecho»: botones ≥ 44 px'%modo,bs)
    chk(sin_desborde(pg),'%s · hoja «Mantenimiento hecho» sin desbordes'%modo)
    shot(pg,'pr11_mant_hecho_gestion_%d'%w)
    J("(()=>{document.getElementById('mhNext').value='%s';document.getElementById('mhImp').value='85.50';document.getElementById('mhNota').value='PRUEBA ITV';document.getElementById('mhKm').value='120300';})()"%H.d(365))
    J("saveMantHecho()");pg.wait_for_timeout(500)
    v2=veh(pg,'v2')
    chk(v2.get('itv_date')==H.d(365),'%s · ITV: se guarda la próxima fecha de ITV'%modo,v2.get('itv_date'))
    chk(str(v2.get('km'))=='120300','%s · ITV: el cuentakilómetros sube a los km indicados'%modo,v2.get('km'))
    e=[x for x in v2.get('finances',[]) if x.get('description')=='PRUEBA ITV']
    chk(len(e)==1 and e[0]['category']=='ITV' and abs(e[0]['amount']-85.5)<0.001 and e[0]['type']=='expense' and e[0]['date']==H.d(0),'%s · ITV: gasto opcional guardado como gasto «ITV» del coche'%modo,e)
    chk(not any(a[0]=='v2' and a[1]=='itv' for a in alertas(pg)),'%s · ITV: la alerta desaparece al poner la próxima fecha'%modo)
    desp=J("(()=>{const v=V.find(x=>x.id==='v2');const t=_settleTotals(v,_getVehicleAllFinances(v));return {own:t.toOwner,mgr:t.mgr,tE:t.tE,biz:_getBizEntries().filter(e=>e.type==='expense').reduce((s,e)=>s+Number(e.amount||0),0),exp:tExp(v)};})()")
    chk(abs(desp['own']-antes['own'])<0.001 and abs(desp['mgr']-antes['mgr'])<0.001 and abs(desp['tE']-antes['tE'])<0.001,'%s · coche en gestión: el gasto de ITV NO se descuenta al propietario ni cambia la comisión'%modo,[antes,desp])
    chk(abs(desp['biz']-antes['biz'])<0.001 and abs(desp['exp']-antes['exp'])<0.001,'%s · coche en gestión: el gasto NO cuenta como gasto del gestor en Negocio'%modo,[antes,desp])

    # 3b. Desde la ficha de un coche propio: revisión, con gasto
    J("openV('v3');switchTab('info')");pg.wait_for_timeout(300)
    pg.locator('#mhOpen').click();pg.wait_for_timeout(400)
    chk(J("document.getElementById('mhTipo').value")=='revision' and not J("!!document.getElementById('mhOwn')"),'%s · ficha: «Mantenimiento hecho» (revisión por defecto; coche propio sin nota de propietario)'%modo)
    shot(pg,'pr11_mant_hecho_propio_%d'%w)
    b0=J("_getBizEntries().filter(e=>e.type==='expense').reduce((s,e)=>s+Number(e.amount||0),0)")
    J("(()=>{const s=document.getElementById('mhTipo');s.value='revision';_mhTipoChg();document.getElementById('mhKm').value='143500';document.getElementById('mhNext').value='%s';document.getElementById('mhNextKm').value='153500';document.getElementById('mhImp').value='140';document.getElementById('mhNota').value='PRUEBA Aceite y filtros';})()"%H.d(300))
    J("saveMantHecho()");pg.wait_for_timeout(500)
    v3=veh(pg,'v3')
    chk(str(v3.get('maint_km'))=='143500' and str(v3.get('km'))=='143500' and v3.get('maint_date')==H.d(300),'%s · revisión: km del último mantenimiento y km actuales al día, próxima fecha guardada'%modo,[v3.get('maint_km'),v3.get('km'),v3.get('maint_date')])
    e=[x for x in v3.get('finances',[]) if x.get('description')=='PRUEBA Aceite y filtros']
    chk(len(e)==1 and e[0]['category']=='Mantenimiento periódico' and e[0].get('maint',{}).get('nextKm')==153500 and e[0]['maint'].get('km')==143500,'%s · revisión: gasto en el historial de mantenimientos con km y próximo km'%modo,e)
    b1=J("_getBizEntries().filter(e=>e.type==='expense').reduce((s,e)=>s+Number(e.amount||0),0)")
    chk(abs(b1-b0-140)<0.001,'%s · coche propio: el gasto SÍ cuenta en Negocio (+140 €)'%modo,[b0,b1])

    # 3c. Revisión por km desde la alerta, sin gasto, y km menor que el actual (no baja el cuentakilómetros)
    J("(()=>{const v=V.find(x=>x.id==='v4');v.alertSnooze={km:'%s',revision:'%s'};save();})()"%(H.d(7),H.d(7)))
    J("openV('v4');switchTab('info')");pg.wait_for_timeout(300)
    J("openMantHecho('v4','km')");pg.wait_for_timeout(300)
    chk(J("document.getElementById('mhTipo').value")=='revision','%s · «Hecho» en la alerta por km: revisión preseleccionada'%modo)
    n0=len(veh(pg,'v4').get('finances',[]))
    J("(()=>{document.getElementById('mhKm').value='48000';document.getElementById('mhImp').value='';})()")
    J("saveMantHecho()");pg.wait_for_timeout(400)
    v4=veh(pg,'v4')
    chk(str(v4.get('maint_km'))=='48000' and str(v4.get('km'))=='48210','%s · revisión por km sin gasto: km del último mantenimiento = km indicados; el cuentakilómetros no baja'%modo,[v4.get('maint_km'),v4.get('km')])
    chk(len(v4.get('finances',[]))==n0,'%s · sin importe no se crea ningún gasto'%modo)
    chk('alertSnooze' not in v4,'%s · al hacer el mantenimiento se limpian las posposiciones de esa revisión (fecha y km)'%modo,v4.get('alertSnooze'))
    chk(not any(a[0]=='v4' and a[1]=='km' for a in alertas(pg)),'%s · la alerta por km desaparece tras la revisión'%modo)

    # 3d. Seguro
    J("openMantHecho('v3','seguro')");pg.wait_for_timeout(300)
    chk(J("document.getElementById('mhTipo').value")=='seguro' and J("document.getElementById('mhNextKmW').style.display")=='none','%s · seguro: preseleccionado y sin campo de próximos km'%modo)
    J("(()=>{document.getElementById('mhNext').value='%s';document.getElementById('mhImp').value='300';document.getElementById('mhNota').value='PRUEBA Renovación seguro';})()"%H.d(370))
    J("saveMantHecho()");pg.wait_for_timeout(400)
    v3=veh(pg,'v3')
    e=[x for x in v3.get('finances',[]) if x.get('description')=='PRUEBA Renovación seguro']
    chk(v3.get('insurance_date')==H.d(370) and len(e)==1 and e[0]['category']=='Seguro','%s · seguro: próxima fecha y gasto «Seguro»'%modo,[v3.get('insurance_date'),e])
    # importe no válido
    J("openMantHecho('v3','')");pg.wait_for_timeout(300)
    J("window.__AL=[];document.getElementById('mhImp').value='-5';saveMantHecho()");pg.wait_for_timeout(200)
    chk(J("(window.__AL||[]).length")==1 and J("!!document.getElementById('mhImp')"),'%s · importe negativo: aviso y no se guarda'%modo)
    J("closeSheet()");pg.wait_for_timeout(200)

    # ── 4. Bloqueo de varios días ──
    J("openV('v1');switchTab('calendar')");pg.wait_for_timeout(300)
    chk(J("!!document.getElementById('blRangoBtn')"),'%s · calendario del coche: botón «Varios días…»'%modo)
    bb=botones_ok(pg,'#blRangoBtn')
    chk(bb and bb[0][1]>=44,'%s · «Varios días…» ≥ 44 px'%modo,bb)
    pg.locator('#blRangoBtn').scroll_into_view_if_needed();shot(pg,'pr11_calendario_%d'%w)
    pg.locator('#blRangoBtn').click();pg.wait_for_timeout(400)
    chk(sin_desborde(pg),'%s · hoja de bloqueo sin desbordes'%modo)
    shot(pg,'pr11_bloqueo_rango_%d'%w)
    bs=botones_ok(pg,'#SC button')
    chk(all(b[1]>=44 for b in bs if b[0] and b[0]!='Cancelar'),'%s · hoja de bloqueo: botones ≥ 44 px'%modo,bs)
    # rango con alquiler en medio: v1 tiene alquiler de d(6) a d(9)
    J("(()=>{document.getElementById('blDesde').value='%s';document.getElementById('blHasta').value='%s';_blTipo('maintenance');})()"%(H.d(4),H.d(11)))
    J("aplicarBloqueoRango(false)");pg.wait_for_timeout(400)
    cal=veh(pg,'v1').get('calendar') or {}
    libres=[H.d(i) for i in (4,5,10,11)]
    ocup=[H.d(i) for i in (6,7,8,9)]
    chk(all(cal.get(k)=='maintenance' for k in libres),'%s · rango mantenimiento: se marcan todos los días libres del rango'%modo,cal)
    chk(not any(k in cal for k in ocup),'%s · rango con alquiler en medio: los días alquilados no se tocan'%modo,cal)
    tt=J("(document.getElementById('deirosSaveToast')||{}).innerText||''")
    chk('4 días' in tt and '4 días con alquiler' in tt,'%s · aviso claro de los días con alquiler que no se han cambiado'%modo,tt)
    shot(pg,'pr11_bloqueo_aviso_%d'%w)
    # bloqueado
    J("openBloqueoRango()");pg.wait_for_timeout(300)
    J("(()=>{document.getElementById('blDesde').value='%s';document.getElementById('blHasta').value='%s';_blTipo('blocked');})()"%(H.d(20),H.d(22)))
    J("aplicarBloqueoRango(false)");pg.wait_for_timeout(300)
    cal=veh(pg,'v1').get('calendar') or {}
    chk(all(cal.get(H.d(i))=='blocked' for i in (20,21,22)),'%s · rango bloqueado: los 3 días quedan «blocked»'%modo,cal)
    # validaciones
    J("openBloqueoRango()");pg.wait_for_timeout(300)
    J("(()=>{document.getElementById('blDesde').value='%s';document.getElementById('blHasta').value='%s';})()"%(H.d(22),H.d(20)))
    J("aplicarBloqueoRango(false)");pg.wait_for_timeout(200)
    chk('posterior' in J("document.getElementById('blMsg').textContent") and J("document.getElementById('SH').classList.contains('open')"),'%s · fin antes del inicio: aviso y no se cambia nada'%modo)
    J("(()=>{document.getElementById('blDesde').value='%s';document.getElementById('blHasta').value='%s';})()"%(H.d(0),H.d(400)))
    J("aplicarBloqueoRango(false)");pg.wait_for_timeout(200)
    chk('demasiado largo' in J("document.getElementById('blMsg').textContent"),'%s · rango de más de 366 días: aviso'%modo)
    chk((veh(pg,'v1').get('calendar') or {}).get(H.d(30)) is None,'%s · tras los avisos no se ha marcado nada'%modo)
    # desbloquear rango
    J("(()=>{document.getElementById('blDesde').value='%s';document.getElementById('blHasta').value='%s';})()"%(H.d(4),H.d(22)))
    J("aplicarBloqueoRango(true)");pg.wait_for_timeout(300)
    cal=veh(pg,'v1').get('calendar') or {}
    chk(not any(H.d(i) in cal for i in range(4,23)),'%s · «Desbloquear rango»: se liberan todos los días marcados del rango'%modo,cal)
    # un solo día, como siempre
    J("setManSel('blocked')");pg.wait_for_timeout(200)
    k=H.d(25)
    J("toggleDay('%s')"%k);pg.wait_for_timeout(200)
    chk((veh(pg,'v1').get('calendar') or {}).get(k)=='blocked','%s · un solo día: se marca bloqueado como siempre'%modo)
    J("toggleDay('%s')"%k);pg.wait_for_timeout(200)
    chk(k not in (veh(pg,'v1').get('calendar') or {}),'%s · un solo día: se desmarca al volver a tocarlo, como siempre'%modo)
    J("setManSel('maintenance')");pg.wait_for_timeout(200)

    # ── 5. Copia v4 ──
    J("alertSnooze('v2','itv');alertSnooze('v4','seguro')");pg.wait_for_timeout(300)
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    chk(bo.get('version')==4 and J("_validateBackup(_backupObject())")=='','%s · copia v4 con alertas pospuestas: válida'%modo,J("_validateBackup(_backupObject())"))
    sv={v['id']:v.get('alertSnooze') for v in bo['vehicles'] if v.get('alertSnooze')}
    chk(sv=={'v2':{'itv':H.d(7)},'v4':{'seguro':H.d(7)}},'%s · la copia v4 exporta las alertas pospuestas dentro del coche'%modo,sv)
    J("(()=>{V.forEach(v=>delete v.alertSnooze);})()")
    J(IMP,bo);pg.wait_for_timeout(1500)
    sv=J("Object.fromEntries(V.filter(v=>v.alertSnooze).map(v=>[v.id,v.alertSnooze]))")
    chk(sv=={'v2':{'itv':H.d(7)},'v4':{'seguro':H.d(7)}},'%s · importar la copia v4 restaura las alertas pospuestas'%modo,sv)
    chk(not any(a[0]=='v2' and a[1]=='itv' for a in alertas(pg)),'%s · tras importar, la alerta pospuesta sigue oculta'%modo)
    vieja=copy.deepcopy(bo)
    for v in vieja['vehicles']:v.pop('alertSnooze',None)
    chk(J("_validateBackup(%s)"%json.dumps(vieja))=='','%s · copia v4 antigua sin alertSnooze: válida'%modo,J("_validateBackup(%s)"%json.dumps(vieja)))
    J(IMP,vieja);pg.wait_for_timeout(1500)
    chk(J("V.filter(v=>v.alertSnooze).length")==0 and J("V.length")==len(bo['vehicles']),'%s · importar copia antigua: sin posposiciones, coches intactos'%modo)
    malos=[('texto','ayer'),('lista',['2026-11-27']),('clave desconocida',{'ruedas':H.d(7)}),('fecha mala',{'itv':'27/11/2026'}),('fecha inexistente',{'km':'2026-02-30'}),('fecha número',{'seguro':20261127})]
    for nom,val in malos:
        d=copy.deepcopy(bo);d['vehicles'][0]['alertSnooze']=val
        e=J("_validateBackup(%s)"%json.dumps(d))
        chk(bool(e) and 'pospuestas' in e,'%s · copia con alertas pospuestas mal formadas (%s): rechazada'%(modo,nom),e)
    d=copy.deepcopy(bo);d['vehicles'][0]['alertSnooze']=None
    chk(J("_validateBackup(%s)"%json.dumps(d))=='','%s · alertSnooze nulo: válido'%modo)
    # normalización al cargar datos de la nube mal formados
    nr=J("(()=>{const a={id:'x',alertSnooze:{itv:'%s',foo:'%s',km:'mal'}};const b={id:'y',alertSnooze:'x'};const V0=V;V=[a,b];_normalizeState();const r=[a.alertSnooze,b.alertSnooze===undefined];V=V0;return r;})()"%(H.d(3),H.d(3)))
    chk(nr==[{'itv':H.d(3)},True],'%s · al cargar: se quitan claves y fechas no válidas del campo opcional'%modo,nr)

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
