#!/usr/bin/env python3
# Ejecuta TODAS las pruebas de DEIROS Fleet contra el index.html del repo y da un resumen por fichero.
#   python3 tests/run_all.py              → todas (unos 6–8 min con 3 a la vez)
#   python3 tests/run_all.py --rapido     → lo esencial (unos 1–2 min)
#   python3 tests/run_all.py test_cobros test_copia   → solo esas
#   opciones: --jobs N (pruebas a la vez; por defecto 3), --serie (una detrás de otra)
# Antes de las pruebas pasa la comprobación de siempre (.claude/scripts/check_index.py: CRLF y sintaxis de los <script>).
# La salida completa de cada prueba queda en tests/.resultados/<prueba>.log. Sale con 0 si todo está OK.
import os,sys,re,time,subprocess,concurrent.futures as cf
T=os.path.dirname(os.path.abspath(__file__));REPO=os.path.dirname(T)
sys.path.insert(0,T)
import vendor
INDEX=os.path.abspath(os.environ.get('DEIROS_INDEX') or os.path.join(REPO,'index.html'))
# (fichero, argumentos, ¿en --rapido?) — de más lenta a más rápida, para repartir mejor
TODAS=[('test_galeria.py',[],False),('test_matriculas.py',[],False),('test_fotos_actas.py',[],False),('test_fotos_memoria.py',[],False),('test_pantallas.py',[],False),('test_enviar.py',[],False),
       ('test_actas_pdf.py',[],False),('test_actas_km_combustible.py',[],False),('test_copia_fotos.py',[],False),('test_resenas.py',[],False),('test_entrega_extra.py',[],False),
       ('test_teclado.py',[],False),('test_cobros.py',[],True),('test_devolucion.py',[],True),('test_retraso.py',[],True),('test_copia.py',[],True),
       ('test_pdfs.py',[],True),('test_pdf_textos.py',[],True),('test_cifras_cancelados.py',[],True),('test_dinero_cancelados.py',[],True),('test_edad.py',[],True),
       ('test_comision.py',[],True),('test_ampliacion.py',[],True),('test_ampliacion_cobro.py',[],True),('test_ampliacion_extras.py',[],True),('test_reparacion.py',[],True),('test_informes_kpi.py',[],True),('test_duracion.py',[],True),('test_rentabilidad_plataforma.py',[],True),('test_inicio.py',[],False),
('test_fianzas_porcobrar.py',[],False),('test_analitica_cifras.py',[],True),('test_analitica_pantalla.py',[],False),('test_analitica_pdf.py',[],True),('test_analitica_anual.py',[],True),('test_presupuestos_estado.py',[],True),('test_presupuesto_convertir.py',[],True),('test_convertir_datos.py',[],True),('test_avisos_edad.py',[],True),('test_fianza_ingreso.py',[],True),('test_fianza_ficha.py',[],True),('test_pdf_nombres.py',[],True),('test_pdf_margenes.py',[],True),('test_guardado_reintento.py',[],True),('test_pdf_no_suma.py',[],True),('test_recuperar_password.py',[],True),('test_giro_pantalla.py',[],True),('test_codigo_muerto.py',[],True),('test_zoom_letra.py',[],True),('test_empresa_nube.py',[],True),('test_contrato_comision.py',[],True),('test_main_size.py',[],True),('test_archivo.py',[],True),('test_csp.py',[],True),('test_supresion_cliente.py',[],True),('test_flujo_completo.py',[],False)]
TODAS+=[('test_km_incluidos.py',[],True)] # km incluidos (13/12/2026): línea aparte para no chocar con otras PR
TODAS+=[('test_km_30dias.py',[],True)] # km incluidos: cada 30 días = 3.000 km (14/12/2026)
TODAS+=[('test_matriculas_guardar.py',[],False)] # matrículas: recuadros guardados en la galería (#172, PR 2)
TODAS+=[('test_datos_ocultos.py',[],True)] # datos personales ocultos en las fichas (15/12/2026)
TODAS+=[('test_extras_retirados.py',[],True)] # 4 extras retirados y carnet con 2 años (20/12/2026)
TODAS+=[('test_cobros_sueltos.py',[],True)] # cobros sueltos (#218): importe + forma + fecha, lista e IVA por forma y mes del cobro
TODAS+=[('test_presupuesto_ocupado.py',[],True)] # presupuesto con coche ocupado (17/12/2026): avisa sin bloquear; convertir no crea solapes
TODAS+=[('test_presupuesto_amovens.py',[],True)] # convertir con el coche reservado en Amovens: cancela la reserva y apunta la penalización (17/12/2026, PR 2)
TODAS+=[('test_tarifa.py',[],True)] # tarifa por tramos de deiros.net por defecto en alquiler y presupuesto (18/12/2026)
TODAS+=[('test_tarifa_ampliar.py',[],True)] # ampliar con la tarifa: min(€/día del contrato, tramo de la duración nueva × 1,10) (18/12/2026, PR 2)
TODAS+=[('test_estado_cuenta.py',[],True)] # estado de cuenta del cliente: lo que debe en todos los coches, ficha, hoja, «Por cobrar» y PDF (18/12/2026)
TODAS+=[('test_direcciones.py',[],True)] # direcciones con sugerencias de CartoCiudad (simulado) y formato único (20/12/2026)
TODAS+=[('test_iva_negocio.py',[],True)] # IVA en Negocio según la forma de pago (#202); se añade a run_all en la PR 1 (auditoría I3)
TODAS+=[('test_iva_metodo.py',[],True)] # forma de pago por alquiler, ampliación y extra (#202)
TODAS+=[('test_iva_dividido.py',[],True)] # pago dividido (#203)
TODAS+=[('test_comision_decimal.py',[],True)] # % de comisión con decimales (PR 1, auditoría I1)
TODAS+=[('test_buscador_alquileres.py',[],True)] # PR 7: buscador de alquileres (nombre, matrícula, DNI, fechas; incluye archivados)
TODAS+=[('test_iva_trimestral.py',[],True)] # PR 8: resumen trimestral de IVA para la gestoría (PDF y Excel)
TODAS+=[('test_multas.py',[],True)] # PR 9: gestión de multas (alta, localización del conductor, identificación, fianza, copia v4)
TODAS+=[('test_firma.py',[],True)] # PR 10: firma en pantalla del contrato y del acta
TODAS+=[('test_mantenimiento_bloqueos.py',[],True)] # PR 11: mantenimiento más claro y bloqueo de varios días
TODAS+=[('test_cierre_propietarios.py',[],True)] # PR 12: cierre de mes con propietarios
TODAS+=[('test_claridad_12px.py',[],True)] # PR 13: claridad de textos, menús, «Antes de entregar» y letra mínima 12 px
TODAS+=[('test_calendario_ics.py',[],True)] # PR 14: entregas y devoluciones en el calendario del móvil (.ics)
RAPIDO=[(f,a,r) for f,a,r in TODAS if r]+[('test_pantallas.py',['--rapido'],True)]
def args():
    a=sys.argv[1:];o={'rapido':'--rapido' in a,'jobs':3,'solo':[]}
    if '--serie' in a:o['jobs']=1
    if '--jobs' in a:o['jobs']=max(1,int(a[a.index('--jobs')+1]))
    o['solo']=[x if x.endswith('.py') else x+'.py' for x in a if x.startswith('test_')]
    return o
def check_index():
    ck=os.path.join(REPO,'.claude','scripts','check_index.py')
    if not os.path.isfile(ck):return None,'(no está .claude/scripts/check_index.py)'
    r=subprocess.run([sys.executable,ck,INDEX],capture_output=True,text=True)
    return r.returncode==0,(r.stdout+r.stderr).strip()
def run(f,extra):
    os.makedirs(os.path.join(T,'.resultados'),exist_ok=True)
    log=os.path.join(T,'.resultados',f[:-3]+('-rapido' if extra else '')+'.log')
    t0=time.time()
    try:
        r=subprocess.run([sys.executable,'-u',os.path.join(T,f)]+extra,capture_output=True,text=True,timeout=480,env=dict(os.environ,DEIROS_INDEX=INDEX),cwd=REPO)
        out=r.stdout+('\n'+r.stderr if r.stderr.strip() else '');code=r.returncode
    except subprocess.TimeoutExpired as e:
        out=(e.stdout or b'').decode('utf-8','replace') if isinstance(e.stdout,bytes) else (e.stdout or '');out+='\nTIEMPO AGOTADO (8 min)';code=-1
    open(log,'w',encoding='utf-8').write(out)
    m=re.search(r'RESUMEN: (\d+) OK, (\d+) fallos',out)
    nok,nbad=(int(m.group(1)),int(m.group(2))) if m else (0,0)
    fallos=[l for l in out.splitlines() if l.startswith('FALLO')]
    if not m:fallos.append('La prueba no terminó (ver %s): %s'%(os.path.relpath(log,REPO),(out.strip().splitlines() or ['sin salida'])[-1][:200]))
    return {'f':f+(' '+' '.join(extra) if extra else ''),'ok':nok,'bad':nbad if m else max(1,nbad),'t':time.time()-t0,'code':code,'fallos':fallos,'log':log}
def main():
    o=args();t0=time.time()
    print('DEIROS Fleet · pruebas contra %s'%os.path.relpath(INDEX,os.getcwd()))
    falta=vendor.ensure(verbose=False)
    if falta:print('AVISO · falta en tests/.cache: %s (ver tests/README.md, «Red»)'%', '.join(falta))
    ok,txt=check_index()
    print('\n── Comprobación de index.html (CRLF y sintaxis) ──\n'+txt)
    lista=RAPIDO if o['rapido'] else TODAS
    if o['solo']:lista=[x for x in TODAS+RAPIDO if x[0] in o['solo']][:len(o['solo'])]
    print('\n── %d pruebas%s, %d a la vez ──'%(len(lista),' (rápidas)' if o['rapido'] else '',o['jobs']),flush=True)
    res=[]
    with cf.ThreadPoolExecutor(max_workers=o['jobs']) as ex:
        fut={ex.submit(run,f,a):f for f,a,_ in lista}
        for x in cf.as_completed(fut):
            r=x.result();res.append(r)
            print('%-5s %-34s %4d OK %3d fallos  %5.0f s'%('OK' if r['bad']==0 and r['code']==0 else 'FALLO',r['f'],r['ok'],r['bad'],r['t']),flush=True)
    orden=[f+(' '+' '.join(a) if a else '') for f,a,_ in lista];res.sort(key=lambda r:orden.index(r['f']))
    tot_ok=sum(r['ok'] for r in res);tot_bad=sum(r['bad'] for r in res)
    print('\n════════ RESUMEN ════════')
    print('%-36s %6s %7s %7s'%('Fichero','OK','Fallos','Tiempo'))
    print('%-36s %6s %7s %7s'%('check_index.py (CRLF y sintaxis)','sí' if ok else ('—' if ok is None else 'NO'),'0' if ok!=False else '1',''))
    for r in res:print('%-36s %6d %7d %6.0fs'%(r['f'],r['ok'],r['bad'],r['t']))
    print('%-36s %6d %7d %6.0fs'%('TOTAL',tot_ok,tot_bad+(1 if ok is False else 0),time.time()-t0))
    malos=[r for r in res if r['bad'] or r['code']!=0]
    if malos or ok is False:
        print('\nFALLOS:')
        if ok is False:print('  check_index.py: '+txt.splitlines()[-1])
        for r in malos:
            for l in r['fallos'][:15]:print('  %s: %s'%(r['f'],l[:300]))
            print('  (salida completa: %s)'%os.path.relpath(r['log'],REPO))
        print('\nRESULTADO: CON FALLOS');sys.exit(1)
    print('\nRESULTADO: TODO OK (%d comprobaciones, sin errores JS)'%tot_ok);sys.exit(0)
TODAS+=[('test_documentos_coche.py',[],True)] # PR 15: documentos del coche en la nube (A7)
TODAS+=[('test_tarifas_temporada.py',[],True)] # PR 16: tarifas por temporada y por coche (A8)
TODAS+=[('test_danos_coche.py',[],True)] # PR 17: marcar daños en un dibujo del coche (A10)
TODAS+=[('test_dos_dispositivos.py',[],True)] # PR 18: protección al usar la app en dos dispositivos (I5)
TODAS+=[('test_limpiezas_auditoria.py',[],True)] # PR 19: limpiezas de auditoría (M2, M3, M4, M11, M12 y EXTRAS_CAT)
TODAS+=[('test_dialogos_accesibles.py',[],True)] # PR 20: diálogos propios en lugar de alert/confirm/prompt
TODAS+=[('test_botones_accesibles.py',[],True)] # PR 20b: botones accesibles en lugar de div/span con onclick (M8)
TODAS+=[('test_sin_textos_explicativos.py',[],True)] # PR 22: quitar textos explicativos que sobran
TODAS+=[('test_pdf_analitica_roi.py',[],True)] # PR 23: porcentaje de beneficio total y ROI de vehículos en propiedad en el PDF de analíticas

TODAS+=[('test_paquetes_km.py',[],True)] # PR 21: paquetes de km extra (26/12/2026)
TODAS+=[('test_sin_pack_confort.py',[],True)] # PR 24: Pack Confort retirado de la oferta; se conserva en datos antiguos
TODAS+=[('test_conductor_inverso.py',[],True)] # PR 24: escala inversa del conductor adicional
if __name__=='__main__':main()
