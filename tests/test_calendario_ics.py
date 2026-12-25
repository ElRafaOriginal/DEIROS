# PR 14 · Entregas y devoluciones en el calendario del móvil (.ics).
# Comprueba: botón «Añadir al calendario» en la ficha del alquiler y descarga de un .ics RFC 5545 (estructura, CRLF,
# plegado ≤ 75 octetos, 2 VEVENT Entrega y Devolución, UID estables, DTSTAMP UTC, DTSTART/DTEND, SUMMARY, LOCATION,
# DESCRIPTION con teléfono, VALARM); privacidad (ni DNI/NIE, ni carnet, ni dirección del cliente, tampoco escritos en notas);
# escapado de \ ; , y saltos de línea; alquiler cancelado sin botón; exportación masiva desde Alquileres (activos y próximos,
# sin cancelados ni terminados, mismos UID que el individual, aviso si no hay nada); botones ≥ 44 px, sin desbordes y
# sin errores JS/CSP a 390 y 1280 px. Datos inventados (PRUEBA). Firebase simulado en memoria.
# Uso: python3 tests/test_calendario_ics.py
import sys,os,re,copy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
CAP=os.environ.get('DEIROS_CAPTURAS','')
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'.resultados','ics')
os.makedirs(OUT,exist_ok=True)

DNI_B3='00000001R'
CARNET='PRUEBACARNET77'
DIR='C/ Privada PRUEBA 99'
NOTA_DNI='DNI 12345678Z y NIE X1234567L'

def datos():
    D=H.datos()
    for v in D['vehicles']:
        for b in v.get('bookings',[]):
            if not str(b.get('clientName','')).startswith('PRUEBA'):b['clientName']='PRUEBA '+str(b.get('clientName',''))
    V={v['id']:v for v in D['vehicles']}
    b1=next(b for b in V['v1']['bookings'] if b['id']=='b1')
    # caracteres especiales en cliente, lugar y notas
    b1['clientName']='PRUEBA Lucía, Herrera; Gómez \\ Hija'
    b1['deliveryPlace']='Calle Mayor 1, Pinto; puerta \\ 2'
    b1['returnPlace']='Nave DEIROS\nPolígono, Pinto'
    b1['notes']='Llamar antes.\nTrae silla de bebé, por favor; '+NOTA_DNI+' carnet '+CARNET
    b1['clientDni']='11111111H'
    b1['clientPhone']='600 000 011'
    for c in D['clients']:
        if c['id']=='c1':
            c['license']=CARNET; c['address']=DIR
    # cancelado próximo y terminado pasado
    V['v4']['bookings'].append(dict(H._bk(90,3,5,'PRUEBA Cancelado Próximo',90,'sinapp'),cancelled=True,cancellation={'by':'client','penalty':0,'date':H.d(-1)}))
    V['v4']['bookings'].append(H._bk(91,8,10,'PRUEBA Cancelado Futuro',90,'sinapp',cancelled=True))
    for c in D['clients']:
        c['name']='PRUEBA '+c['name'] if not str(c['name']).startswith('PRUEBA') else c['name']
    return D

def vacio():
    D=datos()
    for v in D['vehicles']:
        for b in v.get('bookings',[]):
            b['returned']=True
    return D

DIALOGS="window.alert=m=>{(window.__AL=window.__AL||[]).push(String(m))};window.confirm=m=>{(window.__CF=window.__CF||[]).push(String(m));return true};"

def shot(pg,name):
    if CAP:pg.screenshot(path=os.path.join(CAP,name+'.png'))

def bajar(pg,sel,nombre):
    with pg.expect_download(timeout=20000) as dl:pg.click(sel)
    d=dl.value;dest=os.path.join(OUT,nombre);d.save_as(dest)
    return d.suggested_filename,open(dest,'rb').read()

def desplegar(raw):
    t=raw.decode('utf-8')
    return t.replace('\r\n ','').replace('\r\n\t','')

def eventos(txt):
    evs=[]
    for m in re.finditer(r'BEGIN:VEVENT\r\n(.*?)\r\nEND:VEVENT',txt,re.S):
        body=m.group(1);props={}
        sin_alarm=re.sub(r'BEGIN:VALARM\r\n.*?\r\nEND:VALARM','',body,flags=re.S)
        for ln in sin_alarm.split('\r\n'):
            if ':' in ln:
                k,v=ln.split(':',1);props.setdefault(k,v)
        a=re.search(r'BEGIN:VALARM\r\n(.*?)\r\nEND:VALARM',body,re.S)
        props['_alarm']=dict(ln.split(':',1) for ln in a.group(1).split('\r\n')) if a else None
        evs.append(props)
    return evs

def estructura(raw,modo,n=None):
    txt=raw.decode('utf-8')
    chk(b'\n' not in raw.replace(b'\r\n',b''),'%s · todas las líneas terminan en CRLF'%modo)
    chk(txt.startswith('BEGIN:VCALENDAR\r\n') and txt.endswith('END:VCALENDAR\r\n'),'%s · empieza por BEGIN:VCALENDAR y acaba en END:VCALENDAR'%modo)
    largas=[l for l in txt.split('\r\n') if len(l.encode('utf-8'))>75]
    chk(not largas,'%s · ninguna línea pasa de 75 octetos'%modo,largas[:2])
    d=desplegar(raw)
    chk('\r\nVERSION:2.0\r\n' in d and re.search(r'\r\nPRODID:[^\r]+\r\n',d),'%s · VERSION:2.0 y PRODID'%modo)
    ev=eventos(d)
    chk(d.count('BEGIN:VEVENT')==d.count('END:VEVENT')==len(ev),'%s · VEVENT bien cerrados'%modo)
    if n is not None:chk(len(ev)==n,'%s · %d eventos'%(modo,n),len(ev))
    for e in ev:
        chk(e.get('_alarm') and e['_alarm'].get('ACTION')=='DISPLAY' and re.match(r'^-P',e['_alarm'].get('TRIGGER','')),'%s · VALARM DISPLAY con aviso previo (%s)'%(modo,e.get('UID')),e.get('_alarm'))
        chk(re.match(r'^\d{8}T\d{6}Z$',e.get('DTSTAMP','')),'%s · DTSTAMP en UTC (%s)'%(modo,e.get('UID')),e.get('DTSTAMP'))
        chk(re.match(r'^\d{8}T\d{6}$',e.get('DTSTART','')) and re.match(r'^\d{8}T\d{6}$',e.get('DTEND','')),'%s · DTSTART/DTEND (%s)'%(modo,e.get('UID')),(e.get('DTSTART'),e.get('DTEND')))
    uids=[e.get('UID') for e in ev]
    chk(len(uids)==len(set(uids)),'%s · UID sin repetir'%modo,uids)
    return ev

PRIV=[DNI_B3,'11111111H','00000002W','00000003A','12345678Z','X1234567L',CARNET,DIR,'C/ Ejemplo 1']
def privacidad(raw,modo):
    t=desplegar(raw)
    hay=[p for p in PRIV if p.lower() in t.lower()]
    chk(not hay,'%s · privacidad: ni DNI/NIE, ni carnet, ni dirección del cliente en el .ics'%modo,hay)
    chk('clientDni' not in t,'%s · sin nombres de campos internos'%modo)

def abrir_ficha(pg,bid):
    pg.evaluate("bid=>{closeSheet();showBookingById(bid)}",bid);pg.wait_for_timeout(500)

def caso(br,w,h,modo):
    errs=[]
    ctx,pg=H.open_app(br,data=datos(),extra=DIALOGS,accept_downloads=True,viewport={'width':w,'height':h},errs=errs)
    J=lambda js,a=None:pg.evaluate(js,a)
    # ── Alquileres: botón masivo
    J("nav('rentals')");pg.wait_for_timeout(600)
    u=J("""(()=>{const b=document.getElementById('icsBulkBtn');if(!b)return null;const r=b.getBoundingClientRect();const x0=scrollX;scrollTo(99999,0);const sx=scrollX;scrollTo(x0,0);
      return {h:r.height,dentro:r.right<=innerWidth+1&&r.left>=-1,txt:b.innerText,sx:sx,fs:parseFloat(getComputedStyle(b).fontSize)}})()""")
    chk(u is not None,modo+' · Alquileres tiene el botón de exportar al calendario')
    if u:
        chk(u['h']>=44,modo+' · botón masivo de 44 px o más',u['h'])
        chk(u['dentro'] and u['sx']==0,modo+' · botón masivo dentro de la pantalla, sin desborde',u)
        chk('calendario' in u['txt'].lower(),modo+' · texto claro del botón masivo',u['txt'])
        chk(u['fs']>=12,modo+' · letra del botón ≥ 12 px',u['fs'])
    shot(pg,'pr14_%s_alquileres_boton'%modo)
    nombre,raw=bajar(pg,'#icsBulkBtn','masivo_%s.ics'%modo)
    chk(nombre.endswith('.ics'),modo+' · la exportación masiva descarga un .ics',nombre)
    ev=estructura(raw,modo+' masivo')
    privacidad(raw,modo+' masivo')
    uids=sorted(e['UID'] for e in ev)
    chk('deiros-b1-entrega@deiros.net' in uids and 'deiros-b1-devolucion@deiros.net' in uids,modo+' · masivo: incluye el próximo b1 (entrega y devolución)',uids)
    chk('deiros-b31-entrega@deiros.net' in uids,modo+' · masivo: incluye la entrega de hoy (b31)',uids)
    chk('deiros-b3-devolucion@deiros.net' in uids and 'deiros-b3-entrega@deiros.net' not in uids,modo+' · masivo: del activo b3 solo la devolución (la entrega ya pasó)',uids)
    chk('deiros-b2-devolucion@deiros.net' in uids,modo+' · masivo: incluye la devolución de hoy del activo b2',uids)
    chk(not any('b90' in x or 'b91' in x for x in uids),modo+' · masivo: excluye cancelados',uids)
    chk(not any('b41' in x for x in uids),modo+' · masivo: excluye terminados pasados',uids)
    e3=[e for e in ev if e['UID']=='deiros-b3-devolucion@deiros.net']
    chk(e3 and 'Teléfono: 600 000 002' in e3[0].get('DESCRIPTION',''),modo+' · masivo: teléfono incluido',e3 and e3[0].get('DESCRIPTION'))
    # ── Ficha del alquiler b1
    abrir_ficha(pg,'b1')
    u=J("""(()=>{const b=document.getElementById('icsOneBtn');if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();const x0=scrollX;scrollTo(99999,0);const sx=scrollX;scrollTo(x0,0);
      return {h:r.height,dentro:r.right<=innerWidth+1&&r.left>=-1,txt:b.innerText,sx:sx}})()""")
    chk(u is not None,modo+' · la ficha del alquiler tiene «Añadir al calendario»')
    if u:
        chk('Añadir al calendario' in u['txt'],modo+' · texto «Añadir al calendario»',u['txt'])
        chk(u['h']>=44,modo+' · botón de la ficha de 44 px o más',u['h'])
        chk(u['dentro'] and u['sx']==0,modo+' · botón de la ficha dentro de la pantalla, sin desborde',u)
    pg.wait_for_timeout(300)
    shot(pg,'pr14_%s_ficha_boton'%modo)
    n1,r1=bajar(pg,'#icsOneBtn','uno_%s_a.ics'%modo)
    chk(n1.endswith('.ics'),modo+' · la ficha descarga un .ics',n1)
    ev1=estructura(r1,modo+' individual',2)
    privacidad(r1,modo+' individual')
    if len(ev1)==2:
        a,b_=ev1
        chk(a['UID']=='deiros-b1-entrega@deiros.net' and b_['UID']=='deiros-b1-devolucion@deiros.net',modo+' · UID estables entrega/devolución',(a['UID'],b_['UID']))
        chk(a.get('SUMMARY','').startswith('Entrega · ') and '0000AAA' in a.get('SUMMARY','') and b_.get('SUMMARY','').startswith('Devolución · '),modo+' · SUMMARY de entrega y devolución con matrícula',(a.get('SUMMARY'),b_.get('SUMMARY')))
        chk(a.get('DTSTART')=='20261126T093000' and a.get('DTEND')=='20261126T101500',modo+' · entrega: fecha y hora reales, 45 min',(a.get('DTSTART'),a.get('DTEND')))
        chk(b_.get('DTSTART')=='20261129T190000' and b_.get('DTEND')=='20261129T194500',modo+' · devolución: fecha y hora reales, 45 min',(b_.get('DTSTART'),b_.get('DTEND')))
        chk(a.get('LOCATION')=='Calle Mayor 1\\, Pinto\\; puerta \\\\ 2',modo+' · LOCATION de la entrega con escapado',a.get('LOCATION'))
        chk(b_.get('LOCATION')=='Nave DEIROS\\nPolígono\\, Pinto',modo+' · LOCATION de la devolución con salto de línea escapado',b_.get('LOCATION'))
        chk('PRUEBA Lucía\\, Herrera\\; Gómez \\\\ Hija' in a.get('SUMMARY',''),modo+' · SUMMARY con coma, punto y coma y barra escapados',a.get('SUMMARY'))
        ds=a.get('DESCRIPTION','')
        chk('\\n' in ds and 'Llamar antes.\\nTrae silla de bebé\\, por favor\\;' in ds,modo+' · DESCRIPTION con saltos, coma y punto y coma escapados',ds)
        chk('Teléfono: 600 000 011' in ds,modo+' · DESCRIPTION con el teléfono del alquiler',ds)
        chk('[dato oculto]' in ds and '12345678Z' not in ds,modo+' · DNI escrito en las notas tapado',ds)
    # segunda vez: mismos UID
    abrir_ficha(pg,'b1')
    n2,r2=bajar(pg,'#icsOneBtn','uno_%s_b.ics'%modo)
    u1=[e['UID'] for e in eventos(desplegar(r1))];u2=[e['UID'] for e in eventos(desplegar(r2))]
    chk(u1==u2 and len(u1)==2,modo+' · UID iguales al generar dos veces',(u1,u2))
    um={e['UID'] for e in ev}
    chk(all(x in um for x in u1),modo+' · UID del individual idénticos a los del masivo',(u1,sorted(um)))
    # ── terminado: permitido
    abrir_ficha(pg,'b41')
    chk(J("!!document.getElementById('icsOneBtn')"),modo+' · alquiler terminado: se permite «Añadir al calendario»')
    if J("!!document.getElementById('icsOneBtn')"):
        n3,r3=bajar(pg,'#icsOneBtn','term_%s.ics'%modo);estructura(r3,modo+' terminado',2);privacidad(r3,modo+' terminado')
    # ── cancelado: sin botón
    abrir_ficha(pg,'b90')
    chk(not J("!!document.getElementById('icsOneBtn')"),modo+' · alquiler cancelado: sin botón «Añadir al calendario»')
    chk(J("_icsExportBooking('b90')") is False,modo+' · cancelado: la función no genera archivo')
    # teléfono desde la ficha de cliente si no está en el alquiler
    abrir_ficha(pg,'b3')
    if J("!!document.getElementById('icsOneBtn')"):
        n4,r4=bajar(pg,'#icsOneBtn','b3_%s.ics'%modo)
        privacidad(r4,modo+' b3')
        chk('Teléfono: 600 000 002' in desplegar(r4),modo+' · teléfono de la ficha del cliente incluido')
    # sin hora: hora por defecto 10:00
    dt=J("(()=>{const v=V.find(x=>x.id==='v1');const b=Object.assign({},v.bookings[0],{startTime:'',endTime:''});return _icsCalendario([{v:v,b:b,tipo:'entrega'}])})()")
    chk('DTSTART:20261126T100000' in dt,modo+' · sin hora: 10:00 por defecto')
    chk(not errs and not [e for e in H.ERRS if 'CSP' in e],modo+' · 0 errores JS/CSP',errs[:3])
    ctx.close()

def caso_vacio(br):
    ctx,pg=H.open_app(br,data=vacio(),extra=DIALOGS,accept_downloads=True)
    J=lambda js,a=None:pg.evaluate(js,a)
    J("nav('rentals')");pg.wait_for_timeout(500)
    chk(J("_icsProximos().length")==0,'vacío · no hay próximas entregas ni devoluciones')
    descargas=[]
    pg.on('download',lambda d:descargas.append(d.suggested_filename))
    pg.click('#icsBulkBtn');pg.wait_for_timeout(1200)
    chk(not descargas,'vacío · no se descarga ningún archivo',descargas)
    t=J("(document.getElementById('deirosSaveToast')||{}).innerText||''")
    chk('No hay próximas entregas ni devoluciones' in t,'vacío · aviso claro al usuario',t)
    shot(pg,'pr14_movil_sin_eventos')
    ctx.close()

with H.playwright() as p:
    br=H.launch(p)
    caso(br,390,844,'móvil')
    caso(br,1280,800,'escritorio')
    caso_vacio(br)
    br.close()
H.fin()
