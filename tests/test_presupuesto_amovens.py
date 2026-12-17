# Convertir un presupuesto con el coche reservado en Amovens (Rafael, 17/12/2026, PR 2 de «presupuesto con coche ocupado»): un diálogo de la app
# confirma qué reservas de Amovens se cancelan (también las antiguas de Getaround, que se fusionó con Amovens) y la penalización que Amovens cobra a
# Rafael según la antelación (≥ 48 h → 20 €; ≥ 24 h → 40 €; ≥ 3 h → 50 €; menos o ya empezada → 80 €). Al aceptar: «Cancelado por DEIROS» de
# siempre (cancelled + cancellation + gasto «Penalización cancelación Amovens» en b.finance y su copia en v.finances), el alquiler nuevo, en un solo
# guardado. Sin app, entregada, mantenimiento o bloqueo: el aviso de la PR 1, sin cancelar nada. Gestión: no se carga al propietario. Deshacer:
# eliminar el alquiler nuevo y «Restablecer» (que no deja un solape). Sin campos nuevos.
# Uso: python3 tests/test_presupuesto_amovens.py
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d
MAIN="users/demo/data/main"
NW="window.__FSOPS.filter(p=>p==='%s').length"%MAIN
CAP=H.CAPTURAS
def BK(v,b):return "V.find(v=>v.id==='%s').bookings.find(b=>b.id==='%s')"%(v,b)
def Q(i):return "QT.find(q=>q.id==='%s')"%i
with H.playwright() as p:
    br=H.launch(p)
    D=H.datos()
    vs={v['id']:v for v in D['vehicles']}
    vs['v1']['bookings'][0].update(startDate=d(1),startTime='18:00')                        # Amovens: empieza mañana 18:00 (32 h) → 40 €
    vs['v3']['bookings'].append(H._bk(32,1,19,'Pablo Amovens',300,'amovens','12:00','10:00'))  # + Getaround b31 (d20–d24)
    vs['v4']['bookings'].append(H._bk(42,3,6,'Rosa Amovens',90,'amovens','12:00','10:00'))     # choca a la vez que la Sin app b4
    vs['v5']['bookings'].append(H._bk(51,14,15,'Teo Amovens',60,'amovens','12:00','10:00'))    # junto a días en mantenimiento
    vs['v2']['bookings'].append(H._bk(21,3,5,'Gema Amovens',100,'amovens','10:00','10:00'))    # coche en gestión
    def q(i,v,s,e):return {'id':i,'num':'PRE-T-'+i,'vehicleId':v,'clientName':'Alejandro José Martínez de la Fuente','clientId':'c1','createdAt':d(0)+'T09:00:00','startDate':d(s),'startTime':'10:00','endDate':d(e),'endTime':'10:00','dur':e-s,'baseAmount':100,'extras':[],'discount':0,'fianza':200,'status':'pendiente','total':100}
    D['quotes']+=[q('qa','v1',2,3),q('qm','v3',18,21),q('qs','v4',2,5),q('qk','v5',14,16),q('qg','v2',3,4)]
    ctx,pg=H.open_app(br,data=D,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CF=[];window.__CFR=false;window.confirm=m=>{window.__CF.push(String(m));return window.__CFR};",wait=2500)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)
    def conv(i):J("window.__AL=[];window.__CF=[];closeSheet();_qtConvClose();convertQuoteToBooking('%s')"%i);W(300)
    def dlg():return J("(()=>{const e=document.getElementById('qtAmvDlg');return e?e.innerText.replace(/\\u00a0/g,' '):''})()")
    def yes():pg.locator('#qtAmvYes').click();W(1300)
    print('── 1. Tabla de Amovens: límites exactos ──')
    T=[('2026-11-22','10:00',20,'48 h o más antes'),('2026-11-22','09:59',40,'entre 24 y 48 h antes'),('2026-11-21','10:00',40,'entre 24 y 48 h antes'),
       ('2026-11-21','09:59',50,'entre 3 y 24 h antes'),('2026-11-20','13:00',50,'entre 3 y 24 h antes'),('2026-11-20','12:59',80,'menos de 3 h antes'),
       ('2026-11-20','10:00',80,'menos de 3 h antes'),('2026-11-20','09:00',80,'con la reserva ya empezada'),('2026-12-30','10:00',20,'48 h o más antes')]
    for sd,st,a,t in T:
        r=J("([s,t])=>_amvPen({startDate:s,startTime:t},new Date('2026-11-20T10:00').getTime())",[sd,st])
        chk(r['a']==a and r['t']==t,'Inicio %s %s (cancelando el 20/11 a las 10:00) → %d € · %s'%(sd,st,a,t),r)
    chk(J("_amvPen({startDate:'2026-11-22',startTime:''},new Date('2026-11-20T10:00').getTime()).h")==38,'Reserva sin hora: cuenta desde las 00:00 (22/11 00:00 = 38 h)')
    chk(J("[_isAmvBk({platform:'amovens'}),_isAmvBk({platform:'getaround'}),_isAmvBk({platform:'sinapp'}),_isAmvBk({platform:'direct'}),_isAmvBk({platform:'Wallapop'})]")==[True,True,False,False,False],'Amovens y Getaround (antiguas) sí; Sin app, direct y otras no')
    print('── 2. Una reserva de Amovens: el diálogo ──')
    t=J("(()=>{nav('quotes');_quoteEditId='qa';showQuoteDetail(document.getElementById('PC'));return document.getElementById('PC').innerText})()")
    chk('Para convertirlo en alquiler se cancelará esa reserva y se apuntará la penalización de Amovens.' in t,'Ficha del presupuesto: avisa de que se cancelará y se apuntará la penalización',t[:500])
    n0=J("V.reduce((s,v)=>s+v.bookings.length,0)");w0=J(NW)
    conv('qa');t=dlg()
    f1,f9=J("fmtDMY('%s')"%d(1)),J("fmtDMY('%s')"%d(9))
    chk(t.startswith('Cancelar la reserva de Amovens'),'Título «Cancelar la reserva de Amovens»',t[:80])
    chk(('Se cancelará la reserva de Amovens de Lucía Herrera Gómez (%s 18:00 → %s 19:00) y se apuntará un gasto de 40,00 € (cancelación entre 24 y 48 h antes). Gasto del Ford Focus: «Penalización cancelación Amovens». Después se creará el alquiler del presupuesto. ¿Continuar?'%(f1,f9)) in t,'Texto: reserva, fechas, 40,00 € y el tramo (24–48 h), con «¿Continuar?»',t)
    chk('Cancélala también en Amovens' in t and 'no se descuenta' not in t,'Recuerda cancelarla en Amovens; coche propio: sin nota de propietario',t)
    chk(J("window.__CF")==[] and J("window.__AL")==[],'Sin confirm ni alert del navegador (sustituye al «¿Convertir…?»)',[J("window.__CF"),J("window.__AL")])
    hs=J("[...document.querySelectorAll('#qtAmvDlg button')].map(b=>Math.round(b.getBoundingClientRect().height))")
    chk(len(hs)==2 and min(hs)>=44,'Botones «Volver» y «Cancelar y convertir» de 44 px o más',hs)
    chk(J("document.querySelector('#qtAmvDlg>div').getBoundingClientRect().bottom")>=J("innerHeight")-20,'Diálogo abajo, al alcance del pulgar')
    if CAP:pg.screenshot(path=os.path.join(CAP,'1-dialogo-amovens-oscuro.png'))
    pg.locator('#qtAmvNo').click();W(500)
    chk(dlg()=='' and J("V.reduce((s,v)=>s+v.bookings.length,0)")==n0 and not J(BK('v1','b1')+".cancelled") and J(NW)==w0 and J(Q('qa')+".status")=='pendiente','«Volver»: no cancela, no crea, no guarda')
    J("_convertQuoteToBookingDo('qa')");W(300)
    chk(J("V.reduce((s,v)=>s+v.bookings.length,0)")==n0 and not J(BK('v1','b1')+".cancelled") and J("window.__AL") and J("window.__AL")[0].startswith('No se ha creado el alquiler.'),'Sin confirmar en el diálogo, _convertQuoteToBookingDo no cancela ni crea',J("window.__AL"))
    exp0=J("tExp(V.find(v=>v.id==='v1'))")
    conv('qa');yes()
    nb=J("(%s.bookingId)"%Q('qa'))
    chk(J("V.reduce((s,v)=>s+v.bookings.length,0)")==n0+1 and J(Q('qa')+".status")=='convertido' and nb,'«Cancelar y convertir»: crea el alquiler del presupuesto')
    chk(J(NW)==w0+1,'…en un solo guardado en la nube',J(NW)-w0)
    chk(J("window.__CF")==[] and J("window.__AL")==[],'…sin más preguntas (datos completos, mayor de 26)',[J("window.__CF"),J("window.__AL")])
    b1=J(BK('v1','b1'))
    chk(b1['cancelled'] is True and b1['cancellation']=={'by':'deiros','penalty':40,'date':H.HOY.isoformat()},'Reserva de Amovens: «Cancelado por DEIROS», penalización 40, fecha de hoy',b1.get('cancellation'))
    pf=[f for f in b1['finance'] if f.get('_cancellation')]
    chk(len(pf)==1 and pf[0]['concept']=='Penalización cancelación Amovens' and pf[0]['type']=='expense' and pf[0]['amount']==40 and pf[0]['date']==H.HOY.isoformat(),'Gasto en el alquiler: «Penalización cancelación Amovens», 40 €, hoy',pf)
    chk(pf and pf[0]['notes']=='Cancelación entre 24 y 48 h antes · presupuesto PRE-T-qa','…con nota del tramo y del presupuesto',pf and pf[0]['notes'])
    vf=J("V.find(v=>v.id==='v1').finances.filter(f=>f._cancellation)")
    chk(len(vf)==1 and vf[0]['bookingId']=='b1' and vf[0]['vehicleId']=='v1' and vf[0]['amount']==40 and vf[0]['type']=='expense','Copia en v.finances (como submitCancelBooking)',vf)
    chk(J("_getVehicleAllFinances(V.find(v=>v.id==='v1')).filter(e=>e.bookingId==='b1'||e._bookingId==='b1').map(e=>[e.type,e.category,e.amount])")==[['expense','Penalización cancelación Amovens',40]],'Finanzas del coche: solo el gasto de 40 € (ni el ingreso de la reserva ni el gasto dos veces)')
    chk(J("_getBizEntries().filter(e=>e._bookingId==='b1').map(e=>[e.type,e.category,e.amount])")==[['expense','Penalización cancelación Amovens — Ford Focus',40]],'Negocio: el gasto con su coche; la reserva cancelada no es ingreso')
    chk(abs(J("tExp(V.find(v=>v.id==='v1'))")-exp0-40)<1e-9,'Gastos del coche +40 €')
    chk(J("_bookingRealTotal(%s)"%BK('v1','b1'))==-40 and J("_bookingClientTotal(%s)"%BK('v1','b1'))==-40,'Resultado de la reserva cancelada: −40 € (sus 120 € ya no cuentan)')
    chk(J("dayStatus(V.find(v=>v.id==='v1'),'%s')"%d(5))=='available' and J("dayStatus(V.find(v=>v.id==='v1'),'%s')"%d(2))=='rented','Calendario: los días solo de la reserva cancelada quedan libres; los del alquiler nuevo, ocupados')
    chk(not J("_anIdx(V.find(v=>v.id==='v1')).occ.has('%s')"%d(5)),'Analítica: la reserva cancelada no ocupa')
    J("closeSheet();AV='v1';CV='vehicles';renderDetail(document.getElementById('PC'));showBooking('b1')");W(500)
    t=J("document.getElementById('SC').innerText.replace(/\\u00a0/g,' ')")
    chk('Cancelado por DEIROS' in t and 'Penalización 40,00 € — cobrada por Amovens (coste)' in t and 'Restablecer' in t,'Ficha de la reserva: «Cancelado por DEIROS», «Penalización 40,00 € — cobrada por Amovens (coste)» y «Restablecer»',t[:500])
    if CAP:pg.screenshot(path=os.path.join(CAP,'2-reserva-cancelada-oscuro.png'))
    print('── 3. Deshacer ──')
    J("window.__AL=[];window.__CF=[];window.__CFR=true;restoreBooking('b1')");W(300)
    chk(J(BK('v1','b1')+".cancelled") is True and J("window.__AL") and J("window.__AL")[0].startswith('No se ha restablecido.\nFord Focus: Ocupado del') and 'elimina o cambia antes ese alquiler' in J("window.__AL")[0] and J("window.__CF")==[],'«Restablecer» con el alquiler nuevo aún creado: no deja un solape y dice qué hacer',J("window.__AL"))
    J("async()=>{AV='v1';await deleteBooking('%s')}"%nb);W(400)
    J("window.__AL=[];window.__CF=[];restoreBooking('b1')");W(400)
    b1=J(BK('v1','b1'))
    chk(not b1.get('cancelled') and 'cancellation' not in b1 and not [f for f in b1['finance'] if f.get('_cancellation')] and not J("V.find(v=>v.id==='v1').finances.filter(f=>f._cancellation)"),'Eliminado el alquiler nuevo, «Restablecer» reactiva la reserva y quita el gasto (en el alquiler y en el coche)')
    chk(J("_bookingRealTotal(%s)"%BK('v1','b1'))==120 and J("dayStatus(V.find(v=>v.id==='v1'),'%s')"%d(5))=='rented','…su resultado vuelve a 120 € y vuelve a ocupar el calendario')
    J("window.__CFR=false")
    print('── 4. Varias reservas (Amovens y Getaround antigua) ──')
    conv('qm');t=dlg()
    chk(t.startswith('Cancelar 2 reservas de Amovens'),'Título «Cancelar 2 reservas de Amovens»',t[:60])
    chk('Pablo Amovens' in t and 'Jorge P.' in t and 'Getaround' in t and 'Se cancelarán estas 2 reservas de Amovens y se apuntará un gasto por cada una: 60,00 € en total.' in t and 'Cancélalas también en Amovens' in t,'Las dos en la misma confirmación: 40 € + 20 € = 60,00 €',t)
    chk('40,00 €' in t and '20,00 €' in t and 'entre 24 y 48 h antes' in t and '48 h o más antes' in t,'…cada una con su importe y su tramo',t)
    yes()
    pens=sorted(J("V.find(v=>v.id==='v3').bookings.filter(b=>b.cancelled).map(b=>b.id+':'+b.finance.filter(f=>f._cancellation).map(f=>f.concept+'='+f.amount).join())"))
    chk(pens==['b31:Penalización cancelación Amovens=20','b32:Penalización cancelación Amovens=40'],'Ambas canceladas, cada una con su gasto (Getaround = 20 €, Amovens = 40 €)',pens)
    chk(J(Q('qm')+".status")=='convertido' and J("V.find(v=>v.id==='v3').finances.filter(f=>f._cancellation).length")==2,'…presupuesto convertido y dos copias en v.finances')
    print('── 5. Lo que no se cancela solo ──')
    conv('qs');cf=J("window.__CF")
    chk(dlg()=='' and len(cf)==1 and cf[0].startswith('No se ha creado el alquiler.\nPeugeot: Ocupado del') and 'Sin app (Diego Alexander González Santamaría)' in cf[0],'Sin app (+ Amovens) a la vez: el aviso de la PR 1 por la Sin app, sin diálogo',cf)
    chk(not J(BK('v4','b4')+".cancelled") and not J(BK('v4','b42')+".cancelled") and J(Q('qs')+".status")=='pendiente','…no cancela ninguna (tampoco la de Amovens) ni convierte')
    conv('qk')
    chk(dlg()=='' and J("window.__AL") and 'mantenimiento' in J("window.__AL")[0] and not J(BK('v5','b51')+".cancelled"),'Día en mantenimiento: solo el aviso; la reserva de Amovens sigue',J("window.__AL"))
    J(BK('v4','b4')+".returned=true;"+BK('v4','b42')+".delivered=true");conv('qs');cf=J("window.__CF")
    chk(dlg()=='' and len(cf)==1 and 'Amovens (Rosa Amovens)' in cf[0] and not J(BK('v4','b42')+".cancelled"),'Reserva de Amovens ya entregada: no se cancela sola (aviso de la PR 1)',cf)
    J(BK('v4','b42')+".delivered=false");conv('qs')
    chk(dlg().startswith('Cancelar la reserva de Amovens'),'Sin entregar y sin la Sin app: sale el diálogo');J("_qtConvClose()")
    print('── 6. Coche en gestión ──')
    v2=lambda:J("(()=>{const v=V.find(v=>v.id==='v2');return _ownerSettle(v,_getVehicleAllFinances(v).filter(e=>e.date.slice(0,7)==='2026-11'),'2026-11')})()")
    s0=v2();conv('qg');t=dlg()
    chk('Gasto del Fiat: «Penalización cancelación Amovens» (no se descuenta al propietario)' in t and '20,00 €' in t,'Diálogo: «(no se descuenta al propietario)»',t)
    yes();s1=v2()
    chk(J(BK('v2','b21')+".cancelled") and J(Q('qg')+".status")=='convertido','Cancelada y convertida')
    chk(abs(s1['tE']-s0['tE'])<1e-9 and abs(s1['paid']-s0['paid'])<1e-9,'Liquidación: ni gasto 5.3 ni 5.2 (no baja lo del propietario por la penalización)',[s0['tE'],s1['tE'],s0['paid'],s1['paid']])
    chk(abs(s1['other']-s0['other']-20)<1e-9,'…va a «Gastos que no se descuentan al propietario» (+20 €)',[s0['other'],s1['other']])
    chk(abs(s1['toOwner']-max(0,s1['tI']-s1['commAmt']-s1['tE']))<1e-9,'…y «Al propietario» = facturado − comisión − 5.3, sin la penalización',s1)
    print('── 7. Sin campos nuevos ──')
    cl=J("JSON.parse(JSON.stringify(window.__FS['%s']))"%MAIN)
    bv={v['id']:{b['id']:b for b in v['bookings']} for v in cl['vehicles']}
    for vid,bid in [('v3','b31'),('v3','b32'),('v2','b21')]:
        orig=[b for b in vs[vid]['bookings'] if b['id']==bid][0]
        extra=set(bv[vid][bid].keys())-set(orig.keys())
        chk(extra<= {'cancelled','cancellation'},'%s en la nube: solo «cancelled» y «cancellation» nuevos (los de siempre)'%bid,sorted(extra))
        chk(set(bv[vid][bid]['cancellation'].keys())=={'by','penalty','date'},'…cancellation con by, penalty y date (como submitCancelBooking)')
        chk([sorted(f.keys()) for f in bv[vid][bid]['finance'] if f.get('_cancellation')]==[sorted(['id','date','concept','amount','type','notes','_cancellation'])],'…gasto con las claves de submitCancelBooking')
    vfk=set().union(*[set(f.keys()) for v in cl['vehicles'] for f in v.get('finances',[]) if f.get('_cancellation')])
    chk(vfk=={'id','date','concept','amount','type','notes','_cancellation','bookingId','vehicleId'},'Copias en v.finances: las claves de submitCancelBooking',sorted(vfk))
    chk(J("_validateBackup(_backupObject())") in (None,''),'Copia v4 válida')
    H.fin()
