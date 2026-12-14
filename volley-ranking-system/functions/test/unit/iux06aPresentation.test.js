"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "../../../..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("IUX-06A comparte Explorar entre navegación móvil y sidebar con ruta activa específica", async () => {
  const definition = read("volley-ranking-frontend/src/lib/navigation/accountNavigation.ts");
  const navbar = read("volley-ranking-frontend/src/components/layout/Navbar.tsx");
  const sidebar = read("volley-ranking-frontend/src/components/layout/AppSidebar.tsx");
  assert.match(definition, /label: "Explorar grupos", href: "\/dashboard\/groups\/explore"/);
  for (const source of [navbar, sidebar]) {
    assert.match(source, /visibleAccountNavigationItems/);
    assert.match(source, /getActiveNavigationHref/);
  }
  const { getActiveNavigationHref } = await import("../../../../volley-ranking-frontend/src/lib/navigation/activeRoute.mjs");
  assert.equal(getActiveNavigationHref("/dashboard/groups/explore", ["/dashboard/groups", "/dashboard/groups/explore"]), "/dashboard/groups/explore");
});

test("IUX-06A presenta estado pendiente autónomo y enlaza al detalle canónico sin consulta por tarjeta", () => {
  const page = read("volley-ranking-frontend/src/app/(protected)/dashboard/groups/explore/page.tsx");
  const service = read("volley-ranking-frontend/src/services/groupsService.ts");
  assert.match(page, /group\.ownRequestStatus === "pending"/);
  assert.match(page, /Tu solicitud de ingreso está pendiente/);
  assert.match(page, />Ver solicitud</);
  assert.match(page, /\/join\/groups\/\$\{group\.id\}\?source=explore/);
  assert.match(service, /ownRequestStatus: "pending" \| "none" \| "unavailable"/);
  assert.doesNotMatch(page, /getMyCurrentGroupJoinRequest|groupJoinRequestsService/);
});

test("IUX-06A conserva la navegación de Grupo e IUX-06D compone Economía con destinos autorizados", () => {
  const groupNavigation = read("volley-ranking-frontend/src/components/groups/GroupContextNavigation.tsx");
  const economy = read("volley-ranking-frontend/src/app/(protected)/dashboard/groups/[groupId]/economy/page.tsx");
  const economyTabs = read("volley-ranking-frontend/src/components/groups/GroupEconomyTabs.tsx");
  assert.match(groupNavigation, /flex-wrap/);
  assert.match(groupNavigation, /aria-current/);
  assert.doesNotMatch(groupNavigation, /overflow-x-auto|<select/);

  assert.match(economy, /import \{ GroupEconomyTabs, type GroupEconomyTabId \}/);
  assert.match(economy, /access\.owner \|\| access\.treasury \|\| access\.record\) \? \[\{ id: "debts"/);
  assert.match(economy, /access\.owner \|\| access\.review\) \? \[\{ id: "notices"/);
  assert.match(economy, /access\.owner \|\| access\.treasury\) \? \[\{ id: "history"/);
  assert.match(economy, /access\.owner \? \[\{ id: "concepts"/);
  const orderedDestinations = ["debts", "notices", "history", "concepts"]
    .map((id) => economy.indexOf(`id: "${id}"`));
  assert.ok(orderedDestinations.every((position) => position >= 0));
  assert.deepEqual([...orderedDestinations].sort((left, right) => left - right), orderedDestinations);
  assert.match(economy, /<GroupEconomyTabs tabs=\{tabs\} activeTab=\{tab\} \/>/);
  assert.match(economy, /role="tabpanel"/);
  assert.match(economy, /aria-labelledby=\{`group-economy-tab-/);
  assert.match(economy, /min-w-0 overflow-hidden/);
  assert.doesNotMatch(economy, /overflow-x-auto/);

  assert.match(economyTabs, /"concepts" \| "debts" \| "notices" \| "history"/);
  for (const marker of ["role=\"tablist\"", "role=\"tab\"", "aria-selected", "aria-controls", "focus-visible:outline-orange-500"]) {
    assert.match(economyTabs, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  for (const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) assert.match(economyTabs, new RegExp(`event\\.key === "${key}"`));
  assert.match(economyTabs, /href=\{`\?tab=\$\{item\.id\}`\}/);
  assert.match(economyTabs, /router\.push\(`\?tab=\$\{tabs\[next\]\.id\}`/);
  assert.match(economyTabs, /queueMicrotask\(\(\) => tabRefs\.current\[next\]\?\.focus\(\)\)/);
});
