# IUX-11C4R — Definición implementable para preproducción

**Estado:** C4R1 cerrado técnicamente en local; C4R remoto, configuración y habilitación pendientes

**Base:** `dev@4ad8672f1ed069db12e92850624a33aae3b2a04d`

**Ambiente adoptado:** proyecto Firebase remoto de preproducción separado, sin datos, Auth ni secretos
compartidos con producción

**Canary adoptado:** dos Cuentas internas; ampliar hasta cinco requiere revisión y autorización posterior

La evidencia de la implementación local se registra en
[IUX-11C4R1 — Informe de implementación local](./IUX-11C4R1-informe-implementacion-local.md).

C4R1 cierra contratos, puertos y guardas locales. Las pruebas con dobles acreditan el comportamiento
del contrato IAM, no una identidad, permiso o llamada IAM real. Los adaptadores ADC/IAM, los
operadores C0/B/C4B–C4D conectados a un proyecto remoto, secretos, índices, App Check enforcement e
infraestructura observable continúan pendientes; por eso C4R no está cerrado ni preproducción
habilitada.

## 1. Objetivo y límites

C4R habilitará de forma controlada los contratos C4A–C4D en un único proyecto de preproducción. No
agrega capacidades de producto ni modifica las reglas funcionales de fusión. Debe permitir:

- admitir nuevas fusiones sólo para una cohorte backend explícita;
- detener nuevas fusiones sin interrumpir lectura/autorización 1..N ni recovery;
- ejecutar inspect, materialización, reproyección y recovery mediante una autoridad IAM;
- medir las señales mínimas de admisión, operación, cobertura y error sin PII;
- desplegar inicialmente con admisión apagada y herramientas de escritura inoperantes por defecto.

Quedan fuera: producción, Torneos, expansión mayor a dos Cuentas, reversión de fusiones, eliminación de
coordinaciones terminales, scheduler definitivo y cualquier cambio funcional ajeno a identidad.

## 2. Decisiones adoptadas y roles

Rodolfo puede ejercer los tres roles operativos. La separación es de responsabilidad, credencial y
comando; no exige personas distintas:

| Rol lógico | Responsabilidad | Autoridad técnica mínima |
| --- | --- | --- |
| despliegue | preparar release, Functions/Rules/frontend, índices y configuración apagada | IAM de despliegue; no implica permiso para ejecutar backfills |
| datos y recovery | inspect, manifests, materialización, reproyección y recovery de una `operationRef` | service account impersonada y permisos por acción |
| decisión de detener | evaluar gates, retirar cohorte o fijar admisión `STOPPED`, coordinar recovery | escritura sólo sobre control de rollout y acceso a señales |

La misma sesión no debe adquirir permisos por una etiqueta `operatorId`. Rodolfo podrá impersonar las
credenciales correspondientes; Cloud Audit Logs conserva el actor que impersona y el runtime registra
únicamente principal/operador hasheados. Si la plataforma no permite acreditar al impersonador en el
proceso elegido, ésa será una necesidad técnica concreta para separar credenciales, no personas.

## 3. Estado real del código

### 3.1 Admisión

`identityMergeActivationPolicy.js` sólo acepta una cohorte cuando hay Firestore Emulator y proyecto
`demo-*`. En cualquier remoto devuelve `DENY/NON_DEMO` sin leer Firestore. Esta guarda se conserva.
C4R agrega otro adaptador y una selección cerrada; no vuelve genérico el adaptador demo.

### 3.2 Operadores

`identityMergeOperatorAuthorization.js` exige proyecto `demo-*`, Emulator loopback y allowlist local.
Todos los runners C4B–C4D reutilizan esa autoridad y hoy fallan fuera de Emulator. La etiqueta de
operador no acredita IAM. Los manifests actuales tienen hash de integridad accidental, no firma de
autoridad: para remoto se necesita un sobre v2 autenticado o un checkpoint remoto canónico.

### 3.3 Continuidad

La autorización consolidada `READY/MERGING`, self, resultado y recovery no dependen de la cohorte.
C4R no puede introducir un gate remoto alrededor de esos caminos. Un fallo del proveedor de cohortes
debe denegar sólo operaciones nuevas.

## 4. Primer corte de código: C4R1

### 4.1 Alcance exacto

C4R1 implementará localmente, sin configurar ni contactar un proyecto remoto:

1. **Descriptor de ambiente cerrado**
   - valores: `DISABLED`, `EMULATOR_DEMO`, `PREPRODUCTION`;
   - proyecto efectivo, proyecto esperado de preproducción y proyecto de producción provistos por
     configuración administrada; los dos últimos son obligatorios y deben ser distintos;
   - sólo `PREPRODUCTION` + coincidencia exacta puede seleccionar puertos remotos;
   - ausencia, valor desconocido, producción o proyecto distinto: fail-closed.
2. **Proveedor backend de cohorte remota**
   - control global `STOPPED | CANARY` ligado a proyecto/ambiente/revisión;
   - documento por Cuenta con `enabled`, revisión y vencimiento opcional;
   - máximo dos Cuentas para C4R1; un valor mayor se rechaza, no se trunca;
   - dos lecturas máximas al admitir —control global y Cuenta—; ninguna lectura cuando el ambiente
     está deshabilitado o no coincide;
   - retirar la Cuenta o poner `STOPPED` bloquea prepare/confirm nuevos, no continuidad/recovery.
3. **Autoridad operativa IAM**
   - identidad derivada de credenciales verificadas/ADC impersonadas, nunca de flags CLI;
   - proyecto exacto y acción explícita;
   - acciones separadas: `INSPECT`, `MATERIALIZE`, `REPROJECT`, `RECOVER`, `HOUSEKEEP`;
   - `operatorId` queda sólo como etiqueta auditada y hasheada;
   - el proveedor Emulator actual permanece sin cambios.
4. **Runner remoto único y explícito**
   - exige `--environment preproduction`, `--project`, `--source-sha`, comando y manifest;
   - ningún proyecto por defecto ni selección desde Firebase CLI activa;
   - inspect/dry-run no escriben dominio ni adquieren locks de dominio;
   - apply usa las aplicaciones C4B/C4C existentes, mismas revisiones, leases y receipts;
   - materialización C0 y candidaturas B se adaptan mediante puertos explícitos, sin retirar las
     guardas Emulator de sus scripts originales;
   - manifest remoto v2 ligado a ambiente/proyecto/principal/SHA/comando/objetivo, autenticado con
     secreto administrado o checkpoint canónico; no se versiona ni se acepta un hash recalculable por
     el operador como prueba suficiente.
5. **Observabilidad mínima**
   - sink inyectable con default no-op local y adaptador de log estructurado para preproducción;
   - eventos cerrados: admisión allow/deny, operación por estado/edad, recovery, cobertura, presupuesto
     excedido e incompatibilidad;
   - sólo códigos, conteos, buckets de duración y hashes; nunca nombres, correos, IDs crudos, previews,
     importes, obligaciones o pagos;
   - deduplicación por `eventKind + operationHash + stateRevision`.
6. **App Check inicial**
   - inicialización web detrás de configuración explícita y proveedor inyectable para pruebas;
   - modo backend cerrado `OFF_LOCAL | MONITOR_PREPROD | ENFORCE_PREPROD`;
   - `OFF_LOCAL` sólo con Emulator; un remoto sin modo válido falla el build/configuración;
   - wrapper v1 que registra ausencia en monitor y usa `enforceAppCheck` al desplegar enforce;
   - primera cobertura: callables IUX-11B/C y bootstrap de Cuenta/Persona. La extensión a todos los
     callables del recorrido MVP es gate de C4R2 previo a invitar usuarios.

C4R1 no crea endpoints administrativos públicos, no agrega UI de operación y no habilita cohortes.

### 4.2 Módulos afectados previstos

| Área | Cambio local previsto |
| --- | --- |
| runtime | nuevo descriptor/configurador en `functions/src/accountIdentities/application/` |
| admisión | conservar `identityMergeActivationPolicy.js`; agregar adaptador remoto y factory explícita |
| operadores | conservar autorización Emulator; agregar autoridad IAM y principal acreditado |
| runners | nuevo runner C4R que compone C0/B/C4B/C4C/C4D sin modificar sus scripts locales |
| manifests | sobre remoto v2 firmado/checkpointed; compatibilidad sólo de lectura con v1 local |
| observabilidad | sink estructurado y sanitizador común para señales C4D |
| App Check frontend | `volley-ranking-frontend/src/lib/firebase.ts` y configuración tipada |
| App Check Functions | helper común v1 y migración de callables IUX-11/Account/Person del corte |
| Rules | ninguna relajación; cohortes, identidad y operación continúan deny-all cliente |
| pruebas | unitarias de selección/configuración y Emulator aislado; dobles locales de IAM/log/App Check |

La dependencia de autenticación IAM debe declararse explícitamente; no se confiará en una dependencia
transitiva ni en una cuenta activa de `gcloud` seleccionada implícitamente.

### 4.3 Criterios de aceptación C4R1

1. sin configuración o con proyecto/ambiente distinto: cero admisiones y cero escrituras;
2. producción nunca puede seleccionar el adaptador de preproducción de este corte;
3. Emulator `demo-*` conserva exactamente C4A–C4D y sus pruebas;
4. control global detenido niega ambas Cuentas; `CANARY` permite sólo las dos acreditadas;
5. una tercera Cuenta o cohorte sobredimensionada falla cerrada;
6. retirar cohorte antes de confirmar impide operación nueva; después de iniciar conserva resultado y
   recovery de la misma `operationRef` sin ampliar elecciones;
7. identidad plural mantiene grupos, historia, economía y self con admisión detenida;
8. principal distinta de la Membresía sobreviviente no cambia por recovery;
9. credencial sin autoridad, principal/ambiente/proyecto discordante y etiqueta falsificada fallan;
10. inspect/dry-run no escriben dominio; apply exige acción IAM y manifest v2 válido;
11. manifest manipulado, v1 usado en remoto, SHA/proyecto/comando cambiado o respuesta perdida se
    rechazan o recuperan según contrato, sin duplicación;
12. logs no contienen PII, datos económicos, tokens ni payloads completos;
13. App Check válido llega a callables cubiertos; ausente queda medido en monitor y rechazado en
    enforce; Auth y autorización siguen siendo obligatorios;
14. presupuestos C4A–C4D no aumentan salvo las dos lecturas de admisión y la emisión acotada de señal;
15. TypeScript, lint baseline, sintaxis, build, unitarias y Emulator C0–C4D/B permanecen conformes.

## 5. Política App Check para preproducción

### 5.1 Integración real encontrada

- El frontend usa Firebase JS `12.8.0`, pero `firebase.ts` sólo inicializa App, Auth, Firestore y
  Functions. No inicializa App Check.
- La dependencia está disponible transitivamente, pero no debe usarse sin declararla/importarla de
  forma explícita.
- Functions usa `firebase-functions` v1 `4.4.1/4.9.0`; esa versión soporta
  `runWith({ enforceAppCheck, consumeAppCheckToken })`, pero ningún callable lo configura.
- No existe `context.app`, helper común, modo monitor ni prueba App Check.
- Los operadores Admin SDK no son clientes App Check; se protegen con IAM.

### 5.2 Política propuesta

1. Registrar únicamente la Web App del proyecto de preproducción con reCAPTCHA Enterprise.
2. Inicializar App Check en todo el frontend web, incluido público, con auto-refresh. El debug provider
   queda permitido sólo en localhost/CI y su token nunca se versiona.
3. Desplegar primero `MONITOR_PREPROD` con admisión de fusiones `STOPPED`. Medir token válido/ausente
   por callable sin registrar UID ni token.
4. Pasar a `ENFORCE_PREPROD` antes de ejecutar las dos fusiones internas. Enforce comprende los
   callables IUX-11 y todos los callables propios usados para comprobar Grupos, historial y economía.
5. Habilitar enforcement de Firestore sólo después de comprobar que las rutas públicas, protegidas y
   administrativas obtienen token; Rules siguen siendo la autorización.
6. No activar replay protection/`consumeAppCheckToken` globalmente en el primer canary: los reintentos
   idempotentes y respuestas perdidas necesitan pruebas específicas antes de consumir tokens una vez.
7. Auth App Check queda como decisión separada. Para dos Cuentas internas se recomienda no aplicarlo a
   Auth en el primer canary, pero sí exigirlo antes de usuarios externos o aprobar expresamente la
   excepción con métricas y fecha de revisión.

Clientes afectados: navegador público, navegador autenticado, rutas admin y llamadas directas a
Firestore/Functions. Scripts Admin SDK, runners y triggers no usan App Check. App Check no acredita
Cuenta, rol, cohorte, Persona, IAM, self, idempotencia ni recovery.

## 6. E3-09, E3-10 y superficie realmente accesible

### 6.1 E3-09

- `updatePagoEstado` sigue exportado e invocable, aunque termina siempre como tombstone después de Auth
  y autorización.
- `createMatch` y los demás comandos deportivos están exportados. Existe la ruta directa
  `/admin/groups/{groupId}/matches/new`; requiere Cuenta con rol global admin y administración del
  Grupo, pero no depende de que exista un enlace en la navegación vigente.
- Rutas públicas de Grupos muestran partidos públicos.
- `onMatchDeadline` y `onMatchStart` se exportan por defecto salvo flags explícitos.
- `onMatchClose` no aparece en el `index.js` local. Eso no demuestra que una versión remota anterior
  haya sido eliminada; la inspección remota y su retiro verificable siguen siendo gate.

Conclusión: E3-09 no es inaplicable. Antes del canary se debe inventariar Functions remotas, confirmar
ausencia de `onMatchClose`, conservar el tombstone y decidir si partidos sociales quedan habilitados o
explícitamente fuera mediante configuración/rutas.

### 6.2 E3-10

- No hay enlaces de Torneos en `accountNavigationItems`, pero existen rutas públicas, protegidas y
  admin compilables: `/tournaments`, `/profile/tournaments` y `/admin/tournaments`.
- La ruta admin protege por Cuenta y rol global, pero un admin puede abrirla directamente.
- Los callables de creación, inscripción, revisión, fixture, comienzo, resultados y cierre están
  exportados. `updateTournamentRegistrationPayment` es tombstone, no un endpoint ausente.
- También existen consultas/escrituras Firestore de frontend sujetas a Rules.

Torneos queda fuera del MVP por decisión adoptada, pero ocultarlo del menú no basta. Para el proyecto
de preproducción se requiere uno de estos gates antes de invitar usuarios: bloqueo explícito de rutas y
comandos, o una aceptación documentada de que siguen accesibles con datos vacíos y autorización vigente.
La recomendación es bloqueo explícito; su implementación/configuración debe autorizarse separadamente
si excede C4R1. E3-10 continúa obligatorio antes de exponer Torneos.

### 6.3 Otros gates MVP

- IUX-02: si Inicio/Pendientes se incluye, requiere secreto estable, proyección/backfill, seguridad,
  rendimiento, índices y rollback. Si se excluye, la UI no debe afirmar vacío a partir de una proyección
  deshabilitada.
- IUX-10: `IUX10_CURSOR_SECRET`, índices y costo real deben estar listos si invitaciones forman parte
  del recorrido.
- IUX-11: secretos B/C estables, índice C4C `READY`, materialización y cobertura acreditadas.
- IUX-06A/B/C1: la UAT complementaria pendiente limita la afirmación de aceptación integral, aunque no
  impide el recorrido de identidad acotado ya aceptado.

## 7. Orden mínimo de salida

1. implementar C4R1 y validarlo sólo con dobles/Emulator;
2. implementar C4R2: completar App Check en todos los endpoints del recorrido y resolver gates de
   superficie E3/IUX elegidos;
3. autorizar y crear el proyecto de preproducción y sus recursos, todavía sin cohorte;
4. desplegar backend/Rules/frontend compatibles con admisión `STOPPED`;
5. configurar secretos, App Check monitor, IAM, logging e índices; exigir índices `READY`;
6. inspeccionar sólo lectura, fijar checkpoint y detenerse ante divergencias;
7. materializar identidades/candidaturas y reproyectar por manifiestos hasta cobertura completa;
8. activar sombra, medir equivalencia y pasar App Check a enforce;
9. acreditar dos Cuentas internas y ejecutar fusión simple antes de sucesiva;
10. retirar cohorte/poner `STOPPED`, simular respuesta perdida y recuperar la operación existente;
11. revisar resultados, costos y coordinaciones retenidas;
12. sólo con nueva autorización, invitar usuarios o ampliar hasta cinco Cuentas.

## 8. Recursos remotos a crear o configurar posteriormente

Nada de esta lista queda autorizado por este documento:

| Recurso | Preparación requerida |
| --- | --- |
| proyecto Firebase/GCP | proyecto exclusivo de preproducción, billing/cuotas/región y etiquetas |
| Firebase Web App | configuración pública propia; sin IDs de producción |
| Authentication | proveedor Google, OAuth/redirect domains y dos Cuentas internas propias del ambiente |
| Firestore | base vacía, región decidida, Rules versionadas e índices hasta estado `READY` |
| Functions | runtime/regiones, service account de ejecución, variables no secretas y secretos montados |
| frontend/hosting | target propio, dominio permitido y variables `NEXT_PUBLIC_*` de preproducción |
| App Check | app web, reCAPTCHA Enterprise, dominios, monitor/enforce y debug sólo local |
| Secret Manager | `IUX11A_CURSOR_SECRET`, `IUX11B_CURSOR_SECRET`, `IUX11B_EMAIL_HMAC_SECRET`, `IUX11C_CURSOR_SECRET`, secreto de manifest v2; además `IUX10_CURSOR_SECRET` y `DASHBOARD_TASK_CURSOR_SECRET` si sus recorridos se incluyen |
| IAM | service accounts de inspección y mantenimiento, permisos mínimos, impersonación de Rodolfo y auditoría |
| rollout Firestore privado | control global de ambiente y hasta dos documentos de cohorte, todos deny-all cliente |
| manifiestos/checkpoints | almacenamiento privado versionado, sin commit, con acceso sólo del operador |
| observabilidad | logs estructurados, métricas/alertas de admisión, errores, recovery, cobertura, cuotas y almacenamiento terminal |
| presupuesto | alertas de billing/cuota y umbrales de detención |
| scheduler | no requerido para el primer canary si housekeeping manual diario está asignado; no crear aún |

## 9. Decisiones todavía pendientes

1. ID, región y mecanismo de hosting del proyecto de preproducción.
2. Rutas/endpoints que se bloquearán explícitamente para mantener Torneos y, si corresponde, partidos
   sociales fuera del MVP.
3. Inclusión de Inicio/Pendientes IUX-02 e Invitaciones IUX-10 en el primer recorrido remoto.
4. Política de App Check para Auth antes de usuarios externos.
5. Service accounts/roles exactos y almacenamiento de manifests/checkpoints.
6. Baseline y umbrales finales de latencia, cuota y costo medidos en preproducción.
7. Ventana y canal de incidente. Rodolfo puede ocupar todos los roles; debe quedar inequívocamente
   registrado cuándo actúa en cada uno.
