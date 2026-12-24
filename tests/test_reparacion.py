# Herramientas de reparación (auditoría 13/12/2026, A2 + A3; propuesta 10 de Producto). Datos inventados (PRUEBA). Fecha fija: 20/11/2026 (Madrid).
#  · Finanzas del coche ya no tiene «Sincronizar ampliaciones» (ni la función). Las copias que dejó ese botón en v.finances (_syncedFromBookingFinance)
#    siguen en los datos de quien lo pulsó: no cuentan en ingresos, Negocio, liquidación ni IVA (antes el IVA salía inflado).
#  · «Recalcular prorrateo» (Ajustes → Copia de seguridad → Mantenimiento) rehace cada alquiler no cancelado con _syncBookingToVFinances (el icono de cada
#    alquiler): no borra las ampliaciones ni duplica nada; es idempotente; no toca los cancelados; un alquiler antiguo sin prorrateo recupera su ingreso.
# Uso: python3 tests/test_reparacion.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
def _srcAll():  # index.html y los js/*.js de al lado (PR 5 de la división)
    d=os.path.dirname(H.INDEX);j=os.path.join(d,'js')
    return ''.join(open(f,encoding='utf-8').read() for f in [H.INDEX]+([os.path.join(j,x) for x in sorted(os.listdir(j)) if x.endswith('.js')] if os.path.isdir(j) else []))
chk=H.chk
SETUP=r"""(()=>{
V=V.filter(v=>['v1','v2'].includes(v.id));BF.length=0;RR=[];
V.forEach(v=>{v.bookings=[];v.finances=[];v.calendar={};});
const v1=V.find(v=>v.id==='v1'),v2=V.find(v=>v.id==='v2');
v1.vtype='own';v2.vtype='managed';v2.ownerId='o1';v2.commission=30;
const bk=(id,s,e,x)=>Object.assign({id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:'sinapp',amount:100,clientName:'PRUEBA '+id,finance:[],extras:[],fianza:0},x||{});
const add=(v,b)=>{v.bookings.push(b);const fe=proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id);fe.forEach(e=>v.finances.push(e));b.financeIds=fe.map(e=>e.id);b.financeId=b.financeIds[0]||null;return b;};
// A · propio, cruza de mes, extra contratado, ampliación (transferencia), cobro de km en la devolución e ingreso adicional; cobrado del todo (Bizum)
const A=add(v1,bk('A','2026-10-28','2026-11-03',{amount:180,payMethod:'bizum',abonoReserva:180+59.94+60+19+25,cobrado:true,paid:true,returned:true,delivered:true}));
A.extras=[{id:'exP',label:'Protección PRUEBA',amount:59.94}];
A.finance.push({id:'axA',type:'income',concept:'Protección PRUEBA',amount:59.94,date:'2026-10-28',notes:'Extra contratado',_autoExtra:true});
v1.finances.push({id:'vxA',type:'income',date:'2026-10-01',category:'Protección PRUEBA',amount:59.94,description:'x',_bookingId:'A',_autoExtra:true});
A.endDate='2026-11-05';
A.finance.push({id:'ampA',type:'income',concept:'Ampliación alquiler (2026-11-03 → 2026-11-05)',amount:60,date:'2026-11-03',notes:'x',payMethod:'transferencia'});
A.finance.push({id:'kmA',type:'income',concept:'Exceso de km',amount:19,date:'2026-11-05',_returnCharge:true});
A.finance.push({id:'liA',type:'income',concept:'Limpieza PRUEBA',amount:25,date:'2026-11-05'});
_syncBookingToVFinances(v1,A);
// C · propio, cancelado con penalización del cliente (copia en v.finances, como submitCancelBooking)
const C=add(v1,bk('C','2026-11-25','2026-11-27',{amount:90,payMethod:'bizum',abonoReserva:40,cancelled:true,cancellation:{by:'client',penalty:40,date:'2026-11-18'}}));
C.finance.push({id:'penC',date:'2026-11-18',concept:'Penalización cancelación (cliente)',amount:40,type:'income',notes:'x',_cancellation:true});
v1.finances.push({id:'vpenC',date:'2026-11-18',concept:'Penalización cancelación (cliente)',amount:40,type:'income',notes:'x',_cancellation:true,bookingId:'C',vehicleId:'v1'});
// B · en gestión, cruza de mes, ampliación; gastos 5.3 (combustible) y 5.2 (seguro)
const B=add(v2,bk('B','2026-10-30','2026-11-02',{amount:120,payMethod:'bizum',abonoReserva:160,cobrado:true,paid:true}));
B.endDate='2026-11-04';
B.finance.push({id:'ampB',type:'income',concept:'Ampliación alquiler (2026-11-02 → 2026-11-04)',amount:40,date:'2026-11-02',notes:'x',payMethod:'bizum'});
_syncBookingToVFinances(v2,B);
v2.finances.push({id:'g1',type:'expense',amount:40,date:'2026-11-10',category:'Combustible',desc:''},{id:'g2',type:'expense',amount:300,date:'2026-11-05',category:'Seguro',desc:''});
_invalidateRsCache&&_invalidateRsCache();_saveToCloud=async()=>{};
window.__AL=[];window.alert=m=>__AL.push(String(m));window.confirm=()=>true;
// El antiguo «Sincronizar ampliaciones» (main f10501e), copiado tal cual para fabricar los datos que dejó en quien lo pulsó
window.__oldSync=function(){V.forEach(function(v){if(!v.finances)v.finances=[];(v.bookings||[]).forEach(function(b){(b.finance||[]).forEach(function(f){
  if(f.type!=='income')return;if(f._autoExtra)return;
  const alreadyIn=(v.finances||[]).some(function(vf){return vf.bookingId===b.id&&vf._extension&&Math.abs(Number(vf.amount)-Number(f.amount))<0.01&&(vf.date||'').slice(0,7)===(f.date||'').slice(0,7);});
  if(alreadyIn)return;if((b.financeIds||[]).includes(f.id))return;
  v.finances.push({id:uid(),type:'income',date:f.date||todayStr(),category:'Ampliación alquiler',amount:Number(f.amount),description:(f.concept||'Ampliación'),bookingId:b.id,_extension:true,_syncedFromBookingFinance:true});});});});};
return true;})()"""
# Dinero que ve Rafael: ingresos y gastos de cada coche, Negocio por mes, liquidación del coche en gestión, IVA de oct/nov/dic y la lista de Finanzas del coche
SNAP=r"""(()=>{const R=x=>Math.round(x*100)/100,v1=V.find(v=>v.id==='v1'),v2=V.find(v=>v.id==='v2'),r={};
  r.tInc=[R(tInc(v1)),R(tInc(v2))];r.tExp=[R(tExp(v1)),R(tExp(v2))];
  const be={};_getBizEntriesWithMgmt().forEach(e=>{const k=e.date.slice(0,7)+' '+e.type;be[k]=R((be[k]||0)+Number(e.amount));});r.biz=be;
  const st=_settleTotals(v2,_getVehicleAllFinances(v2));r.settle=['tI','tE','commAmt','toOwner','deficit'].map(k=>R(st[k]));
  r.iva=['2026-10','2026-11','2026-12'].map(m=>{const x=_ivaMes(m);return [x.all,x.mix,x.gest];});
  r.disp=[v1,v2].map(v=>R(_getVehicleAllFinancesDisplay(v).filter(e=>e.type==='income'&&!e._bfEntry&&!_isDepositInc(e)).reduce((s,e)=>s+Number(e.amount),0)));
  return r;})()"""
CNT=r"""(()=>{const o={};V.forEach(v=>{const f=v.finances||[];o[v.id]={n:f.length,sync:f.filter(e=>e._syncedFromBookingFinance).map(e=>e.bookingId).sort(),ext:f.filter(e=>e._extension&&!e._syncedFromBookingFinance).length,
  base:f.filter(e=>e.autoFromBooking&&!e._extension).map(e=>e.bookingId).sort(),pen:f.filter(e=>e.id==='vpenC').length};});return o;})()"""
def run():
    with H.playwright() as p:
        br=H.launch(p)
        ctx,pg=H.open_app(br)
        J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=300:pg.wait_for_timeout(ms)
        J(SETUP)
        S0=J(SNAP);C0=J(CNT)
        print('Cifras de partida:',json.dumps(S0,ensure_ascii=False))
        # Cifras a mano del escenario (para que la referencia no sea solo «lo que ya salía»)
        chk(S0['tInc']==[343.94+40,160.0],'Ingresos de partida: v1 = 180 + 59,94 + 60 + 19 + 25 + penalización 40 = 383,94; v2 = 120 + 40 = 160',S0['tInc'])
        chk(C0['v1']['ext']>0 and C0['v2']['ext']>0,'De partida, las ampliaciones de A y B tienen su prorrateo (_extension)',C0)
        # ── 1 · Finanzas del coche: sin «Sincronizar ampliaciones» ──
        J("openV('v1');switchTab('finances')");W(400)
        t=J("document.getElementById('PC').innerText")
        chk('Sincronizar ampliaciones' not in t and 'Añadir movimiento' in t,'Finanzas del coche: no está el botón «Sincronizar ampliaciones» (sí «Añadir movimiento»)')
        chk(J("typeof syncBookingExtensions")=='undefined' and 'syncBookingExtensions' not in _srcAll(),'La función syncBookingExtensions ya no existe en index.html ni en js/*.js')
        # ── 2 · Datos que dejó el botón antiguo: no cuentan en nada (A3) ──
        J("__oldSync()")
        C1=J(CNT)
        chk(C1['v1']['sync']==['A','A','C'] and C1['v2']['sync']==[],'Copias del botón antiguo fabricadas: km y limpieza de A y la penalización de C (la ampliación ya estaba)',C1)
        S1=J(SNAP)
        for k,l in (('tInc','ingresos por coche'),('tExp','gastos por coche'),('biz','Negocio por mes'),('settle','liquidación de v2'),('disp','lista de Finanzas del coche'),('iva','IVA de oct, nov y dic (antes salía inflado)')):
            chk(S1[k]==S0[k],'Con las copias del botón antiguo en los datos, no cambia: '+l,'%s → %s'%(S0[k],S1[k]))
        # ── 3 · «Recalcular prorrateo» desde la hoja de copia (A2) ──
        J("openBackup()");W(300)
        chk(J("!!document.querySelector('#SC button[onclick^=\"recalcAllBookings\"]')"),'La hoja de copia mantiene «Recalcular prorrateo de todos los alquileres»')
        J("document.querySelector('#SC button[onclick^=\"recalcAllBookings\"]').click()");W(300)
        al=J("__AL.slice(-1)[0]||''")
        chk(al.startswith('Recalculados 2 alquileres') and 'los cancelados no se tocan' in al,'Aviso: 2 alquileres recalculados (A y B; el cancelado no)',al)
        S2=J(SNAP);C2=J(CNT)
        for k,l in (('tInc','ingresos por coche (no se pierde la ampliación ni el extra)'),('tExp','gastos por coche'),('biz','Negocio por mes'),('settle','liquidación de v2'),('disp','lista de Finanzas del coche'),('iva','IVA de oct, nov y dic')):
            chk(S2[k]==S0[k],'Tras «Recalcular prorrateo», igual que antes: '+l,'%s → %s'%(S0[k],S2[k]))
        chk(C2['v1']['ext']==C0['v1']['ext'] and C2['v2']['ext']==C0['v2']['ext'],'Tras recalcular siguen las mismas entradas de prorrateo de las ampliaciones (_extension)',C2)
        chk(C2['v1']['sync']==['C'],'Recalcular quita las copias del botón antiguo de los alquileres que rehace (queda la del cancelado, que no se toca y no cuenta)',C2['v1']['sync'])
        chk(C2['v1']['pen']==1 and C2['v1']['base'].count('C')==C0['v1']['base'].count('C'),'El cancelado C no se toca: su copia de la penalización y su prorrateo siguen',C2['v1'])
        J("recalcAllBookings()");W(200)
        S3=J(SNAP);C3=J(CNT)
        chk(S3==S2 and C3==C2,'Recalcular dos veces da lo mismo (no duplica)','%s / %s'%(C2,C3))
        # El icono de cada alquiler (repairBookingFinances) hace lo mismo
        J("openV('v1');repairBookingFinances('A')");W(200)
        chk(J(SNAP)==S2,'El icono «Sincronizar finanzas» de un alquiler deja las mismas cifras')
        # ── 4 · Alquiler antiguo sin prorrateo en v.finances: recalcular le devuelve su ingreso (y el IVA no cambia) ──
        J("(()=>{const v1=V.find(v=>v.id==='v1');v1.bookings.push({id:'L',startDate:'2026-11-10',startTime:'10:00',endDate:'2026-11-14',endTime:'10:00',platform:'sinapp',amount:200,clientName:'PRUEBA L',finance:[],extras:[],fianza:0,payMethod:'bizum',abonoReserva:200,cobrado:true,paid:true});_invalidateRsCache&&_invalidateRsCache();})()")
        S4=J(SNAP)
        J("recalcAllBookings()");W(200)
        S5=J(SNAP)
        chk(round(S5['tInc'][0]-S4['tInc'][0],2)==200 and round(S5['biz']['2026-11 income']-S4['biz']['2026-11 income'],2)==200,'Alquiler antiguo sin prorrateo: recalcular suma sus 200 € a v1 y a Negocio de noviembre','%s → %s'%(S4['tInc'],S5['tInc']))
        chk(S5['iva']==S4['iva'],'Ese alquiler ya contaba en el IVA (por su fecha de inicio): no cambia',S5['iva'])
        chk(not H.ERRS,'Sin errores JS',H.ERRS[:3])
        br.close()
run()
H.fin()
