# PR 20b (M8) · Botones accesibles en lugar de div/span con onclick.
#  · Guardián: falla si en index.html o js/*.js aparece un <div>, <span> o <tr> con onclick que no sea <button> ni tenga
#    role="button" + tabindex="0", salvo la lista blanca documentada (fondos que cierran al pulsar fuera y el lienzo de daños).
#    También revisa los div creados con createElement que reciben .onclick.
#  · Navegador (390 y 1280 px): los controles convertidos son <button type="button"> o role=button+tabindex, se llega a ellos con Tab,
#    tienen foco visible y Enter/Espacio hacen lo mismo que el clic (menú lateral, menú inferior, menú hamburguesa, píldoras de Flota,
#    tarjetas de coche, filas con botones dentro, estrellas de valoración, filas de tabla). Sin botones dentro de botones. 0 errores JS/CSP.
# Datos de PRUEBA, Firebase simulado. Uso: python3 tests/test_botones_accesibles.py
import sys,os,re
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
REPO=H.REPO
BS=chr(92)
HTML=set('div span button input b label p path h3 i option circle small select rect img h2 svg s section script br a th td link em summary meta details tr textarea text g thead tbody table strong canvas ul li ol nav title iframe html head figure figcaption ellipse datalist body u'.split())

# Lista blanca (fichero, fragmento identificativo, motivo)
LISTA_BLANCA=[
    ('index.html','id="OV"','fondo de la hoja inferior: cierra al pulsar fuera; la hoja se cierra con sus botones y Escape'),
    ('index.html','onclick="closeHamburger()" style="flex:1','fondo del menú hamburguesa: cierra al pulsar fuera; el menú tiene sus propias opciones'),
    ('js/fotos.js','dn-stage','lienzo del dibujo de daños: la acción depende de dónde se pulsa y contiene las marcas, que ya son botones'),
]
# Enlaces <a> con onclick: ya son accesibles con teclado (no entran en M8)

def scan_tags(s):
    out=[];i=0;n=len(s)
    while i<n:
        c=s[i]
        if s.startswith('<!--',i):
            j=s.find('-->',i+4);i=n if j<0 else j+3;continue
        if c=='<' and i+1<n and (s[i+1].isalpha() or s[i+1]=='/'):
            m=re.match(r'<(/?)([a-zA-Z][a-zA-Z0-9]*)',s[i:])
            name=m.group(2)
            if name.lower() not in HTML:i+=1;continue
            j=i+m.end();qq=None
            while j<n:
                d=s[j]
                if qq:
                    if d==BS:j+=2;continue
                    if d==qq:qq=None
                elif d in ('"',"'",'`'):qq=d
                elif d=='>':break
                j+=1
            out.append((i,j+1,name.lower(),bool(m.group(1))))
            i=j+1;continue
        i+=1
    return out

def guardian():
    files=['index.html']+sorted('js/'+f for f in os.listdir(os.path.join(REPO,'js')) if f.endswith('.js'))
    malos=[];usadas=set();botones=0;roles=0
    for f in files:
        s=open(os.path.join(REPO,f),encoding='utf-8').read().replace('\r\n','\n')
        for a,b,name,cl in scan_tags(s):
            if cl:continue
            tag=s[a:b]
            if not re.search(r'\bonclick\s*=',tag):continue
            ln=s.count('\n',0,a)+1
            if name=='button':botones+=1;continue
            if name not in ('div','span','tr'):continue
            wl=[w for w in LISTA_BLANCA if w[0]==f and w[1] in tag]
            if wl:usadas.add(wl[0]);continue
            if 'role="button"' in tag and re.search(r'\btabindex="0"',tag):roles+=1;continue
            malos.append('%s:%d %s'%(f,ln,re.sub(r'\s+',' ',tag)[:110]))
        # div creados con createElement que reciben un onclick (salvo fondos .ov)
        for m in re.finditer(r"(\w+)\s*=\s*document\.createElement\(['\"]div['\"]\)",s):
            v=m.group(1)
            seg=s[m.end():m.end()+700]
            if re.search(r'\b'+v+r'\.onclick\s*=',seg) and not re.search(r'\b'+v+r"\.className\s*=\s*['\"][^'\"]*\bov\b",seg):
                malos.append('%s:%d div creado con createElement y .onclick (%s)'%(f,s.count('\n',0,m.start())+1,v))
    chk(not malos,'Guardián · sin div/span/tr con onclick que no sean botón ni role="button"+tabindex="0" (salvo lista blanca)',malos)
    chk(len(usadas)==len(LISTA_BLANCA),'Guardián · las exclusiones de la lista blanca siguen existiendo (si no, quítalas de la lista)',[w[1] for w in LISTA_BLANCA if w not in usadas])
    chk(botones>=95,'Guardián · los controles convertidos a <button> siguen ahí',botones)
    print('INFO  botones con onclick: %d · div/tr role=button+tabindex: %d · exclusiones: %d'%(botones,roles,len(usadas)),flush=True)
    # botón dentro de botón en el HTML estático
    s=open(os.path.join(REPO,'index.html'),encoding='utf-8').read()
    depth=0;mal=0
    for a,b,name,cl in scan_tags(s):
        if name!='button':continue
        if cl:depth-=1
        else:
            if depth>0:mal+=1
            depth+=1
    chk(mal==0,'Guardián · index.html sin botones dentro de botones',mal)

ACTIVO="""()=>{const a=document.activeElement;if(!a)return null;const cs=getComputedStyle(a);
  return {tag:a.tagName,id:a.id,cls:String(a.className),type:a.getAttribute('type'),role:a.getAttribute('role'),tab:a.getAttribute('tabindex'),
   fv:a.matches(':focus-visible'),outline:cs.outlineStyle+' '+cs.outlineWidth+' '+cs.outlineColor}}"""

def abrir(br,w,h):
    errs=[]
    ctx,pg=H.open_app(br,errs=errs,viewport={'width':w,'height':h})
    H.esperar_carga(pg)
    return ctx,pg,errs

def foco_en(pg,sel,maximo=80):
    """Pulsa Tab hasta que el foco esté en sel (o dentro). Devuelve la info del elemento activo o None."""
    pg.evaluate("document.activeElement&&document.activeElement.blur()")
    for _ in range(maximo):
        pg.keyboard.press('Tab')
        if pg.evaluate("s=>{const a=document.activeElement;const t=document.querySelector(s);return !!t&&!!a&&(a===t||t.contains(a))}",sel):
            return pg.evaluate(ACTIVO)
    return None

def estado(pg):
    return pg.evaluate("""()=>({cv:typeof CV!=='undefined'?CV:null,sh:document.getElementById('SH')&&document.getElementById('SH').classList.contains('open'),
      ham:(document.getElementById('hamburgerPanel')||{}).style?document.getElementById('hamburgerPanel').style.transform:null,
      pc:(document.getElementById('PC')||{}).innerText||'',own:typeof _filterOwnership!=='undefined'?_filterOwnership:null,
      rating:(typeof CL!=='undefined'&&CL.find(c=>c.id==='c1')||{}).rating,av:typeof AV!=='undefined'?AV:null})""")

def anid(pg):
    return pg.evaluate("document.querySelectorAll('button button,button a[href],button input,button select,button textarea').length")

def teclado(br,w,h):
    modo='%d px'%w
    ctx,pg,errs=abrir(br,w,h);J=pg.evaluate;W=pg.wait_for_timeout
    # Estructura: ningún div/span/tr con onclick sin accesibilidad en el DOM pintado
    mal=J("""()=>[...document.querySelectorAll('div[onclick],span[onclick],tr[onclick]')].filter(e=>!(e.getAttribute('role')==='button'&&e.getAttribute('tabindex')==='0')&&e.id!=='OV'&&!(e.getAttribute('onclick')==='closeHamburger()')).map(e=>e.tagName+'.'+e.className)""")
    chk(not mal,'%s · DOM inicial: div/span/tr con onclick accesibles o excluidos'%modo,mal)
    chk(J("[...document.querySelectorAll('button.as-btn')].every(b=>b.type==='button')"),'%s · los botones convertidos son type="button"'%modo)
    chk(anid(pg)==0,'%s · sin botones dentro de botones (inicio)'%modo,anid(pg))
    if w>=1280:
        # Menú lateral: Flota con Tab + Enter
        f=foco_en(pg,'#dni-vehicles')
        chk(f and f['tag']=='BUTTON','%s · Tab llega a «Flota» del menú lateral y es <button>'%modo,f)
        chk(f and f['fv'] and not f['outline'].startswith('none'),'%s · foco visible en el menú lateral'%modo,f)
        pg.keyboard.press('Enter');W(500)
        chk(estado(pg)['cv']=='vehicles','%s · Enter en «Flota» del menú lateral abre Flota'%modo,estado(pg)['cv'])
        f=foco_en(pg,'#dni-clients')
        pg.keyboard.press('Space');W(500)
        chk(f and f['tag']=='BUTTON' and estado(pg)['cv']=='clients','%s · Espacio en «Clientes» del menú lateral abre Clientes'%modo,(f,estado(pg)['cv']))
    else:
        f=foco_en(pg,'#ni-vehicles')
        chk(f and f['tag']=='BUTTON','%s · Tab llega a «FLOTA» del menú inferior y es <button>'%modo,f)
        chk(f and f['fv'] and not f['outline'].startswith('none'),'%s · foco visible en el menú inferior'%modo,f)
        pg.keyboard.press('Enter');W(500)
        chk(estado(pg)['cv']=='vehicles','%s · Enter en «FLOTA» abre Flota'%modo,estado(pg)['cv'])
        # Hamburguesa
        f=foco_en(pg,'#hamburgerBtn')
        chk(f and f['tag']=='BUTTON','%s · Tab llega al botón del menú hamburguesa'%modo,f)
        pg.keyboard.press('Enter');W(700)
        chk(J("document.getElementById('hamburgerMenu').style.display")=='flex','%s · Enter abre el menú hamburguesa'%modo)
        f=foco_en(pg,'#hni-clients')
        chk(f and f['tag']=='BUTTON','%s · Tab llega a «Clientes» del menú hamburguesa'%modo,f)
        pg.keyboard.press('Space');W(700)
        e=estado(pg)
        chk(e['cv']=='clients' and J("document.getElementById('hamburgerMenu').style.display")=='none','%s · Espacio en «Clientes» navega y cierra el menú'%modo,e['cv'])
    # Flota: píldoras de propiedad
    J("nav('vehicles')");W(600)
    chk(anid(pg)==0,'%s · sin botones dentro de botones (Flota)'%modo,anid(pg))
    J("document.getElementById('flFbtn').click()");W(400)
    f=foco_en(pg,'#vtp-own-managed')
    chk(f and f['tag']=='BUTTON','%s · Tab llega a la píldora «Gestión» de Flota'%modo,f)
    pg.keyboard.press('Enter');W(600)
    chk(estado(pg)['own']=='managed' and J("document.getElementById('vtp-own-managed').getAttribute('aria-pressed')")=='true','%s · Enter en la píldora «Gestión» filtra igual que el clic'%modo,estado(pg)['own'])
    J("setFlotaOwnership('')");W(500)
    # Tarjeta / fila de coche: abrir ficha
    sel=J("""()=>{const L=[...document.querySelectorAll('#PC [onclick*="openV("]')].filter(e=>e.getClientRects().length);if(!L.length)return null;L[0].setAttribute('data-t20b','1');return L[0].tagName+'|'+L[0].className+'|'+L[0].getAttribute('onclick')}""")
    f=foco_en(pg,'[data-t20b]')
    chk(f and (f['tag']=='BUTTON' or (f['role']=='button' and f['tab']=='0')),'%s · el primer coche de Flota es botón accesible'%modo,(sel,f))
    pg.keyboard.press('Enter');W(800)
    chk(estado(pg)['av'],'%s · Enter sobre el coche abre su ficha'%modo,estado(pg)['av'])
    # Ficha: fila de alquiler con botones dentro (role=button) o volver
    W(300)
    chk(anid(pg)==0,'%s · sin botones dentro de botones (ficha)'%modo,anid(pg))
    fb=J("""()=>{const e=document.querySelector('#PC .fl-bk');if(!e)return null;return [e.tagName,e.getAttribute('role'),e.getAttribute('tabindex'),e.querySelectorAll('button').length]}""")
    if fb:
        chk(fb[1]=='button' and fb[2]=='0','%s · la fila de alquiler con botones dentro es role=button tabindex=0'%modo,fb)
        f=foco_en(pg,'#PC .fl-bk')
        pg.keyboard.press('Space');W(800)
        chk(estado(pg)['sh'],'%s · Espacio en la fila de alquiler abre el alquiler (igual que el clic)'%modo,estado(pg)['sh'])
        J("closeSheet()");W(400)
    else:
        print('INFO  %s · la ficha no muestra filas .fl-bk'%modo,flush=True)
    # Tabla de Flota (vista tabla) si existe: filas tr role=button
    J("nav('vehicles')");W(500)
    trs=J("[...document.querySelectorAll('#PC tr[onclick]')].map(e=>[e.getAttribute('role'),e.getAttribute('tabindex')])")
    if trs:
        chk(all(t==['button','0'] for t in trs),'%s · filas de tabla clicables con role=button tabindex=0'%modo,trs)
        f=foco_en(pg,'#PC tr[onclick]')
        pg.keyboard.press('Enter');W(800)
        chk(estado(pg)['av'],'%s · Enter en una fila de tabla abre la ficha'%modo,estado(pg)['av'])
    # Clientes: estrellas de valoración
    J("nav('clients')");W(600)
    J("openClientDetail?openClientDetail('c1'):0") if J("typeof openClientDetail==='function'") else None
    if not J("!!document.querySelector('.cl-stars')"):
        J("""(()=>{const r=[...document.querySelectorAll('#PC [onclick]')].find(e=>/c1/.test(e.getAttribute('onclick'))&&/open|Client/i.test(e.getAttribute('onclick')));if(r)r.click();})()""");W(600)
    if J("!!document.querySelector('.cl-stars')"):
        st=J("[...document.querySelectorAll('.cl-stars > *')].map(e=>e.tagName)")
        chk(st and all(t=='BUTTON' for t in st),'%s · las estrellas de valoración son <button>'%modo,st)
        antes=estado(pg)['rating']
        f=foco_en(pg,'.cl-stars > :nth-child(2)')
        pg.keyboard.press('Enter');W(600)
        chk(estado(pg)['rating']==2,'%s · Enter en la 2.ª estrella pone valoración 2 (antes %s)'%(modo,antes),estado(pg)['rating'])
        f=foco_en(pg,'.cl-stars > :nth-child(4)')
        pg.keyboard.press('Space');W(600)
        chk(estado(pg)['rating']==4,'%s · Espacio en la 4.ª estrella pone valoración 4'%modo,estado(pg)['rating'])
        # mismo resultado con clic
        J("document.querySelector('.cl-stars > :nth-child(2)').click()");W(500)
        chk(estado(pg)['rating']==2,'%s · el clic en la 2.ª estrella da el mismo resultado'%modo,estado(pg)['rating'])
    else:
        chk(False,'%s · se abre la ficha de cliente con estrellas'%modo)
    # Recorrido por las pantallas: ningún botón dentro de otro botón (el navegador sacaría el interior fuera y rompería el diseño)
    nest=[]
    for scr in ('dashboard','rentals','vehicles','contracts','biz','clients','agenda','owners','analytics','archive','recurring','multas'):
        J("s=>nav(s)",scr);W(450)
        n=J("""()=>{let n=0;document.querySelectorAll('button').forEach(b=>{let p=b.parentElement;while(p){if(p.tagName==='BUTTON'){n++;break}p=p.parentElement}});return n}""")
        # botón cerrado antes de tiempo: un .hoy-b o .al-bh que ya no está dentro de su fila
        fuera=J("""()=>[...document.querySelectorAll('#PC .hoy-b')].filter(b=>!b.closest('.dh-row')).length+[...document.querySelectorAll('#PC .al-bh,#PC .al-bs')].filter(b=>!b.closest('.al-gi')).length""")
        if n or fuera:nest.append((scr,n,fuera))
    for v in ('v2','v3','v4'):
        J("v=>openV(v)",v);W(450)
        fuera=J("[...document.querySelectorAll('#PC button button')].length")
        if fuera:nest.append(('detail '+v,fuera))
    chk(not nest,'%s · recorrido de pantallas: sin botones dentro de botones ni botones sacados de su fila'%modo,nest)
    # Filas de «Hoy» y de alertas del Resumen: siguen siendo div role=button porque llevan botones dentro
    J("nav('dashboard')");W(500)
    hoy=J("[...document.querySelectorAll('#PC .dh-sec.hoy .dh-row, #PC details.dh-al .al-gi')].map(e=>[e.tagName,e.getAttribute('role'),e.getAttribute('tabindex')])")
    chk(hoy and all(x[0]=='DIV' and x[1]=='button' and x[2]=='0' for x in hoy),'%s · filas de Hoy y alertas con botones dentro: div role=button tabindex=0'%modo,hoy)
    if hoy:
        f=foco_en(pg,'#PC .dh-sec.hoy .dh-row')
        if f:
            pg.keyboard.press('Enter');W(900)
            chk(estado(pg)['av'] or estado(pg)['sh'],'%s · Enter en una fila de Hoy abre el alquiler/coche'%modo,(estado(pg)['av'],estado(pg)['sh']))
            J("closeSheet()");W(300)

    # Propietarios: tarjeta con chips dentro (role=button) y chip convertido
    J("nav('owners')");W(600)
    ow=J("""()=>[...document.querySelectorAll('#PC [onclick*="openOwnerProfile"]')].map(e=>[e.tagName,e.getAttribute('role'),e.getAttribute('tabindex')])""")
    chk(ow and all(o[0]=='BUTTON' or (o[1]=='button' and o[2]=='0') for o in ow),'%s · tarjetas de propietario accesibles'%modo,ow)
    chk(anid(pg)==0,'%s · sin botones dentro de botones (Propietarios)'%modo,anid(pg))
    if ow and ow[0][0]!='BUTTON':
        f=foco_en(pg,'#PC [onclick*="openOwnerProfile"]')
        pg.keyboard.press('Enter');W(700)
        chk('Ana Propietaria' in estado(pg)['pc'] and J("!!document.querySelector('#PC .back')"),'%s · Enter en la tarjeta de propietario abre su perfil'%modo)
    # Espacio no desplaza la página cuando activa un role=button
    chk(not errs,'%s · 0 errores JS/CSP'%modo,errs[:5])
    ctx.close()

def run():
    guardian()
    with H.playwright() as p:
        br=H.launch(p)
        for w,h in ((390,844),(1280,800)):
            teclado(br,w,h)
        br.close()
    H.fin()

if __name__=='__main__':run()
