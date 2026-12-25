# PR 7 · Buscador de alquileres (M1 de la revisión de producto, 23/12/2026).
# Comprueba: caja de búsqueda en Alquileres con el estilo de Clientes; búsqueda por nombre (mayúsculas y tildes), matrícula
# (espacios/guiones), DNI/NIE (en el alquiler o en la ficha del cliente) y fechas (DD/MM/AAAA, AAAA-MM-DD, DD/MM, MM/AAAA,
# AAAA-MM, AAAA, mes en letra); encuentra en curso, próximos, terminados, cancelados, de coches archivados y del historial
# archivado (archive_YYYY) con la etiqueta «Archivado AAAA», sin duplicados si un id está en main y en el archivo; pulsar un
# resultado abre la ficha correcta y volver atrás deja el buscador como estaba; limpiar restaura el listado; estado vacío;
# objetivos táctiles ≥ 44 px; el archivo que falló al entrar se reintenta una sola vez; 390 y 1280 px; sin errores JS ni de CSP.
# Datos de prueba inventados (PRUEBA). Firebase simulado en memoria. Uso: python3 tests/test_buscador_alquileres.py
import sys,os,copy,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk

def datos():
    D=H.datos()
    v=lambda i:[x for x in D['vehicles'] if x['id']==i][0]
    # terminado antiguo en main (no sale en «Recientes» porque solo se enseñan los 6 últimos: aquí da igual)
    v('v1')['bookings'].append(H._bk(70,-60,-57,'PRUEBA Terminado Main',90,returned=True,delivered=True))
    # cancelado
    v('v4')['bookings'].append(H._bk(71,-20,-18,'PRUEBA Cancelado Uno',0,cancelled=True,cancellation={'by':'client'}))
    # coche archivado (vendido) con un alquiler antiguo
    v('v6')['bookings'].append(H._bk(72,-200,-197,'PRUEBA Coche Vendido',120,returned=True,clientDni='00000009Z'))
    return D

def archivo(D):
    # historial archivado de 2025: un alquiler de v2 con nombre con tilde, uno con DNI en la ficha, y un coche que ya no está en main
    b80=H._bk(80,-480,-476,'PRUEBA Ángela Archivada',210,returned=True,delivered=True)
    b80['startDate']='2025-03-10';b80['endDate']='2025-03-14'
    b81=H._bk(81,-520,-518,'Marta Ruiz',100,returned=True)   # sin DNI en el alquiler: el DNI está en la ficha c3 (00000003A)
    b81['startDate']='2025-07-01';b81['endDate']='2025-07-03'
    # id repetido en main y archivo: debe salir una sola vez, con los datos de main y sin etiqueta de archivado
    dup=copy.deepcopy([b for b in D['vehicles'][0]['bookings'] if b['id']=='b70'][0]);dup['clientName']='PRUEBA duplicado archivo'
    bzz=H._bk(99,-600,-598,'PRUEBA Coche Borrado',50,returned=True);bzz['startDate']='2025-01-05';bzz['endDate']='2025-01-07'
    return {'users/demo/data/archive_2025':{'year':2025,'vehicles':[
        {'id':'v2','name':'Fiat','plate':'1111BBB','bookings':[b80],'finances':[]},
        {'id':'v4','name':'Peugeot','plate':'3333DDD','bookings':[b81,dup],'finances':[]},
        {'id':'vZZ','name':'PRUEBA borrado','plate':'0000ZZZ','bookings':[bzz],'finances':[]}],'bizFinances':[],'quotes':[]}}

IDS="[...document.querySelectorAll('#rentals-results .bs-r')].map(e=>e.dataset.bid)"
TXT="(document.getElementById('rentals-results')||{}).innerText||''"

def buscar(pg,q):
    pg.fill('#searchRentalsInput',q);pg.wait_for_timeout(150)
    return pg.evaluate(IDS)

def abrir(br,D,ar=None,w=390,h=844,extra=''):
    kw={'viewport':{'width':w,'height':h}}
    ctx,pg=H.open_app(br,data=D,actas=ar,extra=extra,**kw)
    pg.evaluate("nav('rentals')");pg.wait_for_timeout(300)
    return ctx,pg

with H.playwright() as p:
    br=H.launch(p)
    D=datos();AR=archivo(D)
    for w,h,modo in [(390,844,'móvil 390'),(1280,900,'escritorio 1280')]:
        ctx,pg=abrir(br,D,AR,w,h)
        J=lambda js,a=None:pg.evaluate(js,a)
        chk(J("_archState")=='ok' and J("_ARCH.b.size")>=2,'%s · el historial archivado está en memoria al entrar'%modo,J("_ARCH.b.size"))
        # caja
        buscar(pg,'a');caja=J("(()=>{const i=document.getElementById('searchRentalsInput'),c=document.getElementById('bsClear');if(!i)return null;const r=i.getBoundingClientRect(),rc=c.getBoundingClientRect();return {tipo:i.type,ph:i.placeholder,h:r.height,w:r.width,ch:rc.height,cw:rc.width,oculto:c.hidden,lab:i.closest('label').className,bar:i.closest('.cl-bar')!=null,dentro:r.right<=innerWidth&&r.left>=0};})()")
        chk(caja and caja['bar'] and 'cl-se' in caja['lab'],'%s · el buscador usa el mismo estilo que Clientes (.cl-bar/.cl-se)'%modo,caja)
        chk(caja and caja['h']>=44 and caja['ch']>=44 and caja['cw']>=44,'%s · caja y botón de limpiar de 44 px o más'%modo,caja)
        pg.click('#bsClear');pg.wait_for_timeout(150);chk(J("document.getElementById('bsClear').hidden"),'%s · sin texto, el botón de limpiar está oculto'%modo,caja)
        chk(caja and caja['dentro'],'%s · la caja cabe en la pantalla'%modo,caja)
        lista0=J(TXT)
        chk('en curso' in lista0.lower() and 'Próximos' in lista0,'%s · sin búsqueda se ve el listado normal'%modo)

        # nombre
        r=buscar(pg,'lucia');chk('b1' in r,'%s · nombre sin tilde ni mayúscula encuentra «Lucía»'%modo,r)
        r=buscar(pg,'LUCÍA HERRERA');chk('b1' in r,'%s · nombre con tilde y mayúsculas'%modo,r)
        r=buscar(pg,'angela');chk(r==['b80'],'%s · nombre con tilde en un alquiler archivado'%modo,r)
        t=J(TXT);chk('archivado 2025' in t.lower(),'%s · el resultado archivado lleva la etiqueta «Archivado 2025»'%modo,t)
        chk(J("document.getElementById('bsClear').hidden")==False,'%s · con texto aparece el botón de limpiar'%modo)
        # matrícula
        r=buscar(pg,'2222ccc');chk(sorted(r)==['b3','b31'],'%s · matrícula en minúsculas'%modo,r)
        r=buscar(pg,'2222 CCC');chk(sorted(r)==['b3','b31'],'%s · matrícula con espacio'%modo,r)
        r=buscar(pg,'2222-CCC');chk(sorted(r)==['b3','b31'],'%s · matrícula con guion'%modo,r)
        r=buscar(pg,'1111 bbb');chk('b80' in r and 'b2' in r,'%s · matrícula: sale también el archivado de ese coche'%modo,r)
        r=buscar(pg,'clio');chk(sorted(r)==['b3','b31'],'%s · modelo del coche'%modo,r)
        # DNI
        r=buscar(pg,'00000001r');chk(r==['b3'],'%s · DNI guardado en el alquiler'%modo,r)
        r=buscar(pg,'00000001-R');chk(r==['b3'],'%s · DNI con guion'%modo,r)
        r=buscar(pg,'00000002w');chk('b2' in r,'%s · DNI solo en la ficha del cliente (alquiler sin DNI)'%modo,r)
        r=buscar(pg,'00000003 a');chk('b81' in r and 'b41' in r,'%s · DNI de la ficha del cliente: encuentra su alquiler archivado'%modo,r)
        chk('00000003A' not in J(TXT) and '00000003' not in J(TXT),'%s · el DNI se enseña oculto, como en el resto de la app'%modo,J(TXT))
        # fechas (hoy fijo: 20/11/2026; b80: 10/03/2025 → 14/03/2025)
        for q in ['12/03/2025','2025-03-12','12-03-2025']:
            r=buscar(pg,q);chk('b80' in r,'%s · fecha %s (día dentro del alquiler)'%(modo,q),r)
        r=buscar(pg,'14/03/2025');chk('b80' in r,'%s · fecha igual al fin del alquiler'%modo,r)
        r=buscar(pg,'15/03/2025');chk('b80' not in r,'%s · día fuera del alquiler no coincide'%modo,r)
        for q in ['03/2025','2025-03','marzo 2025','marzo de 2025']:
            r=buscar(pg,q);chk(r==['b80'],'%s · mes %s'%(modo,q),r)
        r=buscar(pg,'12/03');chk('b80' in r,'%s · día/mes sin año'%modo,r)
        r=buscar(pg,'marzo');chk('b80' in r,'%s · mes en letra sin año'%modo,r)
        r=buscar(pg,'2025');chk(sorted(r)==['b80','b81','b99'] or set(['b80','b81']).issubset(r),'%s · año 2025: los archivados de 2025'%modo,r)
        r=buscar(pg,'31/02/2025');chk('b80' not in r,'%s · fecha imposible no se toma como fecha'%modo,r)
        # estados
        r=buscar(pg,'PRUEBA');chk(set(['b70','b71','b72','b80']).issubset(r),'%s · encuentra terminado, cancelado, de coche archivado y archivado'%modo,r)
        t=J(TXT).lower();chk('cancelado' in t and 'terminado' in t and 'coche archivado' in t,'%s · etiquetas de estado y de coche archivado'%modo,t)
        r=buscar(pg,'garcia');chk('b5' in r,'%s · en curso'%modo,r)
        t=J(TXT);chk('en curso' in t.lower(),'%s · etiqueta «En curso»'%modo,t)
        r=buscar(pg,'lucia');t=J(TXT);chk('próximo' in t.lower(),'%s · etiqueta «Próximo»'%modo,t)
        # duplicado main/archivo
        r=buscar(pg,'Terminado Main');chk(r==['b70'],'%s · id en main y en el archivo: sale una sola vez'%modo,r)
        chk('Archivado' not in J(TXT) and 'duplicado' not in J(TXT),'%s · id repetido: mandan los datos de main, sin etiqueta de archivado'%modo,J(TXT))
        r=buscar(pg,'duplicado');chk(r==[],'%s · id repetido: no se busca por la copia del archivo'%modo,r)
        # coche que ya no está en main
        r=buscar(pg,'Coche Borrado');chk(r==['b99'],'%s · archivado de un coche que ya no está en main: se enseña'%modo,r)
        J("document.querySelector('.bs-r[data-bid=b99]').click()");pg.wait_for_timeout(300)
        chk(J("CV")=='rentals' and not J("AV"),'%s · ese resultado no abre nada y no da error'%modo)
        # vacío
        buscar(pg,'zzzzqqqq');t=J(TXT)
        chk('Sin resultados' in t and 'zzzzqqqq' in t,'%s · sin resultados: mensaje claro'%modo,t)
        # limpiar
        pg.click('#bsClear');pg.wait_for_timeout(200)
        chk(J("document.getElementById('searchRentalsInput').value")=='' and J("_searchRentals")=='' and J(TXT)==lista0,'%s · limpiar restaura el listado normal'%modo)
        chk(J("document.getElementById('bsClear').hidden")==True,'%s · limpiar oculta el botón'%modo)
        chk(J("document.documentElement.scrollWidth<=innerWidth"),'%s · sin desbordes horizontales'%modo)

        # abrir resultado normal
        buscar(pg,'garcia')
        pg.click('.bs-r[data-bid=b5]');pg.wait_for_timeout(600)
        hoja=J("(()=>{const s=document.getElementById('SH');return {open:s.classList.contains('open'),t:s.innerText,av:AV};})()")
        chk(hoja['open'] and 'detalle del alquiler' in hoja['t'].lower() and 'Francisco Javier' in hoja['t'] and hoja['av']=='v5','%s · pulsar un resultado normal abre su ficha'%modo,hoja['av'])
        pg.evaluate("closeSheet()");pg.wait_for_timeout(300)
        pg.go_back();pg.wait_for_timeout(500)
        est=J("({cv:CV,av:AV,q:document.getElementById('searchRentalsInput')&&document.getElementById('searchRentalsInput').value,ids:%s})"%IDS)
        chk(est['cv']=='rentals' and not est['av'] and est['q']=='garcia' and est['ids']==['b5'],'%s · volver atrás deja el buscador con lo buscado'%modo,est)
        # abrir resultado archivado
        buscar(pg,'angela')
        pg.click('.bs-r[data-bid=b80]');pg.wait_for_timeout(600)
        hoja=J("(()=>{const s=document.getElementById('SH');return {open:s.classList.contains('open'),t:s.innerText,av:AV};})()")
        chk(hoja['open'] and 'detalle del alquiler' in hoja['t'].lower() and 'Archivada' in hoja['t'] and hoja['av']=='v2','%s · pulsar un resultado archivado abre su ficha'%modo,hoja['av'])
        pg.keyboard.press('Escape');pg.wait_for_timeout(200)
        J("closeSheet()");pg.wait_for_timeout(300)
        pg.go_back();pg.wait_for_timeout(500)
        est=J("({cv:CV,av:AV,q:document.getElementById('searchRentalsInput')&&document.getElementById('searchRentalsInput').value,ids:%s})"%IDS)
        chk(est['cv']=='rentals' and not est['av'] and est['q']=='angela' and est['ids']==['b80'],'%s · volver desde el archivado deja el buscador con lo buscado'%modo,est)
        # cambiar de sección y volver: la búsqueda sigue
        J("nav('dashboard')");pg.wait_for_timeout(200);J("nav('rentals')");pg.wait_for_timeout(300)
        est=J("({q:document.getElementById('searchRentalsInput').value,ids:%s})"%IDS)
        chk(est['q']=='angela' and est['ids']==['b80'],'%s · al volver a Alquileres se mantiene la búsqueda'%modo,est)
        # no se ha escrito nada por buscar
        ctx.close()

    # ── El archivo no cargó al entrar: se reintenta una vez al empezar a buscar ──
    D2=datos();AR2=archivo(D2)
    ctx,pg=abrir(br,D2,AR2,390,844)
    J=lambda js,a=None:pg.evaluate(js,a)
    # Se simula que el archivo no cargó al entrar: estado de error y lo archivado fuera de memoria (como deja _archLoad si falla)
    J("""(()=>{V.forEach(v=>{v.bookings=(v.bookings||[]).filter(b=>!_ARCH.b.has(b.id));v.finances=(v.finances||[]).filter(f=>!_ARCH.f.has(f.id));});
      _ARCH={b:new Map(),f:new Map(),bf:new Map(),q:new Map()};_archOrph={};_archState='error';
      window.__nArch=0;window.__fallaArch=true;const cp=Object.getPrototypeOf(db.collection('users').doc(_uid).collection('data'));const og=cp.get;
      cp.get=function(){if(this.path!=='users/'+_uid+'/data')return og.apply(this,arguments);window.__nArch++;if(window.__fallaArch)return Promise.reject(Object.assign(new Error('PRUEBA sin conexión'),{code:'unavailable'}));return og.apply(this,arguments);};})()""")
    chk(J("_archState")=='error' and J("_bsFind('angela').length")==0,'Archivo no cargado al entrar: estado de error y sin lo archivado en memoria')
    buscar(pg,'angela');pg.wait_for_timeout(500)
    t=J(TXT)
    chk('No se ha podido cargar el historial archivado' in t,'Archivo no cargado: aviso discreto en los resultados',t)
    chk(J("window.__nArch")==1,'Archivo no cargado: se reintenta una vez al empezar a buscar',J("window.__nArch"))
    buscar(pg,'angel');buscar(pg,'angela a');pg.wait_for_timeout(300)
    chk(J("window.__nArch")==1,'Archivo no cargado: no se vuelve a leer en cada tecla',J("window.__nArch"))
    J("window.__fallaArch=false");J("_bsArchTried=false");buscar(pg,'angel');pg.wait_for_timeout(800)
    r=J(IDS)
    chk(J("window.__nArch")==2 and J("_archState")=='ok' and r==['b80'],'Reintento con éxito: aparece el alquiler archivado y el archivo vuelve a estar disponible',(J("window.__nArch"),J("_archState"),r))
    chk('Archivado 2025'.lower() in J(TXT).lower() and 'No se ha podido cargar' not in J(TXT),'Reintento con éxito: etiqueta de archivado y sin aviso',J(TXT))
    ctx.close()
    H.fin()
