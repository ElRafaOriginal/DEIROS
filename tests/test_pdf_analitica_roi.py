# PR 23 · Informe PDF de Analítica: porcentaje de beneficio total destacado y ROI de los vehículos en propiedad (petición de Rafael, 28/12/2026).
# Comprueba, generando el PDF con generateAnalyticsPDF y leyéndolo con pdfplumber:
#  · página 1 (Resumen): el margen del período (_anMgT: beneficio neto / ingresos) aparece grande junto al importe de «Beneficio neto»,
#    ya no en letra pequeña al lado de «sin IVA (aprox.)»; sigue en la Comparativa y en el TOTAL de Coches; sin ingresos, «-» (sin NaN/Infinity);
#  · bloque «ROI DE VEHÍCULOS EN PROPIEDAD»: cada coche propio con compra (purchase_price), beneficio del período (s.ben), ROI del período,
#    beneficio acumulado (tInc − tExp) y ROI acumulado; los coches en gestión no salen; fila TOTAL con los propios que tienen precio de compra;
#  · propio sin purchase_price (vacío, 0 o sin el campo): «-» en compra y ROI, y el TOTAL suma solo los que tienen precio;
#  · ningún propio con precio de compra: «-» en inversión y ROI del TOTAL;
#  · filtro solo con coches en gestión: el bloque no aparece;
#  · sin párrafos explicativos nuevos en el bloque.
# Datos inventados marcados PRUEBA. Firebase simulado en memoria. Uso: python3 tests/test_pdf_analitica_roi.py
import sys,os,re,base64,tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
TMP=tempfile.mkdtemp(prefix='pr23_roi_')

def scen(modo):
    # modo: 'mixto' (2 propios con compra, 1 sin compra, 1 en gestión) · 'sincompra' (propios sin precio) · 'gestion' (solo gestión)
    return r"""(()=>{
 const mk=(id,s,e,cl,amt)=>Object.assign({id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:'sinapp',amount:amt,clientName:cl,finance:[],extras:[],returned:true,delivered:true});
 const A={id:'a1',name:'Alfa PRUEBA',plate:'0001PRA',model:'Alfa',year:2020,vtype:'own',purchase_price:10000,vehicle_type:'turismo',color:'#8B5CF6',
   bookings:[mk('a01','2025-06-02','2025-06-07','Cliente PRUEBA Uno',500),mk('a02','2026-03-01','2026-03-11','Cliente PRUEBA Uno',800),mk('a03','2026-07-05','2026-07-10','Cliente PRUEBA Dos',450)],
   finances:[{id:'af1',type:'expense',amount:150,date:'2026-03-04',category:'Mantenimiento'},{id:'af2',type:'expense',amount:300,date:'2025-06-10',category:'Seguro'}]};
 const B={id:'b1',name:'Beta PRUEBA',plate:'0002PRB',model:'Beta',year:2021,vtype:'own',purchase_price:'5000',vehicle_type:'turismo',color:'#8B5CF6',
   bookings:[mk('b01','2026-05-10','2026-05-15','Cliente PRUEBA Tres',300)],
   finances:[{id:'bf1',type:'expense',amount:100,date:'2026-05-12',category:'Limpieza'}]};
 const C={id:'c1',name:'Gamma PRUEBA',plate:'0003PRC',model:'Gamma',year:2019,vtype:'own',purchase_price:'',vehicle_type:'l1h1',color:'#8B5CF6',
   bookings:[mk('c01','2026-04-01','2026-04-06','Cliente PRUEBA Cuatro',250)],finances:[]};
 const D={id:'d1',name:'Delta PRUEBA',plate:'0004PRD',model:'Delta',year:2022,vtype:'own',purchase_price:0,vehicle_type:'turismo',color:'#8B5CF6',
   bookings:[mk('d01','2026-06-01','2026-06-04','Cliente PRUEBA Cinco',180)],finances:[]};
 const E={id:'e1',name:'Epsilon PRUEBA',plate:'0005PRE',model:'Epsilon',year:2022,vtype:'own',vehicle_type:'turismo',color:'#8B5CF6',
   bookings:[mk('e01','2026-08-01','2026-08-04','Cliente PRUEBA Seis',210)],finances:[]};
 const G={id:'g1',name:'Gestion PRUEBA',plate:'0009PRG',model:'Gest',year:2020,vtype:'managed',ownerId:'o1',commission:30,purchase_price:20000,vehicle_type:'l1h1',color:'#14B8A6',
   bookings:[mk('g01','2026-02-10','2026-02-20','Cliente PRUEBA Siete',600),mk('g02','2026-09-15','2026-09-23','Cliente PRUEBA Uno',700)],
   finances:[{id:'gf1',type:'expense',amount:50,date:'2026-09-18',category:'Limpieza'}]};
 const modo='%s';
 V=modo==='gestion'?[G]:modo==='sincompra'?[C,D,E,G]:[A,B,C,G];
 V.forEach(v=>v.bookings.forEach(b=>{const fe=proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id);fe.forEach(e=>v.finances.push(e));b.financeIds=fe.map(e=>e.id);b.financeId=fe[0]&&fe[0].id;}));
 BF=[{id:'n1',type:'expense',amount:60,date:'2026-03-02',category:'Gestoría'}];
 _analyticsOwnership='';_analyticsVtype='';_invalidateRsCache();return V.map(v=>v.id);})()""" % modo

CAP=r"""(()=>{window.__PDF=null;window.__AL=[];window.alert=m=>window.__AL.push(String(m));
 _savePDF=function(doc,fn){window.__PDF={name:fn,u:doc.output('datauristring')};};return true;})()"""

# Cifras esperadas, sacadas de la app con las mismas fuentes que pide la PR (margen, s.ben de cada coche, tInc − tExp, purchase_price)
ESP=r"""([a,b])=>{const X=new Map(),vs=_anVs(),R=_anRange(vs,X,a,b),S=_anStatsN(vs,R.ms,X,_anGen());
 const cars=vs.map(v=>({v,s:_anStats([v],R.ms,X)})).sort((x,y)=>y.s.ben-x.s.ben);
 const cs={inc:cars.reduce((t,c)=>t+c.s.inc,0),ben:cars.reduce((t,c)=>t+c.s.ben,0)};
 const own=cars.filter(c=>c.v.vtype!=='managed').map(({v,s})=>({name:v.name,plate:v.plate,pp:Number(v.purchase_price)||0,ben:s.ben,allP:tInc(v)-tExp(v),
   fben:fmt(s.ben),fallP:fmt(tInc(v)-tExp(v)),fpp:fmt(Number(v.purchase_price)||0)}));
 return {mg:_anMgT(S),ben:fmt(S.ben),mgc:_anMgT(cs),own,managed:vs.filter(v=>v.vtype==='managed').map(v=>v.name)};}"""

def gen(pg,a,b):
    pg.evaluate("()=>{window.__PDF=null;window.__AL=[];}")
    pg.evaluate("([a,b])=>generateAnalyticsPDF(a,b)",[a,b]);pg.wait_for_timeout(400)
    r=pg.evaluate("window.__PDF")
    if not r:return None,pg.evaluate("window.__AL")
    import pdfplumber
    f=os.path.join(TMP,'r%d.pdf'%len(os.listdir(TMP)))
    open(f,'wb').write(base64.b64decode(r['u'].split(',',1)[1]))
    pags=[]
    with pdfplumber.open(f) as pdf:
        for p in pdf.pages:
            pags.append({'t':H.N(p.extract_text() or ''),'w':p.extract_words(extra_attrs=['size'])})
    return pags,pg.evaluate("window.__AL")

def pc(a,b):return ('%.1f'%(a/b*100)).replace('.',',')+' %'

def bloque(pags):
    # Líneas (agrupando palabras por altura) desde «ROI DE VEHÍCULOS EN PROPIEDAD» hasta su fila TOTAL
    out=[];dentro=False
    for p in pags:
        lineas=[]
        for w in sorted(p['w'],key=lambda w:(w['top']+w['bottom'])/2):
            c=(w['top']+w['bottom'])/2
            if lineas and abs(lineas[-1][0]-c)<3:lineas[-1][1].append(w)
            else:lineas.append([c,[w]])
        for k in range(len(lineas)):
            ws=sorted(lineas[k][1],key=lambda w:w['x0']);txt=H.N(' '.join(w['text'] for w in ws))
            if not dentro:
                if 'ROI DE VEHÍCULOS EN PROPIEDAD' in txt:dentro=True;out.append(txt)
                continue
            if txt.startswith('Página') or 'Página ' in txt or txt.startswith('DEIROS') or 'INFORME DE ANAL' in txt or re.match(r'^[A-Z]{3}(-[A-Z]{3})? 20\d\d$',txt) or re.fullmatch(r'[\d ]+',txt):continue
            out.append(txt)
            if txt.startswith('TOTAL'):return out
    return out

def caso(br,modo,a,b,tag):
    errs=[]
    ctx,pg=H.open_app(br,errs=errs)
    pg.evaluate(scen(modo));pg.evaluate(CAP)
    E=pg.evaluate(ESP,[a,b])
    pags,al=gen(pg,a,b)
    ctx.close()
    chk(pags and not al and not errs,'%s: el PDF se genera sin avisos ni errores JS'%tag,[al,errs])
    return pags,E

with H.playwright() as p:
    br=H.launch(p)
    # ── 1. Mixto: propios con y sin precio de compra + uno en gestión ──
    pags,E=caso(br,'mixto','2026-01','2026-12','Mixto')
    if pags:
        p1=pags[0];mg=E['mg']
        chk(mg.endswith('%'),'Mixto: margen esperado del período %s'%mg,mg)
        tit=[w for w in p1['w'] if w['text']=='BENEFICIO']
        ben=[w for w in p1['w'] if w['text']==E['ben'].split()[0] and tit and tit[0]['bottom']<w['top']<tit[0]['bottom']+60]
        chk(bool(ben),'Mixto: importe de Beneficio neto en la página 1',E['ben'])
        if ben:
            b0=ben[0]
            misma=sorted([w for w in p1['w'] if w['x0']>b0['x1'] and abs(w['bottom']-b0['bottom'])<3],key=lambda w:w['x0'])
            txt=' '.join(w['text'] for w in misma)
            chk(mg in txt,'Página 1: «%s» grande junto al importe de Beneficio neto (%s)'%(mg,E['ben']),txt)
            mw=[w for w in misma if w['text']==mg.split()[0]]
            chk(bool(mw) and mw[0]['size']>=b0['size']*0.6 and mw[0]['size']>11,'Página 1: el porcentaje va en letra grande (%.1f pt; importe %.1f pt)'%(mw[0]['size'] if mw else 0,b0['size']))
            chk(any(w['text']=='MARGEN' and w['x0']>b0['x1'] and w['bottom']<=b0['top']+2 for w in p1['w']),'Página 1: rótulo corto «MARGEN» sobre el porcentaje')
        sin=[w for w in p1['w'] if w['text']=='sin']
        chk(bool(sin) and not any(w['text']=='Margen' and abs(w['top']-sin[0]['top'])<2 for w in p1['w']),'Página 1: ya no está el «Margen» pequeño al lado de «sin IVA (aprox.)»')
        chk('sin IVA (aprox.)' in p1['t'],'Página 1: se mantiene «sin IVA (aprox.)»')
        chk(re.search(r'\nMargen '+re.escape(mg)+r'(?=\s|$)',p1['t']) is not None,'Comparativa: sigue la fila «Margen %s»'%mg,[l for l in p1['t'].split('\n') if l.startswith('Margen')])
        tot=[l for p in pags for l in p['t'].split('\n') if l.startswith('TOTAL')]
        chk(any(l.endswith(E['mgc']) for l in tot),'TOTAL de Coches: sigue el margen %s'%E['mgc'],tot)
        F=bloque(pags)
        chk(bool(F),'Bloque «ROI DE VEHÍCULOS EN PROPIEDAD» presente',[p['t'][:60] for p in pags])
        cuerpo=[l for l in F[1:] if not l.startswith('VEHÍCULO')]
        txt_b='\n'.join(F)
        chk(not any(n in txt_b for n in E['managed']),'El coche en gestión no aparece en el bloque ROI (aunque tenga purchase_price)',txt_b)
        own=E['own']
        chk(sorted(o['name'] for o in own)==['Alfa PRUEBA','Beta PRUEBA','Gamma PRUEBA'],'Propios del filtro: Alfa, Beta y Gamma',[o['name'] for o in own])
        for o in own:
            fl=[l for l in cuerpo if l.startswith(o['name']+' ·')]
            l=fl[0] if fl else ''
            if o['pp']>0:esp='%s · %s %s %s %s %s %s'%(o['name'],o['plate'],o['fpp'],o['fben'],pc(o['ben'],o['pp']),o['fallP'],pc(o['allP'],o['pp']))
            else:esp='%s · %s - %s - %s -'%(o['name'],o['plate'],o['fben'],o['fallP'])
            chk(len(fl)==1 and l==H.N(esp),'ROI %s: %s'%(o['name'],esp),fl)
        conp=[o for o in own if o['pp']>0]
        inv=sum(o['pp'] for o in conp);bp=sum(o['ben'] for o in conp);ba=sum(o['allP'] for o in conp)
        ctx,pg=H.open_app(br);fv=pg.evaluate("a=>a.map(x=>fmt(x))",[inv,bp,ba]);ctx.close()
        tl=[l for l in cuerpo if l.startswith('TOTAL')]
        esp='TOTAL %s %s %s %s %s'%(fv[0],fv[1],pc(bp,inv),fv[2],pc(ba,inv))
        chk(tl and tl[0]==H.N(esp),'TOTAL de propios con precio de compra: %s'%esp,tl)
        chk(inv==15000,'Inversión total 15.000 € (Alfa 10.000 + Beta 5.000; Gamma sin precio)',inv)
        todo='\n'.join(p['t'] for p in pags)
        chk('NaN' not in todo and 'Infinity' not in todo,'Sin NaN ni Infinity en el PDF')
        extra=[l for l in cuerpo if not l.startswith('TOTAL') and not any(l.startswith(o['name']) for o in own)]
        chk(not extra,'Bloque ROI sin párrafos explicativos ni notas',extra)
        cab=[l for l in F if l.startswith('VEHÍCULO')]
        chk(cab and all(c=='VEHÍCULO COMPRA BENEF. PERÍODO ROI PERÍODO BENEF. ACUMULADO ROI ACUMULADO' for c in cab),'Cabecera corta del bloque ROI',cab)

    # ── 2. Sin ingresos en el período: margen «-», sin NaN ──
    pags,E=caso(br,'mixto','2025-01','2025-02','Sin ingresos')
    if pags:
        p1=pags[0];mw=[w for w in p1['w'] if w['text']=='MARGEN']
        sig=[w['text'] for w in p1['w'] if mw and w['x0']>=mw[0]['x0']-1 and w['x0']<mw[0]['x0']+40 and mw[0]['bottom']-1<w['top']<mw[0]['bottom']+30]
        chk(E['mg']=='—' and '-' in sig,'Sin ingresos: «-» grande bajo «MARGEN», sin NaN/Infinity',[E['mg'],sig])
        todo='\n'.join(p['t'] for p in pags)
        chk('NaN' not in todo and 'Infinity' not in todo,'Sin ingresos: sin NaN ni Infinity en el PDF')

    # ── 3. Ningún propio con precio de compra ──
    pags,E=caso(br,'sincompra','2026-01','2026-12','Sin precios')
    if pags:
        F=bloque(pags);cuerpo=[l for l in F[1:] if not l.startswith('VEHÍCULO')]
        chk(bool(F) and len(E['own'])==3 and all(o['pp']==0 for o in E['own']),'Sin precios: el bloque aparece con los 3 propios (precio vacío, 0 y sin campo)',[f for f in F])
        fc=[l for l in cuerpo if not l.startswith('TOTAL')]
        chk(len(fc)==3 and all(re.search(r' - -?[\d.,]+ € - -?[\d.,]+ € -$',l) for l in fc),'Sin precios: «-» en compra y en los dos ROI de cada propio',fc)
        tl=[l for l in cuerpo if l.startswith('TOTAL')]
        chk(tl and re.fullmatch(r'TOTAL - -?[\d.,]+ € - -?[\d.,]+ € -',tl[0]) is not None,'Sin precios: TOTAL con «-» en inversión y ROI',tl)
        todo='\n'.join(p['t'] for p in pags)
        chk('NaN' not in todo and 'Infinity' not in todo,'Sin precios: sin NaN ni Infinity')

    # ── 4. Solo coches en gestión ──
    pags,E=caso(br,'gestion','2026-01','2026-12','Solo gestión')
    if pags:
        todo='\n'.join(p['t'] for p in pags)
        chk('Gestion PRUEBA' in todo and not E['own'],'Solo gestión: el filtro tiene únicamente el coche en gestión',E)
        chk('ROI' not in todo,'Solo gestión: el bloque de ROI de vehículos en propiedad NO aparece',[l for l in todo.split('\n') if 'ROI' in l])
        chk('MARGEN' in pags[0]['t'],'Solo gestión: el porcentaje de beneficio total sigue en la página 1')
    br.close()
H.fin()
