# PR 18 · Protección al usar la app en dos dispositivos (I5 de la auditoría):
#  · escucha en tiempo real de users/{uid}/data/main: si otro dispositivo guarda (rev mayor), sin cambios locales se cargan los datos
#    nuevos y se avisa «Datos actualizados desde otro dispositivo»; con cambios sin guardar sale al momento el aviso de conflicto
#    (Recargar / Descargar copia) sin pisar lo local. Sin falsos avisos por el eco del propio guardado ni con hasPendingWrites.
#  · la escucha se cierra al cerrar sesión y al cambiar de cuenta (sin escuchas duplicadas).
#  · fotos de actas y galería: al subir el índice se mezcla siempre foto a foto con lo que hay en la nube (dos dispositivos no se pisan),
#    el borrado explícito se respeta y un documento que no existe se crea.
# Firebase simulado en memoria con onSnapshot simulado; datos de PRUEBA. Uso: python3 tests/test_dos_dispositivos.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk

SNAP=r"""
window.__SUBS=[];window.__UNSUBS=0;window.__SUBN=0;
Doc.prototype.onSnapshot=function(next,err){const p=this.path,s={p:p,next:next,err:err,on:true};window.__SUBS.push(s);window.__SUBN++;
  setTimeout(()=>{if(s.on){const d=FS[p];try{next({exists:d!==undefined,id:p.split('/').pop(),metadata:{hasPendingWrites:false,fromCache:false},data:()=>clone(d)});}catch(e){window.__SNAPERR=String(e);}}},10);
  return function(){if(s.on){s.on=false;window.__UNSUBS++;}};};
window.__emit=function(p,meta){(window.__SUBS||[]).filter(s=>s.on&&s.p===p).forEach(s=>{const d=FS[p];s.next({exists:d!==undefined,id:p.split('/').pop(),metadata:meta||{hasPendingWrites:false,fromCache:false},data:()=>clone(d)});});};
window.__active=function(p){return (window.__SUBS||[]).filter(s=>s.on&&(!p||s.p===p)).length;};
window.__failSnap=function(p){(window.__SUBS||[]).filter(s=>s.on&&s.p===p).forEach(s=>{s.on=false;if(s.err)s.err(Object.assign(new Error('PRUEBA permiso'),{code:'permission-denied'}));});};
"""
STUB=H.STUB.replace("Doc.prototype.onSnapshot=function(){return()=>{};};","Doc.prototype.onSnapshot=function(){return()=>{};};"+SNAP)
assert '__emit' in STUB
MAIN='users/demo/data/main'
TH='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2wBDAFAEBAAAAAAAAAAAAAAAAAAAAP/aBAEA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2wBDAFAEBAAAAAAAAAAAAAAAAAAAAP/aBAEA/8QAFAABAAIDAAAAAAAAAAAAAAAAAAUEAAcICP/aBAEAAQ=='

def abrir(br,w=1280,h=900):
    errs=[]
    ctx=H.new_context(br,stub=STUB,viewport={'width':w,'height':h},accept_downloads=True)
    ctx.add_init_script(H.init_script(None,'dark',"window.confirm=()=>true;"))
    ctx.add_init_script(H.FAKE)
    pg=ctx.new_page();pg.on('pageerror',lambda e:errs.append(str(e)))
    cons=[];pg.on('console',lambda m:cons.append(m.text) if m.type=='error' else None)
    pg.goto('file://'+H.INDEX);pg.wait_for_timeout(2500);pg.evaluate(H.MT_LOCAL)
    pg.evaluate("window.__toasts=[];new MutationObserver(m=>m.forEach(r=>r.addedNodes.forEach(n=>{if(n.classList&&n.classList.contains('d-toast'))window.__toasts.push(n.textContent)}))).observe(document.body,{childList:true})")
    return ctx,pg,errs,cons

def remoto(pg,nombre,rev_delta=1):
    """Otro dispositivo guarda: cambia el nombre del primer coche y sube rev."""
    pg.evaluate("([n,d])=>{const m=window.__FS['%s'];m.vehicles[0].name=n;m.rev=(Number(m.rev)||0)+d;m.updatedAt=new Date().toISOString();window.__emit('%s');}"%(MAIN,MAIN),[nombre,rev_delta])

def medidas(pg,sel):
    return pg.evaluate("s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {fs:parseFloat(getComputedStyle(e).fontSize),h:r.height,w:r.width,left:r.left,right:r.right,vw:innerWidth,sw:document.documentElement.scrollWidth}}",sel)

def run():
  with H.playwright() as p:
    br=H.launch(p)
    # ── 1. Suscripción al entrar ──
    ctx,pg,errs,cons=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    chk(J("_loadedOK") is True,'La app carga los datos')
    chk(J("__active('%s')"%MAIN)==1,'Al entrar hay una sola escucha de data/main',J("__active()"))
    chk(J("document.getElementById('cloudConflict')") is None and not any('otro dispositivo' in t for t in J("__toasts")),'La foto inicial de la escucha (mismo rev) no avisa de nada',J("__toasts"))
    rev0=J("_loadedRev")
    # ── 2. Guardado propio: sin falsos avisos ──
    J("V[0].name='PRUEBA propio';save()");W(1800)
    chk(J("_dirty") is False and J("__FS['%s'].rev"%MAIN)==rev0+1,'Guardado propio sube y aumenta rev')
    J("__emit('%s')"%MAIN);J("__emit('%s',{hasPendingWrites:true})"%MAIN);W(300)
    chk(not any('otro dispositivo' in t for t in J("__toasts")) and J("document.getElementById('cloudConflict')") is None,'Eco del propio guardado (y hasPendingWrites): ni aviso ni conflicto',J("__toasts"))
    J("(()=>{const m=window.__FS['%s'];window.__emit('%s',{hasPendingWrites:true});})()"%(MAIN,MAIN))
    # hasPendingWrites con rev mayor tampoco avisa
    J("(()=>{const m=window.__FS['%s'];m.rev=m.rev+5;window.__emit('%s',{hasPendingWrites:true});m.rev=m.rev-5;})()"%(MAIN,MAIN));W(300)
    chk(not any('otro dispositivo' in t for t in J("__toasts")),'Snapshot con escrituras pendientes propias: se ignora',J("__toasts"))
    # rev menor o sin rev: nada
    J("(()=>{const m=window.__FS['%s'];const r=m.rev;delete m.rev;window.__emit('%s');m.rev=r;})()"%(MAIN,MAIN));W(300)
    chk(not any('otro dispositivo' in t for t in J("__toasts")) and J("document.getElementById('cloudConflict')") is None,'Documento remoto sin rev: no hay falso aviso')
    # ── 3. Cambio remoto sin cambios locales ──
    J("nav('vehicles')");W(500)
    remoto(pg,'PRUEBA desde el otro movil');W(800)
    chk(J("V[0].name")=='PRUEBA desde el otro movil','Cambio remoto sin cambios locales: se actualiza el estado local',J("V[0].name"))
    chk(J("_loadedRev")==J("__FS['%s'].rev"%MAIN),'… y _rev local queda igual al remoto',[J("_loadedRev"),J("__FS['%s'].rev"%MAIN)])
    chk('PRUEBA desde el otro movil' in J("document.getElementById('PC').textContent"),'… la pantalla visible se refresca')
    chk(any('Datos actualizados desde otro dispositivo' in t for t in J("__toasts")),'… aviso «Datos actualizados desde otro dispositivo»',J("__toasts"))
    chk(J("_dirty") is False,'… sin marcar cambios locales')
    J("V[0].name='PRUEBA tras remoto';save()");W(1800)
    chk(J("_dirty") is False and J("document.getElementById('cloudConflict')") is None and J("__FS['%s'].vehicles[0].name"%MAIN)=='PRUEBA tras remoto','Después de actualizar, guardar funciona sin conflicto falso')
    # campos opcionales de otras PR se normalizan igual que al cargar
    J("(()=>{const m=window.__FS['%s'];m.rateSeasons='PRUEBA mal';m.rev=m.rev+1;window.__emit('%s');})()"%(MAIN,MAIN));W(800)
    chk(J("Array.isArray(RS)"),'Campo opcional con valor raro desde otro dispositivo: se normaliza como en la carga',J("JSON.stringify(RS)"))
    ctx.close()

    # ── 4. Cambio remoto con cambios locales sin guardar ──
    for w,h in ((390,844),(1280,900)):
        ctx,pg,errs,cons=abrir(br,w,h);J=pg.evaluate;W=pg.wait_for_timeout
        J("clearTimeout(_saveTimer);_saveTimer=null;V[0].name='PRUEBA local sin subir';_dirty=true;_dirtySeq++;")
        remoto(pg,'PRUEBA remoto con conflicto');W(600)
        chk(J("!!document.getElementById('cloudConflict')"),'[%d px] Cambio remoto con cambios sin guardar: aviso de conflicto al instante'%w)
        chk(J("V[0].name")=='PRUEBA local sin subir','[%d px] … no se pisan los cambios locales'%w,J("V[0].name"))
        chk(J("__FS['%s'].vehicles[0].name"%MAIN)=='PRUEBA remoto con conflicto','[%d px] … ni se sube nada encima de la nube'%w)
        t=J("(document.getElementById('cloudConflict')||{}).textContent||''")
        chk('Recargar' in t and 'Descargar copia' in t,'[%d px] … con «Recargar» y «Descargar copia»'%w,t)
        remoto(pg,'PRUEBA remoto otra vez');W(300)
        chk(J("document.querySelectorAll('#cloudConflict').length")==1,'[%d px] … el aviso no se repite'%w)
        m1=medidas(pg,'#cfReload');m2=medidas(pg,'#cfDownload');mp=medidas(pg,'#cloudConflict p')
        chk(m1 and m2 and m1['h']>=44 and m2['h']>=44,'[%d px] Botones del conflicto ≥ 44 px'%w,[m1 and m1['h'],m2 and m2['h']])
        chk(mp and mp['fs']>=12 and m1['fs']>=12,'[%d px] Texto del conflicto ≥ 12 px'%w,[mp and mp['fs'],m1 and m1['fs']])
        chk(m1 and m1['sw']<=m1['vw'] and m1['left']>=0 and m2['right']<=m2['vw'],'[%d px] Sin desbordes horizontales'%w,[m1,m2])
        if w==390 or w==1280:
            os.makedirs('/workspace/pr18_work/caps',exist_ok=True);pg.screenshot(path='/workspace/pr18_work/caps/conflicto_%d.png'%w)
        with pg.expect_download() as dl:pg.locator('#cfDownload').click()
        bj=json.load(open(dl.value.path(),encoding='utf-8'))
        chk(bj['vehicles'][0]['name']=='PRUEBA local sin subir','[%d px] «Descargar copia» guarda los cambios locales'%w,bj['vehicles'][0]['name'])
        chk(J("!!document.getElementById('cloudConflict')") and J("V[0].name")=='PRUEBA local sin subir','[%d px] Tras descargar, el aviso sigue y lo local no cambia'%w)
        chk(not errs,'[%d px] Sin errores JS'%w,errs)
        ctx.close()

    # ── 5. Aviso de actualización: diseño ──
    for w,h in ((390,844),(1280,900)):
        ctx,pg,errs,cons=abrir(br,w,h);J=pg.evaluate;W=pg.wait_for_timeout
        remoto(pg,'PRUEBA remoto visible');W(700)
        mt=medidas(pg,'#deirosSaveToast .grow')
        chk(mt and 'Datos actualizados desde otro dispositivo' in J("document.getElementById('deirosSaveToast').textContent"),'[%d px] Aviso de actualización visible'%w)
        chk(mt and mt['fs']>=12 and mt['sw']<=mt['vw'] and mt['left']>=0 and mt['right']<=mt['vw'],'[%d px] Aviso ≥ 12 px y sin desbordes'%w,mt)
        pg.screenshot(path='/workspace/pr18_work/caps/actualizado_%d.png'%w)
        chk(not errs,'[%d px] Sin errores JS'%w,errs)
        ctx.close()

    # ── 6. Cerrar sesión y cambiar de cuenta ──
    ctx,pg,errs,cons=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    chk(J("__active()")==1,'Antes de salir: una escucha')
    J("__AUTHCB(null)");W(400)
    chk(J("__active()")==0 and J("_mainUnsub") is None,'Al cerrar sesión se ejecuta el unsubscribe y no queda ninguna escucha',[J("__active()"),J("__UNSUBS")])
    J("__AUTHCB({uid:'demo'})");W(2500)
    chk(J("__active('%s')"%MAIN)==1,'Al volver a entrar: una sola escucha (sin duplicados)',J("__active()"))
    J("__AUTHCB({uid:'otra'})");W(2500)
    chk(J("__active()")==1 and J("__active('%s')"%MAIN)==0 and J("_mainListenUid")=='otra','Cambio directo a otra cuenta: se cierra la escucha anterior y solo queda la de la nueva',[J("__active()"),J("_mainListenUid")])
    J("__AUTHCB(null)");W(300);J("__AUTHCB({uid:'demo'})");W(2500)
    n0=J("__SUBN");J("__AUTHCB({uid:'demo'})");W(2500)
    chk(J("__active()")==1,'Misma cuenta otra vez: sigue habiendo una sola escucha',J("__active()"))
    remoto(pg,'PRUEBA tras volver');W(700)
    chk(J("V[0].name")=='PRUEBA tras volver','Tras volver a entrar la escucha funciona')
    # error del listener
    J("__failSnap('%s')"%MAIN);W(200)
    chk(not errs,'Error del listener: sin errores JS no capturados',errs)
    J("__AUTHCB(null)");W(300)
    chk(J("__active()")==0,'Salida final: sin escuchas')
    ctx.close()

    # ── 7. Fotos: mezcla foto a foto ──
    fotos(br)
    H.fin()

ADD=r"""async ([bid,fase,tipo,id])=>{const a=await _fxActa(bid,fase);const f={id:id,tipo:tipo,n:_fxPos(tipo),at:new Date().toISOString(),nota:'PRUEBA',kb:1,th:THX};const old=a.fotos.find(x=>x.tipo===tipo);if(old){a.fotos=a.fotos.map(x=>x.id===old.id?f:x);await _fxDropFoto(_fxAid(bid,fase),old.id);}else a.fotos.push(f);await _fxSaveActa(a);return _fxAid(bid,fase);}"""

def fotos(br):
    ctx,pg,errs,cons=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("t=>{window.THX=t}",TH)
    W(3000) # arranque de fotos
    def nube(aid):return J("a=>{const d=window.__FS['users/demo/actas/'+a];return d?(d.fotos||[]).map(f=>f.tipo+':'+f.id).sort():null}",aid)
    def otro(aid,tipo,fid):
        J("([a,t,f,th])=>{const k='users/demo/actas/'+a;const d=window.__FS[k]||{v:1,bid:a.split('__')[0],fase:a.split('__')[1],fotos:[]};d.fotos=(d.fotos|| []).filter(x=>x.tipo!==t).concat([{id:f,tipo:t,at:new Date().toISOString(),nota:'PRUEBA otro',kb:1,th:th}]);window.__FS[k]=d;}",[aid,tipo,fid,TH])
    # online: este dispositivo añade frontal; mientras, el otro sube trasera al acta que aún no existía… primero crear
    aid=J(ADD,['b12','entrega','frontal','PRUEBAa1']);J('_fxFlush()');W(1500)
    chk(nube(aid)==['frontal:PRUEBAa1'],'Acta nueva: se crea en la nube sin error',nube(aid))
    # el otro dispositivo añade la trasera directamente en la nube; este añade lat_der
    otro(aid,'trasera','PRUEBAb1')
    J(ADD,['b12','entrega','lat_der','PRUEBAa2']);J('_fxFlush()');W(1800)
    chk(nube(aid)==['frontal:PRUEBAa1','lat_der:PRUEBAa2','trasera:PRUEBAb1'],'Online: dos dispositivos con fotos distintas conservan ambas',nube(aid))
    # borrado explícito
    J("async a=>{const x=_fx.A[a];const f=x.fotos.find(y=>y.tipo==='frontal');x.fotos=x.fotos.filter(y=>y!==f);await _fxDropFoto(a,f.id);await _fxSaveActa(x);}",aid);J('_fxFlush()');W(1800)
    chk(nube(aid)==['lat_der:PRUEBAa2','trasera:PRUEBAb1'],'Borrado explícito: la foto borrada no resucita y la del otro sigue',nube(aid))
    # offline: cola
    ctx.set_offline(True);W(300)
    J(ADD,['b12','entrega','interior','PRUEBAa3']);W(800)
    otro(aid,'km','PRUEBAb2')
    ctx.set_offline(False);W(3000);J("_fxFlush()");W(2000)
    chk(nube(aid)==['interior:PRUEBAa3','km:PRUEBAb2','lat_der:PRUEBAa2','trasera:PRUEBAb1'],'Tras cola sin conexión: se conservan las fotos de los dos dispositivos',nube(aid))
    # borrado hecho sin conexión
    ctx.set_offline(True);W(300)
    J("async a=>{const x=_fx.A[a];const f=x.fotos.find(y=>y.tipo==='km');x.fotos=x.fotos.filter(y=>y!==f);await _fxDropFoto(a,f.id);await _fxSaveActa(x);}",aid);W(800)
    otro(aid,'combustible','PRUEBAb3')
    ctx.set_offline(False);W(3000);J("_fxFlush()");W(2000)
    chk(nube(aid)==['combustible:PRUEBAb3','interior:PRUEBAa3','lat_der:PRUEBAa2','trasera:PRUEBAb1'],'Borrado sin conexión: se respeta al subir y se conserva lo nuevo del otro',nube(aid))
    # el otro dispositivo borró una foto que este no tocó: no se resucita
    J("a=>{const k='users/demo/actas/'+a;window.__FS[k].fotos=window.__FS[k].fotos.filter(f=>f.tipo!=='trasera');}",aid)
    J("async a=>{const x=_fx.A[a];await _fxLoad(x.bid,x.fase,1);}",aid) # refrescar copia local desde la nube
    # local copy may still have trasera if loaded from cache; force local known state = cloud
    J("async a=>{const x=JSON.parse(JSON.stringify(window.__FS['users/demo/actas/'+a]));delete x.subida;_fx.A[a]=x;await _fxPut('acta',x,_uid+'|'+a);}",aid)
    J("async a=>{const x=_fx.A[a];x.nota='PRUEBA nota';await _fxSaveActa(x);}",aid);J('_fxFlush()');W(1800)
    chk('trasera:PRUEBAb1' not in (nube(aid) or []),'Foto borrada por el otro dispositivo: no se resucita al guardar aquí',nube(aid))
    # galería
    def gal():return J("(()=>{const d=window.__FS['users/demo/vehiculos/v1'];return d?(d.fotos||[]).map(f=>f.pos+':'+f.id).sort():null})()")
    def gadd(pos,fid):
        J("async ([pos,fid,th])=>{const g=await _gxDoc('v1');g.fotos=g.fotos.filter(f=>f.pos!==pos).concat([{id:fid,pos:pos,at:new Date().toISOString(),kb:1,th:th}]);await _gxSave(g);}",[pos,fid,TH])
    def gotro(pos,fid):
        J("([pos,fid,th])=>{const k='users/demo/vehiculos/v1';const d=window.__FS[k]||{v:1,vid:'v1',kb:0,fotos:[]};d.fotos=(d.fotos||[]).filter(f=>f.pos!==pos).concat([{id:fid,pos:pos,at:new Date().toISOString(),kb:1,th:th}]);window.__FS[k]=d;}",[pos,fid,TH])
    gadd(1,'PRUEBAg1');J('_fxFlush()');W(1800)
    chk(gal()==['1:PRUEBAg1'],'Galería nueva: se crea en la nube',gal())
    gotro(2,'PRUEBAg2')
    gadd(3,'PRUEBAg3');J('_fxFlush()');W(1800)
    chk(gal()==['1:PRUEBAg1','2:PRUEBAg2','3:PRUEBAg3'],'Galería online: fotos de dos dispositivos en huecos distintos se conservan',gal())
    ctx.set_offline(True);W(300)
    gadd(4,'PRUEBAg4');W(800)
    gotro(5,'PRUEBAg5')
    ctx.set_offline(False);W(3000);J("_fxFlush()");W(2000)
    chk(gal()==['1:PRUEBAg1','2:PRUEBAg2','3:PRUEBAg3','4:PRUEBAg4','5:PRUEBAg5'],'Galería tras cola sin conexión: se conservan ambas',gal())
    J("async ()=>{const g=_fx.A['veh:v1'];const f=g.fotos.find(x=>x.pos===4);g.fotos=g.fotos.filter(x=>x!==f);await _fxDropFoto('veh:v1',f.id);await _gxSave(g);}");J('_fxFlush()');W(1800)
    chk(gal()==['1:PRUEBAg1','2:PRUEBAg2','3:PRUEBAg3','5:PRUEBAg5'],'Galería: el borrado explícito se respeta',gal())
    m=J("JSON.stringify(window.__FS['%s'])"%MAIN)
    chk('PRUEBAg' not in m and 'data:image' not in J("JSON.stringify((window.__FS['%s'].vehicles||[]).map(v=>v.bookings))"%MAIN),'data/main sin fotos ni cambios de formato')
    chk(not errs,'Fotos: sin errores JS',errs)
    ctx.close()

if __name__=='__main__':run()
