# Alfred — bat-signal track

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## TRACK: bat-signal (quick fix)

*"A narrow beam, Master Bruce â€” not the full patrol."*

**When:** `project.track: bat-signal` OR Bruce says `Alfred bat-signal`.

**Loop:** If intent unclear, gap scan then up to **3** questions for UNKNOWNs only â€” one at a time. Then: tests or repro â†’ fix â†’ lint â†’ Bruce approves.

**Stop:** max 5 iterations; tests green; lint clean.

**Do not:** skip security if the fix touches auth or trust boundaries.

```
Alfred bat-signal: [describe bug or tiny change in one paragraph]

1. Confirm ponytail harness fitted
2. Write or extend tests that fail before the fix
3. Fix with minimum diff (ponytail ladder)
4. Run tests + lint + type-check
5. Report: what changed, what to verify manually
6. Do not mark complete until I say "I approve"
```

---

