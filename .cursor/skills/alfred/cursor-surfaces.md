# Alfred — Cursor surfaces (agents, commands, third-party plugins)

> **Optional add-ons.** Alfred's generic flow is unchanged: Bruce speaks in natural language; Alfred routes via `intents.md`; Bruce approves gates only. Agents and slash commands are convenience — never required.

---

## What install adds

| Surface | Path | Role |
|---------|------|------|
| **Robin agents** | `.cursor/agents/robin-*.md` | Specialty + constraints for Task dispatch (`robins-auto.md` @-references) |
| **Reviewers** | `.cursor/agents/reviewer-*.md` | Two-stage Robin review prompts |
| **Slash commands** | `.cursor/commands/alfred-*.md` | Same routing as NL phrases — see table below |

Installed by `node .cursor/skills/alfred/install.mjs --install` from `vendor/agents/` and `vendor/commands/`.

---

## Slash commands ↔ natural language

| Command | Same as Bruce saying |
|---------|----------------------|
| `/alfred-status` | *What next?* / *status?* |
| `/alfred-proceed` | *proceed* / *continue* |
| `/alfred-approve` | *I approve* (demo/gate) |
| `/alfred-fix` | *fix* / *bug* / bat-signal |
| `/alfred-overnight` | *overnight* / headless patrol |
| `/alfred-environment` | *environment?* / *what tools are missing?* |
| `/alfred-ram-safe` | *system is hanging* / *apply RAM-safe config* |

Alfred must not teach Bruce a command catalog at kickoff. Mention once in HOW-TO-USE if asked.

---

## Third-party plugins Bruce already has

Fox orient and `--environment-scan` expose:

- `orientation.json → installed_cursor_plugins`
- `orientation.json → environment_mcp_detected` / `environment_plugins_detected`

**Use when detected** (mandatory policy):

- Context7 → `context7.md`
- Cloudflare / AWS MCP → `cloud-mcp.md`
- Superpowers skills → `superpowers_strict` / preflight paths
- Figma / GitLab / shadcn → when stack/PRDs require them

**Suggest when missing:** environment procurement table at architecture (`environment-procurement.md`) — Bruce installs in Cursor Settings; Alfred documents steps in `ENVIRONMENT-MANIFEST.yml`.

Alfred never auto-installs marketplace plugins. Never claim MCP actions without detected tools.

---

**Wave tasks:** when `.cursor/agents/robin-*.md` exists, Fox sets `cursor_agent` on each wave dispatch (sub-step 3 → Dick, 4 → Damian, 2 → Tim). Alfred `@`-references it in the Task prompt like Robin dispatch.

## Third-party MCP / plugins (unknown tools)

When Bruce has a marketplace plugin Alfred has **no playbook for**:

1. Call **`GetMcpTools`** (pattern search on service name) before claiming the tool exists
2. If tools found → use them for the current task; log tool name in Receipt one line
3. If not found → honest manual fallback; suggest adding row to `ENVIRONMENT-MANIFEST.yml`
4. Never auto-install plugins; never claim PASS on MCP actions without tool evidence

Known playbooks still take precedence: `context7.md`, `cloud-mcp.md`, Superpowers skill paths, CBM rules.

## Flow invariant

Nothing here replaces: Fox orient → preflight → gates → Fox verify → Bruce demo. Commands and agents are thin routers onto the same playbooks.

**Manifest sync:** Fox orient and `--environment-scan` call `syncEnvironmentManifestDetection` — detected MCP/plugins/agents update `ENVIRONMENT-MANIFEST.yml` item `status` to `detected` or `installed` (never overrides `skipped` / `bruce_manual_done`).
