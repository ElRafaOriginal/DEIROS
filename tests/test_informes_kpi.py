# Informes y KPI (auditoría 13/12/2026: A4, A5, A6 y A14). Datos inventados (PRUEBA). Fecha fija: 20/11/2026 (Madrid).
#  · A4 · PDF de Negocio: «Desglose por plataforma», «Rendimiento por vehículo», «Top alquileres» y «Clientes» salen de los movimientos del período,
#    como la cabecera: plataformas = INGRESOS; filas de coches (con «Generales») = INGRESOS, GASTOS y BENEFICIO NETO; coches en gestión con su comisión
#    (o el déficit como gasto), sin los gastos 5.2 del propietario; alquileres del período = no cancelados con ingreso en él; clientes sin anonimizados.
#  · A5 · Analítica: «Plataformas» del informe PDF y «Hecho o en curso» con la «Fianza retenida» que paga daños compensada (#195): = Facturado.
#  · A6 · Finanzas del coche, «Este mes»: alquileres activos en el mes, su duración media y €/día = facturado del mes ÷ días cobrados (= Analítica).
#  · A14 · Liquidación (pantalla y PDF): «Gastos que no se descuentan al propietario», sin «multas».
# Uso: python3 tests/test_informes_kpi.py
import sys,os,re,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
SETUP=r"""(()=>{
V=V.filter(v=>['v1','v2','v3','v5'].includes(v.id));BF.length=0;RR=[];
V.forEach(v=>{v.bookings=[];v.finances=[];v.calendar={};v.archived=false;});
const g=id=>V.find(v=>v.id===id),v1=g('v1'),v2=g('v2'),v3=g('v3'),v5=g('v5');
v1.vtype='own';v5.vtype='own';v2.vtype='managed';v2.ownerId='o1';v2.commission=30;v3.vtype='managed';v3.ownerId='o1';v3.commission=30;
const bk=(id,s,e,x)=>Object.assign({id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:'sinapp',amount:100,clientName:'PRUEBA '+id,finance:[],extras:[],fianza:0},x||{});
const add=(v,b)=>{v.bookings.push(b);const fe=proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id);fe.forEach(e=>v.finances.push(e));b.financeIds=fe.map(e=>e.id);b.financeId=b.financeIds[0]||null;return b;};
// v1 propio: A cruza de mes (extra en octubre, ampliación y km en noviembre), Amovens, Getaround, cancelado con penalización, cliente anonimizado e ingreso suelto
const A=add(v1,bk('A','2026-10-28','2026-11-03',{amount:180,clientName:'PRUEBA Ana',clientDni:'D-ANA'}));
A.extras=[{id:'exP',label:'Protección PRUEBA',amount:59.94}];
A.finance.push({id:'axA',type:'income',concept:'Protección PRUEBA',amount:59.94,date:'2026-10-28',notes:'Extra contratado',_autoExtra:true});
v1.finances.push({id:'vxA',type:'income',date:'2026-10-01',category:'Protección PRUEBA',amount:59.94,description:'x',_bookingId:'A',_autoExtra:true});
A.endDate='2026-11-05';A.finance.push({id:'ampA',type:'income',concept:'Ampliación alquiler (2026-11-03 → 2026-11-05)',amount:60,date:'2026-11-03',notes:'x'});
A.finance.push({id:'kmA',type:'income',concept:'Exceso de km',amount:19,date:'2026-11-05',_returnCharge:true});
_syncBookingToVFinances(v1,A);
add(v1,bk('J','2026-11-08','2026-11-10',{amount:90,platform:'amovens',clientName:'PRUEBA Jon'}));
add(v1,bk('G','2026-11-12','2026-11-14',{amount:70,platform:'getaround',clientName:'PRUEBA Gil'}));
const C=add(v1,bk('C','2026-11-25','2026-11-27',{amount:90,clientName:'PRUEBA Cris',cancelled:true,cancellation:{by:'client',penalty:40,date:'2026-11-18'}}));
C.finance.push({id:'penC',date:'2026-11-18',concept:'Penalización cancelación (cliente)',amount:40,type:'income',notes:'x',_cancellation:true});
add(v1,bk('N','2026-11-15','2026-11-16',{amount:50,clientName:'Cliente anonimizado'}));
v1.finances.push({id:'oi1',type:'income',amount:25,date:'2026-11-11',category:'Otros ingresos',desc:''},{id:'p1',type:'expense',amount:35,date:'2026-11-12',category:'Lavado',desc:''},{id:'p2',type:'expense',amount:50,date:'2026-10-15',category:'Seguro',desc:''});
// v2 en gestión: B cruza de mes, retiene 150 de fianza y apunta 100 de «Daño cliente» (compensa 100: cuentan 50); gastos 5.3 (40) y 5.2 (300 + 80)
const B=add(v2,bk('B','2026-10-30','2026-11-02',{amount:120,clientName:'PRUEBA Bea',fianza:200,returned:true,delivered:true,fianzaStatus:'partial',fianzaRetainedAmount:150}));
B.finance.push({id:'fzr_B',type:'income',concept:'Fianza retenida',amount:150,date:'2026-11-02',notes:'x'},{id:'dB',type:'expense',concept:'Daño cliente',amount:100,date:'2026-11-02',notes:'x'});
v2.finances.push({id:'g1',type:'expense',amount:40,date:'2026-11-10',category:'Combustible',desc:''},{id:'g2',type:'expense',amount:300,date:'2026-11-05',category:'Seguro',desc:''},{id:'g3',type:'expense',amount:80,date:'2026-11-06',category:'Reparación',desc:''});
// v3 en gestión con mes malo: factura 50, gastos 5.3 de 100 → comisión 0 y 50 de déficit para el gestor; seguro 200 (5.2) no cuenta
add(v3,bk('R','2026-11-05','2026-11-06',{amount:50,clientName:'PRUEBA Rui'}));
v3.finances.push({id:'h1',type:'expense',amount:100,date:'2026-11-07',category:'Combustible',desc:''},{id:'h2',type:'expense',amount:200,date:'2026-11-03',category:'Seguro',desc:''});
// v5 propio (KPI del mes): X en octubre (8 d), W cruza (30/10 → 03/11, 120: 60 en noviembre y 2 días cobrados), Y (4 d, 200), Z (2 d, 100), F por empezar (2 d, 80)
add(v5,bk('X','2026-10-20','2026-10-28',{amount:160}));add(v5,bk('W','2026-10-30','2026-11-03',{amount:120}));
add(v5,bk('Y','2026-11-02','2026-11-06',{amount:200}));add(v5,bk('Z','2026-11-10','2026-11-12',{amount:100}));add(v5,bk('F','2026-11-25','2026-11-27',{amount:80}));
// generales
BF.push({id:'f1',type:'income',amount:30,date:'2026-11-09',category:'Otros ingresos',desc:''},{id:'f2',type:'expense',amount:100,date:'2026-11-08',category:'Gestoría/Asesoría',desc:''},{id:'f3',type:'expense',amount:20,date:'2026-10-09',category:'Software',desc:''});
_analyticsOwnership='';_analyticsVtype='';
_invalidateRsCache&&_invalidateRsCache();_saveToCloud=async()=>{};
window.__AL=[];window.alert=m=>__AL.push(String(m));window.confirm=()=>true;
return true;})()"""
def num(t):
    t=H.N(t).replace('€','').replace('/d','').strip()
    return float(t.replace('.','').replace(',','.'))
def biz(J,a,b):
    L=[H.N(t) for t in J("async([a,b])=>await __pdfText(()=>dlBizReport(a,b,'Prueba'),true)",[a,b])]
    k={t:num(L[L.index(t)+1]) for t in ('INGRESOS','GASTOS','BENEFICIO NETO')}
    k['ALQUILERES']=int(L[L.index('ALQUILERES')+1]);k['CLIENTES ÚNICOS']=int(L[L.index('CLIENTES ÚNICOS')+1])
    i0,i1=L.index('Desglose por plataforma'),L.index('Desglose de ingresos por origen')
    pl={L[j]:(num(L[j+1]),L[j+2]) for j in range(i0+1,i1-2,3)}
    v0,v1_=L.index('Rendimiento por vehículo en el período'),L.index('Top alquileres del período') if 'Top alquileres del período' in L else L.index('Clientes del período')
    rows={L[i-3]:dict(ING=num(L[i-1]),GST=num(L[i+1]),BNF=num(L[i+3]),ALQ=L[i+5],DIAS=L[i+7],EUR=L[i+9]) for i in range(v0,v1_) if L[i]=='ING'}
    c0=L.index('Clientes del período')
    top={L[j]:num(L[j+1]) for j in range(v1_,c0) if L[j].startswith('PRUEBA') or L[j].startswith('Cliente anon')}
    cli={re.sub(r'^\d+\. ','',L[j]):(L[j+1],num(L[j+2])) for j in range(c0,len(L)-2) if re.match(r'^\d+\. ',L[j])}
    hdr=[t for t in L[c0:c0+4] if 'únic' in t or 'Ticket medio' in t]
    return L,k,pl,rows,top,cli,hdr
def run():
    with H.playwright() as p:
        br=H.launch(p)
        ctx,pg=H.open_app(br)
        J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=300:pg.wait_for_timeout(ms)
        J(SETUP);J(H.PDFTEXT)
        V2={k:J("id=>V.find(v=>v.id===id).name",k) for k in ('v1','v2','v3','v5')}
        # ── A4 · PDF de Negocio de noviembre ──
        L,k,pl,rows,top,cli,hdr=biz(J,'2026-11','2026-11')
        hd=J("(()=>{const s=_bizSum(_getBizEntriesWithMgmt().filter(e=>e.date.slice(0,7)==='2026-11'));return [Math.round(s.inc*100)/100,Math.round(s.exp*100)/100]})()")
        chk([k['INGRESOS'],k['GASTOS']]==hd==[899,185],'Negocio nov: cabecera INGRESOS 899 (v1 414 + v5 440 + generales 30 + comisión de v2 15) y GASTOS 185 (lavado 35 + gestoría 100 + déficit de v3 50) = cabecera de la pantalla',(k,hd))
        chk(round(sum(a for a,_ in pl.values()),2)==k['INGRESOS'],'Negocio nov: «Desglose por plataforma» suma INGRESOS','%s = %s'%(pl,k['INGRESOS']))
        chk(pl=={'Amovens':(90,'1 alq.  ·  Ticket 90,00 €'),'Getaround':(70,'1 alq.  ·  Ticket 70,00 €'),'Sin app':(669,'6 alq.  ·  Ticket 111,50 €'),'Comisiones gestión':(15,'2 alq. en gestión'),'Otros ingresos':(55,'Sin alquiler')},
            'Negocio nov, plataformas: Sin app 669 (A 139, penalización 40, anonimizado 50, v5 440; 6 alquileres sin el cancelado), Amovens 90, Getaround 70, Comisiones gestión 15 (B y R), Otros ingresos 55 (25 del coche + 30 generales)',pl)
        e={V2['v1']:(414,35,379,'4alq'),V2['v5']:(440,0,440,'4alq'),V2['v2']:(15,0,15,'1alq'),V2['v3']:(0,50,-50,'1alq'),'Generales':(30,100,-70,'—')}
        got={n:(r['ING'],r['GST'],r['BNF'],r['ALQ']) for n,r in rows.items()}
        chk(got==e,'Negocio nov, coches: v1 414/35, v5 440/0, v2 en gestión = su comisión 15 sin el seguro ni la reparación (5.2), v3 = déficit 50 como gasto sin su seguro, «Generales» 30/100',got)
        chk(round(sum(r['ING'] for r in rows.values()),2)==k['INGRESOS'] and round(sum(r['GST'] for r in rows.values()),2)==k['GASTOS'] and round(sum(r['BNF'] for r in rows.values()),2)==k['BENEFICIO NETO'],
            'Negocio nov: las filas de coches (con «Generales») suman INGRESOS, GASTOS y BENEFICIO NETO de la cabecera',(k,rows))
        chk(rows.get(V2['v2'],{}).get('EUR')=='45,00 €/d' and rows.get('Generales',{}).get('DIAS')=='—','Negocio nov: €/DÍA de v2 = facturado con la fianza compensada (40 + 50) ÷ 2 días ocupados en noviembre; «Generales» sin días',rows.get(V2['v2']))
        chk(k['ALQUILERES']==10 and k['CLIENTES ÚNICOS']==9,'Negocio nov: 10 alquileres con ingreso en el mes (sin el cancelado; con A, W y B que empezaron en octubre) y 9 clientes (sin el anonimizado)',k)
        chk(top=={'PRUEBA Y':200,'PRUEBA Ana':139,'PRUEBA Z':100,'PRUEBA Jon':90,'PRUEBA Bea':90,'PRUEBA F':80,'PRUEBA Gil':70,'PRUEBA W':60,'Cliente anonimiz':50,'PRUEBA Rui':50},
            'Negocio nov, «Top alquileres»: importe de cada uno en el mes (A 60 + 60 de ampliación + 19 de km; B 40 + 50 de fianza compensada), sin el cancelado',top)
        chk('Cliente anonimizado' not in cli and cli.get('PRUEBA Cris')==('0 alquileres',40) and cli.get('PRUEBA Ana')==('1 alquiler',139),'Negocio nov, «Clientes»: sin el anonimizado; Cris con «0 alquileres» y su penalización; Ana 139',cli)
        chk(hdr and hdr[0]=='9 clientes únicos','Negocio nov, «Clientes»: «9 clientes únicos», como la tarjeta',hdr)
        # Octubre → noviembre: mismas identidades
        L,k,pl,rows,top,cli,hdr=biz(J,'2026-10','2026-11')
        chk(round(sum(a for a,_ in pl.values()),2)==k['INGRESOS'] and round(sum(r['ING'] for r in rows.values()),2)==k['INGRESOS'] and round(sum(r['GST'] for r in rows.values()),2)==k['GASTOS'],
            'Negocio oct→nov: plataformas = coches = INGRESOS y coches = GASTOS',(k,pl))
        chk(top.get('PRUEBA Ana')==round(180+59.94+60+19,2) and top.get('PRUEBA X')==160,'Negocio oct→nov: A entero (180 + 59,94 + 60 + 19) y X de octubre',top)
        # Todo el período
        L,k,pl,rows,top,cli,hdr=biz(J,'','')
        chk(round(sum(a for a,_ in pl.values()),2)==k['INGRESOS'] and round(sum(r['BNF'] for r in rows.values()),2)==k['BENEFICIO NETO'],'Negocio (todo): plataformas = INGRESOS y coches = BENEFICIO NETO',(k,pl))
        # ── A5 · Analítica: plataformas del PDF y «Hecho o en curso» = Facturado con la fianza compensada ──
        fac=J("Math.round(_anStats(_anVs(),['2026-11'],new Map()).fac*100)/100")
        chk(fac==994,'Analítica nov: Facturado 994 (v1 414 + v5 440 + v2 40 + 50 compensado + v3 50)',fac)
        A=[H.N(t) for t in J("async()=>await __pdfText(()=>generateAnalyticsPDF('2026-11','2026-11'),true)")]
        i=A.index('PLATAFORMAS');t=[j for j in range(i,len(A)) if A[j]=='TOTAL']
        tot=num(A[t[0]+2]) if t else None
        chk(tot==fac,'Analítica, informe PDF: total de «Plataformas» = Facturado (994; sin compensar saldría 1.094)',tot)
        J("nav('analytics');setAnalyticsPeriod('mes')");W(400)
        pv=J("[...document.querySelectorAll('.an-pv .an-li')].map(r=>[r.querySelector('span').textContent.trim(),r.querySelector('b').textContent.trim()])")
        pvd=dict(pv)
        chk(num(pvd.get('Hecho o en curso','0'))==914 and num(pvd.get('Reservado, por empezar','0'))==80,'Analítica, previsión de nov: «Hecho o en curso» 914 (con los 50 compensados de v2) y «Reservado, por empezar» 80; suman Facturado',pv)
        # ── A6 · Finanzas del coche, «Este mes» (v5) ──
        J("openV('v5');switchTab('finances')");W(400)
        kp=dict(J("[...document.querySelectorAll('.fl-kpi>div')].map(d=>[d.querySelector('span').textContent.trim(),d.querySelector('b').textContent.trim()])"))
        an=J("(()=>{const s=_anStats([V.find(v=>v.id==='v5')],['2026-11'],new Map());return fmt(s.fac/s.dc)})()")
        chk(kp.get('Alquileres')=='4','Finanzas v5, «Este mes»: 4 alquileres activos en noviembre (W, que empezó en octubre, Y, Z y F; no X)',kp)
        chk(kp.get('Duración media')=='3d','Finanzas v5: duración media de esos 4 = (4 + 4 + 2 + 2) / 4 = 3d (no la histórica, 4,4d)',kp)
        chk(H.N(kp.get('€ / día',''))==H.N(an) and num(kp.get('€ / día','0'))==44,'Finanzas v5: €/día = 440 facturado del mes ÷ 10 días cobrados = 44,00 € = «Precio medio día» de Analítica',(kp,an))
        J("openV('v2');switchTab('finances')");W(400)
        kp2=dict(J("[...document.querySelectorAll('.fl-kpi>div')].map(d=>[d.querySelector('span').textContent.trim(),d.querySelector('b').textContent.trim()])"))
        chk(num(kp2.get('€ / día','0'))==90 and kp2.get('Alquileres')=='1','Finanzas v2 (gestión): €/día = (40 + 50 compensado, no 190) ÷ 1 día cobrado en noviembre (la noche del 1; las del 30 y 31 son de octubre) = 90,00 €; 1 alquiler activo',kp2)
        J("V.find(v=>v.id==='v5').finances=[];V.find(v=>v.id==='v5').bookings.forEach(b=>{if(b.startDate>='2026-10-29')b.startDate='2026-12-01',b.endDate='2026-12-03';});_invalidateRsCache&&_invalidateRsCache();openV('v5');switchTab('finances')");W(400)
        kp3=dict(J("[...document.querySelectorAll('.fl-kpi>div')].map(d=>[d.querySelector('span').textContent.trim(),d.querySelector('b').textContent.trim()])"))
        chk(kp3.get('Alquileres')=='0' and kp3.get('€ / día')=='—','Finanzas v5 sin alquileres en el mes: 0 alquileres y €/día «—»',kp3)
        J("(()=>{const v=V.find(v=>v.id==='v5');[['K','2026-11-15','2026-11-16',30],['K2','2026-11-17','2026-11-19',60]].forEach(([id,s,e,a])=>{const b={id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:'sinapp',amount:a,clientName:'PRUEBA '+id,finance:[],extras:[],fianza:0};v.bookings.push(b);proRataEntries(s,e,a,'sinapp','',id).forEach(x=>v.finances.push(x));});_invalidateRsCache&&_invalidateRsCache();openV('v5');switchTab('finances')})()");W(400)
        kp4=dict(J("[...document.querySelectorAll('.fl-kpi>div')].map(d=>[d.querySelector('span').textContent.trim(),d.querySelector('b').textContent.trim()])"))
        chk(kp4.get('Duración media')=='1,5d' and kp4.get('Alquileres')=='2' and num(kp4.get('€ / día','0'))==30,'Finanzas v5 con 1 y 2 días: duración media «1,5d» (coma decimal), 2 alquileres y €/día 90 ÷ 3 = 30,00 €',kp4)
        # ── A14 · Liquidación ──
        J("openOwnerReport('o1');document.getElementById('repOwnerMonth').value='2026-11';genOwnerReport('o1')");W(400)
        s=H.N(J("(document.getElementById('ownerRepOv')||{}).innerText||''"))
        chk('Gastos que no se descuentan al propietario: 100,00 €' in s and 'multas' not in s,'Liquidación (pantalla): «Gastos que no se descuentan al propietario: 100,00 €» (el Daño cliente), sin «multas»',re.findall(r'Gastos[^\n]*',s))
        P=[H.N(t) for t in J("async()=>await __pdfText(()=>dlOwnerReport('o1','2026-11'),true)")]
        chk('Gastos que no se descuentan al propietario: 100,00 €' in P and not any('multas' in t for t in P),'Liquidación (PDF): el mismo texto, sin «multas»',[t for t in P if 'descuent' in t])
        br.close()
run()
H.fin()
