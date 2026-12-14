# Installing maus-orca — instructions for an AI agent

You are a coding agent (Claude Code, Codex, …) and someone asked you to install maus-orca.
Follow these steps in order and report each one. Do not skip the checks.

1. **Check the requirements.** `node --version` must be 20 or newer and `orca --version` must work.
   If either fails, stop and tell the person what is missing.
2. **Install the command** on the machine where Orca runs:
   ```sh
   npm install -g maus-orca
   maus-orca --help
   ```
3. **Teach the projects' agents to ask the owner.** Ask the person which project folders to set up
   (or use the current one). In each folder run:
   ```sh
   maus-orca init
   ```
   It adds a marked block to `AGENTS.md` (and to `CLAUDE.md` if that exists), keeps everything else,
   and running it again only updates the block. Show the person the diff; commit only if they ask.
4. **Open the desk.** It must run inside an Orca terminal, because Orca only accepts replies sent from one:
   ```sh
   orca terminal create --title "Owner desk (maus-orca)" --command "maus-orca desk" --json
   ```
   Leave it open. One desk serves every project and run on this Orca.
5. **Prove it works.** From that Orca terminal or any agent inside Orca, send a test question:
   ```sh
   orca orchestration send --to run:<a run id> --type question \
     --subject "[owner] maus-orca test: reply ok" --body "Install check. Options: ok. I recommend: ok."
   ```
   Then, from anywhere on the machine:
   ```sh
   maus-orca questions --subject '^\[owner\]' --all   # the test question must appear
   maus-orca answer <its msg id> "ok"
   ```
   Within about 10 seconds the answer file moves to `~/.local/state/maus-orca/answers/sent/`.
   If it lands in `answers/failed/`, read the error inside it and report it.
6. **Check health.** Run `maus-orca doctor`; every line must say `"ok":true`. Suggest the person runs it
   once a day (cron or their chat bot) so a broken setup is noticed before a question is lost.
7. **Connect the owner's chat** (optional). Any bot or script that can run a command every few minutes
   can poll `maus-orca questions --subject '^\[owner\]'`, show each question to the owner, and send
   the owner's literal answer back with `maus-orca answer <id> "<text>"`.
   For the other direction, when the owner wants to tell an agent something, the bot runs
   `maus-orca send --to run:<id> "<text>"` (or `bot:<name>`, `dispatch:<id>`, `@group`), and polls
   `maus-orca replies` to show what comes back. Use `--thread <msg_id>` to keep one conversation going.
   One bot or channel per project: add `--repo "<project name as Orca shows it>"` to `questions`,
   `replies` and `watch`, and give each its own `--state` file.

Never put secrets, passwords or customer data in questions or answers.
