# Duración de alquileres y presupuestos (fallo del 08/12/2026: un alquiler de 3 d 13,5 h salía «3 DÍAS» en la ficha).
# Criterio de Rafael (el de calcRentalPrice): cada 24 h desde la hora de recogida = 1 día; si sobran 6 h o más, un día más;
# si sobran menos, «N DÍAS + H H» (esas horas se cobran aparte a precio/día ÷ 6, sin cambios). Sin horas: días por fechas.
# Comprueba _rentDays/_rentDaysTxt (24 h, 6 h justas, 5 h 59, cambio de hora, sin horas), la ficha, Inicio, Flota, Contratos,
# recibo, anexo, contrato (formulario y PDF), presupuesto (pantalla, lista, formulario, PDF y WhatsApp), la hoja «Ampliar»,
# los km incluidos del formulario del alquiler (= contrato = presupuesto) y que no cambia ningún importe ni q.dur guardados.
# Bloque 2: km incluidos de la devolución y del acta = contrato; acta de una devolución ya registrada = lo cobrado («Exceso de km»).
# Bloque 3: extras por día con días + horas/6 (alquiler, contrato y presupuesto nuevos o con fechas cambiadas); un alquiler o
# presupuesto guardado que se abre y se guarda sin tocar fechas ni horas conserva el importe de sus extras.
# Uso: python3 tests/test_duracion.py
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;N=H.N
D=H.datos()
# Coche y datos inventados: bD 22/11 06:30 → 25/11 20:00 (3 d 13,5 h → 4 días), bE 26/11 10:00 → 29/11 14:00 (3 d 4 h)
D['vehicles'].append({'id':'v7','name':'Kia Picanto','plate':'7777GGG','model':'Picanto','year':2021,'vtype':'own','color':'#8B5CF6','vehicle_type':'turismo',
  'fuel':'Gasolina','km':30000,'itv_date':H.d(200),'insurance_date':H.d(200),'finances':[],
  'bookings':[H._bk('D',2,5,'Cliente Duración',120,'sinapp','06:30','20:00',clientDni='00000007Y',clientPhone='600 000 007',fianza=200),
              H._bk('E',6,9,'Cliente Horas',100,'sinapp','10:00','14:00',fianza=200)]})
D['clients'].append({'id':'c7','name':'Cliente Duración','dni':'00000007Y','phone':'600 000 007','bookingIds':['bD'],'address':'C/ Ejemplo 7, 28320 Pinto',
  'birthdate':'1985-03-02','nationality':'Española','license':'00000007Y','licenseExp':H.d(400)})
# Bloque 3: alquiler y presupuesto guardados con la regla de antes (extras × 3 días de calendario en 3 d 4 h)
v1=[v for v in D['vehicles'] if v['id']=='v1'][0]
v1['bookings'].append(H._bk('K',10,13,'Cliente Antiguo',100,'sinapp','10:00','14:00',fianza=200,
  extras=[{'id':'exConductorAdicional','label':'Conductor adicional','amount':51.39}],
  finance=[{'id':'fxK','type':'income','concept':'Conductor adicional','amount':51.39,'date':H.d(10),'notes':'Extra contratado','_autoExtra':True}]))
D['quotes'].append({'id':'q8','num':'PRE-2026-0078','vehicleId':'v1','clientName':'Cliente Antiguo','clientId':'','createdAt':H.d(-1)+'T10:00:00',
  'startDate':'2027-01-10','startTime':'10:00','endDate':'2027-01-13','endTime':'14:00','dur':3,'dailyRate':30,'baseAmount':110,
  'extras':[{'id':'exProteccionDeiros','label':'Protección Deiros (franquicia 350€)','amount':29.97,'type':'day'}],'extrasAmount':29.97,
  'discount':0,'fianza':200,'totalAmount':139.97,'status':'pendiente','basePriceBreakdown':'3d × 30€ + 4.0h'})
# Bloque 2: devoluciones ya registradas (con la regla de antes: 528 km para 3 d 13,5 h): una con cobro de km y otra sin él
v4=[v for v in D['vehicles'] if v['id']=='v4'][0]
v4['bookings'].append(H._bk('R',-20,-17,'Cliente Devuelto',120,'sinapp','06:30','20:00',delivered=True,returned=True,kmStart=1000,kmEnd=2000,
  returnedFuelLevel='Lleno (100%)',deliveredFuelLevel='Lleno (100%)',
  finance=[{'id':'fkR','type':'income','concept':'Exceso de km','amount':89.68,'date':H.d(-17),'notes':'472 km extra en devolución','_returnCharge':True}]))
v4['bookings'].append(H._bk('S',-30,-28,'Cliente Sin Cargo',60,'sinapp','10:00','10:00',delivered=True,returned=True,kmStart=5000,kmEnd=5900,
  returnedFuelLevel='Lleno (100%)',deliveredFuelLevel='Lleno (100%)'))
# Presupuesto guardado por la app de antes: q.dur=3 (días de calendario) para 10/12 06:30 → 13/12 20:00
D['quotes'].append({'id':'q7','num':'PRE-2026-0077','vehicleId':'v7','clientName':'Cliente Duración','clientId':'','createdAt':H.d(-1)+'T10:00:00',
  'startDate':'2026-12-10','startTime':'06:30','endDate':'2026-12-13','endTime':'20:00','dur':3,'dailyRate':30,'baseAmount':120,'extras':[],'extrasAmount':0,
  'discount':0,'fianza':200,'totalAmount':120,'status':'pendiente','basePriceBreakdown':'4d × 30€'})
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=()=>true;")
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=200:pg.wait_for_timeout(ms)
    J(H.PDFTEXT)
    chk(J("typeof _rentDays==='function'&&typeof _rentDaysTxt==='function'"),'Existe una sola función de duración (_rentDays) y su texto (_rentDaysTxt)')
    # ── 1. La función: criterio de calcRentalPrice ──
    R=lambda a:J("a=>{try{const r=_rentDays(...a);return [r.dias,Math.round(r.horas*100)/100,_rentDaysTxt(r),_rentDaysTxt(r,'c'),_rentDaysTxt(r,'n')]}catch(e){return 'ERR '+e.message}}",a)
    casos=[(['2026-12-05','06:30','2026-12-08','20:00'],[4,0,'4 días','4d','4'],'3 d 13,5 h → «4 días» (el ejemplo de Rafael)'),
           (['2026-12-05','10:00','2026-12-08','14:00'],[3,4,'3 días + 4 h','3d+4h','3 + 4 h'],'3 d 4 h → «3 días + 4 h»'),
           (['2026-12-05','10:00','2026-12-07','16:00'],[3,0,'3 días','3d','3'],'2 d y 6 h justas → 3 días (6 h = un día más)'),
           (['2026-12-05','10:00','2026-12-07','15:59'],[2,5.98,'2 días + 5,9 h','2d+5,9h','2 + 5,9 h'],'2 d 5 h 59 min → «2 días + 5,9 h» (el decimal hacia abajo, nunca «6 h»)'),
           (['2026-12-05','10:00','2026-12-05','16:00'],[1,0,'1 día','1d','1'],'6 h el mismo día → 1 día'),
           (['2026-12-05','10:00','2026-12-05','14:30'],[0,4.5,'4,5 h','4,5h','4,5 h'],'4 h 30 min el mismo día → «4,5 h»'),
           (['2026-12-05','09:00','2026-12-06','09:00'],[1,0,'1 día','1d','1'],'24 h → «1 día» (singular)'),
           (['2026-10-24','10:00','2026-10-25','10:00'],[1,0,'1 día','1d','1'],'Cambio de hora de octubre (25 h reales) → 1 día, horas de reloj'),
           (['2026-03-28','10:00','2026-03-29','10:00'],[1,0,'1 día','1d','1'],'Cambio de hora de marzo (23 h reales) → 1 día, horas de reloj'),
           (['2026-03-28','10:00','2026-03-29','15:00'],[1,5,'1 día + 5 h','1d+5h','1 + 5 h'],'Cambio de hora de marzo 10:00 → 15:00 del día siguiente → 1 día + 5 h'),
           (['2026-12-05','','2026-12-08',''],[3,0,'3 días','3d','3'],'Alquiler sin horas → días por fechas (daysBetween)'),
           (['2026-12-05','10:00','2026-12-08',''],[3,0,'3 días','3d','3'],'Falta la hora de fin → días por fechas'),
           (['2026-12-05','9:00','2026-12-08','20:00'],[3,0,'3 días','3d','3'],'Hora mal escrita («9:00») → como sin horas (sin NaN)'),
           (['2026-12-05','10:00','2026-12-05','10:00'],[1,0,'1 día','1d','1'],'Fin = inicio → 1 día, como daysBetween (sin «0 días»)')]
    for a,e,m in casos:
        r=R(a);chk(r==e,m,r)
    chk(J("(()=>{try{return _rentDaysTxt(_rentDays('x','10:00','y','10:00'))}catch(e){return 'ERR '+e.message}})()")=='','Fechas no válidas: texto vacío (sin «NaN días»)')
    # Igual que calcRentalPrice en todos los casos: días cobrados y horas sueltas
    mal=J("""(()=>{try{const out=[];for(let m=0;m<4*1440;m+=37){const s=new Date(2026,11,5,6,30),e=new Date(s.getTime()+m*60000+24*36e5);
      const f=n=>String(n).padStart(2,'0'),dd=x=>x.getFullYear()+'-'+f(x.getMonth()+1)+'-'+f(x.getDate()),tt=x=>f(x.getHours())+':'+f(x.getMinutes());
      const r=_rentDays(dd(s),tt(s),dd(e),tt(e)),c=calcRentalPrice(dd(s),tt(s),dd(e),tt(e),30);
      const ok=r.dias===c.chargeDays&&(c.extraHours>=6?r.horas===0:r.horas===c.extraHours)&&(r.horas?Math.abs(c.total-(r.dias*30+r.horas*5))<0.02:c.total===r.dias*30);
      if(!ok)out.push([dd(s),tt(s),dd(e),tt(e),r,c.chargeDays,c.extraHours]);}return out.slice(0,3);}catch(e){return ['ERR '+e.message]}})()""")
    chk(mal==[],'Días y horas = los que cobra calcRentalPrice (156 duraciones de 1 a 5 días, cada 37 min); el precio = días × precio/día + horas × precio/día ÷ 6',mal)
    # ── 2. Ficha «Detalle del alquiler» ──
    def chip(bid,vid='v7'):
        J("([b,v])=>{try{closeSheet()}catch(e){};openV(v);showBooking(b)}",[bid,vid]);W(400)
        return J("(()=>{const c=document.querySelector('#SC .al-rt .l .chip');return c?[c.textContent.trim(),c.innerText.trim()]:null})()")
    c=chip('bD');chk(c==['4 días','4 DÍAS'],'Ficha: 22/11 06:30 → 25/11 20:00 sale «4 DÍAS» (antes «3 DÍAS»)',c)
    c=chip('bE');chk(c==['3 días + 4 h','3 DÍAS + 4 H'],'Ficha: 3 d 4 h sale «3 DÍAS + 4 H»',c)
    c=chip('b1','v1');chk(c==['4 días','4 DÍAS'],'Ficha de los datos de siempre: b1 09:30 → 19:00 (3 d 9,5 h) sale «4 DÍAS»',c)
    J("closeSheet()");W()
    # ── 3. Listas: Inicio (Próximos), Flota (coche) y Contratos (¿Para qué reserva?) ──
    J("nav('dashboard')");W(500);t=J("document.getElementById('PC').innerText")
    chk('22/11/2026 → 25/11/2026 · 4d' in t and '26/11/2026 → 29/11/2026 · 3d+4h' in t,'Inicio · Próximos alquileres: «· 4d» y «· 3d+4h»',[l for l in t.split('\n') if '/11/2026 →' in l][:4])
    J("openV('v7')");W(500);t=J("document.getElementById('PC').innerText")
    chk('22/11 06:30 → 25/11 20:00 · 4d' in t and '26/11 10:00 → 29/11 14:00 · 3d+4h' in t,'Flota · alquileres del coche: «· 4d» y «· 3d+4h»',[l for l in t.split('\n') if '→' in l][:4])
    J("openContractWizard();_ctWizVid='v7';_ctWizStep=2;_renderWizardStep()");W(400);t=J("document.getElementById('SC').innerText")
    chk('22/11/2026 → 25/11/2026 · 4d' in t and '26/11/2026 → 29/11/2026 · 3d+4h' in t,'Contratos · ¿Para qué reserva?: «· 4d» y «· 3d+4h»',[l for l in t.split('\n') if '→' in l][:4])
    J("closeSheet()");W()
    # ── 4. Recibo ──
    r=J("__pdfText(()=>generateReceiptPDF('bD'),true)")
    chk('4 DÍAS' in r and 'Base alquiler (4 días)' in r,'Recibo bD: «4 DÍAS» en la flecha y «Base alquiler (4 días)»',[x for x in r if 'DÍA' in x or 'Base' in x])
    r=J("__pdfText(()=>generateReceiptPDF('bE'),true)")
    chk('3 DÍAS + 4 H' in r and 'Base alquiler (3 días + 4 h)' in r,'Recibo bE: «3 DÍAS + 4 H» y «Base alquiler (3 días + 4 h)»',[x for x in r if 'DÍA' in x or 'Base' in x])
    # ── 5. Contrato: formulario (km) y PDF (días, precio base y km) ──
    KM=J("calcKmIncExacto('2026-11-22','06:30','2026-11-25','20:00',false)");KM3=J("calcKmInc(3,false)");KM4=J("calcKmInc(4,false)")
    chk(KM==KM4 and KM>KM3,'Km incluidos de 3 d 13,5 h = los de 4 días (%s km; con días de calendario serían %s)'%(KM,KM3),(KM,KM3,KM4))
    J("openContractForm('v7','bD')");W(500)
    chk(J("document.getElementById('ctKmInc').value")==str(KM),'Contrato · formulario: km incluidos = %s (los de 4 días)'%KM,J("document.getElementById('ctKmInc').value"))
    J("document.getElementById('ctClNac').value='1985-03-02';_ctGo(4)");W(300)
    t=J("__pdfText(()=>generateContractPDF('v7','bD'),true)");s=' '.join(t)
    iD=[i for i,x in enumerate(t) if x=='DÍAS']
    chk(len(iD)>=1 and all(t[i+1]=='4' for i in iD),'Contrato PDF: casilla «DÍAS» = 4',[t[i:i+2] for i in iD])
    chk('PRECIO BASE (4 días)' in s,'Contrato PDF: «PRECIO BASE (4 días)»',[x for x in t if 'PRECIO BASE' in x])
    chk('%s km incluidos para 4 días'%KM in s.replace('.',''),'Contrato PDF: «%s km incluidos para 4 días»'%KM,[x for x in t if 'incluidos para' in x][:1])
    J("closeSheet()");W()
    J("openContractForm('v7','bE')");W(400);J("['ctClNombre','Cliente Horas','ctClNif','00000008F','ctClNac','1985-03-02'].forEach((x,i,a)=>{if(i%2===0)document.getElementById(x).value=a[i+1]});_ctGo(4)");W(300)
    t=J("__pdfText(()=>generateContractPDF('v7','bE'),true)");s=' '.join(t);iD=[i for i,x in enumerate(t) if x=='DÍAS']
    chk(len(iD)>=1 and all(t[i+1]=='3 + 4 h' for i in iD) and 'PRECIO BASE (3 días + 4 h)' in s,'Contrato PDF bE: «DÍAS 3 + 4 h» y «PRECIO BASE (3 días + 4 h)»',[t[i:i+2] for i in iD])
    J("closeSheet()");W()
    # ── 6. Formulario de alquiler (edición): rótulo de km incluidos ──
    J("openV('v7');editBooking('bD')");W(500)
    lbl=lambda:N(J("document.getElementById('rExKmLbl').textContent"))
    chk(lbl()=='KM — %d km incluidos (4 días)'%KM,'Editar alquiler: «KM — %d km incluidos (4 días)» (= contrato)'%KM,lbl())
    pg.fill('#rET','10:30');J("_recalcRentalExtras()");W()
    k2=J("calcKmIncExacto('2026-11-22','06:30','2026-11-25','10:30',false)")
    chk(lbl()=='KM — %d km incluidos (3 días + 4 h)'%k2,'Al cambiar la hora de fin a 10:30: «(3 días + 4 h)» y los km de calcKmIncExacto (%d)'%k2,lbl())
    J("closeSheet()");W()
    # ── 7. Hoja «Ampliar alquiler» ──
    J("closeSheet();openV('v7');openExtendBooking('bE')");W(500)
    T=lambda:N(J("(()=>{const e=document.getElementById('extDays');return e?[...e.childNodes].map(n=>n.textContent).join(' ').replace(/\\s+/g,' ').trim():null})()"))
    pg.fill('#extNewEnd','2026-12-02');pg.fill('#extNewTime','18:00');J("_extUpdateCalc()");W()
    chk(T().startswith('+3 días + 4 h Hasta el 02/12/2026'),'Ampliar: 29/11 14:00 → 02/12 18:00 = «+3 días + 4 h»',T())
    pg.fill('#extNewTime','20:00');J("_extUpdateCalc()");W()
    chk(T().startswith('+4 días Hasta el 02/12/2026'),'Ampliar: → 02/12 20:00 (3 d 6 h) = «+4 días»',T())
    J("closeSheet()");W()
    # ── 8. Presupuesto: detalle, lista, formulario, PDF y WhatsApp (q.dur guardado = 3 no cambia) ──
    J("nav('quotes');_quoteEditId='q7';showQuoteDetail(document.getElementById('PC'))");W(400)
    t=J("document.getElementById('PC').innerText")
    chk('Duración\n4 días' in t or 'DURACIÓN\n4 DÍAS' in t.upper(),'Presupuesto · detalle: «Duración 4 días» (guardado q.dur = 3)',[l for l in t.split('\n') if 'días' in l.lower()][:3])
    J("_quoteEditId=null;nav('quotes')");W(400);t=J("document.getElementById('PC').innerText")
    chk('10/12 → 13/12 · 4d · PRE-2026-0077' in t,'Presupuestos · lista: «10/12 → 13/12 · 4d»',[l for l in t.split('\n') if '0077' in l])
    q=J("_waTxQt(QT.find(q=>q.id==='q7'),V.find(v=>v.id==='v7'))")
    chk('a las 20:00 (4 días)' in q,'WhatsApp del presupuesto: «Devolución: … a las 20:00 (4 días)»',[l for l in q.split('\n') if 'Devoluci' in l])
    t=J("__pdfText(()=>generateQuotePDF('q7'),true)");s=' '.join(t)
    i=t.index('DUR.') if 'DUR.' in t else -1
    chk(i>=0 and '4 días' in t[i:i+4],'Presupuesto PDF: «DUR. 4 días»',t[i:i+4] if i>=0 else t[:10])
    chk('Alquiler base (4 días)' in s and ('Km incluidos para 4 días: %d km'%KM) in s.replace('.','') and ('4 días · %d km'%KM) in s.replace('.',''),
        'Presupuesto PDF: «Alquiler base (4 días)», «4 días · %d km» y «Km incluidos para 4 días: %d km» (= contrato)'%(KM,KM),[x for x in t if '4 días' in x][:4])
    chk(not any('3 días' in x for x in t),'Presupuesto PDF: ningún «3 días»',[x for x in t if '3 días' in x])
    J("openEditQuote('q7')");W(500)
    qd=J("(()=>{_calcQuoteTotal();const e=document.getElementById('qDurOut');return e?e.textContent:null})()")
    chk(qd=='4 días · 06:30→20:00','Presupuesto · formulario (editar): «4 días · 06:30→20:00»',qd)
    J("_quoteEditId=null;nav('quotes')");W(300)
    # ── 9. Nada guardado cambia: importes, q.dur, km de presupuesto ──
    g=J("""(()=>{const v=V.find(v=>v.id==='v7'),q=QT.find(q=>q.id==='q7');return {a:v.bookings.map(b=>[b.id,b.amount,b.startTime,b.endTime,b.endDate,_bookingClientTotal(b)]).sort((x,y)=>x[0]<y[0]?-1:1),
      q:[q.dur,q.baseAmount,q.totalAmount,q.kmIncTotal===undefined?null:q.kmIncTotal]}})()""")
    chk(g=={'a':[['bD',120,'06:30','20:00','2026-11-25',120],['bE',100,'10:00','14:00','2026-11-29',100]],'q':[3,120,120,None]},'Sin cambios en lo guardado: importes, horas y fechas de los alquileres; q.dur = 3, base y total del presupuesto',g)
    chk(J("calcRentalPrice('2026-11-22','06:30','2026-11-25','20:00',30).total")==120 and J("calcRentalPrice('2026-11-26','10:00','2026-11-29','14:00',30).total")==110,
        'Precio sin cambios: 4 días × 30 = 120; 3 días × 30 + 4 h × 30/6 = 110')
    # ── 10. Ampliar de verdad (misma hora de fin, lo normal) y anexo PDF; al final porque cambia bE ──
    J("nav('dashboard');closeSheet();openV('v7');openExtendBooking('bE')");W(500)
    pg.fill('#extNewEnd','2026-12-02');pg.fill('#extNewTime','14:00');pg.fill('#extPd','30');J("window._extLast='pd';_extUpdateCalc()");W()
    chk(J("document.getElementById('extDiff').value")=='90,00','Ampliar 3 días a 30 €/día: diferencia 90,00 (sin cambios)',J("document.getElementById('extDiff').value"))
    J("_confirmExtend()");W(500)
    t=J("__pdfText(()=>generateExtensionPDF('bE'),true)");s2=' '.join(t)
    chk('Ampliación 3 días adicionales' in s2 and '3 días + 4 h' in t and '6 días + 4 h (+3 días)' in t and 'nueva duración total de 6 días + 4 h.' in s2 and '(3 días adicionales)' in s2,
        'Anexo: «Duración total 3 días + 4 h → 6 días + 4 h (+3 días)», «nueva duración total de 6 días + 4 h» y «3 días adicionales»',[x for x in t if 'días' in x][:6])
    r=J("__pdfText(()=>generateReceiptPDF('bE'),true)")
    chk('6 DÍAS + 4 H' in r and 'Base alquiler (3 días + 4 h)' in r and 'Ampliación (3 días)' in r,'Recibo tras ampliar: «6 DÍAS + 4 H», «Base alquiler (3 días + 4 h)» y «Ampliación (3 días)»',[x for x in r if 'DÍA' in x or 'Base' in x or 'Ampliaci' in x])
    # ── 11. Bloque 2: devolución y acta ──
    J("closeSheet();openV('v7');openReturnModal('bD')");W(500)
    chk(J("window._retKmLimit")==KM and ('%s km'%format(KM,',').replace(',','.')) in N(J("document.getElementById('SC').innerText")),'Devolución: km incluidos = %d (= contrato; antes %d)'%(KM,KM3),J("window._retKmLimit"))
    J("closeSheet()");W()
    t=J("__pdfText(()=>_actaPDF('bR','devolucion'),true)");s3=' '.join(t)
    chk('528 km' in t and 'exceso cobrado: 472 km' in t and '89,68 €' in N(s3) and 'exceso: ' not in s3,'Acta de una devolución ya cobrada: «KM INCLUIDOS 528 km» y «exceso cobrado: 472 km» con su cargo de 89,68 € (lo cobrado, sin recalcular con los 672 de ahora)',[x for x in t if 'km' in x][:8])
    t=J("__pdfText(()=>_actaPDF('bS','devolucion'),true)");s3=' '.join(t)
    chk('sin exceso' in s3 and 'exceso:' not in s3 and 'exceso cobrado' not in s3,'Acta de una devolución sin cobro de km: «sin exceso» (no se cobró nada)',[x for x in t if 'exceso' in x])
    chk(J("(()=>{const v=V.find(v=>v.id==='v7');return _actaKmInc(v,v.bookings.find(b=>b.id==='bD'))})()")==KM,'Acta (entrega o devolución sin registrar): km incluidos = %d (= contrato)'%KM)
    # ── 12. Bloque 3: extras por día con la regla de días ──
    chk(J("(()=>{try{return [_rentDaysU(_rentDays('2026-12-05','10:00','2026-12-08','14:00')),_rentDaysU(_rentDays('2026-12-05','06:30','2026-12-08','20:00')),_rentDaysU(_rentDays('2026-12-05','','2026-12-08',''))].map(x=>Math.round(x*1000)/1000)}catch(e){return 'ERR '+e.message}})()")==[3.667,4,3],
        'Días de los extras: 3 d 4 h → 3,667 (3 + 4/6, como el precio); 3 d 13,5 h → 4; sin horas → 3')
    # Alquiler (bD, 3 d 13,5 h) sin extras guardados: al marcar conductor adicional se cobra × 4 días (antes × 3)
    J("closeSheet();openV('v7');editBooking('bD')");W(500)
    chk(N(J("document.getElementById('rExDurLabel').textContent"))=='(4 días)','Editar alquiler: «Extras (4 días)»',J("document.getElementById('rExDurLabel').textContent"))
    J("document.getElementById('row_ex_exConductorAdicional').click()");W()
    chk(N(J("document.getElementById('exTotalAmt').textContent"))=='72,80 €','Conductor adicional en 3 d 13,5 h: 18,20 × 4 = 72,80 € (antes 17,13 × 3 = 51,39)',J("document.getElementById('exTotalAmt').textContent"))
    J("submitEditBooking('bD')");W(500)
    e=J("(()=>{const b=V.find(v=>v.id==='v7').bookings.find(b=>b.id==='bD');return [b.amount,b.extras.map(x=>[x.id,x.amount]),Math.round(_bookingClientTotal(b)*100)/100]})()")
    chk(e==[120,[['exConductorAdicional',72.8]],192.8],'Guardado: base 120 (sin cambios) + conductor 72,80 = 192,80',e)
    # Alquiler antiguo (bK, 3 d 4 h, conductor guardado a 51,39 = × 3 días): abrir y guardar sin tocar nada no cambia el precio
    T0=J("(()=>{const b=V.find(v=>v.id==='v1').bookings.find(b=>b.id==='bK');return Math.round(_bookingClientTotal(b)*100)/100})()")
    J("closeSheet();openV('v1');editBooking('bK')");W(500)
    chk(N(J("document.getElementById('exTotalAmt').textContent"))=='51,39 €' and N(J("document.getElementById('rExDurLabel').textContent"))=='(3 días + 4 h)','Editar un alquiler antiguo: extras 51,39 € (lo guardado) y «Extras (3 días + 4 h)»',J("document.getElementById('exTotalAmt').textContent"))
    J("submitEditBooking('bK')");W(500)
    e=J("(()=>{const b=V.find(v=>v.id==='v1').bookings.find(b=>b.id==='bK');return [b.amount,b.extras.map(x=>[x.id,x.label,x.amount]),Math.round(_bookingClientTotal(b)*100)/100]})()")
    chk(e==[100,[['exConductorAdicional','Conductor adicional',51.39]],T0] and T0==151.39,'Abrir y guardar el alquiler antiguo sin tocar nada: 100 + 51,39 = 151,39, igual que antes',[e,T0])
    r=J("__pdfText(()=>generateReceiptPDF('bK'),true)")
    chk(any('51,39' in x for x in r),'Recibo del alquiler antiguo: conductor 51,39 €')
    J("openContractForm('v1','bK')");W(400)
    chk(N(J("document.getElementById('exTotalAmt').textContent"))=='51,39 €','Contrato del alquiler antiguo: extras 51,39 € (lo guardado)',J("document.getElementById('exTotalAmt').textContent"))
    J("['ctClNombre','Cliente Antiguo','ctClNif','00000009X','ctClNac','1980-01-01'].forEach((x,i,a)=>{if(i%2===0)document.getElementById(x).value=a[i+1]});_ctGo(4)");W(300)
    t=J("__pdfText(()=>generateContractPDF('v1','bK'),true)")
    chk(any('51,39' in x for x in t) and not any('65,45' in x for x in t),'Contrato PDF del alquiler antiguo: conductor 51,39 € (no 65,45)',[x for x in t if 'onductor' in x][:3])
    J("closeSheet()");W()
    # ... y si se cambian las horas, se recalcula con la regla: 3 d 4 h → × 3,667 = 65,45
    J("openV('v1');editBooking('bK')");W(500)
    pg.fill('#rET','14:30');J("_recalcRentalExtras()");W();pg.fill('#rET','14:00');J("_recalcRentalExtras()");W()
    chk(N(J("document.getElementById('exTotalAmt').textContent"))=='65,45 €','Al tocar la hora de fin, los extras se recalculan con la regla: 17,85 × 3,667 = 65,45 €',J("document.getElementById('exTotalAmt').textContent"))
    J("closeSheet()");W()
    chk(J("(()=>{const b=V.find(v=>v.id==='v1').bookings.find(b=>b.id==='bK');return b.extras[0].amount})()")==51.39,'Cerrar sin guardar: sigue 51,39')
    # Presupuesto antiguo (q8, 3 d 4 h, protección guardada 29,97 = × 3): abrir y guardar sin tocar nada no cambia
    J("nav('quotes');openEditQuote('q8')");W(500)
    c=J("(()=>{_calcQuoteTotal();const c=window._qCalc;return [c.extrasAmt,c.total]})()")
    chk(c==[29.97,139.97],'Editar un presupuesto antiguo: extras 29,97 y total 139,97 (lo guardado)',c)
    J("_saveQuote()");W(500)
    q=J("(()=>{const q=QT.find(q=>q.id==='q8');return [q.dur,q.baseAmount,q.extras.map(x=>[x.id,x.amount]),q.extrasAmount,q.totalAmount]})()")
    chk(q==[3,110,[['exProteccionDeiros',29.97]],29.97,139.97],'Guardar el presupuesto antiguo sin tocar nada: mismo importe (q.dur 3, base 110, protección 29,97, total 139,97)',q)
    J("openEditQuote('q8')");W(500);pg.fill('#qEndT','14:30');J("_calcQuoteTotal()");W()
    c=J("(()=>{const c=window._qCalc;return [c.extrasAmt,c.total]})()")
    chk(c==[37.46,146.21],'Al cambiar la hora de fin del presupuesto a 14:30 (3 d 4,5 h): protección 9,99 × 3,75 = 37,46; base con la TARIFA 3 × 29 + 4,5 × 29/6 = 108,75; total 146,21',c)
    J("_quoteEditId=null;nav('quotes')");W(300)
H.fin()
