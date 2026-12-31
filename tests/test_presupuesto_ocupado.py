# Presupuesto con un coche ocupado (Rafael, 17/12/2026): a veces compensa cancelar una reserva de Amovens o Getaround para dar el
# coche a un cliente por fuera. Guardar el presupuesto ya no se bloquea: el formulario (paso 1) y la ficha avisan con las fechas,
# la plataforma y el cliente de la reserva que choca («tendrás que cancelar esa reserva»); un día en mantenimiento o bloqueado, su
# propio aviso. Convertir en alquiler sigue sin crear un solape (como el alta y la edición de alquileres): explica qué hacer y
# ofrece abrir esa reserva para cancelarla; cancelada, se convierte. Coche libre: todo como siempre. Sin campos nuevos.
# Uso: python3 tests/test_presupuesto_ocupado.py
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk;d=H.d
MAIN="users/demo/data/main"
NW="window.__FSOPS.filter(p=>p==='%s').length"%MAIN
CLOUD="JSON.parse(JSON.stringify(window.__FS['%s']))"%MAIN
NB="V.reduce((s,v)=>s+(v.bookings||[]).length,0)"
CAP=H.CAPTURAS
def Q(i):return "QT.find(q=>q.id==='%s')"%i
with H.playwright() as p:
    br=H.launch(p)
    D=H.datos()
    ctx,pg=H.open_app(br,data=D,extra="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.__CF=[];window.__CFR=true;window.confirm=m=>{window.__CF.push(String(m));return window.__CFR};",wait=2500)
    J=lambda js,a=None:pg.evaluate(js,a);W=lambda ms=400:pg.wait_for_timeout(ms)
    def form(veh,s,e,cl='c1'):
        J("closeSheet();nav('quotes');openNewQuote()");W(300)
        J("([v,s,e,c])=>{const g=id=>document.getElementById(id);g('qVehicle').value=v;g('qStart').value=s;g('qEnd').value=e;g('qStartT').value='10:00';g('qEndT').value='10:00';if(c)_clPickerSelect('qClient',c);_loadQuoteExtrasUpdate();}",[veh,d(s),d(e),cl]);W(200)
    def warn():return J("(()=>{const e=document.getElementById('qVehWarn');return e&&!e.hidden?e.innerText:''})()")
    def guardar():
        J("window.__NQ=new Set(QT.map(q=>q.id));window.__AL=[]");J("_qwGo(2)");J("_qwGo(3)");W(200);J("_saveQuote()");W(900)
        return J("(QT.find(q=>!window.__NQ.has(q.id))||{}).id||''")
    def ficha(i):
        J("closeSheet();nav('quotes');_quoteEditId='%s';showQuoteDetail(document.getElementById('PC'))"%i);W(300)
        return J("document.getElementById('PC').innerText")
    f6,f9=J("fmtDMY('%s')"%d(6)),J("fmtDMY('%s')"%d(9))
    print('── 1. Formulario: coche reservado en Amovens ──')
    form('v1',7,8);t=warn()
    chk(('Ocupado del %s 09:30 al %s 19:00 en Amovens (Lucía Herrera Gómez).'%(f6,f9)) in t,'Paso 1: «Ocupado del … al … en Amovens (cliente)», con las fechas y horas de esa reserva',t)
    chk('Puedes hacer el presupuesto; para convertirlo en alquiler se cancelará esa reserva y se apuntará la penalización de Amovens.' in t,'…«Puedes hacer el presupuesto; … se cancelará esa reserva y se apuntará la penalización de Amovens» (PR 2)',t)
    chk(J("getComputedStyle(document.getElementById('qVehWarn')).display")=='flex' and J("!!document.querySelector('#qVehWarn svg.ico')"),'…en una caja con icono (no solo color)')
    if CAP:pg.screenshot(path=os.path.join(CAP,'1-formulario-ocupado-oscuro.png'))
    J("document.getElementById('qVehicle').value='v4';_loadQuoteExtrasUpdate()");W(100)
    chk(warn()=='','Otro coche libre esas fechas: sin aviso')
    J("document.getElementById('qVehicle').value='v1';document.getElementById('qStart').value='%s';document.getElementById('qEnd').value='%s';_calcQuoteTotal()"%(d(30),d(32)));W(100)
    chk(warn()=='','El mismo coche en otras fechas: el aviso desaparece')
    J("document.getElementById('qStart').value='%s';document.getElementById('qEnd').value='%s';_calcQuoteTotal()"%(d(9),d(10)));W(100)
    chk('Amovens' in warn(),'Recoger el día que acaba la reserva, antes de su hora (10:00 < 19:00): aviso')
    J("document.getElementById('qStartT').value='20:00';_calcQuoteTotal()");W(100)
    chk(warn()=='','…y a las 20:00, ya libre: sin aviso (mismo criterio por horas que convertir)')
    J("document.getElementById('qStart').value='%s';document.getElementById('qEnd').value='%s';document.getElementById('qStartT').value='10:00';_calcQuoteTotal()"%(d(7),d(8)));W(100)
    w0=J(NW);qa=guardar()
    chk(qa and not J("window.__AL") and J(Q(qa)+".vehicleId")=='v1','Guardar con el coche ocupado: se guarda sin alerta (antes «El presupuesto no se ha guardado»)',[qa,J("window.__AL")])
    chk(J(NW)==w0+1,'…con un guardado en la nube',J(NW)-w0)
    print('── 2. Ficha del presupuesto ──')
    t=ficha(qa)
    chk('Ocupado del' in t and 'Amovens (Lucía Herrera Gómez)' in t and 'Para convertirlo en alquiler se cancelará esa reserva y se apuntará la penalización de Amovens.' in t,'Ficha: el mismo aviso',t[:400])
    if CAP:pg.screenshot(path=os.path.join(CAP,'2-ficha-ocupado-oscuro.png'))
    J("openEditQuote('%s')"%qa);W(400)
    chk('Amovens' in warn(),'Editar: el aviso sale al abrir el formulario')
    J("_saveQuote()");W(800);chk(not J("window.__AL"),'…y guardar sin cambios no da alerta')
    print('── 3. Convertir mientras sigue ocupado (reserva Sin app: no se cancela sola; Amovens, en test_presupuesto_amovens) ──')
    J("V.find(v=>v.id==='v1').bookings.find(b=>b.id==='b1').platform='sinapp'")
    n0=J(NB);w0=J(NW);J("window.__CF=[];window.__CFR=false;window.__AL=[]");ficha(qa)
    pg.locator('#PC .qt-acts button:has-text("Convertir en alquiler")').click();W(600)
    cf=J("window.__CF")
    chk(len(cf)==1 and cf[0].startswith('No se ha creado el alquiler.\nFord Focus: Ocupado del') and 'Sin app (Lucía Herrera Gómez)' in cf[0] and 'Para convertirlo, cancela antes esa reserva.' in cf[0],'Convertir: «No se ha creado el alquiler», qué choca y qué hacer',cf)
    chk('Aceptar: abrir esa reserva' in cf[0],'…y ofrece abrir esa reserva',cf)
    chk(J(NB)==n0 and J(NW)==w0 and J(Q(qa)+".status")=='pendiente','«Cancelar»: no crea nada, no guarda y sigue en el presupuesto',[J(NB)-n0,J(NW)-w0])
    J("window.__CF=[];window.__CFR=true");J("convertQuoteToBooking('%s')"%qa);W(1000)
    chk(J("AV")=='v1' and J("CV")=='vehicles' and J(NB)==n0,'«Aceptar»: abre el Ford Focus sin crear nada',[J("AV"),J("CV")])
    chk('Lucía Herrera Gómez' in J("document.getElementById('SC').innerText"),'…con la reserva abierta para cancelarla')
    J("window.__AL=[]");J("_convertQuoteToBookingDo('%s')"%qa);W(400)
    chk(J(NB)==n0 and J("window.__AL") and J("window.__AL")[0].startswith('No se ha creado el alquiler.'),'Segunda comprobación (tras el diálogo de datos): tampoco crea el solape',J("window.__AL"))
    print('── 4. Getaround, mantenimiento y rechazado ──')
    J("V.find(v=>v.id==='v1').bookings.find(b=>b.id==='b1').platform='amovens'")
    form('v3',21,22);chk('en Getaround (Jorge P.)' in warn(),'Reserva de Getaround: «en Getaround (cliente)»',warn())
    form('v5',15,16);t=warn()
    chk(('El %s está en mantenimiento.'%J("fmtDMY('%s')"%d(15))) in t and 'tendrás que quitar ese día del calendario del coche' in t,'Día en mantenimiento: su aviso, sin bloquear',t)
    qm=guardar();chk(qm and not J("window.__AL"),'…y se guarda')
    J("window.__AL=[];window.__CF=[]");J("convertQuoteToBooking('%s')"%qm);W(300)
    chk(J("window.__AL") and 'quita antes ese día del calendario del coche' in J("window.__AL")[0] and not J("window.__CF"),'Convertir con mantenimiento: solo el aviso (no hay reserva que abrir)',[J("window.__AL"),J("window.__CF")])
    J(Q(qm)+".status='rechazado'");chk('mantenimiento' not in ficha(qm),'Rechazado: la ficha no avisa')
    print('── 5. Cancelar la reserva de Amovens deja convertir ──')
    J("V.find(v=>v.id==='v1').bookings.find(b=>b.id==='b1').cancelled=true");n0=J(NB)
    chk('Ocupado' not in ficha(qa),'Ficha: el aviso desaparece al cancelar la reserva')
    J("window.__AL=[];window.__CF=[]");J("convertQuoteToBooking('%s')"%qa);W(1200)
    chk(J(NB)==n0+1 and J(Q(qa)+".status")=='convertido' and not J("window.__AL"),'Convertir ya crea el alquiler en el Ford Focus',[J(NB)-n0,J("window.__AL")])
    chk(J("window.__CF")==['¿Convertir este presupuesto en un alquiler?\nSe creará el alquiler con los datos del presupuesto.'],'…con el «¿Convertir…?» de siempre',J("window.__CF"))
    chk('Ocupado' not in ficha(qa),'Convertido: la ficha no avisa (su propio alquiler no choca)')
    print('── 6. Coche libre: como siempre ──')
    form('v4',40,42);t=warn();qn=guardar();n0=J(NB);J("window.__CF=[]");J("convertQuoteToBooking('%s')"%qn);W(1200)
    chk(t=='' and J(NB)==n0+1 and len(J("window.__CF"))==1,'Sin aviso, se guarda y se convierte igual que antes',[t,J(NB)-n0])
    if CAP: # captura en tema claro (otro contexto con tema claro)
        c2,p2=H.open_app(br,data=H.datos(),theme='light',wait=2500)
        p2.evaluate("([s,e])=>{closeSheet();nav('quotes');openNewQuote();setTimeout(()=>{const g=id=>document.getElementById(id);g('qVehicle').value='v1';g('qStart').value=s;g('qEnd').value=e;g('qStartT').value='10:00';g('qEndT').value='10:00';_loadQuoteExtrasUpdate();},150)}",[d(7),d(8)]);p2.wait_for_timeout(700)
        p2.screenshot(path=os.path.join(CAP,'3-formulario-ocupado-claro.png'));c2.close()
    print('── 7. Sin campos nuevos ──')
    cl=J(CLOUD);known=set().union(*[set(x.keys()) for x in D['quotes']])|{'bookingId','kmIncTotal','customRate','basePriceBreakdown','extrasAmount','dailyRate','totalAmount','notes','endTime','startTime','kmV','adV'} # PR 21: kmV opcional (reglas nuevas de km); PR 24: adV opcional (escala inversa del conductor adicional)
    chk(not sorted(set().union(*[set(x.keys()) for x in cl['quotes']])-known),'Presupuestos en la nube: ningún campo nuevo')
    chk(J("_validateBackup(_backupObject())") in (None,''),'Copia v4 válida')
    H.fin()
