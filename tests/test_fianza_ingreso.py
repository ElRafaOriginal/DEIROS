# Dinero · fianza retenida = ingreso del alquiler (#195, decisiones de Rafael del 04/12/2026).
# Al retener la fianza (total o en parte) se apunta UN movimiento de ingreso «Fianza retenida» en b.finance, con la estructura de siempre
# (id, type, concept, amount, date, notes; sin campos nuevos), por lo retenido menos los cargos de la devolución ya apuntados (_returnCharge),
# nunca negativo. Se crea, actualiza o borra con cada cambio (devuelta, retenida, parcial, importe, pendiente, deshacer «Devuelto», fianza
# del alquiler) y su fecha es la del día en que se crea o cambia su importe. No sale en «Por cobrar». En los coches en gestión suma a lo
# facturado y pasa por la comisión y la liquidación del propietario, salvo la parte que cubre gastos «Daño cliente» o «Franquicia» de ese
# mismo alquiler, que se compensa con ellos (ni facturado ni comisión). Sale en el recibo, y Analítica, Negocio e Inicio cuadran.
# Migración (Rafael, 04/12/2026): al abrir la app (y al restaurar una copia) las fianzas ya retenidas sin su movimiento lo reciben con la
# fecha de la retención, en un solo guardado por el camino de siempre; idempotente (la marca es el propio movimiento, id 'fzr_'+alquiler)
# y sin conflicto con dos móviles a la vez.
# Datos inventados. Fecha fija: 20/11/2026 (Madrid).
# fix1 (A8, 13/12/2026): solo se restan los cargos que NO estaban ya pagados con lo recibido (caso C: 350 = 300 + 50 de km → no se restan).
# Uso: python3 tests/test_fianza_ingreso.py
import sys,os,re,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
HOY='2026-11-20'
SETUP=r"""(()=>{
V=V.filter(v=>['v1','v2','v3'].includes(v.id));
V.forEach(v=>{v.bookings=[];v.finances=[];});
const v1=V.find(v=>v.id==='v1'),v2=V.find(v=>v.id==='v2'),v3=V.find(v=>v.id==='v3');
v1.vtype='own';v3.vtype='own';v2.vtype='managed';v2.ownerId='o1';v2.commission=30;
const bk=(id,s,e,x)=>Object.assign({id,startDate:s,startTime:'10:00',endDate:e,endTime:'10:00',platform:'sinapp',amount:300,clientName:'Cliente '+id,finance:[],extras:[],
  fianza:200,delivered:true,returned:true,kmStart:10000,kmEnd:10100,deliveredFuelLevel:'Lleno (100%)',returnedFuelLevel:'Lleno (100%)',abonoReserva:300,cobrado:true,paid:true},x||{});
const add=(v,b)=>{v.bookings.push(b);proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v.finances.push(e));return b;};
add(v1,bk('T','2026-11-02','2026-11-05'));                                       // retención total, sin cargos
add(v1,bk('P','2026-11-06','2026-11-08'));                                       // retención parcial, sin cargos
add(v3,bk('K','2026-11-09','2026-11-12',{returned:false,kmEnd:null,returnedFuelLevel:''}));  // devolución con km 24,60 + daños 100 (hoja «Registrar devolución»)
add(v3,bk('M','2026-11-13','2026-11-15',{returned:false,kmEnd:null,returnedFuelLevel:''}));  // cargos 250 > fianza 200
const c=add(v1,bk('C','2026-11-10','2026-11-12'));                               // cargos ya apuntados (50) y retención desde la ficha
c.finance.push({id:'rc1',type:'income',concept:'Exceso de km',amount:50,date:'2026-11-12',notes:'x',_returnCharge:true});c.abonoReserva=350;
add(v1,bk('S','2026-11-14','2026-11-16'));                                       // cambios de estado y deshacer
add(v1,bk('E','2026-11-16','2026-11-18'));                                       // editar la fianza del alquiler
add(v2,bk('G','2026-11-05','2026-11-08'));                                       // coche en gestión (30 %)
add(v1,bk('Q','2026-11-17','2026-11-19',{platform:'amovens',abonoReserva:0,cobrado:false,paid:false}));  // Amovens
add(v3,bk('X','2026-11-03','2026-11-04',{cancelled:true,cancellation:{by:'client',penalty:0,date:'2026-11-01'}}));  // cancelado
_invalidateRsCache&&_invalidateRsCache();
_saveToCloud=async()=>{};
window.__CF=[];window.confirm=m=>{__CF.push(String(m));return true;};window.prompt=()=>'Daños en la puerta';
window.__B=id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b)return b;}};
window.__V=id=>V.find(v=>(v.bookings||[]).some(b=>b.id===id));
window.__M=id=>(__B(id).finance||[]).filter(f=>f.type==='income'&&f.concept==='Fianza retenida').map(f=>({id:f.id,amount:f.amount,date:f.date,notes:f.notes,keys:Object.keys(f).sort().join(',')}));
window.__S=id=>{const b=__B(id),c=_bkCobro(b);return {m:__M(id),st:_fianzaStatus(b),tot:_bookingClientTotal(b),alq:c.alq,falta:c.falta,cst:c.st,rec:c.rec,
  inc:Math.round((b.finance||[]).filter(f=>f.type==='income').reduce((s,f)=>s+Number(f.amount),0)*100)/100};};
window.__R2=x=>Math.round(x*100)/100;
window.__NUM=()=>{const vs=V.filter(v=>!v.archived),m=['2026-11'],an=_anStats(vs,m),be={};_getBizEntriesWithMgmt().forEach(e=>{const k=e.date.slice(0,7)+' '+e.type;be[k]=__R2((be[k]||0)+Number(e.amount));});
  const v2=V.find(v=>v.id==='v2'),f2=_getVehicleAllFinances(v2).filter(e=>String(e.date).startsWith('2026-11')),s2=_ownerSettle(v2,f2,'2026-11');
  return {fac:__R2(an.fac),inc:__R2(an.inc),ben:__R2(an.ben),bizI:be['2026-11 income']||0,v1:__R2(tInc(V.find(v=>v.id==='v1'))),v3:__R2(tInc(V.find(v=>v.id==='v3'))),
    s2:{tI:__R2(s2.tI),commAmt:__R2(s2.commAmt),toOwner:__R2(s2.toOwner),mgr:__R2(s2.mgr)},biz2:__R2(bizContrib(v2).inc),pc:_porCobrar().tot};};
return true;})()"""
def run():
  with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};")
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=300:pg.wait_for_timeout(ms)
    J(SETUP);J(H.PDFTEXT);S=lambda i:J("__S(%s)"%json.dumps(i))
    N0=J("__NUM()")
    chk(N0['s2']=={'tI':300,'commAmt':90,'toOwner':210,'mgr':90},'Antes: coche en gestión, noviembre 300 → comisión 90, propietario 210',N0['s2'])
    # ── 1. Retención total sin cargos (botón «Retenida» de la ficha) ──
    J("retainFianzaFull('T')");W()
    s=S('T')
    chk(len(s['m'])==1 and s['m'][0]['amount']==200 and s['m'][0]['date']==HOY,'Total: un ingreso «Fianza retenida» de 200 € con la fecha de hoy',s['m'])
    chk(s['m'] and s['m'][0]['keys']=='amount,concept,date,id,notes,type','Total: el movimiento solo tiene los campos de siempre (id, type, concept, amount, date, notes)',s['m'])
    chk(s['m'] and H.N(s['m'][0]['notes'])=='Retenido 200,00 € de la fianza','Total: nota «Retenido 200,00 € de la fianza»',s['m'])
    chk(s['tot']==500 and s['alq']==300 and s['falta']==0 and s['cst']=='cob','Total: el total del alquiler sube a 500 pero lo que se cobra sigue siendo 300: cobrado, nada por cobrar',s)
    # ── 2. Retención parcial sin cargos (Retener parte) ──
    J("document.body.insertAdjacentHTML('beforeend','<input id=\"fzAmt_P\" value=\"80\"><input id=\"fzRsn_P\" value=\"Limpieza\">');retainFianzaPart('P');document.getElementById('fzAmt_P')?.remove();document.getElementById('fzRsn_P')?.remove()");W()
    s=S('P')
    chk(len(s['m'])==1 and s['m'][0]['amount']==80,'Parcial: «Fianza retenida» de 80 €',s['m'])
    chk(s['falta']==0 and s['cst']=='cob','Parcial: sigue cobrado (no sale en «Por cobrar»)',s)
    # ── 3. Devolución con cargos (hoja «Registrar devolución»): km 24,60 + daños 100 → retiene 124,60; ingreso = 100 (sin doble conteo) ──
    def devolver(bid,km,fu,dn):
        J("([b,k,f,d])=>{openV(__V(b).id);openReturnModal(b);const g=id=>document.getElementById(id),ev=e=>e.dispatchEvent(new Event('input',{bubbles:true}));"
          "g('retKm').value='10500';ev(g('retKm'));document.querySelector('.al-fu[data-for=\"retFuel\"] button[data-v=\"Lleno (100%)\"]').click();"
          "g('retKmAmt').value=String(k);ev(g('retKmAmt'));g('retFuelAmt').value=String(f);ev(g('retFuelAmt'));const lh=document.getElementById('retLateH');if(lh){lh.value='0';_retLateAmtSync();}if(g('retFzDn')){g('retFzDn').value=String(d);ev(g('retFzDn'));}}",[bid,km,fu,dn]);W()
        pg.locator('#SC button',has_text='Confirmar devolución').click(timeout=3000);W(500)
    devolver('K',24.6,0,100)
    s=S('K');b=J("(()=>{const b=__B('K');return {st:b.fianzaStatus,R:b.fianzaRetainedAmount,rc:b.finance.filter(f=>f._returnCharge).map(f=>[f.concept,f.amount])}})()")
    chk(b['st']=='partial' and b['R']==124.6 and b['rc']==[['Exceso de km',24.6]],'Devolución: retiene 124,60 (km 24,60 + daños 100) y apunta el km como cargo',b)
    chk(len(s['m'])==1 and s['m'][0]['amount']==100,'Devolución: «Fianza retenida» = 124,60 − 24,60 de km ya apuntado = 100 (sin doble conteo)',s['m'])
    chk(s['m'] and H.N(s['m'][0]['notes'])=='Retenido 124,60 € de la fianza menos 24,60 € de cargos de la devolución','Devolución: la nota explica la resta',s['m'])
    chk(s['inc']==124.6,'Devolución: ingresos del alquiler fuera del precio = 124,60 = lo retenido',s)
    chk(s['falta']==0,'Devolución: nada por cobrar (la fianza paga el km y los daños)',s)
    devolver('M',150,100,0)
    s=S('M');st=J("__B('M').fianzaStatus")
    chk(st=='retained' and s['m']==[],'Cargos 250 > fianza 200: retenida entera, sin «Fianza retenida» (todo lo retenido ya son cargos)',[st,s['m']])
    # ── 4. Retención desde la ficha con cargos ya apuntados ──
    J("setBookingFianzaStatus('C','partial',30,'Km',true)");W()
    chk([x['amount'] for x in S('C')['m']]==[30],'Ficha: retener 30 con los 50 de cargos ya pagados con lo recibido (350) → 30 (A8: la fianza no los paga)',S('C')['m'])
    J("setBookingFianzaStatus('C','retained',null,'Km y rayón',true)");W()
    s=S('C')
    chk(len(s['m'])==1 and s['m'][0]['amount']==200,'Ficha: retenerla entera (200) con los 50 de cargos ya pagados → 200 (A8; antes 150)',s['m'])
    # ── 5. Cambios de estado y deshacer (mismo id mientras exista) ──
    J("setBookingFianzaStatus('S','partial',80,'Limpieza',true)");W();s1=S('S')['m']
    J("setBookingFianzaStatus('S','retained',null,'Daños',true)");W();s2=S('S')['m']
    chk(len(s1)==1 and s1[0]['amount']==80 and len(s2)==1 and s2[0]['amount']==200 and s2[0]['id']==s1[0]['id'],'Parcial 80 → retenida: el mismo movimiento pasa a 200',[s1,s2])
    J("setBookingFianzaStatus('S','partial',120,'Daños',true)");W();s3=S('S')['m']
    chk(len(s3)==1 and s3[0]['amount']==120 and s3[0]['id']==s1[0]['id'],'Cambiar el importe retenido a 120: se actualiza (no se duplica)',s3)
    J("__B('S').finance.find(f=>f.concept==='Fianza retenida').date='2026-11-02'");
    J("setBookingFianzaStatus('S','partial',120,'Otro motivo',true)");W();s4=S('S')['m']
    chk(s4 and s4[0]['date']=='2026-11-02','Mismo importe: el movimiento no se toca (conserva su fecha)',s4)
    J("setBookingFianzaStatus('S','partial',90,'Otro motivo',true)");W();s5=S('S')['m']
    chk(s5 and s5[0]['amount']==90 and s5[0]['date']==HOY,'Importe nuevo: fecha de hoy',s5)
    J("setBookingFianzaStatus('S','returned')");W()
    chk(S('S')['m']==[],'Retenida → devuelta: el movimiento se borra',S('S')['m'])
    J("setBookingFianzaStatus('S','retained',null,'Daños',true)");W()
    J("setBookingFianzaStatus('S','pending')");W()
    chk(S('S')['m']==[],'Deshacer (volver a «Pendiente»): el movimiento se borra',S('S')['m'])
    J("__B('S').finance.push({id:'man1',type:'income',concept:'fianza retenida',amount:55,date:'2026-11-01',notes:''})")
    J("setBookingFianzaStatus('S','partial',60,'Daños',true)");W();s6=S('S')['m']+J("__B('S').finance.filter(f=>f.id==='man1')")
    chk(J("__B('S').finance.filter(f=>_isFzRetInc(f)).length")==1 and J("__B('S').finance.find(f=>_isFzRetInc(f)).amount")==60,'Un «fianza retenida» apuntado a mano se reconoce (sin mayúsculas) y no se duplica',s6)
    # Deshacer «Devuelto» y volver a devolver con la fianza ya retenida
    J("setBookingFianzaStatus('T','retained',null,'Daños',true)")
    J("toggleReturn('T')");W()
    chk(S('T')['m'] and S('T')['m'][0]['amount']==200,'Deshacer «Devuelto» sin cargos: la retención sigue (200)',S('T'))
    devolver('T',30,0,0)
    s=S('T')
    chk(J("__B('T').fianzaStatus")=='retained' and s['m'] and s['m'][0]['amount']==170,'Volver a devolver con 30 de km y la fianza ya retenida: 200 − 30 = 170',s['m'])
    J("toggleReturn('T')");W()
    chk(S('T')['m'] and S('T')['m'][0]['amount']==200,'Deshacer «Devuelto» otra vez: se borran los 30 de km y vuelve a 200',S('T')['m'])
    devolver('T',0,0,0)
    # Editar la fianza del alquiler (200 → 150) con la fianza retenida entera
    J("setBookingFianzaStatus('E','retained',null,'Daños',true)");W()
    J("openV(__V('E').id);editBooking('E')");W()
    J("document.getElementById('rFianza').value='150';submitEditBooking('E')");W(500)
    s=S('E')
    chk(J("__B('E').fianza")==150 and s['m'] and s['m'][0]['amount']==150,'Editar el alquiler: fianza 200 → 150 con la retenida entera → «Fianza retenida» 150',s['m'])
    # Cancelado: el movimiento no cuenta; Amovens: cuenta igual (ingreso), sin «Por cobrar»
    J("setBookingFianzaStatus('Q','retained',null,'Daños',true)");W()
    s=S('Q')
    chk(s['m'] and s['m'][0]['amount']==200 and s['falta']==300,'Amovens retenida: ingreso 200; lo que «falta» es solo el alquiler (300), que cobra la plataforma',s)
    chk(J("_porCobrar().rows.every(r=>r.b.id!=='Q')"),'Amovens: no sale en «Por cobrar»')
    J("__B('X').fianzaStatus='retained';__B('X').fianzaRetainedAmount=200;_fzRetSync(__B('X'))")
    chk(J("__M('X').length")==0 and J("_fzRetInc(__B('X'))")==0,'Cancelado: sin movimiento y no cuenta')
    # ── 6. Coche en gestión: suma a lo facturado, comisión y liquidación ──
    N1=J("__NUM()")
    J("setBookingFianzaStatus('G','partial',100,'Rayón',true)");W()
    N2=J("__NUM()")
    chk(N2['s2']=={'tI':400,'commAmt':120,'toOwner':280,'mgr':120},'Gestión: noviembre 300 + 100 retenidos = 400 facturado → comisión 120, propietario 280',N2['s2'])
    chk(round(N2['biz2']-N1['biz2'],2)==30,'Gestión: lo que gana el negocio con el coche sube 30 (30 % de 100)',[N1['biz2'],N2['biz2']])
    chk(round(N2['fac']-N1['fac'],2)==100 and round(N2['inc']-N1['inc'],2)==30,'Analítica: «Facturado» +100 y beneficio flota +30 (la comisión)',[N1,N2])
    chk(round(N2['bizI']-N1['bizI'],2)==30,'Negocio: ingresos de noviembre +30 (comisión del coche en gestión)',[N1['bizI'],N2['bizI']])
    chk(N2['pc']==N1['pc'],'«Por cobrar» no cambia al retener',[N1['pc'],N2['pc']])
    liq=[H.N(t) for t in J("async()=>await __pdfText(()=>dlOwnerReport('o1','2026-11'))")]
    chk(not [t for t in liq if t.startswith('ERROR')] and 'TOTAL A PAGAR A ANA PROPIETARIA EJEMPLO' in liq and liq[liq.index('TOTAL A PAGAR A ANA PROPIETARIA EJEMPLO')+1]=='280,00 €','Liquidación PDF de noviembre: «TOTAL A PAGAR» 280,00 €',liq)
    chk('400,00 €' in liq and '120,00 €' in liq,'Liquidación PDF: facturado 400 y comisión 120',liq)
    J("setBookingFianzaStatus('G','returned')");W()
    N3=J("__NUM()")
    chk(N3['s2']==N0['s2'] and N3['biz2']==N1['biz2'],'Gestión: devolverla deja la liquidación como antes (300 → 90 / 210)',N3['s2'])
    # ── 7. Coches propios: Analítica, Negocio, informe e Inicio cuadran ──
    A=J("__NUM()")
    J("setBookingFianzaStatus('P','partial',80,'Limpieza',true)")  # sin cambio de importe (sigue 80)
    J("setBookingFianzaStatus('C','partial',120,'Km',true)");W()   # 200 → 120 (A8)
    B=J("__NUM()")
    chk(round(A['v1']-B['v1'],2)==80 and round(A['fac']-B['fac'],2)==80 and round(A['inc']-B['inc'],2)==80 and round(A['bizI']-B['bizI'],2)==80,
        'Propio: bajar la retención de C (200 → 120) baja 80 en el coche, Analítica (facturado y beneficio) y Negocio',[A,B])
    dash=H.N(J("nav('dashboard');document.getElementById('PC').innerText"))
    m=re.search(r'INGRESOS MES\s*([\d.,]+ €)',dash)
    eq=J(r"""(()=>{let t=BF.filter(e=>e.type==='income'&&!_isDepositInc(e)&&String(e.date).startsWith('2026-11')).reduce((s,e)=>s+Number(e.amount),0);
      V.filter(v=>!v.archived).forEach(v=>{t+=_plFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>e.date&&e.date.startsWith('2026-11')&&!e._bfEntry)).filter(e=>e.type==='income'&&!_isDepositInc(e)).reduce((s,e)=>s+Number(e.amount),0);});
      return new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(t).replace(/[  ]/g,' ');})()""")
    chk(m and m.group(1)==eq,'Inicio: «INGRESOS MES» incluye lo retenido (misma cuenta que siempre)',[m and m.group(1),eq])
    tot=J(r"""(()=>{const vs=V.filter(v=>!v.archived);let t=0;vs.forEach(v=>_getVehicleAllFinancesDisplay(v).forEach(e=>{if(e.type==='income'&&!e._bfEntry&&!_isDepositInc(e)&&String(e.date).startsWith('2026-11')&&_isFzRetInc({type:'income',concept:e.category}))t+=Number(e.amount);}));return __R2(t);})()""")
    exp=J("__R2(['T','P','K','C','S','E','Q','M','G','X'].reduce((s,id)=>s+_fzRetInc(__B(id)),0))")
    chk(tot==exp and exp==200+80+100+120+60+150+200,'Los ingresos «Fianza retenida» del mes que ven Inicio y la rentabilidad por plataforma son los de los alquileres (910; C = 120 por A8)',[tot,exp])
    # ── 7b. Coche en gestión con daños (Rafael, 04/12/2026): la parte que cubre «Daño cliente»/«Franquicia» del alquiler se compensa ──
    GEST=r"""async ([fz,ret,km,dmg,cat])=>{const v=V.find(v=>v.id==='v2');v.bookings=[];v.finances=[];
      const b={id:'GD',startDate:'2026-11-05',startTime:'10:00',endDate:'2026-11-08',endTime:'10:00',platform:'sinapp',amount:300,clientName:'Cliente GD',finance:[],extras:[],
        fianza:fz,delivered:true,returned:true,abonoReserva:300,cobrado:true,paid:true};
      v.bookings.push(b);proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v.finances.push(e));
      if(km)b.finance.push({id:'gk',type:'income',concept:'Exceso de km',amount:km,date:'2026-11-08',notes:'',_returnCharge:true});
      if(dmg)b.finance.push({id:'gd',type:'expense',concept:cat||'Daño cliente',amount:dmg,date:'2026-11-09',notes:''});
      _invalidateRsCache&&_invalidateRsCache();
      const net=()=>{const f=_plFins(v,_getVehicleAllFinancesDisplay(v).filter(e=>!e._bfEntry&&String(e.date).startsWith('2026-11')));return __R2(f.reduce((s,e)=>s+(e.type==='income'?1:e.type==='expense'?-1:0)*Number(e.amount),0));};
      const N0={an:__R2(_anStats([v],['2026-11']).ben),net:net()};
      if(ret)await setBookingFianzaStatus('GD',ret>=fz?'retained':'partial',ret,'Daños',true); // PR 20: ahora espera al diálogo propio (promesa)
      const f2=_getVehicleAllFinances(v).filter(e=>String(e.date).startsWith('2026-11')),o=_ownerSettle(v,f2,'2026-11');
      return {D:_fzRetInc(b),tI:__R2(o.tI),comm:__R2(o.commAmt),own:__R2(o.toOwner),mgr:__R2(o.mgr),biz:__R2(bizContrib(v).inc),an0:N0.an,an:__R2(_anStats([v],['2026-11']).ben),net0:N0.net,net:net(),
        twice:__R2(_ownerSettle(v,_fzCompFins(v,f2),'2026-11').tI)};}"""
    g=J(GEST,[300,0,0,300,''])
    chk(g['tI']==300 and g['comm']==90 and g['own']==210,'Gestión, sin retener y 300 de daño: 300 → comisión 90, propietario 210 (el daño no se le carga)',g)
    g=J(GEST,[300,300,0,300,''])
    chk(g['D']==300 and g['tI']==300 and g['comm']==90 and g['own']==210 and g['mgr']==90,'Gestión: 300 retenidos y 300 de «Daño cliente» → «Fianza retenida» 300, pero 0 al propietario: sigue 300 → 90 / 210',g)
    chk(g['biz']==90 and g['an']==g['an0'],'Gestión 300/300: Negocio (90) y Analítica (beneficio flota) no cambian: ingreso y gasto del daño se anulan',g)
    chk(g['net']==g['net0']+300,'Gestión 300/300: en Inicio (ingresos − gastos del coche) los 300 retenidos compensan los 300 del daño',g)
    chk(g['twice']==g['tI'],'La compensación no se aplica dos veces (informe del propietario)',g)
    g=J(GEST,[300,300,0,200,''])
    chk(g['D']==300 and g['tI']==400 and g['comm']==120 and g['own']==280,'Gestión: 300 retenidos y 200 de daño → 100 como ingreso normal: 400 → comisión 120, propietario 280',g)
    g=J(GEST,[300,300,50,200,''])
    chk(g['D']==250 and g['tI']==400 and g['comm']==120 and g['own']==280,'Gestión: 300 retenidos, 50 de km y 200 de daño → «Fianza retenida» 250; 200 compensan el daño y 50 normales: 300 + 50 km + 50 = 400 → 120 / 280',g)
    g=J(GEST,[300,100,0,100,'Franquicia'])
    chk(g['D']==100 and g['tI']==300 and g['comm']==90,'Gestión: «Franquicia» 100 cubierta por 100 retenidos → no cambia (300 → 90)',g)
    J(GEST,[300,300,0,200,''])
    liq=[H.N(t) for t in J("async()=>await __pdfText(()=>dlOwnerReport('o1','2026-11'))")]
    chk(not [t for t in liq if t.startswith('ERROR')] and liq[liq.index('TOTAL A PAGAR A ANA PROPIETARIA EJEMPLO')+1]=='280,00 €' and '100,00 €' in liq and '400,00 €' in liq,'Liquidación PDF (300 retenidos, 200 de daño): ingresos 400, la línea de la fianza por 100, «TOTAL A PAGAR» 280',liq)
    o=J(r"""(()=>{const v=V.find(v=>v.id==='v1'),b=__B('E');const i0=__R2(tInc(v));b.finance.push({id:'dd',type:'expense',concept:'Daño cliente',amount:150,date:'2026-11-18',notes:''});return [i0,__R2(tInc(v)),_fzRetInc(b)];})()""")
    chk(o[0]==o[1] and o[2]==150,'Coche propio: un «Daño cliente» en el alquiler no cambia el ingreso «Fianza retenida» (150) ni lo que suma el coche',o)
    # ── 8. Recibo ──
    def rec(bid):return [H.N(t) for t in J("async(b)=>await __pdfText(()=>generateReceiptPDF(b))",bid)]
    r=rec('P')
    chk(not [t for t in r if t.startswith('ERROR')] and '+ Fianza retenida' in r and r[r.index('+ Fianza retenida')+1]=='80,00 €','Recibo (parcial): línea «+ Fianza retenida» 80,00 €',r)
    i=r.index('TOTAL ALQUILER') if 'TOTAL ALQUILER' in r else -1
    chk(i>=0 and r[i+1:i+4]==['380,00 €','380,00 €','—'],'Recibo: TOTAL ALQUILER 380 = recibido 380, nada pendiente',r[i:i+4] if i>=0 else r)
    chk('ALQUILER COMPLETAMENTE ABONADO' in r and 'Retenido: 80,00 € · Devuelto: 120,00 € · Motivo: Limpieza' in ' '.join(r),'Recibo: «ALQUILER COMPLETAMENTE ABONADO» y el bloque de la fianza como siempre',r)
    r=rec('K')
    chk('+ Exceso de km' in r and '+ Fianza retenida' in r and r[r.index('+ Fianza retenida')+1]=='100,00 €' and r[r.index('+ Exceso de km')+1]=='24,60 €','Recibo con cargos: «+ Exceso de km» 24,60 y «+ Fianza retenida» 100,00 (= 124,60 retenidos)',r)
    i=r.index('TOTAL ALQUILER')
    chk(r[i+1:i+4]==['424,60 €','424,60 €','—'],'Recibo con cargos: TOTAL ALQUILER 424,60 = recibido, nada pendiente',r[i:i+4])
    r=rec('M')
    chk('+ Fianza retenida' not in r,'Recibo con cargos mayores que la fianza: sin «Fianza retenida»')
    # ── 9. Ficha del alquiler ──
    J("showBookingById('K')");W()
    fi=H.N(J("document.getElementById('SC').innerText"))
    chk('Fianza retenida' in fi and '+100,00 €' in fi and 'Retenido 124,60 €' in fi,'Ficha: «Fianza retenida» +100,00 € en Ingresos adicionales y «Retenido 124,60 €» en la fianza',fi[:600])
    chk(re.search(r'Falta por cobrar\s*0,00 €',fi,re.I) is not None,'Ficha: «Falta por cobrar» 0,00 €',fi[:600])
    J("closeSheet()")
    chk(not J("window.__AL||[]"),'Sin alertas',J("window.__AL||[]"))
    br.close()
run()
# ── Migración de las fianzas ya retenidas (al abrir la app) ──
MAIN="users/demo/data/main"
def datos_mig():
    D=H.datos()
    v1=[v for v in D['vehicles'] if v['id']=='v1'][0];v2=[v for v in D['vehicles'] if v['id']=='v2'][0]
    bk=lambda i,s,e,**k:dict({'id':i,'startDate':s,'startTime':'10:00','endDate':e,'endTime':'10:00','platform':'sinapp','amount':300,'clientName':'Cliente '+i,'finance':[],'extras':[],
        'fianza':200,'delivered':True,'returned':True,'abonoReserva':300,'cobrado':True,'paid':True},**k)
    v1['bookings']+=[bk('mO','2026-10-10','2026-10-14',fianzaStatus='retained',fianzaRetainedAmount=200,fianzaRetainedReason='Daños',fianzaReturnedAt='2026-10-15T22:30:00.000Z'),  # 00:30 del 16/10 en Madrid
      bk('mP','2026-11-01','2026-11-03',fianzaStatus='partial',fianzaRetainedAmount=60,fianzaRetainedReason='Limpieza',returnedAt='2026-11-03T09:00:00.000Z'),        # sin fianzaReturnedAt: devolución
      bk('mE','2026-11-04','2026-11-06',fianzaStatus='partial',fianzaRetainedAmount=40,fianzaRetainedReason='x'),                                                       # sin fechas: fin del alquiler
      bk('mC','2026-11-07','2026-11-08',fianzaStatus='partial',fianzaRetainedAmount=30,fianzaReturnedAt='2026-11-09T10:00:00.000Z',
         finance=[{'id':'mck','type':'income','concept':'Exceso de km','amount':50,'date':'2026-11-08','notes':'','_returnCharge':True}]),                               # cargos ≥ retenido: nada
      bk('mM','2026-11-09','2026-11-10',fianzaStatus='retained',fianzaRetainedAmount=200,fianzaReturnedAt='2026-11-11T10:00:00.000Z',
         finance=[{'id':'man','type':'income','concept':'Fianza retenida','amount':200,'date':'2026-11-11','notes':'a mano'}]),                                          # ya tenía su movimiento
      bk('mR','2026-11-11','2026-11-12',fianzaStatus='returned',fianzaReturnedAt='2026-11-13T10:00:00.000Z'),                                                          # devuelta: nada
      bk('mX','2026-10-01','2026-10-02',cancelled=True,fianzaStatus='retained',fianzaRetainedAmount=200)]                                                              # cancelado: nada
    v2['bookings'].append(bk('mG','2026-10-20','2026-10-22',fianzaStatus='retained',fianzaRetainedAmount=200,fianzaReturnedAt='2026-10-23T10:00:00.000Z'))
    return D
MOV="(()=>{const r={};V.forEach(v=>(v.bookings||[]).forEach(b=>{const m=(b.finance||[]).filter(f=>_isFzRetInc(f));if(m.length)r[b.id]=m.map(f=>[f.id,f.amount,f.date]);}));return r;})()"
def migracion():
  with H.playwright() as p:
    br=H.launch(p)
    D=datos_mig()
    ctx,pg=H.open_app(br,data=D,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=()=>true;",wait=2500)
    J=lambda js,a=None:pg.evaluate(js,a)
    m=J(MOV)
    exp={'mO':[['fzr_mO',200,'2026-10-16']],'mP':[['fzr_mP',60,'2026-11-03']],'mE':[['fzr_mE',40,'2026-11-06']],'mM':[['man',200,'2026-11-11']],'mG':[['fzr_mG',200,'2026-10-23']]}
    chk(m==exp,'Migración: cada fianza retenida sin movimiento lo recibe con la fecha de la retención (16/10 en Madrid), de la devolución o del fin; nada en cargos ≥ retenido, devuelta, cancelada ni la que ya lo tenía',m)
    cl=J("JSON.parse(JSON.stringify(window.__FS['%s']))"%MAIN)
    cm={b['id']:[[f['id'],f['amount'],f['date']] for f in b.get('finance',[]) if f.get('concept')=='Fianza retenida'] for v in cl['vehicles'] for b in v.get('bookings',[])}
    cm={k:x for k,x in cm.items() if x}
    chk(cm==exp and cl['rev']==2 and J("window.__FSOPS.filter(p=>p==='%s').length"%MAIN)==1,'Un solo guardado en la nube por el camino de siempre (rev 1 → 2), con los mismos movimientos',[cl['rev'],cm])
    keys=sorted([f for v in cl['vehicles'] for b in v['bookings'] if b['id']=='mO' for f in b['finance']][0].keys())
    chk(keys==['amount','concept','date','id','notes','type'],'Sin campos nuevos en el movimiento ni en el alquiler',keys)
    chk(not J("!!document.getElementById('cloudConflict')") and J("document.getElementById('loadingScreen').style.display")=='none','Sin aviso de conflicto y la app abierta')
    s=J(r"""(()=>{const v=V.find(v=>v.id==='v2'),f=_getVehicleAllFinances(v).filter(e=>String(e.date).startsWith('2026-10'));const o=_ownerSettle(v,f,'2026-10');return [Math.round(o.tI*100)/100,Math.round(o.commAmt*100)/100];})()""")
    chk(s==[200,60],'Coche en gestión: la de octubre entra en octubre (regla antigua: 200 → comisión 60; cambia una liquidación ya pagada, aceptado)',s)
    n=J("_fzRetMigrate()");r=J("_qtAutoRejectBoot()");pg.wait_for_timeout(1200)
    chk(n==0 and r=='ok' and J("window.__FSOPS.filter(p=>p==='%s').length"%MAIN)==1 and J(MOV)==exp,'Idempotente: otra pasada no crea nada ni vuelve a escribir',[n,r])
    # Reabrir con lo que hay en la nube: nada que migrar, nada que escribir
    ctx.close()
    ctx,pg=H.open_app(br,data=cl,wait=2500);J=lambda js,a=None:pg.evaluate(js,a)
    chk(J(MOV)==exp and J("window.__FSOPS.filter(p=>p==='%s').length"%MAIN)==0,'Otro móvil que abre después: ya está migrado, no escribe nada')
    # Restaurar una copia antigua (sin los movimientos): se migran y se suben con ella
    bo=J("JSON.parse(JSON.stringify(_backupObject()))")
    for v in bo['vehicles']:
        for x in v.get('bookings',[]):x['finance']=[f for f in x.get('finance',[]) if f.get('concept')!='Fianza retenida' or f.get('id')=='man']
    bo['clients'][0]['name']='Copia Restaurada'
    J("window.confirm=()=>true;window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__AL=[]")
    J("o=>{V.forEach(v=>(v.bookings||[]).forEach(b=>{if(b.finance)b.finance=b.finance.filter(f=>f.id!=='fzr_mO');}));}",None)
    J(r"""o=>{const f=new File([JSON.stringify(o)],'copia.json',{type:'application/json'});importData({target:{files:[f],value:''}});}""",bo);pg.wait_for_timeout(2500)
    cl2=J("JSON.parse(JSON.stringify(window.__FS['%s']))"%MAIN)
    cm2={b['id']:[[f['id'],f['amount'],f['date']] for f in b.get('finance',[]) if f.get('concept')=='Fianza retenida'] for v in cl2['vehicles'] for b in v.get('bookings',[])}
    cm2={k:x for k,x in cm2.items() if x}
    chk(J("CL[0].name")=='Copia Restaurada' and cl2['clients'][0]['name']=='Copia Restaurada','La copia se ha restaurado y subido',J("CL[0].name"))
    chk(J(MOV)==exp and cm2==exp,'Restaurar una copia sin los movimientos: se migran (mismas fechas) y se suben con la copia',[J(MOV),cm2])
    ctx.close()
    # ── Dos móviles a la vez (Firestore compartido, como #166) ──
    STUB2=r"""window.firebase={initializeApp(){},auth(){return{onAuthStateChanged(cb){setTimeout(()=>cb({uid:'demo'}),30)},signOut(){},signInWithEmailAndPassword(){return Promise.reject()}}},
firestore(){const mk=p=>({collection(n){return {doc(i){return mk(p+'/'+n+'/'+i)}}},
  get:async()=>{if(/\/data\/main$/.test(p)){window.__GETS=(window.__GETS||0)+1;const t=await window.__fsGet();return {exists:t!=null,data:()=>JSON.parse(t)};}return {exists:false,data:()=>undefined};},
  set:async(v,o)=>{if(/\/data\/main$/.test(p))await window.__fsSet(JSON.stringify(v),!!(o&&o.merge));},update:async()=>{},delete:async()=>{},onSnapshot(){return()=>{}},
  where(){return {get:async()=>({docs:[],size:0,empty:true,forEach(){}})}},get docs(){return []}});
  return {collection(n){return {doc(i){return mk(n+'/'+i)},where(){return {get:async()=>({docs:[],size:0,empty:true,forEach(){}})}},get:async()=>({docs:[],size:0,empty:true,forEach(){}})}},enablePersistence:async()=>{},
    runTransaction:async fn=>{await new Promise(r=>setTimeout(r,window.__TXD||0));const W=[];const r=await fn({get:x=>x.get(),set:(x,v,o)=>W.push([x,v,o])});for(const [x,v,o] of W)await x.set(v,o);return r;}};}};
firebase.firestore.FieldValue={serverTimestamp:()=>new Date().toISOString()};firebase.firestore.FieldPath={documentId:()=>'__name__'};"""
    STORE={'doc':datos_mig(),'writes':0}
    def fs_get():return None if STORE['doc'] is None else json.dumps(STORE['doc'])
    def fs_set(t,merge):
        v=json.loads(t);STORE['writes']+=1
        if merge and STORE['doc'] is not None:STORE['doc'].update(v)
        else:STORE['doc']=v
    def device(txd,tag):
        c=H.new_context(br);c.route('**/*',lambda r:r.fulfill(body=STUB2,content_type='text/javascript') if 'firebase-app-compat' in r.request.url else H.route(r))
        c.expose_function('__fsGet',fs_get);c.expose_function('__fsSet',fs_set)
        c.add_init_script("window.__TXD=%d;localStorage.setItem('wg_theme','dark');localStorage.setItem('deiros_lastBackupAt',new Date().toISOString());window.alert=()=>{};window.confirm=()=>true;"%txd)
        c.add_init_script(H.FAKE)
        g=c.new_page();g.on('pageerror',lambda e:H.ERRS.append(tag+': '+str(e)));g.goto('file://'+H.INDEX);return c,g
    cA,A=device(1500,'A');cB,B=device(3000,'B')
    A.wait_for_timeout(5500)
    cm={b['id']:[[f['id'],f['amount'],f['date']] for f in b.get('finance',[]) if f.get('concept')=='Fianza retenida'] for v in STORE['doc']['vehicles'] for b in v.get('bookings',[])}
    cm={k:x for k,x in cm.items() if x}
    chk(STORE['doc']['rev']==2 and STORE['writes']==1 and B.evaluate("_loadedRev")==2,'Dos móviles abren a la vez: A migra y guarda (rev 2); B recarga en silencio y no escribe encima',[STORE['doc']['rev'],STORE['writes'],B.evaluate("_loadedRev")])
    chk(cm==exp and A.evaluate(MOV)==exp and B.evaluate(MOV)==exp,'Los dos móviles y la nube: un solo movimiento por alquiler (sin duplicados)',[cm,B.evaluate(MOV)])
    chk(not A.evaluate("!!document.getElementById('cloudConflict')") and not B.evaluate("!!document.getElementById('cloudConflict')"),'Ninguno ve «Hay cambios hechos desde otro dispositivo»')
    cA.close();cB.close()
    br.close()
migracion()
H.fin()
