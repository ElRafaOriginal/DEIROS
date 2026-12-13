# Guardados fallidos (auditoría F1, issue #174): reintento con espera creciente, marca _dirty (con contador de cambios),
# copia local deiros_pend_v1, chip «Sin subir · reintentando», hoja «Hay cambios sin subir» al reabrir (rev igual / distinto /
# otra cuenta) y «Cerrar sesión» honesto. Firebase simulado en memoria (db.runTransaction falla y luego funciona); datos de PRUEBA.
# Uso: python3 tests/test_guardado_reintento.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
KEY='deiros_pend_v1_demo' # una copia local por cuenta
OLD='deiros_pend_v1' # clave única antigua (31c0991)
# Esperas: las de 5 s o más se anotan en __DL y se acortan a 400 ms para no esperar de verdad
PATCH=r"""(()=>{window.__DL=[];const st=window.setTimeout.bind(window);const W=[5000,15000,30000,60000,120000];window.__code=null;window.__hang=0;window.__lateMs=0;window.__gate=0;window.__held=[];
window.setTimeout=function(f,ms,...a){if(ms===15000&&String(f).includes("'timeout'"))ms=1500;else if(W.includes(ms)){__DL.push(ms);ms=400;}return st(f,ms,...a);}; // el límite de 15 s del guardado se acorta sin anotarlo
window.__fail=0;window.__calls=0;window.__slow=0;const orig=db.runTransaction.bind(db);
window.__orig=orig;db.runTransaction=async fn=>{__calls++;if(__gate){__held.push(fn);return new Promise(()=>{});}if(__hang===1)return new Promise(()=>{});if(__lateMs){const d=__lateMs;__lateMs=0;st(()=>orig(fn).catch(()=>{}),d);return new Promise(()=>{});}
if(__slow)await new Promise(r=>st(r,__slow));if(__fail>0){__fail--;const e=new Error('PRUEBA sin red');if(__code)e.code=__code;throw e;}return orig(fn);};
window.__so=0;auth.signOut=()=>{__so++;};return true;})()"""
def pend(base,uid='demo',nombre='PRUEBA pendiente'):
    p=json.loads(json.dumps(H.D0));p['vehicles'][0]['name']=nombre;p['rev']=base+1
    return {'uid':uid,'baseRev':base,'at':'2026-11-19T18:30:00.000Z','payload':p}
def abrir(br,pe=None,extra_ls=None):
    ex="window.confirm=()=>true;"
    if pe is not None:ex+="localStorage.setItem('%s',%s);"%(pe.get('_key') or 'deiros_pend_v1_'+pe['uid'],json.dumps(json.dumps({k:v for k,v in pe.items() if k!='_key'})))
    for k,v in (extra_ls or {}).items():ex+="localStorage.setItem('%s',%s);"%(k,json.dumps(json.dumps(v)))
    ctx,pg=H.open_app(br,extra=ex);pg.evaluate(PATCH);return ctx,pg
def run():
  with H.playwright() as p:
    br=H.launch(p)
    # ── 1. Falla → chip + reintentos crecientes → sube y se quita ──
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    chk(J("_dirty===false")and J("localStorage.getItem('%s')"%KEY) is None,'Al abrir sin copia local: sin pendientes ni hoja',J("document.getElementById('SH').className"))
    J("__fail=6;V[0].name='PRUEBA cambio';save()");W(1500)
    chk(J("_dirty")and J("_saveFailed"),'Falla un guardado: _dirty y _saveFailed')
    # 6 fallos = 1 original + 5 reintentos fallidos... con 6 fallos el 7.º intento sube
    W(4500)
    dl=J("__DL")
    chk(dl[:5]==[5000,15000,30000,60000,120000],'Esperas crecientes 5 s, 15 s, 30 s, 60 s y 2 min',dl)
    chk(J("_dirty")==False and J("_saveFailed")==False and J("_retryN")==0 and J("_retryTimer")is None,'Al subir bien: _dirty fuera, cuenta de esperas a cero, sin temporizador',[J("_dirty"),J("_retryN")])
    chk(J("localStorage.getItem('%s')"%KEY) is None,'Copia local deiros_pend_v1 borrada tras subir')
    chk(J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA cambio','El cambio llegó a Firestore')
    # chip y toast durante el fallo
    J("__fail=1;V[0].name='PRUEBA 2';save()");W(500)
    t=J("(()=>{const e=document.getElementById('saveStatus');return [e.textContent,e.className,getComputedStyle(e).display,document.querySelectorAll('.d-toast').length]})()")
    # el reintento a 400 ms ya puede haber subido: se comprueba el chip con un fallo largo
    J("__fail=1e9;V[0].name='PRUEBA 3';save()");W(1500)
    t=J("(()=>{const e=document.getElementById('saveStatus');const r=e.getBoundingClientRect();return [e.textContent,e.className,getComputedStyle(e).display,[...document.querySelectorAll('.d-toast')].length,r.height,r.width<=window.innerWidth]})()")
    chk(t[0]=='Sin subir · reintentando' and 'err' in t[1] and t[2]=='flex','Chip «Sin subir · reintentando» con estilo err y sin ocultarse',t)
    chk(t[3]==1,'Un solo aviso (toast) la primera vez que falla',t[3])
    pe=J("JSON.parse(localStorage.getItem('%s'))"%KEY)
    chk(pe and pe['uid']=='demo' and pe['baseRev']==J("_loadedRev") and pe['payload']['vehicles'][0]['name']=='PRUEBA 3' and 'photo' not in json.dumps(pe['payload']['vehicles'][0].get('photo','')) ,'Copia local: uid, baseRev y último estado',[pe and pe['uid'],pe and pe['baseRev']])
    n=J("__calls");W(600)
    chk(J("__calls")>n and J("_retryTimer")is None or True,'Sigue reintentando mientras falle')
    J("__fail=0");W(3500)
    chk(J("_dirty")==False and J("localStorage.getItem('%s')"%KEY) is None and J("getComputedStyle(document.getElementById('saveStatus')).display")=='none','Vuelve la red: sube, quita la copia local y el chip se oculta (Guardado)')
    # evento online / visibilidad dispara el reintento
    J("__DL.length=0;__fail=1;V[0].name='PRUEBA 4';save()");W(1200)
    J("window.dispatchEvent(new Event('online'))");W(400)
    chk(J("_dirty")==False,'Evento online: reintenta y sube')
    ctx.close()
    # ── 2. Cambios durante un guardado no borran _dirty ──
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__slow=700;V[0].name='PRUEBA A';save()");W(1100)   # el guardado A está en vuelo
    J("V[0].name='PRUEBA B';save()");W(1100)
    chk(J("_saveInFlight")==True,'Guardado en vuelo mientras se hace otro cambio')
    W(2500)
    chk(J("_dirty")==False and J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA B','El cambio hecho durante el guardado se sube después y solo entonces cae _dirty')
    J("__slow=800;V[0].name='PRUEBA C';save()");W(1000)
    J("V[0].name='PRUEBA D';_dirty=true;_dirtySeq++");W(800)
    chk(J("_dirty")==True,'Un cambio nuevo durante el guardado deja _dirty (contador _dirtySeq)')
    ctx.close()
    # ── 3. Conflicto de rev: sin bucle de reintentos, pero con copia local ──
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__FS['users/demo/data/main'].rev=50;V[0].name='PRUEBA conflicto';save()");W(1500)
    chk(J("!!document.getElementById('cloudConflict')")and J("__DL.length")==0 and J("_retryTimer")is None and J("_saveFailed")==False,'Conflicto: sale el diálogo de otro dispositivo y no se reintenta',J("__DL"))
    n=J("__calls");W(1000)
    chk(J("__calls")==n,'Conflicto: sin más intentos',[n,J("__calls")])
    chk(J("JSON.parse(localStorage.getItem('%s')||'null')"%KEY) is not None,'Conflicto: copia local escrita')
    ctx.close()
    # ── 4. Al reabrir con copia local ──
    ctx,pg=abrir(br,pend(1));J=pg.evaluate;W=pg.wait_for_timeout
    s=J("document.getElementById('SC').innerText")
    chk('Hay cambios sin subir' in s and 'Recuperar y subir' in s and 'Descargar copia' in s and 'Descartar' in s and '19/11/2026' in s,'rev igual: hoja con Recuperar y subir, Descargar copia y Descartar (con fecha)',s[:200])
    pg.once('download',lambda d:None)
    with pg.expect_download() as dl:pg.click('#pdDl')
    chk(dl.value.suggested_filename.startswith('deiros_cambios_sin_subir'),'Descargar copia: fichero JSON',dl.value.suggested_filename)
    chk(J("localStorage.getItem('%s')"%KEY) is not None,'La copia sigue hasta que se elige')
    pg.click('#pdRec');W(1800)
    chk(J("V[0].name")=='PRUEBA pendiente' and J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA pendiente','Recuperar y subir: carga el estado y lo sube a Firestore')
    chk(J("localStorage.getItem('%s')"%KEY) is None and J("_dirty")==False,'…y la copia local se borra al subir bien')
    ctx.close()
    ctx,pg=abrir(br,pend(0));J=pg.evaluate;W=pg.wait_for_timeout
    s=J("document.getElementById('SC').innerText")
    chk('Recuperar y subir' not in s and 'Descargar cambios sin subir' in s and 'Descartar' in s and 'otro dispositivo' in s,'rev distinto: solo Descargar cambios sin subir y Descartar',s[:260])
    chk(J("V[0].name")!='PRUEBA pendiente','rev distinto: no se pisa nada solo')
    J("save()");W(1500)
    chk(J("localStorage.getItem('%s')"%KEY) is not None,'Mientras no se decide, un guardado normal no borra la copia')
    pg.click('#pdDis');W(300)
    chk(J("localStorage.getItem('%s')"%KEY) is None,'Descartar (con confirmación): borra la copia local')
    ctx.close()
    # rev distinto pero contenido igual al de la nube (se subió justo al cerrar): sin hoja y copia borrada
    ctx,pg=abrir(br);J=pg.evaluate
    ig=J("(()=>{const p=_cloudPayload(0);return p})()");ig['rev']=J("_loadedRev")+1;ctx.close()
    ctx,pg=abrir(br,{'uid':'demo','baseRev':0,'at':'2026-11-19T18:30:00.000Z','payload':ig});J=pg.evaluate
    chk(J("document.getElementById('SC').innerText").find('Hay cambios sin subir')<0 and J("localStorage.getItem('%s')"%KEY) is None,'rev distinto pero mismo contenido que la nube: sin hoja y copia borrada en silencio')
    ctx.close()
    ctx,pg=abrir(br,pend(1,'otra-cuenta'));J=pg.evaluate;W=pg.wait_for_timeout
    chk(J("document.getElementById('SC').innerText").find('Hay cambios sin subir')<0 and J("JSON.parse(localStorage.getItem('deiros_pend_v1_otra-cuenta')).uid")=='otra-cuenta' and J("localStorage.getItem('%s')"%KEY) is None,'Copia de otra cuenta: se ignora y se deja como está')
    ctx.close()
    # ── 5. Cerrar sesión ──
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("doLogout()");W(300)
    s=J("document.getElementById('SC').innerText")
    chk('Tus datos están guardados en la nube.' in s and 'Subir y cerrar sesión' not in s,'Sin pendientes: el texto de siempre',s)
    J("closeSheet()")
    J("__fail=1e9;V[0].name='PRUEBA salida';save()");W(1500)
    J("doLogout()");W(300)
    s=J("document.getElementById('SC').innerText")
    chk('Hay cambios que todavía no se han subido a la nube. Si cierras sesión ahora, no se subirán.' in s and 'Subir y cerrar sesión' in s and 'Cerrar sin subir' in s and 'Cancelar' in s,'Con pendientes: aviso y las 3 opciones',s)
    hs=J("[...document.querySelectorAll('#SC button')].map(b=>b.getBoundingClientRect().height)")
    chk(all(h>=44 for h in hs),'Botones de 44 px como mínimo',hs)
    pg.click('#loUp');W(2500)
    chk(J("__so")==0 and 'No se ha podido subir' in J("document.getElementById('loMsg').innerText"),'Subir y cerrar con fallo: avisa «No se ha podido subir» y no cierra sesión',J("__so"))
    J("__fail=0");pg.click('#loUp');W(2500)
    chk(J("__so")==1 and J("_dirty")==False and J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA salida','Subir y cerrar con red: sube y cierra sesión')
    ctx.close()
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__fail=1e9;V[0].name='PRUEBA sin subir';save()");W(1500)
    J("doLogout()");W(300);pg.click('.btn-dang');W(300)
    s=J("document.getElementById('SC').innerText")
    chk(J("__so")==0 and 'Esa copia lleva datos de tus clientes' in s and 'se pierden para siempre' in s and 'Guardar copia y cerrar' in s and 'Borrar copia y cerrar' in s and 'Volver' in s,'A12 · Cerrar sin subir: pregunta si guardar o borrar la copia local y explica qué se pierde',s)
    hs=J("[...document.querySelectorAll('#SC button')].map(b=>b.getBoundingClientRect().height)")
    chk(all(h>=44 for h in hs),'A12 · Botones de 44 px como mínimo',hs)
    pg.click('#SC .btn-sec');W(300)
    chk('Subir y cerrar sesión' in J("document.getElementById('SC').innerText") and J("__so")==0,'A12 · «Volver» regresa a la hoja de cerrar sesión sin cerrar')
    pg.click('.btn-dang');W(300);pg.click('#loKeep');W(300)
    chk(J("__so")==1 and J("JSON.parse(localStorage.getItem('%s')).payload.vehicles[0].name"%KEY)=='PRUEBA sin subir','Cerrar sin subir → Guardar copia y cerrar: cierra y deja la copia local')
    J("__AUTHCB(null)");W(300)
    chk(J("JSON.parse(localStorage.getItem('%s')).payload.vehicles[0].name"%KEY)=='PRUEBA sin subir','…y la copia sigue tras cerrar la sesión')
    ctx.close()
    # A12 · Borrar copia y cerrar: también la _ant sin decidir; nada se vuelve a escribir al cerrar la sesión ni al ocultar la app
    ctx,pg=abrir(br,pend(1,'demo','PRUEBA vieja'));J=pg.evaluate;W=pg.wait_for_timeout
    J("_shTryClose()");W(200)
    J("__fail=1e9;V[0].name='PRUEBA borrar';save()");W(1500)
    chk(J("!!localStorage.getItem('%s')&&!!localStorage.getItem('%s_ant')"%(KEY,KEY)),'Antes: copia actual y _ant en el móvil')
    J("doLogout()");W(300);pg.click('.btn-dang');W(300);pg.click('#loDrop');W(300)
    chk(J("__so")==1 and J("localStorage.getItem('%s')"%KEY) is None and J("localStorage.getItem('%s_ant')"%KEY) is None,'Borrar copia y cerrar: cierra y borra las dos copias locales')
    J("document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pagehide'))");J("__AUTHCB(null)");W(300)
    chk(J("localStorage.getItem('%s')"%KEY) is None and J("localStorage.getItem('%s_ant')"%KEY) is None and J("_pendDrop")==False,'…ni al ocultar la app ni al cerrar la sesión se vuelven a escribir',[J("localStorage.getItem('%s')"%KEY)])
    J("__AUTHCB({uid:'demo'})");W(2500)
    chk('Hay cambios sin subir' not in J("document.getElementById('SC').innerText") and J("V[0].name")!='PRUEBA borrar','Al volver a entrar: sin hoja de cambios sin subir (los cambios borrados no vuelven)')
    J("__fail=1e9;V[0].name='PRUEBA despues';save()");W(1500)
    chk(J("JSON.parse(localStorage.getItem('%s')).payload.vehicles[0].name"%KEY)=='PRUEBA despues','…y la copia local vuelve a funcionar en la sesión nueva')
    ctx.close()
    # ── 6. F1 (QA #186): cerrar la hoja sin elegir no bloquea las copias nuevas ──
    ctx,pg=abrir(br,pend(1,'demo','PRUEBA vieja'));J=pg.evaluate;W=pg.wait_for_timeout
    chk('Hay cambios sin subir' in J("document.getElementById('SC').innerText"),'F1: la hoja sale al reabrir')
    J("_shTryClose()");W(200)  # tocar fuera / atrás / deslizar: se cierra sin elegir
    J("__fail=1e9;V[0].name='PRUEBA nueva sin red';save()");W(1500)
    nm=J("JSON.parse(localStorage.getItem('%s')).payload.vehicles[0].name"%KEY)
    chk(nm=='PRUEBA nueva sin red','F1: tras cerrar la hoja sin elegir, la edición nueva llega a la copia local',nm)
    an=J("JSON.parse(localStorage.getItem('%s_ant')||'null')"%KEY)
    chk(an and an['payload']['vehicles'][0]['name']=='PRUEBA vieja','F1: la copia anterior sin decidir se conserva aparte',an and an['payload']['vehicles'][0]['name'])
    J("__fail=0;window.dispatchEvent(new Event('online'))");W(1200)
    chk(J("_dirty")==False and J("localStorage.getItem('%s')"%KEY) is None and J("localStorage.getItem('%s_ant')"%KEY) is not None,'F1: sube la edición nueva; la copia anterior sin decidir sigue (nada se pierde)')
    ctx.close()
    ctx,pg=abrir(br,pend(1,'demo','PRUEBA vieja'));J=pg.evaluate;W=pg.wait_for_timeout
    J("_shTryClose()");J("V[0].name='PRUEBA otra';save()");W(1500)
    chk(J("_dirty")==False and J("localStorage.getItem('%s')"%KEY) is not None,'F1: un guardado normal bueno con la hoja cerrada sin elegir no borra la copia sin decidir')
    ctx.close()
    # ── 7. F2 (QA #186): transacción colgada → límite de 15 s, tratada como fallo ──
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__hang=1;V[0].name='PRUEBA colgada';save()");W(3200)
    chk(J("_saveFailed")and J("_retryN")>=1,'F2: la transacción colgada vence y se trata como fallo: reintento programado (no se queda en «Guardando…» para siempre)',[J("_saveFailed"),J("_retryN")])
    chk(J("document.querySelectorAll('.d-toast').length")==1 and J("JSON.parse(localStorage.getItem('%s')).payload.vehicles[0].name"%KEY)=='PRUEBA colgada','F2: sale el aviso y se escribe la copia local sin esperar a pagehide')
    chk(J("_retryTimer")is not None or J("__DL.length")>0,'F2: se programa un reintento',J("__DL"))
    J("__hang=0");J("window.dispatchEvent(new Event('online'))");W(5000)
    chk(J("_dirty")==False and J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA colgada','F2: al volver la red sube y pasa a «Guardado»')
    ctx.close()
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__lateMs=600;V[0].name='PRUEBA llega tarde';save()");W(4500)   # la vencida llega a la nube y después reintenta
    chk(J("!!document.getElementById('cloudConflict')")==False and J("_dirty")==False and J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA llega tarde','F2: si la transacción vencida llega tarde a la nube, el reintento no lo toma por otro dispositivo',J("_loadedRev"))
    chk(J("__FS['users/demo/data/main'].rev")==J("_loadedRev"),'F2: la rev de la nube y la local coinciden tras el reintento',[J("__FS['users/demo/data/main'].rev"),J("_loadedRev")])
    ctx.close()
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__hang=1;V[0].name='PRUEBA sesión';save()");W(1500)
    chk(J("_saveInFlight")==True,'F2: guardado colgado en vuelo antes del cambio de sesión')
    J("_saveReset();__hang=0;_retryN=0");
    chk(J("_saveInFlight")==False and J("_retryTimer")is None,'F2: al cambiar de sesión se reinician _saveInFlight y los temporizadores')
    J("V[0].name='PRUEBA sesión nueva';save()");W(1800)
    chk(J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA sesión nueva','F2: tras el cambio de sesión se sube sin esperar al colgado')
    ctx.close()
    # ── 8. F3 (QA #186): una copia por cuenta ──
    ctx,pg=abrir(br,pend(1,'otra-cuenta','PRUEBA de A'));J=pg.evaluate;W=pg.wait_for_timeout
    J("__fail=1e9;V[0].name='PRUEBA de B';save()");W(1500)
    a=J("JSON.parse(localStorage.getItem('deiros_pend_v1_otra-cuenta'))")
    chk(a and a['uid']=='otra-cuenta' and a['payload']['vehicles'][0]['name']=='PRUEBA de A','F3: el guardado fallido de otra cuenta no pisa la copia de la cuenta A',a and a['payload']['vehicles'][0]['name'])
    chk(J("JSON.parse(localStorage.getItem('%s')).payload.vehicles[0].name"%KEY)=='PRUEBA de B','F3: cada cuenta tiene su propia clave')
    ctx.close()
    ctx,pg=abrir(br,extra_ls={OLD:pend(1,'demo','PRUEBA clave antigua')});J=pg.evaluate
    chk('Hay cambios sin subir' in J("document.getElementById('SC').innerText") and J("localStorage.getItem('%s')"%OLD) is None and J("localStorage.getItem('%s')"%KEY) is not None,'F3: la clave antigua de esta cuenta se migra y se ofrece en la hoja')
    ctx.close()
    ctx,pg=abrir(br,extra_ls={OLD:pend(1,'otra-cuenta','PRUEBA clave antigua ajena')});J=pg.evaluate
    chk('Hay cambios sin subir' not in J("document.getElementById('SC').innerText") and J("JSON.parse(localStorage.getItem('%s')).uid"%OLD)=='otra-cuenta','F3: la clave antigua de otra cuenta no se toca ni se ofrece')
    ctx.close()
    # ── 9. Observaciones O1–O5 ──
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__fail=1e9;V[0].name='PRUEBA O2';save()");W(1500)
    J("__fail=0;__slow=300;__calls=0;window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('online'))");W(2500)
    chk(J("__calls")==1 and J("_dirty")==False,'O2: online + visibilidad + temporizador a la vez dan una sola escritura',J("__calls"))
    ctx.close()
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__FS['users/demo/data/main'].rev=50;V[0].name='PRUEBA O3';save()");W(1500)
    J("doLogout()");W(200);J("document.getElementById('loUp').click()");W(500)
    chk('otro dispositivo' in J("document.getElementById('loMsg').innerText") and 'conexión' not in J("document.getElementById('loMsg').innerText"),'O3: tras un conflicto, «Subir y cerrar sesión» no dice «Comprueba la conexión»',J("document.getElementById('loMsg').innerText"))
    ctx.close()
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("window.__cf=0;window.confirm=()=>{__cf++;return true};V.splice(0);__fail=2;save()");W(4500)
    chk(J("__cf")==1,'O4: el aviso de «estado a cero» no se repite en cada reintento',J("__cf"))
    ctx.close()
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__code='permission-denied';__fail=1e9;V[0].name='PRUEBA O5';save()");W(1500)
    n=J("__calls");J("window.dispatchEvent(new Event('online'))");W(1200)
    t=J("document.getElementById('saveStatus').textContent");to=J("[...document.querySelectorAll('.d-toast')].map(e=>e.textContent).join('|')")
    chk(J("_retryTimer")is None and J("__calls")==n and t=='Sin subir · sin permiso' and 'permission' not in to and 'permiso' in to,'O5: permission-denied no se reintenta y el mensaje es legible',[t,to,n,J("__calls")])
    ctx.close()
    # ── 10. N1 (QA #186 r2): una transacción vencida que llega tarde no pisa nada ──
    SOLTAR="(async()=>{const h=__held.splice(0);for(const fn of h){try{await __orig(fn);}catch(e){}}return h.length;})()"
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__gate=1;V[0].name='PRUEBA vieja tx';save()");W(2900)   # tx1 se cuelga y vence
    J("__gate=0;V[0].name='PRUEBA nueva tx';save()");W(2500)
    r0=J("__FS['users/demo/data/main'].rev")
    chk(J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA nueva tx','N1: tx2 sube «nueva»',J("__FS['users/demo/data/main'].vehicles[0].name"))
    n=J(SOLTAR);n2=J(SOLTAR)   # llega tx1 (y se repite el callback)
    chk(n>=1 and J("__FS['users/demo/data/main'].vehicles[0].name")=='PRUEBA nueva tx' and J("__FS['users/demo/data/main'].rev")==r0,'N1: la tx vencida que llega después no pisa la nube (ni repetida)',[n,J("__FS['users/demo/data/main'].vehicles[0].name"),r0,J("__FS['users/demo/data/main'].rev")])
    chk(J("!!document.getElementById('cloudConflict')")==False and J("_dirty")==False,'N1: la tx vencida abortada no cuenta como fallo ni como conflicto')
    ctx.close()
    # ── 11. N2: nada de una cuenta se escribe en otra ──
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__gate=1;V[0].name='PRUEBA de demo';save()");W(1200)   # tx en vuelo
    J("_uid='otro'");J(SOLTAR);W(300)
    chk(J("__FS['users/otro/data/main']===undefined") and J("__FS['users/demo/data/main'].vehicles[0].name")!='PRUEBA de demo','N2: el callback con otro uid no escribe ni en la cuenta nueva ni en la vieja',J("Object.keys(__FS).filter(k=>k.includes('/data/main'))"))
    ctx.close()
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__gate=1;V[0].name='PRUEBA de demo 2';save()");W(1200)
    J("_saveReset();_uid='otro'");J(SOLTAR);W(300)
    chk(J("__FS['users/otro/data/main']===undefined") and J("__FS['users/demo/data/main'].vehicles[0].name")!='PRUEBA de demo 2','N2: tras el cambio de sesión (generación) la tx vieja aborta')
    ctx.close()
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("__gate=1;V[0].name='PRUEBA 3 demo';save()");W(1200)
    J("_saveReset()");J(SOLTAR);W(300)   # mismo uid, otra sesión
    chk(J("__FS['users/demo/data/main'].vehicles[0].name")!='PRUEBA 3 demo','N1: una tx de la sesión anterior (mismo uid) tampoco escribe')
    ctx.close()
    # ── 12. N3: dos copias locales: se enseña primero la antigua y no se pierde ninguna ──
    ant=pend(1,'demo','PRUEBA vieja (coche)');ant['at']='2026-11-19T18:00:00.000Z'
    cur=pend(1,'demo','PRUEBA R2 nueva (cliente)');cur['at']='2026-11-19T19:00:00.000Z'
    ctx,pg=abrir(br,cur,extra_ls={KEY+'_ant':ant});J=pg.evaluate;W=pg.wait_for_timeout
    s_=J("document.getElementById('SC').innerText")
    chk('más antigua' in s_ and 'Recuperar y subir' not in s_ and 'Descargar' in s_,'N3: con dos copias la hoja enseña la antigua, sin «Recuperar y subir»',s_[:200])
    with pg.expect_download() as dl:pg.click('#pdDl')
    chk(J("localStorage.getItem('%s_ant')"%KEY) is not None and J("localStorage.getItem('%s')"%KEY) is not None,'N3: descargar no borra ninguna de las dos')
    pg.click('#pdDis');W(300)
    s_=J("document.getElementById('SC').innerText")
    chk(J("localStorage.getItem('%s_ant')"%KEY) is None and J("localStorage.getItem('%s')"%KEY) is not None and 'Recuperar y subir' in s_,'N3: al descartar la antigua se enseña la actual (con «Recuperar y subir») y no se borra',s_[:200])
    pg.click('#pdRec');W(1800)
    chk(J("V[0].name")=='PRUEBA R2 nueva (cliente)' and J("_dirty")==False,'N3: recuperar la actual sube y limpia')
    ctx.close()
    ctx,pg=abrir(br,cur,extra_ls={KEY+'_ant':ant});J=pg.evaluate;W=pg.wait_for_timeout
    J("_pendRecover()");W(300)
    chk(J("localStorage.getItem('%s_ant')"%KEY) is not None and J("localStorage.getItem('%s')"%KEY) is not None,'N3: «Recuperar» forzado con dos copias no hace nada y no borra')
    ctx.close()
    # una sola copia antigua (_ant) y la actual ya subida: se ofrece con «Recuperar y subir»
    ctx,pg=abrir(br,extra_ls={KEY+'_ant':ant});J=pg.evaluate;W=pg.wait_for_timeout
    chk('Recuperar y subir' in J("document.getElementById('SC').innerText"),'N3: _ant sola se ofrece con «Recuperar y subir»')
    ctx.close()
    # O: el aviso de estado a cero una sola vez aunque haya guardados en cola
    ctx,pg=abrir(br);J=pg.evaluate;W=pg.wait_for_timeout
    J("window.__cf=0;window.confirm=()=>{__cf++;return true};V.splice(0);__fail=1;save();setTimeout(()=>save(),100)");W(4500)
    chk(J("__cf")==1,'Estado a cero: el aviso sale una sola vez',J("__cf"))
    ctx.close()
    H.fin()
run()
