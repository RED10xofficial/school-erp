# Alfred — bat-signal track

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## TRACK: bat-signal (quick fix)

*"A narrow beam, Master Bruce — not the full patrol."*

**When:** `project.track: bat-signal` OR Bruce says `Alfred bat-signal` OR signals *fix*, *bug*, *broken*, *hotfix*, *regression* (see `intents.md`).

**Loop:** If intent unclear, gap scan then up to **3** questions for UNKNOWNs only — one at a time. Then: repro → failing test → fix → lint → **verify gate** → **Fox fix commit**.

**Stop:** max 5 iterations; tests green; lint clean.

**Do not:** skip security if the fix touches auth or trust boundaries.

---

## Alfred executes (in order)

```
1. Infer bat-signal — state track in yaml if present; derive slug from symptom (e.g. checkout-oauth)
2. Repro — write or extend tests that fail before the fix; document repro steps
3. Fix — minimum diff (ponytail ladder)
4. Run tests + lint + type-check + Fox --verify
5. Fox --fix-pending --slug {slug} --summary "..." --repro "..."   # marks ready for Bruce
6. Present repro steps to Bruce (required block — see below)
7. Wait — do not mark complete until Bruce verifies
8. On *bug fixed* / *I approve*:
   a. Fox --fix-approve --slug {slug}
   b. Fox --fix-commit --slug {slug} [--description "..."] [--scope area]
9. Receipt cites commit header + sha
```

**Never** run manual `git commit` on bat-signal — Fox only (`commit-convention.md`).

---

## Repro steps block (required before verify gate)

When the stakeholder report lacks a clear path, Alfred **infers** steps and asks Bruce to confirm.

Format in Alfred's reply:

```
Steps to verify:
1. [action]
2. [action]
3. Expected: [correct behaviour] (was: [broken behaviour])

If this matches what was reported, say *bug fixed* or *I approve*.
```

Receipt ends with: *Awaiting your verification, Master Bruce.*

---

## Bruce gates (bat-signal)

| Gate | Bruce says | Alfred does |
|------|------------|-------------|
| **Verify** | *bug fixed* · *I approve* · *verified* | `--fix-approve` then `--fix-commit` same turn |
| **Commit only** | *commit* (after verify stamp exists) | `--fix-commit` |

*bug fixed* verifies **and** commits in one step — preferred.

---

## Nano track

Same verify → commit gates. Slug example: `nano-header-padding`. Type remains `fix:` in Conventional Commits.

---

## Example invocation

```
Alfred bat-signal: checkout redirect lands on blank page after OAuth
```

---
