<p align="center">
  <img src="assets/hero.svg" alt="maus-orca: seus agentes do Orca perguntam, você responde de onde estiver" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Português</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/licen%C3%A7a-MIT-2DD4BF" alt="MIT">
  <img src="https://img.shields.io/badge/node-%E2%89%A520-38BDF8" alt="Node 20+">
  <img src="https://img.shields.io/badge/depend%C3%AAncias-0-F59E0B" alt="zero dependências">
  <img src="https://img.shields.io/badge/funciona%20com-Orca-7DD3FC" alt="funciona com o Orca">
</p>

# maus-orca

**Toque uma frota de agentes de código no [Orca](https://github.com/stablyai/orca) sem ficar de babá de terminal.**
O `maus-orca` avisa quando um agente termina, trava ou tem uma pergunta, e leva a sua resposta de volta
para o agente que perguntou. Funciona pelo celular, pelo chat da equipe, por um bot ou por webhook.

- 🛎️ **A pergunta chega até você.** Os agentes perguntam pelo próprio Orca e você vê onde estiver.
- ↩️ **A resposta volta.** `maus-orca answer <id> "pode subir"` e o agente que esperava acorda com ela.
- 💬 **Você também puxa a conversa.** `maus-orca send --to run:<id> "segura o deploy"` chega em qualquer run, worker, bot do Orca ou grupo, e `maus-orca replies` traz as respostas de volta.
- 👀 **Agente travado não passa batido.** Concluído, travado, esperando ou fechado: uma linha JSON por mudança, silêncio no resto.
- 🖥️ **Local ou VPS.** Agentes em servidores SSH aparecem no seu Orca local. Um só vigia cobre todos.
- 🪶 **Zero dependências.** Um script Node pequeno em cima da CLI `orca`. Barato para rodar todo minuto.

## Como funciona

```mermaid
flowchart LR
  A[🤖 Agentes no Orca<br/>local ou SSH] -- "orchestration send<br/>[owner] question" --> I[(caixa do Orca)]
  I -- "maus-orca questions" --> C[📱 Você: chat, bot,<br/>webhook, celular]
  C -- "maus-orca answer" --> Q[[fila de respostas]]
  Q --> D[🛎️ Terminal mesa<br/>maus-orca desk]
  D -- "orchestration reply" --> A
  C -- "maus-orca send" --> Q
  D -- "orchestration send" --> A
  A -- "reply in thread" --> I
  I -- "maus-orca replies" --> C
```

O Orca só aceita resposta enviada de dentro de um terminal dele. Por isso existe a **mesa**: um laço
pequeno num terminal do Orca que entrega as respostas que você enfileira de qualquer outro lugar da máquina.
Ler perguntas e estados funciona de fora do Orca, então o seu bot ou script não precisa de nada especial.

## Instalar

> **Jeito mais fácil:** peça ao seu agente (Claude Code, Codex…) dentro do Orca:
> *"Instala o maus-orca seguindo https://github.com/leninejunior/maus-orca/blob/main/docs/INSTALL.md"*.
> Ele instala o comando, prepara os projetos, abre a Mesa e prova que funciona.

Na mão:

```sh
npm install -g maus-orca
```

Precisa do Node 20+ e da CLI `orca` no `PATH`, com o Orca aberto.

## Começo rápido

**1. Abra a mesa.** Rode num terminal do Orca (qualquer workspace) e deixe aberto:

```sh
maus-orca desk
```

**2. Diga aos agentes como falar com você.** Em cada pasta de projeto rode `maus-orca init`. Ele põe o bloco de
[`docs/AGENTS-snippet.md`](docs/AGENTS-snippet.md) no `AGENTS.md` / `CLAUDE.md` (pode rodar de novo sem duplicar). Ele manda perguntar assim:

```sh
orca orchestration send --to run:<seu run> --type question \
  --subject "[owner] Subo a correção hoje ou espero?" --body "Opções: subir / esperar. Recomendo subir."
```

**3. Leia e responda** por um script, um cron ou o seu bot de chat:

```sh
maus-orca questions --subject '^\[owner\]'
# {"type":"question","id":"msg_d3ae…","run":"run_df37…","subject":"[owner] Subo a correção hoje ou espero?", …}

maus-orca answer msg_d3ae… "subir"
```

A mesa entrega em uns 10 segundos e o agente segue.

**4. (Opcional) Vigie o estado dos agentes:**

```sh
maus-orca once                                  # uma checagem, só imprime mudanças
maus-orca watch --webhook https://exemplo.com/hooks/orca
maus-orca watch --exec 'say "um agente precisa de você"' --types blocked,waiting
```

## Comandos

| comando | o que faz |
|---|---|
| `maus-orca questions [--all] [--subject <regex>] [--kinds …]` | mostra perguntas ainda sem resposta, cada uma uma vez (`--all` repete) |
| `maus-orca answer <msg_id> <texto…>` | enfileira a sua resposta (`--body-file <arquivo\|->` para texto longo) |
| `maus-orca send --to <endereço> <texto…>` | põe na fila uma mensagem que você começa: `run:<id>`, `dispatch:<id>`, `bot:<nome>`, `term_<handle>` ou `@grupo`. Opções: `--subject`, `--type status\|handoff\|question\|escalation\|decision_gate` (padrão `status`, `handoff` para bots), `--priority normal\|high\|urgent`, `--thread <msg_id>` para continuar uma conversa, `--body-file` |
| `maus-orca replies [--all]` | mostra as respostas novas ao que você mandou, uma vez cada |
| `--repo <projeto>` | em `once`, `watch`, `questions` e `replies`: só aquele projeto do Orca (o nome que o Orca mostra). Toda pergunta e resposta também traz `"project"`, descoberto pelo terminal ou sessão de quem mandou, ou pelo run; `null` quando o Orca já não sabe |
| `maus-orca doctor` | confere o Orca, a Mesa, respostas e mensagens que falharam; sai com 1 se algo estiver errado (rode todo dia) |
| `maus-orca init [pasta]` | põe (ou atualiza) no `AGENTS.md`/`CLAUDE.md` do projeto o bloco que ensina os agentes a perguntar com `[owner]` |
| `maus-orca desk` | roda **dentro** de um terminal do Orca e entrega as respostas e mensagens da fila. Com `--exec`/`--webhook` também empurra perguntas novas e mudanças dos agentes |
| `maus-orca once` | confere o estado dos agentes uma vez, uma linha JSON por mudança |
| `maus-orca watch` | o mesmo a cada `--interval` segundos, com entrega por `--exec`/`--webhook` |

Opções comuns: `--types`, `--ignore <regex>`, `--environment <servidor pareado>`, `--state <arquivo>`,
`--interval <s>`, `--exec <cmd>` (JSON do evento na entrada), `--webhook <url>` (POST em JSON).

### Eventos dos agentes

| tipo | significado |
|---|---|
| `done` | o agente terminou a rodada |
| `blocked` / `waiting` | o agente precisa de uma pessoa |
| `gone` | o terminal do agente fechou |
| `started` / `working` | trabalho novo ou retomado (desligado por padrão) |

A primeira checagem só grava a base. O estado fica em `~/.local/state/maus-orca/`, gravado de forma atômica com permissão 600.

## Atualizar

```sh
npm update -g maus-orca      # depois reinicie o terminal da Mesa
maus-orca doctor             # tudo deve dizer "ok":true
```

O que mudou em cada versão: [CHANGELOG.md](CHANGELOG.md).

## Máquinas remotas

O jeito mais simples é **um Orca local com os servidores cadastrados como hosts SSH**: os agentes rodam na
VPS, o Orca espelha tudo no local e uma mesa só cobre tudo. Se precisar funcionar com o computador
desligado, rode o Orca com `orca serve` no servidor e aponte o `maus-orca` para ele com `--environment`.

## Segurança

- O id da resposta é conferido (só `msg_…`), então uma resposta não consegue gravar fora da pasta dela.
- Nada sai da máquina a não ser que você passe `--exec` ou `--webhook`.
- Resposta que falhou fica em `answers/failed/` com o erro. Nada se perde calado.

## Licença

MIT © Lenine Júnior
