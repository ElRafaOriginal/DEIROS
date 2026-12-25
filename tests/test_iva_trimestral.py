# PR 8 · Resumen trimestral de IVA para la gestoría (PDF y Excel), desde la tarjeta «IVA» de Negocio.
# Comprueba: selectores de trimestre (1T–4T) y año con el trimestre y año del mes que se ve en Negocio por defecto, años con datos (main y archivados)
# y el año en curso; cálculo del trimestre con Bizum, transferencia, tarjeta, efectivo, plataforma y sin método, pago dividido (payParts), fianza y
# fianza retenida fuera, coche en gestión (IVA sobre el alquiler completo), cancelado con penalización cobrada; el IVA a declarar de cada mes y del
# trimestre coincide al céntimo con la tarjeta mensual de Negocio; trimestre de un año archivado (archive_YYYY) sin duplicar ids que están en main;
# aviso si el archivo no se pudo cargar; PDF (nombre, datos de empresa, 3 meses + total, desglose por método, reglas, márgenes) y Excel (nombre, hojas
# «Resumen» y «Detalle», cifras y totales); trimestre sin cobros; botones y selectores ≥ 44 px; 390 y 1280 px, claro y oscuro; sin errores JS ni de CSP.
# Datos inventados (PRUEBA). Firebase simulado en memoria. Fecha fija: 20/11/2026 (Madrid). Uso: python3 tests/test_iva_trimestral.py
import sys,os,re,json,copy,zipfile,subprocess,tempfile
import xml.etree.ElementTree as ET
from fractions import Fraction
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'test_iva_negocio.py'),encoding='utf-8').read()
SETUP=src[src.index('SETUP=r"""')+len('SETUP=r"""'):];SETUP=SETUP[:SETUP.index('"""')]
# Pago dividido en el mismo escenario: alquiler K de 300 € (100 efectivo + 200 transferencia) en octubre
DIV=r"""(()=>{const v1=V.find(v=>v.id==='v1');const b={id:'K',startDate:'2026-10-05',startTime:'10:00',endDate:'2026-10-08',endTime:'10:00',platform:'sinapp',amount:300,
  clientName:'PRUEBA K',finance:[],extras:[],fianza:0,abonoReserva:300,cobrado:true,paid:true,payMethod:'efectivo',payParts:[{m:'efectivo',a:100},{m:'transferencia',a:200}]};
  v1.bookings.push(b);proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v1.finances.push(e));_invalidateRsCache&&_invalidateRsCache();return true;})()"""
def iva(x):return float(round(Fraction(x)*21/121*100)/100)
def r2(x):return round(x+1e-9,2)

def xlsx(path):
    """Lee un .xlsx con la biblioteca estándar: {hoja: [[celdas...]]} (números como float, texto como str)."""
    z=zipfile.ZipFile(path);ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    ss=[]
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si',ns):
            ss.append(''.join(t.text or '' for t in si.iter('{%s}t'%ns['m'])))
    wb=ET.fromstring(z.read('xl/workbook.xml'))
    rels=ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    rmap={r.get('Id'):r.get('Target') for r in rels}
    out={}
    for s in wb.find('m:sheets',ns):
        rid=s.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')
        tgt=rmap[rid].lstrip('/');tgt=tgt if tgt.startswith('xl/') else 'xl/'+tgt
        rows=[]
        for row in ET.fromstring(z.read(tgt)).iter('{%s}row'%ns['m']):
            cells={}
            for c in row.findall('m:c',ns):
                ref=c.get('r');col=0
                for ch in re.match(r'[A-Z]+',ref).group(0):col=col*26+ord(ch)-64
                t=c.get('t');v=c.find('m:v',ns)
                if t=='s':val=ss[int(v.text)]
                elif t=='inlineStr':val=''.join(x.text or '' for x in c.iter('{%s}t'%ns['m']))
                elif v is None:val=None
                elif t in ('str',):val=v.text
                else:
                    try:val=float(v.text)
                    except:val=v.text
                cells[col-1]=val
            rows.append([cells.get(i) for i in range(max(cells)+1)] if cells else [])
        out[s.get('name')]=rows
    return out

def pdf_text(path):
    import pdfplumber
    with pdfplumber.open(path) as pdf:return '\n'.join((p.extract_text() or '') for p in pdf.pages),len(pdf.pages)
def pdf_margenes(path):
    """Nada a menos de 25 mm del borde izquierdo ni más allá de 198 mm (como test_pdf_margenes)."""
    import pdfplumber
    MM=72/25.4;mal=[]
    with pdfplumber.open(path) as pdf:
        for n,p in enumerate(pdf.pages,1):
            objs=[c for c in p.chars if c['text'].strip()]+p.lines+p.curves+[i for i in p.images]
            objs+=[r for r in p.rects if r.get('stroke') or not (r.get('fill') and r.get('non_stroking_color') in (1,(1,1,1),[1,1,1]))]
            for o in objs:
                if o['x0']<24.5*MM or o['x1']>198.5*MM:mal.append('p%d %.1f–%.1f mm'%(n,o['x0']/MM,o['x1']/MM))
    return mal

def bajar(pg,sel,dest):
    with pg.expect_download(timeout=25000) as dl:pg.click(sel)
    d=dl.value;d.save_as(dest);return d.suggested_filename

UI="""(()=>{const g=id=>{const e=document.getElementById(id);if(!e)return null;const r=e.getBoundingClientRect();return {v:e.value,h:r.height,w:r.width,dentro:r.right<=innerWidth+1&&r.left>=-1,ops:e.options?[...e.options].map(o=>o.value):[],txt:e.options?[...e.options].map(o=>o.textContent):[]};};
  const card=document.getElementById('nbIva');return {q:g('ivaTriQ'),y:g('ivaTriY'),pdf:g('ivaTriPdf'),xls:g('ivaTriXls'),txt:(document.getElementById('nbIvaT')||{}).innerText||'',
  cardTxt:card?card.innerText:'',desborde:document.documentElement.scrollWidth>innerWidth+1};})()"""

def elegir(pg,q=None,y=None):
    if q is not None:pg.select_option('#ivaTriQ',str(q))
    if y is not None:pg.select_option('#ivaTriY',str(y))
    pg.wait_for_timeout(200)

def caso_principal(br,w,h,theme,base,modo):
    kw={'viewport':{'width':w,'height':h}}
    pass
    ctx,pg=H.open_app(br,theme=theme,accept_downloads=True,**kw)
    J=lambda js,a=None:pg.evaluate(js,a)
    J(SETUP);J(DIV)
    J("nav('biz');setBizFM('2026-11')");pg.wait_for_timeout(500)
    u=J(UI)
    chk(u['q'] and u['y'],modo+' · la tarjeta IVA tiene selectores de trimestre y año',u['txt'])
    if not u['q']:ctx.close();return
    chk(u['q']['txt']==['1T','2T','3T','4T'],modo+' · trimestres 1T, 2T, 3T y 4T',u['q']['txt'])
    chk(u['q']['v']=='4' and u['y']['v']=='2026',modo+' · por defecto, el trimestre y año del mes de Negocio (noviembre 2026 → 4T 2026)',(u['q']['v'],u['y']['v']))
    chk('2026' in u['y']['ops'],modo+' · el año en curso está entre los años',u['y']['ops'])
    chk(all(u[k]['h']>=44 for k in ('q','y','pdf','xls')),modo+' · selectores y botones de 44 px o más',[u[k]['h'] for k in ('q','y','pdf','xls')])
    chk(all(u[k]['dentro'] for k in ('q','y','pdf','xls')) and not u['desborde'],modo+' · todo cabe en la pantalla, sin desbordes')
    chk('Resumen trimestral para la gestoría' in u['txt'] and 'PDF' in u['txt'] and 'Excel' in u['txt'],modo+' · título y botones PDF y Excel',u['txt'])
    # la tarjeta mensual no cambia
    chk('A DECLARAR' in u['cardTxt'].upper() and 'Beneficio mixto (real)' in u['cardTxt'],modo+' · la tarjeta mensual sigue igual',u['cardTxt'][:200])
    J("setBizFM('2026-02')");pg.wait_for_timeout(300);u=J(UI)
    chk(u['q']['v']=='1' and u['y']['v']=='2026',modo+' · al cambiar a febrero, por defecto 1T 2026',(u['q']['v'],u['y']['v']))
    chk('Sin cobros en este trimestre' in u['txt'],modo+' · trimestre sin cobros: aviso limpio',u['txt'])
    J("setBizFM('2026-11')");pg.wait_for_timeout(300)
    # ── cálculo 4T ──
    T=J("_ivaTriCalc(2026,4)")
    mens=[J("_ivaMes('%s')"%m) for m in ('2026-10','2026-11','2026-12')]
    chk(all(abs(T['meses'][i]['iva']-mens[i]['mix'])<0.001 for i in range(3)),'4T: el IVA a declarar de cada mes es el de la tarjeta mensual',([f['iva'] for f in T['meses']],[m['mix'] for m in mens]))
    chk(abs(T['total']['iva']-sum(m['mix'] for m in mens))<0.001,'4T: el total del trimestre = suma de los 3 meses de Negocio',T['total']['iva'])
    chk(abs(T['meses'][0]['iva']-iva(200))<0.001,'Octubre: pago dividido 100 efectivo + 200 transferencia → IVA solo de 200 €',T['meses'][0])
    chk(abs(T['meses'][0]['con']-200)<0.001 and abs(T['meses'][0]['sin']-100)<0.001,'Octubre: cobrado con IVA 200 y sin IVA 100',T['meses'][0])
    nov_con=300+300+300+100+200+100+300+300+50  # A bizum, T tarjeta, D 300 bizum + 100 transf, E 200 transf, G bizum, M gestión bizum, H penalización transf
    chk(abs(T['meses'][1]['con']-nov_con)<0.001,'Noviembre: cobrado con IVA = %.2f (Bizum, transferencia y tarjeta; gestión sobre el alquiler completo)'%nov_con,T['meses'][1]['con'])
    chk(abs(T['meses'][1]['sin']-(300+300+50+20+300))<0.001,'Noviembre: cobrado sin IVA = 970 (efectivo, plataforma, sin método)',T['meses'][1]['sin'])
    chk(abs(T['meses'][1]['gest']-iva(300))<0.001,'Noviembre: IVA de coches en gestión sobre el alquiler completo (52,07)',T['meses'][1]['gest'])
    for f in T['meses']+[T['total']]:
        chk(abs(f['base']+f['iva']-f['con'])<0.001,'%s: base + IVA = cobrado con IVA'%(f.get('nombre','total')),(f['base'],f['iva'],f['con']))
    mt={m['nombre']:m for m in T['metodos']}
    chk(abs(mt['Transferencia']['importe']-640)<0.001 and abs(mt['Bizum']['importe']-1300)<0.001 and abs(mt['Efectivo']['importe']-450)<0.001,'Desglose por método del trimestre (transferencia 640, Bizum 1300, efectivo 450)',{k:v['importe'] for k,v in mt.items()})
    chk(mt['Bizum']['iva'] and mt['Transferencia']['iva'] and mt['Tarjeta']['iva'] and not mt['Efectivo']['iva'] and not mt['Plataforma']['iva'] and not mt['Sin indicar']['iva'],'Desglose: indica qué métodos llevan IVA')
    dk=[d for d in T['detalle'] if d['cliente']=='PRUEBA K']
    chk(len(dk)==1 and 'Efectivo' in dk[0]['metodos'] and 'Transferencia' in dk[0]['metodos'] and abs(dk[0]['con']-200)<0.001 and abs(dk[0]['sin']-100)<0.001,'Detalle: el pago dividido sale en una fila con sus dos métodos',dk)
    chk(not any('ianza' in d['concepto'] for d in T['detalle']),'Detalle: ni la fianza ni la fianza retenida aparecen',[d['concepto'] for d in T['detalle']])
    chk(any(d['concepto'].startswith('Penalización') and d['con']==50 for d in T['detalle']),'Detalle: cancelado con penalización cobrada (transferencia)')
    chk(any(d['gestion'] and d['cliente']=='PRUEBA M' for d in T['detalle']),'Detalle: el coche en gestión va marcado')
    chk(any(d['concepto']=='Ampliación' and d['mes']=='2026-12' for d in T['detalle']),'Detalle: la ampliación va en su mes con su concepto')
    chk(any(d['concepto'].startswith('Extra: Silla') for d in T['detalle']),'Detalle: cada extra con su concepto')
    # ── PDF y Excel 4T ──
    tmp=tempfile.mkdtemp(prefix='iva_tri_')
    elegir(pg,4,2026)
    fn=bajar(pg,'#ivaTriPdf',os.path.join(tmp,'t.pdf'))
    chk(fn=='DEIROS_IVA_4T_2026.pdf',modo+' · nombre del PDF: DEIROS_IVA_4T_2026.pdf',fn)
    txt,npg=pdf_text(os.path.join(tmp,'t.pdf'))
    for s in ['Resumen trimestral de IVA — 4T 2026','octubre–diciembre','DEIROS','B00000000','C/ Ejemplo 12','Octubre','Noviembre','Diciembre','Total trimestre','DESGLOSE POR MÉTODO DE PAGO','Bizum','Transferencia','Tarjeta','Efectivo','Plataforma','Sin indicar','REGLAS APLICADAS','21/121','fianzas','alquiler completo']:
        chk(s in txt,modo+' · el PDF contiene «%s»'%s)
    tot4='%.2f'%T['total']['iva']
    chk(tot4.replace('.',',') in txt,modo+' · el PDF muestra el IVA a declarar del trimestre (%s)'%tot4)
    chk('338,43 €' in txt,modo+' · el PDF muestra el IVA de noviembre (338,43 €)')
    mal=pdf_margenes(os.path.join(tmp,'t.pdf'))
    chk(not mal,modo+' · PDF dentro de los márgenes de impresión (25 mm izquierda, 13 mm derecha)',mal[:5])
    fn=bajar(pg,'#ivaTriXls',os.path.join(tmp,'t.xlsx'))
    chk(fn=='DEIROS_IVA_4T_2026.xlsx',modo+' · nombre del Excel: DEIROS_IVA_4T_2026.xlsx',fn)
    X=xlsx(os.path.join(tmp,'t.xlsx'))
    chk(list(X.keys())==['Resumen','Detalle'],modo+' · el Excel tiene las hojas «Resumen» y «Detalle»',list(X.keys()))
    R=X.get('Resumen',[])
    fila=lambda rows,lab:[r for r in rows if r and r[0]==lab]
    chk(any(r and r[0]=='NIF/CIF' and r[1]=='B00000000' for r in R),modo+' · Excel Resumen: datos de empresa')
    chk(any(r and r[0]=='Trimestre' and str(r[1]).startswith('4T 2026') for r in R),modo+' · Excel Resumen: trimestre y año')
    nv=fila(R,'Noviembre 2026')
    chk(nv and [r2(x) for x in nv[0][1:5]]==[r2(T['meses'][1]['con']),r2(T['meses'][1]['base']),r2(T['meses'][1]['iva']),r2(T['meses'][1]['sin'])],modo+' · Excel Resumen: fila de noviembre exacta',nv)
    tt=fila(R,'Total trimestre')
    chk(tt and [r2(x) for x in tt[0][1:5]]==[r2(T['total'][k]) for k in ('con','base','iva','sin')],modo+' · Excel Resumen: total del trimestre exacto',tt)
    bz=fila(R,'Bizum')
    chk(bz and r2(bz[0][5])==1300,modo+' · Excel Resumen: desglose por método',bz)
    D=X.get('Detalle',[])
    chk(D and D[0][:3]==['Mes','Fecha','Cliente'] and 'Método(s) de pago' in D[0],modo+' · Excel Detalle: cabecera',D and D[0])
    chk(len(D)==len(T['detalle'])+2,modo+' · Excel Detalle: una fila por concepto cobrado (%d) + total'%len(T['detalle']),len(D))
    chk(D and D[-1][0].startswith('Total trimestre') and [r2(x) for x in D[-1][8:12]]==[r2(T['total'][k]) for k in ('con','base','iva','sin')],modo+' · Excel Detalle: fila de totales = resumen',D and D[-1])
    # trimestre vacío: se genera igual, a cero
    elegir(pg,1,2026)
    fn=bajar(pg,'#ivaTriPdf',os.path.join(tmp,'v.pdf'))
    txt,_=pdf_text(os.path.join(tmp,'v.pdf'))
    chk(fn=='DEIROS_IVA_1T_2026.pdf' and 'Sin cobros en este trimestre' in txt,modo+' · trimestre sin cobros: el PDF se genera a cero y lo indica',fn)
    fn=bajar(pg,'#ivaTriXls',os.path.join(tmp,'v.xlsx'))
    X=xlsx(os.path.join(tmp,'v.xlsx'))
    tt=fila(X.get('Resumen',[]),'Total trimestre')
    chk(fn=='DEIROS_IVA_1T_2026.xlsx' and tt and all(abs(x)<0.001 for x in tt[0][1:5]),modo+' · trimestre sin cobros: el Excel se genera a cero',(fn,tt))
    if H.CAPTURAS:
        elegir(pg,4,2026);J("document.getElementById('nbIva').scrollIntoView({block:'start'});0");pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(H.CAPTURAS,'iva-trimestral-%s.png'%modo.replace(' ','_').replace('/','_')))
    chk(not H.ERRS,modo+' · sin errores JS ni de CSP',H.ERRS[:5])
    ctx.close()

def archivo():
    b=lambda i,s,e,cl,x=None:dict({'id':i,'startDate':s,'startTime':'10:00','endDate':e,'endTime':'10:00','platform':'sinapp','amount':242,'clientName':cl,'finance':[],'extras':[],
        'fianza':0,'abonoReserva':242,'cobrado':True,'paid':True,'returned':True,'delivered':True},**(x or {}))
    a1=b('AR1','2025-02-03','2025-02-06','PRUEBA Archivado Bizum',{'payMethod':'bizum'})
    a2=b('AR2','2025-03-10','2025-03-12','PRUEBA Archivado Efectivo',{'payMethod':'efectivo','amount':121,'abonoReserva':121})
    dup=b('AR3','2025-01-10','2025-01-12','PRUEBA duplicado archivo',{'payMethod':'bizum','amount':9999,'abonoReserva':9999})
    return {'users/demo/data/archive_2025':{'year':2025,'vehicles':[{'id':'v1','name':'Ford Focus','plate':'0000AAA','bookings':[a1,a2,dup],'finances':[]}],'bizFinances':[],'quotes':[]}}
MAIN_DUP=r"""(()=>{const v1=V.find(v=>v.id==='v1');const b={id:'AR3',startDate:'2025-01-10',startTime:'10:00',endDate:'2025-01-12',endTime:'10:00',platform:'sinapp',amount:121,
  clientName:'PRUEBA Main',finance:[],extras:[],fianza:0,abonoReserva:121,cobrado:true,paid:true,returned:true,payMethod:'tarjeta'};v1.bookings.push(b);
  proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v1.finances.push(e));_invalidateRsCache&&_invalidateRsCache();return true;})()"""

def caso_archivo(br):
    D=H.datos()
    v1=[v for v in D['vehicles'] if v['id']=='v1'][0]
    md={'id':'AR3','startDate':'2025-01-10','startTime':'10:00','endDate':'2025-01-12','endTime':'10:00','platform':'sinapp','amount':121,'clientName':'PRUEBA Main','finance':[],'extras':[],'fianza':0,'abonoReserva':121,'cobrado':True,'paid':True,'returned':True,'payMethod':'tarjeta'}
    v1['bookings'].append(md)
    ctx,pg=H.open_app(br,data=D,actas=archivo(),accept_downloads=True)
    J=lambda js,a=None:pg.evaluate(js,a)
    J("nav('biz');setBizFM('2026-11')");pg.wait_for_timeout(500)
    u=J(UI)
    chk('2025' in u['y']['ops'] and '2026' in u['y']['ops'],'Archivo: el año archivado 2025 y el actual están en el selector de año',u['y']['ops'])
    elegir(pg,1,2025)
    T=J("_ivaTriCalc(2025,1)")
    mens=[J("_ivaMes('%s')"%m)['mix'] for m in ('2025-01','2025-02','2025-03')]
    chk(abs(T['meses'][1]['con']-242)<0.001 and abs(T['meses'][1]['iva']-iva(242))<0.001,'Archivo: febrero 2025 incluye el alquiler archivado por Bizum (242 €)',T['meses'][1])
    chk(abs(T['meses'][2]['sin']-121)<0.001 and T['meses'][2]['iva']==0,'Archivo: marzo 2025, alquiler archivado en efectivo, sin IVA',T['meses'][2])
    chk(abs(T['meses'][0]['con']-121)<0.001,'Archivo: id en main y en el archivo: manda main (121 € tarjeta), sin duplicar',T['meses'][0])
    chk(not any('duplicado' in d['cliente'] for d in T['detalle']),'Archivo: la copia del archivo del id repetido no aparece')
    chk(all(abs(T['meses'][i]['iva']-mens[i])<0.001 for i in range(3)),'Archivo: coincide con las tarjetas mensuales de 2025',([f['iva'] for f in T['meses']],mens))
    tmp=tempfile.mkdtemp(prefix='iva_tri_ar_')
    fn=bajar(pg,'#ivaTriXls',os.path.join(tmp,'a.xlsx'))
    X=xlsx(os.path.join(tmp,'a.xlsx'))
    tt=[r for r in X.get('Resumen',[]) if r and r[0]=='Total trimestre']
    chk(fn=='DEIROS_IVA_1T_2025.xlsx' and tt and abs(tt[0][3]-r2(sum(mens)))<0.001,'Archivo: Excel del 1T 2025 con el total de los 3 meses',(fn,tt))
    chk(any(r and 'PRUEBA Archivado Bizum' in r for r in X.get('Detalle',[])),'Archivo: el detalle del Excel incluye el alquiler archivado')
    ctx.close()
    # archivo no cargado
    ctx,pg=H.open_app(br,data=D,actas=archivo())
    J=lambda js,a=None:pg.evaluate(js,a)
    J("""(()=>{V.forEach(v=>{v.bookings=(v.bookings||[]).filter(b=>!_ARCH.b.has(b.id));v.finances=(v.finances||[]).filter(f=>!_ARCH.f.has(f.id));});
      _ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()};_archOrph={};_archState='error';})()""")
    J("nav('biz');setBizFM('2026-11')");pg.wait_for_timeout(400)
    elegir(pg,1,2025)
    u=J(UI)
    chk('No se ha podido cargar el historial archivado' in u['txt'],'Archivo no cargado: aviso discreto en el bloque trimestral',u['txt'])
    chk(J("_ivaTriCalc(2025,1).archivoMal") is True,'Archivo no cargado: el cálculo lo marca')
    chk(not H.ERRS,'Archivo: sin errores JS ni de CSP',H.ERRS[:5])
    ctx.close()

import inspect
sig=inspect.signature(H.new_context)
with H.playwright() as p:
    br=H.launch(p)
    casos=[(390,844,'dark','/','móvil 390 oscuro'),(1280,900,'dark','/','escritorio 1280 oscuro'),(1280,900,'light','/','escritorio 1280 claro'),(390,844,'light','/','móvil 390 claro')]
    if 'base' in sig.parameters:casos.append((1280,900,'dark','/DEIROS/','escritorio /DEIROS/'))
    for c in casos:caso_principal(br,*c)
    caso_archivo(br)
    br.close()
H.fin()
