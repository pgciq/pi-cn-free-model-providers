import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const extensionPath = new URL("../pi-cn-free-model-providers-ext.mjs", import.meta.url);
const source = readFileSync(extensionPath, "utf8");

// This is a regression test for the 1.0.25 crash. Pi's extension API is
// registerProvider(providerId, config); the native API is a different API.
test("registers providers through the extension API", () => {
  assert.match(source, /pi\.registerProvider\(id,\s*\{/);
  assert.doesNotMatch(source, /pi\.registerProvider\(provider\s*\)/);
  assert.match(source, /api:\s*["']openai-completions["']/);
  assert.match(source, /models:\s*config\.models\s*\?\?\s*\[\]/);
});

test("all curated model entries have selector-safe id and name", () => {
  const modelArrays = [...source.matchAll(/const\s+[A-Z_]+_MODELS\s*=\s*\[([\s\S]*?)\];/g)];
  assert.ok(modelArrays.length >= 8, "expected the curated provider model arrays");
  for (const [, body] of modelArrays) {
    for (const block of body.split(/\n\s*\},\s*\n/)) {
      if (!/\bid\s*:/.test(block)) continue;
      assert.match(block, /\bid\s*:\s*["'`][^"'`]+["'`]/);
      assert.match(block, /\bname\s*:\s*["'`][^"'`]+["'`]/);
    }
  }
});

test("a successful empty live catalog removes stale curated models", () => {
  assert.match(source, /if\s*\(!liveModels\)\s*return curated;/);
  assert.match(source, /\/\/ A successful catalog response with no matching allowlisted models[\s\S]*?return kept;/);
  assert.match(source, /sensenova:\s*curated\.sensenova\.length\s*\?\s*cache\.sensenova\s*\?\?\s*curated\.sensenova\s*:\s*curated\.sensenova/);
  assert.match(source, /nvidia:\s*curated\.nvidia\.length\s*\?\s*cache\.nvidia\s*\?\?\s*curated\.nvidia\s*:\s*curated\.nvidia/);
});

test("AMD catalog models carry non-zero catalog prices", () => {
  const match = source.match(/const AMD_MODELS = \[([\s\S]*?)\n\];/);
  assert.ok(match, "expected AMD model catalog");
  const costs = [...match[1].matchAll(/cost:\s*\{\s*input:\s*([\d.]+),\s*output:\s*([\d.]+)/g)];
  assert.equal(costs.length, 4, "expected the four currently priced AMD catalog entries");
  for (const [, input, output] of costs) {
    assert.ok(Number(input) > 0 && Number(output) > 0, "AMD catalog prices should not be zero");
  }
});

test("Agnes Image 2.5 Flash uses the native image-generation model registration", () => {
  const match = source.match(/const AGNES_MODELS = \[([\s\S]*?)\n\];/);
  assert.ok(match, "expected Agnes model catalog");
  assert.match(match[1], /id:\s*["']agnes-image-2\.1-flash["'][\s\S]*?opencodeImageModel:\s*true/);
  assert.doesNotMatch(match[1], /id:\s*["']agnes-image-2\.5-flash["']/);
});

test("Cloudflare catalog excludes models reported missing from the official directory", () => {
  const match = source.match(/const CLOUDFLARE_MODELS = \[([\s\S]*?)\n\];/);
  assert.ok(match, "expected Cloudflare model catalog");
  assert.doesNotMatch(match[1], /qwen3-30b-a3b-fp8|deepseek-r1-distill-qwen-32b/);
});

test("SenseNova catalog does not register models without verified pricing", () => {
  assert.match(source, /const SENSENOVA_MODELS = \[\s*\];/, "unpriced SenseNova models should not be registered");
});

test("extension passes Node syntax validation", () => {
  execFileSync(process.execPath, ["--check", filePath(extensionPath)], { stdio: "pipe" });
});

function filePath(url) {
  return fileURLToPath(url);
}
