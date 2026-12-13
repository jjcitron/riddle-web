# AGENTS.md
<!-- joel-agent-rules:begin (Joel's personal-repo agent rules; same text in every personal repo) -->
**Who does the work (Joel 2026-12-13)**

This order overrides any older Codex-first, Sol-orchestrator or Claude-primary line, in this repo, a skill or the operating manual.
It covers agents building or reviewing this repo; it does not change what the app itself calls at runtime.

- Coder order for personal work:
  1. Local models, when they can handle the job.
  2. Claude on Joel's personal Claude Max: sonnet by default, haiku for light jobs, opus for hard ones.
  3. Gemini through agy (Gemini Pro; always name the model).
  4. Grok.
  5. Codex: Luna for light jobs, Sol by default, never Astra without Joel's yes for that job.
- A tool that hits its cap or fails a job twice: move to the next one.
- Daily cap: Claude, agy, Grok and Codex each use at most 14% of their own weekly limit per day. Check a tool's usage before dispatch, write a `usage` field into the job's task.json, and drop a capped tool for the rest of the day.
- Claude may spawn subagents on other models for build and review steps. Those count against the other tools' own caps. The final verifier is always a different model from the builder.
- Claude accounts: personal jobs run only on the personal Claude Max login and AiMG jobs only on the AiMG login. The personal one uses the same jcitron@aimediagroup.com email under Joel's personal org. They are separate logins, never switched back and forth.
- Every Claude job first checks the signed-in account and org (`claude auth status`) and stops on a mismatch. Until the box has a personal login, personal Claude jobs run on the gaming PC.

**Standing rules**

- Joel's operating manual is C:\dev\operating_manual on his laptop.
- Rules come only from Joel's words. What he says is one-off unless he says standing, permanent, or "from now on, always". If this file contradicts what he says now, he wins.
- Commit as Joel Citron <jcitron@aimediagroup.com> (author and committer). Never push to main/master/prod; prod moves only through the gated fast-forward. Never force-push. Work lands by PR.
- Share preview links only. Play tests are Joel's.
<!-- joel-agent-rules:end -->

Codex / multi-agent entrypoint for this repo.

## Read first
1. `CODEX.md` — local laws, dispatch (Sol orchestrator / Luna executors, only when Joel's coder order above picks Codex), budget, done definition
2. `CLAUDE.md` — developer/orchestrator laws and shared runtime context
3. `GROK.md` — Grok peer-provider laws and shared runtime context
4. `GEMINI.md` — Gemini project laws and shared runtime context
5. `.github/copilot-instructions.md` — GitHub Copilot project laws and shared runtime context
6. `ROUTING.md` — multi-provider dispatch; use for cross-harness work
7. `loop/coordination.md` — cross-harness discovery, host-global claims, and local lane board
8. `loop/contract.md` — acts alone / queues / wakes
9. `loop/memory/STATE.md` — current state
10. `loop/memory/AGENT_NOTES.md` — repository-local lane board
11. `codex_operating_manual.md` — full doctrine (reference; do not paste whole file into every turn)
12. `config/providers.md` — real CLI invocations for seats

## Runtime
- Deterministic gate: `loop/guardrails/verify.sh` (Windows: `loop/guardrails/verify.ps1`)
- Trust: `loop/memory/trust.tsv`
- Skills: `loop/skills/<name>/SKILL.md`
- Host-global coordination on Joel's workstation: `C:\Dev\agentnotes\PROTOCOL.md`

## Default operating mode
Joel's coder order above overrides the tool order here: these Sol/Luna roles apply only when that order picks Codex.

1. **Orchestrator (Sol Extra High):** plan in depth; emit work orders only.
2. **Executors (Luna Extra High):** 3–5 parallel max; one work order each; pin Luna — do not inherit Sol; every spawn has a wall-clock deadline.
3. **Verifier (fresh context):** judge spec + diff only.
4. **Gate:** `verify.sh` final vote before claiming done.
5. **Watchdog:** if an executor is silent/idle past deadline, pull partial output, kill it, reclaim the work — never multi-hour "holding for" teammates.

## Never
See `CODEX.md` NEVER block. Short form: no self-graded done, no unattended auth/billing/migrations/secrets, no dependency adds, no test deletion to pass, no Sol on quiet triage, no open-ended subagent waits.

## Sibling
Claude agents use `CLAUDE.md` + `claude_operating_manual.md`. Same `loop/` runtime.
Cross-provider orchestration (including Grok 4.5) uses `ROUTING.md` + skill `loop/skills/multi-model-dispatch/`.
