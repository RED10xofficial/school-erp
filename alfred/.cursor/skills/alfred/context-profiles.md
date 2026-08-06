# Alfred — Context profiles (model-aware instruction weight)

> Bruce picks the Cursor model (cost/capability). Alfred adapts **instruction scaffolding** — gates, Fox verify, secrets, and demo approval stay constant.

Inspired by context-engineering audit practice: trim obsolete scaffolding on capable models; add explicit steps on economy models. **Never** unhobble safety or gate-honesty rules.

---

## Profiles

| Profile | When (auto) | Instruction style | Suggested Cursor tier |
|---------|-------------|-------------------|------------------------|
| **frontier** | FULL discovery/architecture/PRD; intent lock & demo sub-steps | Outcomes over process; resolve conflicts before adding rules | thinking / Opus-class |
| **standard** | Default LEAN feature_loop, design_system | Current `alfred-lean.md` distill | Composer / Sonnet |
| **compact** | NANO, bat-signal, nano track | Explicit step order + verify before PASS | fast / mini |

Fox writes `orientation.json → context_profile`, `instruction_hint`, `suggested_model_tier` every orient. LEAN manifest is recompiled with the active profile block.

---

## Config (`alfred.toml`)

```toml
# auto | frontier | standard | compact
context_profile = "auto"
```

| Value | Behaviour |
|-------|-----------|
| `auto` | Fox infers from phase, activation, track, sub-step |
| `frontier` | Force outcome-heavy lean compile |
| `standard` | Force default lean compile |
| `compact` | Force step-scaffold lean compile |

**Override for one session:** write to `gothamFiles/.gate/steering.md`:

```
context_profile: compact
```

or natural language: *use fast model this session* → compact when Fox reads steering.

---

## Immutable (every profile)

- `gate-honesty.mdc`, `secrets-safety.mdc`
- Fox Lock — no PASS without verify evidence
- Demo → Bruce *I approve*; STUCK / context POOR stops
- Domain facts in `CONSTRAINTS.md`, OpenAPI, PRDs

---

## Context audit (quarterly)

When `orientation.json → context_audit_due: true`:

```bash
node scripts/alfred-fox.mjs --context-audit [--force] [--json]
```

Fox scans Alfred-managed layers (rules, guardrails, config) and writes `gothamFiles/.gate/context-audit.json`. Bruce approves cuts — Alfred does not silently delete safety or gate rules.

**Cursor memory** is outside Fox — Bruce reviews Settings → Personalization → Manage memories manually.

---

## Alfred activation

1. Fox `--orient` → read `context_profile` + `instruction_hint`
2. LEAN: `@gothamFiles/.gate/alfred-lean.md` (includes profile block)
3. `@preflight.json` mirrors profile fields for the turn

FULL activation still loads source shards; profile mainly affects lean compile and orient hints.

---

## Anti-patterns

| Do not | Do instead |
|--------|------------|
| Delete gate/ceremony because model is smart | Keep gates; trim scaffolding only |
| Set `compact` globally on thinking models | Use `auto` or `frontier` for architecture |
| Add a new rule after every mistake | Check guardrails for conflicts first |
| Skip audit forever | Run `--context-audit` after major model upgrade |
