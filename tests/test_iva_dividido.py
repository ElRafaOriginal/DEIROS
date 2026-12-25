# IVA · pago dividido (Rafael, 09-10/12/2026): un alquiler, una ampliación o un extra pueden cobrarse en varias formas (parte en efectivo y parte por
# transferencia…). Campo opcional payParts = [{m:'efectivo',a:100},{m:'transferencia',a:200}], solo con 2 líneas o más; payMethod guarda el método de la
# primera. Por defecto sigue el selector único. «+ dividir pago» añade líneas (método + importe), cada una se quita; si las líneas no cuadran con el
# importe del concepto sale un aviso ámbar, sin bloquear. IVA del concepto = cobrado atribuido al concepto × (líneas con IVA ÷ todas las líneas) × 21/121,
# con los métodos de IVA_CON_IVA. Coches en gestión: IVA sobre el alquiler completo en esa proporción. Copia v4: exporta e importa payParts; las copias antiguas
# valen; un payParts inválido (método desconocido, importe negativo o no numérico, menos de 2 líneas) se descarta al importar sin rechazar la copia.
# Datos inventados (PRUEBA). Fecha fija: 20/11/2026 (Madrid).
# Uso: python3 tests/test_iva_dividido.py
import sys,os,re,json,copy
from fractions import Fraction
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
IMP=r"""o=>{window.__AL=[];window.__CF=[];const f=new File([typeof o==='string'?o:JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}"""
BK="id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b)return JSON.parse(JSON.stringify(b));}}"
SETUP=r"""(()=>{
V=V.filter(v=>['v1','v2','v3'].includes(v.id));
V.forEach(v=>{v.bookings=[];v.finances=[];});BF.length=0;
const v1=V.find(v=>v.id==='v1'),v2=V.find(v=>v.id==='v2');
v1.vtype='own';v2.vtype='managed';v2.ownerId='o1';v2.commission=30;
const bk=(id,s,e,x)=>Object.assign({id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:'sinapp',amount:300,clientName:'PRUEBA '+id,finance:[],extras:[],
  fianza:0,abonoReserva:300,cobrado:true,paid:true},x||{});
const add=(v,b)=>{v.bookings.push(b);proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v.finances.push(e));return b;};
add(v1,bk('S','2026-11-02','2026-11-05',{payMethod:'efectivo',payParts:[{m:'efectivo',a:100},{m:'transferencia',a:200}]}));      // dividido mixto
const X=add(v1,bk('X','2026-11-06','2026-11-08',{payMethod:'bizum',abonoReserva:400}));                                              // extra dividido
X.extras=[{id:'exA',label:'Silla PRUEBA',amount:100,payMethod:'bizum',payParts:[{m:'bizum',a:40},{m:'efectivo',a:60}]}];
X.finance.push({id:'xexA',type:'income',concept:'Silla PRUEBA',amount:100,date:'2026-11-06',notes:'Extra contratado',_autoExtra:true});
v1.finances.push({id:'vxexA',type:'income',date:'2026-11-01',category:'Silla PRUEBA',amount:100,description:'x',_bookingId:'X',_autoExtra:true});
add(v1,bk('N','2026-11-09','2026-11-12',{payMethod:'efectivo',payParts:[{m:'efectivo',a:100},{m:'bizum',a:100}]}));                     // sin cuadrar (suman 200 de 300)
add(v1,bk('P','2026-11-13','2026-11-15',{amount:400,abonoReserva:200,cobrado:false,paid:false,payMethod:'efectivo',payParts:[{m:'efectivo',a:100},{m:'transferencia',a:300}]})); // cobro parcial
const Y=add(v1,bk('Y','2026-11-26','2026-11-30',{amount:100,payMethod:'efectivo',abonoReserva:190}));                                 // ampliación dividida en diciembre
Y.endDate='2026-12-03';Y.finance.push({id:'ampY',type:'income',concept:'Ampliación alquiler (2026-11-30 → 2026-12-03)',amount:90,date:'2026-11-30',notes:'x',payMethod:'tarjeta',payParts:[{m:'tarjeta',a:30},{m:'efectivo',a:60}]});
_syncBookingToVFinances(v1,Y);
add(v1,bk('Q','2026-11-28','2026-12-03',{payMethod:'efectivo',payParts:[{m:'efectivo',a:100},{m:'bizum',a:200}]}));                      // reparto entre meses
add(v1,bk('C','2026-11-16','2026-11-18',{payMethod:'bizum'}));                                                                       // un solo método (para dividirlo en la interfaz)
add(v2,bk('M','2026-11-05','2026-11-08',{payMethod:'efectivo',payParts:[{m:'efectivo',a:100},{m:'bizum',a:200}]}));                   // coche en gestión
_invalidateRsCache&&_invalidateRsCache();
_saveToCloud=async()=>{};
window.__AL=[];window.alert=m=>{__AL.push(String(m));};window.confirm=()=>true;
window.__B=id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b)return b;}};
return true;})()"""
def iva(x):return Fraction(x)*21/121
def c2(x):return float(round(Fraction(x)*100)/100)
# (importe cobrado, método) por mes
NOV=[(200,'transferencia'),(100,'efectivo'),(100,'efectivo'),(300,'bizum'),(40,'bizum'),(60,'efectivo'),(150,'bizum'),(150,'efectivo'),
     (50,'efectivo'),(150,'transferencia'),(100,'efectivo'),(50,'efectivo'),(100,'bizum'),(300,'efectivo')]  # S, M(gestión aparte), X…
def mes(m):
    return None
CON=('bizum','transferencia','tarjeta')
# Nov (sin gestión): S[100 ef,200 tr] · X[base 300 bz, extra 40 bz + 60 ef] · N[150 ef,150 bz] · P[50 ef,150 tr] · Y[base 100 ef] · Q[50 ef,100 bz] · C[300 bz]
N0=[(100,'efectivo'),(200,'transferencia'),(300,'bizum'),(40,'bizum'),(60,'efectivo'),(150,'efectivo'),(150,'bizum'),(50,'efectivo'),(150,'transferencia'),(100,'efectivo'),(60,'efectivo'),(120,'bizum'),(300,'bizum')]
GEST=[(100,'efectivo'),(200,'bizum')]
D0=[(30,'tarjeta'),(60,'efectivo'),(40,'efectivo'),(80,'bizum')]   # diciembre: ampliación de Y y mitad de Q
def tot(l,solo=None):return sum(iva(a) for a,m in l if solo is None or m in solo)
CARD="""(()=>{const n=s=>{const x=String(s).replace(/[^0-9,\\-]/g,'').replace(',','.');return x===''?NaN:parseFloat(x)};
  const card=document.getElementById('nbIva');if(!card)return null;
  return {rows:[...card.querySelectorAll('.nb-ivl b')].map(b=>n(b.textContent)),dec:n(card.querySelector('.dh-mg b').textContent),nota:(card.querySelector('.nb-ivn')||{}).textContent||''}})()"""
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CFR=true;window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return window.__CFR};")
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=300:pg.wait_for_timeout(ms)
    J(SETUP)
    P=lambda i:J("id=>{const b=__B(id),v=V.find(v=>(v.bookings||[]).includes(b));return _ivaBkParts(v,b).map(p=>[p.m,Math.round(p.amt*100)/100,p.pay])}",i)
    S=lambda l:sorted(l)
    print('── 1. Cálculo línea a línea ──')
    chk(S(P('S'))==S([['2026-11',100,'efectivo'],['2026-11',200,'transferencia']]),'Dividido mixto: 300 € = 100 € efectivo + 200 € transferencia → solo los 200 € llevan IVA',P('S'))
    chk(S(P('X'))==S([['2026-11',300,'bizum'],['2026-11',40,'bizum'],['2026-11',60,'efectivo']]),'Extra dividido (100 € = 40 bizum + 60 efectivo) con el alquiler por Bizum: cada parte con su método',P('X'))
    chk(S(P('N'))==S([['2026-11',150,'efectivo'],['2026-11',150,'bizum']]),'Sin cuadrar (líneas 100 + 100 de 300 €): el IVA se reparte según las líneas, mitad y mitad',P('N'))
    chk(S(P('P'))==S([['2026-11',50,'efectivo'],['2026-11',150,'transferencia']]),'Cobro parcial (200 € de 400 €): se reparte por las líneas (25 % / 75 %)',P('P'))
    chk(S(P('Y'))==S([['2026-11',100,'efectivo'],['2026-12',30,'tarjeta'],['2026-12',60,'efectivo']]),'Ampliación dividida en diciembre (30 tarjeta + 60 efectivo): va a su mes, aparte del alquiler',P('Y'))
    chk(S(P('Q'))==S([['2026-11',60,'efectivo'],['2026-11',120,'bizum'],['2026-12',40,'efectivo'],['2026-12',80,'bizum']]),'Alquiler dividido que cruza de mes (3/5 en noviembre, 2/5 en diciembre): cada mes lleva su parte con la misma proporción',P('Q'))
    chk(P('C')==[['2026-11',300,'bizum']],'Un solo método: igual que antes',P('C'))
    r=J("({n:_ivaMes('2026-11'),d:_ivaMes('2026-12'),o:_ivaMes('2026-10')})")
    allN=tot(N0+GEST);mixN=tot(N0+GEST,CON)
    chk(abs(r['n']['all']-c2(allN))<0.011 and abs(r['n']['mix']-c2(mixN))<0.011,'Noviembre: IVA de todos los cobros %.2f y a declarar %.2f'%(c2(allN),c2(mixN)),r['n'])
    chk(abs(r['n']['gest']-c2(tot(GEST,CON)))<0.011,'Coche en gestión (200 € de 300 € por Bizum): IVA sobre el alquiler completo en proporción = %.2f'%c2(tot(GEST,CON)),r['n'])
    chk(abs(r['d']['all']-c2(tot(D0)))<0.011 and abs(r['d']['mix']-c2(tot(D0,CON)))<0.011,'Diciembre: %.2f de IVA a declarar (tarjeta 30 € + Bizum 80 €)'%c2(tot(D0,CON)),r['d'])
    chk(r['o']['all']==0 and r['o']['mix']==0,'Octubre sin cobros: 0',r['o'])
    print('── 2. Tarjeta de Negocio (mes) ──')
    J("nav('biz');setBizFM('2026-11')");W(500);c=J(CARD)
    ben=J("(()=>{const e=_getBizEntriesWithMgmt().filter(e=>e.date.slice(0,7)==='2026-11');return Math.round((e.filter(x=>x.type==='income'&&!_isDepositInc(x)).reduce((s,x)=>s+x.amount,0)-e.filter(x=>x.type==='expense').reduce((s,x)=>s+x.amount,0))*100)/100})()")
    chk(c and abs(c['rows'][0]-ben)<0.011 and abs(c['rows'][1]-(ben-c2(allN)))<0.011 and abs(c['rows'][2]-(ben-c2(mixN)))<0.011 and abs(c['dec']-c2(mixN))<0.011,'Noviembre: beneficio %.2f · si todo llevara IVA %.2f · mixto %.2f · a declarar %.2f'%(ben,ben-c2(allN),ben-c2(mixN),c2(mixN)),c)
    chk(c and 'alquiler completo' in c['nota'] and 'se resta entero' in c['nota'],'La nota de gestión sigue ahí (IVA sobre el alquiler completo, restado entero)',c and c['nota'])
    J("setBizFM('2026-12')");W(300);c=J(CARD)
    chk(c and abs(c['dec']-c2(tot(D0,CON)))<0.011,'Filtro de mes: diciembre muestra solo su IVA a declarar',c)
    J("setBizFM('2026-10')");W(300);c=J(CARD)
    chk(c and c['dec']==0,'Filtro de mes: octubre, 0',c)
    print('── 3. Ficha: dividir, avisar, volver a una línea ──')
    def ficha(i):J("([id])=>{try{closeSheet()}catch(e){};openV('v1');showBooking(id)}",[i]);W(500)
    ficha('S')
    ln=J("[...document.querySelectorAll('#ivaR_b0 .iva-ln')].map(l=>[l.querySelector('select').value,l.querySelector('input').value])")
    chk(ln==[['efectivo','100'],['transferencia','200']],'Un alquiler ya dividido muestra sus líneas (método + importe)',ln)
    chk(not J("!!document.querySelector('#ivaR_b0 .iva-w')"),'Las líneas cuadran (100 + 200 = 300): sin aviso')
    ficha('N')
    w=J("(()=>{const e=document.querySelector('#ivaR_b0 .iva-w');return e?[e.textContent.replace(/\\s+/g,' ').trim(),getComputedStyle(e).color]:null})()")
    chk(w and 'suman 200,00' in w[0].replace('\xa0',' ') and 'faltan 100,00' in w[0].replace('\xa0',' ') and 'Se guarda igualmente' in w[0],'Sin cuadrar: aviso visible «Las líneas suman 200 € y el importe es 300 € (faltan 100 €)», sin bloquear',w)
    chk(w and w[1]=='rgb(232, 163, 61)','El aviso va en ámbar de aviso (--color-warn #E8A33D, semáforo), no en rojo',w)
    ficha('C')
    chk(J("!!document.querySelector('#ivaR_b0 select#ivaP_b0')") and not J("!!document.querySelector('#ivaR_b0 .iva-ln')"),'Por defecto, un solo selector (como antes) y el botón «+ dividir pago»')
    bt=J("(()=>{const b=document.querySelector('#ivaR_b0 .iva-sp');return b?b.textContent.trim():null})()")
    chk(bt=='+ dividir pago','Botón «+ dividir pago»',bt)
    J("document.querySelector('#ivaR_b0 .iva-sp').click()");W(200)
    b=J(BK,'C');chk(b.get('payParts')==[{'m':'bizum','a':300},{'m':'efectivo','a':0}] and b['payMethod']=='bizum','Al dividir: dos líneas (Bizum 300 € y efectivo 0 €); payMethod = método de la primera',[b.get('payParts'),b.get('payMethod')])
    if H.CAPTURAS:J("document.getElementById('ivaR_b0').scrollIntoView({block:'center'});0");W(150)
    # cambiar importes y método de la 2.ª línea: 100 bizum + 200 transferencia
    J("""()=>{const set=(id,v)=>{const e=document.getElementById(id);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));};
      set('ivaA_b0_0','100');set('ivaS_b0_1','transferencia');set('ivaA_b0_1','200');}""");W(200)
    b=J(BK,'C');chk(b.get('payParts')==[{'m':'bizum','a':100},{'m':'transferencia','a':200}],'Cambiar método e importe de las líneas se guarda',b.get('payParts'))
    chk(not J("!!document.querySelector('#ivaR_b0 .iva-w')") and S(P('C'))==S([['2026-11',100,'bizum'],['2026-11',200,'transferencia']]),'Cuadra: sin aviso y el IVA va línea a línea (100 € Bizum + 200 € transferencia)',P('C'))
    J("document.querySelectorAll('#ivaR_b0 .iva-sp')[0].click()");W(150)
    b=J(BK,'C');chk(len(b['payParts'])==3 and b['payParts'][2]=={'m':'efectivo','a':0},'«+ añadir línea»: una tercera línea con lo que falta (0 €)',b['payParts'])
    # sin cuadrar: se guarda igualmente
    J("""()=>{const e=document.getElementById('ivaA_b0_0');e.value='50';e.dispatchEvent(new Event('change',{bubbles:true}));}""");W(150)
    chk(J("!!document.querySelector('#ivaR_b0 .iva-w')") and J(BK,'C')['payParts'][0]['a']==50,'Sin cuadrar (50 + 200 + 0 de 300): avisa y guarda igualmente')
    # medidas táctiles y desbordamiento (móvil)
    m=J("""(()=>{const r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.width),Math.round(b.height)]};const row=document.getElementById('ivaR_b0');
      return {x:[...row.querySelectorAll('.iva-x')].map(r),sp:r(row.querySelector('.iva-sp')),sel:[...row.querySelectorAll('select')].map(r),inp:[...row.querySelectorAll('input')].map(r),
        over:row.scrollWidth>row.clientWidth+1,sheet:[...row.querySelectorAll('*')].some(e=>e.getBoundingClientRect().right>document.getElementById('SC').getBoundingClientRect().right+1)}})()""")
    chk(all(w>=44 and h>=44 for w,h in m['x']) and m['sp'][1]>=44 and all(h>=44 for w,h in m['sel']+m['inp']) and not m['over'] and not m['sheet'],'Móvil: botones, selectores e importes de al menos 44 px y nada se sale de la hoja',m)
    if H.CAPTURAS:
        J("document.getElementById('ivaR_b0').scrollIntoView({block:'center'});0");W(200);pg.screenshot(path=os.path.join(H.CAPTURAS,'iva-dividido-ficha-movil-oscuro.png'))
    # volver a una línea
    J("document.querySelectorAll('#ivaR_b0 .iva-x')[2].click()");W(150)
    chk(len(J(BK,'C')['payParts'])==2,'Quitar una línea (quedan 2): sigue dividido')
    J("document.querySelectorAll('#ivaR_b0 .iva-x')[1].click()");W(150)
    b=J(BK,'C')
    chk('payParts' not in b and b['payMethod']=='bizum','Volver a una sola línea: se borra payParts y payMethod queda con su método (bizum)',[b.get('payParts'),b.get('payMethod')])
    chk(J("!!document.querySelector('#ivaR_b0 select#ivaP_b0')") and J("document.getElementById('ivaP_b0').value")=='bizum','La fila vuelve al selector único')
    print('── 4. Edición del alquiler ──')
    J("([id])=>{try{closeSheet()}catch(e){};openV('v1');editBooking(id)}",['S']);W(500)
    chk(J("document.getElementById('rPay').disabled"),'Alquiler con pago dividido: el selector del formulario está desactivado (se cambia en la ficha)')
    J("([id])=>{submitEditBooking(id)}",['S']);W(600)
    b=J(BK,'S');chk(b.get('payParts')==[{'m':'efectivo','a':100},{'m':'transferencia','a':200}] and b['payMethod']=='efectivo','Guardar la edición conserva payParts y payMethod',[b.get('payParts'),b.get('payMethod')])
    print('── 5. Copia de seguridad v4 ──')
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    gb=lambda o,i:[x for v in o['vehicles'] for x in v['bookings'] if x['id']==i][0]
    chk(gb(bo,'S').get('payParts')==[{'m':'efectivo','a':100},{'m':'transferencia','a':200}] and gb(bo,'X')['extras'][0].get('payParts')==[{'m':'bizum','a':40},{'m':'efectivo','a':60}] and any(f.get('payParts') for f in gb(bo,'Y')['finance']),'La copia exporta payParts del alquiler, del extra y de la ampliación')
    chk(','.join(bo)=='version,exportedAt,vehicles,bizFinances,owners,clients,recurring,quotes,settings,fines,ownerClosings,company,photos' and J("_validateBackup(_backupObject())")=='','Las claves de la copia son las de siempre y la copia es válida')
    antes={i:J(BK,i) for i in ('S','X','Y','N')}
    J(IMP,bo);W(1800)
    chk(all(J(BK,i)==antes[i] for i in antes),'Importar la copia devuelve los alquileres idénticos, con sus líneas',J("window.__AL"))
    old=copy.deepcopy(bo)
    for v in old['vehicles']:
        for x in v['bookings']:
            x.pop('payParts',None)
            for e in x.get('extras',[]):e.pop('payParts',None)
            for f in x.get('finance',[]):f.pop('payParts',None)
    J("o=>{window.__OLD=o}",old)
    chk(J("_validateBackup(__OLD)")=='','Una copia sin payParts es válida')
    J(IMP,old);W(1800)
    chk(not J("window.__AL.length") and 'payParts' not in J(BK,'S') and J(BK,'S')['payMethod']=='efectivo','Importarla funciona: queda el método de siempre (payMethod), sin líneas',J("window.__AL"))
    mal=copy.deepcopy(bo)
    gb(mal,'S')['payParts']=[{'m':'cheque','a':100},{'m':'efectivo','a':200}]            # método desconocido
    gb(mal,'X')['extras'][0]['payParts']=[{'m':'bizum','a':-5},{'m':'efectivo','a':60}]   # importe negativo
    gb(mal,'N')['payParts']='100 efectivo'                                                  # no es una lista
    gb(mal,'P')['payParts']=[{'m':'efectivo','a':'100'},{'m':'bizum','a':1}]                # importe no numérico
    gb(mal,'Q')['payParts']=[{'m':'efectivo','a':300}]                                      # una sola línea
    gb(mal,'M')['payParts']=[{'m':'efectivo','a':100},{'m':'bizum','a':200}]                # este es válido y se queda
    [f for f in gb(mal,'Y')['finance'] if f.get('payParts')][0]['payParts']=[{'m':'tarjeta'},{'m':'efectivo','a':60}]  # sin importe
    J("o=>{window.__MAL=o}",mal)
    chk(J("_validateBackup(__MAL)")=='','Una copia con payParts inválidos no se rechaza: se descartan esos campos')
    J(IMP,mal);W(1800)
    chk(not J("window.__AL.length"),'Importar sin alertas',J("window.__AL"))
    chk('payParts' not in J(BK,'S') and 'payParts' not in J(BK,'X')['extras'][0] and 'payParts' not in J(BK,'N') and 'payParts' not in J(BK,'P') and 'payParts' not in J(BK,'Q'),'Inválidos descartados (método desconocido, importe negativo o no numérico, no es lista, una sola línea): queda el payMethod',
        [J(BK,i).get('payParts') for i in ('S','N','P','Q')])
    chk(not any(f.get('payParts') for f in J(BK,'Y')['finance']),'Línea de ampliación sin importe: descartada')
    chk(J(BK,'M').get('payParts')==[{'m':'efectivo','a':100},{'m':'bizum','a':200}],'Un payParts válido se conserva en la misma copia')
    br.close()
H.fin()
