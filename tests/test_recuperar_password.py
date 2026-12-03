# B4: «He olvidado la contraseña» con sendPasswordResetEmail, sin revelar si el correo existe.
# Uso: python3 tests/test_recuperar_password.py
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk

# Auth en singleton, sin sesión, con sendPasswordResetEmail configurable
STUB=H.STUB.replace(
    "auth(){return{onAuthStateChanged(cb){window.__AUTHCB=cb;setTimeout(()=>cb({uid:'demo'}),30)},signOut(){},signInWithEmailAndPassword(){return Promise.reject()}}}",
    "auth(){if(!window.__AUTH){window.__AUTH={"
    "onAuthStateChanged(cb){window.__AUTHCB=cb;setTimeout(()=>cb(null),30)},"
    "signOut(){},signInWithEmailAndPassword(){return Promise.reject()},"
    "sendPasswordResetEmail(e){window.__RESETS=(window.__RESETS||[]).concat([e]);"
    "const r=window.__RESET_RES||{ok:true};"
    "const d=window.__RESET_DELAY||0;"
    "const done=()=>r.ok?Promise.resolve():Promise.reject(Object.assign(new Error(r.msg||'err'),{code:r.code||'auth/unknown'}));"
    "return d?new Promise((ok,ko)=>setTimeout(()=>done().then(ok,ko),d)):done();}"
    "};}return window.__AUTH;}"
)

if STUB==H.STUB: raise SystemExit('test_recuperar_password: el reemplazo del stub de auth no coincidió con tests/harness.py')
OKMSG='Si esa cuenta existe, te hemos enviado un correo para restablecer la contraseña.'

with H.playwright() as p:
    br=H.launch(p)
    for theme in ('dark','light'):
        ctx=H.new_context(br,stub=STUB)
        ctx.add_init_script("localStorage.setItem('wg_theme','%s');"%theme)
        pg=ctx.new_page()
        errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('file://'+H.INDEX);pg.wait_for_timeout(800)
        vis=pg.evaluate("""()=>{const s=document.getElementById('loginScreen');
          const b=[...document.querySelectorAll('#loginScreen button')].map(x=>x.textContent.trim());
          const r=s&&getComputedStyle(s).display!=='none';
          return {visible:!!r,botones:b,err:((document.getElementById('loginError')||{}).textContent||'')};}""")
        chk(vis['visible'],f'{theme}: se ve la pantalla de entrada',vis)
        chk('He olvidado la contraseña' in vis['botones'],f'{theme}: el botón de recuperar está en el login',vis['botones'])
        # Sin email
        pg.click('button:has-text("He olvidado la contraseña")')
        pg.wait_for_timeout(200)
        t=pg.evaluate("document.getElementById('loginError').textContent")
        chk(t=='Introduce tu email para recuperar la contraseña',f'{theme}: sin email pide el correo',t)
        # Éxito (correo existente o no: mismo texto)
        pg.fill('#loginEmail','ana@ejemplo.es')
        pg.evaluate("window.__RESETS=[];window.__RESET_RES={ok:true}")
        pg.click('button:has-text("He olvidado la contraseña")')
        pg.wait_for_timeout(300)
        r=pg.evaluate("""()=>({msg:document.getElementById('loginError').textContent,
          color:getComputedStyle(document.getElementById('loginError')).color,
          envios:window.__RESETS})""")
        chk(r['msg']==OKMSG and r['envios']==['ana@ejemplo.es'],
            f'{theme}: si el envío va bien, mensaje genérico y se llama a sendPasswordResetEmail',r)
        # F1: envío lento y 3 toques seguidos → una sola llamada; el botón se deshabilita
        im=pg.evaluate("""()=>{
          window.__RESETS=[];window.__RESET_RES={ok:true};window.__RESET_DELAY=800;
          doResetPassword();doResetPassword();doResetPassword();
          const b=document.getElementById('loginResetBtn'),e=document.querySelector('#loginScreen .btn-pri');
          const br=b.getBoundingClientRect(),er=e.getBoundingClientRect();
          return {n:window.__RESETS.length,disabled:!!b.disabled,h:Math.round(br.height),hEntrar:Math.round(er.height)};}""")
        chk(im['n']==1 and im['disabled'],
            f'{theme}: con Auth lento, 3 toques lanzan una sola llamada y el botón queda deshabilitado',im)
        chk(im['h']==im['hEntrar'] and im['h']>=48,
            f'{theme}: el botón de recuperar mide lo mismo que «Entrar» (--tap, 48 px)',im)
        pg.wait_for_timeout(1000)
        af=pg.evaluate("""()=>({n:window.__RESETS.length,disabled:!!document.getElementById('loginResetBtn').disabled,
          msg:document.getElementById('loginError').textContent})""")
        chk(af['n']==1 and not af['disabled'] and af['msg']==OKMSG,
            f'{theme}: al terminar el envío lento se rehabilita el botón y el mensaje es el de siempre',af)
        pg.evaluate("window.__RESET_DELAY=0")
        # user-not-found: el mismo mensaje (no revela que no existe)
        pg.evaluate("window.__RESETS=[];window.__RESET_RES={ok:false,code:'auth/user-not-found'}")
        pg.click('button:has-text("He olvidado la contraseña")')
        pg.wait_for_timeout(300)
        r2=pg.evaluate("""()=>({msg:document.getElementById('loginError').textContent,envios:window.__RESETS})""")
        chk(r2['msg']==OKMSG and r2['envios']==['ana@ejemplo.es'],
            f'{theme}: si el correo no existe, el mismo mensaje genérico',r2)
        # invalid-email: sí se puede decir que el formato no vale (no revela existencia)
        pg.fill('#loginEmail','no-es-un-email')
        pg.evaluate("window.__RESETS=[];window.__RESET_RES={ok:false,code:'auth/invalid-email'}")
        pg.click('button:has-text("He olvidado la contraseña")')
        pg.wait_for_timeout(300)
        r3=pg.evaluate("document.getElementById('loginError').textContent")
        chk(r3=='Email no válido',f'{theme}: un email mal formado se avisa sin hablar de si existe',r3)
        chk(not errs,f'{theme}: sin errores JS',errs[:3])
        ctx.close()
H.fin()
