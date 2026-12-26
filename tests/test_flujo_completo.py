# Flujo completo encadenado (huecos de pruebas, auditoría 13/12/2026), a 390 px y en modo oscuro, con la app real y Firebase falso:
#   presupuesto (formulario) → convertir en alquiler → contrato (formulario y PDF) → entrega con fotos (acta) → devolución con km y
#   combustible de más → fianza (la retiene para los cargos) → recibo (PDF) → actas en PDF de entrega y devolución.
# En cada paso se comprueba que los datos pasan bien al siguiente (cliente, importes, fechas, km, combustible, lugar), las reglas de negocio
# (km excedidos a 0,20 €/km desde la PR 21; combustible = litros × (precio del municipio + 2 €/L); fianza 200 €), que nada se sale a 390 px, botones de
# 44 px y sin errores JS. Datos de PRUEBA inventados. Cuentas a mano:
#   Presupuesto: Peugeot 208, 3 días a 30 €/día = 90 € + Seguro de limpieza 24,99 € = 114,99 € · fianza 200 €
#   Devolución: 528 km incluidos (3 días) y 628 recorridos → 100 km × 0,20 = 20,00 € · depósito 45 L, de lleno a ¾ → 11,3 L
#   (redondeo a 0,1 L) × (1,539 gasolina en Pinto + 2) = 39,99 € · cargos 58,99 € pagados con la fianza → se devuelven 141,01 €
# Uso: python3 tests/test_flujo_completo.py
import sys,os,json,re
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d
D=H.datos()
D['clients'].append({'id':'cf','name':'Ana Flujo Prueba','dni':'00000011B','phone':'600 000 011','email':'ana.flujo@ejemplo.es','address':'C/ Prueba 1, 28320 Pinto','birthdate':'1980-01-15','nationality':'Española','license':'00000011B','licenseExp':d(400),'rating':0,'bookingIds':[]})
for v in D['vehicles']:
    if v['id']=='v4':v['bookings']=[b for b in v['bookings'] if b['id']!='b4'];v['tankL']=45   # Peugeot 208 libre, depósito de 45 L
FOT=H.fotos_prueba()
OVF="()=>{const W=innerWidth,bad=[];document.querySelectorAll('#SC *,#PC *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.right>W+1&&getComputedStyle(e).position!=='fixed'&&!e.closest('.d-pills,.wiz-bar,.ph-g'))bad.push((e.id||e.className||e.tagName)+':'+Math.round(r.right));});return bad.slice(0,5);}"
SMALL="()=>[...document.querySelectorAll('#SC .btn-pri,#SC .btn-sec,#SC .btn-dang')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<44).map(b=>(b.textContent||'').trim().slice(0,30)+':'+Math.round(b.getBoundingClientRect().height)).slice(0,8)"
CAP="window.__AL=[];window.alert=m=>__AL.push(String(m));window.__CF=[];window.confirm=m=>{__CF.push(String(m));return true};"
N=lambda L:[H.N(t) for t in L]
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D,extra=CAP,tag='flujo');J=pg.evaluate;W=pg.wait_for_timeout
    J(H.PDFTEXT)
    def pantalla(paso):
        o=J(OVF);s=J(SMALL)
        chk(not o and not s,paso+': nada se sale a 390 px y botones de 44 px',[o,s])
    # ── 1. Presupuesto (formulario) ──
    J("nav('quotes');openNewQuote()");W(500)
    J("""()=>{const g=id=>document.getElementById(id),set=(id,v)=>{const e=g(id);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));};
      set('qVehicle','v4');set('qStart','%s');set('qStartT','12:00');set('qEnd','%s');set('qEndT','12:00');set('qCustomRate','30');
      const c=g('qClient');c.value='Ana Flujo Prueba';c.dataset.clId='cf';set('qNotes','Entrega en la estación');}"""%(d(0),d(3)))
    J("document.querySelector('._qex[data-qexid=\"exSeguroLimpieza\"]').click()");W(300)
    pantalla('Presupuesto')
    J("_saveQuote()");W(800)
    q=J("QT.find(q=>q.clientId==='cf')")
    chk(q and q['vehicleId']=='v4' and q['startDate']==d(0) and q['endDate']==d(3) and q['baseAmount']==90 and q['fianza']==200 and q['status']=='pendiente','Presupuesto guardado: Peugeot, 3 días, 90 €, fianza 200 €, pendiente, enlazado a la ficha',q and {k:q.get(k) for k in ('baseAmount','fianza','status','clientId','dur')})
    chk(q and [e['id'] for e in q['extras']]==['exSeguroLimpieza'] and abs(q['extrasAmount']-24.99)<0.005 and abs(q['totalAmount']-114.99)<0.005,'…con Seguro de limpieza 24,99 € y total 114,99 €',q and [q['extras'],q['totalAmount']])
    L=N(J("async()=>await __pdfText(()=>generateQuotePDF('%s'),true)"%q['id']))
    chk(not [t for t in L if 'ERROR' in t] and any('Ana Flujo Prueba' in t for t in L) and any('114,99 €' in t for t in L) and any(fd in ' '.join(L) for fd in (H.HOY.strftime('%d/%m/%Y'),)),'PDF del presupuesto: cliente, total 114,99 € y fecha en formato español',[t for t in L if '€' in t][:6])
    # ── 2. Convertir en alquiler ──
    J("closeSheet();convertQuoteToBooking('%s')"%q['id']);W(1500)
    b=J("V.find(v=>v.id==='v4').bookings.find(b=>b.startDate==='%s')"%d(0));bid=b and b['id']
    chk(b and b['clientName']=='Ana Flujo Prueba' and b['clientDni']=='00000011B' and b['clientPhone']=='600 000 011' and b['amount']==90 and b['fianza']==200 and b['platform']=='sinapp','Alquiler creado con los datos del presupuesto y de la ficha (cliente, DNI, teléfono, 90 €, fianza 200 €)',b and {k:b.get(k) for k in ('clientName','clientDni','amount','fianza')})
    chk(b and q['num'] in b['notes'] and 'Entrega en la estación' in b['notes'] and [e['id'] for e in b['extras']]==['exSeguroLimpieza'],'…con el número del presupuesto, sus observaciones y el extra',b and b['notes'])
    qq=J("QT.find(x=>x.id==='%s')"%q['id'])
    chk(qq['status']=='convertido' and qq['bookingId']==bid and J("CL.find(c=>c.id==='cf').bookingIds.includes('%s')"%bid),'Presupuesto «convertido», enlazado al alquiler, y el alquiler en la ficha del cliente')
    inc=J("Math.round(V.find(v=>v.id==='v4').finances.filter(f=>f._bookingId==='%s'||f.bookingId==='%s').reduce((s,f)=>s+(f.type==='income'?Number(f.amount):0),0)*100)/100"%(bid,bid))
    chk(abs(inc-114.99)<0.005,'Ingresos del coche por este alquiler: 90 + 24,99 = 114,99 €',inc)
    chk(not J("__AL.splice(0)"),'Sin avisos de error al convertir')
    # ── 3. Contrato ──
    J("closeSheet();openContractForm('v4','%s')"%bid);W(700);pantalla('Contrato paso 1')
    for s in (2,3,4):J("_ctGo(%d)"%s);W(400);pantalla('Contrato paso %d'%s)
    chk(not J("__AL.splice(0)"),'Contrato: pasos sin avisos')
    L=N(J("async()=>await __pdfText(()=>generateContractPDF('v4','%s'),true)"%bid));T=' '.join(L)
    chk(not [t for t in L if 'ERROR' in t] and 'Ana Flujo Prueba' in T and '00000011B' in T,'PDF del contrato: sin errores, con el cliente y su DNI')
    chk('90,00 €' in T and '24,99 €' in T and '114,99 €' in T and '200,00 €' in T and '0,20 €/km' in T and '528 km' in T,'…importes del presupuesto (90 + 24,99 = 114,99 €), fianza 200 €, 528 km incluidos y 0,20 €/km (PR 21: alquiler nuevo)',[t for t in L if '€' in t][:8])
    chk(H.HOY.strftime('%d/%m/%Y') in T and (H.HOY.replace(day=23)).strftime('%d/%m/%Y') in T,'…fechas de inicio y fin en formato español')
    # ── 4. Entrega con fotos (acta de entrega) ──
    J("closeSheet();openV('v4');_fxDeliver('%s')"%bid);W(900);pantalla('Entregar coche')
    J("()=>{const g=id=>document.getElementById(id);g('fxKm').value='48250';g('fxPlace').value='Estación de Pinto';g('fxNota').value='Sin daños a la vista';}")
    J("document.querySelector('#SC .al-fu button[data-v=\"Lleno (100%)\"]').click()")
    for f in ('frontal','lat_der','trasera'):
        with pg.expect_file_chooser() as fc:pg.locator('#fxBar .btn-pri').click()
        fc.value.set_files(os.path.join(FOT,'entrega_%s.jpg'%f));W(2500)
    chk(J("(_fx.A['%s__entrega']||{fotos:[]}).fotos.length"%bid)==3,'Entrega: 3 fotos en el acta')
    pg.locator('#fxBar .btn-txt',has_text='Confirmar entrega').first.click();W(2500)
    b=J("V.find(v=>v.id==='v4').bookings.find(b=>b.id==='%s')"%bid)
    chk(b['delivered'] and b['kmStart']==48250 and b['deliveredFuelLevel']=='Lleno (100%)' and b['deliveryPlace']=='Estación de Pinto' and b['returnPlace']=='Estación de Pinto','Entregado: km 48.250, lleno y lugar de entrega (y de devolución por defecto)',{k:b.get(k) for k in ('delivered','kmStart','deliveredFuelLevel','deliveryPlace','returnPlace')})
    ae=J("__FS['users/demo/actas/%s__entrega']"%bid)
    chk(ae and ae['km']==48250 and ae['combustible']=='Lleno (100%)' and ae['lugar']=='Estación de Pinto' and ae['nota']=='Sin daños a la vista' and len(ae['fotos'])==3,'Acta de entrega en la nube (fuera de data/main): km, combustible, lugar, nota y 3 fotos',ae and {k:ae.get(k) for k in ('km','combustible','lugar','nota')})
    chk(J("Object.keys(__FS).filter(k=>k.startsWith('users/demo/actas/%s__entrega/fotos/')).length"%bid)==3 and 'data:image' not in J("JSON.stringify(__FS['users/demo/data/main'])"),'…las 3 fotos en su subcolección y ninguna en data/main')
    # ── 5. Devolución: km y combustible de más; la fianza paga los cargos ──
    J("closeSheet();openReturnModal('%s')"%bid);W(900)
    J("()=>{const g=id=>document.getElementById(id);g('retKm').value='48878';g('retKm').dispatchEvent(new Event('input',{bubbles:true}));}")
    J("document.querySelector('.al-fu[data-for=\"retFuel\"] button[data-v=\"3/4\"]').click()");W(500)
    J("()=>{const m=document.getElementById('retMuni');m.value='Pinto (MADRID)';m.dispatchEvent(new Event('change',{bubbles:true}));}");W(800)
    chk(J("document.getElementById('retFuelPrice').value")=='1.539' and 'Pinto' in J("document.getElementById('retPriceInfo').textContent"),'Precio medio de la gasolina en Pinto (municipio de devolución): 1,539 €/L',J("document.getElementById('retPriceInfo').textContent"))
    pantalla('Registrar devolución')
    r=J("_retFzCalc()")
    chk(r and abs(r['km']-20)<0.005,'100 km de más (628 − 528 incluidos) × 0,20 €/km = 20,00 € (PR 21)',r and r['km'])
    chk(r and abs(r['fu']-39.99)<0.005,'Combustible: 11,3 L × (1,539 € en Pinto + 2 €) = 39,99 €',r and r['fu'])
    chk(r and r['m']=='ret' and abs(r['R']-59.99)<0.005 and abs(r['dev']-140.01)<0.005,'La fianza retiene los cargos (59,99 €) y se devuelven 140,01 € (PR 21)',r and {k:r.get(k) for k in ('m','R','dev')})
    J("_confirmReturn()");W(2000)
    b=J("V.find(v=>v.id==='v4').bookings.find(b=>b.id==='%s')"%bid)
    rc={f['concept']:f['amount'] for f in b['finance'] if f.get('_returnCharge')}
    chk(b['returned'] and b['kmEnd']==48878 and b.get('returnedFuelLevel')=='3/4','Devuelto: km 48.878 y ¾ de depósito',{k:b.get(k) for k in ('returned','kmEnd','returnedFuelLevel')})
    chk(abs(rc.get('Exceso de km',0)-20)<0.005 and abs(rc.get('Combustible faltante',0)-39.99)<0.005,'Cargos apuntados como ingreso del alquiler: km 20,00 € y combustible 39,99 €',rc)
    chk(b.get('fianzaStatus')=='partial' and abs(float(b.get('fianzaRetainedAmount') or 0)-59.99)<0.005,'Fianza retenida en parte: 59,99 € (PR 21)',[b.get('fianzaStatus'),b.get('fianzaRetainedAmount')])
    chk(not J("__AL.splice(0)"),'Devolución sin avisos de error')
    ad=J("__FS['users/demo/actas/%s__devolucion']"%bid)
    chk(ad and ad['km']==48878 and ad['combustible']=='3/4','Acta de devolución en la nube: km y combustible del momento',ad and {k:ad.get(k) for k in ('km','combustible')})
    # ── 6. Recibo ──
    L=N(J("async()=>await __pdfText(()=>generateReceiptPDF('%s'),true)"%bid));T=' '.join(L)
    chk(not [t for t in L if 'ERROR' in t] and 'Ana Flujo Prueba' in T,'Recibo: sin errores y con el cliente')
    chk('90,00 €' in T and '24,99 €' in T and '20,00 €' in T and '39,99 €' in T and '200,00 €' in T and '140,01 €' in T,'…alquiler 90 €, extra 24,99 €, km 20,00 €, combustible 39,99 €, fianza 200 € y 141,01 € devueltos',[t for t in L if '€' in t][:24])
    chk('Exceso de km' in T and 'Combustible faltante' in T and 'FIANZA' in T.upper(),'…con los conceptos de la devolución y el bloque de la fianza')
    # ── 7. Actas en PDF ──
    for fase,nf in (('entrega',3),('devolucion',0)):
        L=N(J("async()=>await __pdfText(()=>_actaPDF('%s','%s').then(r=>r&&r.doc&&_savePDF(r.doc,r.name,1)),true)"%(bid,fase)));T=' '.join(L)
        chk(not [t for t in L if 'ERROR' in t] and len(L)>20 and '3333DDD' in T.replace(' ',''),'Acta de %s en PDF: sin errores y con la matrícula'%fase,len(L))
        chk(('ESTACIÓN DE PINTO' in T.upper()) if fase=='entrega' else ('48.878' in T or '48878' in T),'…con %s'%('el lugar de entrega' if fase=='entrega' else 'los km de la devolución'))
    J("closeSheet();nav('dashboard')");W(500)
    chk(not J("__AL"),'Sin alertas en todo el flujo',J("__AL"))
    ctx.close();br.close()
H.fin()
