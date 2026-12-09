# IUX-11C3 — Informe de implementación local

**Fecha de cierre:** 9 de diciembre de 2026
**Estado:** cierre local con UAT funcional humana y ajustes finales aprobados; implementación versionada separadamente
**Naturaleza:** superficie C3 habilitada sólo en un proyecto demo dedicado; C4 y toda operación productiva continúan fuera de alcance

## 1. Base y límites

- Repositorio: `C:\Users\Rodolfo\Documents\projectoVoley`.
- Base verificada: `dev`, `origin/dev` y `HEAD` en
  `550af7cb63c3a8ce842a5ec7094e1eaa4468def1`, con C0–C2 integrados.
- Rama: `feat/iux-11c3-preview-confirmacion-fusion`.
- El corte queda sin staging, commits, merge, push o despliegue.
- No se ejecutaron población, reproyección, `apply`, backfill, construcción de índices ni cambios de
  configuración sobre UAT o remoto. Las escrituras se limitaron a proyectos `demo-*` efímeros y al
  proyecto local dedicado `demo-sportexa-iux11c3-uat`.
- `visuals/`, la configuración local existente, los emuladores UAT previos y sus datos no se
  modificaron ni detuvieron. El frontend y los emuladores C3 usan puertos alternativos.

El flag backend `ENABLE_IUX11C_MERGE` y el flag frontend
`NEXT_PUBLIC_ENABLE_IUX11C_MERGE` conservan default apagado. Por ello este corte no habilita por sí
solo la funcionalidad fuera del demo autorizado.

## 2. Contratos implementados

### 2.1 Preparación y preview

`prepareMyPersonMerge` acredita nuevamente Auth, correo verificado, candidatura B,
`RECOGNIZED_PENDING_MERGE`, custodia, identidad, assignments y exclusividad Persona–Cuenta. Compone
todo el conjunto 1..N, no sólo la candidata nueva, y calcula las consecuencias sobre Personas,
Membresías, Solicitudes, Invitaciones y capabilities.

Cada preparación persiste primero una generación privada e inmutable. Sus entradas, fuentes y
conflictos son documentos separados; se escriben en lotes acotados y la raíz pública del manifest se
crea únicamente después de marcar la generación `READY`. Una interrupción previa deja una generación
huérfana no publicable, nunca cobertura parcial presentada como completa. El manifest no contiene
arrays crecientes ni adopta un máximo funcional de 100 elecciones.

`getMyPersonMergePreview` entrega exclusivamente páginas de hasta 20 elementos y consulta con
`limit(pageSize + 1)`. El cursor está firmado y ligado a Cuenta, manifest, sección, revisión y digest.
La página conserva orden estable por documento y no escribe. Personas, Membresías, admisiones y
capabilities comparten el mismo `manifestRevision` y `consequenceDigest`.

El preview vence exactamente 24 horas después de `preparedAt`. Presenta:

- todas las fichas y la elección de principal;
- Membresías compatibles, historia y colisiones activas, con elección independiente de sobreviviente;
- Solicitudes e Invitaciones compatibles, redundantes o en colisión;
- capabilities efectivas y la Membresía que actúa como anchor;
- las Membresías, admisiones y permisos que se perderán según las elecciones actuales;
- la preservación explícita de Personas, referencias, obligaciones, pagos, saldos, deudas e historia.

### 2.2 Revalidación y confirmación

`confirmMyPersonMerge` exige revisión, digest, principal, elecciones completas y clave idempotente.
Los refs son opacos: el cliente no envía IDs de dominio, nombres, estados, motivos ni importes. La
ficha principal y cada Membresía sobreviviente se convierten en campos distintos del plan C2.

Antes de adquirir coordinación se releen:

- correo/candidatura, decisión B, custodia, identidad, assignments y revisiones;
- todas las raíces de Membresía, Solicitud, Invitación y grant incluidas en el digest;
- vigencia efectiva de capabilities: grant, slot, Cuenta, Persona, Membresía, validity anchor,
  Grupo activo, owner y `ownershipRevision`; para `GROUP_PAYMENT_NOTICE_REVIEW`, también Temporada
  abierta.

Un cambio produce preview stale y obliga a revisar uno nuevo. La confirmación no repara divergencias.
El plan se entrega al coordinador C2 mediante guards transaccionales: candidatura y custodia pasan a
`MERGING` junto con el receipt de confirmación; el commit las termina como `MERGED`, elimina la
candidatura y crea evidencia mínima.

Membresías perdedoras se finalizan por `PROFILE_MERGE` y las admisiones redundantes por el writer
canónico C2. Una capability anclada a una Membresía perdedora no se reescribe: deja de ser efectiva
por el ciclo de vida canónico de la Membresía a la que está asociado y conserva su historia. Si esa
Membresía se conserva pero la consolidación hace que el permiso permita actuar sobre la propia
identidad consolidada, C2 revoca el grant con motivo
`PROFILE_MERGE_SELF_CONFLICT`. No hay transferencia automática. Los demás efectos compatibles se
omiten del plan y permanecen intactos. Las raíces económicas no se reescriben.

### 2.3 Idempotencia, pérdida de respuesta y retención

La preparación y la confirmación derivan IDs deterministas de Cuenta + clave idempotente. El request
hash incluye manifest, digest, principal y elecciones canónicas. Un retry exacto recupera el mismo
resultado; reutilizar la clave con otro payload conflictúa. La recuperación consulta primero el
receipt existente, de modo que funciona aunque identidad, decisión o custodia ya estén en estado de
fusión.

La evidencia permanente mínima contiene IDs, Personas, principal anterior/elegida, outcomes,
revisiones, digest, actor, motivo, timestamps y refs de receipts. No copia nombres, correos, tarjetas
ni importes. La coordinación terminal conserva `purgeAfter` de 30 días. Al completar, C3 elimina
inmediatamente entradas, fuentes y conflictos del snapshot; previews vencidos o stale quedan para el
housekeeping C4 con la política documental de hasta 24 horas.

### 2.4 Autorización y Rules

Los cuatro callables derivan la Cuenta de Auth y no aceptan `accountId`. Los refs firmados impiden que
otra Cuenta consulte el preview o resultado. Rules niega acceso cliente tanto a las raíces
`personMergeManifests`, `personMergeConfirmations` y `personMergeEvidence` como a todas las
subcolecciones de generaciones. El coordinador C2 sigue inaccesible directamente.

El commit C2 publica todos los assignments y la principal elegida; desde entonces los readers C1
consideran todas las Personas para SUBJECT y self. La prevención de autoaprobación usa la identidad
consolidada. C3 no cambia por sí solo los contratos públicos legacy cuando el flag está apagado.

## 3. Interfaz y accesibilidad

La ficha personal abre un diálogo sólo para candidaturas B pendientes de fusión y sólo con el flag C3.
El flujo obliga a cargar todas las páginas antes de habilitar la confirmación. Radio buttons nativos
separan principal, Membresía y admisión sobreviviente; el resumen de capability se recalcula contra
la Membresía elegida.

El diálogo:

- enfoca el título, contiene el foco, admite `Escape` fuera de procesamiento y restaura el foco;
- usa `dialog`, `aria-modal`, headings, `role=status/alert` y controles de al menos 44 px;
- adapta tarjetas y acciones a 360/390 px y escritorio;
- bloquea doble clic mediante single-flight;
- conserva claves de preparación/confirmación en `sessionStorage`, incluso si se cierra y reabre;
- ofrece mensajes funcionales y nunca muestra códigos técnicos.

Si se pierde la respuesta, reintentar usa la misma intención. Si el backend devuelve un estado no
terminal, la UI consulta `operationRef` sin repetir efectos.

## 4. Evidencia automatizada

El focal C3 usa sólo Emulator sintético y cubre:

- fusión simple y sucesiva con tercera Persona;
- principal distinta de la Membresía sobreviviente;
- más de 21 Membresías con páginas físicas `20 + resto` y cursor firmado;
- Grupo archivado, Temporada cerrada y Membresía finalizada revisables;
- admisión compatible, Invitación/Solicitud redundantes y decisiones explícitas;
- capability válida, caducidad efectiva por anchor perdedor, revocación por asunto propio,
  ausencia de transferencia, slot y stale por cambio de ownership;
- vencimiento, acceso ajeno, doble confirmación concurrente, respuesta perdida e interrupción;
- assignments 1..N, acceso propio/ajeno y proyecciones privadas de Membresía/Pago;
- preservación de Persona, referencias, pago y saldo sintético;
- purga del snapshot confirmado y denegación Rules de raíz y subcolecciones.

Resultados registrados:

- unitarias focales C3: **3/3**;
- Emulator focal C3: **3/3**;
- regresiones focales: C2 **6/6**, C1 **2/2**, C0 **2/2** e IUX-11B **1/1**; C0 ejecutó
  inspección/`apply` sólo en su proyecto demo efímero;
- unitarias completas, tras incorporar el correctivo UAT: **514/515**; el único fallo es la deuda histórica IUX-06A
  `iux06aPresentation.test.js`, reproducida aisladamente **2/3**, que todavía espera
  `/gridTemplateColumns/` retirado por IUX-06D;
- TypeScript: aprobado;
- sintaxis Functions: **597/597** archivos JavaScript;
- lint baseline: aprobado, **30 errores y 8 warnings conocidos**, con 12 hallazgos resueltos respecto
  del baseline y sin deuda nueva atribuible a C3;
- build Next.js: aprobado, 24 páginas estáticas más rutas dinámicas;
- `git diff --check`: aprobado.

La corrida Emulator integral avanzó hasta un lote económico ajeno a C3 y cerró ese lote **32/34**:
dos expectativas concurrentes resultaron intermitentes. Una de ellas fue
`entregas solapadas serializan y una línea stale impide todos los efectos` (`0 !== 1`). No se atribuye
causa no comprobada. La repetición focal E3-03 completa pasó luego **11/11**. Las regresiones C0–C2/B
se ejecutaron además en forma focal y pasaron con los resultados anteriores. El focal C3 no ejecuta
`apply`; sólo la regresión C0 ejecutó su `apply` interno en un proyecto demo efímero, conforme al
contrato C0.

## 5. Costos y presupuestos

Medición local del focal final: aproximadamente 7,7 s para las tres pruebas una vez inicializados
los emuladores; no representa latencia ni facturación productiva.

- preview: 1 lectura de manifest y hasta 21 entradas por página;
- resultado: 1 lectura de confirmación más el resultado C2;
- generación: escrituras en lotes de hasta 400, sin publicar el manifest hasta cobertura completa;
- fuentes/conflictos al confirmar: páginas internas de hasta 200 y conteos acreditados antes de usar;
- capabilities: una consulta de slots por Cuenta, lecturas puntuales de Grupos y validación canónica
  de cada anchor; `GROUP_PAYMENT_NOTICE_REVIEW` añade su Temporada;
- efectos: conservan los presupuestos medidos de C2 y se ejecutan uno a uno con receipt recuperable.

No hay N+1 desde frontend ni una respuesta completa creciente. Preparación y confirmación son
lineales respecto de Personas y recursos reales; C4 debe medir carga/costo operativo y definir alertas
antes de habilitación productiva. C3 no introduce un máximo funcional oculto para declarar cobertura.

## 6. UAT local/LAN preparada

- Proyecto exclusivo: `demo-sportexa-iux11c3-uat`.
- Frontend local: `http://127.0.0.1:3200/profile/person`.
- Frontend LAN: `http://192.168.2.172:3200/profile/person`.
- Emulator UI local/LAN: `http://127.0.0.1:14100` y `http://192.168.2.172:14100`.
- Puertos exclusivos: Auth `19109`, Firestore `18100`, Functions `15101`.
- `BUILD_ID` servido después de sincronizar `.env.local` y reconstruir el frontend: `Tr8BqSrBKigsOI3OrPw9l`.
- Cuenta Google de Emulator: `iux11c3-merge@example.invalid`, UID `iux11c3-uat-merge`; no usar acceso por contraseña.
- Cuenta Owner auxiliar: `iux11c3-owner@example.invalid`.

Recorrido esperado:

1. Desde la portada, pulsar **Empezar ahora**. Este botón inicia `GoogleAuthProvider` con
   `signInWithPopup`; en el Emulator se usa `iux11c3-merge@example.invalid` y no se ingresa una
   contraseña. Abrir **Mi ficha**.
2. En **Pendientes de fusión**, revisar Bea y luego **Revisar fusión**. Comprobar Ana/Bea, mantener
   una principal y elegir por separado la Membresía de la otra ficha.
3. Ver la Invitación redundante, la Solicitud compatible, el permiso que perderá vigencia al
   finalizar la Membresía de la que depende y el permiso que se revocará para impedir operar sobre
   una obligación vinculada a la propia identidad consolidada; cargar
   cualquier página adicional antes de confirmar.
4. Confirmar y comprobar mensaje terminal, acceso posterior a historia/economía y ausencia de
   duplicados al reintentar.
5. Repetir con Carla como tercera ficha. Su procedencia es un Grupo archivado, Temporada cerrada y
   Membresía finalizada; esa historia debe mostrarse y no bloquear la revisión.

El bundle servido contiene `demo-sportexa-iux11c3-uat` y `192.168.2.172`; las respuestas HTTP local y
LAN fueron 200. Un smoke real por los callables del demo acreditó Auth, **2** candidaturas B,
preparación `READY`, preview `READY` y **2** Personas, con vencimiento a 24 horas. El proceso local
se inició con hosts/proyecto, flags B/C3 y secretos sintéticos explícitos; no se conecta al proyecto
UAT existente.

Verificación de escritorio del 2 de diciembre de 2026: el build servido autentica con
`sign_in_provider=google.com`, `aud=demo-sportexa-iux11c3-uat` y UID
`iux11c3-uat-merge`; carga Bea y Carla, y prepara el preview completo sin confirmar la fusión. Se
comprobó la respuesta LAN del frontend, Auth Emulator, Firestore, Functions y Emulator UI. El inicio
de sesión desde la IP LAN por HTTP no completa: el navegador marca el origen como no seguro y la
prueba termina cancelada. El intento no creó otra cuenta. El estado anterior y el preview verificado
quedaron exportados en checkpoints locales de Auth/Firestore antes y después de la prueba; no se
ejecutó el seed ni se reemplazaron IDs.

## 7. Archivos del corte

Nuevos:

- callables `prepare/get preview/confirm/get result`;
- contrato, módulo y handler C3 en `accountIdentities`;
- wizard, servicio y tipos frontend;
- pruebas unitarias y Emulator C3;
- seed y configuración local del demo dedicado;
- este informe.

Modificados:

- exports Functions y composición controlada de B/C2;
- coordinador C2 para guards atómicos de preparación/commit;
- Rules privadas;
- conexión frontend a puertos de Emulator configurables;
- runner de pruebas y scripts npm.

No se modificaron índices, datos remotos, configuración productiva ni `visuals/`.

## 8. Pendientes y estado real

C3 queda implementado localmente y listo para revisión técnica/humana, pero no debe declararse
habilitado ni productivo. Permanecen fuera de alcance:

- UAT humana de teclado, foco, 360/390 px, escritorio y recorrido funcional completo;
- C4: población/reproyección remota, housekeeping programado, índices/configuración remotos, flags,
  canary, observabilidad operativa, enable y rollback;
- cualquier apply, backfill o fusión sobre UAT/remoto;
- deuda histórica IUX-06A.

No apareció una nueva decisión funcional. La evidencia local no autoriza C4 ni convierte el demo en
un entorno productivo.

## 9. Correctivo posterior al hallazgo UAT del 2 de diciembre de 2026

### 9.1 Evidencia humana preservada y causa comprobada

Antes de toda escritura de recuperación se exportó Auth + Firestore del proyecto dedicado
`demo-sportexa-iux11c3-uat` a:

`C:\Users\Rodolfo\AppData\Local\Temp\sportexa-iux11c3-checkpoints\uat-human-failure-20261202-before-recovery`

El caso humano correspondía a la Cuenta `iux11c3-uat-merge`, Personas A/B y operación
`a61de61c2f387a6ebabfd19f31defd7f68c73631611345002d03d64ac3de5cbc`. La elección persistida era
Bea como principal y la Membresía de Ana como sobreviviente. La coordinación estaba
`FAILED_RECOVERABLE`, con ambos locks y assignments adquiridos, pero `effectIndex=0`: no se había
confirmado ninguna finalización, admisión ni revocación.

Los logs acreditan como primer error `Active Membership guard is missing`. La Membresía de Bea era
una raíz legacy v1 exclusiva y sin Períodos/active guard; el fixture había creado sólo el guard y la
contribución de Ana. No fue una respuesta perdida ni una confusión entre principal y Membresía
sobreviviente. El reader singular de C0, además, clasificaba cualquier identidad `MERGING/READY`
como incompatible. B clasificaba `MERGE_IN_PROGRESS` como candidatura común y su detalle exigía
custodia `UNLINKED`, por lo que ofrecía una revisión obsoleta sin una vía para redescubrir la
operación si el cliente no había recibido `operationRef`.

### 9.2 Correctivo y recuperación canónica

- `getMyPerson` acepta `READY` y un `MERGING` correlacionado, manteniendo la principal pública
  anterior hasta el commit; formas, campos o assignments divergentes continúan fallando cerrado.
- La finalización `PROFILE_MERGE` admite sólo la raíz legacy activa exclusiva, sin Períodos, guard ni
  lifecycle inesperados. La convierte mediante `finalizeMembership`, crea Período/lifecycle, actualiza
  contador, padrón y búsqueda y deja receipt `sourceIntegrity=LEGACY_ROOT_EXCLUSIVE`. Una raíz
  period-aware sin guard o cualquier duplicado continúa rechazándose.
- `MERGE_IN_PROGRESS` dejó de aparecer en **Por revisar**. Se muestra en **Pendientes de fusión** con
  estado explícito; su detalle exige correlación custodia–decisión–operación.
- `recoverMyPersonMerge` redescubre esa operación correlacionada. Tanto este comando como
  `getMyPersonMergeResult` llaman al recovery C2 sobre la misma coordinación; no crean otro merge ni
  repiten efectos.
- La UI reemplaza códigos de capabilities por nombres y alcances en español. Consulta económica es
  sólo lectura; registro de recepciones permite registrar cobros constatados de otras personas, no
  concede Tesorería y prohíbe operar contra la identidad propia. El Grupo, la conservación/pérdida y
  el motivo se muestran por acceso. Los códigos se conservan sólo en contratos internos/auditoría.
- El seed reproducible futuro crea ambas Membresías del conflicto con Período, active guard,
  contribución y entrada de búsqueda. No se volvió a ejecutar el seed sobre el caso humano.

Después del checkpoint, la operación existente se reanudó por la nueva vía canónica. Resultado:
`COMMITTED`, identidad `READY` revisión 3, principal/users.personaId=Bea, assignments A/B `ACTIVE`,
locks eliminados, Membresía de Ana activa y la de Bea finalizada v3 con motivo **Fusión de fichas**.
La Invitación quedó `identity_consolidated`; el acceso de consulta económica de Ana permanece
activo; el permiso para registrar recepciones que produciría autooperación quedó revocado. El Pago
original conserva Membresía, Persona, saldo `4800` y marcador. El contador quedó `READY=1`, sólo la
Membresía sobreviviente conserva contribución/entrada de búsqueda. Hay exactamente tres receipts y
cuatro eventos de reproyección, sin duplicados. Bea ya no existe como candidatura; Carla continúa
como tercera ficha pendiente válida.

### 9.3 Evidencia sintética y límites reales del demo

El focal Emulator efímero reprodujo antes de recuperar el caso humano: principal distinta de la
actual, elección independiente de la Membresía anterior, interrupción tras efecto, recarga,
redescubrimiento, recovery y retry con la misma intención. Acreditó reader propio durante
`MERGING`, clasificación de candidatura, commit único, fusión sucesiva, Rules y conservación de
Pago/referencias. Resultado: `3/3` pruebas.

Controles ejecutados:

- contratos/unidades focales: `8/8`;
- TypeScript: aprobado;
- lint: aprobado;
- build: aprobado;
- suite unitaria: `514/515`; único fallo histórico IUX-06A
  `iux06aPresentation.test.js` por `gridTemplateColumns`, sin relación con C3;
- focal Emulator C3: aprobado;
- regresión focal C1 de readers, modo sombra y ausencia de escrituras: `2/2` aprobada en Emulator
  efímero aislado;
- sintaxis de Functions afectadas: aprobada.

El smoke posterior confirmó Ficha propia, candidatura autoritativa, estado de coordinación,
assignments, Membresías, admisión, grants, Pago, contador y proyecciones persistidas. Al ampliar el
smoke a todos los readers aparecieron incompatibilidades preexistentes del fixture: otras raíces
legacy sintéticas y contextos mínimos, ajenos a los tres efectos de esta operación, no tienen todos
los guards/documentos que exigen Mis grupos, historia, Tesorería y roster Owner. No se ocultaron ni
se repararon manualmente. El seed futuro queda corregido, pero el demo humano preservado no debe
usarse para declarar aprobadas esas superficies hasta recrear otro escenario autorizado o proveer
una materialización canónica específica.

El build corregido `Tr8BqSrBKigsOI3OrPw9l` responde 200 y acredita ese mismo BUILD_ID en
`http://127.0.0.1:3200/profile/person` y `http://192.168.2.172:3200/profile/person`. La conexión sigue
limitada al proyecto demo y sus puertos locales. UAT no queda aprobada.

## 10. Validación canónica posterior, separada del incidente humano

### 10.1 Preservación y nuevo proyecto

El demo del incidente, su operación recuperada y el checkpoint indicado en 9.1 permanecen intactos;
no se ejecutaron seed, limpieza ni nuevas fusiones sobre `demo-sportexa-iux11c3-uat`. Para completar
la evidencia se creó otro proyecto Emulator exclusivo: `demo-sportexa-iux11c3-clean`, con Auth
`19209`, Firestore `18200`, Functions `15200` y UI `14200`.

El seed reproducible crea tres Cuentas enlazadas a `google.com`, sin contraseña, y un escenario con
Personas A/B/C, Owner y Persona ajena. Las Membresías activas, Períodos, guards, lifecycle, contador
y búsqueda se crean con los writers canónicos. La preparación directa se limita y queda declarada a
datos para los que no existe un writer de fixtures arbitrarios: Cuentas/Personas/identidad inicial,
Grupos/Temporadas/open-season guards, Membresía histórica finalizada, obligaciones/recepción y grants
de capabilities. Antes de fusionar se verifican exclusividad, Períodos, lifecycle, contador y
proyección.

Durante la preparación se comprobaron defectos del fixture, no se los atribuyó automáticamente a la
aplicación: versiones incompatibles de Grupo/Temporada, ausencia de `openSeasonGuard`, campos no
canónicos de Pago/concepto, revisión económica insuficiente, IDs no canónicos de slots y proveedor
Google no enlazado al crear la Cuenta. Todos fueron corregidos en el seed; los slots usan los
constructores de dominio y el proveedor se enlaza después de `createUser` mediante `updateUser`.

### 10.2 Callables y comportamiento observado

El recorrido mediante callables reales acreditó:

- principal Bea y Membresía de Ana como elecciones independientes;
- respuesta HTTP descartada intencionalmente, retry idéntico con `recovered=true` y consulta del
  mismo resultado `COMMITTED`;
- Mis grupos con dos Grupos actuales, historial con la Membresía finalizada, dos obligaciones y la
  recepción/pago parcial original;
- saldos exactos `6000` y `12000`, referencias de Persona/Membresía/Pago sin reescritura y ausencia
  de obligaciones para la Cuenta ajena;
- padrón y contador Owner en `1`, capability de Tesorería vigente y capability de registro directo
  revocada por conflicto con la identidad propia;
- fusión sucesiva de Carla, assignment activo y principal Bea conservada.

Los consumidores consolidados y la resolución de capabilities se habilitan sólo si se ejecuta en
Emulator y el proyecto es exactamente `demo-sportexa-iux11c3-clean` (o mediante el flag local
explícito). La autoridad por defecto fuera del demo no cambia; esto no entrega C4. Las lecturas
recorren assignments paginados, exigen cobertura completa y no escriben.

El recorrido Owner detectó y permitió corregir otra brecha real: el padrón actual conservaba el
nombre de la Persona original de la Membresía sobreviviente. Bajo el gate del demo, la presentación
actual ahora resuelve la principal y el commit actualiza atómicamente nombre, orden y prefijos de las
entradas de búsqueda activas. El padrón y la búsqueda por `bea` muestran **Bea Canónica**; historia y
auditoría conservan Ana y las referencias originales. No se materializó ni se aplicó este cambio en
UAT/remoto.

### 10.3 Navegador real

Chrome headless ejecutó el login por el popup real de Google Auth Emulator y el frontend servido,
sin tokens inyectados ni login por contraseña. Resultado:

- escritorio `1440 × 900`: preview completo, etiquetas de ficha original, principal Bea,
  Membresía de Ana, consecuencias de admisiones/capabilities y confirmación terminal;
- recarga posterior: Ficha personal Bea, dos Grupos actuales, historial de Club conflicto, dos
  obligaciones (`$ 120,00` y `$ 60,00`) y Economía personal con el pago parcial;
- Owner: padrón/contador autoritativos, una Membresía activa presentada como Bea y búsqueda por el
  nombre principal;
- móvil `390 × 844`: preview de Carla, confirmación, recarga inmediata durante el recorrido y
  recuperación/resultado sin crear una operación nueva; Bea permaneció principal.

No hubo errores JavaScript de página. Las capturas de evidencia se guardaron sólo en
`%LOCALAPPDATA%\Temp\iux11c3-browser-tools`; `visuals/` no se modificó.

### 10.4 Límite exacto del tratamiento legacy

El positivo existente confirma la única compatibilidad admitida: raíz legacy activa exclusiva, sin
Períodos, active guard ni lifecycle inesperados. Se agregaron negativos de comportamiento para:

- dos raíces activas de la misma Persona y Grupo;
- guard contradictorio sobre raíz legacy;
- Período existente sin metadatos correlacionados en la raíz.

Los tres casos se rechazan, las Membresías permanecen activas y no se crea receipt. Por lo tanto el
correctivo no es una reparación genérica y no acepta divergencias. El incidente combinó un fixture
legacy reconocido por contrato con dos defectos de aplicación ya corregidos: el writer rechazaba
esa forma soportada y el reader trataba una transición `MERGING` correlacionada como corrupción.

### 10.5 Estado para retomar UAT

El escenario limpio se vuelve a dejar en estado inicial, sin fusiones confirmadas, y se sirve con:

- frontend local: `http://127.0.0.1:3210/profile/person`;
- frontend LAN: `http://192.168.2.172:3210/profile/person`;
- BUILD_ID servido y verificado en ambas URLs: `n9nVG1fCtwGeb1POppcV0`;
- Emulator UI: `http://127.0.0.1:14200` y `http://192.168.2.172:14200`;
- Cuenta de fusión: `iux11c3-clean-merge@example.invalid`;
- Cuenta Owner: `iux11c3-clean-owner@example.invalid`;
- Cuenta ajena: `iux11c3-clean-foreign@example.invalid`.

Desde **Ingresar con Google**, seleccionar la fila de la Cuenta exacta ya existente. No pulsar
**Add new account** y no ingresar contraseña. La validación automatizada y el recorrido de navegador
quedan aprobados; la UAT humana sigue pendiente y no se declara aprobada.

## 11. Aceptación funcional limitada y ajustes posteriores

### 11.1 Alcance de la aceptación humana

El 3 de diciembre de 2026 el usuario confirmó satisfactoriamente el recorrido funcional de fusión
probado en UAT. La aceptación queda limitada a ese recorrido: no aprueba los ajustes de presentación,
historial, foco y pestañas incorporados después ni habilita C4, producción o datos remotos.

### 11.2 Consecuencias y revisión accesible

El preview presenta las consecuencias a partir del plan autoritativo, sin recalcular permisos en el
cliente ni cambiar Rules:

- Personas: **Se elige como principal** o **Se conserva en la historia**;
- Membresías: **Continúa**, **Finaliza** o **Por definir**;
- admisiones y permisos: **Se conserva**, **Se pierde**, **Se cancela** o **Por definir**, según el
  resultado y los conflictos que devuelve el backend.

Cada estado combina icono y texto, se actualiza al cambiar la principal o la Membresía sobreviviente
y no depende sólo del color. **Revisar datos** descarta respuestas tardías, desplaza y enfoca el
encabezado del detalle sólo después de la acción explícita y respeta `prefers-reduced-motion`. El
control incorpora estados hover, foco, cursor y disabled consistentes.

Las pestañas **Por revisar**, **Descartadas** y **Pendientes de fusión** adoptan el patrón integrado
de Economía del Grupo: `tablist`/`tab`/`tabpanel`, navegación con flechas, Inicio y Fin, foco visible
y grilla sin overflow en 360/390 px. Se preservan estado, paginación, navegación y autorización.

### 11.3 Historial y Grupos archivados

La causa comprobada de que el Grupo archivado no fuera localizable era de presentación: **Mis
grupos** excluye correctamente los archivados; el reader de historial sí hidrataba el contexto
autorizado, pero su DTO omitía el estado del Grupo y el motivo de la finalización. La decisión
post-UAT retira el acceso agregado en Mis grupos: la entrada canónica permanece exclusivamente en
**Mi perfil → Historial de grupos**, donde se proyectan nombre, fechas y estado archivado.

El motivo **Fusión de fichas** se acredita exclusivamente con el receipt canónico
`PROFILE_MERGE_FINALIZED`; no se infiere por estado, fecha o archivo. La consulta continúa filtrando
`estado == finalizada`, es read-only y no concede acceso administrativo. Por eso una Membresía activa
en un Grupo archivado no se presenta falsamente como finalizada. Incluir esas Membresías activas en
Historial requeriría ampliar el contrato vigente; no fue necesario ni se introdujo esa clasificación.

La lectura adicional de receipts queda acotada a los IDs entregados en la página. El techo medido y
verificado es 123 lecturas para página inicial y 124 con cursor; sin receipts, el costo representativo
anterior se conserva.

### 11.4 Acreditación por correo

La revisión de código confirma el contrato aprobado. La candidatura se proyecta desde
`personas.emailContacto` de la ficha administrativa. En listado, detalle y comandos, Firebase Admin
obtiene la Cuenta con `getUser(uid)`, exige que su correo primario tenga `emailVerified === true`, lo
normaliza, calcula el lookup protegido y lo contrasta con el de la candidatura.

El correo de contacto de la Persona propia no acredita identidad ni crea coincidencias por sí mismo:
el bootstrap propio no escribe candidaturas administrativas. En el producto actual tampoco existe un
editor posterior de ese correo desde Ficha personal; esa ausencia de edición no cambia la autoridad
de acreditación.

### 11.5 Evidencia y estado del demo de revisión

Se preservaron el demo del incidente, su checkpoint, la operación recuperada y el demo limpio
anterior. Para estos ajustes se utilizó exclusivamente `demo-sportexa-iux11c3-review` (Auth `19309`,
Firestore `18300`, Functions `15300`, UI `14300`). La inspección final read-only acredita identidad
`MIRRORED_SINGLE` revisión 1, principal Ana, sólo su assignment activo, candidaturas Bea/Carla y cero
confirmaciones, coordinaciones, manifests o credenciales de preview. No hay una fusión confirmada.

Evidencia ejecutada:

- focales unitarios de historial, contrato de correo, consecuencias, foco y pestañas: aprobados;
- focales Emulator C3 e historial: aprobados;
- recorrido Chrome real en escritorio y 360/390 px: motivo de fusión, estado archivado, acceso desde
  Mis grupos, foco posterior a la acción, indicadores reactivos y ausencia de overflow aprobados;
- TypeScript, lint baseline, sintaxis Functions y build: aprobados;
- suite unitaria completa: conserva únicamente la deuda histórica IUX-06A; no se atribuye a C3.

Build servido para revisar los ajustes:

- BUILD_ID: `9EYYJPbDi6FyMee8TMAtt`;
- frontend local: `http://127.0.0.1:3220/profile/person`;
- frontend LAN: `http://192.168.2.172:3220/profile/person`;
- Emulator UI: `http://127.0.0.1:14300` y `http://192.168.2.172:14300`;
- Cuenta de fusión: `iux11c3-clean-merge@example.invalid`;
- Cuenta Owner: `iux11c3-clean-owner@example.invalid`;
- Cuenta ajena: `iux11c3-clean-foreign@example.invalid`.

En **Continuar con Google**, seleccionar la Cuenta exacta ya existente; no agregar una Cuenta ni usar
contraseña. Los ajustes de esta sección quedan pendientes de revisión humana y no se declaran
aprobados.

## 12. Ajustes post-UAT autorizados el 4 de diciembre de 2026

Se incorporaron, sin alterar la aprobación funcional anterior:

- alta propia con correo Auth/Admin de sólo lectura, payload cerrado sin correo, error explícito si
  falta y preservación de `emailContacto` en Personas existentes;
- presencia backend `PRESENT | ABSENT | UNKNOWN` para Por revisar/Pendientes de fusión, independiente
  de pestaña y página, sin indicador en Descartadas ni consultas por tarjeta;
- `RefreshButton` compartido y protección single-flight;
- descarte explícito de `RECOGNIZED_PENDING_MERGE`, con explicación de conservación, revalidación
  transaccional e invalidación de previews `PREPARED`;
- rechazo del descarte cuando la fusión está en curso/confirmada, manteniendo **Retomar fusión** y sin
  reversión;
- navegación de historial únicamente desde Mi perfil.

La consulta de presencia inspecciona hasta 30 candidaturas/decisiones correlacionadas. Si no acredita
cobertura total devuelve `UNKNOWN`, no `ABSENT`; su presupuesto máximo declarado es 88 lecturas para
el listado combinado. El descarte inspecciona hasta 50 manifests de la Cuenta y falla cerrado ante
cobertura mayor, en vez de dejar previews vigentes sin revisar.

La aceptación funcional anterior sigue vigente. Todos los elementos de esta sección permanecen
pendientes de UAT humana específica.

### 12.1 Evidencia local de los ajustes

- Unitarios focales: `21/21`.
- Suite unitaria completa: `520/521`; el único fallo continúa siendo IUX-06A
  (`iux06aPresentation.test.js`, `gridTemplateColumns`), sin atribución a C3.
- Emulator C3: `6/6`, incluidos descarte reconocido, preview invalidado, rechazo de descarte durante
  recovery y carrera simultánea descarte–confirmación con un solo resultado autoritativo.
- Emulator IUX-11B: `1/1`; incluye presencia independiente de la primera página, rechazo estable,
  reconsideración y reglas vigentes de correo verificado.
- Emulator Mi perfil/IUX-09: `18/18`; correo de Firebase Auth en alta, rechazo de payload con correo,
  concurrencia y preservación del correo de una Persona existente tras cambiar el correo Auth.
- TypeScript, lint baseline, sintaxis Functions y build Next.js: aprobados.
- Chrome real sobre el demo de revisión: punto accesible en Pendientes de fusión, ausencia de punto en
  Descartadas, `RefreshButton`, acciones de descarte/revisión sobre reconocida, ausencia del acceso de
  historial en Mis grupos, acceso conservado en Mi perfil y cero overflow en 360/390 px.

El navegador no descartó ni fusionó candidaturas. Las consultas reales sólo generaron los
credentials/rate limits operativos previstos; Personas, candidaturas, assignments y operaciones del
demo permanecieron sin modificación funcional.

La inspección read-only de cierre registra el estado actualmente preservado del demo, sin
reseeding ni reparación: `accountIdentities/iux11c3-clean-merge` está `READY`, revisión 3, con
`iux11c3-clean-person-b` como principal; `users.personaId` coincide con esa principal; los
assignments de las Personas A y B permanecen `ACTIVE`; y existe una coordinación de fusión
`COMMITTED` (revisión esperada 1, revisión final 3, dos efectos adquiridos y liberados). Este estado
reemplaza únicamente la descripción estática anterior del demo como “inicial”; no se atribuye la
operación a las pruebas post-UAT ni se borra o recrea su evidencia.

Build post-UAT servido:

- BUILD_ID: `wpcB-eUOiBRk1lF1InfwT`;
- local: `http://127.0.0.1:3220/profile/person`;
- LAN: `http://192.168.2.172:3220/profile/person`;
- Emulator UI: `http://127.0.0.1:14300` y `http://192.168.2.172:14300`;
- Cuenta: `iux11c3-clean-merge@example.invalid`, seleccionada desde **Continuar con Google**, sin
  contraseña ni alta de otra Cuenta.

Estos ajustes no se declaran aprobados por la evidencia automatizada; requieren la revisión humana
post-UAT indicada.

## 13. Ajustes adicionales de UAT del 4 de diciembre de 2026

La aceptación funcional humana del recorrido de fusión registrada en 11.1 se conserva. Esta
iteración agrega exclusivamente ajustes de presentación, accesibilidad y estados previos a crear o
vincular la ficha; no modifica las reglas de identidad, candidatura, fusión, Membresías ni economía.
Los ajustes nuevos continúan pendientes de revisión humana.

Se implementó:

- estilo y estado operativo coherentes para **Solicitar ingreso** y **Cancelar solicitud**, con foco
  visible, cursor, carga, `disabled`, `aria-busy` y las protecciones existentes contra dobles acciones;
- modal accesible para **Esta ficha no es mía**, sin `alert/confirm` nativo: explica el descarte y la
  reconsideración, conserva Persona, Membresías e historia, contiene el foco, admite Escape, devuelve
  el foco al disparador y mantiene visible el error para reintentar con la misma clave idempotente;
- aviso no bloqueante antes del alta propia cuando la presencia backend de candidaturas Por revisar
  es `PRESENT`; **Revisar fichas** abre esa pestaña, desplaza y enfoca su encabezado. `UNKNOWN` no se
  interpreta como ausencia y el alta propia continúa disponible;
- explicación coherente de la ficha personal, sin sugerir que crearla concede una Membresía;
- avisos compartidos en Historial y Mis obligaciones únicamente cuando la ausencia de Persona está
  confirmada, con enlace a `/profile/person`; los errores de sesión, lectura o vinculación conservan
  su estado de error.

Durante la validación se comprobó y corrigió un defecto del propio ajuste: la recarga autoritativa
posterior a descartar o reconsiderar limpiaba el mensaje de éxito recién publicado. El mensaje ahora
se establece después de completar la recarga. También se detectó que el fixture inicial del Grupo de
ingreso contenía el campo no canónico `visibility`; el reader real lo rechazó correctamente con
`GROUP_NOT_AVAILABLE`. Se eliminó ese campo únicamente del seed y del fixture sintético actual. No
se relajó el contrato de aplicación ni se atribuyó el rechazo al producto.

### 13.1 Demo aislado y preparación

Se creó `demo-sportexa-iux11c3-adjustments`, separado del proyecto UAT habitual, del demo del
incidente y del demo de revisión. La preparación usa Firebase Admin sólo dentro del Emulator: las
Cuentas Auth se crean canónicamente y los documentos sintéticos directos se limitan a Personas,
custodia, candidatura, Grupo/Temporada y estados deliberadamente contradictorios necesarios para
acreditar las ramas de presentación. El seed valida el project ID y deja descritos los escenarios.
No se reseedearon ni borraron los demos anteriores.

Cuentas disponibles mediante **Continuar con Google**:

- `iux11c3-adjust-candidate@example.invalid`: sin Persona y con candidatura Por revisar acreditada;
- `iux11c3-adjust-empty@example.invalid`: sin Persona y sin candidaturas;
- `iux11c3-adjust-recognized@example.invalid`: Persona existente y candidatura reconocida pendiente
  de fusión, reservada para revisar el modal sin consumir una fusión;
- `iux11c3-adjust-join@example.invalid`: Persona existente y Grupo de ingreso
  `iux11c3-adjust-join-group`;
- `iux11c3-adjust-inconsistent@example.invalid`: vínculo deliberadamente inconsistente para separar
  ausencia de error;
- `iux11c3-adjust-owner@example.invalid`: Owner del Grupo sintético.

El recorrido automatizado de descarte sobre la primera Cuenta terminó con una reconsideración
canónica, por lo que la candidatura quedó nuevamente Por revisar. El recorrido de ingreso creó y
canceló una solicitud real; la Cuenta puede usar **Preparar una nueva solicitud** para repetir la
revisión humana. No se fusionó ni se eliminó ninguna ficha.

### 13.2 Evidencia automatizada y de navegador

- Unitarios focales de C3 y estos ajustes: `23/23`.
- Suite unitaria completa: `522/523`; el único fallo continúa siendo la deuda histórica IUX-06A
  (`iux06aPresentation.test.js`, ausencia de `gridTemplateColumns`), no una regresión de C3.
- Emulator C3: `6/6`; IUX-11B: `1/1`; Mi perfil/IUX-09: `18/18`; IUX-06B: `1/1`.
- TypeScript, sintaxis Functions, build Next.js y lint baseline aprobados. El baseline conserva 30
  errores y 8 warnings históricos, con 12 incidencias resueltas respecto de su referencia.
- Chrome real, Cuenta con candidatura: aviso acreditado, foco desde **Revisar fichas**, Escape,
  Cancelar, retorno de foco, confirmación y reconsideración canónicas; sin overflow a 390 ni 360 px.
- Chrome real, Cuenta sin candidatura: no muestra el aviso preventivo y presenta los textos exactos
  de ausencia confirmada en Historial y Mis obligaciones.
- Chrome real, ingreso: creación y cancelación mediante los callables reales, sin doble efecto.

La Cuenta deliberadamente inconsistente no completa la selección en el popup del Auth Emulator en
esta sesión. No se reparó ni se convirtió esa limitación en un resultado positivo: la separación
entre ausencia y error queda acreditada por el focal Emulator IUX-09 y las pruebas unitarias del
contrato de presentación. La selección repetida de Cuentas en Auth Emulator también mostró demoras
intermitentes; los reintentos eligieron la misma Cuenta y no alteraron datos de aplicación.

### 13.3 Build para revisión humana

- BUILD_ID: `yN1EvYrLDe9weQLOert9u`;
- frontend local: `http://127.0.0.1:3220/profile/person`;
- frontend LAN: `http://192.168.2.172:3220/profile/person`;
- Emulator UI local: `http://127.0.0.1:14400`;
- Emulator UI LAN: `http://192.168.2.172:14400`;
- Auth `19409`, Firestore `18400` y Functions `15400`, todos del proyecto dedicado
  `demo-sportexa-iux11c3-adjustments`.

En **Continuar con Google**, seleccionar exactamente una de las Cuentas anteriores. No usar
contraseña ni crear otra Cuenta. Para revisar el aviso y su navegación usar `adjust-candidate`; para
la ausencia real usar `adjust-empty`; para el modal sobre una reconocida usar `adjust-recognized`;
y para ingreso abrir `/join/groups/iux11c3-adjust-join-group` con `adjust-join`. Estos ajustes no se
declaran aprobados hasta completar su UAT humana.

## 14. Ajustes de Resumen y avisos de ausencia del 4 de diciembre de 2026

Se retiró exclusivamente el correo de contacto de la tarjeta **Ficha personal** de **Mi perfil →
Resumen**. La tarjeta **Cuenta** conserva el correo de acceso y no se modificaron datos, DTOs,
readers, contratos ni las demás presentaciones del correo.

Historial de grupos y Mis obligaciones reutilizan `PersonRequiredNotice`, ahora alineado con el
patrón de Explorar grupos: fondo y borde amarillo tenue, esquinas redondeadas, texto y enlace en
líneas separadas y enlace subrayado **Completar ficha personal** a `/profile/person`. Los textos son:

- “Necesitás completar tu ficha personal para consultar tu historial de grupos.”
- “Necesitás completar tu ficha personal para consultar tus obligaciones.”

El aviso continúa condicionado exclusivamente a `personStatus === "empty"`. Los estados de carga,
error, vínculo inconsistente y sesión inválida mantienen sus ramas propias; tampoco cambiaron los
encabezados ni el enlace Volver proporcionados por `GroupPageShell`.

Evidencia ejecutada:

- focal unitario IUX-11C3: `7/7`;
- lint focal de los cuatro componentes/páginas modificados: aprobado;
- TypeScript y build Next.js: aprobados;
- Chrome real contra `demo-sportexa-iux11c3-adjustments`: tarjeta de Cuenta con correo, tarjeta de
  Ficha personal sin correo de contacto, textos/estilos/enlaces exactos y ausencia de overflow a
  1280, 390 y 360 px;
- `git diff --check`: aprobado.

Build servido para revisar estos dos ajustes:

- BUILD_ID: `uylvdudP002rnfIuf-l8V`;
- frontend local: `http://127.0.0.1:3220/profile/info`;
- frontend LAN: `http://192.168.2.172:3220/profile/info`;
- Emulator UI local: `http://127.0.0.1:14400`;
- Emulator UI LAN: `http://192.168.2.172:14400`.

Usar `iux11c3-adjust-join@example.invalid` para revisar Resumen y
`iux11c3-adjust-empty@example.invalid` para Historial y Mis obligaciones, siempre desde **Continuar
con Google**. Estos dos ajustes quedan pendientes de revisión humana.

## 15. Cierre local aprobado

El usuario confirmó la UAT completa de C3, incluidos los ajustes finales del BUILD_ID
`uylvdudP002rnfIuf-l8V`. Quedan aprobados el recorrido funcional, los correctivos post-UAT y la
revisión final de Resumen/avisos. Las menciones previas a “pendiente de revisión humana” son la
cronología de cada entrega y quedan superadas por esta aceptación final.

La evidencia humana comprende los builds y escenarios de §§9–14. La evidencia automatizada final,
ejecutada por separado en Emulator demo efímero, fue: C3 `6/6`, C2 `6/6`, C1 `2/2`, C0 `2/2` y B
`1/1`; TypeScript, lint baseline, sintaxis Functions `603/603`, build y diff check aprobaron. La suite
unitaria completa no se declara aprobada: `522/523` por la deuda histórica IUX-06A
(`iux06aPresentation.test.js`, `gridTemplateColumns`), sin relación con C3.

El incidente original, su checkpoint y la operación recuperada permanecen preservados. La causa
comprobada fue interpretar una transición `MERGING` correlacionada y recuperable como vinculación
divergente después de efectos adquiridos. El recovery completó la misma operación idempotente, sin
crear otra fusión ni duplicar efectos.

La implementación/pruebas se versionó en `d24084ed` sobre base
`550af7cb63c3a8ce842a5ec7094e1eaa4468def1`. C4 y toda habilitación productiva continúan pendientes;
no hubo merge, push, deploy ni operaciones remotas. La reversión de fusiones confirmadas permanece
fuera de alcance.
