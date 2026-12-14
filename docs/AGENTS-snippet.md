# Paste this into your project's AGENTS.md / CLAUDE.md (or run `maus-orca init` in the project folder)

## When you need the owner

You work inside Orca. When a decision, approval or piece of information can only come from the owner:

1. Check this file and the issue first. Do not ask again what was already answered.
2. Ask ONE question at a time, through Orca, with a subject that starts with `[owner]`:

   ```sh
   orca orchestration send --to run:<your run id> --type question \
     --subject "[owner] <the question in one line>" \
     --body "<what it is about> · Options: 1) … 2) … · I recommend: … because …"
   ```

   A dispatched worker asks its coordinator (`orca orchestration ask`); the coordinator passes owner
   questions on in the format above.
   If you coordinate and receive an `[owner]` question, do not answer it yourself: the owner answers.
   Technical questions without `[owner]` stay with the coordinator, as before.
3. End your turn or keep doing work that does not depend on the answer. Orca wakes you with the reply.
   If you must block, `orca orchestration check --wait` returns when it arrives.
4. Treat the reply as the owner's literal decision. Do not reinterpret it.

Never put secrets, passwords or customer personal data in the question.

---

## Português

Você trabalha dentro do Orca. Quando uma decisão, aprovação ou informação só pode vir do dono:

1. Confira antes este arquivo e a issue. Não pergunte de novo o que já foi respondido.
2. Faça UMA pergunta por vez, pelo Orca, com o assunto começando por `[owner]` (comando acima),
   as opções e a sua recomendação. Worker despachado pergunta ao coordenador, que repassa nesse formato.
   Coordenador que recebe pergunta `[owner]` não responde: quem responde é o dono. Pergunta técnica,
   sem `[owner]`, continua com o coordenador.
3. Encerre a rodada ou siga com o que não depende da resposta. O Orca te acorda com ela.
4. Trate a resposta como decisão literal do dono.

Nunca coloque segredo, senha ou dado pessoal de cliente na pergunta.
