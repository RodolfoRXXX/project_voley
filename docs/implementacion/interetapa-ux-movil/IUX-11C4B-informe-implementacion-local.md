# IUX-11C4B — Informe de implementación local

**Fecha:** 10 de diciembre de 2026
**Estado:** cierre técnico local completo; producción y operación remota no habilitadas
**Base:** `dev/origin/dev@93659f76ebce5d61a84e6d0bb33de3bf61e1dc68`
**Rama:** `feat/iux-11c4b-operadores-recovery`

## 1. Resultado

C4B incorpora un operador interno para inventariar coordinaciones y recuperar una operación existente.
No agrega callables, endpoints administrativos ni permisos cliente. La ejecución está bloqueada fuera de
un Firestore Emulator loopback y de un proyecto explícito `demo-*`.

También incorpora un runner separado para inspeccionar/materializar identidades C0 y para
inspeccionar/aplicar el backfill de candidaturas B. Ambos reutilizan los writers existentes, exigen
manifiesto y conservan sus guardas Emulator. Inspección y ejecución son comandos distintos; una
candidatura ya existente que no coincide con la proyección esperada se informa como
`CANDIDATE_DIVERGENCE` y no se modifica.

Quedan separados cuatro comandos:

- `inventory`: enumera operaciones por páginas y muestra estado, antigüedad, progreso y locks;
- `inspect`: relee una operación exacta y emite su revisión autoritativa;
- `dry-run`: valida proyecto, operador, operación, revisión y recuperabilidad sin escribir dominio;
- `recover`: adquiere un lease operacional y entrega la misma `operationRef` al coordinador C2.

El manifest local liga comando, ambiente explícito `emulator`, proyecto, operador, SHA de fuente y operación. También sella con
`manifestHash` el binding, cursor, contadores y checkpoints: una edición local se rechaza antes de continuar. Ese hash sin clave
acredita integridad del archivo, no autoridad. Reanudar con otro binding
falla `MANIFEST_INCOMPATIBLE`. El cursor se persiste después de cada página. Para recovery se conserva
el mismo `recoveryRunId`, de modo que una interrupción puede reintentarse sin crear otra fusión. Un
fallo incrementa `failures` y registra sólo un `lastError.code` sanitizado, sin avanzar el cursor.
Los manifiestos de identidades/candidaturas ligan además modo y tamaño de página; no pueden reciclarse
entre inspect y apply.

## 2. Autoridad y seguridad

Una etiqueta `operator` dentro del manifest no acredita autoridad. La autoridad local realmente comprobada es una allowlist
backend `IUX11_C4B_EMULATOR_OPERATOR_IDS`, aceptada únicamente con:

- `FIRESTORE_EMULATOR_HOST` loopback y con puerto;
- proyecto efectivo y argumento `--project` idénticos;
- identificador `demo-*`;
- `--operator` presente en la allowlist.

Fuera de esas condiciones se falla antes de inicializar Firebase. No se implementó un proveedor remoto.
La selección de cuenta de servicio, IAM y responsables del entorno es una decisión operativa C4R y no se
reemplaza por esta allowlist local.

Rules deniega acceso cliente a `identityMergeOperatorLeases` e `identityMergeOperatorAudit`. Los leases
no borran ni fuerzan `personIdentityMergeLocks`: una revisión distinta, un lock ajeno o un estado no
recuperable detienen la ejecución. El lease dura 60 segundos; otro operador no puede tomarlo mientras
está activo. Un manifest interrumpido reutiliza su `runId`; vencido el lease, la misma operación puede
retomarse sin editar locks manualmente.

La auditoría de una ejecución guarda hashes de operador y operación, `runId`, estados anterior/posterior,
outcome y timestamp. No contiene nombres, correos, importes, saldos ni snapshots económicos. Inventario,
inspect y dry-run no escriben datos de dominio, leases ni auditoría; sólo actualizan el manifest local
indicado por el operador. `recover` es el único comando C4B que adquiere/actualiza lease y emite auditoría mínima.

## 3. Revisión, concurrencia e idempotencia

La revisión es el token exacto `seconds:nanoseconds` de `DocumentSnapshot.updateTime`, no un timestamp
redondeado. Un estado no terminal exige coincidencia exacta antes de adquirir el lease. Las elecciones,
el plan y los receipts no se reconstruyen: recovery invoca `coordinator.execute({ operationRef })` sobre
el plan persistido.

Dos operadores concurrentes producen uno de estos resultados válidos:

- uno adquiere el lease y el otro recibe `OPERATOR_LEASE_ACTIVE`;
- el primero completa antes de la segunda adquisición y el segundo recupera `COMMITTED`;
- una modificación no terminal cambia la revisión y el segundo recibe `OPERATION_CHANGED`.

Se corrigió durante las pruebas una carrera: el resultado `COMMITTED` se reconoce antes de rechazar una
revisión anterior. Así, una respuesta perdida después del commit devuelve el resultado terminal y no
reenvía efectos. Los estados no terminales siguen sujetos a revisión exacta.

## 4. Paginación y presupuestos

El inventario ordena por ID de documento, usa lookahead de uno y pagina como máximo 20 coordinaciones.
Cada fila se relee antes de calcular locks y expone su revisión. `COMPLETE` acredita que el cursor llegó al
fin del universo de IDs, no una fotografía transaccional de todas las páginas; cada operación debe volver
a inspeccionarse antes de recovery. Una operación modificada entre páginas se devuelve con su revisión y
estado observados en la página correspondiente.

| Operación | Lecturas Firestore C4B | Escrituras C4B |
| --- | ---: | ---: |
| inventario vacío | 0 | 0 |
| página `P`, lookahead y `L` locks | hasta `P+1 + P + L` | 0 |
| página máxima, 20 operaciones × 30 Personas | hasta 641 | 0 |
| inspect/dry-run de 30 Personas | hasta 31 | 0 |
| adquirir recovery | 2 transaccionales | 1 lease |
| finalizar recovery | 1 transaccional | 1 actualización de lease + 1 auditoría |
| respuesta perdida ya `COMMITTED` | detalle + 1 lectura transaccional | 0 |
| candidaturas, inspect de página `P` + lookahead | hasta `1 + 3P` | 0 |
| candidaturas, apply de página `P` + lookahead | hasta `1 + 4P` | hasta `2P` |

El focal observó 2 lecturas para una página de una coordinación sin Personas y 41 para una página llena
con lookahead y 20 coordinaciones sin locks. El techo 641 es conservador para la cardinalidad vigente de
30 Personas y debe medirse en el ambiente objetivo antes de canary.

El backfill B pagina por ID con máximo 100 y lookahead. Por eso su techo conservador es 301 lecturas en
inspect y 401 lecturas/200 escrituras en apply por página; una divergencia o una repetición exacta hace
cero escrituras para ese registro. La materialización C0 conserva los presupuestos y criterios ya
acreditados por su focal 0/1/100/101; el wrapper C4B no agrega lecturas de dominio.

## 5. Evidencia

- Unitarias C4B: **6/6**.
- Emulator C4B: **7/7 subpruebas** (**8/8** contando suite y subpruebas en TAP).
- Volúmenes: universo vacío, uno y 101; paginación de 20 y mutación entre páginas.
- Estados: confirmado, recuperable, incompatible y locks propios/ajenos.
- Concurrencia: dos operadores, lease activo, vencimiento a 60 segundos, reanudación y resultado terminal
  idempotente, sin forzar ni borrar locks de dominio.
- Manifests: rechazo de cursor/contadores manipulados, SHA obsoleto, proyecto u operación diferentes y
  recuperación con el mismo `recoveryRunId` después de una interrupción.
- Runner real: proyecto/operador/SHA explícitos y checkpoint local reanudable.
- Mantenimiento: inspect/apply separados para identidades y candidaturas; backfill B reanudable,
  repetición con cero escrituras y divergencia preservada sin reparación.
- Rules: acceso directo a lease y auditoría rechazado.
- Recovery sin cohorte: acreditado con colección de cohorte vacía.
- Conservación: Membresía y Pago sintéticos invariantes; C2 vuelve a acreditar Membresías, admisiones,
  capabilities, referencias, historia, deudas y saldos.
- Regresiones: C4A/C3 **6/6**, C2 **6/6**, C1 **2/2**, C0 **2/2**, IUX-11B **1/1**.
- C0 ejecutó `apply` exclusivamente dentro de su Emulator demo efímero.
- Suite unitaria completa: **532/533**. El único fallo sigue siendo IUX-06A
  `gridTemplateColumns`; no se atribuye a C4B ni se declara aprobada la suite completa.
- TypeScript: aprobado.
- Lint baseline: aprobado; 30 errores y 8 warnings conocidos, 12 hallazgos ya resueltos.
- Sintaxis Functions: **614/614**.
- Build Next.js: aprobado, 24 páginas estáticas más rutas dinámicas.
- `git diff --check`: aprobado.

## 6. Límites y pendientes

- No se ejecutó el operador contra UAT ni remoto.
- El wrapper de mantenimiento sólo hace disponible, bajo las guardas C4B, la inspección/apply ya definidos
  por C0 para raíces y assignments y por B para candidaturas. No acredita cobertura global de recursos, no
  reproyecta consumidores y no publica `READY`: esas responsabilidades son C4C. Su ejecución remota,
  autoridad IAM, selección del entorno y autorización pertenecen a C4R; no existe fallback remoto en C4B.
- C4C, C4D, C4R, App Check productivo, proveedor IAM remoto, observabilidad y housekeeping siguen pendientes.
- No se habilitó admisión productiva, cohorte remota, índices, secretos, despliegue ni backfill.
- La reversión de fusiones continúa fuera de alcance.
- IUX-06A permanece como deuda histórica separada.
