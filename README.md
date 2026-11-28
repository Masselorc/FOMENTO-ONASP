# FOMENTO-ONASP

**Funding, grant, and institutional-capacity monitoring for correctional services ombudsman workflows in Brazil.**

FOMENTO-ONASP brings funding records, proposal preparation, budget planning, and institutional diagnostics into one application. It was developed around the working context of the **Ouvidoria Nacional de Serviços Penais (ONASP)**, within **SENAPPEN**. The interface and domain terminology are in Brazilian Portuguese; this documentation introduces the project to an international audience.

The application has two delivery modes: a **public dashboard that reads exported snapshots** and a **local administrative application backed by PostgreSQL**. The public site does not connect to the operational database.

[View the published dashboard](https://masselorc.github.io/FOMENTO-ONASP/) · [Architecture](docs/ARCHITECTURE.md) · [Impact evidence](docs/IMPACT.md) · [Roadmap](ROADMAP.md)

## Project status

The repository is publicly viewable. **A project-wide open-source license is pending confirmation of the rights holder and authority to license.** MIT and Apache 2.0 are documented options, not licenses already granted. See [Licensing status](docs/LICENSING.md).

The project implements administrative workflows and publishes a dated data snapshot. Institutional adoption, time savings, and service outcomes have not been measured in the evidence documented here. Source-material disclosure review, dependency updates, and reproducible database setup remain release priorities. The [review record](docs/REVIEW.md) describes the checks performed and their limits.

## What the application does

| Area | Implemented capabilities |
| --- | --- |
| Funding overview | Consolidates grants, fund-to-fund transfers, and donations; supports filtering and views by federative unit. |
| PROFOR 2022 | Supports grant execution review, PAD reconstruction, item/allocation checks, and recorded review decisions. |
| PROFOR 2026 | Tracks proposal formalization and pending administrative stages. |
| FAF 2021 and donations | Presents the corresponding funding and equipment records. |
| Minimum institutional standards | Organizes parameter-level assessments of ombudsman offices and diagnostic summaries. |
| Budget planning | Presents budget items, strategic fronts, process links, movements, and recorded execution. |
| Institutional directory | Presents the contact information selected by the publication pipeline; disclosure still requires content review. |
| Public consultation | Serves exported JSON through a static dashboard with backend-dependent editing controls unavailable. |

**Terminology:** a *UF* is a Brazilian federative unit; *convênio* is a grant/cooperation agreement; *PAD* is the detailed application plan used in the grant workflow; *FAF* refers to fund-to-fund transfers. Portuguese identifiers are retained in the code and stored records.

## Evidence of scope

The committed snapshot is dated **4 November 2026**. The figures below were verified against the committed JSON snapshot on **28 November 2026**; they are not live balances.

| Measure | Verified scope |
| --- | --- |
| Funding represented in the dashboard | **BRL 15,022,372.24** across **180 records** in **24 federative units** |
| PROFOR 2022 component | **15 grant records**, representing **BRL 10,664,015.24** within that dashboard total |
| Institutional diagnostics | **15 parameters**, **28 diagnostic units**, corresponding to **27 federative units** |
| PROFOR 2026 proposals | **14 proposal records**, with **BRL 2,800,000.00** in transfer amounts recorded on proposals |
| Budget planning summary | **BRL 6,100,000.00**, with **8 official items** and **2 other process records** |

These amounts describe records monitored by the application. They do not measure savings caused by the software, and the funding, proposal, and budget totals must not be added together without resolving their overlaps. Geographic data coverage does not establish deployment or adoption in those locations.

[Impact evidence](docs/IMPACT.md) provides the pinned source revision, calculations, interpretation of each measure, intended benefits, and a plan to measure outcomes.

## Explore the results

Open the [published dashboard](https://masselorc.github.io/FOMENTO-ONASP/) to inspect the existing snapshot. For a short demonstration:

1. Open **Painel Geral** and compare the recorded grant, FAF, and donation totals. Use a UF filter to see how the displayed scope changes.
2. Open **PROFOR 2022** to inspect the grant-monitoring view and the provenance/status information available in the snapshot.
3. Open **Parâmetros Mínimos** to inspect the institutional diagnostics. Keep the two Espírito Santo diagnostic units distinct when reading individual results.
4. Open **Orçamento 2026** to compare planning records and recorded execution. This view is a management aid, not an independent expenditure audit.
5. Check the snapshot date and source information before using a figure in a report. Editing requires the configured local application.

The published site is an existing data publication, not a synthetic demonstration dataset. Follow the [data-publication procedure](docs/DATA_PUBLICATION.md) before exporting, redistributing, or adding records. A separate synthetic demo and validated clean installation are on the [roadmap](ROADMAP.md).

## Run and develop

### Static viewing

Static viewing needs no database or private credentials. To build the same restricted directory used by the Pages workflow, install Node.js 22 or 24 and run:

```sh
npm run build:pages
```

The command validates the existing published JSON files and assembles `_site/` from an explicit allowlist. It uses Node's standard library and does not need `npm ci`, start the backend, or regenerate data. Serve **only `_site/`** through an HTTP server bound to loopback; do not expose the entire repository root. Browser libraries are loaded from CDNs, so this is not a fully offline application.

### Local administrative application

Local operation requires Node.js, the locked dependencies, an **existing prepared PostgreSQL development database**, and the relevant operational inputs. A fresh clone is not a complete database installation.

1. Install dependencies with `npm ci`.
2. Create a private `.env` from [`.env.example`](.env.example). Set `DATABASE_URL` for a disposable or sanitized development database and retain `HOST=127.0.0.1`.
3. Confirm schema readiness and required input files with the database maintainer. Startup can change schema and records; do not use an operational database for an unfamiliar checkout.
4. Run `npm start`, then enter `http://127.0.0.1:8790/` in the browser.

The backend accepts local, same-origin access. It has **no application-user authentication** and must not be exposed through a public tunnel, reverse proxy, or shared-network deployment. Database credentials authenticate the database connection, not individual operators.

See [Development and operation](docs/DEVELOPMENT.md) for exact prerequisites, validation commands, database limitations, publication behavior, and troubleshooting.

## Architecture at a glance

The browser uses vanilla JavaScript and existing UI/chart/export libraries. A native Node HTTP server dispatches local API requests to domain services; PostgreSQL stores operational state. A separate publication service exports seven JSON snapshots for static hosting. The legacy SQLite tooling is not the current backend setup path.

The [architecture document](docs/ARCHITECTURE.md) maps components, routes, persistence, external inputs, publication, trust boundaries, and maintenance limits. Two browser ES modules reside under `backend/services/`; the static build preserves their paths.

## Security and data stewardship

- Use the [security policy](SECURITY.md) for vulnerability reporting, the local deployment boundary, and known dependency risks.
- Use [Data publication](docs/DATA_PUBLICATION.md) to review field selection, free text, contact information, source files, and Git history before a data release.
- Use the [review record](docs/REVIEW.md) to distinguish completed checks from database, browser, historical, and institutional reviews still pending.

An allowlisted site artifact and passing structural checks do not establish that all repository content is suitable for public disclosure. Software licensing and authorization to publish institutional data are separate decisions.

## Contributing and next steps

Read [AGENTS.md](AGENTS.md), [Development](docs/DEVELOPMENT.md), and the relevant project memory before changing domain behavior. Keep financial calculations, source provenance, and local/static behavior explicit. Use synthetic test records and provide the commands and results relevant to a change.

Follow the [public roadmap](ROADMAP.md) for priorities and acceptance criteria. Resolve licensing and contribution terms before assuming that a project-wide open-source grant covers this repository. Public issues are suitable for non-sensitive feature requests and documentation corrections; use a private channel for vulnerabilities or disclosure findings.
