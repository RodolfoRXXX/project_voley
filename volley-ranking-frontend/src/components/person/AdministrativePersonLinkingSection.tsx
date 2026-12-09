"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { administrativePersonLinkError, administrativePersonLinkReason, getAdministrativePersonLink, listAdministrativePersonLinks, recognizeAdministrativePersonLink, reconsiderAdministrativePersonLink, rejectAdministrativePersonLink } from "@/services/administrativePersonLinksService";
import type { AdministrativePersonLinkBucket, AdministrativePersonLinkCandidate, AdministrativePersonLinkDetail, AdministrativePersonLinkPresence, AdministrativePersonLinkPresenceStatus } from "@/types/AdministrativePersonLink";
import { PersonMergeWizard } from "@/components/person/PersonMergeWizard";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";

const labels: Record<AdministrativePersonLinkBucket, string> = { PENDING: "Por revisar", REJECTED: "Descartadas", PENDING_MERGE: "Pendientes de fusión" };
const buckets = Object.keys(labels) as AdministrativePersonLinkBucket[];
const unknownPresence: AdministrativePersonLinkPresence = { pending: "UNKNOWN", pendingMerge: "UNKNOWN", coverage: "PARTIAL" };

function PresenceIndicator({ status, label }: { status: AdministrativePersonLinkPresenceStatus; label: string }) {
  if (status === "PRESENT") return <span aria-label={label} title={label} className="ml-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-orange-500 ring-2 ring-orange-100" />;
  if (status === "UNKNOWN") return <span className="sr-only">No se pudo comprobar si hay elementos en esta pestaña.</span>;
  return null;
}

export function AdministrativePersonLinkingSection({ accountId, onAdopted, onPresenceChange, reviewRequest = 0 }: { accountId: string; onAdopted: () => Promise<unknown>; onPresenceChange?: (presence: AdministrativePersonLinkPresence) => void; reviewRequest?: number }) {
  const [bucket, setBucket] = useState<AdministrativePersonLinkBucket>("PENDING");
  const [items, setItems] = useState<AdministrativePersonLinkCandidate[]>([]);
  const [nextCursor, setNextCursor] = useState<string>();
  const [presence, setPresence] = useState<AdministrativePersonLinkPresence>(unknownPresence);
  const [detail, setDetail] = useState<{ candidate: AdministrativePersonLinkDetail; previewToken: string }>();
  const [mergeOpen, setMergeOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectError, setRejectError] = useState("");
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const generation = useRef(0);
  const detailGeneration = useRef(0);
  const detailBox = useRef<HTMLDivElement>(null);
  const detailTitle = useRef<HTMLHeadingElement>(null);
  const section = useRef<HTMLElement>(null);
  const sectionTitle = useRef<HTMLHeadingElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const intentions = useRef(new Map<string, string>());
  const refreshFlight = useRef<Promise<void> | null>(null);

  const intentionKey = (action: string, candidateRef: string) => {
    const reference = `${action}:${candidateRef}`;
    const existing = intentions.current.get(reference);
    if (existing) return existing;
    const created = crypto.randomUUID();
    intentions.current.set(reference, created);
    return created;
  };
  const completeIntention = (action: string, candidateRef: string) => intentions.current.delete(`${action}:${candidateRef}`);

  const load = useCallback(async (append = false) => {
    if (!append) detailGeneration.current += 1;
    const request = ++generation.current; setLoading(true); setError(""); if (!append) { setDetail(undefined); setNotice(""); }
    try {
      const result = await listAdministrativePersonLinks(bucket, append ? nextCursor : undefined);
      if (request !== generation.current) return;
      setItems((current) => append ? [...current, ...result.items] : result.items); setNextCursor(result.nextCursor);
      setPresence(result.presence || unknownPresence);
      onPresenceChange?.(result.presence || unknownPresence);
    } catch (cause) { if (request === generation.current) { setItems([]); setNextCursor(undefined); setError(administrativePersonLinkError(cause)); } }
    finally { if (request === generation.current) setLoading(false); }
  }, [bucket, nextCursor, onPresenceChange]);

  const refresh = useCallback(() => {
    if (refreshFlight.current) return refreshFlight.current;
    const request = load(false).finally(() => { if (refreshFlight.current === request) refreshFlight.current = null; });
    refreshFlight.current = request;
    return request;
  }, [load]);

  useEffect(() => { void load(false); return () => { generation.current += 1; detailGeneration.current += 1; }; }, [accountId, bucket]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!reviewRequest) return;
    detailGeneration.current += 1; setDetail(undefined); setBucket("PENDING");
    requestAnimationFrame(() => { section.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); sectionTitle.current?.focus({ preventScroll: true }); });
  }, [reviewRequest]);

  const review = async (candidateRef: string) => {
    const request = ++detailGeneration.current;
    setLoading(true); setError(""); setNotice("");
    try {
      const current = await getAdministrativePersonLink(candidateRef);
      if (request !== detailGeneration.current) return;
      setDetail(current);
      requestAnimationFrame(() => {
        if (request !== detailGeneration.current) return;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        detailBox.current?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
        detailTitle.current?.focus({ preventScroll: true });
      });
    } catch (cause) {
      if (request === detailGeneration.current) setError(administrativePersonLinkError(cause));
    } finally {
      if (request === detailGeneration.current) setLoading(false);
    }
  };
  const selectBucket = (next: AdministrativePersonLinkBucket) => {
    detailGeneration.current += 1;
    setDetail(undefined); setBucket(next);
  };
  const moveTabFocus = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % buckets.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + buckets.length) % buckets.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buckets.length - 1;
    else return;
    event.preventDefault(); selectBucket(buckets[next]); queueMicrotask(() => tabRefs.current[next]?.focus());
  };
  const openReject = () => { setRejectError(""); setRejectOpen(true); };
  const closeReject = () => { if (!saving) { setRejectOpen(false); setRejectError(""); } };
  const reject = async () => { if (!detail || saving) return; const candidateRef = detail.candidate.candidateRef; setSaving(true); setError(""); setRejectError(""); try { await rejectAdministrativePersonLink(detail.candidate, intentionKey("reject", candidateRef)); completeIntention("reject", candidateRef); setRejectOpen(false); setDetail(undefined); await load(false); setNotice("La ficha se movió a Descartadas. Su información, Membresías e historia se conservaron y podés reconsiderarla desde Descartadas."); } catch (cause) { const reason = administrativePersonLinkReason(cause); const message = administrativePersonLinkError(cause); setRejectError(message); if (reason === "MERGE_IN_PROGRESS" || reason === "MERGE_ALREADY_CONFIRMED") { setRejectOpen(false); setError(message); setDetail(undefined); setBucket("PENDING_MERGE"); } } finally { setSaving(false); } };
  const reconsider = async (candidate: AdministrativePersonLinkCandidate) => { const candidateRef = candidate.candidateRef; setSaving(true); setError(""); try { await reconsiderAdministrativePersonLink(candidate, intentionKey("reconsider", candidateRef)); completeIntention("reconsider", candidateRef); await load(false); setNotice("La ficha volvió a Por revisar."); } catch (cause) { setError(administrativePersonLinkError(cause)); } finally { setSaving(false); } };
  const recognize = async () => { if (!detail) return; const candidateRef = detail.candidate.candidateRef; setSaving(true); setError(""); try { const result = await recognizeAdministrativePersonLink(detail.candidate, detail.previewToken, intentionKey("recognize", candidateRef)); completeIntention("recognize", candidateRef); setDetail(undefined); if (result.outcome === "ADOPTED") { setNotice("La ficha quedó vinculada como tu ficha personal."); await onAdopted(); } else setNotice("Reconocimos la ficha. La fusión estará disponible en otro corte; por ahora no cambian tus datos ni permisos."); await load(false); } catch (cause) { setError(administrativePersonLinkError(cause)); } finally { setSaving(false); } };

  return <section ref={section} aria-labelledby="administrative-person-links-title" className="scroll-mt-4 space-y-4 rounded-md border border-[var(--border)] bg-[var(--background)] p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 ref={sectionTitle} tabIndex={-1} id="administrative-person-links-title" className="font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500">Fichas administrativas que podrían ser tuyas</h2><p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">Sólo aparecen fichas cuyo correo vigente coincide con tu correo primario verificado. Revisá cada una antes de reconocerla.</p></div><RefreshButton loading={loading || saving} onClick={() => void refresh()} label="Actualizar fichas administrativas" /></div>
    <div className="grid min-w-0 border-b border-[var(--border)]" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }} role="tablist" aria-label="Estado de las fichas">{buckets.map((value, index) => <button id={`administrative-person-links-tab-${value}`} ref={(node) => { tabRefs.current[index] = node; }} type="button" role="tab" tabIndex={bucket === value ? 0 : -1} aria-selected={bucket === value} aria-controls={`administrative-person-links-panel-${value}`} key={value} onKeyDown={(event) => moveTabFocus(event, index)} onClick={() => selectBucket(value)} className={`relative -mb-px inline-flex min-h-12 min-w-0 cursor-pointer items-center justify-center border-b-2 px-1 py-2 text-center text-sm font-semibold leading-tight focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 sm:px-4 ${bucket === value ? "border-orange-500 bg-[var(--background)] text-orange-800" : "border-transparent text-[var(--text-muted)] hover:text-[var(--foreground)]"}`}>{labels[value]}{value === "PENDING" ? <PresenceIndicator status={presence.pending} label="Hay fichas por revisar" /> : value === "PENDING_MERGE" ? <PresenceIndicator status={presence.pendingMerge} label="Hay fichas pendientes de fusión" /> : null}</button>)}</div>
    <div id={`administrative-person-links-panel-${bucket}`} role="tabpanel" aria-labelledby={`administrative-person-links-tab-${bucket}`} className="min-w-0 space-y-4">
    {error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}{notice ? <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
    {loading && items.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Buscando fichas…</p> : null}
    {!loading && !error && items.length === 0 ? <p className="text-sm text-[var(--text-muted)]">No hay fichas en esta sección.</p> : null}
    <ul className="space-y-3">{items.map((candidate) => <li key={candidate.candidateRef} className="rounded-md border border-[var(--border)] p-4"><p className="font-medium">{candidate.firstName} {candidate.lastName}</p><p className="text-sm text-[var(--text-muted)]">Correo coincidente: {candidate.maskedEmail}</p>{candidate.decision === "MERGE_IN_PROGRESS" ? <p className="mt-2 text-sm font-medium text-amber-800">La fusión ya fue confirmada y está pendiente de finalizar. Podés retomar la misma operación.</p> : null}<div className="mt-3 flex flex-wrap gap-2">{bucket === "REJECTED" ? <button type="button" disabled={saving} onClick={() => void reconsider(candidate)} className="min-h-11 cursor-pointer rounded-md border px-3 text-sm font-medium hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-50">Reconsiderar</button> : <button type="button" disabled={loading || saving} onClick={() => void review(candidate.candidateRef)} className="min-h-11 cursor-pointer rounded-md bg-orange-600 px-3 text-sm font-semibold text-white hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-50">{candidate.decision === "MERGE_IN_PROGRESS" ? "Retomar fusión" : "Revisar datos"}</button>}</div></li>)}</ul>
    {nextCursor ? <button type="button" disabled={loading || saving} onClick={() => void load(true)} className="min-h-11 rounded-md border px-3 text-sm font-medium">Ver más</button> : null}
    {detail ? <div ref={detailBox} role="dialog" aria-modal="false" aria-labelledby="link-review-title" className="scroll-mt-4 space-y-3 rounded-md border-2 border-orange-300 p-4"><h3 ref={detailTitle} tabIndex={-1} id="link-review-title" className="font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500">Revisá esta ficha</h3><dl className="grid gap-2 text-sm"><div><dt className="text-[var(--text-muted)]">Nombre y apellido</dt><dd>{detail.candidate.firstName} {detail.candidate.lastName}</dd></div><div><dt className="text-[var(--text-muted)]">Correo coincidente</dt><dd>{detail.candidate.maskedEmail}</dd></div><div><dt className="text-[var(--text-muted)]">Grupo de procedencia</dt><dd>{detail.candidate.originGroup.name}{detail.candidate.originGroup.archived ? " (archivado)" : ""}</dd></div>{detail.candidate.participation ? <div><dt className="text-[var(--text-muted)]">Participación registrada</dt><dd>{detail.candidate.participation.seasonName || "Temporada"} · {detail.candidate.participation.status}</dd></div> : null}</dl>{detail.candidate.mergeInProgress ? <p className="text-sm leading-6 text-[var(--text-muted)]">Esta fusión ya fue confirmada. Retomarla consulta y completa la misma operación; no crea otra ni repite efectos.</p> : detail.candidate.decision === "RECOGNIZED_PENDING_MERGE" ? <p className="text-sm leading-6 text-[var(--text-muted)]">La ficha ya fue reconocida. Ahora podés revisar y confirmar la fusión sin perder historia ni economía, o descartarla mientras la operación no haya comenzado.</p> : <p className="text-sm leading-6 text-[var(--text-muted)]">Si ya tenés ficha personal, reconocer ésta la dejará lista para revisar su fusión.</p>}<div className="flex flex-wrap gap-2"><button type="button" disabled={saving} onClick={() => setDetail(undefined)} className="min-h-11 rounded-md border px-3 text-sm font-medium">Ahora no</button>{detail.candidate.mergeInProgress ? process.env.NEXT_PUBLIC_ENABLE_IUX11C_MERGE === "true" ? <button type="button" disabled={saving} onClick={() => setMergeOpen(true)} className="min-h-11 rounded-md bg-orange-600 px-3 text-sm font-semibold text-white">Retomar fusión</button> : null : detail.candidate.decision !== "RECOGNIZED_PENDING_MERGE" ? <><button type="button" disabled={saving} onClick={openReject} className="min-h-11 rounded-md border border-red-300 px-3 text-sm font-medium text-red-800">Esta ficha no es mía</button><button type="button" disabled={saving} onClick={() => void recognize()} className="min-h-11 rounded-md bg-orange-600 px-3 text-sm font-semibold text-white">Reconocer ficha</button></> : <><button type="button" disabled={saving} onClick={openReject} className="min-h-11 rounded-md border border-red-300 px-3 text-sm font-medium text-red-800">Esta ficha no es mía</button>{process.env.NEXT_PUBLIC_ENABLE_IUX11C_MERGE === "true" ? <button type="button" disabled={saving} onClick={() => setMergeOpen(true)} className="min-h-11 rounded-md bg-orange-600 px-3 text-sm font-semibold text-white">Revisar fusión</button> : <p className="text-sm text-[var(--text-muted)]">La fusión todavía no está habilitada en este entorno.</p>}</>}</div></div> : null}
    </div>
    {mergeOpen && detail ? <PersonMergeWizard candidateRef={detail.candidate.candidateRef} expectedEmailRevision={detail.candidate.emailRevision} recoveryOnly={detail.candidate.mergeInProgress === true} onClose={() => setMergeOpen(false)} onCompleted={async () => { await onAdopted(); await load(false); }} /> : null}
    {rejectOpen && detail ? <ConfirmationDialog title="Descartar esta sugerencia" description="La ficha se retirará de tus sugerencias y podrás reconsiderarla desde Descartadas. No se elimina la ficha, sus Membresías ni su historia." confirmLabel="Sí, esta ficha no es mía" busyLabel="Descartando…" busy={saving} error={rejectError} onCancel={closeReject} onConfirm={() => void reject()} /> : null}
  </section>;
}
