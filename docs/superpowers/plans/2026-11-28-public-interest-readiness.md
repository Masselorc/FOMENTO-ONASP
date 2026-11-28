# Public-interest repository readiness

> **For agentic workers:** Execute the independent documentation tasks in parallel, then review the combined change. Use checkbox status to record completion.

**Goal:** Prepare an evidence-based English introduction, architecture and impact documentation, a public roadmap, and concrete security improvements for FOMENTO-ONASP.

**Architecture:** Describe the existing Node.js/JavaScript application and its separate local API and static publication modes. Verify the PostgreSQL migration from source. Keep the published business snapshots unchanged.

**Tech stack:** Existing Node.js runtime, vanilla JavaScript frontend, PostgreSQL client, and GitHub Pages; no added runtime dependency.

**Spec:** The maintainer requested an English README, an MIT or Apache 2.0 license conditional on ownership confirmation, architecture documentation, evidence of institutional results and impact, a public roadmap, and a security/public-data review.

## Constraints

- Baseline: `76365e5047c4e9a4a9b853661d9160d69b614f7b`.
- Read `AGENTS.md`, `memoria/INDEX.md`, relevant memory notes, and affected source.
- Distinguish code visibility from an open-source license; do not apply a license before the rights holder confirms authorization.
- Distinguish dataset coverage, funding tracked, tests and functionality from adoption, savings and measured social outcomes.
- Do not access production databases, regenerate business data, disclose credentials, or reproduce personal records.
- Preserve the existing technology stack and domain rules.
- Work on a dedicated branch; review before integrating into the branch that deploys Pages.

## Review focus

- Stale SQLite instructions and nonexistent npm commands must not enter the new documentation.
- Local browser access must remain usable while untrusted origins and non-loopback access are rejected.
- Malformed request targets must receive a controlled error without stopping the process.
- A successful structural data check must not be described as privacy approval or proof of legal compliance.
- Roadmap items must remain proposed work unless an implementation and verification exist.

## Tasks

### 1. Map source and establish evidence

- [x] Obtain a clean checkout and record the baseline.
- [x] Read project instructions and identify stale operational notes.
- [x] Inspect routes, database setup, services, frontend and publication workflow.
- [x] Run the existing offline validations with no production configuration; record any pre-existing failures.

### 2. Write public documentation

- [x] Create `README.md` in English with the purpose, modules, access modes, verified setup and project status.
- [x] Create `docs/ARCHITECTURE.md` and `docs/DEVELOPMENT.md` from actual source.
- [x] Create `docs/IMPACT.md` with dated aggregates, evidence paths and explicit measurement limits.
- [x] Create `docs/LICENSING.md` with ownership/authorization requirements and MIT/Apache options, without issuing a license.
- [x] Create `ROADMAP.md` with priorities, acceptance criteria and dependencies.

Verification: check each local documentation link, confirm command names against `package.json`, and cross-check numerical claims against committed snapshots.

### 3. Review security and publication

- [x] Review tracked files and static artifacts for sensitive material without echoing its values.
- [x] Review dependencies, local HTTP exposure and publication sanitization.
- [x] Create `SECURITY.md` and `docs/DATA_PUBLICATION.md` with verified boundaries and residual work.
- [x] Add a local HTTP request guard without reinstating the deliberately removed editing password.
- [x] Add synthetic regression cases for cross-origin/non-loopback/invalid-URL rejection and legitimate local access; observe failure before the fix and success afterward.
- [x] Add a restricted Pages artifact builder and synthetic regression tests; run the safe tests before artifact upload.
- [x] Remove matched personal values from explicit adversarial-test failure messages without weakening the checks.

Verification: run the targeted guard tests and the existing validation commands; never run publication or database migration as a side effect of this task.

### 4. Review and deliver

- [x] Review the combined change with another agent.
- [x] Confirm published data hashes match the baseline and the diff contains no secrets or raw records.
- [x] Update the existing operational diary/backlog with factual, non-sensitive notes.
- [x] Prepare the branch contents and validation evidence for delivery in a draft pull request.
- [ ] Ask the maintainer for the rights holder and license authorization as the remaining licensing step.

Verification results and release limits are recorded in `docs/REVIEW.md`. Ownership confirmation, disclosure remediation, dependency upgrades, and a reconciled database/test setup remain open; preparing the draft does not complete those decisions or deploy the changes.
