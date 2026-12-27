import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function loadSaveProviderKey(hasTauri, invoke) {
  const source = readFileSync(new URL("../../src/lib/provider-key.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, {
    exports,
    require: (name) => {
      if (name === "@tauri-apps/api/core") return { invoke };
      if (name === "./tauri") return { HAS_TAURI: hasTauri };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return exports.saveProviderKey;
}

test("saves provider credentials only through the native keychain command", async () => {
  const calls = [];
  const save = loadSaveProviderKey(true, async (...args) => { calls.push(args); });
  await save("gemini", "test-key");
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "set_provider_api_key");
  assert.equal(calls[0][1].providerId, "gemini");
  assert.equal(calls[0][1].apiKey, "test-key");
});

test("propagates keychain failures instead of falling back to renderer storage", async () => {
  const save = loadSaveProviderKey(true, async () => { throw new Error("keychain unavailable"); });
  await assert.rejects(save("gemini", "test-key"), /keychain unavailable/);
});

test("rejects browser-only storage without calling the native command", async () => {
  let called = false;
  const save = loadSaveProviderKey(false, async () => { called = true; });
  await assert.rejects(save("gemini", "test-key"), /desktop app/);
  assert.equal(called, false);
});
