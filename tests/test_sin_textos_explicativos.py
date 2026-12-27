# PR 22 · Quitar textos explicativos que sobran (petición de Rafael, 27/12/2026).
# Comprueba:
#  · en el código (index.html, js/*.js, css/estilos.css) ya no están los textos quitados;
#  · renderizados (Playwright, 390 y 1280 px, en / y en /DEIROS/): Resumen, Negocio (también con IVA de coches en gestión) y Analítica
#    ya no muestran los párrafos «Qué incluye…», «Por eso puede no coincidir…», la aclaración del IVA aproximado ni la nota de IVA de gestión;
#  · la línea bajo el importe de «Resultado flota» es «Margen … % · … alq. este mes» (sin «Incl. coches en gestión (parte del propietario)»);
#  · se mantienen: el aviso de conductor menor de 26 años, la marca corta «aprox.» del IVA en Analítica y la línea de tramos de km
#    en el PDF del presupuesto (es para el cliente). Las cifras no cambian.
# Datos inventados marcados PRUEBA. Firebase simulado en memoria. Uso: python3 tests/test_sin_textos_explicativos.py
import sys,os,re,base64,tempfile,inspect
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
from harness import d
chk=H.chk
REPO=H.REPO
TMP=tempfile.mkdtemp(prefix='pr22_')
CAPTURAS=os.environ.get('DEIROS_CAPTURAS','')

QUITADOS=[
    'Qué incluye: ingresos menos gastos',
    'Por eso puede no coincidir',
    'Qué incluye el beneficio del mes',
    'Qué incluye el beneficio neto',
    'Incl. coches en gestión',
    'es una estimación aproximada',
    'El IVA real según la forma de pago',
    'de IVA de coches en gestión: se calcula',
    'de IVA de coches en gestión, calculado solo',
    'aclResumen','aclNegocio','aclAnalitica','aclIvaAnalitica',
]
# ── 1. Código ──
SRC=['index.html','css/estilos.css']+sorted('js/'+f for f in os.listdir(os.path.join(REPO,'js')) if f.endswith('.js'))
TODO=''.join(open(os.path.join(REPO,f),encoding='utf-8').read() for f in SRC)
for t in QUITADOS+['mes-acl','an-iva-acl','nb-ivn']:
    chk(t not in TODO,'Código: ya no aparece «%s»'%t,[f for f in SRC if t in open(os.path.join(REPO,f),encoding='utf-8').read()])
chk('sin IVA (aprox.)' in TODO,'Código: Analítica conserva «sin IVA (aprox.)»')
chk('Tramos (todo el paquete al precio de su tramo): ' in open(os.path.join(REPO,'js/pdf_excel.js'),encoding='utf-8').read(),'Código: el PDF del presupuesto conserva la línea de tramos de km')

def datos():
    D=H.datos()
    for v in D['vehicles']:
        for b in v.get('bookings',[]):
            if not str(b.get('clientName','')).startswith('PRUEBA'):b['clientName']='PRUEBA '+str(b.get('clientName',''))
    # Coche en gestión cobrado con tarjeta: la tarjeta IVA de Negocio mostraba la nota de IVA de gestión
    v2=[v for v in D['vehicles'] if v['id']=='v2'][0]
    v2['bookings'][0]['payMethod']='tarjeta'
    D['vehicles'].append({'id':'v7','name':'Kia PRUEBA','plate':'9999ZZZ','model':'Rio','year':2020,'vtype':'own','color':'#8B5CF6','vehicle_type':'turismo',
        'fuel':'Gasolina','km':10000,'tankL':45,'finances':[],'bookings':[]})
    D['quotes'].append({'id':'qn','num':'PRE-2026-QN','vehicleId':'v1','clientName':'Cliente PRUEBA KM','clientId':'','createdAt':d(-3)+'T10:00:00',
        'startDate':d(25),'startTime':'10:00','endDate':d(33),'endTime':'10:00','dur':8,'baseAmount':100,'extras':[{'id':'exKmPack','label':'Paquete 575 km (575 km × 0,14€/km)','amount':80.5,'km':575}],
        'extrasAmount':80.5,'discount':0,'fianza':200,'status':'pendiente','totalAmount':180.5,'notes':'PRUEBA','kmV':2})
    return D

def pdf_text(pg,fn):
    b64=pg.evaluate("""async fn=>{await ensureLib('jspdf');let out=null;const s=window._savePDF;window._savePDF=(doc)=>{out=doc.output('datauristring');};
      try{await eval(fn);}finally{window._savePDF=s;}return out;}""",fn)
    if not b64:return ''
    import pdfplumber
    f=os.path.join(TMP,'q%d.pdf'%len(os.listdir(TMP)))
    open(f,'wb').write(base64.b64decode(b64.split(',',1)[1]))
    with pdfplumber.open(f) as pdf:
        return '\n'.join((p.extract_text() or '') for p in pdf.pages)

VIS=r"""(()=>{const t=document.body.innerText.replace(/\s+/g,' ');return t;})()"""
PANTALLAS=[('Resumen','nav("dashboard")'),('Alquileres','nav("rentals")'),('Flota','nav("vehicles")'),('Presupuestos','nav("contracts")'),('Agenda','nav("agenda")'),
           ('Negocio','nav("biz")'),('Propietarios','nav("owners")'),('Archivo','nav("archive")'),('Clientes','nav("clients")'),('Analítica','nav("analytics")'),('Presupuestos (ofertas)','nav("quotes")')]
FRASES=['Qué incluye','puede no coincidir','Incl. coches en gestión','estimación aproximada','El IVA real según la forma de pago','de IVA de coches en gestión']

def run(br,w,path='/'):
    errs=[]
    kw={'viewport':{'width':w,'height':900 if w>500 else 844}}
    if 'base' in inspect.signature(H.new_context).parameters:kw['base']=path
    ctx,pg=H.open_app(br,data=datos(),errs=errs,tag=path.strip('/') or 'raiz',**kw)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=500:pg.wait_for_timeout(ms)
    tag='%d px %s'%(w,path)
    # ── 2. Ninguna pantalla muestra los textos quitados ──
    for nombre,js in PANTALLAS:
        J(js);W()
        t=J(VIS)
        mal=[f for f in FRASES if f in t]
        chk(not mal,'%s · %s: sin textos explicativos quitados'%(tag,nombre),mal)
        chk(J("document.querySelectorAll('.mes-acl,.nb-ivn').length")==0,'%s · %s: sin párrafos aclaratorios (.mes-acl / .nb-ivn)'%(tag,nombre))
    # ── 3. Resumen: línea de «Resultado flota» ──
    J("nav('dashboard')");W()
    nota=J("(document.querySelector('.dh-res .dh-note')||{}).innerText||''").replace('\u00a0',' ').strip()
    chk(re.fullmatch(r'Margen \d+ % · \d+ alq\. este mes',nota) is not None,'%s · Resumen: la línea de «Resultado flota» es «Margen … %% · … alq. este mes»'%tag,nota)
    chk(J("document.querySelector('.dh-res').innerText").find('parte del propietario')<0,'%s · Resumen: «Resultado flota» ya no dice «parte del propietario»'%tag)
    if CAPTURAS:
        J("document.querySelector('.dh-res').scrollIntoView({block:'start'});0");W(200)
        pg.screenshot(path=os.path.join(CAPTURAS,'pr22-resumen-%d-%s.png'%(w,path.strip('/') or 'raiz')))
    # ── 4. Negocio: tarjeta IVA sin la nota, cifras iguales ──
    J("nav('biz')");W()
    c=J("(()=>{const c=document.getElementById('nbIva');if(!c)return null;return {txt:c.innerText,dec:c.querySelector('.dh-mg b').textContent,rows:[...c.querySelectorAll('.nb-ivl b')].map(b=>b.textContent)};})()")
    g=J("_ivaMes(new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')).gest")
    chk(g and g>0,'%s · Negocio: hay IVA de coches en gestión este mes (antes salía la nota)'%tag,g)
    chk(c and 'IVA de coches en gestión' not in c['txt'],'%s · Negocio: la tarjeta IVA ya no lleva la nota de los coches en gestión'%tag,c and c['txt'])
    mix=J("_ivaMes(new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')).mix")
    num=lambda s:float(re.sub(r'[^0-9,\-]','',s.replace('\u00a0','')).replace(',','.') or 'nan')
    chk(c and abs(num(c['dec'])-mix)<0.011,'%s · Negocio: el IVA a declarar de la tarjeta sigue siendo el calculado'%tag,[c and c['dec'],mix])
    if CAPTURAS:
        J("document.getElementById('nbIva').scrollIntoView({block:'center'});0");W(200)
        pg.screenshot(path=os.path.join(CAPTURAS,'pr22-negocio-iva-%d-%s.png'%(w,path.strip('/') or 'raiz')))
    # ── 5. Analítica: marca «aprox.» sin párrafo ──
    J("nav('analytics')");W()
    si=J("(document.querySelector('.an-si')||{}).textContent||''")
    esp=J("(()=>{const X=new Map(),A=V.filter(v=>!v.archived),R=_anRange(A,X),S=_anStatsN(A,R.ms,X,_anGen());return 'sin IVA (aprox.) '+fmt(S.sin);})()")
    chk(si.strip()==esp.strip() and '(aprox.)' in si,'%s · Analítica: sigue «sin IVA (aprox.)» con la misma cifra'%tag,[si,esp])
    if CAPTURAS:
        pg.screenshot(path=os.path.join(CAPTURAS,'pr22-analitica-%d-%s.png'%(w,path.strip('/') or 'raiz')))
    # ── 6. Aviso de menor de 26 años ──
    J("closeSheet();openV('v7');openNewRental();0");W(700)
    J("([s,e,n,b])=>{const g=id=>document.getElementById(id);g('rSD').value=s;g('rED').value=e;g('rAmt').value='90';g('rClientPicker').value=n;g('rCN').value=n;g('rClBirth').value=b;}",
      [d(60),d(62),'Leo PRUEBA Joven','2002-03-03'])
    J("_clStatusUpd('rClientPicker');0");W(300)
    st=J("(document.getElementById('rClStatus')||{}).innerText||''")
    chk('Menor de 26 en la fecha de inicio (24 años): necesitas confirmar para alquilar' in st,'%s · sigue el aviso de conductor menor de 26 años'%tag,st)
    J("try{closeSheet()}catch(e){}");W(200)
    # ── 7. PDF del presupuesto: línea de tramos de km ──
    T=pdf_text(pg,"generateQuotePDF('qn')")
    chk('Tramos (todo el paquete al precio de su tramo):' in T and 'PAQUETES DE KM EXTRA' in T,'%s · el PDF del presupuesto conserva la línea de tramos de km'%tag,T[:0] or [l for l in T.split('\n') if 'ramo' in l])
    chk(not errs,'%s · sin errores JS ni de CSP'%tag,errs[:5])
    ctx.close()

with H.playwright() as p:
    br=H.launch(p)
    casos=[(390,'/'),(1280,'/')]
    if 'base' in inspect.signature(H.new_context).parameters:casos+=[(390,'/DEIROS/'),(1280,'/DEIROS/')]
    for w,path in casos:run(br,w,path)
    br.close()
H.fin()
