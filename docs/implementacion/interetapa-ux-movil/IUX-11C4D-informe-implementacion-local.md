# IUX-11C4D — Informe de implementación local

Fecha de evidencia: 2026-12-11. Base: `bb054e330bc982e31ad48e5174df5badcdd75d49`.
Rama: `feat/iux-11c4d-observabilidad-housekeeping`.

Estado: cerrado técnicamente en local. Implementación/pruebas:
`eedfe7c896aefff44333c1e156d667d209e4d9b2`. C4D no configura alertas o scheduler y no habilita
producción. C4R, el proveedor/IAM remoto y toda ejecución sobre UAT o remoto continúan pendientes de
autorización separada.

## Contratos implementados

- `observability-inspect` inventaría operaciones, locks de dominio, leases de operador, coberturas,
  reproyecciones y previews. Clasifica esperado, warning e incidente y deduplica por código y
  dimensiones no sensibles.
- Los umbrales locales propuestos son warning a 5 minutos e incidente a 15 minutos sin progreso.
  Cardinalidad, presupuesto, divergencia, estado incompatible, lock ajeno y lease vencido tienen
  señales explícitas. La calibración de latencia, p95, cuota y volumen real pertenece a C4R.
- `housekeeping-inspect` y `housekeeping-dry-run` no escriben dominio. `housekeeping-apply` exige la
  misma guardia de operador de C4B, proyecto `demo-*`, Emulator loopback, manifest ligado y sellado,
  proyecto explícito, SHA, comando y página de 1..20.
- La limpieza es paginada, reanudable e idempotente. Cada invocación procesa como máximo 100 pasos;
  cada paso de purga elimina como máximo 20 documentos de una sola subcolección de una sola
  generación. No fuerza ni elimina locks de dominio.
- La adquisición y el commit de cada página revalidan estado, revisión, vencimiento y referencias
  en transacción; los borrados de esa página forman parte del mismo commit final. Un preview
  `PREPARED` con confirmación aparecida después de inspect se rechaza. Un preview `CONFIRMED` sólo
  purga el snapshot si existe exactamente una confirmación `COMMITTED` correlacionada.
- Una respuesta perdida se reanuda con el mismo `runId` y revisión del manifest. Otro manifest no
  puede apropiarse de la revisión ni modificar las elecciones o receipts.
- La auditoría mínima sólo conserva hashes de objetivo y operador, categoría, resultado, conteo y
  fecha. Rules niega lectura y escritura cliente. No se registran nombres, correos, tokens, preview
  completo, importes ni contenido económico.

## Retención aplicada y exclusiones deliberadas

| Categoría | Elegibilidad local | Acción C4D | Conservación |
| --- | --- | --- | --- |
| preview `PREPARED` | `expiresAt` vencido, sin confirmación | elimina generaciones paginadas y luego raíz | auditoría mínima |
| preview `CONFIRMED` | `previewPurgeAfter` presente y vencido; confirmación única `COMMITTED` correlacionada | elimina generaciones y marca `previewPurgedAt`; conserva raíz mínima | operación, evidence y receipts |
| preview activo, sin plazo o referenciado por recovery | no elegible | ninguna | íntegra |
| coordinación `MERGING`/`FAILED_RECOVERABLE`/no terminal | nunca elegible | ninguna | íntegra para recovery |
| coordinación terminal tras `purgeAfter` | se inspecciona, pero no se elimina | bloqueada con `REPROJECTION_COMPLETION_POLICY_UNDEFINED` | coordinación, confirmación y evidencia |
| identidades, assignments, Personas, Membresías, admisiones, capabilities y economía | fuera de alcance | ninguna | íntegra |

La coordinación terminal queda excluida porque el outbox de reproyección actual no acredita todavía
un estado terminal consumido. Eliminarla sólo por timestamp podría impedir recovery o perder la
correlación con proyecciones. Impacto aceptado: coordinaciones, confirmaciones y evidencia terminales
seguirán consumiendo almacenamiento después de `purgeAfter`; observabilidad las clasifica, pero el
operador devuelve `REPROJECTION_COMPLETION_POLICY_UNDEFINED` y escribe cero borrados. Tampoco hay plazo
aprobado para generaciones antiguas de C4C, leases o auditorías operativas; C4D no inventa esos plazos.

## Costos y boundedness

Los contadores son lecturas de documentos observadas por el código; la facturación mínima de queries
vacías debe verificarse en el ambiente objetivo.

- inventario de preview/cobertura: hasta `pageSize + 1`, máximo 21 documentos por página;
- operaciones: hasta 21 documentos de inventario, 20 leases y hasta 30 locks por cada una de las 20
  operaciones visibles; máximo lógico 641 lecturas. La dependencia de cardinalidad es explícita y más
  de 30 Personas genera incidente, no un barrido adicional;
- ciclo combinado de observabilidad: máximo lógico 683 lecturas por página si las tres fuentes están
  activas; una fuente terminada no se vuelve a recorrer;
- purga: máximo 47 documentos observados y 23 escrituras lógicas por paso con página 20; incluye la
  doble revalidación transaccional, selección acotada, borrados, checkpoint y auditoría. Es una cota
  de snapshots documentales del adaptador, no una garantía de facturación de queries vacías;
- inspect de coordinación terminal: tres lecturas y cero escrituras.

El fixture Emulator midió para apply `22` lecturas, `16` escrituras, `4` documentos técnicos
eliminados y `7` pasos acumulados; observabilidad midió `14` lecturas, `10` elementos y `1` página.
Estas mediciones exactas quedan además impresas por el focal C4D como diagnósticos TAP.
No son cotas garantizadas para datos productivos. Los reintentos agregan el costo de las páginas que
queden; nunca convierten una página parcial en `COMPLETE/READY` ni cambian cobertura C4C.

## Evidencia y límites

El focal cubre inspect/dry-run sin escrituras, expiración, preview activo, plazo ausente, paginación,
interrupción, repetición, respuesta perdida, referencia concurrente antes de adquirir y entre
adquisición/commit, operación confirmada, evidence, receipts y datos de dominio,
coordinación terminal excluida, proyecto incorrecto, autorización insuficiente, minimización y Rules.
Resultado local previo a integración: C4D `9/9`; C4C `9/9`; C4B `8/8`; C4A/C3 `6/6`; C2 `6/6`;
C1 `2/2`; C0 `2/2`, incluido apply sólo en demo efímero; IUX-11B `1/1`. Unitarias globales `538/539`:
el único fallo es la deuda histórica IUX-06A que todavía espera `gridTemplateColumns`. TypeScript,
lint baseline, sintaxis Functions `624/624` y build aprobaron. No se atribuye UAT humana a esta
evidencia automatizada.

Persisten como pendientes reales:

- infraestructura productiva para métricas, alertas, tablero, scheduler y medición p95/cuota;
- proveedor/IAM remoto de operador y ambiente objetivo;
- política/acuse terminal del outbox necesario para limpiar coordinaciones;
- plazos aprobados para categorías hoy excluidas;
- C4R, canary y habilitación productiva;
- deuda histórica IUX-06A, separada y no corregida por C4D.
