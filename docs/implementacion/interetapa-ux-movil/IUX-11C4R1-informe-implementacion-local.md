# IUX-11C4R1 — Informe de implementación local

**Fecha:** 14 de diciembre de 2026

**Rama:** `feat/iux-11c4r1-preproduccion`

**Base:** `dev@4ad8672f1ed069db12e92850624a33aae3b2a04d`

**Estado:** cierre técnico local; C4R no cerrado; preproducción y producción continúan deshabilitadas

## 1. Alcance implementado

- descriptor cerrado `DISABLED | EMULATOR_DEMO | PREPRODUCTION`, derivado del proyecto efectivo;
- `PREPRODUCTION` exige habilitación explícita, proyecto esperado exacto, referencia administrada al
  proyecto de producción, ausencia de Emulator y configuración completa; cualquier ausencia,
  coincidencia con producción o discordancia produce `DISABLED`;
- puerto de cohorte remota con control `STOPPED | CANARY`, revisión, lista cerrada de hasta dos Cuentas
  y acreditación individual; la admisión cuesta 0, 1 o 2 lecturas según el punto de denegación;
- selección del puerto remoto sólo en `PREPRODUCTION`; el adaptador histórico Emulator `demo-*`
  permanece intacto y continúa siendo el fallback exclusivo de los demos existentes;
- acceso/autorización consolidada, `getResult` y recovery no reciben controles de cohorte nuevos;
- contrato de autoridad operativa por acción que exige principal derivado de credencial impersonada y
  permiso IAM acreditado; `operatorId` permanece como etiqueta sin autoridad;
- contrato de runner con ambiente, proyecto, SHA, manifest y objetivo obligatorios, comandos cerrados y
  sin proyecto activo implícito;
- manifests v2 autenticados con HMAC-SHA256 y ligados a ambiente, proyecto, hash de principal, SHA,
  comando y objetivo; un reintento reutiliza el mismo `runId`;
- señales estructuradas deduplicables con dimensiones permitidas y hash de operación, sin nombres,
  correos, importes, tokens, IDs crudos ni payloads completos;
- bootstrap backend de App Check `OFF_LOCAL | MONITOR_PREPROD | ENFORCE_PREPROD` y bootstrap web con
  reCAPTCHA Enterprise únicamente ante configuración explícita de preproducción;
- Rules deny-all para el control remoto y sus documentos de Cuenta.

No se agregó endpoint administrativo, UI operativa, rol IAM concreto, ID/región de proyecto, secreto,
índice ni configuración remota. El runner no posee un adaptador remoto implícito: sin proveedor IAM,
permisos por acción, clave de manifest y adaptador del comando falla antes de tocar dominio.

### 1.1 Qué acredita cada capa

| Categoría | Estado real |
| --- | --- |
| contratos y adaptadores locales | descriptor, cohorte Firestore, puerto IAM, runner, HMAC v2, señales, política App Check y Rules implementados |
| comportamiento probado | dobles acreditan decisiones y fallos; Emulator acredita compatibilidad `demo-*`, fusión/recovery y deny-all |
| integración remota | no ejecutada: ninguna credencial, llamada IAM, lectura Firestore remota, Function, índice, secreto o App Check real |
| pendientes de código/configuración | adaptadores concretos ADC/IAM, composición remota C0/B/C4B–C4D, secret provider, sink y configuración del proyecto |

Un doble que devuelve `verified: true` prueba el contrato del puerto, no acredita autoridad IAM real.

## 2. Contratos y separación de controles

| Control | Contrato C4R1 |
| --- | --- |
| admisión | sólo prepare/confirm nuevos consultan cohorte; `STOPPED` y retiro deniegan |
| continuidad | identidades `READY`/`MERGING` válidas siguen usando readers 1..N sin cohorte |
| recovery | misma `operationRef`, elecciones y `runId`; disponible aunque cambie cohorte |
| operador | principal impersonado + permiso exacto para `INSPECT`, `DRY_RUN`, `MATERIALIZE`, `REPROJECT`, `RECOVER` o `HOUSEKEEP` |
| proyecto | `--project` obligatorio y debe coincidir con runtime y configuración esperada |
| manifest | schema v2 autenticado; v1 local no es aceptado por el runner remoto |
| App Check | bootstrap y política local; ningún enforcement remoto fue activado |

Los scripts C4B–C4D Emulator no se volvieron remotos ni perdieron sus guardas. El nuevo runner expone
puertos explícitos para una composición futura autorizada.

## 3. Evidencia local

| Verificación | Resultado |
| --- | --- |
| focal C4R1 | `9/9` |
| focal combinado C4A/C4B/C4R1 | `18/18` |
| suite unitaria completa | `548/548` |
| Emulator C4A aislado `demo-sportexa-iux11c4a` | `6/6`; sin conexión remota |
| TypeScript frontend | aprobado |
| lint baseline | aprobado: deuda conocida `30` errores/`8` warnings, sin hallazgo nuevo |
| sintaxis Functions | `631/631` |
| build frontend | aprobado; 24 páginas estáticas y rutas dinámicas compiladas |
| `git diff --check` | aprobado |

El Emulator acreditó fusión simple/sucesiva, concurrencia, recuperación, compatibilidad legacy y
deny-all cliente. La prueba de Rules se amplió al root remoto y a
`iux11MergeRollouts/current/accounts/{accountId}`. Los adaptadores remotos se probaron sólo con dobles;
no se cargaron ADC, service accounts ni credenciales reales.

Casos C4R1 cubiertos: configuración ausente, proyecto distinto, Emulator incompatible, cohorte
detenida, Cuenta retirada/no incluida, control con más de dos Cuentas, autoridad insuficiente, etiqueta
de operador falsificada, credencial no impersonada, acción sin permiso, manifest alterado, objetivo
con campo sensible, respuesta perdida, reintento con mismo `runId`, ausencia de adaptador, señales
deduplicadas y App Check monitor/enforce.

La revisión de cierre corrigió un defecto de idempotencia del runner: un manifest ya `COMPLETED`
podía volver a invocar el adaptador con el mismo `runId`. Ahora devuelve el resultado autenticado sin
repetir efectos. También se ligó `action` al HMAC y se acreditó que descriptor, clave o autoridad
incompletos fallan antes de cualquier llamada al adaptador de dominio. Las herramientas anteriores
C4B–C4D conservan su rechazo explícito fuera de Emulator.

La revisión también cerró el gate de ambiente: no alcanza con configurar un proyecto esperado. La
referencia administrada al proyecto de producción es obligatoria y debe diferir del proyecto efectivo
y del esperado; si falta o coincide, backend y bootstrap web fallan antes de acceder al dominio.

Una corrida combinada posterior al ajuste de minimización informó inicialmente `546/547`; su salida
quedó truncada y no permitió acreditar el caso fallido. La repetición inmediata de la suite completa,
aislada y sin cambios intermedios, terminó `547/547`. No se atribuye una causa no comprobada ni se
presenta la corrida inicial como aprobada.

## 4. Costos y límites

- descriptor deshabilitado o proyecto discordante: `0` lecturas de cohorte;
- control inexistente/inválido, `STOPPED`, Cuenta fuera de lista o lista mayor a dos: `1` lectura;
- Cuenta incluida: `2` lecturas máximas —control global y acreditación de Cuenta—;
- señales: una emisión como máximo por `eventKind + operationHash + stateRevision` en la instancia;
- runner: ningún acceso de dominio sin autoridad, manifest y adaptador; el checkpoint local se escribe
  antes y después del intento para recuperar respuestas perdidas;
- App Check agrega inicialización/token del cliente sólo cuando se configure preproducción. No se
  midieron latencia, cuotas ni costos reales.

Estas cifras son contratos y mediciones locales, no costos facturados ni baseline productivo.

## 5. Pendientes de configuración y decisiones

Permanecen sin resolver y mantienen deshabilitada la operación real:

1. ID, región y hosting del proyecto de preproducción;
2. permisos IAM exactos por acción y service accounts que Rodolfo podrá impersonar;
3. adaptadores concretos de ADC/IAM para obtener principal y probar permisos en GCP;
4. secreto administrado o checkpoint canónico para manifests v2;
5. adaptadores remotos que compongan C0/B/C4B/C4C/C4D;
6. documentos de rollout y las dos Cuentas internas;
7. site key/proveedor App Check, dominios y transición monitor → enforcement;
8. sink real de logs/métricas, alertas y umbrales medidos;
9. bloqueo explícito de Torneos y decisión de alcance IUX-02/IUX-10;
10. índices remotos y verificación `READY`.

No se inventaron valores para ninguno de estos puntos.

## 6. Pasos futuros de habilitación — no ejecutados

1. revisar/versionar C4R1;
2. decidir recursos e IAM concretos;
3. autorizar creación del proyecto remoto aislado;
4. desplegar con admisión `STOPPED` y App Check en monitor;
5. verificar índices, Rules, inventario y configuración sin escrituras de dominio;
6. materializar/reproyectar con manifests hasta cobertura acreditada;
7. pasar App Check a enforcement para el recorrido aprobado;
8. acreditar dos Cuentas y ejecutar el canary;
9. simular detención y recovery preservando acceso 1..N;
10. revisar evidencia antes de cualquier ampliación.

Ninguno de estos pasos remotos fue autorizado ni ejecutado en C4R1.
