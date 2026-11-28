const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { buildPages } = require("../../scripts/build-pages");

const JSON_NAMES = [
  "aplicacao.json", "dashboard-geral.json", "parametros-minimos.json",
  "formalizacao-profor.json", "orcamento-2026.json", "contatos.json",
  "resumo-publicacao.json"
];

function write(root, relative, content) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function fixture(t) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "fomento-pages-test-"));
  const root = path.join(temporary, "source");
  fs.mkdirSync(root);
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

  const assets = {
    "index.html": "<!doctype html><title>Synthetic fixture</title>",
    "backend/services/data-service.js": "export const source = 'synthetic';\n",
    "backend/services/analytics.js": "export const total = 1;\n",
    "frontend/js/app.js": "import './core/view.js';\n",
    "frontend/js/core/view.js": "export const view = 'synthetic';\n",
    "frontend/css/app.css": "body { color: #123; }\n",
    "frontend/assets/logo.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
    "frontend/assets/flags/df.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
    "frontend/assets/fixture.png": Buffer.from([137, 80, 78, 71])
  };
  for (const [relative, content] of Object.entries(assets)) write(root, relative, content);

  const syntheticJson = {
    "aplicacao.json": { dadosBase: [{ uf: "DF", objeto: "Synthetic item" }] },
    "dashboard-geral.json": { dadosBase: [{ uf: "DF", objeto: "Synthetic item" }] },
    "parametros-minimos.json": { respostas: [{ uf: "DF" }], diagnostico: {} },
    "formalizacao-profor.json": { propostas: [{ uf: "DF" }] },
    "orcamento-2026.json": { itens: [{ uf: "DF", valorPrevisto: 1 }] },
    "contatos.json": { cadastroPorUf: [{ uf: "DF", orgao: "Synthetic institution" }], pessoasPorUf: [] },
    "resumo-publicacao.json": { arquivos: JSON_NAMES.filter((name) => name !== "resumo-publicacao.json") }
  };
  for (const [name, content] of Object.entries(syntheticJson)) {
    write(root, `frontend/data/publicados/${name}`, JSON.stringify(content));
  }

  // Exercise the real validator code against synthetic data only.
  write(root, "scripts/validar-json-publicados.js", fs.readFileSync(path.join(__dirname, "../../scripts/validar-json-publicados.js")));
  return { root, temporary, assets };
}

function filesAt(root, relative = "") {
  return fs.readdirSync(path.join(root, relative), { withFileTypes: true })
    .flatMap((entry) => {
      const child = relative ? `${relative}/${entry.name}` : entry.name;
      return entry.isDirectory() ? filesAt(root, child) : [child];
    }).sort();
}

test("Pages build preserves allowed paths and bytes and exactly seven JSON snapshots", (t) => {
  const { root, assets } = fixture(t);
  const result = buildPages({ sourceRoot: root });
  const expected = [...Object.keys(assets), ...JSON_NAMES.map((name) => `frontend/data/publicados/${name}`)].sort();
  assert.deepEqual(filesAt(result.outputDir), expected);
  assert.equal(result.fileCount, expected.length);
  for (const relative of expected) {
    assert.deepEqual(fs.readFileSync(path.join(result.outputDir, relative)), fs.readFileSync(path.join(root, relative)));
  }
});

test("Pages build excludes hidden, raw, private, archive, database and unexpected files", (t) => {
  const { root } = fixture(t);
  const excluded = [
    ".env", "backend/data/private.json", "backend/db/database.js", "Planilhas/raw.xlsx",
    "frontend/.env", "frontend/private/client.js", "frontend/data/raw.json",
    "frontend/data/publicados/unexpected.json", "frontend/data/publicados/.hidden.json",
    "frontend/js/raw/dump.js", "frontend/js/.hidden/config.js", "frontend/js/config.json",
    "frontend/js/app.js.map", "frontend/js/core/private.txt", "frontend/css/export.csv",
    "frontend/assets/private/photo.png", "frontend/assets/.hidden.png",
    "frontend/assets/export.json", "frontend/assets/archive.zip", "frontend/assets/data.sqlite",
    "frontend/assets/debug.log", "frontend/assets/raw.csv", "frontend/assets/raw.xlsx",
    "frontend/assets/flags/raw.json"
  ];
  for (const relative of excluded) write(root, relative, "synthetic private fixture");
  const result = buildPages({ sourceRoot: root });
  for (const relative of excluded) assert.equal(fs.existsSync(path.join(result.outputDir, relative)), false, relative);
});

test("manifest paths cannot add traversal or absolute paths to the artifact", (t) => {
  const { root, temporary } = fixture(t);
  const outside = path.join(temporary, "outside.json");
  fs.writeFileSync(outside, "synthetic outside marker");
  write(root, "frontend/data/publicados/resumo-publicacao.json", JSON.stringify({
    arquivos: [...JSON_NAMES.filter((name) => name !== "resumo-publicacao.json"), "../../outside.json", outside]
  }));
  const result = buildPages({ sourceRoot: root });
  assert.equal(filesAt(result.outputDir).some((name) => name.endsWith("outside.json")), false);
  assert.equal(fs.readFileSync(outside, "utf8"), "synthetic outside marker");
});

test("Pages build rejects source symlinks, including unexpected file types", (t) => {
  const { root, temporary } = fixture(t);
  const outside = path.join(temporary, "outside.txt");
  fs.writeFileSync(outside, "synthetic outside marker");
  fs.symlinkSync(outside, path.join(root, "frontend/assets/private.txt"));
  assert.throws(() => buildPages({ sourceRoot: root }), /symbolic link/i);
  assert.equal(fs.existsSync(path.join(root, "_site")), false);
});

test("Pages build rejects symlinked source directory ancestors", (t) => {
  const { root, temporary } = fixture(t);
  const moved = path.join(temporary, "moved-data");
  fs.renameSync(path.join(root, "frontend/data"), moved);
  fs.symlinkSync(moved, path.join(root, "frontend/data"), "junction");
  assert.throws(() => buildPages({ sourceRoot: root }), /symbolic link/i);
  assert.equal(fs.existsSync(path.join(root, "_site")), false);
});

test("Pages build refuses source-overwrite, traversal and external output directories", (t) => {
  const { root, temporary } = fixture(t);
  const original = fs.readFileSync(path.join(root, "index.html"));
  for (const outputDir of [root, path.join(root, "frontend"), path.join(root, "_site/../backend"), path.join(temporary, "outside")]) {
    assert.throws(() => buildPages({ sourceRoot: root, outputDir }), /output.*_site/i);
  }
  assert.deepEqual(fs.readFileSync(path.join(root, "index.html")), original);
  assert.equal(fs.existsSync(path.join(temporary, "outside")), false);
});

test("Pages build refuses a symlinked output without changing its target", (t) => {
  const { root, temporary } = fixture(t);
  const outside = path.join(temporary, "outside");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "keep.txt"), "synthetic marker");
  fs.symlinkSync(outside, path.join(root, "_site"), "junction");
  assert.throws(() => buildPages({ sourceRoot: root }), /symbolic link/i);
  assert.equal(fs.readFileSync(path.join(outside, "keep.txt"), "utf8"), "synthetic marker");
});

test("Pages build replaces the previous artifact without retaining stale files", (t) => {
  const { root } = fixture(t);
  write(root, "_site/.env", "synthetic stale marker");
  write(root, "_site/backend/data/private.json", "synthetic stale marker");
  write(root, "_site/frontend/js/obsolete.js", "synthetic stale marker");
  write(root, "_site/index.html", "old artifact");
  const result = buildPages({ sourceRoot: root });
  const files = filesAt(result.outputDir);
  assert.equal(files.includes(".env"), false);
  assert.equal(files.includes("backend/data/private.json"), false);
  assert.equal(files.includes("frontend/js/obsolete.js"), false);
  assert.equal(fs.readFileSync(path.join(result.outputDir, "index.html"), "utf8"), fs.readFileSync(path.join(root, "index.html"), "utf8"));
  assert.equal(fs.readdirSync(root).some((name) => name.startsWith(".pages-build-")), false);
});

test("invalid published JSON prevents assembly and preserves the previous artifact", (t) => {
  const { root } = fixture(t);
  write(root, "frontend/data/publicados/orcamento-2026.json", '{"invalid":');
  write(root, "_site/keep.txt", "previous artifact");
  assert.throws(() => buildPages({ sourceRoot: root }), /JSON validation failed/i);
  assert.deepEqual(filesAt(path.join(root, "_site")), ["keep.txt"]);
  assert.equal(fs.readFileSync(path.join(root, "_site/keep.txt"), "utf8"), "previous artifact");
});
