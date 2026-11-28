const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const PROJECT_ROOT = path.join(__dirname, "..");
const PUBLISHED_JSON = Object.freeze([
  "aplicacao.json",
  "dashboard-geral.json",
  "parametros-minimos.json",
  "formalizacao-profor.json",
  "orcamento-2026.json",
  "contatos.json",
  "resumo-publicacao.json"
]);

// File/directory selection is explicit. A publication manifest cannot add paths.
// New frontend subdirectories require a reviewed change here.
const REQUIRED_FILES = Object.freeze([
  "index.html",
  "backend/services/data-service.js",
  "backend/services/analytics.js",
  ...PUBLISHED_JSON.map((name) => `frontend/data/publicados/${name}`)
]);
const IMAGE_FONT_EXTENSIONS = Object.freeze([
  ".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico",
  ".woff", ".woff2", ".ttf", ".otf"
]);
const DIRECTORIES = Object.freeze([
  { relative: "frontend/js", extensions: [".js"], required: true },
  { relative: "frontend/js/core", extensions: [".js"] },
  { relative: "frontend/css", extensions: [".css"], required: true },
  { relative: "frontend/assets", extensions: IMAGE_FONT_EXTENSIONS, required: true },
  { relative: "frontend/assets/flags", extensions: [".svg"] }
]);

function statIfPresent(filename) {
  try {
    return fs.lstatSync(filename);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function assertSourceEntry(root, relative, { directory = false, optional = false } = {}) {
  const parts = relative.split("/");
  if (path.isAbsolute(relative) || relative.includes("\\") || parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Invalid relative source path.");
  }

  let current = root;
  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    const stat = statIfPresent(current);
    if (!stat && optional) return null;
    if (!stat) throw new Error(`Missing required source: ${relative}`);
    if (stat.isSymbolicLink()) throw new Error(`Source symbolic link rejected: ${relative}`);
    const needsDirectory = index < parts.length - 1 || directory;
    if (needsDirectory ? !stat.isDirectory() : !stat.isFile()) {
      throw new Error(`Unexpected source file type: ${relative}`);
    }
  }
  return current;
}

function collectFiles(root) {
  const files = [...REQUIRED_FILES];
  for (const relative of files) assertSourceEntry(root, relative);

  for (const rule of DIRECTORIES) {
    const directory = assertSourceEntry(root, rule.relative, { directory: true, optional: !rule.required });
    if (!directory) continue;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      // Reject links before extension/hidden-name filtering, including links
      // with names that otherwise would not be copied.
      if (entry.isSymbolicLink()) throw new Error(`Source symbolic link rejected: ${rule.relative}/${entry.name}`);
      if (entry.name.startsWith(".") || entry.isDirectory()) continue;
      if (!rule.extensions.includes(path.extname(entry.name).toLowerCase())) continue;
      const relative = `${rule.relative}/${entry.name}`;
      assertSourceEntry(root, relative);
      files.push(relative);
    }
  }
  return files.sort();
}

function assertOutput(root, outputDir) {
  const expected = path.join(root, "_site");
  const resolved = outputDir === undefined ? expected : path.resolve(root, outputDir);
  if (resolved !== expected) throw new Error("Output must be the source root's _site directory.");
  const stat = statIfPresent(resolved);
  if (stat?.isSymbolicLink()) throw new Error("Output symbolic link rejected.");
  if (stat && !stat.isDirectory()) throw new Error("Output _site must be a directory.");
  return resolved;
}

function validatePublishedJson(root) {
  const validator = assertSourceEntry(root, "scripts/validar-json-publicados.js");
  const validation = spawnSync(process.execPath, [validator], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30_000
  });
  if (validation.error || validation.status !== 0) {
    // The underlying validator can include data values in errors. Keep build
    // logs limited to status; the operator can inspect validation privately.
    throw new Error("Published JSON validation failed. Inspect npm run validar:json in a private environment.");
  }
}

function buildPages({ sourceRoot = PROJECT_ROOT, outputDir } = {}) {
  const source = path.resolve(sourceRoot);
  const sourceStat = statIfPresent(source);
  if (sourceStat?.isSymbolicLink()) throw new Error("Source root symbolic link rejected.");
  if (!sourceStat?.isDirectory()) throw new Error("Source root must be an existing directory.");
  const root = fs.realpathSync(source);
  const output = assertOutput(root, outputDir);
  const files = collectFiles(root);
  validatePublishedJson(root);

  const staging = fs.mkdtempSync(path.join(root, ".pages-build-"));
  try {
    for (const relative of files) {
      const input = assertSourceEntry(root, relative);
      const target = path.join(staging, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(input, target, fs.constants.COPYFILE_EXCL);
    }
    // Recheck immediately before deleting an existing output. Never follow a
    // linked _site into the source tree or an unrelated directory.
    assertOutput(root, output);
    fs.rmSync(output, { recursive: true, force: true });
    fs.renameSync(staging, output);
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }

  // Selection and shape validation do not approve the contents for disclosure.
  return { outputDir: output, fileCount: files.length };
}

if (require.main === module) {
  try {
    if (process.argv.length > 2) throw new Error("This build does not accept path or output arguments.");
    const result = buildPages();
    console.log(`Pages artifact assembled in _site (${result.fileCount} files). JSON contents still require publication review.`);
  } catch (error) {
    console.error(`Pages build failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { buildPages };
