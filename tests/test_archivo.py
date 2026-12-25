# A5b · Archivado del historial antiguo de data/main en users/{uid}/data/archive_YYYY (#189). Datos de PRUEBA, Firebase simulado.
# Comprueba: qué se elige (12 meses; meses antiguos si hace falta sitio; nunca los últimos 6), una sola transacción
# (archivo + main recortado), que si falla no se recorta nada, recarga con los mismos importes, copia v4 igual,
# editar/reabrir/borrar lo archivado, importación completa, error al cargar el archivo, copia local sin conexión,
# cambio de cuenta y la pantalla (390 y 1280 px, claro y oscuro).
import json,copy
import harness as H

def datos():
    D=H.datos()
    v1=D['vehicles'][0];v2=D['vehicles'][1]
    v1.setdefault('finances',[]);v2.setdefault('finances',[])
    # >12 meses, cerrados: se archivan (año 2025)
    v1['bookings']+= [H._bk(901,-470,-466,'PRUEBA Antiguo Uno',300,returned=True),H._bk(902,-430,-428,'PRUEBA Cancelado',0,cancelled=True)]
    v1['finances']+=[{'id':'pf901','type':'income','amount':300,'date':H.d(-466),'category':'Alquiler','desc':'PRUEBA cobro antiguo','bookingId':'b901'},
                     {'id':'pf903','type':'expense','amount':45,'date':H.d(-500),'category':'Lavado','desc':'PRUEBA gasto antiguo suelto'}]
    # >12 meses pero sin cerrar: NO se archiva
    v2['bookings']+= [H._bk(904,-480,-478,'PRUEBA Sin devolver',80)]
    v2['finances']+=[{'id':'pf913','type':'expense','amount':120,'date':H.d(-441),'category':'Taller','desc':'PRUEBA taller viejo'}]
    # entre 12 y 6 meses, cerrado (año 2026): solo si hace falta sitio
    v2['bookings']+= [H._bk(905,-260,-255,'PRUEBA Medio',200,returned=True)]
    # últimos 6 meses, cerrado: nunca
    v2['bookings']+= [H._bk(906,-100,-98,'PRUEBA Reciente',150,returned=True)]
    D['bizFinances']=(D.get('bizFinances') or [])+[{'id':'pbf1','type':'expense','amount':99,'date':H.d(-420),'category':'Gestoría','desc':'PRUEBA gestoría antigua'}]
    D['quotes']=(D.get('quotes') or [])+[{'id':'pq1','status':'rechazado','clientName':'PRUEBA Presupuesto viejo','startDate':H.d(-450),'endDate':H.d(-448),'createdAt':H.d(-460),'amount':100},
                                         {'id':'pq2','status':'pendiente','clientName':'PRUEBA Presupuesto pendiente','startDate':H.d(20),'endDate':H.d(22),'createdAt':H.d(-460),'amount':100}]
    return D

MAIN='users/demo/data/main'
FAILTX=r"""(()=>{const o=db.runTransaction.bind(db);window.__txOrig=o;db.runTransaction=async()=>{throw Object.assign(new Error('PRUEBA fallo'),{code:'unavailable'});};})()"""
OKTX="void(db.runTransaction=window.__txOrig)"
CANON=r"""(()=>{const b=_backupObject();const s=a=>(a||[]).slice().sort((x,y)=>String(x.id).localeCompare(String(y.id)));
  return JSON.stringify({v:s(b.vehicles).map(v=>Object.assign({},v,{bookings:s(v.bookings),finances:s(v.finances)})),bf:s(b.bizFinances),q:s(b.quotes),keys:Object.keys(b).sort(),ver:b.version});})()"""
IDS=r"""(p=>{const d=__FS[p]||{};const o={b:[],f:[],bf:[],q:[]};(d.vehicles||[]).forEach(v=>{(v.bookings||[]).forEach(x=>o.b.push(x.id));(v.finances||[]).forEach(x=>o.f.push(x.id));});(d.bizFinances||[]).forEach(x=>o.bf.push(x.id));(d.quotes||[]).forEach(x=>o.q.push(x.id));for(const k in o)o[k].sort();return o;})"""
def settle(pg,ms=1500):pg.wait_for_timeout(ms)

with H.playwright() as p:
    br=H.launch(p)
    D=datos();keys0=sorted(D.keys())
    ctx,pg=H.open_app(br,data=D)
    J=lambda js,a=None:pg.evaluate(js,a)
    H.chk(J("_archState")=='ok' and J("_archCount()")==0,'Sin archivo: estado ok y nada archivado')
    c=J("(()=>{const c=_archCandidates();return {n:c.sel.length,ids:c.sel.flatMap(i=>i.ids.map(p=>p[1])).sort(),years:c.years,b:c.before,a:c.after};})()")
    H.chk(c['ids']==sorted(['b901','b902','pf901','pf903','pf913','pbf1','pq1']),'Candidatos: cerrados >12 meses + sus movimientos, sueltos, negocio y presupuesto no pendiente',c['ids'])
    H.chk(list(c['years'].keys())==['2025'],'Todo cae en 2025',c['years'])
    H.chk(J("_archCount()")==0,'Calcular candidatos no deja nada marcado')
    # Fase 2: si main sigue grande, meses enteros antiguos, nunca los últimos 6 meses
    c2=J("(()=>{const o=_archMainBytes;window._archMainBytes=()=>_archCount()>=8?100*1024:700*1024;try{const c=_archCandidates();return c.sel.flatMap(i=>i.ids.map(p=>p[1])).sort();}finally{window._archMainBytes=o;}})()")
    H.chk('b905' in c2 and 'b906' not in c2 and 'b904' not in c2,'Si hace falta sitio entra el mes cerrado más antiguo (b905); nunca los últimos 6 meses ni lo no cerrado',c2)
    c3=J("(()=>{const o=_archMainBytes;window._archMainBytes=()=>900*1024;try{return _archCandidates().sel.flatMap(i=>i.ids.map(p=>p[1]));}finally{window._archMainBytes=o;}})()")
    H.chk('b906' not in c3 and 'b904' not in c3,'Aunque no baste, nunca los últimos 6 meses',c3)
    money0=J(H.MONEY);canon0=J(CANON)
    # El aviso de 800 KB no archiva nada solo
    J("(()=>{const o=_jsonBytes;window._jsonBytes=x=>(x&&x.vehicles&&x.rev!==undefined)?820*1024:o(x);window.__jb=o;_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true});})()")
    settle(pg,500)
    t=J("[...document.querySelectorAll('.d-toast')].map(e=>e.innerText).join('|')")
    H.chk('Revisar historial' in t,'Aviso de 800 KB con botón «Revisar historial»',t)
    J("window._jsonBytes=window.__jb;document.querySelectorAll('.d-toast').forEach(e=>e.remove())")
    H.chk(J("_archCount()")==0 and not any(k.startswith('users/demo/data/archive_') for k in J("Object.keys(__FS)")),'El aviso no archiva nada')
    # Fallo: no se recorta main ni se escribe archivo
    main0=J("JSON.stringify(__FS['%s'].vehicles)"%MAIN)
    J(FAILTX);r=J("_archRun()");settle(pg,300)
    H.chk(r is False,'Con fallo de guardado _archRun devuelve false')
    H.chk(J("JSON.stringify(__FS['%s'].vehicles)"%MAIN)==main0 and not any(k.startswith('users/demo/data/archive_') for k in J("Object.keys(__FS)")),'Si falla: main intacto y sin archive_YYYY')
    H.chk(J("_archCount()")==0,'Si falla: en memoria se deshace el marcado')
    t=J("[...document.querySelectorAll('.d-toast')].map(e=>e.innerText).join('|')")
    H.chk('No se ha archivado nada' in t,'Aviso honesto del fallo',t)
    pend=J("(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('deiros_pend_v1_'));return k?JSON.parse(localStorage.getItem(k)):null})()")
    H.chk(pend is None or not pend.get('arch'),'La copia local tras el fallo no lleva archivo a medias')
    J(OKTX);J("_saveTimer&&clearTimeout(_saveTimer);_saveTimer=null;_saveFailed=false;_dirty=true;_dirtySeq++;");J("_saveToCloud({skipDropCheck:true})");settle(pg,800)
    # Archivar de verdad
    J("(()=>{window.__FSOPS=[];window.__ntx=0;const o=db.runTransaction.bind(db);db.runTransaction=f=>{__ntx++;return o(f);};})()")
    r=J("_archRun()");settle(pg,300)
    H.chk(r is True,'Archivar funciona')
    H.chk(J("__ntx")==1,'Una sola transacción',J("__ntx"))
    ops=J("__FSOPS")
    H.chk('users/demo/data/archive_2025' in ops and MAIN in ops and ops.index('users/demo/data/archive_2025')<ops.index(MAIN),'Archivo escrito antes que main en la misma transacción',ops)
    a=J(IDS+"('users/demo/data/archive_2025')");m=J(IDS+"('%s')"%MAIN)
    H.chk(a['b']==['b901','b902'] and a['f']==['pf901','pf903','pf913'] and a['bf']==['pbf1'] and a['q']==['pq1'],'archive_2025 tiene lo esperado',a)
    H.chk(not set(a['b'])&set(m['b']) and not set(a['f'])&set(m['f']) and 'pbf1' not in m['bf'] and 'pq1' not in m['q'],'main ya no lo tiene',m)
    H.chk('b904' in m['b'] and 'b905' in m['b'] and 'b906' in m['b'] and 'pq2' in m['q'],'main conserva lo no archivable')
    mk=set(J("Object.keys(__FS['%s'])"%MAIN));H.chk(mk=={'vehicles','bizFinances','owners','clients','recurring','quotes','settings','fines','ownerClosings','rateSeasons','rev','updatedAt'}|(mk&set(keys0)),'data/main: mismas claves de siempre',sorted(mk))
    ad=J("__FS['users/demo/data/archive_2025']");H.chk(set(ad.keys())=={'year','vehicles','bizFinances','quotes','archivedAt'} and ad['year']==2025,'archive_2025: formato {year,vehicles,bizFinances,quotes,archivedAt}',sorted(ad.keys()))
    H.chk(J(H.MONEY)==money0,'Mismos importes en memoria tras archivar')
    H.chk(J(CANON)==canon0,'Copia v4 igual (con lo archivado dentro, mismas claves y version 4)')
    H.chk(J("_archRun()") is False,'Repetir: no hay nada más que archivar')
    # Recarga: se mezcla y salen los mismos importes
    J("_loadFromCloud()");settle(pg,800)
    H.chk(J("_archCount()")==7,'Al recargar se reconoce lo archivado',J("_archCount()"))
    H.chk(J(H.MONEY)==money0,'Tras recargar: informes y liquidaciones con los mismos importes')
    H.chk(J(CANON)==canon0,'Tras recargar: copia v4 igual')
    H.chk(J("Object.keys(_archDirty()).length")==0,'Tras recargar no hay nada que reescribir')
    # Editar lo archivado: se reescribe su año, main no recibe el alquiler
    J("(()=>{const b=V[0].bookings.find(x=>x.id==='b901');b.clientName='PRUEBA Editado';_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true});})()");settle(pg,800)
    H.chk(any(b['clientName']=='PRUEBA Editado' for v in J("__FS['users/demo/data/archive_2025'].vehicles") for b in v['bookings']),'Editar lo archivado se guarda en su archive_YYYY')
    H.chk('b901' not in J(IDS+"('%s')"%MAIN)['b'],'…y no vuelve a main')
    # Reabrir: vuelve a main con su movimiento
    J("(()=>{const b=V[0].bookings.find(x=>x.id==='b901');b.returned=false;_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true});})()");settle(pg,800)
    m=J(IDS+"('%s')"%MAIN);a=J(IDS+"('users/demo/data/archive_2025')")
    H.chk('b901' in m['b'] and 'pf901' in m['f'] and 'b901' not in a['b'] and 'pf901' not in a['f'],'Reabrir un alquiler archivado lo devuelve a main con su cobro',(m['b'],a['b']))
    # Borrar lo archivado: desaparece del archivo
    J("(()=>{QT=QT.filter(q=>q.id!=='pq1');_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true});})()");settle(pg,800)
    H.chk('pq1' not in J(IDS+"('users/demo/data/archive_2025')")['q'] and 'pq1' not in J(IDS+"('%s')"%MAIN)['q'],'Borrar un presupuesto archivado lo quita del archivo')
    # Exportación: v4 con lo archivado (b902 sigue archivado)
    bo=J("_backupObject()");H.chk(bo.get('version')==4 and any(b['id']=='b902' for v in bo['vehicles'] for b in v.get('bookings',[])),'La copia v4 incluye lo archivado')
    ctx.close()

    # ── F1 (QA #191): el archivado vence por tiempo, llega tarde a la nube y luego se borra pq1, b902 y pf913: ni duplicados ni resucitados
    LATE=r"""(()=>{const o=db.runTransaction.bind(db);window.__late=[];window.__lateOn=true;db.runTransaction=async fn=>{if(!window.__lateOn)return o(fn);window.__lateOn=false;const ops=[];const tx={get:r=>r.get(),set:(r,d,op)=>{ops.push([r,JSON.parse(JSON.stringify(d)),op]);return tx;}};await fn(tx);window.__late.push(async()=>{for(const [r,d,op] of ops)await r.set(d,op);});return new Promise(()=>{});};})()"""
    def dupes(pg):
        a=pg.evaluate(IDS+"('%s')"%MAIN);b=pg.evaluate(IDS+"('users/demo/data/archive_2025')")
        return sorted(set(a['b']+a['f']+a['bf']+a['q'])&set(b['b']+b['f']+b['bf']+b['q']))
    ctx,pg=H.open_app(br,data=datos());J=lambda js,a=None:pg.evaluate(js,a)
    J(LATE);J("window.__arr='pend';_archRun().then(r=>window.__arr=r)");pg.wait_for_timeout(500);pg.clock.fast_forward(16000)
    for i in range(20):
        pg.wait_for_timeout(300)
        if J("window.__arr")!='pend':break
    H.chk(J("window.__arr") is False,'F1: el archivado colgado dice que no ha archivado')
    pg.clock.fast_forward(6000);pg.wait_for_timeout(800) # reintento automático (main completo)
    J("Promise.all(window.__late.map(f=>f()))");pg.wait_for_timeout(500) # llega tarde: archive_2025 lleno y main recortado
    H.chk(len(J(IDS+"('users/demo/data/archive_2025')")['b'])>0,'F1: la escritura tardía ha llegado a la nube (caso de QA)')
    J("(()=>{QT=QT.filter(q=>q.id!=='pq1');V[0].bookings=V[0].bookings.filter(b=>b.id!=='b902');V[1].finances=V[1].finances.filter(f=>f.id!=='pf913');_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true});})()");settle(pg,800)
    H.chk(not dupes(pg),'F1: el siguiente guardado reconcilia: ningún id en main y en archive_2025 a la vez',dupes(pg))
    fs=J("JSON.parse(JSON.stringify(__FS))");ctx.close()
    m=fs.pop(MAIN);ctx,pg=H.open_app(br,data=m,actas=fs);J=lambda js,a=None:pg.evaluate(js,a)
    back=J("({pq1:QT.some(q=>q.id==='pq1'),b902:V[0].bookings.some(b=>b.id==='b902'),pf913:V[1].finances.some(f=>f.id==='pf913')})")
    H.chk(not any(back.values()),'F1: tras recargar en otro dispositivo lo borrado no reaparece',back)
    ctx.close()
    # Defensa: id en main y en archivo al cargar → gana main; el siguiente guardado lo quita del archivo; borrarlo lo quita de los dos
    D3=datos();b1=copy.deepcopy(D3['vehicles'][0]['bookings'][0])
    ar={'users/demo/data/archive_2025':{'year':2025,'vehicles':[{'id':'v1','name':'x','plate':'x','bookings':[b1],'finances':[]}],'bizFinances':[],'quotes':[]}}
    ctx,pg=H.open_app(br,data=D3,actas=ar);J=lambda js,a=None:pg.evaluate(js,a)
    J("(()=>{_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true});})()");settle(pg,800)
    H.chk(b1['id'] not in J(IDS+"('users/demo/data/archive_2025')")['b'] and b1['id'] in J(IDS+"('%s')"%MAIN)['b'],'Duplicado al cargar: se queda en main y sale del archivo al guardar')
    ctx.close()

    # ── F2 (QA #191): main ≥ 1000 KB con un cambio pendiente → se puede archivar, el cambio sube y main baja de 1 MB
    D4=datos()
    for i in range(13):
        b=H._bk('bx%d'%i,-500-i,-499-i,'PRUEBA Relleno %d'%i,10,returned=True);b['id']='bx%d'%i;b['notes']='x'*(80*1024);D4['vehicles'][0]['bookings'].append(b)
    ctx,pg=H.open_app(br,data=D4);J=lambda js,a=None:pg.evaluate(js,a)
    J("V[2].notes='PRUEBA cambio pendiente';_dirty=true;_dirtySeq++;_saveToCloud({skipDropCheck:true})");settle(pg,800)
    H.chk(J("__FS['%s'].vehicles[2].notes"%MAIN)!='PRUEBA cambio pendiente' and J("_dirty"),'F2: con más de 1 MB el guardado queda bloqueado')
    H.chk(J("_archBlockWhy()")=='','F2: aun así se puede archivar',J("_archBlockWhy()"))
    r=J("_archRun()");settle(pg,400)
    H.chk(r is True,'F2: archivar funciona con el cambio pendiente')
    H.chk(J("__FS['%s'].vehicles[2].notes"%MAIN)=='PRUEBA cambio pendiente' and not J("_dirty"),'F2: el cambio pendiente sube en la misma transacción')
    kb=J("Math.round(JSON.stringify(__FS['%s']).length/1024)"%MAIN);ka=J("Math.round(JSON.stringify(__FS['users/demo/data/archive_2025']).length/1024)")
    H.chk(kb<1000 and ka<1000,'F2: main baja de 1 MB y el año archivado no pasa de 1 MB',(kb,ka))
    ctx.close()

    # ── F3 (QA #191): importar una copia sin lo archivado (versión sin archivado) conserva el archivo y avisa; con archivado, lo sustituye
    ctx,pg=H.open_app(br,data=datos());J=lambda js,a=None:pg.evaluate(js,a)
    J("_archRun()");settle(pg,400)
    a0=J(IDS+"('users/demo/data/archive_2025')")
    old=J("JSON.parse(JSON.stringify(Object.assign(_backupObject(),_cloudPayload(1))))") # como la de un móvil sin actualizar: solo lo de main
    for k in ('rev','updatedAt'):old.pop(k,None)
    old['vehicles'][2]['notes']='PRUEBA importada'
    IMP=r"""o=>{window.alert=()=>{};window.confirm=()=>true;window._downloadBackup=()=>{};const f=new File([JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""
    J(IMP,old);settle(pg,2000)
    H.chk(J(IDS+"('users/demo/data/archive_2025')")==a0,'F3: copia sin archivado → archive_2025 se conserva',J(IDS+"('users/demo/data/archive_2025')"))
    H.chk(J("__FS['%s'].vehicles[2].notes"%MAIN)=='PRUEBA importada' and not dupes(pg),'F3: lo demás de la copia se importa, sin duplicados')
    H.chk('no trae el historial archivado' in J("document.body.innerText"),'F3: se avisa de que se conserva el archivo')
    H.chk(J("_archCount()")==7,'F3: lo archivado sigue en memoria',J("_archCount()"))
    full=J("_backupObject()");full['quotes']=[q for q in full['quotes'] if q['id']!='pq1']
    J(IMP,full);settle(pg,2000)
    a1=J(IDS+"('users/demo/data/archive_2025')");m1=J(IDS+"('%s')"%MAIN)
    H.chk('pq1' not in a1['q'] and 'pq1' not in m1['q'] and 'b901' in m1['b'] and not dupes(pg),'F3: copia con archivado → la sustituye (pq1 desaparece; lo demás vuelve a main sin duplicados)',(a1,m1['q']))
    ctx.close()
    # Recarga con id repetido en main y archivo: gana main; coche que ya no existe se conserva
    D2=datos();ar={'users/demo/data/archive_2025':{'year':2025,'vehicles':[{'id':'v1','name':'x','plate':'x','bookings':[dict(D2['vehicles'][0]['bookings'][0],clientName='PRUEBA duplicado')],'finances':[]},{'id':'vZZ','name':'PRUEBA borrado','plate':'0000ZZZ','bookings':[{'id':'bZZ','endDate':'2025-01-01','returned':True}],'finances':[]}],'bizFinances':[],'quotes':[]}}
    ctx,pg=H.open_app(br,data=D2,actas=ar);J=lambda js,a=None:pg.evaluate(js,a)
    H.chk(J("V[0].bookings.filter(b=>b.id===%s).length"%json.dumps(D2['vehicles'][0]['bookings'][0]['id']))==1 and J("V[0].bookings[0].clientName")!='PRUEBA duplicado','Id repetido: se queda el de main')
    J("(()=>{_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true});})()");settle(pg,800)
    H.chk(any(v['id']=='vZZ' for v in J("__FS['users/demo/data/archive_2025'].vehicles")),'Archivo de un coche que ya no está en main: se conserva')
    # Importación completa: vacía los años archivados en la misma transacción
    J("(()=>{const b=_backupObject();_ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()};_archOrph={};_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true,force:true});})()");settle(pg,800)
    ad=J("__FS['users/demo/data/archive_2025']");H.chk(ad['vehicles']==[] and ad['bizFinances']==[] and ad['quotes']==[],'Tras sustituirlo todo, el año archivado queda vacío')
    ctx.close()

    # Error al cargar el archivo: aviso, no se escribe archivo, no se puede archivar, export pide confirmación
    BAD=r"""(()=>{const oc=db.collection.bind(db);db.collection=n=>{const c=oc(n);const od=c.doc.bind(c);c.doc=id=>{const d=od(id);const occ=d.collection.bind(d);d.collection=m=>{const x=occ(m);x.get=async()=>{throw Object.assign(new Error('PRUEBA'),{code:'unavailable'});};return x;};return d;};return c;};})()"""
    ctx,pg=H.open_app(br,data=datos(),actas={'users/demo/data/archive_2025':{'year':2025,'vehicles':[],'bizFinances':[],'quotes':[]}});J=lambda js,a=None:pg.evaluate(js,a)
    J(BAD);J("_loadFromCloud()");settle(pg,600)
    H.chk(J("_archState")=='error','Si no se puede leer el archivo: estado de error',J("_archState"))
    t=J("document.body.innerText")
    H.chk('No se ha podido cargar el historial archivado' in t,'Aviso de que los informes pueden salir incompletos')
    J("(()=>{_dirty=true;_dirtySeq++;return _saveToCloud({skipDropCheck:true});})()");settle(pg,800)
    H.chk(J("Object.keys(_archDirty()).length")==0 and J("__FS['users/demo/data/archive_2025'].vehicles")==[],'Con error no se escribe ningún archivo')
    H.chk(J("_archRun()") is False,'Con error no se puede archivar')
    J("window.__cf=[];window.confirm=m=>{__cf.push(m);return false;};exportData()");H.chk(len(J("__cf"))==1,'Exportar sin archivo cargado pide confirmación')
    ctx.close()

    # Sin conexión: la copia local lleva el archivo pendiente; al volver, sube
    ctx,pg=H.open_app(br,data=datos());J=lambda js,a=None:pg.evaluate(js,a)
    J("(()=>{const c=_archCandidates();_archTag(c.sel);_pendWrite();})()")
    pend=J("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('deiros_pend_v1_demo'))))")
    H.chk(pend and '2025' in (pend.get('arch') or {}),'La copia local incluye los años de archivo sin subir')
    H.chk(not any(b['id']=='b901' for v in pend['payload']['vehicles'] for b in v.get('bookings',[])),'…y su payload es main recortado (formato de siempre)')
    dl=J("(()=>{let o=null;const s=window._downloadBackup;window._downloadBackup=x=>{o=x;};_pendCur=_pendRead();_pendDownload();window._downloadBackup=s;return o;})()")
    H.chk(any(b['id']=='b901' for v in dl['vehicles'] for b in v.get('bookings',[])),'Descargar la copia local recoloca lo archivado (importable)')
    # Cambio de cuenta: no queda nada del archivo
    J("_saveReset()");H.chk(J("_archCount()")==0 and J("Object.keys(_archSaved).length")==0,'Al cambiar de sesión no queda nada del archivo')
    ctx.close()

    # Pantalla: copia de seguridad y hoja de archivar (390/1280, oscuro/claro)
    for theme in ('dark','light'):
        for w in (390,1280):
            ctx,pg=H.open_app(br,data=datos(),theme=theme,viewport={'width':w,'height':844});J=lambda js,a=None:pg.evaluate(js,a)
            J("openBackup()");pg.wait_for_timeout(400)
            t=J("document.getElementById('SH').innerText")
            H.chk('Nada archivado todavía' in t and 'Archivar historial' in t,'[%s %d] Copia de seguridad: estado del archivo y botón'%(theme,w))
            J("openArchiveSheet()");pg.wait_for_timeout(400)
            t=J("document.getElementById('SH').innerText")
            H.chk('2025' in t and 'se sigue viendo en informes' in t and 'Descargar copia antes' in t and 'Cancelar' in t,'[%s %d] Hoja de archivar con resumen y opciones'%(theme,w))
            ov=J("(()=>{const W=document.documentElement.clientWidth;return [...document.querySelectorAll('#SH .ar-n,#SH button')].every(e=>e.getBoundingClientRect().right<=W+1)})()")
            H.chk(ov,'[%s %d] Nada se sale por la derecha'%(theme,w))
            if H.CAPTURAS:pg.screenshot(path='%s/archivo_%s_%d.png'%(H.CAPTURAS,theme,w))
            J("document.getElementById('arGo').click()");pg.wait_for_timeout(1200)
            J("openBackup()");pg.wait_for_timeout(300)
            t=J("document.getElementById('SH').innerText")
            H.chk('2025:' in t.replace('\n',' ') or '2025' in t,'[%s %d] Tras archivar se ve el año archivado'%(theme,w))
            if H.CAPTURAS:pg.screenshot(path='%s/archivo_hecho_%s_%d.png'%(H.CAPTURAS,theme,w))
            ctx.close()
    br.close()
H.fin()
