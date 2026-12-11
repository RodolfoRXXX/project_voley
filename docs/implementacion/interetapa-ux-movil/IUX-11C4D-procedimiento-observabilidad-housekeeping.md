# IUX-11C4D — Procedimiento local de observabilidad y housekeeping

Este procedimiento sólo es válido contra un Firestore Emulator efímero, aislado y con proyecto
`demo-*`. No autoriza UAT, demos humanos preservados, proyectos remotos, scheduler ni limpieza real.

## 1. Precondiciones

1. Rama, diff y SHA/fingerprint conocidos.
2. Proyecto nuevo `demo-*`, explícito; Firestore Emulator en loopback y puerto efectivo comprobado.
3. Operador incluido en `IUX11_C4B_EMULATOR_OPERATOR_IDS` del proceso.
4. Manifests en un directorio temporal fuera del repositorio, separados por comando.
5. Fixtures sintéticos con operaciones, locks, cobertura y previews identificables sin PII.
6. Checkpoint/export del fixture si la prueba debe conservarse.

La etiqueta del operador o el manifest no acreditan autoridad. En local se comprueban proyecto
`demo-*`, Emulator loopback y allowlist backend C4B. El proveedor/IAM remoto falta y pertenece a C4R.

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley
$c4dProject = 'demo-sportexa-iux11c4d-review'
$c4dOperator = 'operator-local-review'
$c4dRunRoot = Join-Path $env:TEMP 'sportexa-iux11c4d-review'
New-Item -ItemType Directory -Path $c4dRunRoot -Force | Out-Null
$c4dSourceSha = (git diff | git hash-object --stdin).Trim()
```

Para una versión ya versionada debe usarse el SHA del artefacto, no el hash transitorio del diff.
Arrancar un Emulator dedicado, copiar su puerto y configurar `FIRESTORE_EMULATOR_HOST`,
`GCLOUD_PROJECT` e `IUX11_C4B_EMULATOR_OPERATOR_IDS` en la terminal del operador.

## 2. Observabilidad sin escrituras

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley\volley-ranking-system\functions
$observe = Join-Path $c4dRunRoot 'observability.json'
npm run iux-11c4b:maintenance -- observability-inspect `
  --environment=emulator --project=$c4dProject --operator=$c4dOperator `
  --source-sha=$c4dSourceSha --manifest=$observe --page-size=20 --max-pages=1
```

Repetir el mismo comando/manifest mientras `done` sea `false`. Revisar `signals`, `bySeverity`,
`reads`, `inspected` y cursores. Esperables no son incidentes. Detenerse ante incompatibilidad,
lock ajeno, cardinalidad/presupuesto excedido, reproyección detenida, recovery sin progreso o PII.
El comando sólo escribe el manifest local sellado.

## 3. Inspect y dry-run de retención

```powershell
$inspect = Join-Path $c4dRunRoot 'housekeeping-inspect.json'
npm run iux-11c4b:maintenance -- housekeeping-inspect `
  --environment=emulator --project=$c4dProject --operator=$c4dOperator `
  --source-sha=$c4dSourceSha --manifest=$inspect --page-size=20 --max-pages=1

$dry = Join-Path $c4dRunRoot 'housekeeping-dry.json'
npm run iux-11c4b:maintenance -- housekeeping-dry-run `
  --environment=emulator --project=$c4dProject --operator=$c4dOperator `
  --source-sha=$c4dSourceSha --manifest=$dry --page-size=20 --max-pages=1
```

Ambos deben informar `writes: 0`. `eligible` sólo incluye previews expirados o confirmados cuyo
plazo explícito venció. Una coordinación terminal no queda habilitada por estos comandos.

## 4. Apply local paginado

Sólo sobre fixtures sintéticos y después de revisar el dry-run:

```powershell
$apply = Join-Path $c4dRunRoot 'housekeeping-apply.json'
npm run iux-11c4b:maintenance -- housekeeping-apply `
  --environment=emulator --project=$c4dProject --operator=$c4dOperator `
  --source-sha=$c4dSourceSha --manifest=$apply --page-size=20 --max-pages=1
```

Si `done` es `false`, repetir exactamente el mismo comando y manifest. No editar `runId`, revisión,
cursor, binding o target. Tras una respuesta perdida se reenvía la misma invocación; el checkpoint
correlacionado recupera el progreso. Un manifest distinto o manipulado debe fallar cerrado.

Avanzar sólo si cada target fue revalidado, los previews activos/referenciados permanecen, la
coordinación/evidence/receipts siguen presentes y la auditoría no contiene datos sensibles. Detenerse
ante referencia nueva, operación recuperable, estado/revisión cambiada, proyecto inesperado, lock
ajeno, evidencia ausente o categoría sin plazo aprobado. Nunca borrar locks o documentos manualmente.

El operador no elimina coordinaciones terminales. Aunque `purgeAfter` esté vencido, mientras el outbox
de reproyección no tenga un acuse terminal canónico, inspect devuelve
`REPROJECTION_COMPLETION_POLICY_UNDEFINED` y apply no selecciona ese recurso. El costo operativo es
retención de coordinación, confirmación y evidencia por tiempo no acotado; debe medirse en C4R. No se
debe compensar con borrado manual, TTL ni una inferencia basada sólo en timestamps.

## 5. Rollback y recuperación

No existe reversión de fusiones. Si falla housekeeping:

- detener nuevas invocaciones conservando el manifest;
- no borrar el checkpoint ni alterar el target;
- inspeccionar la revisión y referencias actuales;
- reanudar con el mismo manifest si la invariantes siguen válidas;
- si hay divergencia, detener y clasificar; no reparar automáticamente.

Los documentos ya eliminados son exclusivamente snapshots elegibles; la evidencia mínima,
coordinación y dominio se conservan. Apagar una futura automatización no debe interrumpir recovery ni
el acceso a identidades consolidadas.

## 6. Criterio local y pendientes remotos

La validación local exige focal C4D, regresiones afectadas C0–C4C/B, unitarias, Emulator aislado,
TypeScript, lint baseline, sintaxis Functions, build y `git diff --check`. IUX-06A se informa como
deuda histórica y no se oculta.

Antes de C4R todavía se requieren ambiente objetivo, IAM, índices remotos listos, baseline real,
cuotas, umbrales calibrados, canal de alertas, responsable/ventana, checkpoint y autorización expresa
para cualquier operación remota. Pasar Emulator no acredita ninguno de esos puntos.
