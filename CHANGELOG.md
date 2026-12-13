# Changelog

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
