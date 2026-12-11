# IUX-11C4C — Procedimiento local de cobertura y reproyección

Este procedimiento sólo puede ejecutarse contra un Firestore Emulator aislado con proyecto `demo-*`.
No autoriza UAT, demos humanos preservados ni proyectos remotos.

## 1. Precondiciones

1. Árbol y SHA/fingerprint conocidos.
2. Proyecto nuevo `demo-*`, explícito y distinto de cualquier UAT/demo preservado.
3. Firestore Emulator en loopback y puerto efectivo copiado sin asumir `8080`.
4. Operador incluido en `IUX11_C4B_EMULATOR_OPERATOR_IDS` del proceso backend.
5. Cuenta y tipo (`MEMBERSHIP`, `ADMISSION`, `CAPABILITY` o `ECONOMY`) explícitos.
6. Manifests en un directorio temporal fuera del repositorio, uno por comando/Cuenta/tipo.
7. Fuentes canónicas e identidad compatibles; no se acepta un fallback singular para una identidad
   plural divergente.

La etiqueta del operador y el sello del manifest no acreditan autoridad. La autoridad local real es
la guardia C4B: Emulator loopback, proyecto `demo-*` efectivo y allowlist backend. El proveedor/IAM
remoto sigue ausente y pertenece a C4R.

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley
$c4cProject = 'demo-sportexa-iux11c4c-review'
$c4cOperator = 'operator-local-review'
$c4cAccount = 'synthetic-account-id'
$c4cResource = 'MEMBERSHIP'
$c4cRunRoot = Join-Path $env:TEMP 'sportexa-iux11c4c-review'
New-Item -ItemType Directory -Path $c4cRunRoot -Force | Out-Null
$c4cSourceSha = (git diff | git hash-object --stdin).Trim()
```

Después de versionar, `source-sha` debe ser el SHA exacto del artefacto. El hash de diff sólo sirve
para una revisión local todavía no versionada.

Iniciar un Emulator exclusivo y anotar el puerto informado:

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley\volley-ranking-system
npx firebase-tools emulators:start --project $c4cProject --only firestore
```

En otra terminal:

```powershell
Set-Location C:\Users\Rodolfo\Documents\projectoVoley\volley-ranking-system\functions
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:PUERTO_EFECTIVO'
$env:GCLOUD_PROJECT = $c4cProject
$env:IUX11_C4B_EMULATOR_OPERATOR_IDS = $c4cOperator
```

## 2. Inspección sin escrituras de dominio

```powershell
$c4cInspectManifest = Join-Path $c4cRunRoot 'membership-inspect.json'
npm run iux-11c4b:maintenance -- resources-inspect `
  --environment=emulator `
  --project=$c4cProject `
  --operator=$c4cOperator `
  --source-sha=$c4cSourceSha `
  --manifest=$c4cInspectManifest `
  --account=$c4cAccount `
  --resource-type=$c4cResource `
  --page-size=20 `
  --max-pages=1
```

Salida esperada: `sourceRevision`, `sourceCount`, `sourceBytes`, `identityRevision`, estado/generación
vigentes, `coverageRevision`, lecturas y `outcome`. `READY_CURRENT` acredita equivalencia puntual;
`REPROJECTION_REQUIRED` no autoriza apply por sí solo. El comando escribe sólo el manifest local.

Detenerse ante identidad incompatible, cobertura desconocida de assignments, cardinalidad mayor al
límite, proyecto/cuenta/tipo inesperado, índice local ausente o divergencia que no pueda explicarse.

Cada intento está acotado a 30 Personas, 5.000 recursos y 5.000 lecturas documentales canónicas entre
las raíces del tipo. Superar el presupuesto, incluso mediante documentos excluidos como grants no
activos, detiene el comando. No se pagina internamente más allá de esa cota ni se interpreta el corte
como cobertura completa.

## 3. Dry-run separado

```powershell
$c4cDryManifest = Join-Path $c4cRunRoot 'membership-dry-run.json'
npm run iux-11c4b:maintenance -- resources-dry-run `
  --environment=emulator `
  --project=$c4cProject `
  --operator=$c4cOperator `
  --source-sha=$c4cSourceSha `
  --manifest=$c4cDryManifest `
  --account=$c4cAccount `
  --resource-type=$c4cResource `
  --page-size=20 `
  --max-pages=1
```

Debe informar `writes: 0`. No crea cobertura, entries, lease ni auditoría de dominio. El manifest
local queda sellado como evidencia operacional; no debe versionarse.

## 4. Apply paginado y reanudable

Sólo para fixtures sintéticos del Emulator autorizado:

```powershell
$c4cApplyManifest = Join-Path $c4cRunRoot 'membership-apply.json'
npm run iux-11c4b:maintenance -- resources-apply `
  --environment=emulator `
  --project=$c4cProject `
  --operator=$c4cOperator `
  --source-sha=$c4cSourceSha `
  --manifest=$c4cApplyManifest `
  --account=$c4cAccount `
  --resource-type=$c4cResource `
  --page-size=20 `
  --max-pages=1
```

Si `done` es `false`, repetir exactamente el mismo comando y manifest. No editar offset,
generación, digest, revisiones ni conteos. Un retry tras respuesta perdida recupera el checkpoint con
cero escrituras para esa página; la siguiente invocación continúa desde el offset persistido.

Al finalizar deben cumplirse simultáneamente:

- `done: true` y cobertura `READY`;
- `offset == sourceCount`;
- mismo `sourceRevision` e `identityRevision` del manifest;
- conteo destino exacto para la generación;
- reader con páginas completas y sin recursos de otra Cuenta;
- segunda ejecución sin aumento de `writes`.

La acreditación final vuelve a leer la fuente con la misma cota y consulta a lo sumo
`sourceCount + 1` entradas destino. El elemento adicional sólo detecta un excedente y obliga a
detenerse; evita un conteo/barrido ilimitado dentro de una única ejecución.

Un cambio concurrente produce `SOURCE_OR_COVERAGE_CHANGED`. No editar el manifest ni forzar la
generación: volver a `inspect`, comprender el cambio y usar un manifest nuevo. Nunca borrar locks,
coverage o entries para eludir la revisión.

## 5. Índices y criterios de detención

El runner exige la declaración local del índice v2 de `accountIdentityResourceEntries`. Eso sólo
acredita que `firestore.indexes.json` contiene la consulta. Emulator no demuestra que un índice remoto
esté construido o `READY`.

Antes de cualquier autorización C4R deberán existir evidencia y aprobación separadas para:

- proyecto objetivo;
- índice remoto requerido y estado `READY`;
- proveedor/IAM del operador;
- backup/checkpoint y cardinalidades reales;
- cuota, costo y ventana;
- canary, observabilidad y rollback operacional.

Detenerse inmediatamente si el host no es loopback, el proyecto no empieza con `demo-`, el manifest
cambia de binding, aparece PII/información económica en diagnósticos, una generación distinta está
activa o la comparación canónica diverge. No usar este procedimiento sobre UAT o remoto.
