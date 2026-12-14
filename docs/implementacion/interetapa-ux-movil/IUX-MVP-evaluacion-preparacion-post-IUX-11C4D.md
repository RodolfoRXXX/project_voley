# Evaluación de preparación MVP posterior a IUX-11C4D

**Fecha:** 14 de diciembre de 2026

**Base verificada:** `dev/origin/dev@9ff16aba037a2a352d9f132664cb85cc41f3a8a2`

**Naturaleza:** evaluación local; no autoriza ni acredita despliegue, configuración u operación remota

**Conclusión:** el producto y la identidad tienen evidencia funcional/local suficiente para preparar un
canary, pero **todavía no son implementablemente habilitables en remoto**: C4R requiere código además
de decisiones, infraestructura y operaciones.

La definición implementable resultante se mantiene en
[IUX-11C4R — Definición implementable para preproducción](./IUX-11C4R-definicion-implementable-preproduccion.md).

## 1. Evidencia consolidada y alcance funcional

La base contiene los recorridos MVP de inicio/navegación, marca, perfil, Grupos, economía, invitaciones,
fichas administrativas, vinculación y fusión. La evidencia humana no tiene el mismo alcance en todos
los incrementos:

| Área | Evidencia vigente | Lectura para MVP |
| --- | --- | --- |
| IUX-07, IUX-08 e IUX-09 | UAT humana aprobada en sus builds registrados | inicio/sidebar, marca y perfil están funcionalmente aceptados |
| IUX-10 | UAT funcional/visual aprobada; invitaciones, solicitudes, paginación y navegación | apto funcionalmente; secretos, índices y medición remota siguen pendientes |
| IUX-06D | UAT humana aprobada para Economía del Grupo | composición, permisos y navegación económica aceptados |
| IUX-06A/B/C1 | evidencia técnica y UAT acotada; el plan conserva revisión complementaria | no bloquea un canary estrictamente acotado si esos recorridos se excluyen del criterio de aceptación; sí bloquea declarar aceptación integral de IUX |
| IUX-11A/A.1 y B | UAT humana aprobada; en B la revisión visual exhaustiva fue diferida | creación administrativa, adopción y reconocimiento funcionalmente acreditados |
| IUX-11C3 | UAT humana completa aprobada en `uylvdudP002rnfIuf-l8V` | preview, elecciones independientes, confirmación, recovery y ajustes post-UAT aceptados en demo |
| IUX-11C0–C2 y C4A–C4D | pruebas locales/Emulator; sin UAT productiva | infraestructura lógica disponible, no preparación remota |

El mantenimiento separado de IUX-06A reemplaza una expectativa anterior a IUX-06D por cobertura del
contrato vigente. Focal `3/3` y suite unitaria `539/539`; no se cambió aplicación ni se detectó una
regresión real.

Para el primer MVP remoto se recomienda excluir Torneos y cualquier promesa de cobertura integral de
IUX. El recorrido mínimo sería: autenticación, ficha propia/administrativa, Grupo y Temporada ya
preparados, vínculo/reconocimiento, fusión simple, acceso posterior a Grupos/historia/economía y una
fusión sucesiva controlada. Esa exclusión no permite ignorar código remoto legacy que siga activo.

## 2. Matriz de preparación y brechas

| Gate | Ya existe | Falta código | Falta configuración/operación | Bloquea invitar usuarios |
| --- | --- | --- | --- | --- |
| continuidad de identidad | C4A aplica `READY/MERGING` 1..N, self y recovery independientemente de admisión | no para contratos locales | deploy coordinado y smoke remoto | sí |
| admisión por cohorte | repositorio privado y respuesta backend; Rules deny-all | proveedor remoto: hoy todo proyecto no Emulator recibe `DENY` | fuente de cohorte, alta/baja auditada | sí |
| autoridad de operadores | contratos C4B, leases, manifests y auditoría sanitizada | proveedor remoto/IAM: hoy exige loopback, `demo-*` y allowlist local | service account, roles, impersonación y responsables | sí |
| recovery operacional | inventario/recovery C4B por misma `operationRef` | composición con autoridad remota y empaquetado ejecutable seguro | runbook, ventana y simulacro remoto controlado | sí |
| materialización y candidaturas | herramientas C0/B separadas, Emulator-only | decidir/adaptar un orquestador remoto sin quitar guardas de las herramientas locales | inspect, checkpoint y ejecución autorizada | sí si el universo remoto no está materializado |
| reproyección/cobertura | C4C paginado, reanudable y `READY` acreditado | composición con autoridad remota | ejecutar por manifiesto y acreditar todas las páginas/revisiones | sí |
| índices | dos índices v1/v2 declarados en `firestore.indexes.json` | no se observó código adicional necesario | construir y comprobar estado remoto `READY` | sí |
| secretos | fallos cerrados y secretos sintéticos en pruebas | integrar fuente administrada donde el runtime lo requiera | crear/versionar permisos sin exponer valores | sí |
| App Check | Auth, autorización, revisiones, locks e idempotencia | política/enforcement transversal todavía no está implementado en los callables C | registrar apps/proveedores, monitorizar y luego aplicar política aprobada | sí antes de usuarios externos, salvo excepción explícita aprobada |
| observabilidad | clasificador C4D y diagnósticos sin PII | adaptadores/emisión hacia métricas y alertas reales | tableros, alertas, canal y baseline | sí para señales mínimas; tablero sofisticado puede esperar |
| housekeeping | operador manual paginado e idempotente | no para previews elegibles; falta acuse canónico para coordinaciones terminales | scheduler opcional; ejecución manual con responsable | scheduler no; límite de coordinaciones sí condiciona expansión |
| E3-09 | retiro técnico local | no se identificó código MVP nuevo | UAT y retiro/deshabilitación remota verificable de `onMatchClose` | sí si partidos sociales quedan expuestos |
| E3-10 | retiro técnico local; reconciliador | la UAT actual no es ejecutable desde UI de Torneos | reconciliación real, compatibilidad, UAT y rollout | no para un MVP que excluya Torneos; sí antes de exponerlos |
| IUX-02 | proyección local deshabilitada por defecto | no dentro de C4R | secreto, backfill, seguridad, rendimiento, índices y rollout | sí si Inicio/Pendientes depende de esa proyección en el alcance elegido |
| IUX-05/IUX-10 | contratos y UAT local | no dentro de C4R | índices, secretos y medición real de costo/latencia | sí para sus recorridos expuestos |

## 3. Contraste de C4R con el código actual

### 3.1 Proveedor de cohortes

`identityMergeActivationPolicy.js` sólo lee `iux11MergeRolloutAccounts/{accountId}` cuando existen
`FIRESTORE_EMULATOR_HOST` y un proyecto `demo-*`. Fuera de esa combinación devuelve `DENY` con cero
lecturas, aunque exista configuración. Rules niega todo acceso cliente. Esto es una guarda correcta de
C4A, pero demuestra que C4R necesita un adaptador remoto explícito, fail-closed, ligado al ambiente y
con auditoría; no se resuelve agregando documentos ni variables.

### 3.2 Autoridad de operadores

`identityMergeOperatorAuthorization.js` exige proyecto exacto `demo-*`, Firestore Emulator en loopback
y `IUX11_C4B_EMULATOR_OPERATOR_IDS`. La etiqueta `operatorId` sólo identifica; no acredita autoridad.
Inventario, recovery, reproyección y housekeeping reutilizan esta política, por lo que hoy fallan
cerrados fuera de Emulator. C4R debe implementar un puerto respaldado por IAM/identidad de workload,
acciones mínimas (`INSPECT`, `DRY_RUN`, `RECOVER`, `MATERIALIZE`, `REPROJECT`, `HOUSEKEEP`) y separación
de funciones. No corresponde retirar la guarda local ni convertir la allowlist en autoridad remota.

### 3.3 Herramientas remotas

- C4B aporta manifiestos ligados a ambiente/proyecto/operador/SHA/comando, leases e idempotencia.
- C4C aporta reproyección paginada y acreditación de cobertura.
- C4D aporta inspect/dry-run/apply de previews elegibles y señales sanitizadas.
- C0 y B conservan scripts propios explícitamente restringidos a Emulator; no son operadores remotos
  implícitos ni deben solaparse silenciosamente con C4C.

Falta componer esas capacidades con la autoridad remota, credenciales de mínimo privilegio, selección
explícita de proyecto y empaquetado/runbook que no admita defaults peligrosos. Recién después podrán
ejecutarse inspect, materialización, reproyección o recovery con autorizaciones separadas.

### 3.4 App Check, secretos, índices y operación

Los callables de identidad usan Auth y autorización de dominio, pero no se encontró enforcement de
App Check. App Check reduce abuso de clientes no atestados; no sustituye Auth, cohorte, IAM, Rules ni
autorización de Persona. Su política transversal y transición de clientes anteriores deben resolverse
antes de invitar usuarios externos.

Los índices C4C están declarados localmente, no construidos ni validados remotamente. Los secretos de
cursores/HMAC y los de IUX-02/IUX-10 requieren una fuente administrada y permisos definidos. C4D no
configura métricas, alertas, scheduler ni servicio de logging: las pruebas locales sólo acreditan la
clasificación y minimización.

## 4. Orden mínimo recomendado

1. **Concretar el ambiente ya adoptado.** Elegir ID/región del proyecto remoto aislado, recorridos
   incluidos/excluidos, presupuesto y ventana. No usar el UAT habitual ni producción como primer canary.
2. **Implementar C4R sin habilitar admisión.** Proveedor remoto de cohortes, autoridad IAM de
   operadores, adaptadores de métricas y decisión/enforcement App Check; mantener default deny.
3. **Validar localmente C4R.** Credenciales simuladas, proyecto equivocado, revocación, acciones por
   rol, continuidad plural, recovery, respuesta perdida y rollback.
4. **Preparar infraestructura apagada.** Desplegar Functions/Rules/frontend compatibles, secretos y
   App Check según política; cohorte vacía. Construir índices y exigir `READY`.
5. **Checkpoint e inspección.** Inventario read-only, backup/checkpoint acordado, cero divergencias sin
   clasificar y presupuesto dentro de umbral. Detenerse ante assignments ambiguos o estados corruptos.
6. **Materializar y reproyectar.** Por manifiestos paginados; no publicar cobertura hasta completar
   fuentes, revisiones y páginas. Ejecutar sombra sin cambiar respuestas.
7. **Ensayar recovery y rollback.** Operación sintética/interrumpida, mismo receipt y recuperación;
   luego apagar nuevas admisiones preservando acceso 1..N.
8. **Canary interno.** Dos Cuentas inicialmente y hasta cinco como máximo: fusión simple antes de
   sucesiva, principal distinta de Membresía sobreviviente y validación de historia/economía.
9. **Observar y decidir.** No expandir sin baseline real, cero incidentes de integridad/autorización,
   cobertura 100 % y aceptación humana del recorrido remoto.

Cada paso remoto requiere autorización posterior explícita; esta secuencia no la concede.

## 5. Costos, cardinalidad y criterios de detención

Las mediciones Emulator caracterizan fixtures, no facturación ni latencia productiva:

| Operación | Límite lógico/documentado | Medición local disponible |
| --- | --- | --- |
| identidad consolidada | máximo técnico de 30 Personas; paginación de assignments | cubierto con singular, plural y sucesivas |
| inventario C4B | página máxima 20; locks de dominio inspeccionados sin forzarlos | focal `8/8` |
| reproyección C4C | página de 20; máximo por intento 30 Personas, 5.000 recursos y 5.000 lecturas canónicas | fixture 21 fuentes: primer intento 47 lecturas/22 escrituras; cierre 75/2 por revalidación completa acotada |
| observabilidad C4D | hasta 683 lecturas lógicas por página combinada | 14 lecturas para 10 elementos |
| purga C4D | hasta 20 documentos por página; 47 snapshots y 23 escrituras por intento | 22 lecturas, 16 escrituras y 4 eliminaciones |
| IUX-10 N42 | hasta 43 lecturas lógicas aproximadas por página completa, además de V1; fusible de 100 páginas | sólo fixtures/UAT local |

Detener el canary ante cualquier `ALLOW` no explicado, falso vacío, acceso ajeno, self incorrecto,
duplicación/pérdida de efectos, PII en diagnóstico, cobertura distinta de `READY`, índice no listo,
operación sin progreso durante 15 minutos o presupuesto superado. Latencia propuesta: p95 no mayor a
1,5 veces el baseline legacy; cuota: al menos 50 % de margen observado. Ambos umbrales requieren datos
reales antes de expansión.

## 6. Coordinaciones terminales retenidas

C4D elimina previews elegibles, pero **no elimina coordinaciones terminales**. Falta un acuse terminal
canónico que pruebe que el outbox de reproyección quedó consumido. El resultado actual
`REPROJECTION_COMPLETION_POLICY_UNDEFINED` es deliberadamente fail-closed: no hay TTL ni limpieza
manual autorizada para eludirlo.

Consecuencias:

- crecimiento monotónico de almacenamiento e inventarios;
- mayor costo/latencia operativa con el tiempo;
- imposibilidad de afirmar cumplimiento de una retención terminal definitiva;
- conservación segura de recovery, receipts y evidencia mientras no exista el acuse.

Recomendación: aceptar temporalmente esta retención para un canary de hasta cinco Cuentas, con métrica
de cantidad/tamaño y revisión diaria. No aceptarla para expansión. Implementar el acuse y su política
es un corte posterior; no es condición para preservar acceso ni para recuperar operaciones.

## 7. Rollback seguro

Rollback no significa volver a una versión singular:

1. establecer admisión de nuevas fusiones en `DENY` o retirar la cohorte;
2. mantener `getResult`, retry y recovery para operaciones correlacionadas ya iniciadas;
3. conservar autorización/lectura `CONSOLIDATED_REQUIRED` para toda identidad `READY` o `MERGING`
   válida, aunque la Cuenta salga de cohorte;
4. pausar materialización, reproyección y housekeeping conservando manifests, leases vencibles,
   assignments, coordinaciones, receipts y evidencia;
5. recuperar o clasificar cada operación activa; no borrar locks ni iniciar otra operación;
6. no desfinalizar Membresías, no reasignar Personas y no implementar reversión de fusiones.

Un frontend anterior que sólo conoce `users.personaId`, apagar un flag único o retirar los readers 1..N
dejaría usuarios fusionados sin acceso y no es un rollback aceptable.

## 8. Decisiones adoptadas y pendientes

Quedó adoptado: proyecto Firebase remoto separado de producción y UAT, dos Cuentas internas, revisión
previa a ampliar hasta cinco, Torneos fuera del MVP y Rodolfo como responsable de despliegue, recovery
y decisión de detener. Los roles permanecen documentados por separado y pueden ser ejercidos por la
misma persona; las credenciales/permisos sí se separan por función.

| Decisión pendiente | Recomendación |
| --- | --- |
| proyecto concreto | definir ID, región y hosting de preproducción sólo al autorizar su creación |
| superficie excluida | bloquear explícitamente rutas/comandos de Torneos; no confiar en la ausencia de enlaces |
| IUX-02/IUX-10 | incluirlos sólo si se completan secretos, índices, backfill/cobertura y medición aplicables |
| App Check Auth | mantenerlo fuera del primer canary interno; resolver enforce o excepción antes de usuarios externos |
| criterios de detención | los ceros de seguridad/integridad anteriores, operación >15 min sin progreso, cobertura no `READY`, índice no listo o presupuesto excedido |
| requisito antes de usuarios | implementar/probar C4R, configurar IAM/secretos/índices, inspección sin divergencias, cobertura completa, simulacro de recovery/rollback y resolución explícita de gates E3/IUX visibles |

Decisiones que pueden esperar: scheduler automático si existe operación manual diaria, tablero visual
sofisticado, eliminación de coordinaciones terminales durante el canary acotado y expansión global.
No pueden esperar continuidad 1..N, recovery, autoridad IAM, índices listos, cobertura acreditada,
protección de clientes reales y observabilidad mínima.
