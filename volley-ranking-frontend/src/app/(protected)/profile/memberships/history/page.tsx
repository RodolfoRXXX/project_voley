"use client";

import { OwnGroupMembershipHistoryView } from "@/components/memberships/OwnGroupMembershipHistoryView";
import { GroupPageShell } from "@/components/groups/GroupPageShell";
import { PersonRequiredNotice } from "@/components/person/PersonRequiredNotice";
import { usePerson } from "@/hooks/usePerson";

export default function GroupMembershipHistoryPage() {
  const { personStatus, personError } = usePerson();
  return <GroupPageShell backHref="/profile/info" title="Historial de grupos" description="Membresías finalizadas, separadas por Grupo y Temporada. El archivo de un Grupo no finaliza por sí solo una Membresía."><section className="w-full max-w-2xl">{personStatus === "idle" || personStatus === "loading" ? <p role="status" className="rounded-xl border p-4">Verificando tu ficha personal…</p> : null}{personStatus === "empty" ? <PersonRequiredNotice message="Necesitás completar tu ficha personal para consultar tu historial de grupos." /> : null}{personStatus === "ready" ? <OwnGroupMembershipHistoryView available /> : null}{["error", "inconsistent", "sessionInvalid"].includes(personStatus) ? <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-5 text-red-900">{personError ?? "No pudimos verificar la vinculación de tu ficha personal."}</div> : null}</section></GroupPageShell>;
}
