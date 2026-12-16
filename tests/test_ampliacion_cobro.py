# Ampliar un alquiler ya cobrado (fallo de Rafael, 04/12/2026): si lo recibido ya incluía la fianza, la diferencia de la ampliación
# NO la paga la fianza. Tras «Confirmar ampliación» el cobro pasa a «Parcial» con lo que falta (la diferencia), sale en «Por cobrar»
# (Inicio y coche), en la lista del coche y en el recibo («PAGO PARCIAL», fianza «COBRADA»), y el anexo es el de siempre.
# La marca es el texto « · Diferencia sin cobrar» en la nota de la ampliación (sin campos nuevos); se quita al volver a apuntar lo recibido
# («Todo», «Solo alquiler», Guardar, «Cobrar» de la lista o de «Antes de entregar», devolución). Casos: «Todo» antes, «Solo alquiler» antes
# (ya iba bien), fianza en parte, dos ampliaciones seguidas, sin fianza, devolución («Devolver todo», «Más tarde» con km).
# Datos inventados. Uso: python3 tests/test_ampliacion_cobro.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;N=H.N
D=H.datos()
SETUP=r"""(()=>{const hoy=todayStr(),A=n=>addDays(hoy,n),G=id=>V.find(v=>v.id===id);
const bk=(id,amt,fz,x)=>Object.assign({id,startDate:A(-2),startTime:'10:00',endDate:A(1),endTime:'10:00',platform:'sinapp',amount:amt,clientName:'Cliente '+id,finance:[],extras:[],fianza:fz,delivered:true,paid:false},x||{});
G('v4').bookings=[bk('aT',50,100),bk('aS',100,100),bk('aP',100,100,{abonoReserva:150}),bk('aD',100,100,{abonoReserva:200})];
G('v5').bookings=[bk('aL',100,100,{abonoReserva:200}),bk('aF',100,0,{abonoReserva:110}),bk('aR',50,100,{abonoReserva:150}),bk('aK',100,100,{abonoReserva:200})];
['v4','v5'].forEach(i=>{const v=G(i);v.finances=(v.finances||[]).filter(f=>!f.bookingId&&!f._bookingId);v.bookings.forEach(b=>proRataEntries(b.startDate,b.endDate,b.amount,b.platform,'',b.id).forEach(e=>v.finances.push(Object.assign(e,{vehicleId:v.id}))));});
try{_invalidateRsCache()}catch(e){}
_saveToCloud=async()=>{};window.__CF=[];window.confirm=m=>{__CF.push(String(m));return true;};
return true;})()"""
SNAP=r"""(id=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id===id);if(b){const c=_bkCobro(b);
  const amp=(b.finance||[]).filter(f=>f.type==='income'&&String(f.concept||'').startsWith('Ampliaci')).map(f=>f.notes);
  return {rec:b.abonoReserva,cob:b.cobrado,st:c.st,falta:c.falta,alq:c.alq,tot:Math.round(_bookingClientTotal(b)*100)/100,amp,end:b.endDate,fzSt:b.fianzaStatus||''};}}})"""
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};")
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=300:pg.wait_for_timeout(ms)
    J(H.PDFTEXT);J(SETUP)
    S=lambda i:J(SNAP,i);F=lambda n:N(J("fmtF(%r)"%n))
    def tap(loc):
        try: loc.click(timeout=3000)
        except Exception as e: chk(False,'Toque',str(e).split('\n')[0][:140])
    def ficha(bid):J("b=>{try{closeSheet()}catch(e){};showBookingById(b)}",bid);W(500)
    def guardar(bid,forma='Efectivo',sel='#SC .al-in button'): # cobros sueltos (#218): se elige la forma y Guardar suma el importe relleno
        pg.select_option('#cbM_'+bid,label=forma);tap(pg.locator(sel).filter(has_text='Guardar'));W(400)
    def atajo(bid,txt):tap(pg.locator('#SC .al-cq button',has_text=txt));W(200);guardar(bid)
    chip=lambda:N(J("(document.querySelector('#SC .al-s .al-h .chip')||{}).textContent||''")).strip()
    falta=lambda:N(J("(document.querySelector('#SC .al-s .al-pd b')||{}).textContent||''")).strip()
    spec=lambda:N(J("[...document.querySelectorAll('#SC .al-s .spec > div')].map(d=>d.textContent.replace(/\\s+/g,' ').trim()).join(' | ')"))
    total=lambda:N(J("(document.querySelector('#SC .al-tot .d-n')||{}).textContent||''")).replace(' ','')
    def ampliar(bid,vid,dias,diff):
        J("([v,b])=>{try{closeSheet()}catch(e){};openV(v);openExtendBooking(b)}",[vid,bid]);W(400)
        pg.fill('#extNewEnd',J("n=>addDays(todayStr(),1+n)",dias));W(150)
        pg.fill('#extDiff',str(diff));W(150)
        tap(pg.locator('#extOk'));W(500)
    def recibo(bid):
        t=[N(x) for x in J("async b=>await __pdfText(()=>generateReceiptPDF(b))",bid)];return t
    pc=lambda vid=None:{r['b']['id']:r['c']['falta'] for r in J("v=>_porCobrar(v||undefined).rows",vid)}

    # ── 1. «Todo» cobrado (alquiler 50 + fianza 100 = 150) y después ampliación de 2 días con 50 € de diferencia sin pagar ──
    ficha('aT');atajo('aT','Todo')
    s=S('aT');chk(s['rec']==150 and s['st']=='cob','Antes: «Todo» 150 € (alquiler 50 + fianza 100) → «Cobrado»',s)
    ampliar('aT','v4',2,'50')
    s=S('aT')
    chk(s['tot']==100 and s['end']==J("addDays(todayStr(),3)"),'La ampliación sí suma al total del alquiler (50 + 50 = 100) y cambia la fecha de fin',s)
    chk(s['st']=='par' and s['falta']==50,'Tras ampliar sin cobrar la diferencia: «Parcial» y faltan 50 € (la fianza cobrada no paga la ampliación)',s)
    chk(len(s['amp'])==1 and s['amp'][0]=='Total anterior: 50€ · Nuevo total: 100€ · Diferencia sin cobrar','Nota de la ampliación: la de siempre + « · Diferencia sin cobrar»',s['amp'])
    ficha('aT')
    chk(chip().endswith('Parcial'),'Ficha: etiqueta «Parcial» (no «Cobrado»)',chip())
    chk(falta()==F(50),'Ficha: «Falta por cobrar» 50 €',falta())
    sp=spec();chk(('falta '+F(50)) in sp and 'incluida' in sp and 'no incluida' not in sp and ('Recibido'+F(150)) in sp.replace(' '+F(150),F(150)),'Ficha: alquiler «falta 50», fianza incluida entera, recibido 150',sp)
    chk(total()==N('100,00€'),'Ficha: TOTAL 100,00 € (con la ampliación)',total())
    chk(pc().get('aT')==50 and pc('v4').get('aT')==50,'«Por cobrar» del Inicio y del coche: 50 €',(pc().get('aT'),pc('v4').get('aT')))
    J("closeSheet();openPorCobrar()");W(400)
    row=N(J("[...document.querySelectorAll('#SC .fz-r')].map(r=>r.textContent.replace(/\\s+/g,' ')).find(t=>t.includes('Cliente aT'))||''"))
    chk(('Parcial · recibido '+F(50)) in row and F(50) in row,'Hoja «Por cobrar»: «Parcial · recibido 50 €» (lo que cubre el alquiler) y 50 € por cobrar',row)
    J("closeSheet();openV('v4')");W(500)
    lst=N(J("document.getElementById('PC').textContent.replace(/\\s+/g,' ')"))
    chk(('Pendiente: '+F(50)) in lst,'Lista de alquileres del coche: «Pendiente: 50 €»')
    t=recibo('aT')
    chk(t[2]=='PAGO PARCIAL' and t[3]=='PAGO PARCIAL  —  recibido '+F(50)+' · alquiler '+F(50)+' por abonar','Recibo: «PAGO PARCIAL», recibido 50 del alquiler y 50 por abonar',t[2:4])
    chk('ESTADO DE LA FIANZA: COBRADA' in t,'Recibo: la fianza sigue «COBRADA» (100 de los 150 recibidos)')
    chk('Ampliación (2 días)' in t and 'Diferencia sin cobrar' not in ' '.join(t),'Recibo: la fila «Ampliación (2 días)» de siempre (la nota no sale en el recibo)')
    ax=[N(x) for x in J("async b=>await __pdfText(()=>generateExtensionPDF(b))",'aT')]
    chk(F(50) in ax and F(100) in ax and not any(x.startswith('ERROR') for x in ax),'Anexo de ampliación: 50 € → 100 €, sin errores (la nota nueva no le afecta)')
    # Cobrar la diferencia con «Todo» (alquiler 100 + fianza 100 = 200)
    ficha('aT');atajo('aT','Todo')
    s=S('aT');chk(s['rec']==200 and s['st']=='cob' and s['falta']==0 and s['amp']==['Total anterior: 50€ · Nuevo total: 100€'],'Después «Todo» 200 €: «Cobrado», fuera de «Por cobrar» y la nota vuelve a la de siempre',s)
    chk('aT' not in pc() and J("document.querySelector('#SC .al-s .al-h .chip').textContent").strip().endswith('Cobrado'),'Ficha «Cobrado» y fuera de «Por cobrar»')
    t=recibo('aT');chk(t[2]=='PAGADO' and 'ESTADO DE LA FIANZA: COBRADA' in t,'Recibo después de cobrar: «PAGADO» y fianza «COBRADA»',t[2:4])

    # ── 2. Solo el alquiler cobrado (100, fianza 100 sin cobrar) → ampliación 60 ──
    ficha('aS');atajo('aS','Solo alquiler')
    ampliar('aS','v4',2,'60')
    s=S('aS');chk(s['rec']==100 and s['st']=='par' and s['falta']==60 and s['amp']==['Total anterior: 100€ · Nuevo total: 160€'],'Solo alquiler cobrado: «Parcial», faltan 60 y la nota es la de siempre (no hace falta marca)',s)
    ficha('aS');sp=spec();chk('no incluida' in sp and chip().endswith('Parcial'),'Ficha: fianza «no incluida» y «Parcial»',sp)

    # ── 3. Fianza cobrada en parte (150 = alquiler 100 + 50 de fianza) → ampliación 40 ──
    ampliar('aP','v4',1,'40')
    s=S('aP');chk(s['st']=='par' and s['falta']==40,'Fianza en parte: faltan 40 (la ampliación), no 0',s)
    ficha('aP');sp=spec();chk(('incluida '+F(50)) in sp,'Ficha: fianza «incluida 50 €»',sp)

    # ── 4. Dos ampliaciones seguidas sin cobrar (200 = 100 + 100) → +30 y +20 ──
    ampliar('aD','v4',1,'30');ampliar('aD','v4',2,'20')
    s=S('aD');chk(s['st']=='par' and s['falta']==50 and s['tot']==150 and all(n.endswith(' · Diferencia sin cobrar') for n in s['amp']) and len(s['amp'])==2,'Dos ampliaciones sin cobrar: faltan 30 + 20 = 50',s)
    J("closeSheet();openV('v4')");W(500)
    J("togglePayStatus('aD')");W(300);guardar('aD') # #218: abre la ficha con lo que falta y se guarda con su forma
    s=S('aD');chk(s['rec']==250 and s['st']=='cob' and not any('sin cobrar' in n for n in s['amp']),'«Cobrar» de la lista: lo recibido pasa a 250 (lo que faltaba se suma) y «Cobrado»',s)

    # ── 5. Después de ampliar: «Todo» rellena lo que falta (la ampliación) y se suma (#218; antes «Solo alquiler» ponía lo recibido = 150) ──
    ampliar('aL','v5',2,'50')
    s=S('aL');chk(s['st']=='par' and s['falta']==50,'aL: tras ampliar, faltan 50',s)
    ficha('aL');chk(J("document.querySelectorAll('#SC .al-cq button').length")==1,'Con la fianza ya en lo recibido, solo hay «Todo» (= la ampliación); «Solo alquiler» sería lo mismo')
    atajo('aL','Todo')
    s=S('aL');chk(s['rec']==250 and s['st']=='cob' and not any('sin cobrar' in n for n in s['amp']),'«Todo» después: se suman los 50 de la ampliación (250 = alquiler 150 + fianza 100) y «Cobrado» (sin marca)',s)

    # ── 6. Sin fianza: lo recibido de más (110 de 100) sí paga la ampliación, como siempre ──
    ampliar('aF','v5',2,'50')
    s=S('aF');chk(s['st']=='par' and s['falta']==40 and s['amp']==['Total anterior: 100€ · Nuevo total: 150€'],'Sin fianza: faltan 40 (150 − 110) y sin marca',s)

    # ── 7. «Antes de entregar» y su «Cobrar» ──
    ampliar('aK','v5',2,'50')
    J("closeSheet();document.body.insertAdjacentHTML('beforeend','<div id=\"fxTmp\">'+_fxPreHtml('aK')+'</div>')");W(400) # fuera de la ficha (#218: sin ids repetidos)
    pre=N(J("document.getElementById('fxPre').textContent.replace(/\\s+/g,' ')"))
    chk(('Falta cobrar '+F(50)+' del alquiler') in pre and ('Fianza cobrada · '+F(100)) in pre,'«Antes de entregar»: falta 50 del alquiler y fianza cobrada 100',pre)
    J("_fxPreCob('aK','alq')");W(300)
    chk(J("document.getElementById('abonoInput_aK').value")=='50' and S('aK')['rec']==200,'«Cobrar» de «Antes de entregar» (#218): rellena 50 en la franja y no guarda solo')
    guardar('aK',sel='#fxPreCb button')
    s=S('aK');chk(s['rec']==250 and s['st']=='cob','«Cobrar» de «Antes de entregar»: 250 (200 + 50) y «Cobrado»',s)
    J("document.getElementById('fxTmp').remove();closeSheet()")

    # ── 8. Devolución tras ampliar sin cobrar (alquiler 50 + ampliación 50, recibido 150 con la fianza 100) ──
    ampliar('aR','v5',2,'50')
    J("()=>{openV('v5');openReturnModal('aR');const g=document.getElementById('retKm');g.value='10500';g.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.al-fu[data-for=\"retFuel\"] button[data-v=\"Lleno (100%)\"]').click();}");W(500)
    cobtxt=lambda:N(J("(document.getElementById('retFzCob')||{}).textContent||''"))
    tap(pg.locator('#retFzSeg button[data-m=tarde]'));W(200)
    chk(('quedará por cobrar '+F(50)) in cobtxt(),'Devolución, «Más tarde»: «quedará por cobrar 50 €» (la ampliación), igual que la ficha',cobtxt())
    tap(pg.locator('#retFzSeg button[data-m=dev]'));W(200)
    chk(('quedará por cobrar '+F(50)) in cobtxt(),'Devolución, «Devolver todo»: «quedará por cobrar 50 €»',cobtxt())
    tap(pg.locator('#SC button',has_text='Confirmar devolución'));W(700)
    s=S('aR');chk(s['fzSt']=='returned' and s['st']=='par' and s['falta']==50,'Devuelta la fianza: sigue «Parcial» con 50 por cobrar',s)
    J("closeSheet()")
    al=[a for a in J("window.__AL||[]") if not a.startswith('Alquiler ampliado hasta')]
    chk(not al,'Sin otros avisos (solo «Alquiler ampliado hasta…»)',al)
    ctx.close()
H.fin()
