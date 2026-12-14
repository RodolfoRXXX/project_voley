"use strict";

const crypto = require("node:crypto");

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function manifestPayload(value) {
  const unsigned = { ...value };
  delete unsigned.authentication;
  return canonical(unsigned);
}

function validKey(key) {
  return Buffer.isBuffer(key) ? key.length >= 32 : typeof key === "string" && Buffer.byteLength(key) >= 32;
}

function authenticateRemoteManifest(value, key) {
  if (!validKey(key)) throw new Error("REMOTE_MANIFEST_KEY_NOT_CONFIGURED");
  if (value?.schemaVersion !== 2 || value?.environment !== "PREPRODUCTION") throw new Error("REMOTE_MANIFEST_INCOMPATIBLE");
  value.authentication = { algorithm: "HMAC-SHA256", digest: crypto.createHmac("sha256", key).update(manifestPayload(value)).digest("base64url") };
  return value;
}

function verifyRemoteManifest(value, key, expected) {
  if (!validKey(key)) throw new Error("REMOTE_MANIFEST_KEY_NOT_CONFIGURED");
  if (!value || value.schemaVersion !== 2 || value.environment !== "PREPRODUCTION"
    || value.projectId !== expected.projectId || value.principalHash !== expected.principalHash
    || value.sourceSha !== expected.sourceSha || value.command !== expected.command || value.action !== expected.action
    || canonical(value.target) !== canonical(expected.target)) throw new Error("REMOTE_MANIFEST_INCOMPATIBLE");
  const supplied = value.authentication?.digest;
  const expectedDigest = crypto.createHmac("sha256", key).update(manifestPayload(value)).digest("base64url");
  if (value.authentication?.algorithm !== "HMAC-SHA256" || typeof supplied !== "string"
    || supplied.length !== expectedDigest.length || !crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expectedDigest))) {
    throw new Error("REMOTE_MANIFEST_AUTHENTICATION_INVALID");
  }
  return true;
}

module.exports = { authenticateRemoteManifest, canonical, manifestPayload, verifyRemoteManifest };
