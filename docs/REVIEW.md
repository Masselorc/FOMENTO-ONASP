# Repository preparation review

**Review date:** 28 November 2026.

**Baseline:** [`76365e5047c4e9a4a9b853661d9160d69b614f7b`](https://github.com/Masselorc/FOMENTO-ONASP/tree/76365e5047c4e9a4a9b853661d9160d69b614f7b).

**Scope:** English project documentation, verified aggregate evidence, release planning, local HTTP boundaries, and static publication controls.

This record supports review of the preparation branch. It does not certify institutional adoption, financial accuracy against original documents, legal compliance, or permission to publish existing records. It is a targeted source and data-structure review, not an independent security audit.

## Changes and rationale

| Finding | Change in this branch | Remaining limit |
| --- | --- | --- |
| No root introduction for outside readers; setup notes included obsolete SQLite/password assumptions | English README, architecture, development guide, and corrected `.env.example` | A validated clean PostgreSQL installation and synthetic operational fixtures are still needed. |
| Aggregate coverage could be confused with adoption or savings | Dated impact evidence with source paths and calculations | Original source documents, adoption, staff time, and service outcomes were not independently verified. |
| Rights holder and authority to license are unresolved | Licensing decision record and public roadmap | No MIT/Apache license or project-wide permission has been added. |
| Editable local HTTP routes lacked a consistent host/origin boundary and sent wildcard CORS headers | Loopback, host, port, origin, and browser-metadata checks before API/static handling; controlled malformed-path errors | No user authentication; local processes, same-origin code, and proxy/tunnel deployments remain outside this guarantee. |
| The Pages workflow copied the entire frontend tree | Explicit directory/type/file allowlist, fixed seven JSON names, symlink checks, restricted output, clean artifact replacement, and synthetic tests before upload | File selection and shape validation do not approve the content for disclosure or clean repository history. |
| Some test failure messages printed matched identifiers | Removed matched values from six explicit diagnostic messages; the builder suppresses detailed validator output on failure | Native parser exceptions and other assertion diffs can still expose content; do not publish unreviewed full logs. |

## Verification environment

The review used a fresh checkout on Linux with **Node.js 24.22.3**. Dependencies were installed from the existing lockfile with lifecycle scripts disabled:

```sh
npm ci --ignore-scripts --no-audit --no-fund
```

There was no operational `.env`. Database-related environment variables were removed for service-test processes. No PostgreSQL connection, migration, operational server startup, external administrative refresh, or data-publication command was performed. The native SQLite package was consequently not built; that limitation is included in the test results below.

The lockfile and dependency versions were preserved. A hash comparison of **128 tracked data files** under the publication, backend-data, and workbook paths found no change from the baseline. No financial records were regenerated or adjusted for this review.

## Results

| Check | Result and meaning |
| --- | --- |
| `npm run validar:json` | Passed for the existing committed snapshots. This checks selected structure and content patterns, not publication authority. |
| `npm run validar:syntax` | Passed for **114** configured JavaScript files, including the new builder, guard, and tests. |
| Local-request, Pages-build, existing PROFOR-guard, and editing-password regression tests | **43 passed, 0 failed, 0 skipped.** Synthetic HTTP/services and temporary fixture files; no operational database. |
| Exact new workflow gate | The **14** builder and local-request tests passed. It uses built-in Node APIs without dependency installation. |
| `npm run build:pages` | Passed; produced **47 files**, including exactly **7 JSON snapshots**. Output paths and bytes were checked against the allowed source files; no symlink or extra file was present. |
| Baseline service suite | **706 tests: 675 passed, 11 failed, 20 skipped.** See classification below. |
| Final service suite | **720 tests: 689 passed, 11 failed, 20 skipped.** The failing case names match the baseline; the added tests introduced no additional failure. |
| Documentation review | Relative links and command names checked; an independent agent review corrected a retired route example and clarified the wording of financial evidence. |
| Diff review | `git diff --check` passed. No new credential, raw source document, published record, database, or generated site artifact is included in the change. |

The new request regression initially reproduced an external-origin request receiving HTTP 200; it expects and now receives HTTP 403. The builder tests use synthetic files and the real JSON validator. They cover path preservation, excluded material, manifest paths, source/output symlinks, unsafe output directories, stale output, and invalid JSON.

The focused command is:

```sh
node --test tests/services/local-request-guard.test.js tests/services/build-pages.test.js tests/services/profor-admin-endpoint-guard.test.js tests/services/senha-edicao-removida.test.js
```

Run the broad service suite only in a controlled development environment without operational configuration unless a specific database test is intended. Do not upload its raw failure log as evidence without reviewing it for data values.

## Existing service-suite failures

| Group | Cases | Observed cause |
| --- | --- | --- |
| Published-budget expectations | 5 | Assertions expect 9 official budget items; the committed snapshot and manifest contain 8. The six data files and three budget fronts exist. Later financial assertions in those cases were not reached and still require reconciliation. |
| Legacy SQLite imports | 3 test files | Audit-script imports instantiate `better-sqlite3`, whose native binding is unavailable after installation with lifecycle scripts disabled. Their assertions did not execute. This is an environment/dependency limitation. |
| PAD reconstruction expectations | 3 | Cases require 568 rows; the committed operational reconstruction report has 564 rows and 15 agreements. Two cases stop at the minimum-row guard before their content assertions. |

No expected financial value, minimum-row guard, or business snapshot was relaxed to obtain passing results. The discrepancy between a fixed test expectation and a committed report requires an explicit decision about the intended data contract. These results do not establish PostgreSQL integration coverage.

## Outstanding release decisions

1. **Ownership and licensing:** establish the rights holder and authority to grant the selected license. See [Licensing](LICENSING.md).
2. **Disclosure and source retention:** complete content review of tracked source material, nominal contacts, free-text responses, historical objects, and release artifacts. Coordinate any removal with appropriate private retention and institutional responsibility. Specific personal values and locations are not reproduced in this public review.
3. **Dependencies:** resolve the documented SheetJS advisories in both Node and browser distributions; pin and verify other browser assets. See [Security](../SECURITY.md).
4. **Reproducibility:** provide reviewed PostgreSQL migrations, synthetic fixtures, and a reconciled test baseline. See [Roadmap](../ROADMAP.md).

The change preserves the current snapshot. It does not establish that all existing public material has been cleared for redistribution. Removing a file in a later commit would not, by itself, erase its earlier Git objects or external copies.

## Checks not performed

- Full browser journeys or an accessibility/conformance assessment of the rendered application.
- Production-database inspection, live financial reconciliation, or operational mutation tests.
- A complete historical secret scan or exhaustive review of every binary attachment.
- Verification of institutional authorization for each existing field or original source record.
- A deployment of this branch or confirmation that new controls are active on `main`.

The existing dashboard address returned HTTP 200 during a header check. That check establishes availability at that moment, not correctness of every view or authorization of the published data. Deployment remains a separate action: the existing Pages workflow runs on `main` pushes or manual dispatch.
