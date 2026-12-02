# Medidor de uso de data/main (A5a, #176): en Copia de seguridad se ve cuánto ocupa el documento frente a 1.000 KB, con
# avisos a 600 / 800 / 1000 KB. Solo se muestra: no cambia el guardado ni la copia v4. Datos de prueba inventados.
# Uso: python3 tests/test_main_size.py
import sys,os,re
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import harness as H
chk=H.chk
FULL='Datos del negocio en la nube'
with H.playwright() as p:
    br=H.launch(p)
    for theme in ('dark','light'):
        ctx,pg=H.open_app(br,theme=theme)
        J=lambda js,a=None:pg.evaluate(js,a)
        J("openBackup()");pg.wait_for_timeout(400)
        t=J("document.body.innerText")
        kb=J("Math.round(_jsonBytes(_cloudPayload((_loadedRev||0)+1))/1024)")
        m=re.search(r'Datos del negocio en la nube: (\d+) KB de 1\.000 KB \((\d+) %\)\. El límite del documento es 1 MB\.',t)
        chk(m is not None,'[%s] Aparece el medidor con KB de 1.000 KB, porcentaje y límite de 1 MB'%theme)
        chk(m and int(m.group(1))==kb,'[%s] Los KB coinciden con la medida de _cloudPayload'%theme,(m and m.group(1),kb))
        chk('se va llenando' not in t and 'Aviso: los datos ocupan' not in t and 'No se puede seguir guardando' not in t,'[%s] Con el tamaño normal no salen avisos'%theme)
        ov=J("(()=>{const w=document.documentElement.clientWidth;return [...document.querySelectorAll('.aj-ms')].every(e=>e.getBoundingClientRect().right<=w+1)})()")
        chk(ov,'[%s] El bloque no se sale por la derecha'%theme)
        J("closeSheet()");ctx.close()
    ctx,pg=H.open_app(br)
    J=lambda js,a=None:pg.evaluate(js,a)
    H0=lambda b:J("b=>_mainSizeNote(b*1024).replace(/<[^>]+>/g,'|')",b)
    a=H0(599);chk('KB de 1.000 KB (59 %)' in a or '(60 %)' in a,'599 KB: solo la línea del medidor',a)
    chk('llenando' not in a and 'Aviso' not in a,'599 KB: sin aviso')
    a=H0(600);chk('El documento se va llenando. Cuando se acerque a 800 KB convendrá revisar el historial. El límite es 1 MB.' in a and 'Aviso' not in a,'600 KB: texto discreto')
    a=H0(799);chk('se va llenando' in a and 'Aviso' not in a,'799 KB: aún discreto')
    a=H0(800);chk('Aviso: los datos ocupan 800 KB. El límite es 1 MB; conviene exportar una copia y revisar el historial.' in a and 'llenando' not in a,'800 KB: aviso')
    a=H0(999);chk('Aviso: los datos ocupan 999 KB' in a and 'No se puede' not in a,'999 KB: aviso')
    a=H0(1000);chk('No se puede seguir guardando: los datos ocupan 1000 KB y el límite del documento es 1 MB. Exporta una copia y reduce el historial antes de seguir.' in a and 'Aviso' not in a,'1000 KB: bloqueo')
    chk('rchiv' not in H0(1000),'No promete archivar')
    ctx.close();br.close()
H.fin()
