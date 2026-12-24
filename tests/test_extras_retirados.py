# Extras retirados (Rafael, 20/12/2026): «Fuera de comunidad autónoma», «Fuera de territorio nacional», «Protección Deiros» y «Cargador universal»
# ya no se pueden elegir (alta y edición del alquiler, presupuesto, contrato). Los alquileres y presupuestos ANTIGUOS que los tienen guardados los
# siguen mostrando con su importe y total, y se pueden quitar. Textos nuevos (carnet con 2 años de antigüedad) en la cláusula 4.1 del contrato
# y en las condiciones del presupuesto PDF. Datos de PRUEBA inventados. Uso: python3 tests/test_extras_retirados.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d
RET=['exProteccionDeiros','exCargadorUniversal','exFueraComunidad','exFueraNacional']
D=H.datos()
v1=[v for v in D['vehicles'] if v['id']=='v1'][0]
OLD=[{'id':'exProteccionDeiros','label':'Protección Deiros (franquicia 350€)','amount':29.97},{'id':'exFueraNacional','label':'Fuera de territorio nacional','amount':69},
     {'id':'exCargadorUniversal','label':'Cargador universal + adaptadores','amount':8.97},{'id':'exFueraComunidad','label':'Fuera de comunidad autónoma','amount':9.99}]
EXTRA_TOT=round(sum(e['amount'] for e in OLD),2)
v1['bookings']=[{'id':'bold','startDate':d(30),'startTime':'10:00','endDate':d(33),'endTime':'10:00','platform':'sinapp','amount':90,'clientName':'Cliente Antiguo','clientDni':'00000022C','finance':[],'extras':json.loads(json.dumps(OLD)),'fianza':200}]
D['quotes']=[{'id':'qold','num':'P-OLD','vehicleId':'v1','startDate':d(40),'startTime':'10:00','endDate':d(43),'endTime':'10:00','clientName':'Cliente Antiguo','baseAmount':90,'extras':json.loads(json.dumps(OLD)),'extrasAmount':EXTRA_TOT,'totalAmount':round(90+EXTRA_TOT,2),'fianza':200,'status':'pendiente'}]
CAP="window.__AL=[];window.alert=m=>__AL.push(String(m));window.confirm=()=>true;"
N=lambda L:[H.N(t) for t in L]
with H.playwright() as p:
    br=H.launch(p);ctx,pg=H.open_app(br,data=D,extra=CAP,tag='extras');J=pg.evaluate;W=pg.wait_for_timeout
    J(H.PDFTEXT)
    # 1. Alta: no se ofrecen los 4 (y sí el resto)
    J("openV('v1');openNewRental()");W(600)
    J("""([s,e])=>{const set=(i,v)=>{const el=document.getElementById(i);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));};
      set('rSD',s);set('rST','10:00');set('rED',e);set('rET','10:00');_clPickerSelect('rClientPicker','c1');}""",[d(5),d(8)])
    J("_rwGo(2)");W(400)
    pres=J("ids=>ids.map(i=>!!document.getElementById('row_ex_'+i))",RET)
    chk(not any(pres),'Alta del alquiler: no aparecen los 4 extras retirados',pres)
    chk(J("['exConductorAdicional','exSillaBebe','exEntregaDomicilio','exSeguroLimpieza'].every(i=>!!document.getElementById('row_ex_'+i))"),'Alta: el resto de extras sigue ahí')
    W(200)
    # Captura opcional: en DEIROS_CAPTURAS si está definida; si no, en una carpeta temporal (antes era una ruta fija de otro ordenador)
    import tempfile
    out=H.CAPTURAS or tempfile.mkdtemp(prefix='deiros_extras_')
    try:
        J("document.querySelector('#SC .al-exl')?.scrollIntoView()");pg.screenshot(path=out+'/alta_extras.png')
    except Exception as e:print('captura:',e)
    J("closeSheet()");W(300)
    # 2. Presupuesto nuevo
    J("nav('quotes');openNewQuote()");W(500)
    pq=J("ids=>ids.map(i=>!!document.querySelector('._qex[data-qexid=\"'+i+'\"]'))",RET)
    chk(not any(pq),'Presupuesto nuevo: no aparecen los 4 extras retirados',pq)
    chk(J("!!document.querySelector('._qex[data-qexid=\"exSillaBebe\"]')"),'Presupuesto nuevo: el resto sigue ahí')
    J("closeSheet()");W(300)
    # 3. Alquiler antiguo: edición muestra los 4, con importe y total; se puede quitar uno
    tot0=J("_bookingClientTotal(V.find(v=>v.id==='v1').bookings.find(b=>b.id==='bold'))")
    chk(abs(tot0-(90+EXTRA_TOT))<0.005,'Alquiler antiguo: total intacto (%.2f)'%(90+EXTRA_TOT),tot0)
    J("closeSheet();openV('v1');editBooking('bold')");W(700)
    pe=J("ids=>ids.map(i=>[!!document.getElementById('row_ex_'+i),!!document.getElementById('ex_'+i)?.checked])",RET)
    chk(all(a and c for a,c in pe),'Edición del alquiler antiguo: los 4 salen marcados',pe)
    tt=H.N(J("document.getElementById('exTotalAmt').textContent"))
    chk('117,93' in tt,'…y el total de extras sigue siendo 117,93 € (29,97 + 69 + 8,97 + 9,99)',tt)
    pg.locator('#row_ex_exFueraNacional').click();W(150)
    J("submitEditBooking('bold')");W(700)
    ex=J("V.find(v=>v.id==='v1').bookings.find(b=>b.id==='bold').extras.map(e=>[e.id,e.amount])")
    chk(sorted(x[0] for x in ex)==sorted(['exProteccionDeiros','exCargadorUniversal','exFueraComunidad']) and abs(sum(x[1] for x in ex)-(EXTRA_TOT-69))<0.005,'Quitar uno de los antiguos funciona y los demás conservan su importe',ex)
    # 4. Presupuesto antiguo: los 4 salen marcados con su importe
    J("closeSheet();nav('quotes');openEditQuote('qold')");W(600)
    pq2=J("ids=>ids.map(i=>{const r=document.querySelector('._qex[data-qexid=\"'+i+'\"]');return !!r&&r.dataset.active==='1'})",RET)
    chk(all(pq2),'Presupuesto antiguo: los 4 salen marcados',pq2)
    J("closeSheet()");W(300)
    L=N(J("async()=>await __pdfText(()=>generateQuotePDF('qold'),true)"));T=' '.join(L)
    chk(not [t for t in L if 'ERROR' in t] and '117,93' in T.replace('117,93 €','117,93') and '207,93 €' in T,'PDF del presupuesto antiguo: extras y total 207,93 €',[t for t in L if '€' in t][:10])
    chk('Conductor con 26 años cumplidos y carnet de conducir en vigor con al menos 2 años de antigüedad + DNI o pasaporte.' in T,'PDF del presupuesto: texto nuevo del carnet',[t for t in L if 'Conductor con' in t])
    chk('Carnet de conducir en vigor + DNI o pasaporte obligatorio' not in T,'PDF del presupuesto: ya no queda el texto antiguo')
    # 5. Contrato: cláusula 4.1
    J("closeSheet();openV('v1');openContractForm('v1','bold')");W(700)
    J("document.getElementById('ctClNac').value='1985-02-03';_ctGo(4)");W(400)
    L=N(J("async()=>await __pdfText(()=>generateContractPDF('v1','bold'),true)"));T=' '.join(L)
    chk('Todos con 26 años cumplidos y carnet en vigor con 2 años de antigüedad.' in T,'Contrato: cláusula 4.1 con carnet de 2 años de antigüedad',[t for t in L if 'Todos' in t or '4.1' in t or 'antig' in t])
    chk('permiso válido en vigor' not in T,'Contrato: ya no queda el texto antiguo')
    J("_ctGo(3)");W(400)
    pc=J("ids=>ids.map(i=>[!!document.getElementById('row_ex_'+i),!!document.getElementById('ex_'+i)?.checked])",RET)
    chk([a for a,c in pc]==[True,True,True,False],'Formulario del contrato del alquiler antiguo: conserva los extras que siguen guardados (el quitado ya no sale)',pc)
    H.fin()
