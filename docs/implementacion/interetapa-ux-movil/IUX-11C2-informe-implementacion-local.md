# IUX-11C2 — Informe de implementación local

**Fecha:** 30 de noviembre de 2026
**Estado:** cierre técnico local aprobado para integración; implementación y pruebas versionadas
**Naturaleza:** preparación técnica interna, sin fusión habilitada ni funcionalidad entregada a usuarios

## 1. Base y límites respetados

- Repositorio: `C:\Users\Rodolfo\Documents\projectoVoley`.
- Base verificada mediante `fetch`: `dev` y `origin/dev` en
  `39511029d5d947dda048e4f57024a2aba73eca72`, divergencia `0/0`, con C0 y C1 integrados.
- Rama creada desde esa base: `feat/iux-11c2-coordinacion-fusion`.
- No se detectaron avances remotos posteriores al iniciar el corte.
- Se preservaron `visuals/`, configuración local, emuladores persistentes, archivos ajenos y datos UAT.
- No se ejecutaron población, reproyección, `apply`, backfill, despliegue, índices ni configuración en
  UAT o remoto. La implementación y pruebas quedaron versionadas en
  `5494e6a0e6b666092db665d4d58188aaee0424fd`; al emitir este informe aún no se había hecho merge ni push.

C2 no exporta callables, handlers ni endpoints. El coordinador sólo existe como capacidad interna no
compuesta por el módulo productivo. Por tanto, no cambia la autoridad pública vigente, no habilita
pluralidad efectiva y no consume `RECOGNIZED_PENDING_MERGE`. C3 continúa siendo responsable del
preview, confirmación, UI y contrato público; C4 conserva materialización, operación remota, índices,
flags y habilitación.

## 2. Contratos implementados

### 2.1 Coordinación recuperable

`firestorePersonMergeCoordinator` recibe exclusivamente un plan interno ya confiable y sellado. El
plan liga `operationRef`, Cuenta, revisión esperada, conjunto 1..N de Personas, principal elegida,
efectos canónicos y tipos de recurso a reproyectar. Principal y Membresía sobreviviente son campos
independientes.

La coordinación persiste `PREPARED → MERGING → FINALIZING → COMMITTING → COMMITTED`. Un fallo tras
un efecto durable registra `FAILED_RECOVERABLE` y su `resumeState`; no revierte una Membresía ya
finalizada. Los lotes de Personas son de hasta 20. La adquisición:

- verifica revisión y exclusividad Persona–Cuenta;
- toma un lock privado por Persona;
- cambia la identidad a `MERGING` con `activeMergeId`;
- crea sólo assignments faltantes como `PENDING_MERGE`;
- acepta assignments previos únicamente si pertenecen a la misma Cuenta.

El commit exige todos los efectos confirmados, relee locks, assignments, identidad y revisión, activa
los assignments, publica el principal elegido, actualiza la proyección legacy `users.personaId`, crea
outbox durable por tipo de recurso y vuelve la identidad a `READY`. Los locks se liberan por lotes. Un
reintento concurrente o una respuesta perdida recuperan el mismo resultado mediante `operationRef`.

### 2.2 Writers canónicos

La finalización de Membresía `PROFILE_MERGE` reutiliza el dominio `finalizeMembership`, el repositorio
canónico, active/lifecycle guards, contador, contribución de padrón, búsqueda y outbox de dashboard.
Antes de escribir valida la Membresía perdedora, la sobreviviente activa, Grupo/Temporada, Persona,
exclusividad activa y Período. El receipt conserva `mergeId`, efecto, hash, sobreviviente, resultado y
motivo público **Fusión de fichas**. No requiere que Grupo o Temporada sigan modificables. Personas,
Membresías, Períodos y documentos económicos conservan sus IDs e historia; finalizar no toca ni
extingue deudas, pagos o saldos.

Solicitudes e Invitaciones redundantes se terminalizan mediante un writer propio idempotente. Cada
efecto debe declarar `TERMINATE_REDUNDANT` y ligar un `conflictRef` del manifest sellado; las admisiones
compatibles omitidas de los efectos permanecen intactas. El
estado canónico es `identity_consolidated`, con `IDENTITY_CONSOLIDATED`, `mergeId`, timestamp y
receipt; el guard pendiente se valida y elimina en la misma transacción. La Solicitud conserva
`personId`, `groupId` y `createdAt`; el dominio admite e hidrata el nuevo estado histórico. La
Invitación conserva además Temporada, actor y campos de origen.

Las capabilities listadas por el plan se revocan sólo si el grant continúa activo y coincide con
Cuenta, Grupo y capability. El grant conserva su esquema canónico `REVOKED`; el motivo
`PROFILE_MERGE_SELF_CONFLICT` y el `mergeId` viven en el receipt, evitando romper hydrators
existentes. El slot se elimina sólo si todavía referencia ese grant. No hay transferencia automática:
grants no afectados permanecen intactos, mientras los anclados a una Membresía finalizada caducan
por la validación de lifecycle vigente.

### 2.3 Población y reproyección

`firestoreIdentityResourceProjector` implementa generaciones privadas reanudables:

- `begin` crea cobertura `REPROJECTING` ligada a Cuenta, recurso, `identityRevision`, generación y
  cantidad fuente;
- `writePage` admite hasta 20 recursos, exige offset continuo, relee entradas originales y escribe
  IDs deterministas sin reasignar su `personId` histórico;
- la misma página concurrente o una respuesta perdida convergen sin duplicados;
- `complete` publica `READY` únicamente si `nextOffset`, `projectedCount` y `sourceCount` coinciden;
- una revisión/generación distinta o un recurso reasignado se rechazan sin reparación automática.

Las entradas siguen siendo compatibles con el reader C1. La proyección anterior no acredita ausencia
mientras la cobertura está `REPROJECTING`. El coordinador sólo deja outbox durable: no consume ni
activa esas tareas en C2.

### 2.4 Protección

Rules niega lectura y escritura directa sobre `identityMergeCoordinations`,
`personIdentityMergeLocks`, `identityMergeEffectReceipts` e `identityReprojectionOutbox`, además de
las colecciones C0/C1 ya protegidas. No se agregó un endpoint público ni un índice remoto.

## 3. Invariantes y recuperación

| Invariante | Evidencia local |
| --- | --- |
| Persona pertenece como máximo a una Cuenta | assignments incompatibles se rechazan antes de adquirir; locks transaccionales impiden dos merges |
| principal y Membresía sobreviviente son independientes | fixture conserva la Membresía de Persona B mientras mantiene Persona A como principal |
| historia y economía no se reasignan | IDs originales permanecen; pago sintético conserva saldo y marcador luego de finalizar |
| un efecto ocurre una vez | receipt determinista por `effectId`; retry valida hash y devuelve recovery |
| no hay publicación parcial | identidad permanece `MERGING` hasta efectos, assignments y outbox; `READY` sólo en commit final |
| no hay rollback destructivo | `FAILED_RECOVERABLE` reanuda; no reactiva Membresías ni borra receipts |
| una tercera ficha revalida todo | segunda operación parte de revisión 3, incorpora tercera Persona y termina en revisión 5 |
| admisiones no se aceptan implícitamente | Solicitud/Invitación redundantes terminan `IDENTITY_CONSOLIDATED`; una aprobación/aceptación en curso se rechaza sin tocar raíz ni guard |
| capabilities no se transfieren | grant en conflicto se revoca; grant compatible no listado permanece `ACTIVE` |
| cobertura no se adelanta | `complete` falla antes de 41/41; sólo luego de páginas `20 + 20 + 1` queda `READY` |

Puntos de interrupción ejercitados: después de adquirir identidad/locks, después de un efecto durable,
durante reproyección, durante reintentos concurrentes y después del commit con respuesta perdida. La
recuperación usa estado persistido y receipts; no existe reparación automática de divergencias.

## 4. Costos medidos y presupuestos

El focal usó 2 Personas y luego 3, cuatro efectos canónicos, dos eventos de outbox y 41 recursos. Sus
tiempos fueron 8,4–12,0 s por ejecución completa del archivo, incluida inicialización del Emulator; la
reproyección `20 + 20 + 1` tomó aproximadamente 3,1–3,6 s. Son mediciones locales, no latencia ni
facturación productiva.

Costos lógicos máximos por unidad implementada:

- preparación: `2N + 3` lecturas y una escritura para N Personas del plan;
- adquisición/liberación: páginas de hasta 20 Personas, sin máximo funcional 1..N;
- terminalización de admisión: 4 lecturas (receipt, raíz, guard y coordinación) y 3 escrituras;
- revocación de capability: receipt + grant + hasta un slot; 3 lecturas y hasta 3 escrituras;
- reproyección: una lectura de cobertura más hasta 20 entradas y hasta 21 escrituras por página;
- acreditación `READY`: una lectura y una escritura, sólo con conteo fuente completo;
- resultado de coordinación: una lectura; sin fan-out ni escritura.

El writer de Membresía suma las lecturas y escrituras canónicas de raíz, Período, guards, contador,
contribución, búsqueda y outbox. En el fixture final redujo el contador `1 → 0`, eliminó la
contribución y la entrada de búsqueda, cerró exactamente un Período y generó un solo receipt. No se
adopta un máximo funcional de Personas; los efectos y Personas se procesan en unidades acotadas.

## 5. Pruebas y resultados

- Unitario contractual C2: **4/4**.
- Focal C2 final en Emulator sintético: **6/6**; incluye writers reales de Membresía, contador,
  contribución de padrón y búsqueda, Solicitud, Invitación, capability, coordinator, reproyección y
  Rules, además del rechazo atómico de una aceptación en curso.
- Suite Emulator completa previa al último endurecimiento focal: **9/9 lotes, 50 archivos, 348/348
  pruebas**, código 0. Incluye C0, C1,
  IUX-11B, economía, admisiones, padrón, búsqueda y capabilities.
- La regresión C0 de esa suite ejecuta su `apply` exclusivamente contra el proyecto demo efímero
  `demo-sportexa-e0-02`. El focal C2 no invoca `apply`. No se usó UAT ni remoto.
- En una primera corrida completa, una carrera E3-03 falló una vez (`0 !== 1`). La repetición focal
  E3-03 pasó **11/11**, incluida esa carrera, y la repetición completa posterior pasó 348/348. Se
  registra como intermitencia inicial observada, con causa no determinada y sin evidencia de vínculo
  con C2.
- Después de esa corrida integral se endurecieron únicamente la preservación de procedencia de
  assignments y el rechazo de admisiones con coordinación activa; el focal afectado pasó **6/6**.
- Unitarias completas: **509/510**. El único fallo es la deuda histórica IUX-06A:
  `iux06aPresentation.test.js` espera `/gridTemplateColumns/`. Sus dos archivos focales reproducen
  **6/7**, sin tocar código C2.
- TypeScript: aprobado.
- Lint baseline: aprobado; **30 errores y 8 warnings conocidos**, sin deuda nueva.
- Sintaxis Functions: **587/587**.
- Build Next.js: aprobado; 24 páginas estáticas y rutas dinámicas compiladas.
- `git diff --check`: aprobado.

Todas las escrituras de validación fueron sintéticas y aisladas. No se conservaron exports, logs ni
datos del Emulator.

## 6. Archivos del corte

Nuevos:

- `functions/src/accountIdentities/domain/personMerge.js`;
- `functions/src/accountIdentities/infrastructure/firestorePersonMergeCoordinator.js`;
- `functions/src/accountIdentities/infrastructure/firestoreIdentityMergeEffectWriters.js`;
- `functions/src/accountIdentities/infrastructure/firestoreIdentityResourceProjector.js`;
- `functions/src/memberships/infrastructure/firestoreProfileMergeMembershipWriter.js`;
- pruebas unitarias y Emulator C2;
- este informe.

Modificados:

- dominio/store de Solicitudes para el terminal `identity_consolidated`;
- listado histórico de Invitaciones para incluir el terminal consolidado;
- Rules para raíces privadas C2;
- runner Emulator para focal y regresión C2.

No se modificaron frontend, callables, configuración, índices, scripts de apply/backfill ni datos.

## 7. Pendientes reales

C2 queda **cerrado técnicamente en local y versionado como preparación interna**. No equivale a
fusión entregada. Continúan pendientes y fuera de este corte:

- C3: preview de 24 horas, revalidación, confirmación, UI, elección del usuario y contrato público;
- composición controlada del coordinador detrás del gate futuro;
- C4: población/reproyección remota, construcción de índices, configuración, housekeeping, canary,
  habilitación y rollback, todos con autorización productiva específica;
- UAT funcional de la experiencia completa;
- deuda histórica IUX-06A.

No apareció una decisión funcional nueva ni un bloqueo real de C2. La evidencia sintética no autoriza
ejecutar coordinador, población, reproyección o backfills fuera del Emulator aislado.
