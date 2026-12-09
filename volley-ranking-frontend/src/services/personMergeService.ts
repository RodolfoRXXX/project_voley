import { httpsCallable } from "firebase/functions";
import { functions } from "@/lib/firebase";
import type { PersonMergeManifest, PersonMergePage, PersonMergeResult, PersonMergeSection } from "@/types/PersonMerge";

const prepareCall = httpsCallable<{ candidateRef: string; expectedEmailRevision: number; idempotencyKey: string }, PersonMergeManifest>(functions, "prepareMyPersonMerge");
const previewCall = httpsCallable<{ mergeRef: string; section: PersonMergeSection; pageSize: number; cursor?: string }, PersonMergePage>(functions, "getMyPersonMergePreview");
const confirmCall = httpsCallable<{
  mergeRef: string; manifestRevision: number; expectedConsequenceDigest: string; primaryPersonRef: string;
  membershipChoices: { conflictRef: string; retainedMembershipRef: string }[];
  admissionChoices: { conflictRef: string; retainedAdmissionRef?: string }[]; idempotencyKey: string;
}, PersonMergeResult>(functions, "confirmMyPersonMerge");
const resultCall = httpsCallable<{ operationRef: string }, PersonMergeResult>(functions, "getMyPersonMergeResult");
const recoveryCall = httpsCallable<{ candidateRef: string }, PersonMergeResult>(functions, "recoverMyPersonMerge");

export async function preparePersonMerge(candidateRef: string, expectedEmailRevision: number, idempotencyKey: string) { return (await prepareCall({ candidateRef, expectedEmailRevision, idempotencyKey })).data; }
export async function getPersonMergePreview(mergeRef: string, section: PersonMergeSection, cursor?: string) { return (await previewCall({ mergeRef, section, pageSize: 20, ...(cursor ? { cursor } : {}) })).data; }
export async function confirmPersonMerge(input: {
  mergeRef: string; manifestRevision: number; expectedConsequenceDigest: string; primaryPersonRef: string;
  membershipChoices: { conflictRef: string; retainedMembershipRef: string }[];
  admissionChoices: { conflictRef: string; retainedAdmissionRef?: string }[]; idempotencyKey: string;
}) { return (await confirmCall(input)).data; }
export async function getPersonMergeResult(operationRef: string) { return (await resultCall({ operationRef })).data; }
export async function recoverPersonMerge(candidateRef: string) { return (await recoveryCall({ candidateRef })).data; }

export function personMergeReason(error: unknown) {
  return typeof error === "object" && error && "details" in error ? (error as { details?: { reason?: string } }).details?.reason : undefined;
}

export function personMergeNeedsFreshPreview(error: unknown) {
  return ["MANIFEST_STALE", "PREVIEW_EXPIRED"].includes(personMergeReason(error) || "");
}

export function personMergeError(error: unknown) {
  const reason = personMergeReason(error);
  const labels: Record<string, string> = {
    FEATURE_DISABLED: "La fusión de fichas no está habilitada en este entorno.", PREVIEW_EXPIRED: "La revisión venció. Prepará una nueva antes de confirmar.",
    MANIFEST_STALE: "Los datos cambiaron. Revisá un preview nuevo antes de confirmar.", ALREADY_CLAIMED: "La ficha ya fue vinculada por otra cuenta.",
    MERGE_IN_PROGRESS: "Ya hay una fusión en proceso. Consultá su resultado.", IDEMPOTENCY_CONFLICT: "La solicitud ya fue usada con otras elecciones.",
    INCOMPATIBLE_STATE: "No pudimos verificar el estado de las fichas. No se realizó ningún cambio.",
  };
  return labels[reason || ""] || "No pudimos completar la fusión. Podés volver a consultar el resultado.";
}
