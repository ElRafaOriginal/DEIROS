# SRI de Firebase y CSP por meta (auditoría S2, #179). Lee index.html y abre la app con el arnés (390 px, oscuro):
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
chk(len(re.findall(r'firebasejs/',SRC))==3,'Solo hay los 3 scripts de Firebase')
mm=re.findall(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)"',SRC)
chk(len(mm)==1,'Hay un <meta> de Content-Security-Policy')
csp=mm[0] if mm else ''
D={}
for p in [x.strip() for x in csp.split(';') if x.strip()]:
    t=p.split();D[t[0]]=t[1:]
for dr,vals in (('script-src',["'unsafe-inline'","'wasm-unsafe-eval'",'blob:','https://www.gstatic.com','https://cdnjs.cloudflare.com','https://cdn.jsdelivr.net']),
                ('style-src',["'unsafe-inline'",'https://fonts.googleapis.com']),
                ('font-src',['https://fonts.gstatic.com','data:']),
                ('img-src',['data:','blob:']),
                ('connect-src',['https://*.googleapis.com','wss://*.googleapis.com','https://raw.githubusercontent.com','https://waygo-fleet.firebaseapp.com','https://cdn.jsdelivr.net']),
                ('frame-src',['https://waygo-fleet.firebaseapp.com']),('worker-src',['blob:'])):
    for v in vals:chk(v in D.get(dr,[]),'CSP %s permite %s'%(dr,v))
chk("'unsafe-eval'" not in csp,"CSP sin 'unsafe-eval'")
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
