# IUX-11C4A — Informe de implementación local

**Fecha:** 9 de diciembre de 2026
**Estado:** cierre técnico local; implementación y pruebas versionadas separadamente
**Naturaleza:** controles de activación y continuidad sólo para Emulator `demo-*`; no habilita producción

## 1. Base, rama y límites

- Base verificada: `dev` y `origin/dev` en `aa8271821f86613aeed784920481a7f63d985753`.
- Rama: `feat/iux-11c4a-activacion-continuidad`.
- Definición documental versionada primero y por separado en `d8b25824479f9b377dde4fa734e53b80d458ebe4`.
- Implementación y pruebas: `761adf5303b6a4cf52a999157ddad160cc7a25dc`.
- Este informe, la ficha y Documento 5 integran el commit documental de cierre separado.
- No se hicieron merge, push, despliegues, cambios de configuración, secretos, índices, materializaciones ni backfills remotos.
- Las escrituras de prueba se limitaron a Emulators efímeros `demo-*`. No se modificaron UAT, demos humanos, checkpoints ni `visuals/`.

## 2. Contratos implementados

### 2.1 Admisión de operaciones nuevas

`identityMergeActivationPolicy` aplica default deny. Una operación nueva sólo se admite cuando se cumplen simultáneamente estas condiciones:

- existe `FIRESTORE_EMULATOR_HOST`;
- el proyecto efectivo comienza con `demo-`;
- existe un documento privado `iux11MergeRolloutAccounts/{accountId}`;
- el documento acredita exactamente Cuenta, proyecto, `enabled: true`, revisión positiva y `schemaVersion: 1`;
- si contiene vencimiento, éste sigue vigente.

Fuera de un Emulator `demo-*` la decisión es `DENY/NON_DEMO` antes de consultar Firestore, aun si hubiera configuración de cohorte. La colección de cohorte tiene deny-all en Rules; un cliente no puede leerla, escribirla ni falsificarla.

La cohorte sólo autoriza el inicio. No se acepta ningún flag cliente como autoridad. El frontend recibe del backend uno de tres estados: `NEW_ALLOWED`, `RECOVERY_ONLY` o `NEW_DISABLED`, y sólo presenta iniciar o retomar según esa respuesta.

### 2.2 Retiro de cohorte y continuidad

- Retiro antes de preparar: no se crea manifest.
- Manifest ya preparado: el preview existente sigue siendo consultable, pero una confirmación nueva queda denegada y exige nueva admisión.
- Operación ya iniciada: `getResult`, retry exacto y recovery siguen disponibles sin cohorte.
- Una confirmación repetida con el mismo receipt recupera la operación existente; no inicia otra ni amplía elecciones.
- Los commits válidos completan todos sus efectos y proyecciones sin depender de que la cohorte continúe presente.

La admisión de operaciones nuevas, la autorización consolidada y la recuperación son controles separados. Detener nuevas fusiones no degrada una identidad ya consolidada ni deja una operación persistente sin mecanismo de recuperación.

### 2.3 Identidad efectiva 1..N

`effectiveIdentityAccess` clasifica:

- `LEGACY_SINGLE` y `MIRRORED_SINGLE`: conserva la semántica singular vigente;
- `READY` y `MERGING` correlacionado: exige el conjunto completo y paginado de assignments;
- cualquier estado incompatible, cobertura desconocida, revisión cambiante, paginación contradictoria o cardinalidad no soportada: falla cerrado.

No existe fallback desde una identidad plural incompatible a `users.personaId`. La lectura paginada valida revisión estable, `PARTIAL` sólo con cursor y `COMPLETE` sólo sin cursor, deduplica Personas y admite `PENDING_MERGE` únicamente en una transición `MERGING` ya validada por el reader C1.

El puerto legacy `resolveUniqueAccountForPerson` conserva su contrato C1. C4A agrega el puerto explícito `resolveEffectiveAccountForPerson` y migra a él sólo los consumidores que necesitan autorización efectiva. Esto evita redefinir silenciosamente una capacidad pública existente.

### 2.4 Consumidores efectivos

Se adaptaron:

- Membresías actuales, contexto de Grupo e historial propio;
- obligaciones, detalle económico y acceso por Membresía;
- Tesorería y resolución del destinatario de grants;
- revisión de avisos de pago;
- recibos administrativos y prevención de auto-registro;
- presentación de integrantes y resolución Cuenta–Persona para capabilities.

Para una identidad `READY`, Grupos, historia y economía consideran todas las Personas asignadas. Las restricciones self también consideran toda la identidad consolidada. Un acceso ajeno sigue denegado. Legacy y `MIRRORED_SINGLE` conservan el comportamiento anterior.

## 3. Presupuestos medidos

| Operación | Costo C4A agregado | Resultado |
|---|---:|---|
| Inicio fuera de Emulator `demo-*` | 0 lecturas | deny inmediato |
| Acreditación de cohorte en Emulator | 1 lectura puntual | allow/deny autoritativo |
| Detalle de candidatura con Temporada | 1 lectura adicional; 10 totales | dentro del presupuesto actualizado de 10 |
| Resultado/retry/recovery existente | 0 lecturas de cohorte | continuidad independiente |
| Assignments efectivos | hasta 21 documentos por página física (`pageSize 20 + lookahead`) más identidad | cobertura completa obligatoria |

No se agregaron listeners ni consultas por tarjeta. Los costos son mediciones/techos locales; C4B–C4D deberán medir latencia, error y costo reales antes de cualquier canary productivo.

## 4. Evidencia

### 4.1 Focal C4A

Proyecto efímero: `demo-sportexa-iux11c4a`.

- Emulator C4A/C3: **6/6**.
- Unitarias focales C4A, Membresías, C3 y Tesorería: **39/39**.
- Cubre dentro/fuera de cohorte, retiro antes de confirmar, retiro después de iniciar, recovery, retry exacto, rechazo de cambios de elecciones con la misma clave, fusión sucesiva, acceso ajeno, Rules, identidad plural `READY`, Grupo de Persona no principal, obligación histórica y self-restrictions.
- El primer recorrido con readers reales detectó que el fixture heredado C3 no tenía Grupo/Temporada/guard canónicos. Se completó el fixture, sin relajar validadores; la repetición pasó.

### 4.2 Regresiones

- C2: **6/6**.
- C1: **2/2**.
- C0: **2/2**, con `apply` sólo dentro de su Emulator efímero autorizado.
- IUX-11B: **1/1**; el detalle acredita 9 lecturas previas + 1 lectura de cohorte.
- Focal económico E3-07 y módulos relacionados: **60/60**; incluye pagos, entregas, recibos administrativos, Tesorería, grants, autoaprobación y recovery.
- Suite unitaria completa: **525/526**. El único fallo es la deuda histórica IUX-06A `IUX-06A unifica pestañas de Grupo y acopla visualmente Economía sin adelantar IUX-06D`, que todavía espera `gridTemplateColumns`. No se atribuye a C4A ni se declara aprobada la suite completa.

### 4.3 Controles de calidad

- TypeScript: aprobado.
- Sintaxis Functions: **606/606**.
- Lint baseline: aprobado; **30 errores y 8 warnings conocidos**, 12 hallazgos resueltos respecto del baseline y sin deuda nueva C4A.
- Build Next.js: aprobado; 24 páginas estáticas más rutas dinámicas.
- `git diff --check`: aprobado después de incorporar este informe.

## 5. Límites y pendientes reales

- C4A no provee cohorte productiva y fuera de Emulator deniega todos los inicios nuevos.
- No implementa C4B/C4C/C4D/C4R, cambios de política App Check, observabilidad productiva, housekeeping ni operaciones remotas.
- No habilita flags productivos ni constituye un canary.
- No implementa reversión de fusiones.
- La cardinalidad efectiva conserva el límite técnico vigente de 30 Personas; superar el límite falla cerrado y requiere decisión/ajuste en un corte posterior.
- La deuda IUX-06A permanece separada.

Con estos límites, C4A queda cerrado técnicamente en local. Producción continúa denegada por construcción.
