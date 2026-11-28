# Data publication and disclosure review

The static site is a public data distribution channel. Every JSON value shipped to the browser can be downloaded even when the interface does not display it. Read-only mode prevents use of the application's editing workflow; it does not make the published data private.

The repository itself, Git history, pull-request attachments, build logs, and release assets are additional distribution channels. Review them separately. Excluding a source workbook from GitHub Pages does not remove that workbook from a public Git repository.

This procedure explains the implementation and the decisions needed before a new data release. It does not authorize disclosure, establish ownership of institutional information, or certify compliance with the LGPD. Technical maintainers must obtain the applicable decision from the responsible institutional data owner. Software licensing is a separate decision; see [Licensing](LICENSING.md).

## Publication flow

`backend/services/static-publication-service.js` obtains the catalog and service outputs, consolidates the dashboard, applies the current publication transformations, and writes seven files to `frontend/data/publicados/`:

| File | Content and review focus |
| --- | --- |
| `aplicacao.json` | Published application catalog and consolidated program data; review identifiers, annotations, embedded metadata, and provenance. |
| `dashboard-geral.json` | Dashboard consolidation; reconcile aggregates with the same source snapshot and inspect metadata. |
| `parametros-minimos.json` | Minimum-standards responses, diagnostics, and summaries; examine original-response and free-text fields. |
| `formalizacao-profor.json` | Proposal/formalization data and summaries; examine observations, document references, and any populated contact fields. |
| `orcamento-2026.json` | Budget and execution presentation data; reconcile financial values and review process references and notes. |
| `contatos.json` | Institutional and nominal contacts selected by a field allowlist; verify each retained contact's publication purpose and classification. |
| `resumo-publicacao.json` | Publication time, output filenames, and aggregate counts; use it to check that the release is internally consistent. |

The implementation writes a temporary file and renames it for each JSON. This protects each file replacement; it is **not a transaction across all seven files**. A failure partway through generation can leave files from different runs. Reconcile all outputs before committing them. Publication also tolerates a failure to write its operational log, so a successful publication result does not prove that a complete audit record was stored.

The GitHub Pages workflow uses `scripts/build-pages.js` to assemble `index.html`, selected frontend assets, the seven JSONs, and two browser-side service modules (`data-service.js` and `analytics.js`) into `_site`. The builder uses explicit directory and extension rules rather than copying the whole frontend tree. New frontend directories need a reviewed change to that allowlist. It rejects symbolic links in considered source paths, fixes the output location, validates the JSONs, and replaces the previous artifact without retaining stale files.

The builder does not install dependencies, start the editable Node backend, connect to PostgreSQL, or regenerate data. Pushes to `main` and manual workflow dispatch can trigger deployment. Review the current [workflow](../.github/workflows/build.yml) before merging a change that affects public files.

Some local save paths can regenerate public JSON files. In particular, budget save routes call `publicarAposSalvamento` in `backend/server.js`. A local edit and a public release are different actions: inspect the working-tree diff after editing and review generated files before committing or deploying them.

## What the current transformations do

The general publication service removes selected **top-level** fields:

| Output | Removed field |
| --- | --- |
| Minimum standards | `respostasBrutas` |
| Formalization | `registros` |
| Budget | `arquivo` |
| Application catalog | `detru` |

The remaining objects are retained. These transformations are not recursive anonymization or a complete field allowlist. For example, removing a raw-response container does not remove personal information repeated in normalized answers or observations. Review nested fields and values when a service schema changes.

`backend/services/contatos-publication-service.js` is more selective. It reads the `Contatos_UF` and `Contatos_Pessoas` sheets and constructs the public records from named fields. Fields for national identification numbers, personal mobile numbers, and correspondence metadata are not selected by that mapping.

The retained fields still include people's names, roles, email addresses, and phone numbers. Column names such as `emailInstitucional` do not prove that every value is an institutional address. Generic source columns and phone fallback fields also require inspection. A value may contain several contacts or text copied from another column. Review the value and its purpose, not just its key.

No transformation of generated JSON changes the source workbook, prior commits, or downloaded copies. Source-material clearance and history remediation need their own decisions and controls.

## Required decisions before a data release

For each dataset, establish the source, responsible owner, version/date, intended public purpose, and authorized field set. Record the institutional decision and any conditions in the appropriate controlled record. A public release note should reference that decision only to the extent the reference itself is suitable for publication.

Review at least the following classes of content:

- **Identity and contact information:** determine whether nominal identification is necessary; prefer an organizational channel where it meets the purpose. Check names, email addresses, phone numbers, postal addresses, and identifiers inside prose as well as structured fields.
- **Administrative and financial records:** verify the meaning of amounts, dates, status labels, and process/instrument references. A source being institutionally available does not by itself decide which contextual details belong in this public snapshot.
- **Free text and provenance:** inspect observations, original answers, document references, filenames, local filesystem paths, URLs, and copied error messages. These fields can retain information omitted from the main record.
- **Operational secrets and source attachments:** keep credentials, session data, database contents, backups, raw internal documents, and unrestricted source workbooks outside the public release. Review links and embedded document metadata too.

If a field has no demonstrated publication purpose or its authorization is unresolved, keep it out of a new public release until the data owner resolves it. Do not infer permission from a previous accidental publication. Use synthetic data for development examples and demonstrations where institutional records are unnecessary.

## Release procedure

### 1. Establish the scope

Identify the datasets and fields that need to change. Confirm whether the task requires regeneration at all. Documentation, tests, and infrastructure changes usually do not require new public data.

For a documentation-only change, inspect the diff and preserve the existing snapshot. If the local pre-commit hook would regenerate files, use the project's `SKIP_PUBLICAR_DADOS=1` option for that commit. Do not use it to bypass a data review when the task actually changes public data.

### 2. Inspect sources without disclosing them

Review source files and field mappings in a controlled local environment. When recording a finding, retain file/field references, categories, and counts, not affected personal values. Do not upload a workbook, database, or complete record to a public scanner or issue tracker.

Inspect tracked files as well as the intended website artifact. Check whether any new source attachment, local configuration, dump, log, backup, or symlink has entered the release. `.gitignore` is a preventive rule for untracked files, not evidence that existing history is clean.

### 3. Generate only the approved snapshot

When regeneration is required and the source data and publication scope have been approved, use the existing publication command in the configured local environment:

```sh
npm run publicar:dados
```

This command reads operational services and source material and writes public files. It is not a read-only diagnostic. Do not run it against a live institutional database just to test documentation or security guards.

If generation fails, inspect all seven outputs and restore or regenerate a complete, coherent snapshot before proceeding. Keep recovery copies in approved private storage, outside the repository and public artifact.

### 4. Validate structure, content, and release boundaries

Run the existing JSON validator against the proposed outputs:

```sh
npm run validar:json
npm run build:pages
git diff --check
git diff --stat
git diff --name-only
```

Review the data diff locally. Reconcile totals and timestamps across datasets, compare representative records with their authorized sources, and inspect added fields and free text. Review the final assembled `_site` contents, not only the source-tree selection rules. Building replaces `_site` but leaves the source snapshots unchanged. A build failure blocks the workflow's upload step; do not use an old artifact as evidence that the proposed release passed.

Automated validators cover selected structural rules and known patterns. A successful result is not a statement that the dataset contains no personal information or that disclosure is lawful. Identification-number patterns can miss encodings and can also match unrelated numbers; names, narrative details, and contact context need human review. Failure messages in any new scan must omit matched values so that a blocked publication does not leak them into build logs.

### 5. Record the release decision

Keep a release record with the following information. Store personal approvals, restricted references, and source attachments in the institution's controlled system rather than a public issue:

```text
Source commit and snapshot date:
Datasets changed and source versions:
Responsible data owner and approval reference:
Public purpose and approved field set:
Content review completed by/date:
Structural and artifact checks/results:
Unresolved findings and release decision:
Released artifact identifier or digest:
```

Approval must cover the proposed files. A prior approval for an older schema or snapshot does not automatically cover new fields. The maintainer should confirm the release record and inspect the deployment diff before a change reaches the Pages deployment branch.

### 6. Check the deployed result

After an authorized deployment, confirm that the site reads the intended snapshot and that the read-only interface remains intact. Check filenames, dataset counts, and the publication summary without copying nominal records into public evidence. Keep the release identifier so the deployed snapshot can be traced to its reviewed commit.

## Handling an unintended disclosure

Stop further publication of the affected material, preserve a minimal private record of the finding, and notify the responsible maintainer and institutional data owner through a private channel. Determine which surfaces are affected: current site, repository tree, Git history, build artifacts, release attachments, or external copies.

Remove or replace the affected material through a coordinated remediation. Revoke exposed credentials immediately through their issuer. History rewriting, cached-copy removal, and institutional incident handling require coordination; a normal deletion commit alone does not erase earlier objects or clones. Do not silently replace operational records or invent anonymized values in financial datasets. Use an explicit, reviewed transformation or separate synthetic demonstration fixture.

## Review status and remaining work

The preparation review dated **28 November 2026** inspected the current tracked tree, selected source-workbook structure, publication code, published JSONs, dependency versions, and local request handling. It identified the need for a separate disclosure decision for existing source materials, nominal contacts, and free-text responses. It did not perform a complete historical or binary-document review, contact individuals, verify legal authority for each record, or certify institutional compliance.

The public release process remains conditional on completing those decisions and any required cleanup. See the [security policy](../SECURITY.md) for local deployment limits and dependency risks, and the [roadmap](../ROADMAP.md) for planned work.
