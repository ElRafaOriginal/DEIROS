# PR 20 · Menos avisos del navegador: diálogos propios (uiAlert / uiConfirm / uiPrompt) en lugar de alert / confirm / prompt.
#  · Guardián: falla si aparecen alert( / confirm( / prompt( nativos nuevos en index.html y js/*.js fuera de las excepciones documentadas
#    (ignorando comentarios y nombres propios como uiConfirm().
#  · Navegador (390 y 1280 px, diálogos propios activados con window.__uiDialogsReal): borrar cliente, borrar alquiler (con fotos), borrar coche y cerrar sesión:
#    cancelar → no pasa nada; confirmar → se ejecuta. Escape cancela, foco inicial en Cancelar en los destructivos, retorno de foco, botón de peligro marcado,
#    texto ≥ 12 px, botones ≥ 44 px, sin desbordes, cola de diálogos, uiPrompt y uiAlert, 0 errores JS/CSP.
#  · Compatibilidad: sin __uiDialogsReal, en el navegador de pruebas se siguen usando los avisos nativos que sustituyen las pruebas existentes.
# Datos de PRUEBA, Firebase simulado. Uso: python3 tests/test_dialogos_accesibles.py
import sys,os,re,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
REPO=H.REPO
CAPTURAS=os.environ.get('DEIROS_CAPTURAS','')

# Excepciones nativas documentadas (fichero, fragmento de la línea): solo el puente de compatibilidad con las pruebas automáticas.
EXCEPCIONES=[
    ('js/datos_clientes.js','window.confirm(msg)'),  # uiConfirm: en pruebas (navigator.webdriver) delega en el confirm nativo que sustituye cada prueba
    ('js/datos_clientes.js','window.prompt(msg'),    # uiPrompt: igual, delega en el prompt nativo en pruebas
    ('js/datos_clientes.js','window.alert(msg)'),     # uiAlert: igual, delega en el alert nativo (el que sustituye cada prueba) en pruebas
    # uiAlert delega con _uiNative.alert.call(window,msg): no contiene «alert(», así que no necesita excepción
]
NATIVO=re.compile(r'(?<![\w$.])(?:window\s*\.\s*)?(alert|confirm|prompt)\s*\(')

def sin_comentarios(src):
    """Quita comentarios // y /* */ respetando cadenas y plantillas; conserva los saltos de línea."""
    out=[];i=0;n=len(src);q=None
    while i<n:
        c=src[i]
        if q:
            out.append(c)
            if c=='\\' and i+1<n:out.append(src[i+1]);i+=2;continue
            if c==q:q=None
            i+=1;continue
        if c in ('"',"'",'`'):q=c;out.append(c);i+=1;continue
        if src.startswith('//',i):
            j=src.find('\n',i);i=n if j<0 else j;continue
        if src.startswith('/*',i):
            j=src.find('*/',i+2);j=n if j<0 else j+2
            out.append('\n'*src.count('\n',i,j));i=j;continue
        if src.startswith('<!--',i):
            j=src.find('-->',i+4);j=n if j<0 else j+3
            out.append('\n'*src.count('\n',i,j));i=j;continue
        out.append(c);i+=1
    return ''.join(out)

def guardian():
    files=['index.html']+sorted('js/'+f for f in os.listdir(os.path.join(REPO,'js')) if f.endswith('.js'))
    malos=[];usadas=set()
    for f in files:
        src=sin_comentarios(open(os.path.join(REPO,f),encoding='utf-8').read())
        for ln,line in enumerate(src.split('\n'),1):
            for m in NATIVO.finditer(line):
                exc=[e for e in EXCEPCIONES if e[0]==f and e[1] in line]
                if exc:usadas.add(exc[0]);continue
                malos.append('%s:%d %s'%(f,ln,line.strip()[:120]))
    chk(not malos,'Guardián · sin alert/confirm/prompt nativos fuera de las excepciones documentadas',malos)
    chk(len(usadas)==len(EXCEPCIONES),'Guardián · las excepciones documentadas siguen existiendo (si no, quítalas de la lista)',sorted(set(EXCEPCIONES)-usadas))
    prueba="uiConfirm('a');foo.confirm();xalert(1); // confirm('c')\n/* alert(2) */\nif(!confirm('b'))return;window.prompt('p');"
    hits=[m.group(1) for m in NATIVO.finditer(sin_comentarios(prueba))]
    chk(hits==['confirm','prompt'],'Guardián · detecta nativos y no confunde uiConfirm, métodos ni comentarios',hits)

def abrir(br,w,h,real=True):
    errs=[]
    ctx=H.new_context(br,viewport={'width':w,'height':h},errs=errs)
    ex="window.__uiDialogsReal=true;" if real else ""
    ctx.add_init_script(H.init_script(None,'dark',ex))
    ctx.add_init_script(H.FAKE)
    pg=ctx.new_page()
    nativos=[];pg.on('dialog',lambda d:(nativos.append(d.type),d.dismiss()))
    pg.goto('file://'+H.INDEX);pg.wait_for_timeout(2500);pg.evaluate(H.MT_LOCAL)
    return ctx,pg,errs,nativos

def dlg(pg):
    return pg.evaluate("""()=>{const o=document.getElementById('uiDlg');if(!o)return null;const b=o.querySelector('[role]');
      const bs=[...o.querySelectorAll('button')];const a=document.activeElement;
      return {role:b.getAttribute('role'),modal:b.getAttribute('aria-modal'),lab:!!document.getElementById(b.getAttribute('aria-labelledby')),
        txt:o.querySelector('.ui-dlg-txt').textContent,btns:bs.map(x=>({t:x.textContent,cls:x.className,pel:x.getAttribute('data-peligro'),h:Math.round(x.getBoundingClientRect().height),fs:parseFloat(getComputedStyle(x).fontSize)})),
        foco:a?a.textContent:null,fsTxt:parseFloat(getComputedStyle(o.querySelector('.ui-dlg-txt')).fontSize),fsH:parseFloat(getComputedStyle(o.querySelector('h3')).fontSize),
        sw:document.documentElement.scrollWidth,vw:innerWidth,bw:Math.round(o.querySelector('div').getBoundingClientRect().width)}}""")

def boton(pg,txt):
    pg.click('#uiDlg button:text-is("%s")'%txt)

def captura(pg,nombre):
    if CAPTURAS:pg.screenshot(path=os.path.join(CAPTURAS,nombre))

def flujos(br,w,h):
    modo='%d px'%w
    ctx,pg,errs,nativos=abrir(br,w,h);J=pg.evaluate;W=pg.wait_for_timeout
    chk(J("navigator.webdriver===true&&window.__uiDialogsReal===true"),'%s · prueba con diálogos propios activados'%modo)

    # ── Borrar cliente ──
    J("_clientDetail='c2';nav('clients');renderClientDetail(document.getElementById('PC'))");W(500)
    J("document.querySelector('#PC .al-dz button').focus();deleteClient('c2');0");W(300)
    d=dlg(pg)
    chk(d is not None,'%s · borrar cliente abre el diálogo propio'%modo,d)
    if d:
        chk(d['role']=='alertdialog' and d['modal']=='true' and d['lab'],'%s · diálogo con role=alertdialog, aria-modal y aria-labelledby'%modo,d)
        chk('Eliminar este cliente' in d['txt'],'%s · texto de la confirmación de siempre'%modo,d['txt'][:80])
        chk(d['foco']=='Cancelar','%s · foco inicial en Cancelar (destructivo)'%modo,d['foco'])
        ok=[b for b in d['btns'] if b['t']=='Aceptar']
        chk(bool(ok) and 'btn-dang' in ok[0]['cls'] and ok[0]['pel']=='1','%s · botón de aceptar marcado como peligro'%modo,d['btns'])
        chk(all(b['h']>=44 for b in d['btns']),'%s · botones del diálogo ≥ 44 px'%modo,d['btns'])
        chk(all(b['fs']>=12 for b in d['btns']) and d['fsTxt']>=12 and d['fsH']>=12,'%s · texto del diálogo ≥ 12 px'%modo,d)
        chk(d['sw']<=d['vw']+1 and d['bw']<=d['vw'],'%s · diálogo sin desborde horizontal'%modo,d)
        captura(pg,'dialogo-borrar-cliente-%d.png'%w)
    pg.keyboard.press('Tab');f1=J("document.activeElement.textContent")
    pg.keyboard.press('Tab');f2=J("document.activeElement.textContent")
    chk(f1=='Aceptar' and f2=='Cancelar','%s · Tab atrapado dentro del diálogo'%modo,[f1,f2])
    boton(pg,'Cancelar');W(300)
    chk(dlg(pg) is None and J("CL.some(c=>c.id==='c2')"),'%s · borrar cliente: Cancelar no borra'%modo)
    foco=J("document.activeElement?document.activeElement.textContent.trim():''")
    chk('Eliminar cliente' in foco,'%s · al cerrar vuelve el foco al botón que lo abrió'%modo,foco)
    J("deleteClient('c2');0");W(300)
    pg.keyboard.press('Escape');W(300)
    chk(dlg(pg) is None and J("CL.some(c=>c.id==='c2')"),'%s · borrar cliente: Escape cancela y no borra'%modo)
    J("deleteClient('c2');0");W(300)
    boton(pg,'Aceptar');W(600)
    chk(dlg(pg) is None and not J("CL.some(c=>c.id==='c2')"),'%s · borrar cliente: Aceptar lo elimina'%modo)

    # ── Borrar alquiler con fotos (pide confirmación) ──
    J("openV('v4');showBookingById('b4')");W(700)
    J("_fx.A[_fxAid('b4','entrega')]={fotos:[{id:'f1'}]}")
    J("deleteBooking('b4');0");W(900)
    d=dlg(pg)
    chk(d is not None and 'Eliminar el alquiler' in d['txt'],'%s · borrar alquiler con fotos abre el diálogo propio'%modo,d)
    if d:
        chk(d['foco']=='Cancelar','%s · borrar alquiler: foco inicial en Cancelar'%modo,d['foco'])
        captura(pg,'dialogo-borrar-alquiler-%d.png'%w)
        boton(pg,'Cancelar')
    W(400)
    chk(J("V.find(v=>v.id==='v4').bookings.some(b=>b.id==='b4')"),'%s · borrar alquiler: Cancelar no borra'%modo)
    J("showBookingById('b4')");W(600)
    J("deleteBooking('b4');0");W(900)
    if dlg(pg):boton(pg,'Aceptar')
    W(700)
    chk(not J("V.find(v=>v.id==='v4').bookings.some(b=>b.id==='b4')"),'%s · borrar alquiler: Aceptar lo elimina'%modo)

    # ── Borrar coche (hoja propia de confirmación, como siempre) ──
    J("closeSheet();openV('v2');deleteV('v2')");W(800)
    chk(J("document.getElementById('SH').classList.contains('open')&&document.getElementById('SC').textContent.includes('Eliminar definitivamente')"),'%s · borrar coche: abre la hoja de confirmación'%modo)
    captura(pg,'borrar-coche-%d.png'%w)
    J("[...document.querySelectorAll('#SC button')].find(b=>b.textContent.trim()==='Cancelar').click()");W(400)
    chk(J("V.some(v=>v.id==='v2')") and not J("document.getElementById('SH').classList.contains('open')"),'%s · borrar coche: Cancelar no borra'%modo)
    J("deleteV('v2')");W(800)
    J("confirmDelete('v2')");W(600)
    chk(not J("V.some(v=>v.id==='v2')"),'%s · borrar coche: Eliminar definitivamente lo borra'%modo)

    # ── Cola: dos confirmaciones seguidas no se pisan ──
    J("window.__r1=uiConfirm('¿Eliminar la temporada «PRUEBA»?');window.__r2=uiConfirm('¿Continuar igualmente?');0");W(300)
    d=dlg(pg);chk(bool(d) and 'temporada' in d['txt'] and J("document.querySelectorAll('#uiDlg').length")==1,'%s · cola: se muestra una sola confirmación'%modo,d)
    boton(pg,'Cancelar');W(200)
    d=dlg(pg);chk(bool(d) and 'Continuar' in d['txt'],'%s · cola: después aparece la siguiente'%modo,d)
    if d:
        chk(d['foco']=='Aceptar','%s · confirmación no destructiva: foco inicial en Aceptar'%modo,d['foco'])
        ok=[b for b in d['btns'] if b['t']=='Aceptar'];chk(bool(ok) and 'btn-pri' in ok[0]['cls'],'%s · confirmación no destructiva: botón normal'%modo,d['btns'])
        boton(pg,'Aceptar')
    W(200)
    chk(J("Promise.all([window.__r1,window.__r2]).then(r=>JSON.stringify(r))")=='[false,true]' and dlg(pg) is None,'%s · cola: cada respuesta llega a su llamada'%modo)

    # ── uiPrompt ──
    J("window.__rp=uiPrompt('Motivo de la retención de la fianza:','PRUEBA motivo');0");W(300)
    chk(J("!!document.querySelector('#uiDlg input')&&document.activeElement===document.querySelector('#uiDlg input')"),'%s · uiPrompt: campo de texto con foco'%modo)
    captura(pg,'dialogo-prompt-%d.png'%w)
    pg.keyboard.press('Escape');W(200)
    chk(J("window.__rp.then(r=>String(r))")=='null','%s · uiPrompt: Escape devuelve null (como cancelar)'%modo)
    J("window.__rp=uiPrompt('Motivo de la retención de la fianza:','');0");W(300)
    pg.keyboard.type('PRUEBA golpe')
    pg.keyboard.press('Enter');W(200)
    chk(J("window.__rp")=='PRUEBA golpe','%s · uiPrompt: Enter devuelve el texto'%modo,J("window.__rp"))

    # ── uiAlert ──
    J("uiAlert('PRUEBA aviso\\nSegunda línea')");W(300)
    a=J("""(()=>{const e=document.getElementById('uiAlertToast');if(!e)return null;const b=e.querySelector('button');return {role:e.getAttribute('role'),txt:e.querySelector('.grow').textContent,h:Math.round(b.getBoundingClientRect().height),fs:parseFloat(getComputedStyle(e.querySelector('.grow')).fontSize),sw:document.documentElement.scrollWidth,vw:innerWidth}})()""")
    chk(bool(a) and a['role']=='alert' and 'Segunda línea' in a['txt'],'%s · uiAlert muestra el aviso propio'%modo,a)
    if a:
        chk(a['h']>=44 and a['fs']>=12 and a['sw']<=a['vw']+1,'%s · aviso propio: botón ≥ 44 px, texto ≥ 12 px, sin desborde'%modo,a)
        captura(pg,'aviso-propio-%d.png'%w)
        pg.click('#uiAlertToast button');W(200)
        chk(not J("!!document.getElementById('uiAlertToast')"),'%s · aviso propio: «Entendido» lo cierra'%modo)

    # ── Descartar cambios de un formulario (velo de la hoja) ──
    J("nav('vehicles');openAddV()");W(600)
    J("_shG=true;_shDirty=true;_shTryClose();0");W(300)
    d=dlg(pg);chk(bool(d) and 'Descartar cambios' in d['txt'],'%s · cerrar formulario a medias pregunta con el diálogo propio'%modo,d)
    pg.keyboard.press('Escape');W(300)
    chk(J("document.getElementById('SH').classList.contains('open')"),'%s · descartar cambios: Escape mantiene el formulario abierto'%modo)
    J("_shTryClose();0");W(300)
    if dlg(pg):boton(pg,'Aceptar')
    W(300)
    chk(not J("document.getElementById('SH').classList.contains('open')"),'%s · descartar cambios: Aceptar cierra el formulario'%modo)

    # ── Cerrar sesión ── (el acceso simulado no cierra sesión: se cuenta la llamada a auth.signOut, como en test_limpiezas_auditoria)
    J("window.__SO=0;auth.signOut=()=>{window.__SO=(window.__SO||0)+1;return Promise.resolve();};")
    J("doLogout()");W(500)
    chk(J("document.getElementById('SC').textContent.includes('Cerrar sesión')"),'%s · cerrar sesión: abre su hoja de confirmación'%modo)
    captura(pg,'cerrar-sesion-%d.png'%w)
    J("[...document.querySelectorAll('#SC button')].find(b=>b.textContent.trim()==='Cancelar').click()");W(400)
    chk(J("_uid==='demo'") and not J("document.getElementById('loginScreen')&&document.getElementById('loginScreen').style.display!=='none'"),'%s · cerrar sesión: Cancelar mantiene la sesión'%modo,J("_uid"))
    J("doLogout()");W(500)
    J("[...document.querySelectorAll('#SC button')].find(b=>b.textContent.trim()==='Cerrar sesión').click()");W(1500)
    chk(J("window.__SO||0")>=1,'%s · cerrar sesión: confirmar cierra la sesión (se llama a signOut)'%modo,J("window.__SO||0"))
    chk(not nativos,'%s · no apareció ningún aviso nativo del navegador'%modo,nativos)
    chk(not errs,'%s · 0 errores JS/CSP'%modo,errs[:5])
    ctx.close()

def compat(br):
    ctx,pg,errs,nativos=abrir(br,390,844,real=False);J=pg.evaluate;W=pg.wait_for_timeout
    J("window.__CF=[];window.confirm=m=>{__CF.push(m);return false;};window.__AL=[];window.alert=m=>{__AL.push(m)};")
    J("deleteClient('c3');0");W(400)
    chk(J("__CF.length===1") and J("CL.some(c=>c.id==='c3')") and dlg(pg) is None,'Compatibilidad · en pruebas, uiConfirm usa el confirm sustituido por la prueba (cancelar no borra)',J("__CF"))
    J("uiAlert('PRUEBA')")
    chk('PRUEBA' in J("__AL"),'Compatibilidad · en pruebas, uiAlert usa el alert sustituido por la prueba',J("__AL"))
    ctx.close()

def run():
    guardian()
    with H.playwright() as p:
        br=H.launch(p)
        for w,h in ((390,844),(1280,800)):
            flujos(br,w,h)
        compat(br)
        br.close()
    H.fin()

if __name__=='__main__':run()
