"use client";

import { useCallback, useEffect, useState } from "react";
import PersonBootstrapForm from "@/components/person/PersonBootstrapForm";
import { GroupPageShell } from "@/components/groups/GroupPageShell";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { usePerson } from "@/hooks/usePerson";
import { DiscoverabilityPreference } from "@/components/person/DiscoverabilityPreference";
import { AdministrativePersonLinkingSection } from "@/components/person/AdministrativePersonLinkingSection";
import { useAuthContext } from "@/components/providers/AuthProvider";
import type { AdministrativePersonLinkPresence } from "@/types/AdministrativePersonLink";

const unknownPresence: AdministrativePersonLinkPresence = { pending: "UNKNOWN", pendingMerge: "UNKNOWN", coverage: "PARTIAL" };

export default function MyPersonPage() {
  const { person, personStatus, personError, personOutcome, refreshMyPerson, retryPerson } = usePerson();
  const { account } = useAuthContext();
  const [linkPresence, setLinkPresence] = useState<AdministrativePersonLinkPresence>(unknownPresence);
  const [reviewRequest, setReviewRequest] = useState(0);
  const recordPresence = useCallback((presence: AdministrativePersonLinkPresence) => setLinkPresence(presence), []);

  useEffect(() => {
    void refreshMyPerson().catch(() => undefined);
  }, [refreshMyPerson]);

  return (
    <GroupPageShell
      backHref="/profile/info"
      title="Ficha personal"
      description="Tu ficha personal te permite participar en grupos y consultar tus obligaciones y pagos."
      actions={<RefreshButton loading={personStatus === "loading"} onClick={() => void refreshMyPerson().catch(() => undefined)} label="Actualizar ficha personal" />}
    >
      <section className="w-full max-w-2xl space-y-5">

      {(personStatus === "idle" || personStatus === "loading") && (
        <p className="rounded-md border border-[var(--border)] p-5 text-sm">Cargando tu ficha…</p>
      )}

      {personStatus === "empty" && <div className="space-y-4"><p className="text-sm leading-6 text-[var(--text-muted)]">Tu ficha personal te permite participar en grupos y consultar tus obligaciones y pagos. Crear la ficha no te incorpora automáticamente a ningún Grupo.</p>{linkPresence.pending === "PRESENT" ? <aside className="rounded-xl border border-blue-300 bg-blue-50 p-4 text-sm text-blue-950"><p>Hay una o más fichas que podrían ser tuyas. Revisalas antes de crear una nueva; si alguna te corresponde, podés usarla como tu ficha personal.</p><button type="button" onClick={() => setReviewRequest((value) => value + 1)} className="mt-3 min-h-11 cursor-pointer rounded-lg border border-blue-500 px-4 py-2 font-semibold hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500">Revisar fichas</button></aside> : null}<PersonBootstrapForm /></div>}

      {personStatus === "ready" && person && (
        <div className="space-y-3 rounded-md border border-[var(--border)] bg-[var(--background)] p-5 sm:p-6">
          <p role="status" className="text-sm font-medium text-emerald-700">
            {personOutcome === "created" ? "Tu ficha fue creada correctamente." : "Esta es tu ficha vinculada."}
          </p>
          <div>
            <p className="text-xs text-[var(--text-muted)]">Nombre y apellido</p>
            <p className="text-lg font-semibold">{person.firstName} {person.lastName}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)]">Email de contacto</p>
            <p>{person.contactEmail}</p>
          </div>
        </div>
      )}
      {personStatus === "ready" && person ? <DiscoverabilityPreference key={person.personId} /> : null}
      {(personStatus === "error" || personStatus === "inconsistent" || personStatus === "sessionInvalid") && (
        <div role="alert" className="space-y-3 rounded-md border border-red-200 bg-red-50 p-5 text-red-900">
          <p>{personError}</p>
          {personStatus === "error" && (
            <button type="button" onClick={retryPerson} className="rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white">
              Intentar nuevamente
            </button>
          )}
        </div>
      )}
      {account ? <AdministrativePersonLinkingSection key={account.userId} accountId={account.userId} onAdopted={refreshMyPerson} onPresenceChange={recordPresence} reviewRequest={reviewRequest} /> : null}
      </section>
    </GroupPageShell>
  );
}
