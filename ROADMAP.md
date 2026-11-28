# Public development roadmap

This roadmap records priorities as of **28 November 2026**. It describes proposed work and the evidence needed to close it. It is not a delivery-date commitment, a procurement plan, or a claim of institutional approval.

The current application remains JavaScript/Node.js with PostgreSQL and a separate static publication mode. These priorities improve that implementation before considering a change of technology stack.

## Delivered in this preparation branch

- [x] English README with the actual execution modes, capabilities, and limitations.
- [x] Architecture and development documentation based on the current source.
- [x] Dated, reproducible impact evidence that separates coverage from measured outcomes.
- [x] Licensing decision record, with no license applied before ownership is confirmed.
- [x] Security and data-publication procedures.
- [x] Local HTTP request boundary, with synthetic regression tests for legitimate local use and rejected requests.
- [x] Restricted Pages artifact builder and synthetic tests for excluded files, links, and unsafe output paths.

See [Review and validation](docs/REVIEW.md) for verification and outstanding limitations. These checks do not close the release decisions below.

## Priority 0 — Establish the conditions for an open-source release

| Work | Completion evidence | Dependency |
| --- | --- | --- |
| Confirm software ownership and authority to license | The rights holder and authorized decision are recorded; third-party contributions and assets have a defined scope. | Maintainer and, where applicable, competent institutional authority. |
| Apply an authorized MIT or Apache 2.0 license | An accurate `LICENSE`, required notices, package metadata, and README status agree with the authorized scope. | Ownership decision; see [Licensing](docs/LICENSING.md). |
| Complete disclosure review and required remediation | The current repository, source attachments, published fields, historical copies, and release artifacts have been assessed; required removals and private retention have been coordinated and checked. | Responsible data owner; do not reproduce affected values in public discussions. |
| Define an approved demonstration dataset | A field-level publication decision or separate synthetic fixture supports the demo; provenance and snapshot date are explicit. | Disclosure review and reconciliation of the proposed snapshot. |
| Resolve the SheetJS advisories | Node and browser distributions are updated together from a verified source; versions/integrity are recorded and import/export regressions pass. | Compatibility review and representative synthetic fixtures; see [Security](SECURITY.md). |

Repository visibility, a public URL, or a successful build does not substitute for these decisions. The README must retain its licensing-pending status until the authorized license is actually applied.

## Priority 1 — Make setup and data changes reproducible

| Work | Completion evidence |
| --- | --- |
| Consolidate PostgreSQL installation and migrations | Reviewed, versioned migrations initialize an empty disposable database; a second application is safe; rollback/recovery and required privileges are documented. |
| Separate initialization from ordinary reads | Schema changes, inserts, and budget backfills are explicit maintenance steps; normal startup/read paths have documented, tested effects. |
| Provide synthetic operational fixtures | A fresh checkout can run a documented demonstration without private workbooks, institutional databases, or external refreshes. |
| Restore a reproducible test baseline | Test fixtures reflect the intended dataset contract; native legacy dependencies and PostgreSQL prerequisites are isolated; known baseline failures are resolved without weakening financial assertions. |
| Make snapshot generation coherent | Initialization is awaited, all outputs come from a coherent source version, and a failed export cannot leave an apparently complete mixed snapshot; failure-path tests cover the release manifest. |
| Separate save status from publication status | Every relevant save path documents whether it republishes; the UI distinguishes saved changes, stale publication, failed export, and successful release. |
| Review budget calculation integrity | Source records, movements, parent/child amounts, and published summaries reconcile against reviewed fixtures; concurrent/repeated operations preserve the defined rules. |

Database work must use a disposable environment until a migration has a reviewed operational execution plan. Do not run publication to repair documentation or to conceal a failing expectation.

## Priority 2 — Strengthen security, usability, and maintainability

| Work | Completion evidence |
| --- | --- |
| Pin and verify browser dependencies | CDN versions are fixed, integrity/local-hosting decisions are recorded, and a compatible Content Security Policy is verified against the application. |
| Test the public and local user journeys | Repeatable checks cover navigation, filters, exports, edit availability, failure states, and snapshot freshness; browser tests cannot accidentally reuse a production backend. |
| Assess accessibility | Keyboard, focus, modal behavior, zoom, contrast, narrow layouts, and assistive-technology checks produce a documented findings list and verified fixes. No conformance badge precedes that assessment. |
| Reduce large-module maintenance cost | Domain and rendering concerns are extracted incrementally from `app.js` and `data-service.js`, with behavior and financial results preserved. |
| Measure and improve load performance | A defined device/network profile and repeatable timings identify bottlenecks in JSON loading, table rendering, and CDN access; before/after results support each change. |
| Design shared operation only if required | A separately reviewed design covers identities, permissions, sessions, transport, audit, and deployment; the local request guard is not treated as multi-user authorization. |

## Priority 3 — Demonstrate institutional outcomes and reuse

| Work | Completion evidence |
| --- | --- |
| Measure administrative time saved | A dated before/after sample covers comparable tasks and reports its method, sample size, and limits. |
| Measure publication freshness and discrepancies | Defined source-to-publication intervals and consistent discrepancy counts are measured across comparable periods. |
| Document an independent setup or reuse | Another maintainer completes installation using the published instructions; issues and fixes are recorded without operational data. |
| Publish an authorized institutional case study | The institution approves the scope and wording; claims distinguish installed software, actual users, dataset coverage, and observed outcomes. |

The [impact document](docs/IMPACT.md) defines the current evidence and the measures needed for these claims. Funding monitored by the dashboard must never be presented as money saved by the software.

## How to update this roadmap

Close an item only with a linked implementation, validation record, or appropriate non-sensitive decision reference. Record the date and any remaining limitation. Do not publish internal authorizations, source records, or personal details as proof. Reorder priorities when new evidence warrants it, and explain the change in the relevant pull request.
