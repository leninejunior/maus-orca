# orca-watch

Get told when your [Orca](https://github.com/stablyai/orca) coding agents finish, get stuck, or need a person.

Running many agents (Claude Code, Codex, Gemini, OpenCode…) in Orca worktrees means someone has to notice
when each one stops. `orca-watch` compares Orca's agent list between checks and reports only the changes,
so a coordinator — a human, a script, or another AI agent — can react without reading every terminal.

- Zero dependencies, one small Node script on top of the `orca` CLI.
- Prints nothing when nothing changed, so it is cheap to run on a schedule.
- Works with a remote Orca server through `--environment`.

## Install

```sh
npm install -g github:leninejunior/orca-watch   # or clone and `npm link`
```

Needs Node 20+ and the `orca` CLI on your `PATH` (Orca running).

## Use

Check once (for cron, CI, or a bot's scheduled script):

```sh
orca-watch once
```

The first run only records a baseline. After that, each change is one JSON line:

```json
{"type":"done","from":"working","at":"2026-12-13T20:27:02.011Z","key":"3b8b…","state":"done","agent":"claude","title":"fix-login","workspace":"w123","repo":"my-app","hostId":"local","updatedAt":1797193056165}
```

Watch forever and act on each event:

```sh
orca-watch watch --interval 30 --exec 'say "agent finished"'
orca-watch watch --webhook https://example.com/hooks/orca
```

`--exec` gets the event JSON on stdin; `--webhook` receives it as a POST body.

### Event types

| type      | meaning                                             |
|-----------|-----------------------------------------------------|
| `done`    | the agent finished its turn                         |
| `blocked` / `waiting` | the agent needs a person (which one depends on the agent) |
| `gone`    | the agent's terminal closed                         |
| `started` | a new agent appeared, working (off by default)      |
| `working` | an agent went back to work (off by default)         |

Default: `done,blocked,waiting,gone`. Change with `--types`.

### Options

```
--types <list>        event types to report
--ignore <regex>      skip agents whose title matches (e.g. your long-running coordinator)
--environment <name>  a paired remote Orca server
--state <file>        snapshot file (default ~/.local/state/orca-watch/<environment>.json)
--interval <seconds>  watch mode, default 30
--exec <command>      watch mode: shell command per event, JSON on stdin
--webhook <url>       watch mode: POST each event as JSON
```

## How it works

Each check runs `orca agent list --json`, keys agents by their Orca session id, and diffs against the last
snapshot. The snapshot is written atomically (mode 600) only after a successful read, so a failed check
never loses changes — they show up on the next one.

## Roadmap

- An Orca plugin variant that reacts to `agent.status.changed` instantly instead of polling.
- Optional last-message excerpt in events.

## License

MIT
