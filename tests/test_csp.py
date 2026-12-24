# SRI de Firebase y CSP por meta (auditoría S2, #179; rutas exactas y firestore.rules de referencia: A13, auditoría 13/12/2026). Lee index.html y abre la app con el arnés (390 px, oscuro):
# la pantalla principal carga, se genera un PDF y un Excel y no hay violaciones CSP ni errores JS.
# Uso: python3 tests/test_csp.py
import sys,os,re
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
SRC=open(H.INDEX,encoding='utf-8',newline='').read()
FB={'app':'sha384-yuGdyIzzYtOBlBG6JOWn+Ey9kpq7HocusNuxEGyyohr1eEyXpeEyehIIXC/hznw4',
    'auth':'sha384-lI+CxEx/bCvWP1b0OK13j5HTrTZP7yf1xle8TVOFq2smz6KC1RChTarRV/RHP5PP',
    'firestore':'sha384-nwX2Qpkhc2sv6L0ZPkLefLGguao67toSowvePuQvGF6cG+8MUphGI2uI94Ls3JF7'}
for k,h in FB.items():
    m=re.search(r'<script src="https://www\.gstatic\.com/firebasejs/10\.7\.1/firebase-%s-compat\.js"([^>]*)></script>'%k,SRC)
    chk(m,'Firebase %s sigue en 10.7.1'%k)
    a=m.group(1) if m else ''
    chk('integrity="%s"'%h in a,'Firebase %s: huella sha384 exacta'%k)
    chk('crossorigin="anonymous"' in a,'Firebase %s: crossorigin anonymous'%k)
chk(len(re.findall(r'<script src="https://www\.gstatic\.com/firebasejs/',SRC))==3 and len(re.findall(r'firebasejs/',SRC[SRC.index('<script'):]))==3,'Solo hay los 3 scripts de Firebase')
mm=re.findall(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)"',SRC)
chk(len(mm)==1,'Hay un <meta> de Content-Security-Policy')
csp=mm[0] if mm else ''
D={}
for p in [x.strip() for x in csp.split(';') if x.strip()]:
    t=p.split();D[t[0]]=t[1:]
# A13 (auditoría 13/12/2026): las librerías externas, solo en su ruta exacta
JSD='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'
CDNJS=['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js','https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js']
RAW='https://raw.githubusercontent.com/ElRafaOriginal/DEIROS/datos-carburantes/'
for dr,vals in (('script-src',["'unsafe-inline'","'wasm-unsafe-eval'",'blob:','https://www.gstatic.com/firebasejs/10.7.1/']+CDNJS),
                ('style-src',["'unsafe-inline'",'https://fonts.googleapis.com']),
                ('font-src',['https://fonts.gstatic.com','data:']),
                ('img-src',['data:','blob:']),
                ('connect-src',['https://*.googleapis.com','wss://*.googleapis.com',RAW,'https://waygo-fleet.firebaseapp.com',JSD]),
                ('frame-src',['https://waygo-fleet.firebaseapp.com']),('worker-src',['blob:'])):
    for v in vals:chk(v in D.get(dr,[]),'CSP %s permite %s'%(dr,v))
chk("'unsafe-eval'" not in csp,"CSP sin 'unsafe-eval'")
# A13: ningún host de librerías abierto entero (jsDelivr, cdnjs, gstatic en scripts, raw.githubusercontent.com) y jsDelivr fuera de script-src
for dr in ('script-src','connect-src'):
    for h in ('https://cdn.jsdelivr.net','https://cdnjs.cloudflare.com','https://raw.githubusercontent.com')+(('https://www.gstatic.com',) if dr=='script-src' else ()):
        chk(h not in D.get(dr,[]),'A13 · CSP %s sin %s entero (solo rutas)'%(dr,h))
chk(not any('jsdelivr' in v for v in D.get('script-src',[])),'A13 · jsDelivr no puede dar scripts (onnxruntime se descarga con fetch y se importa desde blob:)')
# A13: cada carga externa del código está dentro de su ruta de la CSP
def _en(url,dr):return any(url==v or (v.endswith('/') and url.startswith(v)) for v in D.get(dr,[]))
CODE=SRC[SRC.index('<script'):]  # el código (sin la CSP del <head>)

_jsdir=os.path.join(os.path.dirname(H.INDEX),'js')  # PR 3: los PDF y el Excel están en js/pdf_excel.js
for _f in sorted(os.listdir(_jsdir)) if os.path.isdir(_jsdir) else []:
    if _f.endswith('.js'): CODE+='\n'+open(os.path.join(_jsdir,_f),encoding='utf-8').read()
U_ORT=re.findall(r"(?:ort|wasm):'(https://cdn\.jsdelivr\.net/[^']+)'",CODE)
U_LIB=re.findall(r"src:'(https://cdnjs\.cloudflare\.com/[^']+)'",CODE)
U_FUEL=re.findall(r"(https://raw\.githubusercontent\.com/[^'\"]+)",CODE)
U_FB=re.findall(r'<script src="(https://www\.gstatic\.com/[^"]+)"',SRC)
chk(len(U_ORT)==2 and all(_en(u,'connect-src') for u in U_ORT),'A13 · onnxruntime (MT_CFG.ort y .wasm) dentro de connect-src',U_ORT)
chk(len(U_LIB)==2 and all(_en(u,'script-src') for u in U_LIB),'A13 · jsPDF y xlsx (ensureLib) dentro de script-src',U_LIB)
chk(len(U_FUEL)==1 and _en(U_FUEL[0],'connect-src'),'A13 · precios de carburante dentro de connect-src',U_FUEL)
chk(len(U_FB)==3 and all(_en(u,'script-src') for u in U_FB),'A13 · los 3 scripts de Firebase dentro de script-src',U_FB)
U_CDN=re.findall(r"https://(?:cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|raw\.githubusercontent\.com|www\.gstatic\.com)[^'\"\s)`]*",CODE)
chk(len(U_CDN)==8 and all(_en(u,'script-src') or _en(u,'connect-src') for u in U_CDN),'A13 · todas las cargas de CDN del código (8) están dentro de una ruta de la CSP',[u for u in U_CDN if not(_en(u,'script-src') or _en(u,'connect-src'))] or len(U_CDN))
# A13: reglas de Firestore de referencia en el repo (solo documentación)
FR=os.path.join(os.path.dirname(H.INDEX),'firestore.rules')
fr=open(FR,encoding='utf-8').read() if os.path.isfile(FR) else ''
chk("match /users/{uid}/{document=**}" in fr and "allow read, write: if request.auth != null && request.auth.uid == uid;" in fr and 'SOLO REFERENCIA' in fr,'A13 · firestore.rules de referencia: cada usuario solo lee y escribe users/{su uid}')
chk('upgrade-insecure-requests' not in csp,'CSP sin upgrade-insecure-requests')
chk(not any(v in ('https:','http:','*') for dr in ('script-src','connect-src','default-src') for v in D.get(dr,[])),'CSP sin comodín https: en scripts ni conexiones')
chk('fonts.local' not in csp and 'deiros.local' not in csp and 'deiros.detector' not in csp,'CSP sin hosts de prueba')
chk(SRC.index('Content-Security-Policy')<SRC.index('rel="manifest"') and SRC.index('Content-Security-Policy')<SRC.index('<script'),'La CSP va antes del manifest y de los scripts')
# ── La app con la CSP ──
with H.playwright() as p:
    br=H.launch(p)
    E=[]
    ctx,pg=H.open_app(br,errs=E,tag='csp')
    chk(pg.url.startswith('http://127.0.0.1'),'La app se abre por http://127.0.0.1',pg.url)
    chk(pg.evaluate("typeof V!=='undefined'&&V.length>0&&!!document.getElementById('PC')&&document.getElementById('PC').innerText.length>20"),'La pantalla principal carga')
    chk(pg.evaluate("document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')!==null"),'La CSP sigue en la página (el arnés no la quita)')
    r=pg.evaluate("""(async()=>{await ensureLib('jspdf');const d=new window.jspdf.jsPDF();d.text('DEIROS',10,10);const b=d.output('blob');
      await ensureLib('xlsx');const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['a',1]]),'H');const x=XLSX.write(wb,{bookType:'xlsx',type:'array'});
      return {pdf:b.size,xlsx:x.byteLength};})()""")
    chk(r['pdf']>500,'Se genera un PDF de prueba',r)
    chk(r['xlsx']>500,'Se genera un Excel de prueba',r)
    with pg.expect_download(timeout=15000) as dl:
        pg.evaluate("exportExcel(V[0].id)")
    chk(dl.value.suggested_filename.endswith('.xlsx'),'exportExcel descarga un .xlsx',dl.value.suggested_filename)
    pg.wait_for_timeout(500)
    chk(not E,'Sin violaciones CSP ni errores JS',E[:5])
    br.close()
H.fin()
