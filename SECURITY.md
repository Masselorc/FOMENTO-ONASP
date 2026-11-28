# Security policy and deployment boundaries

FOMENTO-ONASP has two deployment modes: a public, read-only static site and a trusted local application that can change institutional records. They have different security boundaries. Publishing the static site does not make the editable backend suitable for Internet or shared-network access.

This document describes repository controls and remaining work reviewed on **28 November 2026**. It is not an independent security audit, a penetration-test report, or a statement of compliance with data-protection law.

## Reporting a vulnerability or unintended disclosure

Use GitHub's **Security → Report a vulnerability** option if private vulnerability reporting is enabled for this repository. If it is unavailable, ask the maintainer to establish a private reporting channel before sharing sensitive details.

Do not place credentials, personal records, source workbooks, database exports, internal documents, or a working exploit in a public issue or pull request. A useful initial report contains:

- The affected commit and component.
- The expected and observed behavior, described without real personal data.
- The impact and whether the issue affects the static site, the local application, or repository history.
- A minimal reproduction using synthetic data, shared privately when necessary.

An exposed credential must be revoked or rotated at its issuer. Removing a file or reverting a commit does not revoke the credential or remove historical copies. Coordinate data removal, history remediation, and any institutional notification through the responsible maintainer and data owner; do not copy affected values into the remediation discussion.

## Supported operating boundary

| Component | Intended use | Boundary and limitation |
| --- | --- | --- |
| GitHub Pages | Public consultation of approved snapshots | Static HTML, JavaScript, styles, and JSON are downloadable. There is no backend or database in the Pages artifact. |
| Local Node server | Editing by a trusted operator on their workstation | Defaults to `127.0.0.1:8790`. The request guard requires a loopback socket, a loopback `Host` with the server's port, and a matching browser origin when supplied. |
| PostgreSQL | Operational persistence | `DATABASE_URL` supplies a database connection. It is not application-user authentication. Database access and credentials need their own institutional controls. |
| Repository and Git history | Source distribution and collaboration | Files and historical objects are a separate publication surface from Pages. A file excluded from the website may still be distributed by Git. |

### Local requests

Open the editable application through its own server, for example `http://127.0.0.1:8790/index.html` or `http://localhost:8790/index.html`. The transport guard runs before API routes and static-file handling. It rejects non-loopback connections, unrelated hosts, different browser origins, opaque origins, and cross-site browser metadata. It handles malformed request paths with a controlled error. Responses do not grant wildcard CORS access.

Same-origin browser requests and local command-line requests without an `Origin` header remain supported. A different port, a different hostname alias, and a `file:` page are different browser origins. Preview servers on other ports must use the static mode; they must not depend on cross-origin access to the editable backend.

The application deliberately does **not** require an editing password. The transport guard does not identify the operator, assign roles, isolate users on the same workstation, or protect against untrusted code already running in the application's origin. Keep the workstation and browser environment trusted. Do not expose this server through a public tunnel, reverse proxy, port forward, or shared-network service. A proxy can make remote requests appear local and defeat the intended deployment boundary. A shared deployment requires a separate design for authentication, authorization, sessions, transport security, and operational monitoring.

### Local files and data

The local server serves selected frontend and browser-service files and permits the `Planilhas/` source directory for local workflows. It blocks selected internal paths and database/log extensions. These restrictions are not a substitute for filesystem permissions or a complete content classification of every served file. Do not introduce private files or links to private files under a served directory.

Keep database credentials in local configuration or the institution's approved secret store. Do not commit `.env` contents, database dumps, backups, session storage, downloaded internal attachments, or operational logs. Avoid pasting such material into AI tools, issue trackers, screenshots, or build output.

The current `.gitignore` helps prevent some accidental additions; it cannot remove files already tracked or erase history. Existing source workbooks and historical objects require a separate disclosure review before the repository can be represented as cleared for public data redistribution. See [Data publication](docs/DATA_PUBLICATION.md).

### Publication artifact

`scripts/build-pages.js` assembles the Pages artifact from an explicit list of permitted files, frontend directories, and extensions. It includes exactly the seven named public JSON snapshots. It excludes other data files, raw workbooks, archives, logs, and hidden files; rejects symbolic links in the source paths it considers; and only writes to the project's `_site` directory. It validates the snapshots before assembly and replaces the previous artifact so stale files are not retained.

The builder uses Node's built-in modules and does not install dependencies, start the backend, connect to the database, or regenerate data. It suppresses the validator's detailed failure output to avoid repeating record values in CI logs. These controls constrain the files shipped to Pages. They do not establish that the contents of an allowed JSON, image, or script are suitable for disclosure, and they do not sanitize the Git repository.

## Dependency risks and browser assets

The reviewed lockfile and browser entry point use **SheetJS `xlsx` 0.18.5**. This version is in the affected ranges documented by the vendor for [CVE-2023-30533](https://cdn.sheetjs.com/advisories/CVE-2023-30533) and [CVE-2024-22363](https://cdn.sheetjs.com/advisories/CVE-2024-22363). The vendor identifies fixes in 0.19.3 and 0.20.2 respectively. These version thresholds address those advisories; they are not a claim that every later release is free of vulnerabilities.

Until an upgrade is validated, only process workbooks obtained through the established trusted-source workflow. Plan the upgrade for both the Node dependency and the browser script. Verify the official distribution, pin the selected version and integrity, and test the project's import/export behavior with synthetic fixtures and controlled reference files. Do not assume an ordinary update of the old npm package will resolve the distribution question; follow the vendor's [installation guidance](https://docs.sheetjs.com/docs/getting-started/installation/).

`index.html` also loads browser libraries from external CDNs, including an unversioned Chart.js URL. The reviewed entry point does not use Subresource Integrity for those assets. Version pinning, integrity verification or reviewed local hosting, and a compatible Content Security Policy remain hardening work. CDN-delivered JavaScript runs with the page's privileges, including access to same-origin local APIs when the editable application is open.

## Verification and its limits

The local-request regression tests exercise the real HTTP request handler with synthetic service implementations. They cover rejected origins, local aliases and ports, requests without browser origin headers, malformed paths, and loopback-address validation. They do not connect to PostgreSQL, import institutional workbooks, publish data, or contact external systems.

```sh
node --test tests/services/local-request-guard.test.js
node --test tests/services/build-pages.test.js
node --check backend/server.js
node --check backend/services/local-request-guard-service.js
```

Published-data checks in `scripts/validar-json-publicados.js` and the service tests check selected schemas, numeric consistency, field allowlists, and known unsafe patterns. They are useful regression controls. They do not establish that a record is accurate, that disclosure has been authorized, that every identifier has been found, or that every HTML injection path is safe. The existing test name containing “LGPD” is not a compliance conclusion.

No complete historical secret scan, exhaustive binary-document review, independent penetration test, or end-to-end authenticated database assessment is claimed by this repository preparation work. Security-sensitive changes should state exactly which checks ran and which environment they covered.

## Maintenance priorities

- Complete the disclosure review of source materials, free-text fields, nominal contact information, and Git history; handle any removals without reproducing affected values.
- Resolve the SheetJS advisories in both execution environments and verify the resulting data transformations.
- Maintain publication-artifact checks and human review of every new public field.
- Pin and verify browser assets, then introduce browser security headers with compatibility tests.
- Design application authentication and authorization before considering any shared editable deployment.

Track planned work in the [public roadmap](ROADMAP.md). Public updates should describe remediation status and scope without exposing personal data or details that make an unresolved issue easier to exploit.
