# Direcciones con sugerencias (20/12/2026): al escribir en un campo de dirección (data-adr="dom" domicilios, "lug" lugares de
# entrega y devolución) salen sugerencias de CartoCiudad (SIMULADO aquí: nada sale a internet) y, al elegir, el texto queda con el
# formato único «Calle Mayor, 12, 2º B, 28320 Pinto, Madrid». Sin campos nuevos (la dirección sigue siendo texto). Comprueba:
# formato y mayúsculas, espera de 300 ms (una sola petición), filas de 44 px o más, calle sin número → «Nº» y «Piso / puerta» y
# código postal del portal (find), lugares ya usados (sin anonimizados), sin conexión (mensaje, sin peticiones, se guarda lo
# escrito), Photon de reserva si CartoCiudad falla, HTML escapado, todos los campos marcados, CSP y municipio del lugar de
# devolución para el precio del combustible. Capturas (DEIROS_CAPTURAS): sugerencias y Nº / Piso, en oscuro.
# Uso: python3 tests/test_direcciones.py
import sys,os,json,urllib.parse
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
SRC=open(H.INDEX,encoding='utf-8',newline='').read()
_jsdir=os.path.join(os.path.dirname(H.INDEX),'js')  # PR 4: las fotos (y con ellas id="fxPlace") están en js/fotos.js
for _f in sorted(os.listdir(_jsdir)) if os.path.isdir(_jsdir) else []:
    if _f.endswith('.js'): SRC+='\n'+open(os.path.join(_jsdir,_f),encoding='utf-8',newline='').read()
CC='https://www.cartociudad.es/geocoder/api/geocoder/'
PH='https://photon.komoot.io/api/'
P_MAYOR=[{'id':'280115000123','type':'portal','tip_via':'CALLE','address':'MAYOR','portalNumber':12,'extension':None,'muni':'Pinto','province':'Madrid','postalCode':'28320','poblacion':'Pinto','lat':40.24,'lng':-3.69,'countryCode':'011'},
         {'id':'280795000456','type':'portal','tip_via':'CALLE','address':'MAYOR','portalNumber':12,'muni':'Madrid','province':'Madrid','postalCode':'28013','poblacion':'Madrid'}]
XSS={'id':'2801150000999','type':'portal','tip_via':'AVENIDA','address':'DE LA <b>PAZ</b> <img src=x onerror=window.__XSS=1>','portalNumber':3,'muni':'Pinto','province':'Madrid','postalCode':'28320'}
P_REAL=[{'id':'2801150000777','type':'callejero','tip_via':'CALLE','address':'REAL','portalNumber':0,'muni':'Pinto','province':'Madrid','postalCode':'28320'},
        {'id':'28115','type':'municipio','address':'Pinto','muni':'Pinto','province':'Madrid','postalCode':''}]
FIND={'id':'2801150000777','type':'portal','tip_via':'CALLE','address':'REAL','portalNumber':5,'muni':'Pinto','province':'Madrid','postalCode':'28321','state':1}
PHOTON={'type':'FeatureCollection','features':[{'type':'Feature','properties':{'osm_key':'place','type':'house','housenumber':'7','street':'Calle de la Sierra','postcode':'28320','city':'Pinto','state':'Comunidad de Madrid','countrycode':'ES'}},
        {'type':'Feature','properties':{'type':'house','housenumber':'1','street':'Rue X','postcode':'75001','city':'Paris','countrycode':'FR'}}]}
REQ=[];MODO={'cc':'ok'}
CORS={'Access-Control-Allow-Origin':'*'}
def mock(r):
    u=r.request.url;REQ.append(u)
    q=urllib.parse.parse_qs(urllib.parse.urlsplit(u).query)
    if u.startswith(CC):
        if MODO['cc']=='caido':return r.abort()
        if '/find' in u:return r.fulfill(body=json.dumps(FIND),content_type='application/json',headers=CORS)
        t=(q.get('q') or [''])[0].lower()
        res=P_MAYOR if 'mayor' in t else P_REAL if 'real' in t else []
        return r.fulfill(body=json.dumps(res),content_type='application/json',headers=CORS)
    if u.startswith(PH):return r.fulfill(body=json.dumps(PHOTON),content_type='application/json',headers=CORS)
    return r.fallback()
SETUP=r"""(()=>{const G=id=>V.find(v=>v.id===id),hoy=todayStr();
const bk=(id,x)=>Object.assign({id,startDate:addDays(hoy,-30),startTime:'10:00',endDate:addDays(hoy,-28),endTime:'10:00',platform:'sinapp',amount:90,clientName:'Lugar '+id,finance:[],fianza:0,returned:true},x);
G('v2').bookings.push(bk('dA',{deliveryPlace:'Estación de Pinto',returnPlace:'Estación de Pinto'}),bk('dB',{deliveryPlace:'Estación de Pinto',returnPlace:'Aeropuerto T4'}),bk('dC',{deliveryPlace:'Lugar anonimizado',returnPlace:'Lugar anonimizado'}));
window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};return true;})()"""
LIST="()=>{const b=document.querySelector('.adr-l');if(!b)return null;return {o:[...b.querySelectorAll('.adr-o')].map(e=>[e.querySelector('b').textContent,(e.querySelector('small')||{}).textContent||'',Math.round(e.getBoundingClientRect().height)]),m:(b.querySelector('.adr-m')||{}).textContent||'',a:(b.querySelector('.adr-a')||{}).textContent||'',img:b.querySelectorAll('img').length,num:!!document.getElementById('adrNum'),piso:!!document.getElementById('adrPiso'),under:b._inp&&b._inp.id,full:Math.round(b.getBoundingClientRect().width)}}"
def cc_req():return [u for u in REQ if u.startswith(CC+'candidates')]
with H.playwright() as p:
    br=H.launch(p)
    ctx,pg=H.open_app(br,device_scale_factor=2,has_touch=True,is_mobile=True)
    ctx.route('https://www.cartociudad.es/**',mock);ctx.route('https://photon.komoot.io/**',mock)
    J=pg.evaluate;W=pg.wait_for_timeout
    J(SETUP)
    # ── 1. Formato único y lectura de CartoCiudad ──
    chk(J("_adrFmt({via:'Calle',nom:'Mayor',num:'12',piso:'2º B',cp:'28320',muni:'Pinto',prov:'Madrid'})")=='Calle Mayor, 12, 2º B, 28320 Pinto, Madrid','Formato: «Calle Mayor, 12, 2º B, 28320 Pinto, Madrid»')
    chk(J("_adrFmt({via:'Calle',nom:'Mayor',num:'12',cp:'28013',muni:'Madrid',prov:'Madrid'})")=='Calle Mayor, 12, 28013 Madrid','Sin provincia si es el mismo municipio («28013 Madrid»)')
    chk(J("_adrFmt({nom:'',muni:'Pinto',prov:'Madrid'})")=='Pinto, Madrid','Solo municipio: «Pinto, Madrid»')
    chk(J("[_adrTit('CALLE DE LA PAZ'),_adrTit('PLAZA DE CARLOS III'),_adrTit('san martín de la vega'),_adrTit('PASEO DEL PRADO-ATOCHA')]")==['Calle de la Paz','Plaza de Carlos III','San Martín de la Vega','Paseo del Prado-Atocha'],'Mayúsculas: «Calle de la Paz», «Carlos III», «San Martín de la Vega»')
    chk(J("_adrFmt(_adrFromCC(%s))"%json.dumps(P_MAYOR[0]))=='Calle Mayor, 12, 28320 Pinto, Madrid','CartoCiudad (portal) → «Calle Mayor, 12, 28320 Pinto, Madrid»')
    chk(J("_adrFmt(_adrFromCC({type:'portal',tip_via:'TRAVESIA',address:'DEL SOL',portalNumber:4,extension:'b',muni:'Getafe',province:'Madrid',postalCode:'28901'}))")=='Travesía del Sol, 4 B, 28901 Getafe, Madrid','Tipo de vía con tilde (Travesía) y extensión del número (4 B)')
    # ── 2. Alta de alquiler: lugar de entrega con sugerencias ──
    J("openV('v5');openNewRental()");W(400)
    pg.locator('#rDelP').click();W(150)
    L=J(LIST)
    chk(L and [o[0] for o in L['o']]==['Estación de Pinto','Aeropuerto T4'] and all(o[1]=='Usado en otros alquileres' for o in L['o']),'Lugar vacío: salen los lugares ya usados (más usado primero, sin «Lugar anonimizado»)',L)
    REQ.clear()
    pg.locator('#rDelP').press_sequentially('calle mayor 12 pinto',delay=25);W(900);L=J(LIST)
    chk(len(cc_req())==1 and 'q=calle%20mayor%2012%20pinto' in cc_req()[0],'Espera de 300 ms: una sola petición a CartoCiudad con todo lo escrito',cc_req())
    chk(L and L['full']>=300,'En la fila «Lugar de entrega · Lugar de devolución», la lista va debajo de la fila, a todo el ancho',L and L['full'])
    chk(L and L['under']=='rDelP' and [o[0] for o in L['o']][:2]==['Calle Mayor, 12','Calle Mayor, 12'] and L['o'][0][1]=='28320 Pinto, Madrid' and L['o'][1][1]=='28013 Madrid','Sugerencias bajo el campo: calle y número, y debajo «CP municipio, provincia»',L)
    chk(L and all(o[2]>=44 for o in L['o']),'Cada sugerencia mide 44 px o más',[o[2] for o in L['o']] if L else L)
    chk(L and 'CartoCiudad' in L['a'] and 'CC BY 4.0' in L['a'],'Atribución de CartoCiudad (CC BY 4.0)',L)
    if H.CAPTURAS:pg.screenshot(path=os.path.join(H.CAPTURAS,'direcciones-1-sugerencias.png'))
    pg.locator('.adr-o',has_text='28320 Pinto').first.tap();W(200)
    x=J("(()=>{const i=document.getElementById('rRetP');_adrInp=i;_adrShow(i,[],{src:'cc',items:[_adrFromCC(%s)]},'');const b=document.querySelector('.adr-l');const r=[b.querySelectorAll('img').length,b.querySelector('.adr-o b').textContent];_adrClose();return r;})()"%json.dumps(XSS))
    chk(x[0]==0 and '<b>' in x[1] and '<img' in x[1] and not J("!!window.__XSS"),'Texto del servicio escapado (sin etiquetas ni imágenes)',x)
    v=J("[document.getElementById('rDelP').value,document.getElementById('rRetP').value,!!document.querySelector('.adr-l')]")
    chk(v==['Calle Mayor, 12, 28320 Pinto, Madrid','Calle Mayor, 12, 28320 Pinto, Madrid',False],'Elegir: el lugar queda con el formato, la devolución lo sigue y la lista se cierra (lugar con número: sin piso)',v)
    J("closeSheet()");W(300)
    # ── 3. Nuevo cliente: domicilio, calle sin número → Nº y Piso / puerta, CP del portal ──
    J("nav('clients');openAddClient()");W(400)
    J("_clMoreToggle('ncl')");W(100)
    REQ.clear();pg.locator('#nclAddr').press_sequentially('calle real',delay=25);W(900)
    L=J(LIST)
    chk(L and L['o'][0][0]=='Calle Real' and 'elige y escribe el número' in L['o'][0][1] and L['o'][1][0]=='Pinto, Madrid','Calle sin número: «elige y escribe el número»; el municipio sale aparte',L)
    pg.locator('.adr-o').first.tap();W(200)
    L=J(LIST);a=J("document.activeElement&&document.activeElement.id")
    chk(L and L['num'] and L['piso'] and a=='adrNum' and J("document.getElementById('nclAddr').value")=='Calle Real, 28320 Pinto, Madrid','Al elegir la calle: «Nº» (con el foco) y «Piso / puerta» debajo',[L,a])
    chk(J("document.getElementById('adrNum').inputMode")=='numeric' and J("Math.round(document.getElementById('adrNum').getBoundingClientRect().height)")>=44 and J("Math.round(document.querySelector('.adr-ok').getBoundingClientRect().height)")>=44,'Nº con teclado numérico; campos y «Listo» de 44 px')
    pg.locator('#adrNum').press_sequentially('5',delay=25);pg.locator('#adrPiso').click();pg.locator('#adrPiso').press_sequentially('3º A',delay=25);W(100)
    chk(J("document.getElementById('nclAddr').value")=='Calle Real, 5, 3º A, 28320 Pinto, Madrid','El domicilio se completa mientras se escribe el número y el piso')
    if H.CAPTURAS:pg.screenshot(path=os.path.join(H.CAPTURAS,'direcciones-2-numero-piso.png'))
    pg.locator('.adr-ok').tap();W(500)
    chk(J("document.getElementById('nclAddr').value")=='Calle Real, 5, 3º A, 28321 Pinto, Madrid' and any('/find?' in u and 'portal=5' in u for u in REQ),'«Listo»: código postal del portal (28321) con find de CartoCiudad',[J("document.getElementById('nclAddr').value"),[u for u in REQ if '/find' in u]])
    J("document.getElementById('clN').value='Prueba Direccion';submitAddClient()")
    W(300)
    cl=J("(CL.find(c=>c.name==='Prueba Direccion')||{})")
    chk(cl.get('address')=='Calle Real, 5, 3º A, 28321 Pinto, Madrid' and set(cl.keys())<={'id','name','dni','phone','email','notes','rating','bookingIds','address','birthdate','nationality','license','licenseExp'},'Se guarda como texto en address, sin campos nuevos',cl)
    J("try{closeSheet()}catch(e){}");W(300)
    # ── 4. Sin conexión: mensaje, ninguna petición, se escribe a mano ──
    J("openV('v5');openNewRental()");W(400)
    ctx.set_offline(True);REQ.clear()
    pg.locator('#rDelP').press_sequentially('plaza de la constitucion',delay=10);W(700)
    L=J(LIST)
    chk(L and 'Sin conexión' in L['m'] and 'se guarda igual' in L['m'] and not REQ and J("document.getElementById('rDelP').value")=='plaza de la constitucion','Sin conexión: «escribe la dirección a mano; se guarda igual», sin peticiones y el texto se queda tal cual',[L,REQ])
    ctx.set_offline(False);J("closeSheet()");W(300)
    # ── 5. CartoCiudad caído → Photon (OpenStreetMap) ──
    MODO['cc']='caido';J("_adrMem.clear()");REQ.clear()
    J("openV('v5');openNewRental()");W(400)
    m=J("(()=>{const e=document.getElementById('rDelP');e.focus();e.value='calle sierra 7';e.dispatchEvent(new Event('input',{bubbles:true}));return (document.querySelector('.adr-l .adr-m')||{}).textContent||''})()")
    chk(m=='Buscando…','Mientras espera la respuesta: «Buscando…» bajo el campo',m)
    W(1200)
    L=J(LIST)
    chk(L and any(u.startswith(PH) for u in REQ) and [o[0] for o in L['o']]==['Calle de la Sierra, 7'] and L['o'][0][1]=='28320 Pinto' and 'OpenStreetMap' in L['a'],'CartoCiudad no responde: sugerencias de Photon (solo España) con su atribución',[L,REQ])
    MODO['cc']='ok';J("_adrCcOff=0;_adrMem.clear();closeSheet()");W(300)
    # ── 6. Todos los campos de dirección llevan el componente ──
    marks={'dom':["id=\"'+pre+'Addr\"",'id="eclAddress"','id="ctArDir"','id="ctClDir"','id="mgGestorDir"','id="mgOwnerDir"','id="owAddr"',"k==='address'?' data-adr=\"dom\"'"],
           'lug':['id="rDelP"','id="rRetP"','id="fxPlace"','id="ctEntLugar"','id="ctDevLugar"']}
    import re
    falta=[m for k,ms in marks.items() for m in ms if not re.search(re.escape(m)+r'[^>]*data-adr="%s"'%k if not m.startswith('k===') else re.escape(m),SRC)]
    chk(not falta and SRC.count('autocomplete="off" data-adr="lug"')==7 and SRC.count('autocomplete="off" data-adr="dom"')==8,'Domicilios (cliente, alquiler, contrato, presupuesto→alquiler, gestor, propietario, alta y edición de propietario) y lugares (alta, edición, entrega, contrato) marcados',falta)
    csp=re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)"',SRC).group(1)
    cs=[t for p_ in csp.split(';') for t in [p_.split()] if t and t[0]=='connect-src'][0]
    chk(CC in cs and PH in cs and 'https://www.cartociudad.es' not in cs and 'https://photon.komoot.io' not in cs,'CSP: connect-src solo con las rutas de CartoCiudad y Photon')
    # ── 7. Devolución: municipio del lugar de devolución → precio del combustible ──
    J("""(()=>{const v=V.find(x=>x.id==='v1');v.tankL=50;v.fuel='Gasolina';const t=todayStr();
      v.bookings.push({id:'dR',startDate:addDays(t,-3),startTime:'10:00',endDate:t,endTime:'10:00',platform:'sinapp',amount:90,clientName:'Muni Dev',finance:[],fianza:0,delivered:true,kmStart:100,deliveredFuelLevel:'Lleno (100%)',deliveryPlace:'Calle Mayor, 12, 28320 Pinto, Madrid',returnPlace:'Calle Mayor, 12, 28320 Pinto, Madrid'},
        {id:'dS',startDate:addDays(t,-3),startTime:'10:00',endDate:t,endTime:'10:00',platform:'sinapp',amount:90,clientName:'Muni Libre',finance:[],fianza:0,delivered:true,kmStart:100,deliveredFuelLevel:'Lleno (100%)',deliveryPlace:'Estación de Pinto'});
      openV('v1');openReturnModal('dR');})()""");W(800)
    R=J("[document.getElementById('retMuni').value,document.getElementById('retFuelPrice').value,document.getElementById('retPriceInfo').textContent]")
    chk(R[0]=='Pinto (MADRID)' and R[1]=='1.539' and 'municipio del lugar de devolución' in R[2],'Devolución: municipio y precio medio del lugar de devolución (Pinto, gasolina 1,539 €/L), editable',R)
    J("closeSheet();openReturnModal('dS')");W(800)
    R=J("[document.getElementById('retMuni').value,document.getElementById('retFuelPrice').value]")
    chk(R==['',''],'Lugar sin código postal («Estación de Pinto»): no se propone nada (como antes)',R)
    J("closeSheet()")
    # ── 7b. Propietario: «Nuevo/Editar propietario» con Domicilio (OW[].address, ya existente), ficha oculta y contrato de gestión ──
    J("nav('owners');openAddOwner()");W(400)
    chk(J("!!document.getElementById('owAddr')&&document.getElementById('owAddr').dataset.adr")=='dom','«Nuevo propietario»: campo Domicilio con sugerencias')
    J("document.getElementById('owN').value='Prueba Propietario'")
    pg.locator('#owAddr').press_sequentially('calle real',delay=10);W(900)
    pg.locator('.adr-o',has_text='Calle Real').first.tap();W(200)
    pg.locator('#adrNum').press_sequentially('5',delay=25);pg.locator('#adrPiso').click();pg.locator('#adrPiso').press_sequentially('2º B',delay=25);W(100)
    pg.locator('.adr-ok').tap();W(500)
    J("submitOwner()");W(300)
    ow=J("(OW.find(o=>o.name==='Prueba Propietario')||{})")
    chk(ow.get('address')=='Calle Real, 5, 2º B, 28321 Pinto, Madrid' and set(ow.keys())<={'id','name','dni','phone','email','address','notes'},'Nuevo propietario: el domicilio se guarda como texto en address (campo ya existente)',ow)
    oid=ow.get('id','')
    J("editOwner(%s)"%json.dumps(oid));W(400)
    chk(J("document.getElementById('owAddr').value")=='Calle Real, 5, 2º B, 28321 Pinto, Madrid','«Editar propietario»: muestra el domicilio guardado')
    if H.CAPTURAS:pg.screenshot(path=os.path.join(H.CAPTURAS,'direcciones-3-editar-propietario.png'))
    J("document.getElementById('owAddr').value='Calle Sol, 1, 28013 Madrid';submitEditOwner(%s)"%json.dumps(oid));W(300)
    chk(J("OW.find(o=>o.id==%s).address"%json.dumps(oid))=='Calle Sol, 1, 28013 Madrid','Editar propietario: guardar actualiza el domicilio')
    J("_ownerProfileId=%s;nav('ownerProfile')"%json.dumps(oid));W(400)
    t=J("(()=>{const e=document.querySelector('#PC .ow-hc');return [!!e.querySelector('.sx-eye'),[...e.querySelectorAll('.spec div')].filter(d=>/^Domicilio/.test(d.textContent)).map(d=>[d.className,d.textContent])]})()")
    chk(t[0] and len(t[1])==1 and t[1][0][0]=='w2' and 'Sol, 1' not in t[1][0][1] and '•' in t[1][0][1],'Ficha del propietario: domicilio oculto (celda a todo lo ancho)',t)
    pg.click('#PC .sx-eye');W(150)
    chk('Calle Sol, 1, 28013 Madrid' in J("document.querySelector('#PC .ow-hc .spec').textContent"),'El ojo de la ficha muestra el domicilio')
    J("openMgmtContractForm(%s)"%json.dumps(oid));W(500)
    chk(J("document.getElementById('mgOwnerDir').value")=='Calle Sol, 1, 28013 Madrid','Contrato de gestión: «Domicilio del propietario» sale de OW[].address')
    J("closeSheet()");W(300)
    # ── 8. Paleta deiros.net (app oscura): la lista de sugerencias en superficie 2 y texto lino (la clase «light» antigua ya no cambia nada) ──
    J("document.documentElement.classList.add('light');openV('v5');openNewRental()");W(400)
    pg.locator('#rDelP').press_sequentially('calle mayor',delay=10);W(900)
    bg=J("(()=>{const b=document.querySelector('.adr-l');return b?[getComputedStyle(b).backgroundColor,getComputedStyle(b.querySelector('.adr-o b')).color]:null})()")
    chk(bg and bg[0]=='rgb(35, 40, 45)' and bg[1]=='rgb(247, 245, 235)','Lista de sugerencias: fondo superficie 2 (#23282D) y texto lino',bg)
    br.close()
H.fin()
