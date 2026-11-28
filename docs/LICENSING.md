# Licensing status

**Status: project-wide license pending confirmation of rights ownership and
authority to license.**

At reviewed commit
[`76365e5047c4e9a4a9b853661d9160d69b614f7b`](https://github.com/Masselorc/FOMENTO-ONASP/tree/76365e5047c4e9a4a9b853661d9160d69b614f7b),
the repository contains no project-wide `LICENSE`, `COPYING`, or `NOTICE` file,
and `package.json` declares no project license. No MIT or Apache 2.0 license has
been applied by this documentation change.

This document records the pending decision. It does not grant additional rights,
assert that the GitHub account holder owns all rights, or replace the licenses of
third-party components or any rights provided by law.

## Public visibility and open-source licensing

Public repository visibility allows people to inspect the published source. It
does not establish the permissions needed to use, modify, and distribute the
project as open-source software. GitHub's platform terms and statutory rights are
separate from a project-wide license.

Until an authorized license is recorded, describe FOMENTO-ONASP as **publicly
viewable source code with licensing pending**. Do not display an MIT,
Apache-2.0, or OSI-approved badge, or claim that a new license applies to the
entire repository.

Sources: [GitHub's repository licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)
and the [Open Source Definition](https://opensource.org/osd).

## Ownership must be established first

The author, the economic rights holder, the GitHub repository owner, and the
person authorized to grant a license may be different parties.

For software developed in connection with Brazilian public service,
[Article 4 of Law No. 9,609/1998](https://www2.camara.leg.br/legin/fed/lei/1998/lei-9609-19-fevereiro-1998-364738-normaatualizada-pl.html)
is relevant. Subject to a contrary arrangement, it assigns rights to the
employer, contracting party, or public body in the circumstances described in
the article, including development arising from the duties of the relationship.
Paragraph 2 addresses software unrelated to that relationship and developed
without the listed resources, information, materials, facilities, or equipment.

The repository alone does not establish which circumstances apply here. Its
location under a personal GitHub account is not an ownership determination.

Before adding a license, record:

1. The rights holder or holders for the project code and documentation.
2. The basis for the decision, including any applicable assignment, institutional
   authorization, or agreement concerning software developed in public service.
3. Who may authorize release and which files and contributions the authorization
   covers.
4. The provenance and existing terms of third-party code, assets, and
   contributions, including material outside package-manager dependencies.

Keep internal authorizations and personal details in their appropriate records.
The public repository needs the resulting license, correct attribution, and any
necessary non-sensitive scope note, not copies of confidential administrative
documents.

## Candidate licenses

Both options below are OSI-approved licenses. They are candidates for the
authorized rights holder to consider; this table selects neither.

| Candidate | Key terms relevant to the decision | Maintenance requirements |
| --- | --- | --- |
| [MIT](https://opensource.org/license/mit) | Broad permissions, with a short license text and warranty/liability disclaimers. It does not contain the express patent-license clause present in Apache 2.0. | Include the correct copyright notice and retain the copyright and permission notices in copies or substantial portions. |
| [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) | Broad permissions with an express contributor patent grant and patent-litigation termination terms. Section 6 does not grant trademark rights, apart from its stated descriptive uses. | Preserve required notices, identify modified files, include the license on redistribution, and carry relevant attribution from an existing `NOTICE` file when applicable. |

Use the official, unmodified license text when a choice is authorized. Additional
restrictions on commercial use or eligible users would change the terms and must
not be presented as the standard MIT or Apache 2.0 license.

## Scope of a future release

Licensing the software does not, by itself, authorize publication or reuse of
personal data, restricted administrative records, credentials, third-party
documents, or institutional marks. These materials need their own rights and
disclosure assessment.

Dependencies retain their own licenses. A future project license must not erase
third-party notices or imply that all bundled material has the same owner.

## Applying the authorized decision

Once ownership and authority are confirmed:

1. Add the approved license text in a root `LICENSE` file with accurate
   attribution where required. Do not insert an assumed rights holder.
2. Document any distinct treatment of datasets, documentation, logos, and
   third-party material.
3. Preserve required third-party notices and add a `NOTICE` file if applicable.
4. Update the README and package metadata to reflect the authorized license.
5. Review the resulting diff before releasing it and retain the authorization
   reference in the appropriate internal record.

Until those steps are complete, this status remains pending.
