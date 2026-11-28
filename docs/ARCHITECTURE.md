# Architecture

FOMENTO-ONASP combines a browser dashboard, a local Node.js application, and exported JSON snapshots. Its operational modules cover budget monitoring, grant formalization, PROFOR 2022 execution, FAF 2021, minimum requirements for ombudsman offices, and institutional contacts.

This document describes the implementation reviewed at [commit `76365e5`](https://github.com/Masselorc/FOMENTO-ONASP/tree/76365e5047c4e9a4a9b853661d9160d69b614f7b), together with the documentation and safeguards added in this branch. Historical notes under `memoria/` remain useful context, but current source code determines runtime behavior.

## 1. Two delivery modes

| Aspect | Static publication | Local operation |
| --- | --- | --- |
| Entry point | `index.html` on static hosting | `index.html` served by `backend/server.js` |
| Data | Previously exported JSON files | PostgreSQL, operational files, and module-specific imports |
| Database credentials in the browser | None | None; the server uses `DATABASE_URL` |
| Editing | Backend controls are disabled or hidden | API endpoints can update the database and local reports |
| Freshness | Reflects the export timestamp | Reflects the configured database and available caches/reports |
| Infrastructure | Static file hosting; browser CDN dependencies | Node.js process plus an existing PostgreSQL database |

The application is a local operator tool with a separate public viewing mode. It does not implement user accounts, sessions, or role-based access control. A database connection string authenticates the server to PostgreSQL; it does not authenticate people using the application.

```mermaid
flowchart TD
    Browser["Browser"]
    Static["Static artifact"]
    Server["Local Node HTTP server"]
    Services["Domain services"]
    Database["PostgreSQL"]
    Files["Operational files"]
    Export["Publication service"]
    JSON["Published JSON"]
    Browser -->|"Static viewing"| Static
    Browser -->|"Same-origin API"| Server
    Server --> Services
    Services --> Database
    Services --> Files
    Server -->|"Selected save operations"| Export
    Export -->|"Reads service results"| Services
    Export --> JSON
    JSON --> Static
```

The publication command can also invoke the publication service directly. Static hosting never runs the Node.js server or connects to PostgreSQL.

## 2. Code organization

| Location | Responsibility |
| --- | --- |
| [`index.html`](../index.html) | Application shell, navigation, CDN dependencies, and browser module entry point. |
| [`frontend/js/app.js`](../frontend/js/app.js) | View switching, forms, tables, charts, reports, filters, and most interaction logic. |
| [`frontend/js/core/`](../frontend/js/core/) | Shared UI components, error views, and static-mode behavior. |
| [`backend/services/data-service.js`](../backend/services/data-service.js) | **Browser ES module**, despite its directory name: loads API responses, published JSON, and supported workbook sources; normalizes data for the UI. |
| [`backend/services/analytics.js`](../backend/services/analytics.js) | Browser-side analysis used by the dashboard. |
| [`backend/server.js`](../backend/server.js) | Native Node HTTP server, API dispatch, request parsing, exports, and static-file allowlist. There is no Express controller layer. |
| [`backend/services/`](../backend/services/) | Domain validation, persistence operations, history, exports, and publication. |
| [`backend/services/profor-2022/`](../backend/services/profor-2022/) | PAD ingestion, reconstruction, comparisons, allocation decisions, history, and integration caches. |
| [`backend/db/postgres-client.js`](../backend/db/postgres-client.js) | `pg` connection pool, queries, transactions, and numeric conversion. |
| [`backend/data/`](../backend/data/) | Application catalog and operational report/cache locations. Treat these separately from public snapshots. |
| [`frontend/data/publicados/`](../frontend/data/publicados/) | Materialized snapshots consumed by the published dashboard. |
| [`scripts/`](../scripts/) and [`backend/scripts/`](../backend/scripts/) | Validation, publication, migration, and controlled maintenance entry points. |
| [`tests/`](../tests/) | Node service tests and Playwright browser checks. |

Server modules use CommonJS. Browser modules use ES module imports and resolve data paths relative to `import.meta.url`. Preserve the directory layout when assembling the static site.

The browser uses Bootstrap, jQuery, DataTables, Chart.js, SheetJS, html2canvas, and jsPDF through CDN script/style tags. The Node dependency lockfile covers server and development packages; it does not lock all browser-delivered assets. See [`package.json`](../package.json), [`package-lock.json`](../package-lock.json), and the script tags in `index.html` for the exact declarations.

## 3. Persistence and schema lifecycle

**The operational backend is PostgreSQL-only.** [`preparar-banco.js`](../backend/db/preparar-banco.js) requires `DATABASE_URL`, checks that `parametros_minimos` is queryable, and calls the formalization and budget initializers. There is no SQLite fallback at server startup. A local Node process may connect to a remote PostgreSQL or Supabase instance; “local operation” describes the HTTP server, not the location of all data.

The main persistence groups are:

| Group | Tables represented in the schema and services |
| --- | --- |
| Institutional monitoring | `parametros_minimos`, `formalizacao_profor` |
| Budget | `orcamento_2026`, `orcamento_2026_movimentacoes`, `orcamento_2026_frentes` |
| FAF execution | `faf_2021_itens` |
| Shared history | `historico_alteracoes`, `logs_operacionais` |
| PROFOR integration | Monitored agreements, DETRU cache/update tables, and Transferegov yield cache/consultation tables |
| PROFOR review | Import batches, known items, allocations, alerts, divergences, decisions, and review logs |

[`postgres-schema.sql`](../backend/db/postgres-schema.sql) is labeled a preliminary migration artifact. It is not a versioned, complete installation contract. Separate migration scripts and runtime initialization code also affect database state.

Startup is **not read-only**: the budget initializer adds a column and a table when absent, runs backfills and operational adjustments, and converts certain linked records. The formalization initializer can insert records into an empty table. Some read services call initializers too. Use a disposable development database when starting an unfamiliar checkout or running integration tests. See [`inicializarOrcamento2026`](https://github.com/Masselorc/FOMENTO-ONASP/blob/76365e5047c4e9a4a9b853661d9160d69b614f7b/backend/services/orcamento-2026-service.js) and [`inicializarFormalizacaoProfor`](https://github.com/Masselorc/FOMENTO-ONASP/blob/76365e5047c4e9a4a9b853661d9160d69b614f7b/backend/services/formalizacao-profor-service.js).

SQLite remains in legacy scripts and in the `better-sqlite3` dependency. [`_guard-sqlite-legado.js`](../backend/scripts/_guard-sqlite-legado.js) blocks participating legacy scripts unless an operator explicitly selects that legacy audit path. A legacy SQLite result must not be presented as the current PostgreSQL state.

## 4. Data flows and API boundaries

### Local reads and edits

The browser data layer requests `/api/...`; `server.js` dispatches to the domain service. Services validate allowed fields and domain values, use SQL queries/transactions, and record history where implemented. The UI renders normalized responses.

Representative routes below are navigation aids, not a complete API specification. The router in [`server.js`](https://github.com/Masselorc/FOMENTO-ONASP/blob/76365e5047c4e9a4a9b853661d9160d69b614f7b/backend/server.js) is the reference for request/response shapes and current status codes.

| Domain | Read route examples | Write/action examples |
| --- | --- | --- |
| Minimum requirements | `GET /api/parametros-minimos`, `/historico` | `POST /api/parametros-minimos/salvar`, `/historico/reverter` |
| Formalization | `GET /api/formalizacao-profor`, `/historico` | `POST /api/formalizacao-profor/salvar` |
| Budget | `GET /api/orcamento-2026`, `/movimentacoes`, `/historico` | `POST /api/orcamento-2026/salvar`, `/frentes/salvar` |
| FAF 2021 | `GET /api/faf2021` | `POST /api/faf2021/salvar` |
| PROFOR 2022 | `GET /api/profor-2022/origem`, `/consolidado`, `/pad/revisoes-plano` | `POST /api/profor-2022/pad/recarregar-operacional`, `/pad/revisoes-plano/area`, `/pad/revisoes-plano/rateio` |
| Operational logs | `GET /api/sistema/logs-operacionais` and `/export` | Written by operational services |

The former budget actions `POST /api/orcamento-2026/saldos/alocar` and `POST /api/orcamento-2026/processos-vinculados/criar` currently return HTTP 410. They are not active allocation workflows.

Budget item and budget-front saves currently call `publicarAposSalvamento`. Other save paths do not all republish. A successful database edit and a successful static export are distinct outcomes; the budget route can report a saved change with a publication warning.

### PROFOR reconstruction

The current operational source is `reconstrucao-pad`. [`profor-origem-service.js`](../backend/services/profor-2022/profor-origem-service.js) normalizes former source names to that source. The reader consumes a validated operational reconstruction report from `backend/data/relatorios/`, produced from PAD/Transferegov caches and review decisions. Missing or invalid reconstruction data raises an explicit error instead of silently substituting the old workbook. See [`profor-pad-origem-reconstrucao-service.js`](../backend/services/profor-2022/profor-pad-origem-reconstrucao-service.js).

External refresh, local cache processing, review decisions, and publication have distinct responsibilities. PROFOR domain guards check environment and action context and retain administrative-token checks. The HTTP guard now restricts the server to local requests; these domain checks do not establish a supported remote deployment or an application-wide account system. Ordinary legacy refresh/scheduler commands can intentionally refuse execution; inspect their named replacement workflows before using them.

### Static publication

[`static-publication-service.js`](../backend/services/static-publication-service.js) reads domain service results, applies selected field exclusions, writes each JSON through a temporary file/rename, and produces a publication summary. Individual file replacement is atomic; the group of files is not a database transaction. An interrupted export can therefore require validation before release.

The browser detects GitHub Pages and uses published sources for the relevant modules. On other hosts, some loaders try the API first and then fall back to snapshots. Static-mode helpers mark backend-dependent controls unavailable. UI disabling communicates the mode; it does not authorize server requests.

The [Pages builder](../scripts/build-pages.js), used by `npm run build:pages` and the [Pages workflow](../.github/workflows/build.yml), validates the existing snapshots and assembles a fresh `_site/`. It copies only `index.html`, the two browser modules, allowed JavaScript/CSS/image/font files from known frontend directories, and the seven named public JSON files. It rejects symbolic links in considered source paths and the output root. Other directories, hidden files, raw data, archives, logs, and databases are excluded. New asset subdirectories require an explicit allowlist change.

The builder does not regenerate business data, start the backend, or connect to PostgreSQL. File selection and JSON validation do not approve the values for disclosure. The workflow first runs the synthetic builder and local-request-boundary tests, then validates and assembles the artifact, and uploads only after those steps succeed. A push to `main` can trigger deployment. Files excluded from the Pages artifact may still be visible through a public repository, so source-tree publication and site publication require separate review.

## 5. Trust boundaries and operating limits

The default HTTP address is `127.0.0.1:8790`. [`local-request-guard-service.js`](../backend/services/local-request-guard-service.js) checks the actual peer address, local `Host` and port, `Origin` when present, browser fetch metadata, and URL syntax before API or static routing. Wildcard CORS responses have been removed. Open the UI from the same local server, hostname, and port used for its API. A different frontend-server port, remote host, proxy, or tunnel is outside the supported operating model.

Local command-line requests without browser origin headers remain possible. This boundary trusts local processes; it is not identity-based authentication or protection from a compromised workstation.

[`auth-service.js`](../backend/services/auth-service.js) deliberately accepts local edits without a password. Existing password-oriented comments or old setup notes do not establish authentication. Keep this backend within its documented local trust boundary; internet or shared-network deployment requires a separate authentication, authorization, and deployment design.

The static server uses path and extension allowlists, and API request parsing caps JSON bodies. Those measures do not prove that all published content is safe. The publication service removes specific fields, not every possible personal datum or free-text disclosure. Data minimization, source review, and dependency review remain separate release checks.

The current architecture has no direct browser-to-Supabase connection and no requirement to expose the database URL or PROFOR administrative token to frontend code.

## 6. Maintainability, usability, and performance

The UI already includes a skip link, focus management during view changes, live status regions, labeled controls, keyboard handlers, responsive layout classes, and static-mode notices. These are implementation features, not a WCAG conformance assessment. Test keyboard navigation, modal focus, contrast, narrow screens, zoom, and assistive-technology output against the rendered application.

`app.js` and `data-service.js` contain substantial domain and rendering logic. Incremental extraction into existing module boundaries is safer than introducing a second frontend framework. Preserve financial calculation rules, source provenance, and edit/publication semantics when refactoring.

Published snapshots avoid database calls for viewers. Browser caching of parsed data, deferred rendering, and optional `?debugPerf` console timings support performance investigation. Large JSON payloads, workbook parsing, table rendering, CDN requests, and API fallback attempts can still affect load time. No load-test results or performance guarantees are asserted here.

The existing tests cover domain rules, guard behavior, data shape, selected rendering behavior, and browser navigation. Some service tests require PostgreSQL and skip without `DATABASE_URL`; Playwright starts the database-backed application. See [Development](DEVELOPMENT.md) for the prerequisites and execution boundaries.
