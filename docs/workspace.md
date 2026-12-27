# Managing your Rezzy files

Installing Rezzy creates no personal workspace. As you write an application, Rezzy creates individual Markdown notes in `~/rezzy/profile/` only when it has confirmed details to save. Say “don't save career memory” for a one-off request.

Critique-only reviews are read-only by default. An application for a friend stays separate from your career memory.

Each opening gets its own folder under `~/rezzy/applications/`. Look for `resume.tex`, `resume.pdf`, `cover-letter.tex` and `cover-letter.pdf`. Successful builds save independent pairs under `history/`.

To change the workspace, put `workspace = "~/Documents/rezzy"` in `~/.rezzy/config.toml`. This affects future lookups and does not move existing files. Edit or delete your profile notes directly. Removing a profile leaves previously saved applications and their history intact. Remove those separately if desired.

For more detail, see [how Rezzy manages career memory and application files](../skills/rezzy/references/workspace.md).
