# Pruebas automáticas de DEIROS Fleet

Estas pruebas abren la app de verdad (`index.html` de este repo) en un Chrome sin pantalla, del tamaño de un móvil
(390 px, modo oscuro), y comprueban que lo importante sigue funcionando. No tocan la base de datos real ni salen a
internet: Firebase está **simulado en memoria**, los datos son **inventados** (ningún cliente real) y la fecha está
**fijada al 20/11/2026 a las 10:00 (Madrid)**, para que los resultados sean siempre los mismos.

## Cuándo ejecutarlas

- **Antes de abrir cada PR** que toque `index.html`: `python3 tests/run_all.py` tiene que terminar en `RESULTADO: TODO OK`.
- **QA** las ejecuta al revisar cada PR (junto con la comprobación del diff contra la especificación). Para un arreglo
  pequeño basta `--rapido` más la prueba del tema tocado (por ejemplo `python3 tests/run_all.py test_cobros`).
- Si un cambio es **intencionado** y cambia un texto o un importe esperado, se actualiza la prueba en la misma PR y se
  explica en la descripción (no se quita una comprobación sin decirlo).

## Instalación (una vez)

```bash
pip install playwright pillow pdfplumber
playwright install chromium
# Linux: utilidades de PDF (pdftotext, pdfinfo, pdfimages) y node (lo usa check_index.py)
sudo apt-get install -y poppler-utils nodejs
```

En Mac: `brew install poppler node`. Python 3.9 o superior.

## Cómo ejecutarlas

```bash
python3 tests/run_all.py            # todas: unos 4 min (3 pruebas a la vez); --serie: una detrás de otra, unos 12 min
python3 tests/run_all.py --rapido   # lo esencial (dinero, copia, edad, PDF y pantallas clave): 1 min aprox.
python3 tests/run_all.py test_cobros test_copia   # solo esas
python3 tests/test_cobros.py        # una sola, viendo cada comprobación
```

`run_all.py` primero pasa `.claude/scripts/check_index.py` (finales de línea CRLF y sintaxis de los `<script>`) y luego
las pruebas. Al final da una tabla con OK y fallos por fichero; la salida completa de cada una queda en
`tests/.resultados/<prueba>.log`. Cada prueba falla también si hay **cualquier error JS** en la página.

Opciones útiles:

- `DEIROS_INDEX=/ruta/a/otro/index.html python3 tests/run_all.py` prueba otra copia (por ejemplo, la de una rama).
- `DEIROS_CAPTURAS=/tmp/capturas` hace que algunas pruebas guarden capturas de pantalla.
- `DEIROS_CHROME=/ruta/a/chrome` usa otro Chrome/Chromium en vez del de Playwright.
- `--jobs N` cambia cuántas pruebas van a la vez.

## Red

La app carga jsPDF, xlsx, onnxruntime-web (detector de matrículas, #172) y las fuentes (Syne, JetBrains Mono, Doto) desde internet. Las pruebas las sirven desde
`tests/.cache/` (no se sube al repo). **La primera vez hace falta red**: `vendor.py` las descarga de la misma URL que usa
`index.html` (cdnjs), de jsDelivr o, si no, con `npm pack` (registro de npm: hace falta `npm`). Después todo funciona sin
red. Se puede preparar a mano con `python3 tests/vendor.py`. Los precios de carburante (`precios.json`) son de prueba.

## Qué cubre

| Fichero | Qué comprueba |
|---|---|
| `test_comision.py` | Comisión del gestor antes y desde 11/2026 (`COMM_RULE_FROM`), gastos 5.2 / 5.3, Franquicia y Daño cliente, mes malo y déficit, suma de meses, sin propietario; PDF de liquidación de octubre y noviembre con importes fijos. |
| `test_dinero_cancelados.py` | Cancelados: «Por cobrar» del coche, Clientes (lista, cuadrícula, ficha), «Top alquileres» y €/día del informe; «En X d» en hora local (00:30 y 12:00 en Madrid); liquidación, comisiones, negocio y Resumen con importes fijos. |
| `test_cifras_cancelados.py` | Cifras sin cancelados: Resumen (mes, año, plataformas con penalización), «Revisión» en Alertas, Flota, avisos de devolución, contrato, propietario, Excel, informe de negocio y días ocupados; también a 1280 px. |
| `test_rentabilidad_plataforma.py` | **Rentabilidad · plataforma** del Resumen: en Mes, Trimestre y Año (y el histórico a 1280 px) la suma de las filas es igual a los ingresos del periodo («INGRESOS MES», «INGRESOS 2026»), con alquileres que cruzan meses, ampliación, extras, cobros de devolución, depósitos (no cuentan), cancelados con penalización, coche en gestión, coche archivado e ingresos sin plataforma («Otros ingresos»). |
| `test_inicio.py` | **Inicio (Resumen)**: orden en el móvil (Resultado flota → Disponibilidad → Alertas → Hoy → En alquiler ahora → Próximos → Año → Evolución → Rentabilidad) y en escritorio; el **ojo** oculta resultado, margen, ingresos y gastos del mes («••••»), lo recuerda al recargar y funciona en tema claro; **Alertas** plegable que recuerda si se deja abierta y se abre sola con una vencida nueva (número en rojo); las cifras son las de siempre (con `DEIROS_BASE=<index anterior>`, idénticas una a una a 390 y 1280 px). |
| `test_fianzas_porcobrar.py` | **Fianzas y Por cobrar del Inicio** (#162): en el móvil, juntas en una fila de 64 px **sin cifras** (ni en el texto ni en el `aria-label`), con «→» y borde y título dorados si hay algo pendiente (neutros si no); al tocarlas abren la **hoja de siempre** (idéntica a `openPendingDeposits` / `openPorCobrar`: filtros y total), «Ver alquiler» → cobrar «Todo» / fianza «Devuelta» → una fila menos; sin desplegable aunque el móvil tenga las claves antiguas de #163; tema claro; escritorio sin cambios (con sus cifras). |
| `test_analitica_cifras.py` | **Analítica, cifras correctas** (bloque A): «Beneficio flota» (propios + comisión − déficit asumido) en la cabecera y en la Comparativa, que cuadra con Negocio salvo los gastos generales; Comparativa y ocupación con el filtro Propios/Gestión; «Histórico» hasta hoy; amortización con una sola cifra (meses al ritmo de los últimos 6 meses) y solo de coches propios; sin «Proyección anual»; clientes sin anonimizados; informe PDF (plataformas = Ingresos, «10/2026 a 11/2026», sin proyección); «Informe PDF» de escritorio con selector. |
| `test_analitica_pantalla.py` | **Analítica, pantalla nueva** (bloque B): período Mes · Año · Todo (recordado en el móvil) con su variación frente al mes anterior y al mismo mes del año pasado; 4 cifras (ocupación, €/día alquilado, €/día disponible, días libres); previsión del mes (hecho, por empezar, días libres que quedan); lista única de coches por lo que dejan, con su estado de hoy y la amortización de los propios (toca → ficha); comparativa automática de 3 meses (con «—» sin actividad); «Más datos» plegado; sin los bloques y textos antiguos; 44 px, 390 px, oscuro y claro. |
| `test_presupuestos_estado.py` | **Estado de los presupuestos** (26/11/2026): «Convertido» se ve como **«Aceptado»** (KPI, chips, selector; se guarda `'convertido'` y los `'aceptado'` antiguos se ven y cuentan igual); **rechazo automático** al abrir y al restaurar una copia (ayer → rechazado; hoy y mañana → pendiente; aceptados, rechazados y sin fecha intactos; fecha de Madrid aunque el móvil esté en otra zona), un solo guardado (rev + 1) y ninguno si no hay nada que rechazar; volver a «Pendiente» avisa y se rechaza otra vez al abrir; correcciones retenidas; **dos móviles a la vez** sin aviso de conflicto; nube lenta (la carga no espera más de 6 s) y sin red. |
| `test_analitica_anual.py` | **Analítica = Negocio** (anfix): el «Beneficio neto» de Analítica es idéntico al de Negocio en Mes (cabecera de Negocio), Año (suma de las 12 cabeceras e informe de Negocio) y Todo (informe de Negocio sin fechas), también en el PDF; Propios + Gestión + Generales = la cifra; con filtro, sin generales; sin variación; «sin IVA (aprox.)» con categorías mixtas calculado a mano; Precio medio día = facturado / días cobrados; Facturado de gestión con la fianza retenida que paga daños compensada; comisión mes a mes con las dos reglas; archivados fuera. **anmargen**: «Propios» lleva los generales y Propios + Gestión = Todos = Negocio en Mes, Año y Todo (también el desglose de «Todos»); «Gestión» y los tipos, sin generales y con «sin gastos generales»; sin IVA de «Propios»; margen (beneficio neto ÷ ingresos) calculado a mano en la cifra, la comparativa, los coches y el PDF, sin ingresos «—» y negativo en rojo. |
| `test_analitica_pdf.py` | **Analítica, informe PDF** (bloque C): 4 páginas (Resumen con barras de ingresos, gastos y beneficio flota por mes · Coches con barras de lo que deja cada uno y turismo vs furgoneta · Desglose de gastos y duración · Clientes y plataformas), con las mismas cifras que la pantalla; Ingresos − Gastos = Beneficio flota en las barras; desglose de gastos (categorías = total = «Gastos» de la comparativa, déficit asumido en gestión, generales de Negocio aparte, por coche, sin gastos, uno, devoluciones); plataformas = Facturado; gráficos con negativos y ceros, un solo coche, de 1 a 12 meses; período desde/hasta igual que «Mes» y «Año»; filtro «Gestión»; < 150 KB; sin bloques ni textos antiguos. |
| `test_presupuesto_convertir.py` | **Convertir en alquiler** (26/11/2026): el botón sale mientras no exista el alquiler creado desde el presupuesto, sea cual sea el estado («Aceptado» a mano, `'aceptado'` antiguo, pendiente, rechazado); su alquiler es el de `bookingId` (cancelado cuenta; borrado → se puede volver a convertir) o, en los antiguos sin él, el del mismo coche y fecha de inicio con la nota «Generado desde presupuesto <número>»; no se convierte dos veces; editar conserva `bookingId` y no choca con su propio alquiler; sin campos nuevos. |
| `test_ampliacion.py` | **Ampliar alquiler** (#153): «+N días» con horas de reloj (mismo criterio que `calcRentalPrice`), Precio/día ⇄ Diferencia (manda la última escrita, también al cambiar fechas), total del alquiler, negativo / texto / fecha anterior / sin coste, Amovens y alquiler sin horas; lo guardado y el anexo, con valores fijos (iguales a escribir el total a mano antes de #153). |
| `test_ampliacion_cobro.py` | **Ampliar un alquiler ya cobrado** (fallo del 04/12/2026): si lo recibido incluía la fianza, la diferencia de la ampliación no la paga la fianza: «Parcial» con lo que falta en la ficha, «Por cobrar» (Inicio, coche y hoja), lista del coche, recibo («PAGO PARCIAL», fianza «COBRADA») y anexo de siempre; la nota de la ampliación lleva « · Diferencia sin cobrar» hasta volver a apuntar lo recibido («Todo», «Solo alquiler», «Cobrar» de la lista y de «Antes de entregar»); solo alquiler cobrado, fianza en parte, dos ampliaciones, sin fianza y devolución («Más tarde», «Devolver todo»). |
| `test_reparacion.py` | **Herramientas de reparación** (auditoría 13/12/2026, A2 + A3): Finanzas del coche sin «Sincronizar ampliaciones» (ni la función); las copias que dejó ese botón (`_syncedFromBookingFinance`) no cambian ingresos, gastos, Negocio, liquidación, Finanzas del coche ni el IVA; «Recalcular prorrateo» (hoja de copia) deja las mismas cifras con ampliaciones, extras, cobros de devolución, cancelado y coche en gestión, quita esas copias, no toca el cancelado, es idempotente y devuelve su ingreso a un alquiler antiguo sin prorrateo; el icono de cada alquiler da lo mismo. |
| `test_duracion.py` | **Duración de alquileres y presupuestos** (fallo del 08/12/2026): el criterio de `calcRentalPrice` en un solo sitio (`_rentDays`): cada 24 h desde la recogida = 1 día, 6 h o más = un día más, menos de 6 h = «N días + H h» (3 d 13,5 h → «4 DÍAS»; 3 d 4 h → «3 DÍAS + 4 H»; 6 h justas; 24 h → «1 DÍA»; cambio de hora; sin horas). Ficha, Inicio, Flota, Contratos, recibo, anexo, contrato (formulario y PDF), presupuesto (pantalla, lista, formulario, PDF y WhatsApp) y hoja «Ampliar» coherentes; km incluidos del formulario del alquiler = contrato = presupuesto (`calcKmIncExacto`); sin cambios en importes ni en `q.dur` guardados. |
| `test_cobros.py` | Cobros en la ficha (cantidad, «Todo», «Solo alquiler», deshacer con confirmación), «Por cobrar» en Inicio y en el coche, plataformas y cancelados, y el **recibo** en PDF con el mismo estado que la ficha (fianza aparte). |
| `test_devolucion.py` | **Fianza en la devolución** (devolver, retener con motivo, «Más tarde», cargos mayores que la fianza, daños, plataformas, validaciones), «Antes de entregar» (cobro, fianza, carnet, edad), km a 0,19 €/km y combustible = litros × (precio del municipio + 2 €/L). |
| `test_entrega_extra.py` | **Extra de entrega**: un solo «Entrega» con importe libre (50 € por defecto, decimales) en alta, edición, presupuesto, contrato y recibo; alquileres y presupuestos antiguos (49 € / 59 €, en `datos/`) siguen igual. |
| `test_edad.py` | **Edad mínima 26 años cumplidos** (condición general): reglas, contrato (formulario fijo y PDF), presupuesto, alta (con 25 avisa: «Cancelar» no guarda, «Continuar» sí), ficha del cliente. |
| `test_avisos_edad.py` | **Avisos que dejan continuar** (#193): menor de 26 (titular o conductor adicional) en el alta, el DNI de otra ficha, la edición, el contrato (paso 2 y PDF) y al convertir un presupuesto: aviso «¿Continuar igualmente?», «Cancelar» no guarda, «Continuar» sí, **sin doble pregunta**; línea bajo el cliente y «Antes de entregar» en ámbar; la falta de fecha de nacimiento y el DNI de otra ficha siguen bloqueando; **retención de fianza sin motivo** (devolución y ficha) con aviso y sin «undefined» en ficha, recibo, WhatsApp y acta. |
| `test_fianza_ingreso.py` | **Fianza retenida = ingreso del alquiler** (#195): retener (total, en parte, desde la ficha o al registrar la devolución) apunta **un** ingreso «Fianza retenida» (estructura de siempre, id `fzr_<alquiler>`, sin campos nuevos) por lo retenido **menos los cargos de la devolución** ya apuntados (km 24,60 + daños 100 → 100; cargos mayores que la fianza → nada); se actualiza (fecha de hoy si cambia el importe) o se borra al pasar a devuelta, pendiente, cambiar el importe, deshacer «Devuelto» y volver a devolver, o editar la fianza; uno escrito a mano no se duplica; cancelado no cuenta; **no sale en «Por cobrar»**; coche en gestión: facturado, comisión y liquidación PDF (300 + 100 → 120 / 280) y **compensación con «Daño cliente»/«Franquicia» del alquiler** (300/300 → 0 al propietario; 300/200 → 100 normal; 300 con 50 de km y 200 de daño → 400 → 120 / 280; Negocio y Analítica no cambian); Analítica, Negocio e «INGRESOS MES» cuadran; recibo y ficha. **Migración** al abrir la app y al restaurar una copia: fecha de la retención (Madrid), de la devolución o del fin; un solo guardado (rev 1 → 2), idempotente, otro móvil no escribe y **dos móviles a la vez** sin duplicados ni aviso de conflicto. |
| `test_iva_negocio.py` | **IVA en Negocio**: IVA incluido (×21/121) sobre lo cobrado, repartido por conceptos y meses (alquiler, extras, ampliaciones), método vacío/efectivo/plataforma sin IVA, parcial, fianzas sin IVA, cancelados, coches en gestión (alquiler completo o comisión), la tarjeta «IVA» de Negocio (beneficio total, «si todo llevara IVA», mixto y a declarar) y las dos constantes cambiadas en una copia. |
| `test_iva_metodo.py` | **Método de pago (IVA)**: selector en alta y edición, ficha del alquiler (alquiler, extras), «Ampliar», `payMethod` opcional sin campos nuevos si no se elige, copia v4 (exporta, importa, copia antigua, validación y normalización). |
| `test_iva_dividido.py` | **Pago dividido (IVA)**: `payParts` en alquiler, extra y ampliación, IVA línea a línea (mixto, sin cuadrar, cobro parcial, otro mes), «+ dividir pago» / añadir / quitar línea, aviso ámbar sin bloquear, vuelta a una línea, 44 px en móvil, edición, coche en gestión, tarjeta de Negocio y filtro de mes, copia v4 con y sin `payParts` e importación con campos inválidos. |
| `test_fotos_actas.py` | **Fotos y actas** de entrega/devolución: guardado **fuera de data/main**, compresión, **cola sin conexión** que se sube sola, daños, Comparar, **borrado** con el alquiler, limpieza a 6 meses con «Conservar», error de reglas de Firebase. |
| `test_actas_pdf.py` | Actas en PDF con 0, 3 y 8 fotos (textos, páginas, < 1 MB), Generar y Enviar acta, acta sin red, avisos al confirmar, borrar alquiler o coche avisa de cuántas fotos (nube lenta y sin red). |
| `test_actas_km_combustible.py` | **Actas con 7 fotos** (06 Kilómetros y 07 Combustible en vez de 06 Cuadro): huecos con su icono, «N de 7», Saltar y tocar un hueco vacío, lo guardado (tipo y posición, sin campos nuevos), **actas antiguas con «Cuadro»** (6 huecos, visor, Repetir, aviso y borrado a 6 meses), **Comparar mixto** y antiguo, guía en gris y **PDF** (7 fotos, antigua y 7 + 6 daños en 3 páginas). |
| `test_fotos_memoria.py` | **Fotos y cierre de la app** (fallo del 09/12/2026): 7 + 7 fotos de 12 MP (entrega y devolución) sin errores; la memoria JS **no crece** de una foto a otra (descontado lo que guarda el Firestore falso); cada foto **cierra su imagen decodificada y vacía sus lienzos** y el JPEG se hace con `toBlob` (sin `toDataURL`, fuera del hilo principal); la **foto original se guarda en el móvil antes de comprimir** y se borra al terminar. **Reanudar tras recargar a mitad**: con la cámara abierta (misma hoja, lo escrito y «repite la 03 Trasera»; también «Entregar coche»), cerrada mientras comprimía (la foto se recupera sola), segundo cierre (no se reintenta) y casos que no reanudan (más de 30 min, ya devuelto, cancelar). |
| `test_galeria.py` | **Galería** de 8 fotos por coche: huecos, cámara/galería, visor, Enviar fotos con sello, portada en Flota, migración de la foto antigua, cola sin red, borrar coche, nube que no responde, reglas. |
| `test_matriculas.py` | **Matrículas tapadas al «Enviar fotos»** (#172, PR 1): detector en el móvil (modelo del repo + onnxruntime-web) con fotos sintéticas de matrículas ficticias (de frente, de lado con dos coches, de noche, cartel que engaña al detector, calle vacía e interior, que no se busca); etiquetas con texto e icono; **«Revisa»** bloquea Enviar hasta revisar la foto; editor (mover, cambiar tamaño, quitar, añadir, ampliar, «Ver cómo sale»); «Sin tapar»; el fichero enviado lleva la matrícula tapada de forma **irreversible** (solo 3 colores medios) y el sello; la foto guardada y el índice no cambian (sin `mat`); **primera vez sin conexión**, después sin conexión desde la caché, modelo alterado (SHA-256) y **actas sin tocar**. |
| `test_copia_fotos.py` | **Copia con fotos**: incluye galería y actas, importar en otro móvil sin duplicar, sobre una galería existente, copia con fotos antigua, sin red. |
| `test_copia.py` | **Copia v4**: exportar (claves de siempre), importar (vuelta completa idéntica y subida a la nube), **copias antiguas** (sin settings, clientId, lugares, depósito, version; «solo vehículos y finanzas») y ficheros no válidos. |
| `test_guardado_reintento.py` | **Guardados fallidos** (F1, #174): reintento con espera creciente (5 s, 15 s, 30 s, 60 s, 2 min) y al volver la red, chip «Sin subir · reintentando», `_dirty` con contador de cambios, copia local `deiros_pend_v1`, hoja «Hay cambios sin subir» al reabrir (rev igual, distinto y otra cuenta), conflicto de rev sin bucle y «Cerrar sesión» con y sin pendientes. |
| `test_resenas.py` | **Reseñas en settings**: Ajustes, limpieza del enlace, sincronización entre «móviles» (Firestore compartido, conflicto, migración desde localStorage), copia v4 con y sin settings, WhatsApp «Gracias + reseña». |
| `test_enviar.py` | **WhatsApp y Enviar**: teléfonos, mensajes exactos y enlaces wa.me, botones en ficha, Hoy, cliente, propietario y presupuesto; «Enviar» de cada PDF con el menú de compartir (idéntico al PDF de siempre); lugar de entrega y devolución. |
| `test_teclado.py` | **Teclado en las hojas**: el campo y el pie quedan a la vista (Android, iOS y redimensionado), hojas apiladas, arrastrar para cerrar, sin listeners acumulados. |
| `test_pdfs.py` | **Todos los PDF** se generan sin errores y con su contenido (analítica, recibos, anexo, contratos, mantenimientos, negocio, liquidación, informe del coche, presupuestos, actas) e **informe de mantenimientos** con gastos sin datos del taller (#144). |
| `test_pdf_textos.py` | **Textos de todos los PDF** (liquidación, informe del coche, recibos, anexos, contratos, mantenimientos, negocio, analítica, presupuestos y actas) con datos inventados difíciles (nombres largos y extranjeros, alquiler que cruza de mes, ampliaciones, notas con «→», ✓ y emojis): ningún texto mal codificado (jsPDF en 2 bytes con Helvetica: «26/10!’01/11» y letras separadas en el móvil), ninguna palabra encima de otra ni fuera de los márgenes, y lo que sale en su lugar («26/10 a 01/11», «ș» → «s»). `DEIROS_PDF_OUT=/carpeta` guarda los PDF. |
| `test_pdf_nombres.py` | **Nombres de los PDF** (29/11/2026): los 12 PDF como `Tipo_Dato_…_Fecha.pdf` (contrato, presupuesto con el número al final, recibo, anexo, actas, contrato de gestión, liquidación **sin DNI**, informe del coche, mantenimientos, negocio y analítica con su período), el mismo al descargar y al «Enviar» y en el aviso «PDF listo»; tildes, ñ, espacios, signos, nombre largo (40 letras) y datos que faltan (sin «__»); móvil Android e iOS (descarga con su nombre, sin pestaña con el blob; navegador sin `download`: como antes) y descargas reales de Chromium. |
| `test_pdf_margenes.py` | **Margen para encuadernar** (12/12/2026): los 12 tipos de PDF (contrato de alquiler y de gestión, presupuesto con su página de extras, recibo, anexo, actas de entrega y devolución con 9 fotos, liquidación, informe del coche, mantenimientos, negocio y analítica) con **25 mm a la izquierda** en todas las páginas (nada —texto, filete, recuadro, foto ni gráfico— empieza antes; medido con `pdfplumber`) y como mínimo 12 mm a la derecha, sin palabras encima de otras ni de las fotos, sin más páginas que antes y con su nombre de fichero de siempre. |
| `test_csp.py` | **SRI de Firebase y CSP** (#179): los 3 scripts de Firebase 10.7.1 con su huella sha384 y `crossorigin`; el `<meta>` de CSP con los orígenes necesarios y sin `upgrade-insecure-requests`, comodín `https:` ni hosts de prueba; la app abre con la CSP puesta, genera un PDF y un Excel y no hay violaciones CSP ni errores JS. |
| `test_pantallas.py` | **Barrido de todas las pantallas**, hojas y avisos (67): sin errores JS y nada que se salga a 390 px. |

Ficheros de apoyo: `harness.py` (arnés: Firebase falso con subcolecciones, `where`, `FieldPath`, `documentId`, modo lento
y sin red; datos ficticios; fecha fija; red simulada; fotos sintéticas), `galeria_comun.py` (utilidades de la galería),
`vendor.py` (caché de librerías), `matriculas_fotos.py` (fotos sintéticas de coches con matrículas ficticias, solo Pillow), `datos/entrega121_antiguos.json` (alquileres y presupuestos guardados con la app de antes
de #121, inventados) y `run_all.py`.

## De dónde salen

Son las pruebas que se hicieron para cada PR (#90, #94, #96, #100, #105, #108, #121, #123, #126, #137, #138, #139, #144, #153, #162, presupuestos 26/11…),
reunidas aquí sin depender de copias en `/tmp` ni de versiones antiguas de `main`: donde comparaban «igual que main», ahora
comprueban valores fijos escritos en la prueba (o se han quitado si solo tenían sentido comparando; cada fichero lo dice en
su cabecera).

## Cómo se abre la app (CSP y SRI de Firebase)

`index.html` lleva una CSP por `<meta>` y SRI en los 3 scripts de Firebase. Por eso el arnés no abre `file://`: `Page.goto('file://…')` se traduce a
`http://127.0.0.1:8765/__app/…` (servido por la red simulada del contexto, sin abrir ningún puerto) para que `'self'` valga como en GitHub Pages.
Al servir el HTML solo se quita `integrity`/`crossorigin` de los scripts de Firebase (el stub no tiene su huella); la CSP se deja y cualquier
`securitypolicyviolation` se anota como error. Fuentes y modelo de matrículas salen del mismo origen (`/__deiros_fonts/…`, `/modelos/matriculas.onnx`).
`wait_for_function` recibe las expresiones como función (sin `eval`, que la CSP no permite).
