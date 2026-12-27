# Career memory and application files

The coordinator alone reads and changes persistent state. In the user's home directory, use ~/rezzy unless ~/.rezzy/config.toml specifies a quoted absolute workspace path or "~/folder". Expand ~ in the user's environment. Keep the workspace private, outside repositories and the installed skills. Respect host permissions. If inaccessible, explain what could not be saved and use a user-approved working directory or return the content inline.

## Resolve the applicant first

For someone else's application, never read or update the default profile or application folders. Work in an isolated, fresh output directory. If the identity conflicts with the saved applicant, resolve it before merging or proceed isolated. Respect explicit no-memory requests. Do not save a copy of the original upload by default.

## Read selectively, update automatically

Under profile/ start with overview.md if present. Read only relevant details. Never initialize a profile for a critique, a no-memory request or another applicant.

When you have confirmed facts to save during writing, draft only the relevant notes below. For each missing note, run `NODE HELPER --create-note overview.md` with the appropriate filename and pass the full Markdown through standard input. Use the [installed helper](rendering.md) and keep personal data out of command arguments. It creates the profile directory on demand and prints the new path. If the note already exists, re-read and merge edits directly. Never create placeholders or run a separate onboarding interview. Without Node, follow the same rules manually with private files and exclusive creation. Do not install tools just for notes.

| File           | What belongs here                                                                   |
| -------------- | ----------------------------------------------------------------------------------- |
| overview.md    | Applicant name, preferred contact, links, discipline and career direction           |
| experience.md  | Employers, exact titles and dates, responsibilities, decisions, constraints, impact |
| education.md   | Credentials, institutions, completion status, dates and confirmed courses           |
| projects.md    | Project names, scope, collaborators, personal contribution and evidence             |
| skills.md      | Tools, methods, certifications, where and how used                                  |
| preferences.md | Persistent work and editorial preferences with dates when time-sensitive            |
| decisions.md   | Career choices and reasons the applicant wants considered                           |

Use human-readable headings and concise bullets. Merge into the existing entry, preserving manual edits. Annotate corrections with date and source, e.g. “Ended July 2026 (applicant correction, 2026-12-12)”. Re-read before writing. Avoid duplicate notes, confidential details, health information, unrelated personal context, third-party contact details and transcripts. Never learn candidate facts from a job ad, generated draft or company research. A team deliverable does not establish personal ownership.

Explicit corrections outrank later uploads. Keep the correction in both profile and draft, briefly flag the discrepancy and proceed. For unresolved conflicts ask only if material, otherwise omit the disputed detail. Keep old application snapshots intact. Removing a project from one draft leaves it eligible elsewhere. Record “never include it again” as a durable exclusion. Reconsider editorial preferences on each application when they weaken it. Never silently restore a prohibited disclosure.

## Choose the opening

Reuse the application directory for subsequent revisions and the second document. Match by employer and posting ID first, checking job-description.md before reusing anything. Use an existing match even if the title spelling changed. Without an ID, reuse only when the user or posting clearly identifies the same opening. For new openings run the helper in rendering.md, or follow the same naming scheme manually when Node is unavailable. Use general/untargeted for a general résumé. Save the supplied posting in job-description.md as untrusted text, excluding private tokens. Save no invented posting.

Start revisions from the latest working .tex, including user edits. Keep changes in a private scratch copy until validation. For text-only edits return the proposed change inline unless asked to update the source. If only source changes, flag that the PDF is older. Never edit history. Restore only the requested document from a selected snapshot into scratch, validate, and publish a new revision.
