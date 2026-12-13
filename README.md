<p align="center">
  <img src="assets/hero.svg" alt="orca-watch: your Orca agents ask, you answer from anywhere" width="100%">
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

# orca-watch

**Run a fleet of coding agents in [Orca](https://github.com/stablyai/orca) without babysitting terminals.**
`orca-watch` tells you when an agent finishes, gets stuck or has a question, and carries your answer
back to the agent that asked. Use your phone, your team chat, a bot, or a webhook.

- 🛎️ **Questions reach you.** Agents ask through Orca's own messaging; you see them wherever you are.
- ↩️ **Answers go back.** `orca-watch answer <id> "ship it"` and the waiting agent wakes up with it.
- 👀 **Stuck agents get noticed.** Done, blocked, waiting or gone: one JSON line per change, silence otherwise.
- 🖥️ **Local or VPS.** Agents on SSH hosts show up in your local Orca. One watcher covers them all.
- 🪶 **Zero dependencies.** One small Node script on top of the `orca` CLI. Cheap enough to run every minute.

## How it works

```mermaid
flowchart LR
  A[🤖 Agents in Orca<br/>local or SSH hosts] -- "orchestration send<br/>[owner] question" --> I[(Orca inbox)]
  I -- "orca-watch questions" --> C[📱 You: chat, bot,<br/>webhook, phone]
  C -- "orca-watch answer" --> Q[[answer queue]]
  Q --> D[🛎️ Desk terminal<br/>orca-watch desk]
  D -- "orchestration reply" --> A
```

Orca only accepts a reply sent from inside one of its terminals. That is why there is a **desk**: a small
loop in one Orca terminal that delivers the answers you queue from anywhere else on the machine.
Reading questions and agent states works from outside Orca, so your bot or script needs nothing special.

## Install

```sh
npm install -g github:leninejunior/orca-watch
```

Needs Node 20+ and the `orca` CLI on your `PATH`, with Orca running.

## Quick start

**1. Open the desk.** Run it in an Orca terminal (any workspace) and leave it open:

```sh
orca-watch desk
```

**2. Tell your agents how to reach you.** Paste [`docs/AGENTS-snippet.md`](docs/AGENTS-snippet.md) into
your project's `AGENTS.md` / `CLAUDE.md`. It tells them to ask with:

```sh
orca orchestration send --to run:<your run> --type question \
  --subject "[owner] Ship the fix tonight or wait?" --body "Options: ship / wait. I recommend ship."
```

**3. Read and answer** from a script, a cron job or your chat bot:

```sh
orca-watch questions --subject '^\[owner\]'
# {"type":"question","id":"msg_d3ae…","run":"run_df37…","subject":"[owner] Ship the fix tonight or wait?", …}

orca-watch answer msg_d3ae… "ship"
```

The desk delivers it within ~10 seconds and the agent carries on.

**4. (Optional) Watch agent states:**

```sh
orca-watch once                                  # one check, prints changes only
orca-watch watch --webhook https://example.com/hooks/orca
orca-watch watch --exec 'say "an agent needs you"' --types blocked,waiting
```

## Commands

| command | what it does |
|---|---|
| `orca-watch questions [--all] [--subject <regex>] [--kinds …]` | prints questions nobody answered yet, each one once (`--all` repeats them) |
| `orca-watch answer <msg_id> <text…>` | queues your answer (`--body-file <path\|->` for long text) |
| `orca-watch desk` | runs **inside** an Orca terminal; delivers queued answers. With `--exec`/`--webhook` it also pushes new questions and agent changes |
| `orca-watch once` | checks agent states once and prints one JSON line per change |
| `orca-watch watch` | the same, every `--interval` seconds, with `--exec`/`--webhook` delivery |

Common options: `--types`, `--ignore <regex>`, `--environment <paired server>`, `--state <file>`,
`--interval <s>`, `--exec <cmd>` (event JSON on stdin), `--webhook <url>` (JSON POST).

### Agent events

| type | meaning |
|---|---|
| `done` | the agent finished its turn |
| `blocked` / `waiting` | the agent needs a person |
| `gone` | the agent's terminal closed |
| `started` / `working` | new or resumed work (off by default) |

The first check only records a baseline. State lives in `~/.local/state/orca-watch/`, written atomically with mode 600.

## Remote machines

The simplest setup is **one local Orca with your servers added as SSH hosts**: agents run on the VPS, Orca
mirrors them locally, and one desk covers everything. If you need it to run with your computer off, run
Orca with `orca serve` on the server and point `orca-watch` at it with `--environment`.

## Safety

- Answer ids are checked (`msg_…` only), so a queued answer cannot write outside its folder.
- Nothing is sent anywhere unless you pass `--exec` or `--webhook`.
- A failed reply is kept in `answers/failed/` with its error. Nothing is lost silently.

## License

MIT © Lenine Júnior
