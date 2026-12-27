import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../../src/lib/model-discovery.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const exports = {};
vm.runInNewContext(js, { exports });
const choose = exports.chooseDiscoveredModel;

test("selects a real discovered model instead of an unavailable default", () => {
  assert.equal(choose("local-model", "local-model", ["qwen", "llama"]), "qwen");
  assert.equal(choose("", "gpt-4o", ["gpt-4o-mini", "gpt-4o"]), "gpt-4o");
});

test("preserves manually entered IDs and existing choices", () => {
  assert.equal(choose("custom-id", "default", ["a", "b"]), "custom-id");
  assert.equal(choose("b", "default", ["a", "b"]), "b");
  assert.equal(choose("custom-id", "default", []), "custom-id");
});
