# #193 (Rafael, 04/12/2026): menor de 26 (titular o conductor adicional) y motivo de retención de la fianza = aviso con
# confirmación (Aceptar: continuar · Cancelar: volver), no bloqueo. Comprueba: alta, DNI de otra ficha, edición (titular y
# adicional), contrato (paso 2 y PDF, sin doble pregunta), convertir presupuesto (ficha completa y diálogo, sin doble pregunta),
# «Antes de entregar» y la línea bajo el cliente en ámbar; la falta de fecha de nacimiento y el DNI de otra ficha siguen
# bloqueando; retención sin motivo en la devolución y en la ficha; ficha, recibo, WhatsApp y acta sin «undefined» ni «Motivo» vacío.
# Sin datos nuevos guardados. Datos inventados marcados PRUEBA. Uso: python3 tests/test_avisos_edad.py
import sys,os,re,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d;N=H.N

def datos():
    D=H.datos()
    bk=lambda i,s,e,cl,**k:dict({'id':i,'startDate':d(s),'startTime':'10:00','endDate':d(e),'endTime':'10:00','platform':'sinapp','amount':90,
                                  'clientName':cl,'finance':[],'extras':[]},**k)
    D['vehicles'].append({'id':'v7','name':'Kia PRUEBA','plate':'9999ZZZ','model':'Rio','year':2020,'vtype':'own','color':'#8B5CF6','vehicle_type':'turismo',
        'fuel':'Gasolina','km':10000,'tankL':45,'finances':[],'bookings':[
        bk('bE',80,82,'Menor PRUEBA',clientDni='00000021X'),
        bk('bX',90,92,'Adulto PRUEBA',clientDni='00000022B',hasExtraDriver=True,extraDriverName='Joven PRUEBA',extraDriverDni='00000031K',extraDriverBirth='2004-05-05'),
        bk('bC',100,102,'Menor PRUEBA',clientDni='00000021X',fianza=200),
        bk('bN',104,106,'Nora PRUEBA Sinficha'),
        bk('bR',-6,-1,'Rosa PRUEBA Retiene',clientPhone='600 000 051',fianza=200,delivered=True,kmStart=10000,deliveredFuelLevel='Lleno (100%)'),
        bk('bF',-14,-10,'Fede PRUEBA Ficha',clientPhone='600 000 052',fianza=200,delivered=True,returned=True,kmStart=9000,kmEnd=9400),
        bk('bP',-20,-16,'Pili PRUEBA Parte',clientPhone='600 000 053',fianza=200,delivered=True,returned=True),
        bk('bQ',-26,-22,'Quique PRUEBA Motivo',clientPhone='600 000 054',fianza=200,delivered=True,returned=True)]})
    D['clients']+=[
        {'id':'cm','name':'Menor PRUEBA','dni':'00000021X','phone':'600 000 021','birthdate':'2002-03-03','address':'C/ PRUEBA 21, Pinto',
         'license':'B21','licenseExp':d(900),'rating':0,'bookingIds':['bE','bC']},
        {'id':'ca','name':'Adulto PRUEBA','dni':'00000022B','phone':'600 000 022','birthdate':'1985-01-01','licenseExp':d(900),'rating':0,'bookingIds':['bX']},
        {'id':'cd','name':'Dani PRUEBA Dialogo','dni':'00000023N','phone':'600 000 023','birthdate':'','rating':0,'bookingIds':[]}]
    qt=lambda i,cid,cn,s:{'id':i,'num':'PRE-2026-%s'%i.upper(),'vehicleId':'v7','clientName':cn,'clientId':cid,'createdAt':d(-2)+'T10:00:00',
        'startDate':d(s),'startTime':'10:00','endDate':d(s+2),'endTime':'10:00','dur':2,'baseAmount':80,'extras':[],'discount':0,'fianza':200,
        'status':'pendiente','totalAmount':80,'notes':'PRUEBA'}
    D['quotes']+=[qt('qm','cm','Menor PRUEBA',120),qt('qd','cd','Dani PRUEBA Dialogo',130)]
    return D

# confirm: respuestas en cola (__CFA; vacía → Aceptar); alert y prompt anotados
EXTRA=("window.__AL=[];window.__CF=[];window.__CFA=[];window.__PR=null;"
       "window.alert=m=>{window.__AL.push(String(m))};"
       "window.confirm=m=>{window.__CF.push(String(m));return window.__CFA.length?window.__CFA.shift():true;};"
       "window.prompt=()=>window.__PR;")
B=lambda i:"(()=>{for(const v of V){const b=(v.bookings||[]).find(x=>x.id==='%s');if(b)return b;}return null;})()"%i
NB7="V.find(v=>v.id==='v7').bookings.length"

with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=datos(),extra=EXTRA,wait=2500)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)
    J(H.PDFTEXT)
    def R(*ans):J("a=>{window.__CF=[];window.__AL=[];window.__CFA=a.slice();}",list(ans))
    CF=lambda:J("window.__CF.slice()");AL=lambda:J("window.__AL.slice()")
    edad=lambda cf:[m for m in cf if '(menos de 26)' in m]
    def alta(dia,nombre,nac,dni=''):
        J("closeSheet();openV('v7');openNewRental();0");W(500)
        J("([s,e,n,b,dn])=>{const g=id=>document.getElementById(id);g('rSD').value=s;g('rED').value=e;g('rAmt').value='90';g('rClientPicker').value=n;g('rCN').value=n;g('rClBirth').value=b;g('rCDNIvis').value=dn;g('rCDNI').value=dn;}",
          [d(dia),d(dia+2),nombre,nac,dni])

    print('── 1. Alta: menor de 26 avisa; Cancelar no guarda, Continuar guarda (una sola pregunta) ──')
    alta(60,'Leo PRUEBA Joven','2002-03-03')
    J("_clStatusUpd('rClientPicker');0");W(150)
    st=J("(()=>{const el=document.getElementById('rClStatus');const rows=[...el.children].map(r=>({t:r.textContent.trim(),c:getComputedStyle(r).color}));"
         "const s=document.createElement('span');s.style.color='var(--color-warn)';el.appendChild(s);const a=getComputedStyle(s).color;s.remove();return {rows,a};})()")
    row=[r for r in st['rows'] if 'Menor de 26' in r['t']]
    chk(row and row[0]['t']=='Menor de 26 en la fecha de inicio (24 años): necesitas confirmar para alquilar','Bajo el cliente: «Menor de 26 en la fecha de inicio (24 años): necesitas confirmar para alquilar»',st['rows'])
    chk(row and row[0]['c']==st['a'] and st['a']=='rgb(232, 163, 61)','La línea va en ámbar de aviso (--color-warn #E8A33D, semáforo), no en rojo',[row and row[0]['c'],st['a']])
    chk(not any('no se puede alquilar' in r['t'] for r in st['rows']),'Ya no dice «no se puede alquilar»')
    if H.CAPTURAS:J("document.getElementById('rClStatus').scrollIntoView({block:'center'});0");W(200);pg.screenshot(path=os.path.join(H.CAPTURAS,'avisos193-ambar-alta.png'))
    n0=J(NB7);R(False);J("submitRental();0");W(400)
    cf=CF()
    chk(len(cf)==1 and cf[0].startswith('El cliente tiene 24 años en la fecha de inicio (menos de 26).') and '¿Continuar igualmente?' in cf[0] and 'Cancelar' in cf[0],
        'Sale el aviso «El cliente tiene 24 años … (menos de 26). ¿Continuar igualmente?»',cf)
    chk(J(NB7)==n0 and not AL(),'Con «Cancelar» no se guarda y no hay alerta de bloqueo',AL())
    chk(J("!!document.getElementById('rSD')") and J("document.getElementById('rClBirth').value")=='2002-03-03','El formulario sigue abierto con lo escrito')
    R(True);J("submitRental();0");W(500)
    chk(J(NB7)==n0+1 and len(edad(CF()))==1,'Con «Continuar» se guarda, preguntando una sola vez',CF())
    nb=J("V.find(v=>v.id==='v7').bookings.slice(-1)[0]")
    chk(nb['clientName']=='Leo PRUEBA Joven' and not [k for k in nb if re.search(r'edad|age|excep|menor',k,re.I)],'El alquiler se guarda con los campos de siempre (sin campo nuevo de excepción)',sorted(nb))

    print('── 2. Alta: la fecha de nacimiento sigue siendo obligatoria ──')
    alta(64,'Sin Fecha PRUEBA','')
    n0=J(NB7);R();J("submitRental();0");W(400)
    chk(J(NB7)==n0 and any('Falta la fecha de nacimiento' in a for a in AL()) and not CF(),'Sin fecha de nacimiento: bloquea con el aviso de siempre y no pregunta nada',[AL(),CF()])

    print('── 3. Alta con el DNI de otra ficha menor de 26 ──')
    alta(70,'Otro PRUEBA','1980-01-01','00000021X')
    n0=J(NB7);R(False);J("submitRental();0");W(400)
    cf=CF()
    chk(J(NB7)==n0 and len(cf)==1 and 'Ese DNI ya es de la ficha' in cf[0],'DNI de otra ficha y «Cancelar»: sigue bloqueando (no hay dos fichas con el mismo DNI)',cf)
    R(True,False);J("submitRental();0");W(400);cf=CF()
    chk(J(NB7)==n0 and len(cf)==2 and cf[1].startswith('La ficha elegida («Menor PRUEBA») tiene 24 años'),'Acepta usar la ficha y sale el aviso de edad de esa ficha; con «Cancelar» no se guarda',cf)
    R(True,True);J("submitRental();0");W(500);cf=CF()
    chk(J(NB7)==n0+1 and len(edad(cf))==1 and J("V.find(v=>v.id==='v7').bookings.slice(-1)[0].clientName")=='Menor PRUEBA','Con «Continuar» se guarda con la ficha elegida (una pregunta de edad)',cf)
    J("closeSheet();0")

    print('── 4. Edición: titular y conductor adicional ──')
    J("openV('v7');editBooking('bE');0");W(500)
    J("document.getElementById('rNotes').value='Nota PRUEBA 1';0");R(False);J("submitEditBooking('bE');0");W(400)
    cf=CF()
    chk(len(cf)==1 and cf[0].startswith('El cliente tiene 24 años') and J(B('bE')+".notes||''")=='','Edición, titular menor: aviso; con «Cancelar» no cambia nada',cf)
    R(True);J("submitEditBooking('bE');0");W(400)
    chk(len(edad(CF()))==1 and J(B('bE')+".notes")=='Nota PRUEBA 1','Con «Continuar» se guarda (una pregunta)',CF())
    J("closeSheet();openV('v7');editBooking('bX');0");W(500)
    J("document.getElementById('rNotes').value='Nota PRUEBA 2';0");R(False);J("submitEditBooking('bX');0");W(400)
    cf=CF()
    chk(len(cf)==1 and cf[0].startswith('El conductor adicional tiene 22 años') and J(B('bX')+".notes||''")=='','Edición, conductor adicional menor: aviso propio; con «Cancelar» no se guarda',cf)
    R(True);J("submitEditBooking('bX');0");W(400)
    chk(J(B('bX')+".notes")=='Nota PRUEBA 2','Con «Continuar» se guarda')
    J("closeSheet();0")

    print('── 5. «Antes de entregar»: menor de 26 en ámbar, sin «no se puede alquilar» ──')
    J("openV('v7');_fxDeliver('bE');0");W(600)
    rows=J("[...document.querySelectorAll('#fxPre .fx-pr')].map(r=>[r.className.replace('fx-pr','').trim(),r.querySelector('span').textContent.trim()])")
    chk(['w','Menor de 26 en la fecha de inicio (24 años): excepción a la edad mínima'] in rows and not any('no se puede alquilar' in r[1] for r in rows),
        'Fila ámbar «Menor de 26 en la fecha de inicio (24 años): excepción a la edad mínima»',rows)
    J("closeSheet();0")

    print('── 6. Contrato: paso 2 y PDF, sin doble pregunta ──')
    step=lambda:J("(()=>{const d=[...document.querySelectorAll('#SC [data-ct]')].find(x=>x.style.display!=='none');return d?+d.getAttribute('data-ct'):0;})()")
    J("openContractForm('v7','bC');0");W(600)
    chk(J("document.getElementById('ctClNac').value")=='2002-03-03','El contrato trae la fecha de la ficha')
    R();J("_ctGo(2);0");W(200);R(False);J("_ctGo(3);0");W(200)
    chk(step()==2 and len(CF())==1 and CF()[0].startswith('El cliente tiene 24 años'),'Paso 2 → 3: aviso; con «Cancelar» se queda en el paso 2',[step(),CF()])
    R(True);J("_ctGo(3);0");W(200)
    chk(step()==3 and len(edad(CF()))==1,'Con «Continuar» pasa al paso 3',[step(),CF()])
    R();t=' '.join(J("__pdfText(()=>generateContractPDF('v7','bC'),true)"));W(300)
    chk(not edad(CF()) and 'Todos con 26 años cumplidos' in t and not [x for x in AL() if 'Menor' in x],'Generar el PDF no vuelve a preguntar; la cláusula 4.1 sigue diciendo «26 años cumplidos»',[CF(),AL()])
    J("closeSheet();0")
    # Conductor adicional en el contrato
    J("openContractForm('v7','bC');0");W(600)
    J("(()=>{const g=id=>document.getElementById(id);g('ctHasExtra').checked=true;g('ctHasExtra').dispatchEvent(new Event('change',{bubbles:true}));g('ctEx2Nombre').value='Joven PRUEBA';g('ctEx2Nif').value='00000031K';g('ctEx2Birth').value='';})();0")
    R();J("_ctGo(2);0");W(150);R();J("_ctGo(3);0");W(200)
    chk(step()==2 and any('Conductor adicional: falta la fecha de nacimiento' in a for a in AL()) and not CF(),'Adicional sin fecha de nacimiento: sigue bloqueando, sin preguntar',[AL(),CF()])
    J("document.getElementById('ctEx2Birth').value='2004-05-05';0")
    R(True,False);J("_ctGo(3);0");W(200);cf=CF()
    chk(step()==2 and len(cf)==2 and cf[0].startswith('El cliente tiene') and cf[1].startswith('El conductor adicional tiene'),'Titular y adicional menores: dos avisos (uno por persona); «Cancelar» en el adicional → paso 2',cf)
    R(True);J("_ctGo(3);0");W(200);cf=CF()
    chk(step()==3 and len(cf)==1 and cf[0].startswith('El conductor adicional tiene'),'Al volver a intentarlo solo pregunta por el adicional (el titular ya se confirmó)',cf)
    J("closeSheet();0")
    # Sin fecha del titular
    J("openContractForm('v7','bN');0");W(600)
    J("(()=>{const g=id=>document.getElementById(id);g('ctClNif').value='00000041L';g('ctClNac').value='';})();0")
    R();J("_ctGo(2);0");W(150);R();J("_ctGo(3);0");W(200)
    chk(step()==2 and any('Falta la fecha de nacimiento del cliente' in a for a in AL()) and not CF(),'Contrato sin fecha de nacimiento del titular: sigue bloqueando',[AL(),CF()])
    J("closeSheet();0")

    print('── 7. Convertir presupuesto: un solo aviso y se crea con «Continuar» ──')
    n0=J(NB7);R(True);J("convertQuoteToBooking('qm');0");W(800);cf=CF()
    chk(len(cf)==1 and cf[0].startswith('La ficha elegida («Menor PRUEBA») tiene 25 años') and 'Aceptar: convertir el presupuesto' in cf[0],
        'Ficha completa menor de 26: un solo aviso (sustituye al «¿Convertir…?»)',cf)
    chk(J(NB7)==n0+1 and J("QT.find(q=>q.id==='qm').bookingId"),'Con «Continuar» se crea el alquiler')
    n0=J(NB7);R();J("convertQuoteToBooking('qd');0");W(500)
    chk(J("!!document.getElementById('qtConvDlg')"),'Sin fecha: sale el diálogo de datos')
    J("document.getElementById('qtConv_birthdate').value='2003-02-02';0");R(True);J("document.getElementById('qtConvOk').click();0");W(900);cf=CF()
    chk(len(cf)==1 and cf[0].startswith('El cliente tiene 24 años') and J(NB7)==n0+1 and J("QT.find(q=>q.id==='qd').bookingId"),'Fecha del diálogo menor de 26: un aviso y, con «Continuar», se crea (sin repetir la pregunta)',cf)
    chk(J("CL.find(c=>c.id==='cd').birthdate")=='2003-02-02','La fecha del diálogo se guarda en la ficha')

    print('── 8. Retención sin motivo en la devolución ──')
    J("closeSheet();openV('v7');openReturnModal('bR');0");W(500)
    J("(()=>{const g=id=>document.getElementById(id),ev=e=>e.dispatchEvent(new Event('input',{bubbles:true}));g('retKm').value='10500';ev(g('retKm'));"
      "document.querySelector('.al-fu[data-for=\"retFuel\"] button[data-v=\"Lleno (100%)\"]').click();g('retKmAmt').value='30';ev(g('retKmAmt'));"
      "const lh=document.getElementById('retLateH');if(lh){lh.value='0';_retLateAmtSync();}})();0");W(300)
    pg.fill('#retFzRsn','');W(100)
    chk(J("document.querySelector('#retFzSeg button[aria-pressed=true]').dataset.m")=='ret','Con cargos, «Retener» marcado')
    if H.CAPTURAS:J("document.getElementById('retFzRsn').scrollIntoView({block:'center'});0");W(200);pg.screenshot(path=os.path.join(H.CAPTURAS,'avisos193-retencion-hoja.png'))
    R(False);pg.locator('#SC button',has_text='Confirmar devolución').click();W(500);cf=CF()
    chk(len(cf)==1 and cf[0].startswith('No has escrito el motivo de la retención. ¿Continuar sin motivo?') and not AL(),'Aviso «No has escrito el motivo de la retención. ¿Continuar sin motivo?»',[cf,AL()])
    chk(not J(B('bR')+".returned") and J(B('bR')+".fianzaStatus||''")=='','Con «Cancelar» no se guarda la devolución ni la fianza')
    R(True);pg.locator('#SC button',has_text='Confirmar devolución').click();W(800);cf=CF()
    b=J(B('bR'))
    chk(b['returned'] and b.get('fianzaStatus')=='partial' and b.get('fianzaRetainedAmount')==30 and b.get('fianzaRetainedReason')=='','Con «Continuar» se guarda: retenido 30 € y motivo vacío (los campos de siempre)',{k:b.get(k) for k in ('returned','fianzaStatus','fianzaRetainedAmount','fianzaRetainedReason')})
    chk(len([m for m in cf if 'motivo' in m])==1,'Pregunta una sola vez (no otra al cerrar la fianza)',cf)
    J("closeSheet();showBookingById('bR');0");W(600)
    sm=N(J("(()=>{const e=document.querySelector('.al-fz .al-sm');return e?e.textContent.trim():null;})()") or '')
    chk(sm==N('Retenido '+J("fmtF(30)")),'Ficha del alquiler: «Retenido 30,00 €» sin «· » ni motivo vacío',sm)
    chk('undefined' not in J("document.body.innerText"),'Pantalla sin «undefined»')
    wa=N(J("_waTxFz("+B('bR')+",V.find(v=>v.id==='v7'))") or '')
    chk('Hemos retenido '+N(J("fmtF(30)"))+'.' in wa and 'por:' not in wa and 'undefined' not in wa,'WhatsApp «Fianza devuelta»: «Hemos retenido 30,00 €.» sin «por:»',wa[:200])
    rc=' '.join(J("__pdfText(()=>generateReceiptPDF('bR'),true)"))
    chk('Retenido:' in rc and 'Motivo' not in rc and 'undefined' not in rc and 'ERROR' not in rc,'Recibo: «Retenido: …» sin «Motivo:» ni «undefined»',re.findall(r'Retenido[^|]{0,80}',rc))
    ac=' '.join(J("__pdfText(()=>_actaPDF('bR','devolucion'),true)"))
    chk('FIANZA' in ac and 'Motivo' not in ac and 'undefined' not in ac and 'ERROR' not in ac,'Acta de devolución: fianza sin línea «Motivo:» ni «undefined»',re.findall(r'FIANZA[^|]{0,80}',ac))
    J("closeSheet();0")

    print('── 9. Retención sin motivo desde la ficha (Retenida y Retener parte) ──')
    J("window.__PR='';0");R(False);J("retainFianzaFull('bF');0");W(300)
    chk(len(CF())==1 and 'sin motivo' in CF()[0] and J(B('bF')+".fianzaStatus||''")=='','«Retenida» sin motivo: aviso; con «Cancelar» sigue pendiente',CF())
    R(True);J("retainFianzaFull('bF');0");W(300)
    chk(J(B('bF')+".fianzaStatus")=='retained' and J(B('bF')+".fianzaRetainedReason")=='' and J(B('bF')+".fianzaRetainedAmount")==200,'Con «Continuar»: retenida entera, motivo vacío')
    R(True);J("setBookingFianzaStatus('bP','partial',50,'');0");W(300)
    chk(J(B('bP')+".fianzaStatus")=='partial' and J(B('bP')+".fianzaRetainedReason")=='' and len(CF())==1,'Retener parte sin motivo: aviso y se guarda con «Continuar»')
    R();J("setBookingFianzaStatus('bQ','partial',20,'Rayón PRUEBA');0");W(300)
    chk(J(B('bQ')+".fianzaRetainedReason")=='Rayón PRUEBA' and not CF(),'Con motivo: no pregunta nada (como siempre)')
    R();J("setBookingFianzaStatus('bQ','partial',500,'x');0");W(200)
    chk(any('no superar la fianza' in a for a in AL()) and J(B('bQ')+".fianzaRetainedAmount")==20,'Importe mayor que la fianza: sigue bloqueando')
    J("closeSheet();0")
    br.close()
H.fin()
