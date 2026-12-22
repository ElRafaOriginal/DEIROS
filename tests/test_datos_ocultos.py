# Datos personales ocultos en las fichas (15/12/2026): DNI/NIE, teléfono, email, domicilio, nacimiento e IBAN de clientes y
# propietarios se ven con máscara por defecto (ficha del cliente, del propietario, del alquiler, bloque «Propietario» del coche
# en gestión, sección 02 del contrato de gestión) y en las listas (clientes, propietarios, buscador de clientes, filas de alquiler
# de Flota). El ojo (44 px) de cada ficha los muestra y los vuelve a ocultar; al salir de la ficha o de la app se ocultan solos.
# El dato real no está en la página mientras está oculto. Llamar/WhatsApp, búsquedas, formularios y la copia usan el dato real;
# no se guarda nada (ni en la nube ni en localStorage). Tema oscuro y claro. DEIROS_CAPTURAS=<carpeta> guarda 3 capturas.
# Uso: python3 tests/test_datos_ocultos.py
import os,sys,json,datetime
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
D=H.datos()
D['owners'][0].update({'iban':'ES9121000418450200051332','phone':'+34 612 345 133','address':'Avda. de España 3, 28320 Pinto'})
D['clients'][0].update({'email':'alejandro@ejemplo.es'})
REAL_C=['00000001R','600 000 002','alejandro@ejemplo.es','C/ Ejemplo 1, 28320 Pinto','14/05/1990']
_h=datetime.date.today();EDAD=str(_h.year-1990-((_h.month,_h.day)<(5,14)))+' años' # la fecha tapada muestra la edad
MASK_C=['•••••001R','••• •• 00 02','a•••@ejemplo.es','C/ •••, Pinto',EDAD]
REAL_O=['00000000T','+34 612 345 133','ana@ejemplo.es','ES9121000418450200051332']
MASK_O=['•••••000T','+34 ••• •• 51 33','a•••@ejemplo.es','ES•• •••• … 1332']
HTML="(id)=>document.getElementById(id).innerHTML"
TXT="(id)=>document.getElementById(id).innerText.replace(/\\s+/g,' ')"
def sin(h,L):return [x for x in L if x in h]
def shot(pg,n):
    if H.CAPTURAS:pg.evaluate("()=>{const m=document.getElementById('mainPage');if(m)m.scrollTop=0;}");pg.wait_for_timeout(700);pg.screenshot(path=os.path.join(H.CAPTURAS,n),full_page=False)
def eye(pg,sel):
    return pg.evaluate("""s=>{const b=document.querySelector(s);if(!b)return null;const r=b.getBoundingClientRect();return {w:r.width,h:r.height,p:b.getAttribute('aria-pressed'),l:b.getAttribute('aria-label'),c:getComputedStyle(b).color};}""",sel)

with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,data=D)
    ESTADO="()=>JSON.stringify({V,CL,OW,QT})"
    LS="()=>Object.keys(localStorage).sort().join(',')"
    pg.evaluate("()=>nav('clients')") # la lista de clientes crea las fichas de los alquileres sin ficha (_clientsMergeBookings, como siempre): antes de la foto
    e0=pg.evaluate(ESTADO);ls0=pg.evaluate(LS);ops0=pg.evaluate("()=>window.__FSOPS.length")

    # ── Máscaras ──
    m=pg.evaluate("""()=>[_sxM('dni','00000001R'),_sxM('dni','X1234809V'),_sxM('dni','x-1234809-v'),_sxM('tel','600 000 001'),_sxM('tel','+34 612 345 133'),_sxM('tel','0034612345133'),
      _sxM('tel','(+58) 412-555-1234'),_sxM('tel','12'),_sxM('email','jose@gmail.com'),_sxM('email','sinarroba'),_sxM('dir','C/ Ejemplo 1, 28320 Pinto'),_sxM('dir','Calle Mayor 5, 3ºB, Pinto'),
      _sxM('dir','Mi casa'),_sxM('iban','ES91 2100 0418 4502 0005 1332'),_sxM('fecha','14/05/1990'),_sxM('fecha','31/02/1990'),_sxM('fecha','01/01/2999'),_sxM('dni',''),_sxM('tel',null)]""")
    chk(m==['•••••001R','X••••809V','X••••809V','••• •• 00 01','+34 ••• •• 51 33','+34 ••• •• 51 33','+•• ••• •• 12 34','•••','j•••@gmail.com','s•••','C/ •••, Pinto','Calle •••, Pinto','•••','ES•• •••• … 1332',EDAD,'••/••/••••','••/••/••••','',''],'Máscaras de DNI/NIE, teléfono, email, domicilio, IBAN y fecha',m)

    # ── Ficha del cliente ──
    pg.evaluate("()=>{nav('clients');_clientDetail='c1';renderClientDetail(document.getElementById('PC'));}")
    h=pg.evaluate(HTML,'PC');t=pg.evaluate(TXT,'PC')
    chk(not sin(h,REAL_C),'Ficha del cliente: ningún dato real en la página mientras está oculto',sin(h,REAL_C))
    chk(all(x in t for x in MASK_C),'Ficha del cliente: DNI, teléfono, email, domicilio y nacimiento con máscara',t[:300])
    chk('tel:+34600000002' in h,'Ficha del cliente: «Llamar» usa el teléfono real')
    chk('Caduca' in t or 'Carnet caduca' in t,'Ficha del cliente: «Carnet caduca» sigue a la vista')
    e=eye(pg,'#PC .sx-eye')
    chk(e and e['w']>=44 and e['h']>=44 and e['p']=='false' and e['l']=='Mostrar datos personales','Ficha del cliente: ojo de 44 px, oculto por defecto',e)
    shot(pg,'01_cliente_oculto.png')
    pg.click('#PC .sx-eye');t=pg.evaluate(TXT,'PC');e=eye(pg,'#PC .sx-eye')
    chk(all(x in t for x in REAL_C) and not sin(t,MASK_C),'Ficha del cliente: el ojo muestra los datos reales',t[:300])
    chk(e['p']=='true' and e['l']=='Ocultar datos personales','Ficha del cliente: ojo pulsado (aria-pressed y etiqueta)',e)
    chk(e['c']=='rgb(247, 245, 235)','Ficha del cliente: ojo en tinta (lino) mientras se ven',e['c'])
    shot(pg,'02_cliente_visible.png')
    pg.click('#PC .sx-eye');h=pg.evaluate(HTML,'PC')
    chk(not sin(h,REAL_C) and all(x in pg.evaluate(TXT,'PC') for x in MASK_C),'Ficha del cliente: otra vez el ojo → oculto')
    # salir y volver a la ficha
    pg.click('#PC .sx-eye');pg.evaluate("()=>{_clientDetail=null;renderClients(document.getElementById('PC'));_clientDetail='c1';renderClientDetail(document.getElementById('PC'));}")
    chk(not sin(pg.evaluate(HTML,'PC'),REAL_C),'Ficha del cliente: al salir y volver, oculta otra vez')
    # salir de la app (visibilitychange)
    pg.click('#PC .sx-eye')
    pg.evaluate("()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));delete document.visibilityState;}")
    chk(not sin(pg.evaluate(HTML,'PC'),REAL_C) and eye(pg,'#PC .sx-eye')['p']=='false','Ficha del cliente: al salir de la app, oculta otra vez')
    # formulario de edición con el dato real
    pg.evaluate("()=>openEditClient('c1')")
    f=pg.evaluate("()=>['eclDni','eclPhone','eclEmail','eclAddress'].map(i=>document.getElementById(i).value)")
    chk(f==['00000001R','600 000 002','alejandro@ejemplo.es','C/ Ejemplo 1, 28320 Pinto'],'Editar cliente: el formulario lleva los datos reales',f)
    pg.evaluate("()=>closeSheet()")

    # ── Lista de clientes y buscador ──
    for modo in ('extended','compact','grid'):
        pg.evaluate("m=>{_searchClients='';nav('clients');_clientsMode=m;renderClientsBody();}",modo)
        h=pg.evaluate(HTML,'PC')
        chk(not sin(h,['00000001R','00000002W','600 000 001','600 000 002']) and '•••••001R' in h,'Lista de clientes (%s): DNI y teléfono con máscara'%modo,sin(h,['00000001R','600 000 001']))
    pg.evaluate("()=>{_clientsMode='extended';_searchClients='00000001';renderClientsBody();}")
    t=pg.evaluate(TXT,'PC')
    chk('Alejandro' in t and 'María' not in t,'Buscar por el DNI real sigue funcionando')
    pg.evaluate("()=>{_searchClients='600 000 001';renderClientsBody();}")
    chk('María' in pg.evaluate(TXT,'PC'),'Buscar por el teléfono real sigue funcionando')
    pg.evaluate("()=>{_searchClients='';openNewQuote();const i=document.getElementById('qClient');i.value='a';_clPickerFilter('qClient');}")
    h=pg.evaluate("()=>document.getElementById('qClient_list').innerHTML")
    chk(not sin(h,['00000001R','600 000 002','00000003A']) and '•••••001R' in h,'Buscador de clientes: DNI y teléfono con máscara en la lista',h[:200])
    pg.evaluate("()=>{const i=document.getElementById('qClient');i.value='00000003';_clPickerFilter('qClient');}")
    chk('Marta Ruiz' in pg.evaluate("()=>document.getElementById('qClient_list').innerText"),'Buscador de clientes: busca por el DNI real')
    pg.evaluate("()=>closeSheet()")

    # ── Ficha del alquiler ──
    pg.evaluate("()=>{openV('v3');showBookingById('b3');}");pg.wait_for_timeout(300)
    h=pg.evaluate(HTML,'SC');t=pg.evaluate(TXT,'SC')
    chk(not sin(h,['00000001R','600 000 002']) and '••• •• 00 02' in t and '•••••001R' in t,'Ficha del alquiler: teléfono y DNI con máscara',t[:200])
    chk('tel:+34600000002' in h,'Ficha del alquiler: «Llamar» usa el teléfono real')
    e=eye(pg,'#SC .sx-eye');chk(e and e['w']>=44 and e['h']>=44 and e['p']=='false','Ficha del alquiler: ojo de 44 px',e)
    pg.click('#SC .sx-eye');t=pg.evaluate(TXT,'SC')
    chk('600 000 002' in t and '00000001R' in t,'Ficha del alquiler: el ojo los muestra')
    pg.evaluate("()=>{closeSheet();showBookingById('b3');}");pg.wait_for_timeout(300)
    chk(not sin(pg.evaluate(HTML,'SC'),['00000001R','600 000 002']),'Ficha del alquiler: al cerrarla y abrirla, oculta otra vez')
    pg.evaluate("()=>closeSheet()")
    # Flota: filas de alquiler del calendario del coche
    pg.evaluate("()=>{AV=null;openV('v2');}");pg.wait_for_timeout(300)
    h=pg.evaluate(HTML,'PC')
    chk('600 000 001' not in h,'Coche: filas de alquiler sin el teléfono real',h.count('600 000 001'))
    chk('••• •• 00 01' in h,'Coche: fila de alquiler con el teléfono enmascarado')

    # ── Coche en gestión: bloque Propietario (pestaña Info) ──
    pg.evaluate("()=>switchTab('info')");pg.wait_for_timeout(200)
    t=pg.evaluate(TXT,'PC');h=pg.evaluate(HTML,'PC')
    chk(not sin(h,['+34 612 345 133','ana@ejemplo.es']) and '+34 ••• •• 51 33' in t and 'a•••@ejemplo.es' in t,'Coche en gestión: teléfono y email del propietario con máscara',t[t.find('Propietario'):][:160])
    pg.click('#PC .fl-sec .sx-eye');t=pg.evaluate(TXT,'PC')
    chk('+34 612 345 133' in t and 'ana@ejemplo.es' in t,'Coche en gestión: el ojo los muestra')
    pg.evaluate("()=>switchTab('calendar')");chk(not sin(pg.evaluate(HTML,'PC'),['+34 612 345 133']),'Coche en gestión: al cambiar de pestaña, oculto otra vez')
    pg.evaluate("()=>{AV=null;nav('owners');}")

    # ── Propietarios: listas y ficha ──
    for modo in ('extended','compact','grid'):
        pg.evaluate("m=>{_vOwnersMode=m;renderOwnersBody();}",modo)
        h=pg.evaluate(HTML,'PC')
        chk(not sin(h,REAL_O) and '•••••000T' in h,'Lista de propietarios (%s): datos con máscara'%modo,sin(h,REAL_O))
    pg.evaluate("()=>{_vOwnersMode='extended';_searchOwners='00000000';renderOwnersBody();}")
    chk('Ana Propietaria' in pg.evaluate(TXT,'PC'),'Propietarios: buscar por el DNI real sigue funcionando')
    pg.evaluate("()=>{_searchOwners='';openOwnerProfile('o1');}")
    h=pg.evaluate(HTML,'PC');t=pg.evaluate(TXT,'PC')
    chk(not sin(h,REAL_O),'Ficha del propietario: ningún dato real en la página (tampoco el IBAN)',sin(h,REAL_O))
    chk(all(x in t for x in MASK_O),'Ficha del propietario: DNI, teléfono, email e IBAN con máscara',t[:300])
    chk('ibanDisplay' not in h and 'ow-eye' not in h,'Ficha del propietario: sin el ojo antiguo del IBAN')
    chk('tel:+34612345133' in h,'Ficha del propietario: «Llamar» usa el teléfono real')
    e=eye(pg,'#PC .sx-eye');chk(e and e['w']>=44 and e['h']>=44 and e['p']=='false','Ficha del propietario: ojo de 44 px',e)
    shot(pg,'03_propietario_oculto.png')
    pg.click('#PC .sx-eye');t=pg.evaluate(TXT,'PC')
    chk(all(x in t for x in REAL_O),'Ficha del propietario: el ojo muestra los datos reales',t[:300])
    pg.evaluate("()=>nav('owners')");pg.evaluate("()=>openOwnerProfile('o1')")
    chk(not sin(pg.evaluate(HTML,'PC'),REAL_O),'Ficha del propietario: al salir y volver, oculta otra vez')
    pg.evaluate("()=>editOwner('o1')")
    f=pg.evaluate("()=>['owDNI','owP','owE','owIBAN'].map(i=>document.getElementById(i).value)")
    chk(f==REAL_O,'Editar propietario: el formulario lleva los datos reales',f)
    pg.evaluate("()=>closeSheet()")
    # Contrato de gestión, sección 02
    pg.evaluate("()=>openMgmtContractForm('o1')");pg.wait_for_timeout(200)
    h=pg.evaluate(HTML,'SC');t=pg.evaluate(TXT,'SC')
    chk(not sin(h,['00000000T','+34 612 345 133','ES9121000418450200051332']) and '•••••000T' in t and 'ES•• •••• … 1332' in t,'Contrato de gestión: DNI, teléfono e IBAN del propietario con máscara')
    pg.click('#SC .sx-eye');t=pg.evaluate(TXT,'SC')
    chk('00000000T' in t and 'ES9121000418450200051332' in t,'Contrato de gestión: el ojo los muestra')
    chk(pg.evaluate("()=>document.getElementById('mgOwnerDir').value")=='Avda. de España 3, 28320 Pinto','Contrato de gestión: el domicilio (campo del formulario) sigue con el dato real')
    pg.evaluate("()=>closeSheet()")

    # ── Datos y copia sin cambios ──
    chk(pg.evaluate(ESTADO)==e0,'Mostrar y ocultar no cambia ningún dato (V, CL, OW, QT)')
    nuevas=[k for k in pg.evaluate(LS).split(',') if k not in ls0.split(',')]
    chk(not [k for k in nuevas if __import__('re').search(r'sx|ocult|sens|priv|mask',k,2)] and pg.evaluate("()=>sessionStorage.length")==0,'No se guarda nada del ojo en localStorage ni sessionStorage',nuevas)
    chk(pg.evaluate("()=>window.__FSOPS.length")==ops0,'No se escribe nada en la nube')
    bo=pg.evaluate("()=>{const b=_backupObject();return JSON.stringify([b.clients,b.owners]);}")
    chk('00000001R' in bo and 'ES9121000418450200051332' in bo and '•' not in bo,'Copia v4: con los datos reales, sin máscaras')
    ctx.close()

    # ── Preferencia «claro» guardada: se ignora (un solo tema) ──
    ctx,pg=H.open_app(br,data=D,theme='light')
    pg.evaluate("()=>{nav('clients');_clientDetail='c1';renderClientDetail(document.getElementById('PC'));}")
    chk(not sin(pg.evaluate(HTML,'PC'),REAL_C),'Preferencia «claro»: ficha del cliente oculta')
    pg.click('#PC .sx-eye');e=eye(pg,'#PC .sx-eye')
    chk(e['c']=='rgb(247, 245, 235)','Preferencia «claro»: se ignora; el ojo, igual que siempre (tinta lino) mientras se ven',e['c'])
    ctx.close();br.close()
H.fin()
