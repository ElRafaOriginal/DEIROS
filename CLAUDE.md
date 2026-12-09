# DEIROS Fleet — instrucciones para Claude

App interna de gestión de flota de Deiros (alquiler flexible de vehículos en Pinto, Madrid).
PWA de una sola página: todo el código está en `index.html` (HTML + CSS + JS, ~12.000 líneas),
con Firebase (Auth + Firestore, compat 10.7.1) como backend y publicada con GitHub Pages desde `main`.
Rafael la usa sobre todo **en el móvil y en modo oscuro**.

## Reglas obligatorias (no negociables)

1. **Nunca hagas push a `main` ni fusiones PRs.** Trabaja siempre en una rama `claude/<tema>` y abre una PR contra `main`. Rafael revisa y fusiona.
2. **`index.html` usa finales de línea CRLF.** Consérvalos. Antes de cada commit ejecuta
   `python3 .claude/scripts/check_index.py index.html` (comprueba CRLF y sintaxis de los `<script>`); si falla, no hagas commit.
3. **No cambies el formato de los datos guardados**: ni la estructura de Firestore, ni la copia de seguridad v4 (`_backupObject`),
   ni añadas campos nuevos en `V`, `b`, `b.finance` o `v.finances` sin que Rafael lo autorice expresamente en la issue.
4. **No toques `.github/`**, `firebaseConfig`, ni el texto legal de los contratos (`generateMgmtContractPDF`, cláusula Quinta) salvo orden expresa.
5. **Sin secretos en el código.** Nada de claves, tokens ni datos de clientes reales.
6. **Cambios mínimos.** Nada de refactorizar, renombrar o cambiar estilos fuera del alcance pedido. Una PR = un tema.
7. **Edita con la herramienta Edit**, no con scripts que reescriban el fichero entero.
8. **Pruebas:** antes de abrir cada PR que toque `index.html`, ejecuta `python3 tests/run_all.py` (o `--rapido` en arreglos pequeños, más la prueba del tema) y no abras la PR si no termina en `RESULTADO: TODO OK`; QA lo vuelve a ejecutar al revisar. Si un cambio aprobado modifica a propósito un comportamiento que una prueba comprueba, actualiza esa prueba en la misma PR. Ver `tests/README.md`.

## Reglas de negocio (confirmadas por Rafael)

- Precios con IVA incluido.
- Comisión del gestor (coche en gestión, cada mes, #90). **Desde noviembre de 2026 (incluido):** (**facturado − gastos de la cláusula 5.3**) × % de comisión del vehículo; si el resultado es cero o negativo, o no factura, comisión 0. Al propietario: facturado − gastos 5.3 − comisión, nunca negativo; si los gastos 5.3 superan lo facturado cobra 0 y el déficit lo asume el gestor. **Hasta octubre de 2026** (no retroactivo: ya está pagado): comisión sobre lo **facturado en el mes** × %, aunque el coche dé pérdidas; al propietario, facturado − comisión − gastos 5.3, mínimo 0 y el déficit a cargo del gestor. El corte es la constante `COMM_RULE_FROM` de `index.html`. Los gastos de la cláusula 5.2 (seguro, mantenimiento, ITV, reparaciones y averías no causadas por un cliente, impuesto de circulación, neumáticos y frenos) los paga el propietario aparte y no se descuentan. «Reparación» es la de desgaste; «Franquicia» y «Daño cliente» son categorías propias que no se cargan al propietario (las paga el cliente con la fianza).
- Un coche **en gestión siempre tiene propietario**: la app no deja guardarlo (alta, edición, asignación) sin un propietario elegido, ni borrar un propietario que tenga coches en gestión.
- Borrar un cliente es una supresión real: se quita la ficha y se anonimizan los datos personales copiados en sus alquileres y presupuestos (`clientName` y, si corresponde, el conductor adicional → «Cliente anonimizado», sin DNI ni teléfono). Los importes, fechas y el resto de la contabilidad no se tocan. `_clientsMergeBookings` y `_clUpsert` no recrean una ficha a partir de un alquiler ya anonimizado. **No** se añaden campos ni se cambia la copia v4.
- Combustible faltante: **precio medio de mercado en el municipio donde se devuelve el coche + 2 €/litro**. Los litros se calculan con la capacidad del depósito del coche y la diferencia entre el nivel de entrega y el de devolución.
- Km extra contratados al reservar: 0,15 €/km. Km excedidos a la devolución: **0,19 €/km para todos los vehículos** (también furgonetas).
- Días de alquiler: bloques de 24 h desde la recogida; 6 h o más sobrantes = 1 día más; con menos, esas horas se cobran a precio/día ÷ 6. Se aplica al precio, los km incluidos y los extras por día (#199). Lo calcula `_rentDays` de `index.html`; la ocupación (días de calendario ocupados) no la usa.
- Edad mínima del conductor (titular y conductor adicional): **26 años cumplidos** como condición general, no configurable; con menos, la app avisa y Rafael puede continuar (#193). Se bloquea si falta la fecha de nacimiento (alta, contrato y convertir un presupuesto). Los textos del contrato (cláusula 4.1) y del presupuesto siguen diciendo 26 años cumplidos. Fianza por defecto: **200 €** (contrato y presupuesto).
- Convertir un presupuesto en alquiler exige la fecha de nacimiento y el **DNI/NIE** del cliente: sin ellos no se crea el alquiler (#192; confirmado por Rafael, 04/12/2026).
- Motivo de la retención de la fianza: recomendado, no obligatorio; si falta, la app avisa y deja continuar (#193).

## Autorizaciones expresas de Rafael (15/11/2026)

- Campo nuevo en cada vehículo: **capacidad del depósito en litros** (en `V`, con su normalización y su sitio en la copia de seguridad v4 sin romper copias antiguas).
- Un workflow **nuevo** en `.github/workflows/` que descarga cada día los precios oficiales de carburantes del Ministerio (datos abiertos) y publica las medias por municipio para la app. El workflow existente `claude.yml` sigue sin tocarse.
- Campo nuevo en cada presupuesto: **`clientId`** (`QT[].clientId`, texto: id de la ficha de cliente elegida en el buscador; vacío si no se eligió ficha). Viaja en Firestore y en la copia v4 dentro de `quotes`; los presupuestos y copias antiguas sin él siguen funcionando (por nombre). Es el único campo nuevo de la «ficha única de cliente»: **no** se autorizan `licenseIssued` ni `extraDriverId`.
- **18/11/2026 (#96):** dos campos nuevos en cada alquiler: **`deliveryPlace`** (lugar de entrega) y **`returnPlace`** (lugar de devolución), en `b`, texto; la devolución es por defecto la misma que la entrega. Se escriben en el formulario del alquiler (alta y edición) y rellenan el contrato («Lugar entrega» / «Lugar devolución») y los WhatsApp de confirmación y recordatorio. También viajan en Firestore y en la copia v4 dentro del alquiler; los alquileres y las copias antiguas sin ellos siguen funcionando (vacío: el contrato usa lo de siempre y la línea del mensaje queda vacía para escribirla).
- **20/11/2026 (#105):** fotos de entrega y devolución **fuera de `data/main`**, en dos subcolecciones nuevas de Firestore: `users/{uid}/actas/{idAlquiler}__entrega` y `users/{uid}/actas/{idAlquiler}__devolucion` (acta: km, combustible, lugar y notas del momento, «Conservar» y la lista de fotos con su miniatura) y `users/{uid}/actas/{idActa}/fotos/{idFoto}` (una foto comprimida en el móvil, 1280 px en JPEG, por documento). Se leen y escriben con el mismo SDK compat; `firebaseConfig` no cambia. Sin red, las fotos esperan en una **cola local en IndexedDB** (`deiros-fotos`) y se suben solas al volver la conexión. `V`, `b`, `b.finance` y `v.finances` **no llevan campos nuevos**: «Entregar coche» solo escribe los que ya existen (`delivered`, `deliveredAt`, `kmStart`, `deliveredFuelLevel`, `deliveryPlace`). Las fotos se borran al borrar el alquiler o el coche, y **6 meses** después de devolver el coche y cerrar la fianza, siempre con aviso antes y la opción «Conservar» (el acta se queda). La **copia v4 no incluye estas fotos** (`_backupObject` y `_validateBackup` no cambian) y la hoja de copia lo avisa. Las actas en PDF van en otra PR. Firma del acta en papel.
- **21/11/2026 (#123):** galería de **8 fotos por coche** fuera de `data/main`, en una subcolección nueva de Firestore: `users/{uid}/vehiculos/{idCoche}` (índice: posición 1–8, fecha, tamaño y miniatura de 240 px de cada foto) y `users/{uid}/vehiculos/{idCoche}/fotos/{idFoto}` (una foto comprimida en el móvil, 1280 px en JPEG, **sin sello**, por documento). Orden de Rafael: 1 esquinazo delantero izquierdo, 2 esquinazo delantero derecho, 3 lateral izquierdo, 4 lateral derecho, 5 esquinazo trasero izquierdo, 6 esquinazo trasero derecho, 7 interior delantero y 8 interior trasero; cada hueco vacío lleva su icono (coche visto desde arriba con el ángulo marcado; asientos delanteros o traseros), también en los 6 huecos de entrega y devolución de #105. La **foto 1 es la portada** (tarjetas de Flota y ficha). Cámara o galería (varias a la vez rellenan los huecos vacíos en orden), con la fecha real de la foto. Sin red, la misma cola local `deiros-fotos` de #105. «Enviar fotos» abre el menú de compartir con las fotos marcadas (todas por defecto) y un sello discreto «DEIROS» puesto al enviar; si no se puede compartir, se descargan. Al borrar el coche se borran sus fotos, con aviso del número. `V`, `b`, `firebaseConfig` y la copia v4 (`_backupObject`, `_validateBackup`, `_collectPhotos`) **no cambian** y la copia no incluye estas fotos (se avisa). La foto de perfil antigua (`v.photo`, en localStorage de cada móvil y en la copia v4) se queda como está: la galería tiene prioridad para mostrar y, la primera vez que se abre la ficha con conexión y sin portada en la nube, se sube comprimida como foto 1 (una vez por móvil, marca local `deiros_gx_mig`).
- **23/11/2026 (#139):** enlace de reseñas de Google de Deiros, **sincronizado entre dispositivos**. Se guarda en Firestore, en el documento de siempre `users/{uid}/data/main`, en un campo nuevo de nivel superior **`settings`** (objeto) con **`settings.resenasUrl`** (texto; vacío si no hay enlace). En memoria es `AJ`; `_cloudPayload` lo sube con el resto de `data/main` (mismo `rev`, mismo `merge` y mismo aviso «Hay cambios hechos desde otro dispositivo» si hay conflicto) y `_loadFromCloud` lo lee al iniciar (un documento sin `settings` = sin enlace). Rafael lo escribe y cambia en Ajustes → «Reseñas de Google». Va en la copia v4 como **`settings`** de nivel superior: `_backupObject` lo escribe, `_validateBackup` comprueba que, si viene, sea un objeto con `resenasUrl` de texto, y al restaurar una copia antigua sin `settings` se conserva el enlace actual. Migración: si un dispositivo tenía el enlace en `localStorage` `deiros_company.resenasUrl` y la nube no tiene ninguno, se sube al abrir la app; tras el primer guardado correcto en la nube (o al guardar en Ajustes) esa copia local se borra. Al guardar se quitan los espacios y los parámetros de seguimiento (`utm_*`, `fbclid`, `gclid`…) y se añade `https://` si no empieza por `http`; si no parece un enlace de Google se avisa, pero se guarda. Sin acortadores externos. Solo lo usa el WhatsApp «Gracias + reseña», que sale en los alquileres **Sin app** devueltos (también los antiguos `direct`) y no en Amovens ni Getaround; «Fianza devuelta» no cambia. `V`, `b`, `CL`, `QT`, los datos de empresa (`company`) y `firebaseConfig` no cambian.
- **29/11/2026 (#172):** matrículas tapadas al «Enviar fotos» de la galería del coche (#123). Campo nuevo **`mat`** en cada foto del índice de la galería, `users/{uid}/vehiculos/{idCoche}` (fuera de `data/main`): `fotos[i].mat = {rev:true, b:[{x,y,w,h}, …]}`, la lista de recuadros de matrícula de esa foto en coordenadas relativas (0–1, 4 decimales, como mucho 6) y la marca de que Rafael ya la revisó. Sin `mat`, la foto se busca al enviar. `V`, `b`, `data/main`, `firebaseConfig` y la copia v4 (`_backupObject`, `_validateBackup`) no cambian. Se hace en dos PR: la PR 1 (detector en el móvil, editor de recuadros y censura irreversible en el fichero enviado; la foto guardada no cambia y las fotos de las actas no se tapan) **no escribe `mat` todavía**; la PR 2 lo guarda y lo lee. Qué pasa con `mat` en la «copia con fotos» de #126 (`_gxBackupGal` y `_gxRestore`) se decide en la PR 2. El detector es el modelo `modelos/matriculas.onnx` (YOLOv9-t de open-image-models, MIT; ver `modelos/NOTICE.txt`) con onnxruntime-web 1.31.1 desde jsDelivr con versión fija; ambos se comprueban con su SHA-256 y se guardan en la Cache API `deiros-detector-v1` (después funciona sin conexión).

## Marca

Paleta: fondos `#0D0D0D #141414 #1C1C1C`, morado `#6A0DAD #8B1FD4`, dorado `#FFD700 #D4A800`, texto `#FFFFFF #AAAAAA`.
Tipografías: Syne y JetBrains Mono. Botones táctiles de al menos 44 px de alto.

## Equipo de desarrollo

Mismo equipo que Rafael tenía en Grok Bot. El coordinador es **Deiros Fleet** (comando `/fleet`, en `.claude/commands/fleet.md`), que reparte el trabajo entre cuatro agentes (en `.claude/agents/`):

1. **auditor** — fallos: revisa la app o investiga un fallo, encuentra la causa raíz y especifica la corrección exacta.
2. **producto** — mejoras: estudia la ergonomía, la apariencia y las funcionalidades, propone mejoras priorizadas y especifica las que Rafael aprueba.
3. **desarrollador** — aplica la especificación en una rama `claude/…` con el diff mínimo y abre la PR.
4. **qa** — revisa el diff contra la especificación y estas reglas, ejecuta la comprobación y aprueba o devuelve cambios.

Flujo: auditor (fallos) o producto (mejoras) → Rafael elige/aprueba (siempre en las mejoras y si el riesgo es alto) → desarrollador → qa → PR lista para que Rafael la fusione.
Las PR y las issues se escriben en español; la descripción de la PR termina en `Closes #N` cuando haya issue.

También sigue funcionando el flujo antiguo: una issue o comentario de Rafael con `@claude` lanza la GitHub Action (`.github/workflows/claude.yml`).

## Ahorro de recursos (decidido por Rafael, 15/11/2026)

- **Modelo según la tarea:** auditor y producto usan Opus (razonar, diseñar, especificar); desarrollador y qa usan Sonnet (aplicar especificaciones exactas y comprobar). Las dudas que QA marque como «DUDA PARA OPUS» las revisa el coordinador.
- **Capturas mínimas:** 2–3 pantallas o páginas clave por PR, en un solo modo (oscuro por defecto); ambos modos solo si el cambio depende del tema.
- **Repasos cortos:** tras un arreglo pequeño, QA revisa solo ese commit, no la PR entera.
- **Sin paralelismo innecesario:** un agente a la vez salvo que Rafael tenga prisa o las tareas sean independientes y cortas.
- **Lotes:** agrupar cambios pequeños relacionados en una sola especificación y una sola PR.
- **Reutilizar:** continuar el mismo agente (con su contexto) en vez de lanzar uno nuevo para seguir la misma tarea; reutilizar pruebas y scripts ya hechos.
- **Arreglos triviales** (una o dos líneas que QA ya ha especificado exactamente): los aplica el coordinador directamente, con check_index y las pruebas, sin un ciclo completo.

## Convivencia con Grok Bot

Rafael también trabaja en este repo con su equipo de Grok Bot (Deiros Fleet, Auditor, Producto, Desarrollador, QA). No compartís conversaciones: **GitHub es el único sitio común**, así que todo lo importante debe quedar escrito en issues y PR.

Antes de empezar cualquier trabajo:

1. Actualiza `main` (`git fetch --depth=50 origin main`) y parte siempre de la última versión.
2. Revisa las PR y las issues abiertas: `gh api 'repos/ElRafaOriginal/DEIROS/pulls?state=open'` y `gh api 'repos/ElRafaOriginal/DEIROS/issues?state=open'`. Lee su título, descripción y comentarios recientes.
3. Si una PR abierta (de Grok, de Claude o de Rafael) ya toca la misma función o zona de `index.html`, **no trabajes en paralelo sobre ella**: díselo a Rafael y propón esperar a que se fusione, o continuar sobre esa misma rama si él lo autoriza.
4. Si una issue abierta ya describe lo que se va a hacer, trabaja sobre ella (enlázala y termina la PR con `Closes #N`) en vez de duplicarla.
5. Respeta las decisiones que Rafael haya dejado escritas en issues y PR, vengan de quien vengan, salvo que contradigan estas reglas; en ese caso pregúntale.
