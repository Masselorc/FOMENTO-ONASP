# Development and operation

FOMENTO-ONASP has two execution paths: a static dashboard for viewing exported data and a local Node.js application for operational work. Choose the path before configuring a database. See [Architecture](ARCHITECTURE.md) for the data flows and trust boundaries.

## 1. Review the static dashboard

Static viewing does not require `npm start`, PostgreSQL, SQLite, or database credentials. The static artifact contains the HTML shell, frontend assets, published JSON snapshots, and the two browser modules under `backend/services/`.

Use the project deployment linked from the [README](../README.md), when available. The displayed records are dated snapshots, not live queries. Review [Impact evidence](IMPACT.md) for the baseline and interpretation of the published figures.

To assemble the static artifact locally, use Node.js 22 or 24 and run:

```sh
npm run build:pages
```

No `npm ci` is needed for this command. The [builder](../scripts/build-pages.js) uses built-in Node APIs, validates the existing seven JSON snapshots, and creates a fresh `_site/` from an explicit file/directory allowlist. It performs no backend startup, database connection, data regeneration, or deployment. It excludes other directories, hidden files, and unexpected file types, rejects symbolic links in considered source paths and the output root, and discards stale content from the previous artifact.

Serve only `_site/` with a local HTTP server or an editor's static-server extension configured for that directory and loopback. Do not serve the entire repository root through a generic file server: it contains material outside the public site artifact. Opening `index.html` through `file://` is not the supported path for module imports and JSON fetches.

The allowlist selects files; it does not sanitize the contents of allowed JavaScript, SVG, or JSON files. Passing the build is not approval to disclose every data value. Adding a new frontend directory requires a reviewed update to the builder's allowlist.

The browser still loads third-party assets from CDNs. A static preview is therefore not a fully offline application. Missing CDN access can affect tables, charts, icons, spreadsheet parsing, or PDF export even when the local JSON files are present.

## 2. Local backend prerequisites

Use local operation only with a database and input files that you are authorized to process.

| Requirement | Reason |
| --- | --- |
| Node.js 22 or 24 with npm | These Node major versions are accepted by the locked `better-sqlite3` package. The project currently has no root `engines` declaration. |
| An existing, prepared PostgreSQL development database | Startup requires `DATABASE_URL` and existing application tables. A clean database is not initialized by `npm start`. |
| A disposable or sanitized dataset | Startup, selected reads, integration tests, and administrative actions can change state. |
| Module-specific local inputs | PROFOR operations depend on operational reconstruction/cache files; some modules retain workbook import paths. A clone alone does not establish that every operational input is available. |
| Network access to package registries and CDN hosts | Needed for dependency installation and browser assets. A remotely hosted PostgreSQL database also requires network connectivity. |

The locked native package declares support for Node 20, 22, 23, 24, and 25. The narrower development recommendation above avoids presenting an unrestricted “Node 18+” requirement. Check [`package-lock.json`](../package-lock.json) when updating Node. `better-sqlite3` remains installed for legacy tooling even though the operational server uses PostgreSQL. Where no compatible prebuilt binary is available, its installation may need platform build tools.

The supported operational path is to open the UI served by the backend itself, using its local origin. The server's request guard rejects other browser origins and non-loopback peers. A separate frontend server on another port must not be used to drive the operational API.

## 3. Install and start the local application

You can clone and inspect the repository with a graphical Git client. Run the commands below from the project directory in your editor's terminal.

### Install the locked dependencies

```sh
npm ci
```

This installs the existing dependency set. It does not create a database, import administrative records, or publish a site.

### Configure the development environment

Create a root `.env` file from [`.env.example`](../.env.example) in your editor. Set `DATABASE_URL` to the private connection string for your prepared, disposable development database. Keep these local defaults:

```dotenv
HOST=127.0.0.1
PORT=8790
FOMENTO_AMBIENTE=desenvolvimento
PROFOR_2022_ORIGEM_DADOS=reconstrucao-pad
```

Store the real database URL only in private configuration. It is not a frontend setting and must not be copied into screenshots, issue bodies, sample datasets, or committed files. Leave external-call and scheduler flags disabled unless a specific authorized operation requires them.

An editing-password variable does not provide application authentication: the current [`auth-service.js`](../backend/services/auth-service.js) accepts local edits without a password. Database credentials protect the database connection, not individual browser users.

### Confirm database readiness

Ask the database maintainer for a reviewed schema and sanitized development data compatible with this checkout. [`backend/db/postgres-schema.sql`](../backend/db/postgres-schema.sql) is explicitly preliminary; do not treat it as a verified installation script. There is no `npm run init-db` command. The retained SQLite initialization code is not the operational PostgreSQL setup path.

Before starting, account for the boot behavior: [`preparar-banco.js`](../backend/db/preparar-banco.js) calls initializers that can add schema elements, insert missing formalization records, and adjust budget records. A working connection to a production database is not a safe development configuration.

### Start and open the application

```sh
npm start
```

Open [http://127.0.0.1:8790/](http://127.0.0.1:8790/) in the browser. Stop the terminal process with `Ctrl+C` when finished. The server exits if its PostgreSQL readiness check fails.

Keep the backend on loopback. This setup does not provide the account management, per-user authorization, or deployment controls required for an internet-facing administrative service.

## 4. Validation commands and their boundaries

Run the checks relevant to the change. Existing scripts are defined in [`package.json`](../package.json).

| Command | What it does | Prerequisites and effects |
| --- | --- | --- |
| `npm run build:pages` | Validates existing snapshots and assembles the allowlisted static artifact in `_site/`. | Node built-ins only; no database, dependency installation, or data regeneration. |
| `node --test tests/services/build-pages.test.js` | Checks file selection, validation failures, symlink rejection, output boundaries, and stale-file removal. | Synthetic temporary fixtures only; no operational data or database. |
| `npm run validar:json` | Checks expected published JSON files, selected fields, consistency rules, and some dangerous text patterns. | No database required. This is not a complete privacy or XSS audit. |
| `npm run validar:syntax` | Runs Node syntax checks over an explicit file list. | No database required. It does not prove runtime behavior or cover every file automatically. |
| `npm run validar:services` | Runs `tests/services/*.test.js` through Node's test runner. | Some tests use mocks; some enable real PostgreSQL work when `DATABASE_URL` is present. Use a disposable database for that mode. |
| `npm run validar:setup` | Downloads Playwright Chromium. | Requires network access and browser installation permissions; Linux may require system browser dependencies. |
| `npx playwright test` | Runs the configured Chromium browser suite. | The configuration starts `npm start` or reuses an existing local server. Database readiness and startup side effects still apply. |
| `npm run validar:agente` | Runs JSON, syntax, service, and browser checks in sequence. | Requires the combined prerequisites above. |

The Pages workflow runs this focused gate before building or uploading the artifact:

```sh
node --test tests/services/build-pages.test.js tests/services/local-request-guard.test.js
```

These tests use synthetic fixtures and isolated server stubs. They require no dependency installation, PostgreSQL connection, or operational data. The broader service and browser suites have different prerequisites, as described below.

For a service-test baseline without database access, use an environment with no `DATABASE_URL` and no operational `.env` available to subprocesses. Report skipped PostgreSQL tests separately. A passing baseline with skips is not a database integration result.

Browser tests intercept many write requests, but that interception does not prevent server startup backfills. The Playwright configuration also sets `reuseExistingServer: true`; check which process owns the configured port before running it. Do not reuse an operational server by accident.

For UI changes, also inspect keyboard navigation, focus after view switches, modals, filters, exports, a narrow viewport, and the static read-only state. The suite's default desktop Chromium project is not a full accessibility or cross-browser assessment.

## 5. Publication is a separate operation

The existing export command is:

```sh
npm run publicar:dados
```

It initializes/checks the configured backend and rewrites files under `frontend/data/publicados/`. It can read database records and operational files. Use it only for an intended data release, after checking source suitability and reviewing the resulting diff. It is unnecessary for a README or architecture-documentation change.

Budget save paths can also trigger snapshot generation. Conversely, not every save republishes data. Inspect the returned publication status and validate the snapshots before releasing them; a saved database change and a published snapshot are distinct results.

[`npm run setup:hooks`](../scripts/configurar-git-hooks.js) installs an optional pre-commit hook. For selected data/service changes, that hook runs publication and stages generated JSON files. It skips documentation-only changes and supports `SKIP_PUBLICAR_DADOS=1`. Understand this behavior before enabling the hook in an operational checkout.

The [GitHub Pages workflow](../.github/workflows/build.yml) deploys the assembled static artifact on pushes to `main` and on manual dispatch. Preparing a feature branch does not itself authorize or require a deployment. Repository visibility and site deployment are separate from deciding which operational data may be published.

## 6. Common setup failures

| Symptom | What to check |
| --- | --- |
| `DATABASE_URL nao configurada` | Configure a prepared development database for local operation, or choose static viewing. Creating a SQLite file will not resolve this error. |
| Missing relation/table during startup | The database schema is incomplete or mismatched. Obtain reviewed migrations from the maintainer; do not run legacy initialization against the active database. |
| `better-sqlite3` installation failure | Check the Node major version, platform prebuilt availability, and native build prerequisites. It remains part of the lockfile even for PostgreSQL operation. |
| PROFOR reconstruction file missing or invalid | The operational PAD reconstruction report is unavailable. A fresh clone or database connection alone cannot manufacture that evidence. Use approved fixtures or the documented operator update flow. |
| Read-only controls appear locally | The browser may have fallen back from a failed API request to published snapshots. Check API availability and data-source status before attempting edits. |
| Charts, tables, or PDF export fail | Check CDN requests and browser console errors as well as local assets. |
| Browser tests unexpectedly use existing data | Check the port owner, `.env`, `DATABASE_URL`, and Playwright's server-reuse setting. |

## 7. Contributor scope

Read [AGENTS.md](../AGENTS.md) and the relevant entries in [`memoria/INDEX.md`](../memoria/INDEX.md) before changing domain behavior. Resolve stale documentation against the code. Preserve Portuguese domain identifiers where changing them would break stored data or established workflows.

Keep sample data synthetic or approved for disclosure. Do not copy credentials, personal contacts, raw administrative documents, or operational databases into tests or documentation. See [Licensing status](LICENSING.md) before assuming that a project-wide open-source license has been granted.

For a small documentation change, review the diff and verify links; do not start the backend or regenerate business data merely to produce a validation log. For code changes, state what was tested, which checks were skipped, and whether any database or publication files changed.
