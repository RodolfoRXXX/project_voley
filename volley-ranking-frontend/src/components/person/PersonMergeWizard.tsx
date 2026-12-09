"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { confirmPersonMerge, getPersonMergePreview, getPersonMergeResult, personMergeError, personMergeNeedsFreshPreview, preparePersonMerge, recoverPersonMerge } from "@/services/personMergeService";
import type { PersonMergeAdmission, PersonMergeCapability, PersonMergeItem, PersonMergeManifest, PersonMergeMembership, PersonMergePerson, PersonMergeResult, PersonMergeSection } from "@/types/PersonMerge";

const sections: PersonMergeSection[] = ["PERSONS", "MEMBERSHIPS", "ADMISSIONS", "CAPABILITIES"];
const titles: Record<PersonMergeSection, string> = { PERSONS: "Fichas", MEMBERSHIPS: "Membresías e historia", ADMISSIONS: "Solicitudes e invitaciones", CAPABILITIES: "Permisos" };
type SectionState = { items: PersonMergeItem[]; cursor?: string; loading: boolean };
const empty = (): Record<PersonMergeSection, SectionState> => ({ PERSONS: { items: [], loading: false }, MEMBERSHIPS: { items: [], loading: false }, ADMISSIONS: { items: [], loading: false }, CAPABILITIES: { items: [], loading: false } });
function intention(kind: "prepare" | "confirm", candidateRef: string) {
  const storageKey = `iux11c3:${kind}:${candidateRef}`;
  const existing = typeof window !== "undefined" ? window.sessionStorage.getItem(storageKey) : null;
  const value = existing || crypto.randomUUID();
  if (!existing && typeof window !== "undefined") window.sessionStorage.setItem(storageKey, value);
  return { storageKey, value };
}

const capabilityLabel: Record<string, string> = {
  GROUP_TREASURY: "Consulta de economía del Grupo",
  GROUP_PAYMENT_NOTICE_REVIEW: "Revisión de entregas informadas por otras personas",
  GROUP_DIRECT_PAYMENT_RECORD: "Registro de recepciones de otras personas",
};
const capabilityExplanation: Record<string, string> = {
  GROUP_TREASURY: "permite consultar obligaciones, saldos y movimientos habilitados; no permite aprobar, registrar ni modificar operaciones",
  GROUP_PAYMENT_NOTICE_REVIEW: "permite revisar entregas informadas por otras personas; no permite decidir las vinculadas a tu identidad",
  GROUP_DIRECT_PAYMENT_RECORD: "permite registrar recepciones constatadas contra obligaciones de otras personas; no permite registrarlas contra tu propia identidad ni concede consulta general de Tesorería",
};

type Consequence = { icon: "✓" | "✕" | "?"; text: string; tone: "kept" | "lost" | "pending" };

function ConsequenceIndicator({ consequence }: { consequence: Consequence }) {
  const tone = consequence.tone === "kept" ? "text-emerald-800" : consequence.tone === "lost" ? "text-red-800" : "text-amber-800";
  return <p className={`mt-2 inline-flex items-center gap-2 text-sm font-semibold ${tone}`}>
    <span aria-hidden="true" className="inline-flex size-5 items-center justify-center rounded-full border">{consequence.icon}</span>
    <span>{consequence.text}</span>
  </p>;
}

export function PersonMergeWizard({ candidateRef, expectedEmailRevision, recoveryOnly = false, onCompleted, onClose }: { candidateRef: string; expectedEmailRevision: number; recoveryOnly?: boolean; onCompleted: () => Promise<unknown>; onClose: () => void }) {
  const [manifest, setManifest] = useState<PersonMergeManifest>(); const [pages, setPages] = useState(empty);
  const [primary, setPrimary] = useState(""); const [membershipChoices, setMembershipChoices] = useState<Record<string, string>>({});
  const [admissionChoices, setAdmissionChoices] = useState<Record<string, string | null>>({});
  const [status, setStatus] = useState<"preparing" | "review" | "processing" | "done" | "error">("preparing");
  const [result, setResult] = useState<PersonMergeResult>(); const [error, setError] = useState("");
  const prepareIntent = useRef(intention("prepare", candidateRef)); const confirmIntent = useRef(intention("confirm", candidateRef));
  const prepareKey = useRef(prepareIntent.current.value); const confirmKey = useRef(confirmIntent.current.value); const confirming = useRef(false);
  const completedRef = useRef(onCompleted);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null); const statusRef = useRef(status);
  useEffect(() => { statusRef.current = status; }, [status]);
  const discardTerminalPreview = useCallback((cause: unknown) => {
    if (!personMergeNeedsFreshPreview(cause)) return false;
    sessionStorage.removeItem(prepareIntent.current.storageKey); sessionStorage.removeItem(confirmIntent.current.storageKey);
    return true;
  }, []);
  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && statusRef.current !== "processing") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])') || [])]
        .filter((element) => !element.hasAttribute("hidden"));
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previouslyFocused?.focus(); };
  }, [onClose]);

  async function load(section: PersonMergeSection, merge: PersonMergeManifest, cursor?: string) {
    setPages((current) => ({ ...current, [section]: { ...current[section], loading: true } }));
    const page = await getPersonMergePreview(merge.mergeRef, section, cursor);
    setPages((current) => ({ ...current, [section]: { items: cursor ? [...current[section].items, ...page.items] : page.items, cursor: page.nextCursor, loading: false } }));
    return page.items;
  }
  useEffect(() => {
    let active = true;
    if (recoveryOnly) {
      setStatus("processing");
      void recoverPersonMerge(candidateRef).then(async (recovered) => {
        if (!active) return;
        setResult(recovered); setStatus(recovered.status === "COMMITTED" ? "done" : "processing");
        if (recovered.status === "COMMITTED") await completedRef.current();
      }).catch((cause) => { if (active) { setError(personMergeError(cause)); setStatus("error"); } });
      return () => { active = false; };
    }
    void preparePersonMerge(candidateRef, expectedEmailRevision, prepareKey.current).then(async (prepared) => {
      if (!active) return; setManifest(prepared);
      const loaded = await Promise.all(sections.map((section) => load(section, prepared)));
      if (!active) return;
      const people = loaded[0] as PersonMergePerson[]; setPrimary(people.find((person) => person.isCurrentPrimary)?.personRef || people[0]?.personRef || "");
      const admissions = loaded[2] as PersonMergeAdmission[]; const automatic: Record<string, null> = {};
      admissions.filter((item) => item.outcome === "WILL_END" && item.conflictRef).forEach((item) => { automatic[item.conflictRef!] = null; });
      setAdmissionChoices(automatic); setStatus("review"); queueMicrotask(() => titleRef.current?.focus());
    }).catch((cause) => { if (active) { discardTerminalPreview(cause); setError(personMergeError(cause)); setStatus("error"); } });
    return () => { active = false; };
  }, [candidateRef, discardTerminalPreview, expectedEmailRevision, recoveryOnly]);

  const people = pages.PERSONS.items as PersonMergePerson[]; const memberships = pages.MEMBERSHIPS.items as PersonMergeMembership[];
  const admissions = pages.ADMISSIONS.items as PersonMergeAdmission[]; const capabilities = pages.CAPABILITIES.items as PersonMergeCapability[];
  const personLabels = useMemo(() => new Map(people.map((person) => [person.personRef, `${person.firstName} ${person.lastName}`])), [people]);
  const membershipConflicts = useMemo(() => [...new Set(memberships.flatMap((item) => item.conflictRef ? [item.conflictRef] : []))], [memberships]);
  const admissionConflicts = useMemo(() => [...new Set(admissions.flatMap((item) => item.conflictRef ? [item.conflictRef] : []))], [admissions]);
  const allPagesReviewed = sections.every((section) => !pages[section].cursor && !pages[section].loading);
  const complete = allPagesReviewed && Boolean(primary) && membershipConflicts.every((ref) => membershipChoices[ref]) && admissionConflicts.every((ref) => Object.prototype.hasOwnProperty.call(admissionChoices, ref));
  const losingMemberships = new Set(membershipConflicts.flatMap((ref) => memberships.filter((item) => item.conflictRef === ref && item.membershipRef !== membershipChoices[ref]).map((item) => item.membershipRef)));
  const membershipConsequence = (item: PersonMergeMembership): Consequence => {
    if (item.classification === "HISTORY") return { icon: "✓", text: "Se conserva", tone: "kept" };
    if (!item.conflictRef) return { icon: "✓", text: "Continúa", tone: "kept" };
    const retained = membershipChoices[item.conflictRef];
    if (!retained) return { icon: "?", text: "Por definir", tone: "pending" };
    return retained === item.membershipRef
      ? { icon: "✓", text: "Continúa", tone: "kept" }
      : { icon: "✕", text: "Finaliza", tone: "lost" };
  };
  const admissionConsequence = (item: PersonMergeAdmission): Consequence => {
    if (item.outcome === "RETAINED") return { icon: "✓", text: "Se conserva", tone: "kept" };
    if (item.outcome === "WILL_END") return { icon: "✕", text: "Se cancela", tone: "lost" };
    const retained = item.conflictRef ? admissionChoices[item.conflictRef] : undefined;
    if (retained === undefined) return { icon: "?", text: "Por definir", tone: "pending" };
    return retained === item.admissionRef
      ? { icon: "✓", text: "Se conserva", tone: "kept" }
      : { icon: "✕", text: "Se cancela", tone: "lost" };
  };
  const capabilityConsequence = (item: PersonMergeCapability): Consequence => {
    if (item.outcome === "RETAINED") return { icon: "✓", text: "Se conserva", tone: "kept" };
    if (item.outcome === "REVOKE_SELF_CONFLICT") return { icon: "✕", text: "Se pierde", tone: "lost" };
    const retained = item.conflictRef ? membershipChoices[item.conflictRef] : undefined;
    if (!retained) return { icon: "?", text: "Por definir", tone: "pending" };
    if (retained !== item.anchorMembershipRef || item.selfConflictOnRetention) return { icon: "✕", text: "Se pierde", tone: "lost" };
    return { icon: "✓", text: "Se conserva", tone: "kept" };
  };

  async function confirm() {
    if (!manifest || !complete || confirming.current) return; confirming.current = true; setStatus("processing"); setError("");
    try {
      const response = await confirmPersonMerge({ mergeRef: manifest.mergeRef, manifestRevision: manifest.manifestRevision,
        expectedConsequenceDigest: manifest.consequenceDigest, primaryPersonRef: primary,
        membershipChoices: membershipConflicts.map((conflictRef) => ({ conflictRef, retainedMembershipRef: membershipChoices[conflictRef] })),
        admissionChoices: admissionConflicts.map((conflictRef) => ({ conflictRef, ...(admissionChoices[conflictRef] ? { retainedAdmissionRef: admissionChoices[conflictRef]! } : {}) })), idempotencyKey: confirmKey.current });
      const final = response.status === "COMMITTED" ? response : await getPersonMergeResult(response.operationRef);
      setResult(final); setStatus(final.status === "COMMITTED" ? "done" : "processing"); if (final.status === "COMMITTED") {
        sessionStorage.removeItem(prepareIntent.current.storageKey); sessionStorage.removeItem(confirmIntent.current.storageKey); await onCompleted();
      }
    } catch (cause) {
      const terminalPreview = discardTerminalPreview(cause);
      setError(terminalPreview ? personMergeError(cause) : `${personMergeError(cause)} Reintentá confirmar para recuperar la misma operación sin repetir efectos.`);
      setStatus(terminalPreview ? "error" : "review");
    }
    finally { confirming.current = false; }
  }
  async function recover() { setStatus("processing"); setError(""); try { const next = result?.operationRef ? await getPersonMergeResult(result.operationRef) : await recoverPersonMerge(candidateRef); setResult(next); setStatus(next.status === "COMMITTED" ? "done" : "processing"); if (next.status === "COMMITTED") { sessionStorage.removeItem(prepareIntent.current.storageKey); sessionStorage.removeItem(confirmIntent.current.storageKey); await onCompleted(); } } catch (cause) { setError(personMergeError(cause)); setStatus("error"); } }

  return <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="person-merge-title" className="fixed inset-0 z-50 overflow-y-auto bg-black/55 p-3 sm:p-6">
    <div className="mx-auto w-full max-w-4xl space-y-5 rounded-xl bg-[var(--background)] p-4 shadow-xl sm:p-6">
      <div className="flex items-start justify-between gap-3"><div><h3 ref={titleRef} tabIndex={-1} id="person-merge-title" className="text-xl font-semibold">Fusionar fichas sin perder historia</h3><p className="mt-1 text-sm text-[var(--text-muted)]">Revisá las consecuencias. La ficha principal y cada Membresía que se conserva se eligen por separado.</p></div><button type="button" onClick={onClose} disabled={status === "processing"} className="min-h-11 rounded-md border px-3">Cerrar</button></div>
      {status === "preparing" ? <p role="status">Preparando una revisión completa…</p> : null}
      {error ? <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900"><p>{error}</p>{status === "error" ? recoveryOnly ? <button type="button" onClick={() => void recover()} className="mt-2 min-h-11 rounded-md border px-3">Reintentar la misma operación</button> : <button type="button" onClick={onClose} className="mt-2 min-h-11 rounded-md border px-3">Volver y preparar otra revisión</button> : null}</div> : null}
      {manifest && status !== "preparing" ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">Esta revisión vence el {new Date(manifest.expiresAt).toLocaleString("es-AR")}. Si algo cambia, deberás revisarla de nuevo.</p> : null}
      {status === "review" ? <>
        <section aria-labelledby="merge-persons"><h4 id="merge-persons" className="font-semibold">1. Elegí la ficha principal</h4><div className="mt-2 grid gap-3 sm:grid-cols-2">{people.map((person) => <label key={person.personRef} className="flex min-h-14 cursor-pointer gap-3 rounded-md border p-3"><input type="radio" name="primary" checked={primary === person.personRef} onChange={() => setPrimary(person.personRef)} /><span><strong>{person.firstName} {person.lastName}</strong><span className="block text-sm text-[var(--text-muted)]">{person.isCurrentPrimary ? "Principal actual" : "Ficha reconocida"}</span><ConsequenceIndicator consequence={primary === person.personRef ? { icon: "✓", text: "Se elige como principal", tone: "kept" } : { icon: "✓", text: "Se conserva en la historia", tone: "kept" }} /></span></label>)}</div><p className="mt-2 text-sm">Este nombre se usará en vistas actuales y búsqueda. La historia conservará los nombres originales.</p></section>
        <section aria-labelledby="merge-memberships"><h4 id="merge-memberships" className="font-semibold">2. Membresías</h4><div className="mt-2 space-y-3">{memberships.map((item) => <div key={item.membershipRef} className="rounded-md border p-3"><p><strong>{item.groupName}</strong> · {item.seasonName || "Temporada"}</p><p className="text-sm">Ficha original: <strong>{personLabels.get(item.personRef) || "Ficha conservada"}</strong></p><p className="text-sm">{item.status} · {item.periodCount} período(s) · {item.classification === "COMPATIBLE" ? "Compatible" : item.classification === "HISTORY" ? "Historia preservada" : "Conflicto activo"}</p><ConsequenceIndicator consequence={membershipConsequence(item)} />{item.conflictRef ? <label className="mt-2 flex gap-2"><input type="radio" name={`membership-${item.conflictRef}`} checked={membershipChoices[item.conflictRef] === item.membershipRef} onChange={() => setMembershipChoices((current) => ({ ...current, [item.conflictRef!]: item.membershipRef }))} />Conservar esta Membresía</label> : null}{item.conflictRef && membershipChoices[item.conflictRef] && membershipChoices[item.conflictRef] !== item.membershipRef ? <p className="mt-2 text-sm font-medium text-red-800">Finalizará con motivo “Fusión de fichas”. Sus deudas, pagos e historia permanecen.</p> : null}</div>)}</div></section>
        <section aria-labelledby="merge-admissions"><h4 id="merge-admissions" className="font-semibold">3. Solicitudes e invitaciones</h4><div className="mt-2 space-y-3">{admissions.length ? admissions.map((item) => <div key={item.admissionRef} className="rounded-md border p-3"><p><strong>{item.groupName}</strong> · {item.admissionType === "REQUEST" ? "Solicitud" : "Invitación"}</p><p className="text-sm">Ficha original: <strong>{personLabels.get(item.personRef) || "Ficha conservada"}</strong></p><p className="text-sm">{item.outcome === "RETAINED" ? "Compatible: permanece pendiente" : item.outcome === "WILL_END" ? "Redundante: se cerrará sin aceptarse" : "Elegí cuál conservar"}</p><ConsequenceIndicator consequence={admissionConsequence(item)} />{item.outcome === "CHOOSE_ONE" && item.conflictRef ? <label className="mt-2 flex gap-2"><input type="radio" name={`admission-${item.conflictRef}`} checked={admissionChoices[item.conflictRef] === item.admissionRef} onChange={() => setAdmissionChoices((current) => ({ ...current, [item.conflictRef!]: item.admissionRef }))} />Conservar ésta</label> : null}</div>) : <p className="text-sm">No hay admisiones afectadas.</p>}</div></section>
        <section aria-labelledby="merge-capabilities"><h4 id="merge-capabilities" className="font-semibold">4. Permisos</h4><div className="mt-2 space-y-2">{capabilities.length ? capabilities.map((item) => <div key={item.capabilityRef} className="rounded-md border p-3 text-sm"><p><strong>{capabilityLabel[item.capabilityId] || "Acceso delegado"}</strong> en <strong>{item.groupName}</strong>.</p><p>Asociado originalmente a <strong>{personLabels.get(item.personRef) || "una ficha conservada"}</strong>.</p><p className="mt-1 text-[var(--text-muted)]">Este acceso {capabilityExplanation[item.capabilityId] || "tiene un alcance específico definido por el Grupo"}.</p><ConsequenceIndicator consequence={capabilityConsequence(item)} /><p className="mt-1 font-medium">{item.outcome === "RETAINED" ? "Se conservará si sigue vigente al confirmar." : item.outcome === "REVOKE_SELF_CONFLICT" ? "Se perderá: al consolidar las fichas permitiría intervenir en una operación vinculada a tu propia identidad. No se transferirá a otra Membresía." : item.anchorMembershipRef && losingMemberships.has(item.anchorMembershipRef) ? "Se perderá porque finalizará la Membresía que le da vigencia. Su historia se conserva y el permiso no se transfiere." : item.selfConflictOnRetention && item.conflictRef && membershipChoices[item.conflictRef] === item.anchorMembershipRef ? "Se perderá si conservás esa Membresía, porque pasaría a permitir una acción sobre una operación vinculada a tu propia identidad." : "Se conservará sólo si elegís la Membresía que le da vigencia y el acceso continúa válido."}</p></div>) : <p className="text-sm">No hay permisos afectados.</p>}</div></section>
        {sections.map((section) => pages[section].cursor ? <button key={section} type="button" disabled={pages[section].loading} onClick={() => void load(section, manifest!, pages[section].cursor)} className="mr-2 min-h-11 rounded-md border px-3">Ver más de {titles[section]}</button> : null)}
        <div className="rounded-md border-2 border-orange-300 p-4"><p className="font-medium">Al confirmar aceptás todas las consecuencias mostradas.</p><p className="mt-1 text-sm">Las Personas, referencias, obligaciones, pagos, saldos y deudas no se eliminan. Cerrar la pantalla después de iniciar no deshace efectos ya confirmados.</p>{!allPagesReviewed ? <p className="mt-2 text-sm font-medium">Revisá todas las páginas antes de confirmar.</p> : null}<button type="button" disabled={!complete} onClick={() => void confirm()} className="mt-3 min-h-11 w-full rounded-md bg-orange-600 px-4 font-semibold text-white disabled:opacity-50 sm:w-auto">Confirmar fusión</button></div>
      </> : null}
      {status === "processing" ? <div role="status" className="rounded-md border p-4"><p className="font-medium">La fusión está en proceso.</p><p className="text-sm">La consulta retoma la operación ya confirmada sin repetir efectos.</p>{result?.operationRef ? <button type="button" onClick={() => void recover()} className="mt-2 min-h-11 rounded-md border px-3">Consultar resultado</button> : null}</div> : null}
      {status === "done" ? <div role="status" className="rounded-md border border-emerald-300 bg-emerald-50 p-4 text-emerald-950"><p className="font-semibold">Las fichas quedaron fusionadas.</p><p className="text-sm">Tu historia y economía permanecen vinculadas a sus referencias originales.</p><button type="button" onClick={onClose} className="mt-3 min-h-11 rounded-md border px-3">Volver a mi ficha</button></div> : null}
    </div>
  </div>;
}
