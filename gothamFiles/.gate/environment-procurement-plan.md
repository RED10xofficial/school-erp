# Environment procurement plan — 2026-08-06

**Profile:** mobile
**Preset:** react-native-mobile
**Skill manifest:** approved
**MCP detected in workspace:** none (mcps/ not in project — Bruce confirms in Cursor Settings)

Alfred **must** read `environment-procurement.md` and present this table to Bruce before cave / feature_loop.

| ID | Category | Item | Required | Install | Bruce steps |
|----|----------|------|----------|---------|-------------|
| alfred.core | alfred | Alfred skill, rule harness, hooks, Bat-computer scripts | yes | alfred | node .cursor/skills/alfred/install.mjs --install |
| hooks.tier1 | hooks | Cursor session hooks (tier 1) | yes | alfred |  |
| commands.bat_computer | commands | scripts/alfred-*.mjs Bat-computer | yes | alfred |  |
| mcp.context7 | mcp | Context7 — current library docs | yes | bruce_manual | Cursor Settings → MCP → enable Context7 plugin/server |
| rules.ponytail | rules | Ponytail rule | yes | alfred |  |
| rules.alfred_voice | rules | Alfred voice rule | yes | alfred |  |
| rules.code_structure | rules | Code structure rule | yes | alfred |  |
| rules.secrets_safety | rules | Secrets safety rule | yes | alfred |  |
| rules.gate_honesty | rules | Gate honesty rule | yes | alfred |  |
| rules.react_patterns | rules | React patterns rule | no | alfred |  |
| rules.api_contracts | rules | API contracts rule | no | alfred |  |
| mcp.browser | mcp | Cursor IDE Browser — demo smoke | yes | bruce_manual | Cursor Settings → MCP → enable cursor-ide-browser |
| mcp.shadcn | mcp | shadcn MCP — UI components | no | bruce_manual | Cursor Settings → MCP → enable shadcn server |
| cli.gh | cli | GitHub CLI (gh) — PR/issues from terminal | no | bruce_manual | Install gh CLI + gh auth login; optional GitHub MCP in Cursor Settings |
| mcp.cloudflare | mcp | Cloudflare MCP — Workers/Pages/D1/R2 deploy | no | bruce_manual | Cursor Settings → MCP → enable Cloudflare plugin |
| hooks.tier3_git | hooks | Git pre-commit Gatekeeper (tier 3) | no | alfred_on_approval | After Alfred runs alfred-hooks.mjs install: git config core.hooksPath .githooks |
| plugin.alfred | plugin | Alfred Cursor plugin (optional zero-copy path) | no | bruce_manual | Cursor marketplace → install Alfred plugin → say Alfred ready in any project |
| plugin.context7 | plugin | Context7 Cursor plugin | no | bruce_manual | Cursor marketplace → Context7 plugin (enables MCP server) |
| cli.playwright | cli | Playwright browsers installed | no | alfred_on_approval | npx playwright install (after Bruce approves) |
| tooling.graphify | tooling | Graphify — codebase knowledge graph (token-efficient context) | no | alfred | Say *proceed* — Alfred runs Fox --graphify-install; reload Cursor after. |

## After Bruce *proceed*

1. Run Alfred-owned installs (`install: alfred`) — `install.mjs --install` covers core/hooks/scripts/rules
2. Document Bruce manual steps for each MCP/plugin (`install: bruce_manual`)
3. Write `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml`
4. Set `environment_manifest.status: approved` in project-status.yml

See `environment-procurement.md` + `playbook-architecture.md`.

