# IUX-11C4 — Definición operativa por cortes

**Estado:** `C4A–C4D CERRADOS TÉCNICAMENTE EN LOCAL; C4R REQUIERE CÓDIGO, DECISIONES OPERATIVAS Y AUTORIZACIÓN REMOTA; PRODUCCIÓN NO HABILITADA`

**Base vigente verificada:** `dev/origin/dev@9ff16aba037a2a352d9f132664cb85cc41f3a8a2`

**Predecesor:** D5-092 cierra C3 localmente con UAT humana; no acredita preparación productiva.

## 1. Objetivo, evidencia y límites

La definición original de C4 identificó tres controles acoplados que debían separarse antes de
cualquier canary:

- `ENABLE_IUX11C_MERGE` bloquea por igual preview, confirmación, consulta de resultado y recovery;
- `demoConsolidatedReads` habilita sólo en Emulator/demo tanto consumidores 1..N como parte de los
  efectos finales del coordinador;
- el frontend usa un único flag de build para iniciar y para retomar una fusión.

C4A resolvió ese acoplamiento para continuidad y recovery en local; C4B–C4D completaron operadores,
cobertura y housekeeping locales. La admisión y autoridad de operador remotas siguen deliberadamente
denegadas. C4 no incluye undo, torneos, correo externo, directorio de Cuentas sin Persona ni una nueva
regla funcional de fusión.

## 2. Clasificación de brechas

### 2.1 Requisitos técnicos previos a cualquier canary

1. controles backend independientes para admitir fusiones nuevas, recuperar las iniciadas y aplicar
   autorización/lectura consolidada efectiva;
2. selección de cohorte acreditada por backend, nunca por frontend, payload, token custom ni variable
   pública;
3. lectura consolidada obligatoria para toda identidad que ya sea plural o esté `MERGING`, aun cuando se
   retire la Cuenta de la cohorte o se detengan fusiones nuevas;
4. recovery de operaciones existentes independiente del kill-switch de admisión;
5. inventario/recovery operacional y herramientas reanudables de inspección, materialización y
   reproyección;
6. cobertura completa e índices listos antes de conceder una respuesta 1..N;
7. observabilidad mínima sin PII y limpieza ejecutable conforme a retención;
8. pruebas locales de flags, carreras, respuesta perdida, proyecto equivocado y rollback.

### 2.2 Operaciones sólo con autorización remota posterior

- seleccionar o consultar un proyecto remoto;
- configurar flags, cohortes, secretos, IAM o App Check;
- construir índices o desplegar Functions, Rules o frontend;
- inspeccionar o respaldar datos remotos;
- materializar identidades, poblar candidaturas, reproyectar o reconciliar;
- recuperar coordinaciones, ejecutar housekeeping o modificar datos;
- activar sombra, canary, expansión, pausa o rollback remoto.

Los operadores C4 podrán implementarse y probarse localmente, pero su ejecución remota no queda
autorizada por esta definición.

### 2.3 Decisiones del entorno objetivo

- proyecto/ambiente y si el primer remoto será staging aislado o producción;
- región, cuentas de servicio, IAM, fuente administrada de secretos y mecanismo de cohortes;
- Cuentas canary, responsables, ventana, canal de incidentes y límites de cuota/costo;
- política transversal App Check y tratamiento de clientes anteriores;
- umbrales finales a partir de baseline real.

### 2.4 Mejoras diferibles

Pueden esperar después del primer canary, sin comprometer identidad, permisos o recovery:

- tablero visual sofisticado si existen métricas/alertas consultables;
- scheduler automático de housekeeping si el operador manual idempotente cumple el SLA durante el
  canary; no puede diferirse la limpieza efectiva más allá de la retención aprobada;
- expansión global y retiro de comparadores legacy;
- optimización de costos más allá de presupuestos y cuotas seguros;
- autoservicio de cohortes y reportes históricos agregados;
- versionado/integración del mantenimiento IUX-06A, cuya corrección local ya está validada.

No son diferibles: continuidad 1..N, prevención self, recovery, cobertura, deny-all cliente, cero PII en
diagnósticos y capacidad de detener nuevas fusiones sin degradar identidades ya consolidadas.

## 3. Secuencia implementable recomendada

La dependencia real es `C4A → C4B y C4C → C4D → C4R`. C4B y C4C pueden desarrollarse en paralelo
después de estabilizar los contratos de C4A, pero ambos deben cerrar antes del remoto/canary.

| Corte | Resultado | Dependencia | Estado |
| --- | --- | --- | --- |
| C4A — activación y continuidad | política backend por Cuenta; admisión separada de recovery; autoridad consolidada efectiva; frontend distingue iniciar/retomar | C0–C3 | **cerrado técnicamente en local** |
| C4B — operaciones y recovery | inventario de coordinaciones; recovery operacional; inspect/materialize de identidades y candidaturas con manifiesto | C4A contratos de estado | **cerrado técnicamente en local** |
| C4C — cobertura y reproyección | operador global de recursos, reconciliación y acreditación `READY`; validación local de índices declarados | C4A política de lectura | **cerrado técnicamente en local; índices no validados remotamente** |
| C4D — observabilidad y retención | señales locales; operador housekeeping; scheduler e infraestructura productiva pendientes | C4A; consume estados C4B/C4C | **cerrado técnicamente en local; coordinaciones terminales retenidas** |
| C4R — implementación y rollout remoto | proveedores remotos, infraestructura apagada, inspect, materialización, sombra, canary y expansión | C4A–C4D cerrados localmente | **requiere código y autorización remota separada** |

Esta secuencia prioriza el riesgo irreversible: una vez que existe una identidad plural, lectores y
restricciones self deben seguir 1..N aunque la admisión se apague. Ningún backfill compensa un reader
que vuelva a `users.personaId`.

### 3.1 Vigente frente a propuesto

Decisiones ya adoptadas que C4 aplica: identidad 1..N; conservación de Personas/economía/historia;
principal independiente de Membresía sobreviviente; prevención self sobre toda la identidad;
idempotencia/recovery; retención categorizada; ausencia de undo; y autorización remota separada.

C4A–C4D y sus contratos están implementados y cerrados técnicamente en local. Continúan como propuestas
no productivamente aprobadas: proveedor remoto de cohorte, autoridad IAM de operadores, umbrales finales
de latencia/cuota, orden exacto del rollout y mecanismo App Check. Los ceros de seguridad, pérdida,
duplicación, PII y fallback singular son consecuencias de invariantes vigentes, no umbrales opcionales.

## 4. C4A — primer corte implementable

### 4.1 Contratos

Separar tres decisiones backend:

1. `newMergeAdmission(accountId) → DENY | ALLOW`: controla crear preview y comenzar una confirmación
   nueva. Default `DENY`. Una confirmación con receipt/coordinación ya creada no vuelve a pasar por
   admisión: recupera la misma operación.
2. `consolidatedIdentityAccess(accountId, identity) → LEGACY_SINGLE | CONSOLIDATED_REQUIRED | DENY`:
   `LEGACY_SINGLE` sólo para Cuenta legacy o `MIRRORED_SINGLE` exacta; `READY` plural y `MERGING`
   correlacionado siempre producen `CONSOLIDATED_REQUIRED`; estado/assignment/cobertura incompatible
   produce `DENY`, nunca fallback singular.
3. `mergeRecovery(accountId, operationRef) → ALLOW | DENY`: permite resultado/recovery sólo si la
   confirmación pertenece a la Cuenta y existe coordinación correlacionada. No depende de cohorte,
   frontend ni admisión.

Estados operativos visibles al frontend, derivados por backend:

- `NEW_DISABLED`: no ofrece iniciar;
- `NEW_ALLOWED`: permite preparar/confirmar;
- `RECOVERY_ONLY`: no inicia, pero ofrece retomar la operación correlacionada;
- `CONSOLIDATED`: no necesita una operación activa y conserva acceso 1..N.

La UI no envía ni decide estos estados. El backend debe revalidarlos en cada comando.

### 4.2 Cohorte backend

Contrato propuesto: repositorio inyectable que lee un recurso privado por Cuenta, por ejemplo
`iux11MergeRolloutAccounts/{accountId}`, con `enabled`, `environment`, `revision`, `expiresAt` opcional y
auditoría mínima. Rules debe negar acceso cliente. En Emulator se usa un adaptador sintético; el nombre
final del recurso es una elección técnica rutinaria del corte, siempre que preserve:

- decisión server-side y fail-closed;
- Cuenta exacta, ambiente exacto y revisión observable;
- ausencia de nombres, correos o datos económicos;
- revocación que detiene sólo operaciones nuevas;
- lectura acotada y sin consultas por tarjeta.

No se acepta como acreditación `NEXT_PUBLIC_*`, payload cliente, local storage, claim no administrado o
lista embebida en el build. Configurar la cohorte real será una operación remota posterior.

### 4.3 Comportamiento por defecto y operaciones en curso

- Sin configuración: nuevas fusiones `DENY`; frontend no muestra acción de inicio.
- Cuenta legacy o `MIRRORED_SINGLE`: lectores/DTO actuales permanecen iguales; puede ejecutarse sombra
  diagnóstica sin alterar permisos.
- Identidad plural `READY`: lectura y autorización consolidadas son obligatorias, aunque admisión esté
  `DENY`.
- Identidad `MERGING`: sólo se acepta la transición correlacionada ya definida; lectores no la tratan
  como corrupción y recovery continúa.
- Preview `PREPARED` sin confirmación cuando se apaga admisión: no puede comenzar una operación nueva;
  vence/se invalida según contrato.
- Confirmación/coordinación existente: `getResult`, retry exacto y `recover` siguen disponibles; nunca
  crean otra operación.
- Estado incompatible, coverage desconocida o assignments ambiguos: falla cerrado y genera diagnóstico
  sanitizado; no elige Persona ni vuelve a singular.

El frontend debe dejar de usar un único flag para “Revisar fusión” y “Retomar fusión”. Puede conservar
un kill-switch visual adicional para inicios, pero recovery y continuidad se derivan del backend.

### 4.4 Módulos y archivos previstos

| Área | Archivos/módulos |
| --- | --- |
| política | nuevo módulo en `functions/src/accountIdentities/application/` para admisión, acceso y recovery; reemplazo de `demoConsolidatedReads.js` como autoridad |
| identidad | `identitySubjectAuthorization.js` y adaptador paginado de assigned Persons |
| coordinador C3 | `personMergeModule.js`, `personMergeCallable.js` y callables prepare/preview/confirm/result/recover |
| consumidores efectivos | `membershipService.js`, `firestorePaymentStore.js`, `firestoreAdministrativeReceiptStore.js`, capabilities de Persona/Tesorería/Cuenta y los restantes imports del gate demo |
| cohorte | nuevo repositorio Firestore privado y Rules deny-all |
| frontend | `AdministrativePersonLinkingSection.tsx`, `PersonMergeWizard.tsx`, servicio/tipos C3 para disponibilidad backend |
| pruebas | unitarias de política/presentación y Emulator C4A; regresiones C0–C3/B y módulos económicos/admisiones/capabilities |

`personMergeModule.commitGuard` también debe usar la política consolidada para actualizar búsqueda/padrón
al confirmar, no un gate demo. Esa dependencia obliga a incluirlo en C4A.

### 4.5 Criterios de aceptación C4A

1. default niega prepare/confirm nuevos sin writes;
2. Cuenta fuera de cohorte no puede habilitarse desde cliente;
3. Cuenta incluida puede preparar y confirmar sólo con cobertura/revisiones válidas;
4. retirar cohorte bloquea nuevos inicios, pero no `getResult`, retry ni recovery correlacionados;
5. identidad `READY` plural conserva ficha, grupos, historia, economía, obligaciones y restricciones self
   con admisión apagada;
6. `MERGING` correlacionado se recupera; `MERGING` contradictorio falla cerrado;
7. legacy y `MIRRORED_SINGLE` mantienen DTO, permiso, presupuesto y cero escrituras desde readers;
8. principal distinta de Membresía sobreviviente continúa soportada;
9. autoaprobación entre Personas consolidadas permanece prohibida y grants no se transfieren;
10. Rules niegan lectura/escritura cliente de cohorte, identidad y coordinación;
11. frontend no ofrece inicio cuando backend devuelve `NEW_DISABLED`, pero sí “Retomar” ante
    `RECOVERY_ONLY`;
12. logs no contienen nombres, correos, importes, IDs crudos ni payload completo.

### 4.6 Pruebas C4A en Emulator aislado

- matriz `legacy/MIRRORED_SINGLE/READY/MERGING/incompatible` × cohorte dentro/fuera/revocada;
- manipulación de payload, variable pública y lectura directa de cohorte;
- apagar admisión antes/después de preview, antes/después de crear confirmación y en cada fase persistente;
- respuesta perdida, doble clic, retry con misma clave, clave reutilizada con otro payload y recarga;
- principal B con Membresía A, fusión sucesiva y Persona tercera;
- readers propios/ajenos, economía, admisiones, capabilities, contador, padrón y búsqueda;
- cero writes desde readers y ausencia de fallback singular después de pluralidad;
- frontend 360/390 px y escritorio para inicio oculto, recovery visible y errores;
- regresiones C0/C1/C2/C3/B, TypeScript, lint baseline, sintaxis Functions, build y diff check.

Guardas contra habilitación accidental:

- no existe `ON` global en C4A; el adaptador de admisión que acepta cohortes sólo se compone con
  `FIRESTORE_EMULATOR_HOST` y proyecto `demo-*` en las pruebas autorizadas;
- fuera de Emulator, C4A devuelve `DENY` para **nuevos inicios** aunque exista un documento de cohorte;
  habilitar un proveedor remoto será código/configuración de C4R con autorización separada;
- la continuidad state-driven para identidades plurales y el recovery existente no se apagan por esa
  guarda, porque son condiciones de seguridad y no habilitación comercial;
- ninguna herramienta remota, secreto, índice o flag productivo se implementa/configura en C4A;
- frontend por sí solo nunca concede admisión ni acceso.

**Estado:** C4A quedó implementado y cerrado técnicamente en local. La composición remota de admisión no
forma parte de C4A y permanece en C4R.

## 5. C4B — operadores e inventario de recovery

Contratos:

- `inspect identities/candidates/operations` sólo lectura, paginado y universo acreditado;
- `materialize identities` y backfill B con `--manifest`, idempotencia, checkpoint por página y sin
  reparar divergencias;
- inventario por fase/edad y recovery de la misma `operationRef`, nunca nueva fusión;
- proyecto, ambiente, SHA, modo y hash del manifiesto ligados; salida sin PII.

Archivos: evolucionar `inspectAccountIdentityMaterialization.js` y
`backfillAdministrativePersonLinkCandidates.js` mediante un runner operacional nuevo, sin quitar las
guardas Emulator de los scripts actuales; nuevo inventario/recovery bajo `functions/src/scripts/` y
repositorios de coordinación.

Aceptación: dry-run sin writes; 0/1/100/101; interrupción/reanudación; dos runners concurrentes;
repetición con cero cambios; proyecto/manifiesto equivocado rechazado; divergencias listadas y no
reparadas; registros ajenos invariantes; operación en cada fase recuperada una sola vez.

## 6. C4C — proyección, reconciliación e índices

Contratos:

- orquestar `accountIdentityResourceCoverage`/entries por Cuenta y tipo;
- publicar `READY` sólo con último cursor, revisión vigente y conteo fuente=destino;
- invalidar/reproyectar ante revisión nueva sin afirmar vacío durante `REPROJECTING`;
- inspeccionar requisitos de índices y detenerse si alguno no está `READY`.

Archivos: `firestoreIdentityResourceProjector.js`, `identityResourceShadowReader.js`, nuevo runner de
reproyección/reconciliación, `firestore.indexes.json` sólo si las consultas reales exigen otro índice y
tests Emulator. La construcción remota queda en C4R.

Aceptación: recursos 0/1/20/21 y duplicados; interrupción/concurrencia; revisión cambiante; cobertura
desconocida no concede acceso; conteos acreditados; costos dentro de techos documentados.

## 7. C4D — observabilidad y housekeeping

Mínimo previo a canary:

- eventos agregados para admisión, decisión consolidada, divergencia, fase/edad, recovery, duplicado
  evitado, cobertura, latencia y lecturas/escrituras;
- alertas consultables y operador idempotente de housekeeping;
- excluir `MERGING`, `FAILED_RECOVERABLE` y cualquier coordinación no terminal;
- preview elegible purgado dentro del objetivo documental; coordinaciones terminales retenidas mientras
  no exista un acuse canónico del outbox de reproyección;
- receipts/evidencia mínima no se borran por este operador.

Scheduler, tablero visual y automatización de reportes pueden diferirse si durante el canary existe
ejecución manual responsable y se cumple el SLA.

## 8. App Check

### 8.1 Requisito existente

D5-086/D5-087 ya registran App Check como gate transversal productivo de B. C3 no incorporó enforcement
y los callables C actuales usan Auth, validación, autorización e idempotencia, pero no verifican App
Check. Esta constatación no adopta una política nueva.

### 8.2 Propuesta transversal pendiente

Definir de forma separada qué clientes/plataformas se atestan, modo monitor/enforce, transición de
clientes anteriores, métricas y respuesta ante indisponibilidad. Por ser transversal, no conviene
inventar una excepción exclusiva para C4 ni aplicar enforcement sólo a algunos callables relacionados.

### 8.3 Relación específica con C4

App Check reduce llamadas desde clientes no atestados, automatización abusiva y consumo de cuota con
credenciales reutilizadas. No autentica a la persona, no prueba pertenencia a cohorte, no autoriza
Persona/Membresía, no evita autoaprobación, no asegura idempotencia y no reemplaza Rules, Auth, revisión,
locks o recovery.

C4A puede implementarse y probarse sin decidir la política transversal. Antes de exponer B/C a usuarios
reales debe cumplirse el gate App Check existente o aprobarse explícitamente una modificación de esa
decisión. Esa elección es operativa, no una decisión funcional implícita de C4.

## 9. Métricas y umbrales propuestos

| Señal | Umbral técnico propuesto | Fundamento | Validación |
| --- | --- | --- | --- |
| autorización legacy/nueva en sombra | 0 divergencias no explicadas; 0 `ALLOW` nuevo frente a legacy antes de canary | una concesión distinta puede filtrar datos | local y real |
| acceso post-fusión | 0 denegaciones/falsos vacíos con identidad `READY/MERGING` válida | continuidad es invariante | local y canary real |
| efectos duplicados/pérdida | 0; receipts únicos y referencias/economía invariantes | integridad no admite porcentaje | local y real |
| recovery | 100% de operaciones correlacionadas llega a terminal o queda clasificada recuperable; alerta a 5 min y stop si >15 min sin progreso/clasificación | detecta respuestas perdidas/atascos temprano | reloj local; tiempos reales a calibrar |
| cobertura canary | 100% `READY` en revisión vigente; 0 `UNKNOWN/PARTIAL` usados como ausencia | evita falsos vacíos | local y real |
| writes de readers | 0 | contrato C0/C1 | local y auditoría real |
| presupuesto Firestore | ningún máximo por operación supera los techos documentados; p95 real <= techo correspondiente | controla costo y N+1 | local exacto; real p95 |
| latencia | p95 canary no mayor que 1,5× baseline legacy por consumidor; sin baseline no se habilita expansión | comparación relativa evita un absoluto inventado | sólo real |
| error técnico | 0 errores de seguridad/integridad; como máximo 1 transitorio recuperado durante canary inicial, luego 0 sin clasificar | cohorte pequeña hace engañoso un porcentaje | local y real |
| cuota | >=50% de margen en lectura/escritura/invocaciones durante pico observado | absorbe retry y recovery | sólo real; umbral final decidible |
| diagnósticos | 0 PII/importe/ID crudo en muestra y tests | minimización aprobada | local y real |
| retención | 0 previews elegibles más de 24 h; 0 recuperable purgada; cantidad y bytes de coordinaciones terminales observados hasta definir acuse | no es seguro eliminar coordinaciones sin acreditar el outbox | reloj local y real; expansión bloqueada por crecimiento no controlado |

Los ceros de seguridad, integridad, duplicación y PII son gates técnicos, no preferencias. Duraciones,
latencia y margen de cuota son propuestas iniciales: pueden probarse mecánicamente en local, pero su
aceptación final necesita baseline y volumen del ambiente objetivo.

## 10. C4R — procedimiento remoto y rollback

C4R sólo comienza con C4A–C4D cerrados localmente:

El cierre local de esos cortes no hace ejecutable C4R contra un proyecto remoto. El código vigente
deniega admisión fuera de Firestore Emulator y proyectos `demo-*`; la autoridad de operador exige
loopback, proyecto `demo-*` y allowlist local. Por lo tanto, antes del procedimiento siguiente C4R
debe implementar y probar un proveedor remoto de cohortes y una autoridad de operador respaldada por
IAM. También debe integrar las señales C4D con infraestructura observable y resolver la política de
App Check. Cambiar variables o ejecutar los scripts actuales no sustituye ese trabajo.

La preparación posterior adopta un proyecto Firebase remoto exclusivo de preproducción, dos Cuentas
internas y Torneos fuera del MVP. Rodolfo puede ejercer por separado despliegue, datos/recovery y
decisión de detener; no se exigen personas distintas, pero cada acción debe usar su autoridad mínima.
El alcance de código, App Check, superficie E3/IUX y recursos está detallado en
[IUX-11C4R — Definición implementable para preproducción](./IUX-11C4R-definicion-implementable-preproduccion.md).

1. decidir proyecto, responsables, ventana y checkpoint;
2. desplegar backend/Rules/frontend con admisión vacía y lecturas legacy salvo identidades ya plurales;
3. construir/verificar índices `READY`;
4. inspeccionar universo sin writes y detenerse ante cualquier incompatibilidad;
5. materializar/backfill/reproyectar por manifiestos y acreditar cobertura;
6. ejecutar sombra sin cambiar permisos;
7. habilitar hasta cinco Cuentas canary desde backend y probar simple antes de sucesiva;
8. observar, limpiar conforme a retención y decidir expansión.

Rollback conserva controles independientes:

- `newMergeAdmission=DENY` para detener previews/confirmaciones nuevas;
- recovery/result habilitados para confirmaciones existentes;
- `CONSOLIDATED_REQUIRED` para toda identidad plural/`MERGING` válida;
- pausa de operadores con manifiestos conservados;
- pausa de housekeeping sin borrar coordinaciones recuperables.

Volver a una versión singular o apagar un único flag no es rollback seguro. No se desfinalizan
Membresías, no se borran assignments y no se implementa reversión.

## 11. Dependencias E3/IUX e IUX-06A

- C4 depende de C0–C3 integrados y UAT C3 aprobada.
- IUX-02 conserva sus gates propios; C4 no habilita su proyección ni cierra IUX/E3/E4.
- E3-09/E3-10 y sus operaciones/UAT productivas siguen pendientes, pero no obligan a habilitar torneos
  para un MVP de fusión sin torneos.

IUX-06A fue corregida en mantenimiento local independiente: la prueba dejó de depender de la ubicación
de `gridTemplateColumns` y ahora acredita el contrato vigente de IUX-06D —orden y autorización de
destinos, enlaces reales, semántica de pestañas, teclado, foco y panel asociado— sin modificar código
de aplicación. La focal queda `3/3` y la suite unitaria completa `539/539`. El mantenimiento se
versiona localmente en un commit separado y no constituye autorización de integración, publicación ni
habilitación productiva.

## 12. Decisiones y autorizaciones pendientes

No queda una decisión **funcional** pendiente para C4A: principal, Membresía sobreviviente, economía,
admisiones, capabilities, retención y ausencia de undo ya están adoptadas.

Decisiones operativas que pueden esperar hasta C4R:

1. proyecto/ambiente objetivo;
2. Cuentas canary, responsables, ventana y canal de incidentes;
3. mecanismo administrado concreto de secretos/cohorte e IAM;
4. política App Check y clientes anteriores;
5. umbrales finales de latencia/cuota a partir de baseline real;
6. scheduler/tablero definitivo;
7. autorización de integración/publicación del mantenimiento IUX-06A separado.

Requieren autorización posterior: implementar C4R; staging/commit/push; configurar secretos, cohortes,
IAM o App Check; índices/deploy; inspección/backup remoto; materialización/backfill/reproyección;
recovery/housekeeping remoto; habilitar sombra/canary/expansión o ejecutar rollback.
