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
# anmargen (Rafael, 11/12/2026): «Propios» lleva los generales (ingresos y gastos de Negocio que no son de ningún coche); «Gestión» y un tipo, sin ellos («sin gastos generales»).
#   Propios + Gestión = Todos = Negocio: mes 440 + 84 = 524 · año 1300 (1260 + 40) + 244 = 1544 · todo 1870 + 334 = 2204. Sin IVA de «Propios» = 1215,29 − (294 − 50) / 1,21 = 1013,64 €
#   Margen = beneficio neto ÷ ingresos de Negocio: año 1544 / 2584 = 60 % · Propios 1300 / 2290 = 57 % · Gestión 244 / 294 = 83 % · dic 524 / 524 = 100 % · nov 250 / 450 = 56 %
#   · 2025: 260 / 390 = 67 % · coches del año: Uno 840 / 1590 = 53 % · Furgo 420 / 500 = 84 % · Gest sin margen (su ingreso es la comisión) · total de coches 1504 / 2384 = 63 %
#   · sin ingresos (L1H1 en diciembre; enero): «—» · con 1000 € de gastos generales en diciembre: −476 / 524 = −91 %, en rojo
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
    chk(tx('.an-hero .an-dl')=='' and not re.search(r'[▲▼]|vs ',tx('.an-hero')),'«Mes»: sin variación',tx('.an-hero'))
    chk(tx('.an-hero .an-mg')=='Margen 100 %','«Mes»: margen 100 % (diciembre sin gastos: 524 / 524)',tx('.an-hero .an-mg'))
    cmp=[[H.N(x) for x in r] for r in J("[...document.querySelectorAll('.an-c3>div')].map(r=>[...r.children].map(c=>c.textContent.trim()))")]
    chk(['Margen','100 %','56 %','—'] in cmp,'Comparativa: margen dic 100 % · nov 56 % (250 / 450) · dic 2025 «—» (solo 30 € de gestoría, sin ingresos)',cmp)
    J("setAnalyticsPeriod('ano')")
    h=tx('.an-hero')
    chk(hero()==nAno and abs(hero()-sum(nMeses))<0.005,'«Año»: 1544 € = informe de Negocio ene–dic = suma de las 12 cabeceras de Negocio',[hero(),nAno,sum(nMeses)])
    chk('Propios (2) 1300,00 € con generales 40,00 € Gestión (1) 244,00 €' in h and 'Generales' not in h and not J("document.querySelector('.an-hero .an-sg')"),'«Año»: Propios 1300 (con los generales, 40) + Gestión 244 = 1544 €',h)
    chk(not re.search(r'[▲▼]|vs ',h),'«Año»: sin variación frente a 2025',h)
    chk(tx('.an-hero .an-mg')=='Margen 60 %','«Año»: margen 60 % = 1544 / 2584 de ingresos (2234 con IVA + 150 de fianza retenida + 200 de subvención)',tx('.an-hero .an-mg'))
    cars={a:b for a,b in J("[...document.querySelectorAll('.an-car')].map(r=>[r.querySelector('.n').textContent.trim(),r.querySelector('.s').textContent.replace(/\\s+/g,' ').trim()])")}
    chk(cars.get('Uno','').endswith('· margen 53 %') and cars.get('Furgo','').endswith('· margen 84 %') and 'margen' not in cars.get('Gest','x'),'Coches: margen de Uno 53 % (840 / 1590) y Furgo 84 % (420 / 500); Gest (gestión) sin margen',cars)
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
    # ── anmargen: «Propios» = coches propios + generales; Propios + Gestión = Todos = Negocio; «Gestión» y tipos, sin generales ──
    J("_analyticsOwnership='own';setAnalyticsPeriod('ano')")
    chk(hero()==1300 and 'Coches propios (2) 1260,00 € Generales 40,00 €' in tx('.an-hero') and not J("document.querySelector('.an-hero .an-sg')"),'Filtro «Propios»: 1300 € = coches propios 1260 + generales 40',tx('.an-hero'))
    sinO=sin-(294-50)/1.21
    chk(tx('.an-hero .an-si')=='sin IVA (aprox.) '+('%.2f'%sinO).replace('.',',')+' €','Filtro «Propios»: sin IVA (aprox.) 1013,64 € = el de «Todos» menos el de gestión ((294 − 50) / 1,21)',[tx('.an-hero .an-si'),sinO])
    chk(tx('.an-hero .an-mg')=='Margen 57 %','Filtro «Propios»: margen 57 % (1300 / 2290: 2090 de los coches + 200 de subvención)',tx('.an-hero .an-mg'))
    S={};D={}
    for per in ('mes','ano','todo'):
        for f in ('','own','managed'):
            J("([f,p])=>{_analyticsOwnership=f;_analyticsVtype='';setAnalyticsPeriod(p);}",[f,per]);S[(per,f)]=hero()
            if f=='':D[per]=[EUR(x) for x in J("[...document.querySelectorAll('.an-hero .an-hs b')].map(b=>b.textContent)")]
    ng={'mes':nMes,'ano':nAno,'todo':nTodo};ex={'mes':(440,84),'ano':(1300,244),'todo':(1870,334)}
    chk(all((S[(k,'own')],S[(k,'managed')])==ex[k] and abs(S[(k,'own')]+S[(k,'managed')]-S[(k,'')])<0.005 and S[(k,'')]==ng[k] for k in ng),
        'Propios + Gestión = Todos = Negocio: mes 440 + 84 = 524 · año 1300 + 244 = 1544 · todo 1870 + 334 = 2204',S)
    chk(all(D[k]==[S[(k,'own')],S[(k,'managed')]] for k in ng),'El desglose de «Todos» (Propios con generales · Gestión) = las cifras de los filtros «Propios» y «Gestión»',D)
    J("_analyticsOwnership='managed';setAnalyticsPeriod('ano')")
    chk(hero()==244 and tx('.an-hero .an-sg')=='sin gastos generales' and tx('.an-hero .an-mg')=='Margen 83 %','Filtro «Gestión»: 244 € (comisión − déficit), «sin gastos generales», margen 83 % (244 / 294)',tx('.an-hero'))
    L=[H.N(t) for t in J("async()=>await __pdfText(()=>generateAnalyticsPDF('2026-01','2026-12'))")]
    chk('sin gastos generales' in L and EUR(L[L.index('BENEFICIO NETO')+1])==244,'PDF «Gestión»: 244 € y «sin gastos generales»',[t for t in L if 'generales' in t])
    J("_analyticsOwnership='own';_analyticsVtype='turismo';setAnalyticsPeriod('ano')")
    chk(hero()==840 and tx('.an-hero .an-sg')=='sin gastos generales' and not J("document.querySelector('.an-hero .an-hs')"),'«Propios» + Turismo: 840 € (solo Uno), sin generales y lo dice',tx('.an-hero'))
    J("_analyticsOwnership='';_analyticsVtype='l1h1';setAnalyticsPeriod('ano')")
    chk(hero()==420 and tx('.an-hero .an-sg')=='sin gastos generales','Filtro «L1H1»: 420 €, sin generales y lo dice',tx('.an-hero'))
    J("setAnalyticsPeriod('mes')")
    chk(hero()==0 and tx('.an-hero .an-mg')=='Margen —' and 'NaN' not in tx('.an'),'Sin ingresos (L1H1 en diciembre): «Margen —», sin NaN',tx('.an-hero'))
    J("_analyticsVtype='';setAnalyticsPeriod('ano')")
    # ── Informe PDF de Analítica = pantalla = Negocio ──
    L=[H.N(t) for t in J("async()=>await __pdfText(()=>generateAnalyticsPDF('2026-01','2026-12'))")]
    i=L.index('BENEFICIO NETO') if 'BENEFICIO NETO' in L else -1
    chk(i>=0 and EUR(L[i+1])==nAno and L[i+2]=='sin IVA (aprox.) 1215,29 €' and L[i+3:i+5]==['MARGEN','60 %'],'PDF ene–dic: Beneficio neto 1544 € = Negocio, sin IVA (aprox.) 1215,29 € y margen 60 %',L[i:i+4])
    chk(L[i+5:i+10]==['PROPIOS (2)','1300,00 €','con generales 40,00 €','GESTIÓN (1)','244,00 €'] and 'GENERALES' not in L,'PDF: Propios (con los generales) 1300 + Gestión 244, como la pantalla',L[i+5:i+10])
    j=L.index('Margen') if 'Margen' in L else -1
    chk(j>0 and L[j+1:j+3]==['60 %','67 %'],'PDF comparativa: margen 60 % (2026) y 67 % (2025: 260 / 390)',L[j:j+3])
    rw={n:L[L.index(n)+1:L.index(n)+10] for n in ('Uno · 0000AAA','Furgo · 1111BBB','Gest · 2222CCC') if n in L}
    nx=lambda n,v:(lambda r:r[r.index(v)+1] if v in r and r.index(v)+1<len(r) else None)(rw.get(n,[]))
    chk(nx('Uno · 0000AAA','840,00 €')=='53 %' and nx('Furgo · 1111BBB','420,00 €')=='84 %' and not str(nx('Gest · 2222CCC','244,00 €')).endswith('%'),'PDF tabla de coches: margen de Uno 53 % y Furgo 84 %; Gest (gestión) sin margen',rw)
    chk(L[L.index('TOTAL')+6:L.index('TOTAL')+8]==['1504,00 €','63 %'] if 'TOTAL' in L else False,'PDF tabla de coches: TOTAL deja 1504 € (sin generales) con margen 63 % (1504 / 2384)',L[L.index('TOTAL'):L.index('TOTAL')+8] if 'TOTAL' in L else None)
    chk(not any(t.startswith('vs ') for t in L),'PDF: sin variación',[t for t in L if t.startswith('vs ')])
    L=[H.N(t) for t in J("async()=>await __pdfText(()=>generateAnalyticsPDF('2026-12','2026-12'))")]
    chk(EUR(L[L.index('BENEFICIO NETO')+1])==nMes,'PDF de diciembre = cabecera de Negocio de diciembre (524 €)',L[L.index('BENEFICIO NETO'):L.index('BENEFICIO NETO')+2])
    # ── Margen negativo (1000 € de gastos generales en diciembre) y sin ingresos (enero) ──
    J("(()=>{BF.push({id:'nx',type:'expense',amount:1000,date:'2026-12-03',category:'Otros gastos'});_invalidateRsCache();_analyticsOwnership='';_analyticsVtype='';setAnalyticsPeriod('mes');return true;})()")
    red=J("(()=>{const b=document.querySelector('.an-hero .an-mg b.err');return !!b&&getComputedStyle(b).color!==getComputedStyle(document.querySelector('.an-hero .an-mg')).color;})()")
    chk(hero()==-476 and tx('.an-hero .an-mg')=='Margen -91 %' and red,'Margen negativo: −476 / 524 = −91 %, en rojo',[hero(),tx('.an-hero .an-mg'),red])
    chk(J("(()=>{const r=[...document.querySelectorAll('.an-c3>div')].find(r=>r.children[0].textContent.trim()==='Margen');return !!r&&!!r.children[1].querySelector('b.err');})()"),'Comparativa: el margen negativo de diciembre, en rojo')
    L=[H.N(t) for t in J("async()=>await __pdfText(()=>generateAnalyticsPDF('2026-12','2026-12'))")]
    chk('MARGEN' in L and L[L.index('MARGEN')+1]=='-91 %','PDF de diciembre: «Margen -91 %»',[t for t in L if t.startswith('Margen')])
    o=J('''()=>{document.getElementById('cmpA').value='2026-01';document.getElementById('cmpB').value='2026-12';runComparison();
      const r=[...document.querySelectorAll('#cmpResults .an-cmp>div')].find(r=>r.children[0].textContent.trim()==='Margen');return r?[...r.children].map(c=>c.textContent.trim()):null;}''')
    chk(o==['Margen','—','-91 %',''] and 'NaN' not in str(o),'«Elegir otros meses»: enero sin ingresos «—» (antes «0%»), diciembre −91 % y sin variación',o)
    chk(J("[_anMg({inc:0,ben:-50}),_anMg({inc:-10,ben:-10}),_anMgT({inc:0,ben:0}),_anMgH({inc:200,ben:-1}),_anMgH({inc:200,ben:-6})]")==[None,None,'—','0 %','<b class="err">-3 %</b>'],'Sin ingresos (o negativos): sin margen («—»), nunca NaN; −0,5 % se redondea a 0 % (sin rojo) y −3 % sale en rojo')
    J("(()=>{BF=BF.filter(e=>e.id!=='nx');_invalidateRsCache();return true;})()")
H.fin()
