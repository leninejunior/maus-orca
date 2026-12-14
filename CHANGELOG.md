# Changelog

## Unreleased

- The desk no longer crashes when Orca refuses a message before reading it (EPIPE); the refusal lands in `outbox/failed` as intended.
- The project snippet tells a coordinator to pass `[owner]` questions on instead of answering them.

## 0.6.0

- `--repo <project>` on `once`, `watch`, `questions` and `replies`: one Orca project only, so each project can have its own bot or channel.
- Questions and replies carry `"project"`. Orca's messages name only the sender, so maus-orca finds the project from the sender's terminal or agent session, or from the other messages in the same run. When none of these says, `project` is `null` and a `--repo` filter leaves the message out.
- With `--repo`, the default seen-state file is per project, so two filters never hide each other's messages.

## 0.5.0

- `maus-orca send --to <address> <text>`: the owner can start a conversation with any run, dispatch, Orca bot, terminal or group. The desk sends it; failed sends stay in `outbox/failed`.
- `maus-orca replies`: prints new replies to what the owner sent, once each.
- `doctor` also reports messages that could not be sent.

## 0.4.0 — 2026-12-13
- `maus-orca doctor`: checks Node, the Orca CLI and the shape of its output, whether the desk is alive, and answers that failed. Exit 1 when something is wrong, so a daily job can warn you before a question is lost.
- The desk writes a heartbeat every tick.
- Tests run on every push (macOS and Linux, Node 20 and 22); releases publish to npm.

## 0.3.0 — 2026-12-13
- Renamed from orca-watch to **maus-orca** (`orca-watch` still works as an alias; the state folder moves on first use).
- `maus-orca init` adds or updates the `[owner]` block in a project's AGENTS.md / CLAUDE.md.
- `docs/INSTALL.md`: steps a coding agent follows to install it and prove it works.

## 0.2.0
- Owner desk: `questions`, `answer`, `desk`.

## 0.1.0
- `once` / `watch`: report agent state changes to a command or webhook.
