"use strict";

const { validId, IdentityMergeIncompatibleStateError } = require("../domain/personMerge");

function assertExpected(source, expected) {
  if (source.identityRevision !== expected.identityRevision || source.sourceCount !== expected.sourceCount
    || source.sourceRevision !== expected.sourceRevision) {
    throw new IdentityMergeIncompatibleStateError("Canonical source changed; inspect again with a new generation");
  }
}

function createIdentityResourceReprojection({ source, projector, authorize, beforeFinalValidation = async () => {} }) {
  if (!source?.snapshot || !projector?.inspect || !projector?.begin || !projector?.writePage || !projector?.complete
    || typeof authorize !== "function" || typeof beforeFinalValidation !== "function") {
    throw new TypeError("reprojection dependencies are required");
  }

  async function inspect({ operatorId, projectId, accountId, resourceType, mode = "inspect" }) {
    if (!validId(accountId) || !validId(resourceType) || !["inspect", "dry-run"].includes(mode)) {
      throw new TypeError("valid inspect scope is required");
    }
    await authorize({ operatorId, projectId, action: mode === "dry-run" ? "DRY_RUN" : "INSPECT" });
    const [canonical, current] = await Promise.all([source.snapshot({ accountId, resourceType }), projector.inspect({ accountId, resourceType })]);
    const value = current.value;
    const equivalent = Boolean(value && value.state === "READY" && value.identityRevision === canonical.identityRevision
      && value.sourceCount === canonical.sourceCount && value.sourceRevision === canonical.sourceRevision);
    return Object.freeze({ mode, projectId, accountId, resourceType, identityRevision: canonical.identityRevision,
      sourceRevision: canonical.sourceRevision, sourceCount: canonical.sourceCount, identityState: canonical.identityState,
      sourceBytes: canonical.sourceBytes,
      currentState: value?.state || "MISSING", currentGenerationId: value?.generationId || null,
      coverageRevision: Number.isSafeInteger(value?.coverageRevision) ? value.coverageRevision : 0,
      outcome: equivalent ? "READY_CURRENT" : "REPROJECTION_REQUIRED", reads: canonical.reads + current.reads, writes: 0 });
  }

  async function execute({ operatorId, projectId, accountId, resourceType, generationId, identityRevision,
    sourceRevision, sourceCount, offset = 0, expectedCoverageRevision = null, expectedGenerationId = null, pageSize = 20 }) {
    if (![accountId, resourceType, generationId].every(validId) || !Number.isSafeInteger(identityRevision)
      || typeof sourceRevision !== "string" || !Number.isSafeInteger(sourceCount) || sourceCount < 0
      || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 20) {
      throw new TypeError("valid reprojection command is required");
    }
    await authorize({ operatorId, projectId, action: "REPROJECT" });
    const expected = { identityRevision, sourceRevision, sourceCount };
    const canonical = await source.snapshot({ accountId, resourceType }); assertExpected(canonical, expected);
    const begun = await projector.begin({ accountId, resourceType, identityRevision, generationId, sourceRevision,
      sourceCount, expectedCoverageRevision, expectedGenerationId });
    if (begun.state === "READY") return Object.freeze({ status: "READY", done: true, nextOffset: sourceCount,
      coverageRevision: begun.coverageRevision, reads: canonical.reads + begun.reads, writes: 0,
      sourceBytes: canonical.sourceBytes, pageBytes: 0, recovered: true });
    if (begun.nextOffset > offset) return Object.freeze({ status: "REPROJECTING", done: false,
      nextOffset: begun.nextOffset, coverageRevision: begun.coverageRevision,
      reads: canonical.reads + begun.reads, writes: begun.writes, sourceBytes: canonical.sourceBytes,
      pageBytes: 0, recovered: true });
    const effectiveOffset = offset;
    const items = canonical.items.slice(effectiveOffset, effectiveOffset + pageSize);
    const page = await projector.writePage({ accountId, resourceType, identityRevision, generationId,
      sourceRevision, offset: effectiveOffset, items });
    let done = page.nextOffset === sourceCount; let completion = null; let validationReads = 0;
    if (done) {
      await beforeFinalValidation({ accountId, resourceType, generationId });
      const finalSource = await source.snapshot({ accountId, resourceType }); validationReads = finalSource.reads;
      assertExpected(finalSource, expected);
      completion = await projector.complete({ accountId, resourceType, identityRevision, generationId, sourceRevision });
    }
    return Object.freeze({ status: done ? "READY" : "REPROJECTING", done, nextOffset: page.nextOffset,
      coverageRevision: begun.coverageRevision,
      reads: canonical.reads + begun.reads + page.reads + validationReads + (completion?.reads || 0),
      writes: begun.writes + page.writes + (completion?.writes || 0), sourceBytes: canonical.sourceBytes,
      pageBytes: Buffer.byteLength(JSON.stringify(items), "utf8"),
      recovered: begun.recovered || page.recovered || Boolean(completion?.recovered) });
  }

  return Object.freeze({ execute, inspect });
}

module.exports = { assertExpected, createIdentityResourceReprojection };
