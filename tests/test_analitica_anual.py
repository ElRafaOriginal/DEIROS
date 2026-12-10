# Analítica = Negocio (anfix, Rafael 10/12/2026): la cifra principal de Analítica es el «Beneficio neto» de Negocio (todos los ingresos − todos los gastos,
# también los generales), con los MISMOS movimientos y la MISMA suma (_bizSum). Se compara con lo que enseña Negocio en cada período:
#   Mes = la cabecera de Negocio de ese mes · Año = la suma de las 12 cabeceras y el informe PDF de Negocio de ene a dic · Todo = el informe de Negocio sin fechas.
# Además: Propios + Gestión + Generales = la cifra; con filtro, solo esos coches (sin generales); sin variación; «sin IVA (aprox.)» con categorías mixtas;
# «Precio medio día» = facturado / días cobrados (_rentDays); «Facturado» de gestión con la fianza retenida que paga daños compensada (#195). Fecha fija 10/12/2026.
# Cuentas a mano (comisión 30 %; hasta oct sobre lo facturado, desde nov sobre facturado − gastos 5.3):
#   Uno (propio, turismo): mar 400 · jun 200 + 100 de ampliación sin cobrar · nov 300 + 150 de fianza retenida (migrada, 14/11) − 150 de daño ·
#        dic 400 (4 de las 8 noches del 28/12 al 05/01) + 40 de extras · ene 2027 400 · seguro 600 en enero · 2025: jul 300 − 100
#   Furgo (propio, L1H1): ago 500 − 80 de limpieza
#   Gest (gestión): sep 60 · oct 150 (regla antigua) · nov −50 (déficit: 100 − 150 de limpieza) · dic 84 ((200 + 200 retenidos − 120 de daño) × 30 %) · 2025: nov 90
#   Generales: subvención +200 (feb) · gestoría −60 (may) · impuestos −100 (abr) · 2025: gestoría −30 (dic)
#   Año 2026: propios 840 + 420 = 1260 · gestión 244 · generales 40 → 1544 € · Mes (dic): 400 + 40 + 84 = 524 € · Todo: 200 + 90 − 30 + 1544 + 400 = 2204 €
#   Sin IVA 2026: ingresos con IVA 1440 + 500 + 294 = 2234 → ÷ 1,21; sin IVA: fianza retenida 150 + subvención 200;
#        gastos con IVA: daño 150 + limpieza 80 + déficit 50 + gestoría 60 = 340 → ÷ 1,21; sin IVA: seguro 600 + impuestos 100 → 2234/1,21 + 350 − 340/1,21 − 700 = 1215,29 €
#   Precio medio día 2026: facturado 3170 (gestión de dic con 280, no 400) / 103 días cobrados = 30,78 € · 2025: 600 / 20 = 30,00 € (▲ 3 %)
#   Coche archivado (1000 € en febrero): no cuenta ni en Analítica ni en Negocio.
# Uso: python3 tests/test_analitica_anual.py
import sys,os,re
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
SCEN=r"""(()=>{
 const mk=(id,s,e,cl,amt,pl,x)=>Object.assign({id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:pl,amount:amt,clientName:cl,finance:[],extras:[]},x||{});
 V=[{id:'v1',name:'Uno',plate:'0000AAA',vtype:'own',vehicle_type:'turismo',color:'#8B5CF6',
     bookings:[mk('a25','2025-07-10','2025-07-20','Ana',300,'sinapp',{returned:true,delivered:true}),
               mk('k2','2026-03-01','2026-03-31','Bea',400,'sinapp',{returned:true,delivered:true}),
               mk('k3','2026-12-28','2027-01-05','Carla',800,'sinapp',{fianza:200,abonoReserva:840,extras:[{id:'exPackOcio',label:'Pack Ocio',amount:40}]}),
               mk('k4','2026-11-02','2026-11-12','Dani',300,'sinapp',{returned:true,delivered:true,fianza:200,fianzaStatus:'partial',fianzaRetainedAmount:150,fianzaReturnedAt:'2026-11-14T09:00:00.000Z',
                   finance:[{id:'dk4',type:'expense',concept:'Daño cliente',amount:150,date:'2026-11-12'}]}),
               mk('k5','2026-06-01','2026-06-16','Eva',200,'sinapp',{returned:true,delivered:true,finance:[{id:'ak5',type:'income',concept:'Ampliación (2026-06-11 → 2026-06-16)',amount:100,date:'2026-06-11'}]})],
     finances:[{id:'x1',type:'expense',amount:100,date:'2025-07-15',category:'Mantenimiento'},{id:'x2',type:'expense',amount:600,date:'2026-01-01',category:'Seguro',_recurringId:'r1'}]},
    {id:'v2',name:'Furgo',plate:'1111BBB',vtype:'own',vehicle_type:'l1h1',color:'#8B5CF6',
     bookings:[mk('f1','2026-08-01','2026-08-21','Fran',500,'sinapp',{returned:true,delivered:true})],
     finances:[{id:'x3',type:'expense',amount:80,date:'2026-08-05',category:'Limpieza'}]},
    {id:'v3',name:'Gest',plate:'2222CCC',vtype:'managed',ownerId:'o1',commission:30,vehicle_type:'turismo',color:'#14B8A6',
     bookings:[mk('g25','2025-11-01','2025-11-11','Gema',300,'sinapp',{returned:true,delivered:true}),
               mk('g9','2026-09-01','2026-09-06','Hugo',200,'sinapp',{returned:true,delivered:true}),
               mk('g10','2026-10-05','2026-10-15','Iris',500,'sinapp',{returned:true,delivered:true}),
               mk('g11','2026-11-03','2026-11-08','Juan',100,'sinapp',{returned:true,delivered:true}),
               mk('g12','2026-12-01','2026-12-05','Kike',200,'sinapp',{returned:true,delivered:true,fianza:200,fianzaStatus:'retained',fianzaRetainedAmount:200,fianzaReturnedAt:'2026-12-06T09:00:00.000Z',
                   finance:[{id:'dg12',type:'expense',concept:'Daño cliente',amount:120,date:'2026-12-05'}]})],
     finances:[{id:'y1',type:'expense',amount:300,date:'2026-09-03',category:'Reparación'},{id:'y2',type:'expense',amount:40,date:'2026-10-07',category:'Limpieza'},{id:'y3',type:'expense',amount:150,date:'2026-11-05',category:'Limpieza'}]},
    {id:'v4',name:'Viejo',plate:'3333DDD',vtype:'own',vehicle_type:'turismo',archived:true,color:'#8B5CF6',
     bookings:[mk('o1b','2026-02-01','2026-02-21','Lola',1000,'sinapp',{returned:true,delivered:true})],finances:[]}];
 V.forEach(v=>v.bookings.forEach(b=>{const fe=proRataEntries(b.startDate,b.id==='k5'?'2026-06-11':b.endDate,b.amount,b.platform,'',b.id);fe.forEach(e=>v.finances.push(e));b.financeIds=fe.map(e=>e.id);b.financeId=fe[0]&&fe[0].id;}));
 // ampliación k5 (sin cobrar): prorrateo _extension
 proRataEntries('2026-06-11','2026-06-16',100,'sinapp','',  'k5').forEach(e=>{e._extension=true;V[0].finances.push(e);});
 const mig=_fzRetMigrate();
 BF=[{id:'n1',type:'expense',amount:60,date:'2026-05-02',category:'Gestoría/Asesoría'},{id:'n2',type:'expense',amount:30,date:'2025-12-02',category:'Gestoría/Asesoría'},
    {id:'n3',type:'income',amount:200,date:'2026-02-01',category:'Subvención'},{id:'n4',type:'expense',amount:100,date:'2026-04-10',category:'Impuestos'}];
 if(!OW.some(o=>o.id==='o1'))OW.push({id:'o1',name:'Prop'});
 _analyticsOwnership='';_analyticsVtype='';_invalidateRsCache();window.alert=()=>{};return mig;})()"""
EUR=lambda s:float(H.N(s).replace('€','').replace('.','').replace(',','.').replace(' ','').strip())
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,fecha='2026-12-10T10:00:00+01:00')
    J=lambda js,a=None:pg.evaluate(js,a)
    tx=lambda s:H.N(J("s=>{const e=document.querySelector(s);return e?e.innerText.replace(/\\s+/g,' ').trim():''}",s))
    chk(J(SCEN)==2,'Escenario: 2 fianzas retenidas migradas con la fecha de la retención')
    J(H.PDFTEXT)
    hero=lambda:EUR(J("document.querySelector('.an-hero .d-n').textContent"))
    def negMes(m):
        J("m=>setBizFM(m)",m);J("nav('biz')");J("m=>setBizFM(m)",m)
        return EUR(J("document.querySelector('.nb-hd .d-n').textContent"))
    def negPdf(a,b):
        L=[H.N(t) for t in J("async([a,b])=>await __pdfText(()=>dlBizReport(a,b,''))",[a,b])]
        return EUR(L[L.index('BENEFICIO NETO')+1]) if 'BENEFICIO NETO' in L else None
    # ── Negocio en cada período (lo que enseña Negocio) ──
    nMes=negMes('2026-12')
    nMeses=[negMes('2026-%02d'%i) for i in range(1,13)]
    nAno=negPdf('2026-01','2026-12');nTodo=negPdf('','')
    chk(nMes==524 and abs(sum(nMeses)-1544)<0.005 and nAno==1544 and nTodo==2204,'Negocio: dic 524 € · año 1544 € (12 cabeceras y su informe) · todo 2204 €',[nMes,round(sum(nMeses),2),nAno,nTodo])
    # ── Analítica: la misma cifra en cada período ──
    J("setAnalyticsPeriod('mes');nav('analytics')")
    chk(hero()==nMes and re.search(r'BENEFICIO NETO',tx('.an-hero'),re.I),'«Mes»: Beneficio neto 524 € = la cabecera de Negocio de diciembre',[hero(),nMes])
    chk(tx('.an-hero .an-si')=='sin IVA (aprox.) 433,06 €','«Mes»: sin IVA (aprox.) 433,06 € (524 / 1,21)',tx('.an-hero .an-si'))
    chk(tx('.an-hero .an-dl')=='' and '%' not in tx('.an-hero'),'«Mes»: sin variación',tx('.an-hero'))
    J("setAnalyticsPeriod('ano')")
    h=tx('.an-hero')
    chk(hero()==nAno and abs(hero()-sum(nMeses))<0.005,'«Año»: 1544 € = informe de Negocio ene–dic = suma de las 12 cabeceras de Negocio',[hero(),nAno,sum(nMeses)])
    chk('Propios (2) 1260,00 €' in h and 'Gestión (1) 244,00 €' in h and 'Generales 40,00 €' in h,'«Año»: Propios 1260 + Gestión 244 + Generales 40 = 1544 €',h)
    chk('%' not in h and 'vs ' not in h,'«Año»: sin variación frente a 2025',h)
    sin=2234/1.21+350-340/1.21-700
    chk(tx('.an-hero .an-si')=='sin IVA (aprox.) '+('%.2f'%sin).replace('.',',')+' €','«Año»: sin IVA (aprox.) 1215,29 € con categorías mixtas (seguro, impuestos, fianza retenida y subvención sin IVA)',[tx('.an-hero .an-si'),sin])
    k={d[0]:(H.N(d[1]),H.N(d[2]).strip()) for d in J("""[...document.querySelectorAll('.an-k4>div')].map(d=>[d.querySelector('span').textContent.trim(),d.querySelector('b').textContent.trim(),(d.querySelector('em')||{}).textContent||''])""")}
    chk(k.get('Precio medio día')==('30,78 €','▲ 3 %'),'Precio medio día 30,78 € (3170 / 103 días cobrados), ▲ 3 % (2025: 30 €)',k.get('Precio medio día'))
    n=J("""()=>{const X=new Map(),vs=_anVs(),ms=_anMonths('2026-01','2026-12'),g=V.find(v=>v.id==='v3'),gI=_anIdx(g,X),R2=x=>Math.round(x*100)/100;
      return {nV:vs.length,fac:R2(_anStats(vs,ms,X).fac),dc:R2(_anStats(vs,ms,X).dc),facDic:R2(_anStats([g],['2026-12'],X).fac),
        comm:ms.map(m=>R2(_ownerSettle(g,gI.fin[m]||[],m).mgr)).filter(x=>x),
        tur:R2(_anStats(vs.filter(v=>!(v.vehicle_type||'turismo').startsWith('l')),ms,X).ben),fur:R2(_anStats(vs.filter(v=>(v.vehicle_type||'turismo').startsWith('l')),ms,X).ben)};}""")
    chk(n['nV']==3,'El coche archivado no entra',n['nV'])
    chk(n['fac']==3170 and n['dc']==103 and n['facDic']==280,'Facturado 3170 € (gestión de dic 280 €: la fianza retenida que paga el daño no cuenta) y 103 días cobrados',n)
    chk(n['comm']==[60,150,-50,84],'Gestión mes a mes: sep 60 y oct 150 (regla antigua) · nov −50 (déficit) y dic 84 (regla nueva)',n['comm'])
    chk(n['tur']==1084 and n['fur']==420,'Por tipo (sin generales): turismos 1084 + L1H1 420 = propios 1260 + gestión 244',[n['tur'],n['fur']])
    J("setAnalyticsPeriod('todo')")
    chk(hero()==nTodo and tx('.an-hero .an-dl')=='Desde jul 2025','«Todo»: 2204 € = informe de Negocio sin fechas, «Desde jul 2025»',[hero(),nTodo,tx('.an-hero .an-dl')])
    # ── Con filtro: solo esos coches, sin generales ──
    J("_analyticsOwnership='own';setAnalyticsPeriod('ano')")
    chk(hero()==1260 and 'Generales' not in tx('.an-hero'),'Filtro «Propios»: 1260 €, sin generales',tx('.an-hero'))
    J("_analyticsOwnership='';_analyticsVtype='l1h1';setAnalyticsPeriod('ano')")
    chk(hero()==420,'Filtro «L1H1»: 420 €',tx('.an-hero'))
    J("_analyticsVtype='';setAnalyticsPeriod('ano')")
    # ── Informe PDF de Analítica = pantalla = Negocio ──
    L=[H.N(t) for t in J("async()=>await __pdfText(()=>generateAnalyticsPDF('2026-01','2026-12'))")]
    i=L.index('BENEFICIO NETO') if 'BENEFICIO NETO' in L else -1
    chk(i>=0 and EUR(L[i+1])==nAno and L[i+2]=='sin IVA (aprox.) 1215,29 €','PDF ene–dic: Beneficio neto 1544 € = Negocio y sin IVA (aprox.) 1215,29 €',L[i:i+3])
    chk(L[i+3:i+9]==['PROPIOS (2)','1260,00 €','GESTIÓN (1)','244,00 €','GENERALES','40,00 €'],'PDF: Propios, Gestión y Generales',L[i+3:i+9])
    chk(not any(t.startswith('vs ') for t in L),'PDF: sin variación',[t for t in L if t.startswith('vs ')])
    L=[H.N(t) for t in J("async()=>await __pdfText(()=>generateAnalyticsPDF('2026-12','2026-12'))")]
    chk(EUR(L[L.index('BENEFICIO NETO')+1])==nMes,'PDF de diciembre = cabecera de Negocio de diciembre (524 €)',L[L.index('BENEFICIO NETO'):L.index('BENEFICIO NETO')+2])
H.fin()
