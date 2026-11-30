# IUX-11C1 — Informe de implementación local

**Fecha de cierre local:** 30 de noviembre de 2026
**Estado:** implementación, revisión y validación local completas; versionada en `4983f82bb6fefc6d88bb63ee9a744a75112d2bf0`
**Naturaleza:** adaptación interna de consultas y autorizaciones en modo sombra; sin fusión entregada

## 1. Base y alcance

- Repositorio: `C:\Users\Rodolfo\Documents\projectoVoley`.
- Base verificada mediante `fetch`: `dev`, `origin/dev` y `FETCH_HEAD` en
  `31199b9bf824450fc76120c1e7e41c517ace9168`, con IUX-11C0 integrado y divergencia `0/0`.
- Rama: `feat/iux-11c1-consultas-identidad`, creada desde esa base.
- No hubo avance remoto posterior al iniciar C1.
- Se preservaron los documentos aprobados, `visuals/`, configuración local, emuladores y datos UAT.

C1 agrega un puerto interno de identidad para principal, pertenencia SUBJECT, resolución inversa y
assignments paginados. Los consumidores adaptados calculan en sombra la decisión 1..N, pero siguen
devolviendo y aplicando la decisión legacy basada en `users.personaId`. No se habilita pluralidad para
usuarios ni se cambia la autoridad pública antes del gate documentado.

La revisión de cierre detectó y corrigió dos defectos antes de versionar: algunos consumidores usaban
el estado sombra como gate efectivo y el comparador podía perder la decisión legacy ante una identidad
incompatible. La implementación final conserva la decisión legacy aun cuando la evaluación candidata
sea `INCOMPATIBLE`, absorbe fallos del observer/lectura sombra en los consumidores y registra la
divergencia sin cambiar respuesta, permiso ni escritura vigente.

## 2. Contratos implementados

### 2.1 Autorización y resolución de identidad

`identitySubjectAuthorization` admite `LEGACY_SINGLE`, `MIRRORED_SINGLE`, `READY` y `MERGING`:

- `getPrincipalPerson` conserva como principal efectivo el `users.personaId` vigente;
- `compareSubject` devuelve la decisión legacy efectiva y la decisión candidata de identidad;
- `assertPersonInIdentity` queda disponible para el gate posterior, sin ser autoridad pública en C1;
- `resolveAccountForPerson` y su comparación sombra usan assignment y fallback legacy de sólo lectura;
- `listAssignedPersons` pagina hasta 20 assignments con `limit(21)`, deduplica por Persona y liga el
  cursor a `accountId + identityRevision + personId`;
- `PENDING_MERGE` sólo cuenta como propio dentro de una identidad `MERGING` válida;
- inconsistencias, cursor stale o cobertura incompleta fallan cerradas y nunca se interpretan como
  ausencia acreditada.

La API no escribe. En singular legacy o `MIRRORED_SINGLE` mantiene equivalencia exacta con C0. En
pluralidad sintética permite observar las diferencias que C2/C3 deberán resolver sin conceder todavía
acceso adicional.

### 2.2 Lectura agregada en sombra

`identityResourceShadowReader` consulta la proyección backend-only
`accountIdentityResourceEntries`, acotada por Cuenta, tipo de recurso y `identityRevision`. La página
máxima es 20 y la consulta usa `limit(21)` para acreditar continuación. Deduplica por `resourceId` y
liga el cursor a Cuenta, tipo de recurso, revisión, `sortKey`, documento y cantidad ya observada. Una
revisión nueva invalida el cursor.

La cobertura se acredita mediante `accountIdentityResourceCoverage`: sólo `READY`, con la misma
revisión y un `projectedCount` consistente al terminar el recorrido, permite afirmar ausencia. Un
marcador faltante, `REPROJECTING`, una revisión distinta o un conteo incompleto devuelve cobertura
`UNKNOWN/REPROJECTING`; no cae al fan-out sin límite ni produce falsos negativos.

Ambas colecciones quedan bajo `deny-all` cliente en Rules. Se declaró el índice compuesto local que
requiere la consulta (`accountId`, `resourceType`, `identityRevision`, `sortKey`, `__name__`), pero no
se lo construyó en ningún entorno remoto. El reader es interno y no reemplaza la autoridad pública en
C1. La población/reproyección y sus writers pertenecen a C2; construcción remota, activación y rollout
conservan el gate operativo C4.

### 2.3 Diagnóstico sombra

Los eventos `IUX11C1_SHADOW_V1` e `IUX11C1_RESOURCE_SHADOW_V1` contienen únicamente contrato,
operación, equivalencia/decisiones, estado y revisión de identidad, cobertura, conteos y lecturas. No
incluyen IDs de Cuenta/Persona/recurso, nombres, correos, importes, saldos ni otra información
económica. Una falla del observer se absorbe y no altera respuesta, permiso ni transacción.

## 3. Matriz de consumidores adaptados

| Familia | Consumidor adaptado | Comparación C1 | Autoridad efectiva durante C1 |
| --- | --- | --- | --- |
| Identidad | puerto SUBJECT, principal, reverse lookup y assignments | Singular/plural, revisión, cobertura y cursor | `users.personaId` |
| Persona propia | integrante activo e historia de Membresías | Persona solicitada frente a identidad completa | principal legacy |
| Admisiones | Solicitudes propias e Invitaciones propias/directorio | sujeto y destinatario potencial 1..N | principal legacy |
| Membresías | salida propia y finalización administrativa | actuación propia y conflicto self sobre target | igualdad legacy |
| Obligaciones/Pagos | listados propios, historia y detalle | sujeto económico frente a identidad completa | principal legacy |
| Avisos de pago | reportar, consultar, aplicaciones y audiencia de revisión | sujeto/target y prevención de autoaprobación | principal legacy y grants vigentes |
| Recibos administrativos | registración sobre tercero | conflicto self considerando la identidad candidata | principal legacy y grants vigentes |
| Capabilities | treasury/review/direct-payment consumers | reverse lookup y self-conflict en sombra | grants existentes; sin transferencia |

Se conservan referencias originales, Personas, Membresías, snapshots, pagos, saldos, aplicaciones e
historia. Ningún documento económico se reescribe o reasigna.

## 4. Equivalencia, cobertura y costos medidos

Los fixtures sintéticos cubren Cuenta legacy, `MIRRORED_SINGLE`, identidad `READY` plural, identidad
`MERGING` con `PENDING_MERGE`, Persona ajena, duplicados, cursor stale y 21 assignments. También
cubren una proyección de 25 recursos deduplicados y paginados `20 + 5`, marcador faltante,
`REPROJECTING`, revisión stale, diagnóstico sanitizado y denegación REST directa de ambas colecciones.

- principal/subject singular: hasta 3 lecturas;
- capability efectivo con comparación sombra: 1 lectura legacy más hasta 3 lecturas candidatas, sin
  cambiar el resultado público; si falla la sombra, prevalece la decisión legacy;
- página máxima de assignments: techo contractual 22 lecturas (`identidad + 21 documentos`);
- identidad de 21 Personas: primera página 20 y continuación 1, sin omisiones;
- lectura sombra de 25 recursos: techo de 25 lecturas en la primera página
  (`3` para principal/identidad, `1` de cobertura y `21` entradas) y 9 en la continuación
  (`3 + 1 + 5`), con páginas `20 + 5`;
- `reportOwnPaymentDelivery` para 20 líneas: 29 lecturas y 5 escrituras; C1 suma 3 lecturas de
  validación de principal/identidad respecto del presupuesto anterior de 26, sin sumar escrituras;
- ausencia sólo se informa con cobertura `READY`, revisión coincidente y conteo completo;
  marcador faltante, reproyección o proyección parcial producen `coverage=UNKNOWN/REPROJECTING`;
- timestamps de usuarios, identidades, assignments y recursos permanecen invariantes tras lectores.

Estos conteos son evidencia lógica de Emulator, no facturación, latencia ni presupuesto productivo
aprobado. Identidades mayores se recorren por páginas y no se adopta un máximo funcional de Personas.

## 5. Criterios de aceptación C1

| # | Resultado | Evidencia |
| --- | --- | --- |
| 1 | Cumplido | Legacy y `MIRRORED_SINGLE` producen decisión equivalente y no escriben. |
| 2 | Cumplido | `READY` considera todas las Personas asignadas en la decisión candidata SUBJECT. |
| 3 | Cumplido | `PENDING_MERGE` sólo es propio en `MERGING`; shapes divergentes fallan cerrados. |
| 4 | Cumplido | Principal y Membresía/recurso sobreviviente continúan conceptos separados; C1 no elige ninguno. |
| 5 | Cumplido | Assignments y recursos paginan, deduplican y ligan cursor a `identityRevision`. |
| 6 | Cumplido | No se afirma ausencia con cobertura incompleta o stale. |
| 7 | Cumplido | Economía, admisiones e historia conservan referencias, saldos y snapshots originales. |
| 8 | Cumplido | Self-conflict y autoaprobación calculan también la identidad candidata, sin transferir grants. |
| 9 | Cumplido | Modo sombra no cambia DTO, respuesta, autorización efectiva ni escrituras vigentes. |
| 10 | Cumplido | Diagnósticos sanitizados; observer fallido no altera conducta; no hay PII ni importes. |

## 6. Archivos

Nuevos:

- `volley-ranking-system/functions/src/accountIdentities/application/identitySubjectAuthorization.js`;
- `volley-ranking-system/functions/src/accountIdentities/application/identityResourceShadowReader.js`;
- `volley-ranking-system/functions/test/emulator/identitySubjectAuthorizationIux11c1.test.js`;
- este informe.

Modificados:

- `volley-ranking-system/firestore.rules` y `volley-ranking-system/firestore.indexes.json`;
- capabilities de Persona propia, Solicitudes e identidad de Cuenta;
- stores de Invitaciones, Membresías, Pagos, Avisos de pago y Recibos administrativos;
- audiencia de revisión de avisos;
- runner Emulator y presupuesto focal E3-03.

Rules agregan `deny-all` explícito para `accountIdentityResourceEntries` y
`accountIdentityResourceCoverage`. El índice compuesto sólo se declara en el repositorio para la
consulta del Emulator; no fue construido, aplicado ni configurado remotamente.

## 7. Validaciones

- Focal IUX-11C1: **2/2** en Emulator sintético aislado.
- El focal incluye identidad divergente: el evento registra `legacy=ALLOW`, `identity=DENY` y
  `equivalent=false`, mientras el capability público conserva la Persona legacy y no escribe.
- Regresión focal E3-03: **11/11**. El presupuesto anterior detectó correctamente el incremento
  `26 → 29`; tras actualizar la aserción pasaron autorización, concurrencia, recovery, Rules y
  contratos públicos sin cambios de escritura.
- Unitarias: **506/507**; el único fallo es el baseline histórico IUX-06A
  (`iux06aPresentation.test.js` espera `/gridTemplateColumns/`) y no fue corregido ni atribuido a C1.
- Sintaxis Functions: **580/580**.
- TypeScript: aprobado.
- Lint baseline: aprobado, con **30 errores conocidos y 8 warnings**, 12 errores por debajo del techo;
  no introduce deuda C1.
- Suite Emulator aislada completa: **9/9 lotes, 343/343 pruebas**, proceso global código 0, incluidas
  regresiones C0, IUX-11B, Rules de las proyecciones y módulos afectados.
- Build Next.js: aprobado, **24/24 páginas estáticas generadas** y rutas dinámicas compiladas.
- `git diff --check`: aprobado.

Todas las pruebas usan el proyecto demo `demo-sportexa-e0-02` y fuentes efímeras bajo Temp. No se
usaron emuladores persistentes ni datos UAT.

## 8. Límites y pendientes reales

C1 queda como preparación interna. No entrega identidad plural a usuarios, cambio de principal,
fusión, preview, confirmación, coordinador, UI ni consumo de `RECOGNIZED_PENDING_MERGE`. Tampoco
materializa ni puebla proyecciones, ejecuta apply/backfill, construye índices remotos, habilita flags,
despliega o cambia configuración remota.

Los pendientes reales son los writers de población/reproyección de C2, C3, el gate que cambiará la
autoridad pública y C4 para construir/aplicar remotamente el índice y operar el rollout. También queda
la evaluación de costos y latencia con cardinalidades productivas y toda operación
UAT/remota/productiva, que requiere autorización separada. La deuda visual IUX-06A permanece
documentada y ajena a C1.

Con esta evidencia, C1 queda **cerrado técnicamente en local dentro del alcance autorizado** y
versionado en el commit indicado. No acredita que la fusión esté entregada, no habilita identidad
plural para usuarios y no autoriza implementar u operar C2–C4.
