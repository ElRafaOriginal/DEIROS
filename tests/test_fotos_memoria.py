# Fotos de entrega y devolución: memoria y cierre de la app (fallo del 09/12/2026, «haciendo las fotos de devolución se me cerraba la app»:
# 2 fotos bien y en la siguiente se congela y se cierra; solo se pierde esa).
# Cubre: 7 + 7 fotos de 12 MP (entrega y devolución) sin errores; la memoria JS no crece de una foto a otra (descontado lo que guarda el
# Firestore falso); cada foto cierra su imagen decodificada y vacía sus lienzos; el JPEG se hace con toBlob (fuera del hilo principal, sin
# toDataURL); la original se guarda en el móvil antes de comprimir y se borra al terminar. Reanudar tras recargar a mitad: con la cámara
# abierta (devolución y entrega: misma hoja, lo escrito y «repite la 0N»), cerrada mientras se comprimía (la foto se recupera sola), segundo
# cierre (no se reintenta), y casos que no reanudan (más de 30 min, alquiler ya devuelto, cancelar, foto guardada). Uso: python3 tests/test_fotos_memoria.py
import sys,os,json,tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
from PIL import Image
from playwright.sync_api import sync_playwright
ok=lambda m,c,i='':H.chk(c,m,i)
M=H.fotos_prueba()
TMP=tempfile.mkdtemp(prefix='fxmem_')
BIG=[]
for i in range(7):  # 7 fotos de 12 MP distintas (4032×3024), como las de un móvil
    p=os.path.join(TMP,'f%d.jpg'%i);Image.open(os.path.join(M,'big.jpg')).rotate(i*4).save(p,'JPEG',quality=88);BIG.append(p)
D=H.datos();VV={v['id']:v for v in D['vehicles']}
VV['v1']['bookings'].append({'id':'bM','platform':'sinapp','amount':150,'finance':[],'extras':[],'startDate':H.d(0),'startTime':'10:00','endDate':H.d(3),'endTime':'10:00','clientName':'Prueba Memoria','fianza':200})
EXTRA=("localStorage.setItem('deiros_fx_day','demo|'+(d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))(new Date()));"
       "window.alert=m=>{(window.__AL=window.__AL||[]).push(m)};window.confirm=m=>true;")
# Instrumentos: lienzos de _fxCanvas, imágenes de createImageBitmap y llamadas a toDataURL (solo se miran durante cada foto)
INST=("(()=>{window.__CV=[];window.__BM=[];window.__TD=0;const oc=_fxCanvas;window._fxCanvas=function(){const c=oc.apply(this,arguments);__CV.push(c);return c;};"
      "const ob=window.createImageBitmap;window.createImageBitmap=function(){return ob.apply(this,arguments).then(b=>{__BM.push(b);return b;});};"
      "const td=HTMLCanvasElement.prototype.toDataURL;HTMLCanvasElement.prototype.toDataURL=function(){window.__TD++;return td.apply(this,arguments);};})()")
RAW="_fxGet('img',_uid+'|raw').then(w=>w?{n:w.n,tipo:w.tipo,bid:w.bid,fase:w.fase,size:w.file&&w.file.size}:null)"
def n_of(pg,aid):return pg.evaluate("a=>(_fx.A[a]&&_fx.A[a].fotos.length)||0",aid)
def wait_n(pg,aid,n,t=30000):pg.wait_for_function("([a,n])=>_fx.A[a]&&_fx.A[a].fotos.length===n",arg=[aid,n],timeout=t)
def shoot_bar(pg,aid,f):
    n0=n_of(pg,aid)
    with pg.expect_file_chooser() as fc:pg.locator('#fxBar .btn-pri').click()
    fc.value.set_files(f);wait_n(pg,aid,n0+1);pg.wait_for_timeout(300)
def tile(pg):  # devolución: tocar el siguiente hueco vacío y «Cámara»
    pg.locator('#fxGrid .ph-g .ph-t:not(.ok)').first.click();return pg.locator('#fxPick .btn-pri',has_text='Cámara')
def shoot_tile(pg,aid,f):
    n0=n_of(pg,aid);b=tile(pg)
    with pg.expect_file_chooser() as fc:b.click()
    fc.value.set_files(f);wait_n(pg,aid,n0+1);pg.wait_for_timeout(300)
def txt(pg,sel):return pg.evaluate("s=>(document.querySelector(s)||{}).textContent||''",sel)
def toast(pg):return txt(pg,'#deirosSaveToast')
def key(pg):return pg.evaluate("JSON.parse(localStorage.getItem('deiros_fx_resume')||'null')")
def reload_keep_cloud(ctx,pg,ms=4500):
    """Recarga como si Android hubiera cerrado la app: la nube (Firestore falso) y el móvil (localStorage, IndexedDB) se conservan."""
    fs=pg.evaluate("JSON.stringify(window.__FS)");F=json.loads(fs)
    ctx.add_init_script("window.__DATA=%s;window.__ACTAS=%s;"%(json.dumps(F['users/demo/data/main']),json.dumps({k:v for k,v in F.items() if k!='users/demo/data/main'})))
    pg.reload();H.esperar_carga(pg);pg.wait_for_timeout(ms-1500)  # A15: espera a la carga y después a _fxBoot (2,5 s tras cargar)

with sync_playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra=EXTRA,wait=3200)
    cdp=ctx.new_cdp_session(pg);cdp.send('Performance.enable')
    def heap():
        cdp.send('HeapProfiler.collectGarbage');pg.wait_for_timeout(150);cdp.send('HeapProfiler.collectGarbage')
        m={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
        return m['JSHeapUsedSize'],pg.evaluate("JSON.stringify(window.__FS).length")
    pg.evaluate(INST)
    # ───────────── 1 · 7 fotos de entrega + 7 de devolución (12 MP)
    pg.evaluate("openV('v1');toggleDelivery('bM')");pg.wait_for_timeout(1500)
    h0=heap();H_=[];fallos=[]
    for i in range(7):
        pg.evaluate("__CV.length=0;__BM.length=0;__TD=0")
        shoot_bar(pg,'bM__entrega',BIG[i])
        st=pg.evaluate("({cv:__CV.length,cv0:__CV.every(c=>c.width===0&&c.height===0),bm:__BM.length,bm0:__BM.every(b=>b.width===0),td:__TD})")
        if not(st['cv']>=2 and st['cv0'] and st['bm']>=1 and st['bm0'] and st['td']==0):fallos.append(('E',i+1,st))
        H_.append(heap())
    ok('Entrega: 7 fotos de 12 MP guardadas («7 de 7»)',txt(pg,'#fxGrid .ph-pr span').startswith('7 de 7'),txt(pg,'#fxGrid .ph-pr span'))
    pg.locator('#fxBar .btn-pri').click();pg.wait_for_timeout(1500)
    pg.evaluate("document.getElementById('actaOf')&&document.getElementById('actaOf').remove()")
    pg.evaluate("toggleReturn('bM')");pg.wait_for_timeout(1500)
    for i in range(7):
        pg.evaluate("__CV.length=0;__BM.length=0;__TD=0")
        shoot_tile(pg,'bM__devolucion',BIG[6-i])
        st=pg.evaluate("({cv:__CV.length,cv0:__CV.every(c=>c.width===0&&c.height===0),bm:__BM.length,bm0:__BM.every(b=>b.width===0),td:__TD})")
        if not(st['cv']>=2 and st['cv0'] and st['bm']>=1 and st['bm0'] and st['td']==0):fallos.append(('D',i+1,st))
        H_.append(heap())
    ok('Devolución: 7 fotos de 12 MP guardadas («7 de 7»)',txt(pg,'#fxGrid .ph-pr span').startswith('7 de 7'),txt(pg,'#fxGrid .ph-pr span'))
    ok('Cada foto: imagen decodificada cerrada y lienzos vaciados al terminar (14 de 14)',not fallos,fallos[:3])
    ok('JPEG con toBlob: ninguna llamada a toDataURL al comprimir (no congela la pantalla)',not any(f[2]['td'] for f in fallos))
    # memoria JS: lo que crece, descontado lo que se queda en el Firestore falso (las fotos subidas), no pasa de 3 MB en 14 fotos
    g=[(h-h0[0])-(f-h0[1]) for h,f in H_]
    ok('Memoria JS estable de una foto a otra (crecimiento neto < 3 MB en 14 fotos de 12 MP)',max(g)<3e6,[round(x/1e6,2) for x in g])
    ok('Memoria JS: la 14.ª foto no deja más que la 2.ª (+1,5 MB como mucho)',g[-1]-g[1]<1.5e6,[round(g[1]/1e6,2),round(g[-1]/1e6,2)])
    ok('Ni la foto original ni la marca de reanudar se quedan en el móvil tras guardar',pg.evaluate(RAW) is None and key(pg) is None,[pg.evaluate(RAW),key(pg)])
    ok('Daños, Comparar y fotos: sin avisos de error',"No se ha podido" not in toast(pg),toast(pg))
    pg.evaluate("closeSheet()")
    # ───────────── 2 · La app se cierra con la cámara abierta (devolución de b3): misma hoja, lo escrito y «repite la 03»
    pg.evaluate("openV('v3');toggleReturn('b3')");pg.wait_for_timeout(1500)
    pg.fill('#retKm','141250');pg.locator('#SC [data-for="retFuel"] button[data-v="1/2"]').click()
    for i in range(2):shoot_tile(pg,'b3__devolucion',BIG[i])
    b=tile(pg)
    with pg.expect_file_chooser() as fc:b.click()   # la cámara se abre… y el móvil cierra la app
    k=key(pg)
    ok('Al abrir la cámara se apunta la hoja en el móvil (alquiler, fase, hueco y lo escrito)',k and k['bid']=='b3' and k['fase']=='devolucion' and k['tipo']=='trasera' and k['m']=='ret' and k['f'].get('retKm')=='141250' and k['f'].get('retFuel')=='1/2',k)
    ok('…sin fotos ni datos del cliente en esa marca',k and 'data:image' not in json.dumps(k) and set(k)=={'uid','bid','fase','tipo','gal','m','f','ts'},k and sorted(k))
    reload_keep_cloud(ctx,pg)
    ok('Al volver: «Registrar devolución» del mismo alquiler, abierta sola',txt(pg,'#SC .stitle')=='Registrar devolución' and pg.evaluate("window._retBookingId")=='b3' and pg.evaluate("document.getElementById('SH').classList.contains('open')"))
    ok('…con las 2 fotos ya hechas («2 de 7») y la 03 Trasera como siguiente',txt(pg,'#fxGrid .ph-pr span').startswith('2 de 7') and pg.evaluate("(document.querySelector('#fxGrid .ph-t.nx .l')||{}).textContent")=='03Trasera',txt(pg,'#fxGrid .ph-pr span'))
    ok('…con lo escrito: km 141250 y combustible ½ (y su resumen recalculado)',pg.evaluate("document.getElementById('retKm').value")=='141250' and pg.evaluate("document.getElementById('retFuel').value")=='1/2' and pg.evaluate("document.querySelector('#SC [data-for=\"retFuel\"] button[data-v=\"1/2\"]').getAttribute('aria-pressed')")=='true' and pg.evaluate("document.getElementById('retSummary').style.display")!='none')
    ok('…y avisa: «La app se cerró con la cámara abierta… repite la 03 Trasera»','La app se cerró con la cámara abierta' in toast(pg) and 'repite la 03 Trasera' in toast(pg) and '«Galería»' in toast(pg),toast(pg))
    ok('La marca se borra al reanudar',key(pg) is None)
    pg.evaluate(INST);shoot_tile(pg,'b3__devolucion',BIG[2])
    ok('Se sigue: 03 Trasera guardada («3 de 7»)',txt(pg,'#fxGrid .ph-pr span').startswith('3 de 7'))
    # ───────────── 3 · La app se cierra mientras comprime la foto: la original estaba en el móvil y se guarda sola al volver
    pg.evaluate("window._fxCompress=function(){return new Promise(function(){});};1")  # se queda «congelada» comprimiendo
    b=tile(pg)
    with pg.expect_file_chooser() as fc:b.click()
    fc.value.set_files(BIG[3])
    for _ in range(50):
        if pg.evaluate(RAW):break
        pg.wait_for_timeout(200)
    r=pg.evaluate(RAW)
    ok('La foto original se guarda en el móvil antes de comprimir',r and r['tipo']=='lat_izq' and r['bid']=='b3' and r['n']==0 and r['size']==os.path.getsize(BIG[3]),r)
    reload_keep_cloud(ctx,pg,ms=7000)
    ok('Al volver: misma hoja y la foto recuperada se guarda sola («4 de 7»)',txt(pg,'#SC .stitle')=='Registrar devolución' and txt(pg,'#fxGrid .ph-pr span').startswith('4 de 7'),txt(pg,'#fxGrid .ph-pr span'))
    ok('…como 04 Lateral izquierdo, con la hora de la foto',pg.evaluate("_fx.A['b3__devolucion'].fotos.some(f=>f.tipo==='lat_izq'&&f.n===4)"))
    ok('…con el aviso «La app se cerró mientras guardaba la 04 Lateral izquierdo»','mientras guardaba la 04 Lateral izquierdo' in toast(pg),toast(pg))
    ok('…y ya no quedan la original ni la marca',pg.evaluate(RAW) is None and key(pg) is None)
    # ───────────── 4 · Se vuelve a cerrar con la misma foto: no se reintenta (sin bucle) y se dice por qué
    pg.evaluate("""async()=>{const f=new File([new Uint8Array([255,216,255])],'x.jpg',{type:'image/jpeg'});
      await _fxPut('img',{file:f,bid:'b3',fase:'devolucion',tipo:'interior',rep:null,n:1},_uid+'|raw');
      localStorage.setItem('deiros_fx_resume',JSON.stringify({uid:'demo',bid:'b3',fase:'devolucion',tipo:'interior',gal:0,m:'ret',f:{},ts:Date.now()}));}""")
    reload_keep_cloud(ctx,pg)
    ok('Segundo cierre con la misma foto: no la reintenta y avisa (demasiado grande)','demasiado grande' in toast(pg) and txt(pg,'#fxGrid .ph-pr span').startswith('4 de 7') and pg.evaluate(RAW) is None,toast(pg))
    pg.evaluate("closeSheet()")
    # ───────────── 5 · Entrega: la hoja «Entregar coche» vuelve con km, lugar, combustible y nota
    pg.evaluate("openV('v1');toggleDelivery('b1')");pg.wait_for_timeout(1500)
    pg.fill('#fxKm','98123');pg.fill('#fxPlace','Estación de Pinto');pg.locator('#SC .al-fu button[data-v="3/4"]').click();pg.fill('#fxNota','Roce leve')
    with pg.expect_file_chooser() as fc:pg.locator('#fxBar .btn-pri').click()
    reload_keep_cloud(ctx,pg)
    ok('Entrega: «Entregar coche» vuelve con km, lugar, combustible ¾ y nota',txt(pg,'#SC .stitle')=='Entregar coche' and pg.evaluate("[fxKm.value,fxPlace.value,fxFuel.value,fxNota.value]")==['98123','Estación de Pinto','3/4','Roce leve'] and pg.evaluate("document.querySelector('#SC .al-fu button[data-v=\"3/4\"]').getAttribute('aria-pressed')")=='true',pg.evaluate("[fxKm.value,fxPlace.value,fxFuel.value,fxNota.value]"))
    ok('…y avisa «repite la 01 Frontal»','repite la 01 Frontal' in toast(pg),toast(pg))
    # ───────────── 6 · Casos que no reanudan
    pg.evaluate("closeSheet()")
    def put(o):pg.evaluate("o=>localStorage.setItem('deiros_fx_resume',JSON.stringify(Object.assign({uid:'demo',gal:0,f:{},ts:Date.now()},o)))",o)
    put({'bid':'b3','fase':'devolucion','tipo':'interior','m':'ret','ts':pg.evaluate("Date.now()-31*60000")})
    reload_keep_cloud(ctx,pg)
    ok('Más de 30 minutos: no reabre nada y borra la marca',not pg.evaluate("document.getElementById('SH').classList.contains('open')") and key(pg) is None)
    put({'bid':'b41','fase':'devolucion','tipo':'interior','m':'ret'})
    reload_keep_cloud(ctx,pg)
    ok('Alquiler ya devuelto: no reabre «Registrar devolución»',not pg.evaluate("document.getElementById('SH').classList.contains('open')") and key(pg) is None)
    pg.evaluate("openV('v3');toggleReturn('b3')");pg.wait_for_timeout(1500)
    b=tile(pg)
    with pg.expect_file_chooser() as fc:b.click()
    pg.evaluate("document.getElementById('fxFile').dispatchEvent(new Event('cancel'))")
    ok('Cancelar la cámara borra la marca (no se reabre después)',key(pg) is None)
    if H.CAPTURAS:pg.screenshot(path=os.path.join(H.CAPTURAS,'fotos-memoria.png'))
    br.close()
H.fin()
