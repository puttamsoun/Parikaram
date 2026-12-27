import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function loadStream(listen, timers = { setTimeout, clearTimeout }) {
  const source = readFileSync(new URL("../../src/lib/ai-stream.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, {
    exports,
    ...timers,
    require: (name) => {
      if (name === "@tauri-apps/api/event") return { listen };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return exports.listenAiStream;
}

test("cleans up successful listeners when another registration fails", async () => {
  const closed = [];
  const listenAiStream = loadStream((name) => name === "ai-stream-done"
    ? Promise.reject(new Error("registration failed"))
    : Promise.resolve(() => closed.push(name)));
  await assert.rejects(listenAiStream("id", {}), /registration failed/);
  assert.deepEqual(closed.sort(), ["ai-stream-chunk", "ai-stream-error"]);
});

test("filters requests and releases listeners exactly once on completion", async () => {
  const callbacks = new Map();
  let closed = 0;
  const listenAiStream = loadStream((name, callback) => {
    callbacks.set(name, callback);
    return Promise.resolve(() => { closed++; });
  });
  const chunks = [];
  const done = [];
  const release = await listenAiStream("wanted", {
    onChunk: (text) => chunks.push(text),
    onDone: (text) => done.push(text),
  });
  callbacks.get("ai-stream-chunk")({ payload: { request_id: "other", delta: "no" } });
  callbacks.get("ai-stream-chunk")({ payload: { request_id: "wanted", delta: "yes" } });
  callbacks.get("ai-stream-done")({ payload: { request_id: "wanted", full_text: "yes" } });
  release();
  assert.deepEqual(chunks, ["yes"]);
  assert.deepEqual(done, ["yes"]);
  assert.equal(closed, 3);
});


test("missing terminal event times out, releases listeners and reports an error once", async () => {
  const callbacks = new Map();
  let timer;
  let closed = 0;
  const errors = [];
  const listenAiStream = loadStream((name, callback) => {
    callbacks.set(name, callback);
    return Promise.resolve(() => { closed++; });
  }, { setTimeout: (fn) => { timer = fn; return 1; }, clearTimeout: () => {} });
  await listenAiStream("request", { onError: (message) => errors.push(message) });
  callbacks.get("ai-stream-chunk")({ payload: { request_id: "request", delta: "partial" } });
  timer();
  callbacks.get("ai-stream-done")({ payload: { request_id: "request", full_text: "late" } });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /without a completion event/);
  assert.equal(closed, 3);
});

function loadCanvasPersistence() {
  const source = readFileSync(new URL("../../src/lib/canvas-persistence.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports });
  return exports.createCanvasPersistence;
}

test("failed canvas save restores persisted state and reports a warning", async () => {
  const events = [];
  const persist = loadCanvasPersistence()(
    async () => () => events.push("restore saved state"),
    (message) => events.push(message),
  );
  await persist("Saving canvas card", async () => { throw new Error("disk full"); });
  assert.match(events[0], /Saving canvas card failed: Error: disk full/);
  assert.equal(events[1], "restore saved state");
});

test("failed canvas delete does not apply success and reconciles; successful delete applies", async () => {
  const events = [];
  const persist = loadCanvasPersistence()(
    async () => () => events.push("restore"),
    (message) => events.push(message),
  );
  await persist("Deleting canvas card", async () => { throw new Error("denied"); }, () => events.push("delete"));
  assert.match(events[0], /Deleting canvas card failed/);
  assert.equal(events[1], "restore");
  assert.equal(events.includes("delete"), false);
  await persist("Deleting canvas card", async () => {}, () => events.push("delete"));
  assert.equal(events.at(-1), "delete");
});

test("canvas reconciliation waits for later queued mutations", async () => {
  const events = [];
  const persist = loadCanvasPersistence()(async () => () => events.push("restore"), () => events.push("warning"));
  const first = persist("save", async () => { throw new Error("failed"); });
  const second = persist("save", async () => { events.push("saved"); });
  await Promise.all([first, second]);
  assert.deepEqual(events, ["warning", "saved", "restore"]);
});
