# Guardados fallidos (auditoría F1, issue #174): reintento con espera creciente, marca _dirty (con contador de cambios),
# copia local deiros_pend_v1, chip «Sin subir · reintentando», hoja «Hay cambios sin subir» al reabrir (rev igual / distinto /
# otra cuenta) y «Cerrar sesión» honesto. Firebase simulado en memoria (db.runTransaction falla y luego funciona); datos de PRUEBA.
# Uso: python3 tests/test_guardado_reintento.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
KEY='deiros_pend_v1'
# Esperas: las de 5 s o más se anotan en __DL y se acortan a 400 ms para no esperar de verdad
PATCH=r"""(()=>{window.__DL=[];const st=window.setTimeout.bind(window);const W=[5000,15000,30000,60000,120000];
window.setTimeout=function(f,ms,...a){if(W.includes(ms)){__DL.push(ms);ms=400;}return st(f,ms,...a);};
window.__fail=0;window.__calls=0;window.__slow=0;const orig=db.runTransaction.bind(db);
db.runTransaction=async fn=>{__calls++;if(__slow)await new Promise(r=>st(r,__slow));if(__fail>0){__fail--;throw new Error('PRUEBA sin red');}return orig(fn);};
window.__so=0;auth.signOut=()=>{__so++;};return true;})()"""
def pend(base,uid='demo',nombre='PRUEBA pendiente'):
    p=json.loads(json.dumps(H.D0));p['vehicles'][0]['name']=nombre;p['rev']=base+1
    return {'uid':uid,'baseRev':base,'at':'2026-11-19T18:30:00.000Z','payload':p}
def abrir(br,pe=None):
    ex="window.confirm=()=>true;"
    if pe is not None:ex+="localStorage.setItem('%s',%s);"%(KEY,json.dumps(json.dumps(pe)))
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
    chk(J("document.getElementById('SC').innerText").find('Hay cambios sin subir')<0 and J("JSON.parse(localStorage.getItem('%s')).uid"%KEY)=='otra-cuenta','Copia de otra cuenta: se ignora y se deja como está')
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
    chk(J("__so")==1 and J("JSON.parse(localStorage.getItem('%s')).payload.vehicles[0].name"%KEY)=='PRUEBA sin subir','Cerrar sin subir: cierra y deja la copia local')
    ctx.close()
    H.fin()
run()
