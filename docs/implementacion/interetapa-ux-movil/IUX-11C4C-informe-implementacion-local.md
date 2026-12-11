# IUX-11C4C — Informe de implementación local

**Fecha:** 11 de diciembre de 2026

**Estado:** cerrado técnicamente en local; sin operación remota ni habilitación productiva

**Base:** `dev/origin/dev@c673a4fb72bd3c63a131d90722bb5180857415b2`

**Rama:** `feat/iux-11c4c-cobertura-reproyeccion`

**Implementación y pruebas:** `f7425f417b94e8bf5a44e8f32a94c9ba5a34b31c`

## 1. Alcance implementado

C4C agrega un único operador de recursos al runner operacional de C4B. `resources-inspect`,
`resources-dry-run` y `resources-apply` exigen proyecto, operador, SHA, Cuenta, tipo, manifest y tamaño
de página explícitos. El runner continúa denegado fuera de Emulator; no agrega callable, endpoint
administrativo, proveedor remoto ni permiso cliente.

La fuente canónica recorre la identidad efectiva completa y las raíces originales. Calcula un digest
de revisión sobre `identityRevision`, recurso, Persona y orden. La proyección v2 separa generaciones,
liga cada entrada a Cuenta, tipo, revisión y generación, y publica `READY` sólo después de:

1. recorrer la última página;
2. releer la fuente y comprobar el mismo digest y conteo;
3. acreditar en Firestore que la generación contiene exactamente el conteo esperado;
4. confirmar por CAS que cobertura, revisión, generación y digest siguen vigentes.

Durante `REPROJECTING` el reader devuelve cobertura `UNKNOWN` y ningún item. Se eligió la
indisponibilidad explícita prevista por el contrato: una generación anterior no se presenta como
vacío ni como cobertura vigente. Las entradas anteriores quedan aisladas por `generationId`; su
limpieza pertenece a C4D.

Un retry de la misma página devuelve el checkpoint ya persistido y cero escrituras. No avanza a la
página siguiente hasta que el operador reanuda con ese offset. Dos operadores con la misma intención
convergen; una intención distinta necesita la revisión exacta y no puede reemplazar silenciosamente
una generación activa. Divergencias y cambios concurrentes detienen la operación sin reparación.
Un manifiesto terminado también vuelve a contrastarse con la fuente: si quedó obsoleto no devuelve
el resultado anterior como cobertura vigente.

## 2. Matriz de cobertura

| Tipo | Fuentes canónicas | Inclusión | Consumidores preservados |
| --- | --- | --- | --- |
| `MEMBERSHIP` | `memberships` | todas las Membresías de todas las Personas asignadas | Mis grupos e historial; los estados se siguen releyendo desde la raíz |
| `ADMISSION` | `groupJoinRequests`, `groupInvitations` | todas; IDs con prefijo de clase para evitar colisiones | Solicitudes e Invitaciones |
| `CAPABILITY` | `groupCapabilityGrants` | grants `ACTIVE`; la validez contextual continúa a cargo del capability canónico | Tesorería, registro directo y revisión económica; no concede permisos |
| `ECONOMY` / alias interno `PAYMENT` | `payments` | todos los registros económicos ligados a las Personas | obligaciones/pagos e historia económica; importes no se copian a la proyección |

Las entradas contienen únicamente IDs técnicos (`resourceId`, `personId`), clave de orden, Cuenta,
tipo, revisión y generación. No copian nombres, correos, importes, saldos ni snapshots económicos.
La raíz original sigue siendo autoridad antes de autorizar o escribir.

Los readers efectivos C4A continúan usando las fuentes canónicas 1..N y conservan sus respuestas y
restricciones self. C4C no conmuta autorización, no reemplaza permisos y no habilita pluralidad: sólo
vuelve verificable y reconstruible la cobertura privada que C1 dejó en sombra.

## 3. Persistencia, índices y compatibilidad

- `accountIdentityResourceCoverage` v2 conserva `sourceRevision`, `sourceCount`,
  `coverageRevision`, generación activa/anterior, offset y conteo proyectado.
- `accountIdentityResourceEntries` v2 usa ID derivado de Cuenta, tipo, generación y recurso. Una
  eliminación canónica desaparece al publicar la generación siguiente sin borrar historia de dominio.
- El reader acepta marcadores/entradas v1 y cursores v1 mientras la cobertura siga en v1. Los cursores
  v2 quedan ligados además a generación, por lo que una reconstrucción invalida un cursor anterior.
- Se conserva el índice v1 y se declara localmente el índice v2
  `accountId, resourceType, generationId, identityRevision, sortKey, __name__`.
- El runner comprueba la declaración local antes de operar y reporta `DECLARED_LOCAL_ONLY`. Emulator
  no acredita construcción ni estado `READY` de un índice remoto; eso pertenece a C4R.
- Rules ya niegan acceso cliente directo a cobertura y entries; no se abrió ninguna regla nueva.

## 4. Concurrencia, recuperación y límites

- `inspect` y `dry-run` hacen cero escrituras de dominio. Sí crean/actualizan el manifest local fuera
  del repositorio, que es checkpoint operacional y no auditoría de dominio.
- `apply` escribe sólo la cobertura y las entradas de su Cuenta/tipo/generación.
- Cada manifest queda sellado y ligado a ambiente, proyecto, operador, SHA, comando, Cuenta, tipo y
  página. El sello detecta alteración, pero la autoridad se vuelve a acreditar por backend en cada
  intento; la etiqueta de operador no autoriza.
- La identidad admite el límite técnico vigente de C4A, hasta 30 Personas. Cada intento admite como
  máximo 5.000 recursos y 5.000 lecturas documentales canónicas globales entre todas las raíces del
  tipo. El lookahead que prueba que existe un documento adicional detiene el intento; no lo incorpora,
  no trunca la cobertura ni afirma vacío.
- La página de proyección tiene máximo 20. La fuente canónica se lee en páginas físicas de hasta 100
  y se vuelve a acreditar en cada intento; esto privilegia detección de cambios sobre costo.
- Un cambio de recurso, permission grant o revisión de identidad entre páginas cambia el digest y
  obliga a inspeccionar una generación nueva. No se edita ni repara la fuente.
- La acreditación de destino consulta como máximo `sourceCount + 1` entradas de la generación. Esa
  lectura adicional detecta excedentes sin esconder un barrido ilimitado; cualquier diferencia impide
  `READY`.
- Las generaciones históricas no se purgan en C4C. Observabilidad, cuotas remotas, retención y
  housekeeping son C4D/C4R.

## 5. Costos medidos

Medición lógica del focal Emulator para una identidad plural de tres Personas y 21 Membresías:

| Intento | Fuente serializada | Página | Lecturas lógicas | Escrituras lógicas |
| --- | ---: | ---: | ---: | ---: |
| primera página 20 | 2.332 bytes | 2.221 bytes | 47 | 22 |
| última página 1 + validación final | 2.332 bytes | 112 bytes | 76 | 3 |
| recuperación después de rechazar un destino excedente | 2.332 bytes | 2 bytes | 75 | 2 |

El total secuencial de los dos intentos fue 123 lecturas y 25 escrituras lógicas, sin contar el
`inspect` previo del runner. La última página incluye segunda lectura completa de fuente y acreditación
del conteo destino. Un retry de respuesta perdida de la misma página produce cero escrituras, aunque
vuelve a leer la fuente para rechazar cambios.

Estas cifras son evidencia del fixture, no cotas de facturación o latencia. El costo crece con:

- páginas de assignments de la identidad;
- recursos de cada colección canónica, incluido el lookahead cada 100;
- una lectura completa de fuente por intento y otra adicional antes de completar;
- conteo completo de la generación al publicar `READY`;
- reintentos y generaciones descartadas.

Con 5.000 recursos pueden existir hasta 250 páginas de proyección. Cada página vuelve a acreditar la
fuente completa, con techo de 5.000 lecturas documentales canónicas; la validación final repite esa
acreditación y consulta como máximo `sourceCount + 1` entradas destino. Por lo tanto no queda un query
ni un loop sin cota dentro de una ejecución, aunque el máximo sigue siendo costoso y no constituye un
presupuesto productivo aceptado. C4R debe medir cardinalidades, latencia, cuota y costo reales antes de
autorizar una cohorte.

## 6. Evidencia local disponible

- Unitarias focales C4C: **3/3**.
- Emulator C4C ampliado: **9/9** (ocho subcasos más suite), proyecto efímero
  `demo-sportexa-iux11c4c`.
- Cubre 0/1/20/21, duplicados, identidad singular/plural y tres Personas, alta/baja entre páginas,
  cambio de capability, cambio de `identityRevision`, aislamiento, cobertura desconocida, concurrencia,
  respuesta perdida, interrupción/reanudación, manifest manipulado, proyecto ajeno y repetición.
- Suite unitaria global: **535/536**. El único fallo es la deuda histórica IUX-06A
  `iux06aPresentation.test.js:41` (`gridTemplateColumns`); no se atribuye a C4C y la suite completa no
  se declara aprobada.
- Regresiones Emulator aisladas: C4B **8/8**, C4A/C3 **6/6**, C2 **6/6**, C1 **2/2**, C0 **2/2** y
  B **1/1**. El `apply` interno de C0 se ejecutó sólo dentro de su proyecto demo efímero.
- TypeScript: aprobado (`tsc --noEmit --incremental false`).
- Lint baseline: aprobado sin deuda nueva; conserva **30 errores y 8 warnings conocidos** y registra
  **12 hallazgos resueltos** respecto del baseline.
- Sintaxis Functions: **619/619** archivos JavaScript.
- Build Next.js: aprobado, incluidas **24/24** páginas estáticas.
- `git diff --check`: aprobado.

La medición de recuperación registró `reads: 26`, `writes: 0` al repetir una primera página ya
confirmada. El focal de cierre registró `reads: 47`, `writes: 22` para la primera página fresca y,
después de rechazar deliberadamente una entrada destino excedente, `reads: 75`, `writes: 2` para
recuperar y publicar la misma generación. Esto acredita la
distinción entre recuperar un checkpoint y avanzar explícitamente; no reemplaza las cifras del intento
inicial fresco de la tabla de costos. La evidencia es automatizada local y no constituye UAT humana,
validación remota ni preparación productiva.

## 7. Archivos y pendientes reales

Implementación: fuente canónica, servicio de reproyección, proyector/reader evolucionados, runner
integrado C4B, índice local y pruebas unitarias/Emulator. Procedimiento reproducible:
`IUX-11C4C-procedimiento-cobertura-reproyeccion.md`.

Permanecen pendientes C4D, C4R, proveedor/IAM remoto, construcción/validación remota de índices,
materialización o reproyección de datos reales, medición productiva, observabilidad, housekeeping,
canary y habilitación. C4C no implementa reversión de fusiones ni corrige IUX-06A. No hubo escrituras
sobre UAT/remoto, deploy, configuración, secretos, backfill ni operación sobre demos preservados.
