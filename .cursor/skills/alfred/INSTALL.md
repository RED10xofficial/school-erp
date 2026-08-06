# Install Alfred

## Option A — deploy bundle (recommended for new projects)

1. Copy the **`alfred/`** folder into your project root.
2. Run:

   ```bash
   cd alfred && node deploy.mjs
   ```

   Deploy copies the skill, runs install, and **removes `alfred/`** (packaging only).

3. Reload Cursor once, then say **Alfred ready** in Agent.

---

## Option B — copy skill folder only

Copy **`.cursor/skills/alfred/`** into your project (merge with existing `.cursor/` if you have one).

That folder includes everything needed to bootstrap the rest.

### Say this in Cursor Agent

```
Alfred ready
```

Alfred will install:

- **Rule harness** (always-on): Ponytail, Alfred voice, code-structure, secrets-safety, gate-honesty, generated `alfred-project.mdc`
- **Stack rules** (when detected): Tailwind, React patterns, API contracts, Graphify — globs only; pruned if stack changes
- Cursor hooks (tier 1 — soft reminders)
- Bat-computer scripts (`scripts/alfred-*.mjs`)
- `gothamFiles/` directory tree
- Starter `project-status.yml` (if missing)
- Removes leftover `alfred/` deploy bundle if present

Refresh project rule after stack lock: `node scripts/alfred-fox.mjs --ide-rules`

Then **reload Cursor** once (hooks need a fresh session).

---

## Manual install (optional)

```bash
node .cursor/skills/alfred/install.mjs --install
```

Check status:

```bash
node .cursor/skills/alfred/install.mjs --check
```

---

## Already in a template repo?

```bash
node scripts/alfred-bootstrap.mjs
```

Same result — bootstrap delegates to the skill installer.

---

## Next

Describe your project in plain English, or say **Alfred** for kickoff.

Full guide: [HOW-TO-USE.md](./HOW-TO-USE.md)
