<p align="center">
  <img src="assets/hero.svg" alt="maus-orca: your Orca agents ask, you answer from anywhere" width="100%">
</p>

<p align="center">
  <b>English</b> · <a href="README.pt-BR.md">Português</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-2DD4BF" alt="MIT">
  <img src="https://img.shields.io/badge/node-%E2%89%A520-38BDF8" alt="Node 20+">
  <img src="https://img.shields.io/badge/dependencies-0-F59E0B" alt="zero dependencies">
  <img src="https://img.shields.io/badge/works%20with-Orca-7DD3FC" alt="works with Orca">
</p>

# maus-orca

**Run a fleet of coding agents in [Orca](https://github.com/stablyai/orca) without babysitting terminals.**
`maus-orca` tells you when an agent finishes, gets stuck or has a question, and carries your answer
back to the agent that asked. Use your phone, your team chat, a bot, or a webhook.

- 🛎️ **Questions reach you.** Agents ask through Orca's own messaging; you see them wherever you are.
- ↩️ **Answers go back.** `maus-orca answer <id> "ship it"` and the waiting agent wakes up with it.
- 💬 **You can start the talk too.** `maus-orca send --to run:<id> "pause the deploy"` reaches any run, worker, Orca bot or group, and `maus-orca replies` brings their answers back.
- 👀 **Stuck agents get noticed.** Done, blocked, waiting or gone: one JSON line per change, silence otherwise.
- 🖥️ **Local or VPS.** Agents on SSH hosts show up in your local Orca. One watcher covers them all.
- 🪶 **Zero dependencies.** One small Node script on top of the `orca` CLI. Cheap enough to run every minute.

## How it works

```mermaid
flowchart LR
  A[🤖 Agents in Orca<br/>local or SSH hosts] -- "orchestration send<br/>[owner] question" --> I[(Orca inbox)]
  I -- "maus-orca questions" --> C[📱 You: chat, bot,<br/>webhook, phone]
  C -- "maus-orca answer" --> Q[[answer queue]]
  Q --> D[🛎️ Desk terminal<br/>maus-orca desk]
  D -- "orchestration reply" --> A
  C -- "maus-orca send" --> Q
  D -- "orchestration send" --> A
  A -- "reply in thread" --> I
  I -- "maus-orca replies" --> C
```

Orca only accepts a reply sent from inside one of its terminals. That is why there is a **desk**: a small
loop in one Orca terminal that delivers the answers you queue from anywhere else on the machine.
Reading questions and agent states works from outside Orca, so your bot or script needs nothing special.

## Install

> **Easiest:** ask your coding agent (Claude Code, Codex…) inside Orca:
> *"Install maus-orca following https://github.com/leninejunior/maus-orca/blob/main/docs/INSTALL.md"*.
> It installs the command, sets up your projects and opens the desk, then proves it works.

By hand:

```sh
npm install -g maus-orca
```

Needs Node 20+ and the `orca` CLI on your `PATH`, with Orca running.

## Quick start

**1. Open the desk.** Run it in an Orca terminal (any workspace) and leave it open:

```sh
maus-orca desk
```

**2. Tell your agents how to reach you.** In each project folder run `maus-orca init`. It adds the block in
[`docs/AGENTS-snippet.md`](docs/AGENTS-snippet.md) to `AGENTS.md` / `CLAUDE.md` (safe to run again). It tells them to ask with:

```sh
orca orchestration send --to run:<your run> --type question \
  --subject "[owner] Ship the fix tonight or wait?" --body "Options: ship / wait. I recommend ship."
```

**3. Read and answer** from a script, a cron job or your chat bot:

```sh
maus-orca questions --subject '^\[owner\]'
# {"type":"question","id":"msg_d3ae…","run":"run_df37…","subject":"[owner] Ship the fix tonight or wait?", …}

maus-orca answer msg_d3ae… "ship"
```

The desk delivers it within ~10 seconds and the agent carries on.

**4. (Optional) Watch agent states:**

```sh
maus-orca once                                  # one check, prints changes only
maus-orca watch --webhook https://example.com/hooks/orca
maus-orca watch --exec 'say "an agent needs you"' --types blocked,waiting
```

## Commands

| command | what it does |
|---|---|
| `maus-orca questions [--all] [--subject <regex>] [--kinds …]` | prints questions nobody answered yet, each one once (`--all` repeats them) |
| `maus-orca answer <msg_id> <text…>` | queues your answer (`--body-file <path\|->` for long text) |
| `maus-orca send --to <address> <text…>` | queues a message you start: `run:<id>`, `dispatch:<id>`, `bot:<name>`, `term_<handle>` or `@group`. Options: `--subject`, `--type status\|handoff\|question\|escalation\|decision_gate` (default `status`, `handoff` for bots), `--priority normal\|high\|urgent`, `--thread <msg_id>` to continue a conversation, `--body-file` |
| `maus-orca replies [--all]` | prints new replies to messages you sent, each one once |
| `--repo <project>` | on `once`, `watch`, `questions` and `replies`: only that Orca project (the name Orca shows). Every question and reply also carries `"project"`, found from the sender's terminal or session, or its run; `null` when Orca no longer knows |
| `maus-orca doctor` | checks Orca, the desk, failed answers and failed messages; exit 1 when something is wrong (run it daily) |
| `maus-orca init [dir]` | adds (or updates) the block in the project's `AGENTS.md`/`CLAUDE.md` that tells agents to ask you with `[owner]` |
| `maus-orca desk` | runs **inside** an Orca terminal; delivers queued answers and messages. With `--exec`/`--webhook` it also pushes new questions and agent changes |
| `maus-orca once` | checks agent states once and prints one JSON line per change |
| `maus-orca watch` | the same, every `--interval` seconds, with `--exec`/`--webhook` delivery |

Common options: `--types`, `--ignore <regex>`, `--environment <paired server>`, `--state <file>`,
`--interval <s>`, `--exec <cmd>` (event JSON on stdin), `--webhook <url>` (JSON POST).

### Agent events

| type | meaning |
|---|---|
| `done` | the agent finished its turn |
| `blocked` / `waiting` | the agent needs a person |
| `gone` | the agent's terminal closed |
| `started` / `working` | new or resumed work (off by default) |

The first check only records a baseline. State lives in `~/.local/state/maus-orca/`, written atomically with mode 600.

## Updating

```sh
npm update -g maus-orca      # then restart the desk terminal
maus-orca doctor             # everything should say "ok":true
```

What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## Remote machines

The simplest setup is **one local Orca with your servers added as SSH hosts**: agents run on the VPS, Orca
mirrors them locally, and one desk covers everything. If you need it to run with your computer off, run
Orca with `orca serve` on the server and point `maus-orca` at it with `--environment`.

## Safety

- Answer ids are checked (`msg_…` only), so a queued answer cannot write outside its folder.
- Nothing is sent anywhere unless you pass `--exec` or `--webhook`.
- A failed reply is kept in `answers/failed/` with its error. Nothing is lost silently.

## License

MIT © Lenine Júnior
