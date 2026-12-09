"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { validateConfirm, validatePrepare, validatePreview, validateRecovery, validateResult } = require("../../src/accountIdentities/application/personMergeContract");

const token = "x".repeat(24); const key = "k".repeat(24);

test("IUX-11C3 cierra contratos de prepare, preview, confirmación y resultado", () => {
  assert.deepEqual(validatePrepare({ candidateRef: token, expectedEmailRevision: 1, idempotencyKey: key }), { candidateRef: token, expectedEmailRevision: 1, idempotencyKey: key });
  assert.equal(validatePreview({ mergeRef: token, section: "PERSONS" }).pageSize, 20);
  assert.equal(validateResult({ operationRef: token }).operationRef, token);
  assert.equal(validateRecovery({ candidateRef: token }).candidateRef, token);
  const confirm = validateConfirm({ mergeRef: token, manifestRevision: 1, expectedConsequenceDigest: token,
    primaryPersonRef: token, membershipChoices: [{ conflictRef: token, retainedMembershipRef: token }],
    admissionChoices: [{ conflictRef: token }], idempotencyKey: key });
  assert.equal(confirm.membershipChoices.length, 1);
  assert.throws(() => validatePreview({ mergeRef: token, section: "PERSONS", pageSize: 21 }));
  assert.throws(() => validateConfirm({ ...confirm, unexpected: true }));
});

test("IUX-11C3/C4A queda apagado para inicios y la UI no muestra códigos técnicos", () => {
  const root = path.resolve(__dirname, "../../..");
  const moduleSource = fs.readFileSync(path.join(root, "functions/src/accountIdentities/infrastructure/personMergeModule.js"), "utf8");
  const ui = fs.readFileSync(path.join(root, "../volley-ranking-frontend/src/components/person/PersonMergeWizard.tsx"), "utf8");
  const entry = fs.readFileSync(path.join(root, "../volley-ranking-frontend/src/components/person/AdministrativePersonLinkingSection.tsx"), "utf8");
  const service = fs.readFileSync(path.join(root, "../volley-ranking-frontend/src/services/personMergeService.ts"), "utf8");
  const rules = fs.readFileSync(path.join(root, "firestore.rules"), "utf8");
  assert.match(moduleSource, /newMergeAdmission/);
  assert.doesNotMatch(entry, /NEXT_PUBLIC_ENABLE_IUX11C_MERGE/);
  assert.match(entry, /mergeAvailability === "RECOVERY_ONLY"/);
  assert.match(entry, /mergeAvailability === "NEW_ALLOWED"/);
  assert.match(ui, /aria-modal="true"/);
  assert.doesNotMatch(ui, /MANIFEST_STALE|INCOMPATIBLE_STATE|PREVIEW_EXPIRED/);
  assert.match(service, /Los datos cambiaron/);
  assert.match(ui, /sessionStorage/);
  assert.match(ui, /discardTerminalPreview/);
  assert.match(service, /personMergeReason/);
  assert.match(ui, /confirming\.current/);
  assert.match(ui, /allPagesReviewed/);
  assert.match(ui, /Consulta de econom/);
  assert.doesNotMatch(ui, /MembresÃ­a ancla|asuntos propios/);
  for (const collection of ["personMergeManifests", "personMergeConfirmations", "personMergeEvidence", "iux11MergeRolloutAccounts"]) {
    assert.match(rules, new RegExp(`match /${collection}/\\{[^}]+\\} \\{ allow read, write: if false; \\}`));
  }
  assert.match(rules, /match \/personMergeManifests\/\{manifestId\}\/\{document=\*\*\} \{ allow read, write: if false; \}/);
});

test("IUX-11C3 restringe el seed UAT al proyecto demo dedicado", () => {
  const { PROJECT_ID } = require("../../src/scripts/seedIux11c3Demo");
  assert.equal(PROJECT_ID, "demo-sportexa-iux11c3-uat");
  const source = fs.readFileSync(path.resolve(__dirname, "../../src/scripts/seedIux11c3Demo.js"), "utf8");
  assert.match(source, /requireLocal/);
  assert.match(source, /projectId !== PROJECT_ID/);
  assert.doesNotMatch(source, /production|project-groupvolley/);
  const reviewSeed = fs.readFileSync(path.resolve(__dirname, "../../src/scripts/seedIux11c3CleanDemo.js"), "utf8");
  assert.match(reviewSeed, /ALLOWED_PROJECT_IDS/); assert.match(reviewSeed, /demo-sportexa-iux11c3-review/);
});

test("IUX-11C3 presenta consecuencias textuales, foco explícito y pestañas integradas", () => {
  const root = path.resolve(__dirname, "../../..");
  const wizard = fs.readFileSync(path.join(root, "../volley-ranking-frontend/src/components/person/PersonMergeWizard.tsx"), "utf8");
  const linking = fs.readFileSync(path.join(root, "../volley-ranking-frontend/src/components/person/AdministrativePersonLinkingSection.tsx"), "utf8");
  for (const label of ["Se conserva", "Se pierde", "Se cancela", "Continúa", "Finaliza", "Por definir"]) assert.match(wizard, new RegExp(label));
  assert.match(wizard, /ConsequenceIndicator/); assert.match(wizard, /aria-hidden="true"/);
  assert.match(linking, /prefers-reduced-motion: reduce/); assert.match(linking, /scrollIntoView/); assert.match(linking, /detailTitle\.current\?\.focus/);
  assert.match(linking, /detailGeneration\.current/); assert.match(linking, /role="tablist"/); assert.match(linking, /role="tabpanel"/);
  assert.match(linking, /ArrowRight/); assert.match(linking, /ArrowLeft/); assert.match(linking, /minmax\(0, 1fr\)/);
  assert.match(linking, /PresenceIndicator/); assert.match(linking, /Hay fichas por revisar/); assert.match(linking, /Hay fichas pendientes de fusión/);
  assert.match(linking, /RefreshButton/); assert.match(linking, /refreshFlight/);
  assert.match(linking, /No se elimina la ficha, sus Membresías ni su historia/); assert.match(linking, /Retomar fusión/);
});

test("ajustes UAT usan modal accesible, presencia autoritativa y estados de Persona separados", () => {
  const root = path.resolve(__dirname, "../../..");
  const frontend = path.join(root, "../volley-ranking-frontend/src");
  const linking = fs.readFileSync(path.join(frontend, "components/person/AdministrativePersonLinkingSection.tsx"), "utf8");
  const dialog = fs.readFileSync(path.join(frontend, "components/ui/ConfirmationDialog.tsx"), "utf8");
  const personPage = fs.readFileSync(path.join(frontend, "app/(protected)/profile/person/page.tsx"), "utf8");
  const summary = fs.readFileSync(path.join(frontend, "components/profile/ProfileSummary.tsx"), "utf8");
  const personRequiredNotice = fs.readFileSync(path.join(frontend, "components/person/PersonRequiredNotice.tsx"), "utf8");
  const historyPage = fs.readFileSync(path.join(frontend, "app/(protected)/profile/memberships/history/page.tsx"), "utf8");
  const obligations = fs.readFileSync(path.join(frontend, "components/payments/MyObligationsView.tsx"), "utf8");
  assert.doesNotMatch(linking, /window\.confirm/);
  assert.match(linking, /ConfirmationDialog/); assert.match(linking, /rejectError/); assert.match(linking, /intentionKey\("reject"/);
  assert.match(dialog, /role="alertdialog"/); assert.match(dialog, /aria-modal="true"/); assert.match(dialog, /event\.key === "Escape"/); assert.match(dialog, /event\.key !== "Tab"/); assert.match(dialog, /previous\?\.focus/);
  assert.match(personPage, /linkPresence\.pending === "PRESENT"/); assert.match(personPage, /Revisar fichas/); assert.match(personPage, /reviewRequest/); assert.doesNotMatch(personPage, /linkPresence\.pending !== "ABSENT"/);
  for (const source of [personPage, summary]) assert.match(source, /Tu ficha personal te permite participar en grupos y consultar tus obligaciones y pagos/);
  assert.match(historyPage, /personStatus === "empty"/); assert.match(historyPage, /\["error", "inconsistent", "sessionInvalid"\]/); assert.match(historyPage, /Necesitás completar tu ficha personal para consultar tu historial de grupos/);
  assert.match(obligations, /personStatus === "empty"/); assert.match(obligations, /personStatus !== "ready"/); assert.match(obligations, /Necesitás completar tu ficha personal para consultar tus obligaciones/);
  assert.match(personRequiredNotice, /rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950/);
  assert.match(personRequiredNotice, /mt-2 inline-flex min-h-11/); assert.match(personRequiredNotice, /underline underline-offset-2/);
  assert.doesNotMatch(summary, /Correo de contacto/); assert.match(summary, /Correo de acceso/);
});

test("ajustes UAT normalizan acciones de solicitar y cancelar ingreso", () => {
  const root = path.resolve(__dirname, "../../../..");
  const candidate = fs.readFileSync(path.join(root, "volley-ranking-frontend/src/components/groupJoinRequests/GroupJoinRequestCandidate.tsx"), "utf8");
  const pending = fs.readFileSync(path.join(root, "volley-ranking-frontend/src/components/groupJoinRequests/OwnPendingGroupJoinRequestsSection.tsx"), "utf8");
  for (const source of [candidate, pending]) {
    assert.match(source, /hover:/); assert.match(source, /focus-visible:outline-2/); assert.match(source, /cursor-pointer/); assert.match(source, /disabled:cursor-/); assert.match(source, /disabled:opacity-50/);
  }
  assert.match(candidate, /if \(busy\.current\) return/); assert.match(candidate, /Cancelando…/);
  assert.match(pending, /if \(busy\) return/); assert.match(pending, /Cancelando…/);
});

test("post-UAT invalida previews al descartar y conserva la ruta canónica de Historial", () => {
  const root = path.resolve(__dirname, "../../..");
  const links = fs.readFileSync(path.join(root, "functions/src/administrativePersonLinks/infrastructure/administrativePersonLinkModule.js"), "utf8");
  const mergeSource = fs.readFileSync(path.join(root, "functions/src/accountIdentities/infrastructure/personMergeModule.js"), "utf8");
  const groups = fs.readFileSync(path.join(root, "../volley-ranking-frontend/src/app/(protected)/dashboard/groups/page.tsx"), "utf8");
  const navigation = fs.readFileSync(path.join(root, "../volley-ranking-frontend/src/lib/navigation/accountNavigation.ts"), "utf8");
  assert.match(links, /state: "INVALIDATED"/); assert.match(links, /invalidationReason: "CANDIDATE_REJECTED"/);
  assert.match(links, /MERGE_IN_PROGRESS/); assert.match(links, /MERGE_ALREADY_CONFIRMED/);
  assert.match(mergeSource, /manifest\.state !== "PREPARED"/);
  assert.doesNotMatch(groups, /Ver historial y grupos archivados/);
  assert.match(navigation, /Historial de grupos/); assert.match(navigation, /\/profile\/memberships\/history/);
});
