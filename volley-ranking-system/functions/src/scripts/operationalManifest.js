"use strict";

const crypto = require("node:crypto");

function manifestHash(value) {
  const unsigned = { ...value };
  delete unsigned.manifestHash;
  return crypto.createHash("sha256").update(JSON.stringify(unsigned)).digest("hex");
}

function sealManifest(value) {
  value.manifestHash = manifestHash(value);
  return value;
}

function validManifestSeal(value) {
  return typeof value?.manifestHash === "string" && value.manifestHash === manifestHash(value);
}

module.exports = { manifestHash, sealManifest, validManifestSeal };
