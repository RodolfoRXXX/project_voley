# IUX-11C4B — Procedimiento local de inventario y recovery

Este procedimiento es exclusivamente para un Emulator aislado. No autoriza seleccionar, inspeccionar o
modificar un proyecto remoto.

## 1. Precondiciones

1. Árbol y SHA/fingerprint conocidos.
2. Proyecto nuevo `demo-*`, distinto de UAT y de los demos humanos preservados.
3. Firestore Emulator en loopback.
4. Operador local incluido en la allowlist del proceso.
5. Directorio de manifests fuera del repositorio.

El valor `operator` del manifest es una etiqueta de trazabilidad, no una credencial. En Emulator la
autoridad real se comprueba contra la allowlist backend del proceso, además de host loopback, proyecto
efectivo y prefijo `demo-*`. Para remoto todavía faltan proveedor de identidad del operador, IAM y
autorización del entorno en C4R; este procedimiento no los suplanta.

Mientras C4B esté sin commit, puede usarse como `source-sha` el hash Git del diff sólo para la prueba
local. Una futura ejecución remota deberá usar el SHA exacto del artefacto desplegado.

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley
$c4bProject = 'demo-sportexa-iux11c4b-review'
$c4bOperator = 'operator-local-review'
$c4bRunRoot = Join-Path $env:TEMP 'sportexa-iux11c4b-review'
New-Item -ItemType Directory -Path $c4bRunRoot -Force | Out-Null
$c4bSourceSha = (git diff | git hash-object --stdin).Trim()
```

En una terminal exclusiva:

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley\volley-ranking-system
npx firebase-tools emulators:start --project $c4bProject --only firestore
```

En otra terminal:

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley\volley-ranking-system\functions
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
$env:GCLOUD_PROJECT = $c4bProject
$env:IUX11_C4B_EMULATOR_OPERATOR_IDS = $c4bOperator
```

Si el puerto efectivo del Emulator no es 8080, debe copiarse exactamente el puerto informado. No se
debe apuntar a un host no loopback.

## 2. Inventario paginado

```powershell
$inventoryManifest = Join-Path $c4bRunRoot 'inventory.json'
npm run iux-11c4b:operations -- inventory `
  --environment=emulator `
  --project=$c4bProject `
  --operator=$c4bOperator `
  --source-sha=$c4bSourceSha `
  --manifest=$inventoryManifest `
  --page-size=20 `
  --max-pages=1
```

Salida esperada: `pages`, `items`, `state`, `ageMs`, `revision`, progreso, resumen de locks y checkpoint.
Si `done` es `false`, repetir el mismo comando sin editar el manifest. `manifestHash` sella también cursor,
contadores y checkpoints; una edición debe fallar `MANIFEST_INCOMPATIBLE`. El hash detecta manipulación
accidental o no acompañada por el runner, pero no acredita autoridad. Cambiar proyecto, operador, SHA o
comando también debe fallar.

Detenerse si aparece:

- `classification: INCOMPATIBLE`;
- `locks.foreign > 0`;
- una antigüedad o estado no explicado;
- proyecto, SHA o manifest inesperados.

## 3. Inspección y materialización C0/B

Cada comando necesita su propio manifest. Los comandos `*-inspect` sólo leen dominio; los comandos
`*-apply` son los únicos que pueden escribir mediante los writers canónicos C0/B. Repetir exactamente
el mismo comando reanuda desde el cursor guardado.

```powershell
$identitiesInspect = Join-Path $c4bRunRoot 'identities-inspect.json'
npm run iux-11c4b:maintenance -- identities-inspect `
  --environment=emulator --project=$c4bProject --operator=$c4bOperator --source-sha=$c4bSourceSha `
  --manifest=$identitiesInspect --page-size=100 --max-pages=1

$candidatesInspect = Join-Path $c4bRunRoot 'candidates-inspect.json'
npm run iux-11c4b:maintenance -- candidates-inspect `
  --environment=emulator --project=$c4bProject --operator=$c4bOperator --source-sha=$c4bSourceSha `
  --manifest=$candidatesInspect --page-size=100 --max-pages=1
```

No avanzar a apply si inspect informa incompatibilidades. Estos comandos reutilizan exclusivamente los
contratos C0 (raíces/assignments) y B (candidaturas); no acreditan cobertura de recursos, no reproyectan
consumidores ni publican `READY`, que pertenecen a C4C. Una futura ejecución autorizada usaría
manifests nuevos y los comandos `identities-apply` / `candidates-apply`; C4B sólo los valida en Emulator
aislado. Una candidatura divergente se lista con hash y `CANDIDATE_DIVERGENCE`: no se sobrescribe ni se
repara. No editar el manifest, el cursor ni los documentos para eludir esa detención.

## 4. Inspección exacta

Copiar de forma explícita la `operationRef` elegida y usar otro manifest:

```powershell
$c4bOperation = '<operationRef exacta>'
$inspectManifest = Join-Path $c4bRunRoot 'inspect.json'
npm run iux-11c4b:operations -- inspect `
  --environment=emulator `
  --project=$c4bProject `
  --operator=$c4bOperator `
  --source-sha=$c4bSourceSha `
  --manifest=$inspectManifest `
  --operation=$c4bOperation
```

Guardar la `revision` exacta `seconds:nanoseconds`. No modificar locks ni documentos para hacer avanzar
la operación.

## 5. Dry-run

```powershell
$c4bRevision = '<revision exacta de inspect>'
$dryManifest = Join-Path $c4bRunRoot 'dry-run.json'
npm run iux-11c4b:operations -- dry-run `
  --environment=emulator `
  --project=$c4bProject `
  --operator=$c4bOperator `
  --source-sha=$c4bSourceSha `
  --manifest=$dryManifest `
  --operation=$c4bOperation `
  --expected-revision=$c4bRevision
```

Salida esperada: `mode: dry-run`, `writes: 0`, `choicesPreserved: true` y `RECOVERABLE` o
`NOOP_COMMITTED`. Un cambio concurrente debe producir `OPERATION_CHANGED`.

## 6. Recovery local autorizado

Sólo después de revisar inventario, inspect y dry-run:

```powershell
$recoveryManifest = Join-Path $c4bRunRoot 'recover.json'
npm run iux-11c4b:operations -- recover `
  --environment=emulator `
  --project=$c4bProject `
  --operator=$c4bOperator `
  --source-sha=$c4bSourceSha `
  --manifest=$recoveryManifest `
  --operation=$c4bOperation `
  --expected-revision=$c4bRevision
```

Resultados válidos:

- `COMMITTED`: el coordinador terminó o recuperó la misma operación;
- `OPERATOR_LEASE_ACTIVE`: otro operador legítimo está actuando; esperar, no borrar el lease;
- `OPERATION_CHANGED`: repetir inspect y dry-run; no reutilizar ciegamente la revisión;
- error de incompatibilidad: detenerse y preservar evidencia.

Si se pierde la respuesta, repetir exactamente el mismo comando y manifest. El mismo `runId` se
conserva; si la operación ya quedó `COMMITTED`, se consulta el resultado sin repetir efectos.

## 7. Validación posterior

1. Repetir `inspect` con un manifest nuevo.
2. Confirmar `COMMITTED`, locks de dominio liberados por el coordinador y revisión final.
3. Comprobar identidad principal/assignments, Membresías, admisiones, capabilities, historial y economía.
4. Verificar un único conjunto de receipts y una auditoría operacional mínima.
5. Conservar manifests y salidas sanitizadas como evidencia local; no versionar datos ni exportaciones.

## 8. Pruebas automatizadas

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley\volley-ranking-system\functions
$env:IUX_11C4B_FOCAL = '1'
npm run test:infra:emulators
Remove-Item Env:IUX_11C4B_FOCAL
```

Este focal escribe sólo en `demo-sportexa-iux11c4b` efímero. Las regresiones C0 pueden ejecutar su
`apply` interno únicamente en su propio demo efímero; no forma parte del operador C4B.

## 9. Bloqueo remoto deliberado

No existe todavía un comando remoto habilitado. Sin host Emulator loopback, el runner devuelve
`REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED` antes de inicializar Firebase. C4R deberá definir proyecto,
cuenta de servicio/IAM, responsables, ventana y autorización específica antes de reemplazar esa guarda.
