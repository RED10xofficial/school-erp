# Environment procurement plan — 2026-07-29

**Profile:** mobile
**Preset:** react-native-mobile
**Skill manifest:** approved
**MCP detected in workspace:** none (mcps/ not in project — Bruce confirms in Cursor Settings)

Alfred **must** read `environment-procurement.md` and present this table to Bruce before cave / feature_loop.

| ID | Category | Item | Required | Install | Bruce steps |
|----|----------|------|----------|---------|-------------|
| alfred.core | alfred | Alfred skill, Ponytail, hooks, Bat-computer scripts | yes | alfred | node .cursor/skills/alfred/install.mjs --install |
| rules.ponytail | rules | Ponytail rule (.cursor/rules/ponytail.mdc) | yes | alfred |  |
| hooks.tier1 | hooks | Cursor session hooks (tier 1) | yes | alfred |  |
| commands.bat_computer | commands | scripts/alfred-*.mjs Bat-computer | yes | alfred |  |
| mcp.context7 | mcp | Context7 — current library docs | yes | bruce_manual | Cursor Settings → MCP → enable Context7 plugin/server |
| mcp.browser | mcp | Cursor IDE Browser — demo smoke | yes | bruce_manual | Cursor Settings → MCP → enable cursor-ide-browser |
| mcp.shadcn | mcp | shadcn MCP — UI components | no | bruce_manual | Cursor Settings → MCP → enable shadcn server |
| cli.gh | cli | GitHub CLI (gh) — PR/issues from terminal | no | bruce_manual | Install gh CLI + gh auth login; optional GitHub MCP in Cursor Settings |
| hooks.tier3_git | hooks | Git pre-commit Gatekeeper (tier 3) | no | alfred_on_approval | After Alfred runs alfred-hooks.mjs install: git config core.hooksPath .githooks |
| plugin.alfred | plugin | Alfred Cursor plugin (optional zero-copy path) | no | bruce_manual | Cursor marketplace → install Alfred plugin → say Alfred ready in any project |
| plugin.context7 | plugin | Context7 Cursor plugin | no | bruce_manual | Cursor marketplace → Context7 plugin (enables MCP server) |
| cli.playwright | cli | Playwright browsers installed | no | alfred_on_approval | npx playwright install (after Bruce approves) |

## After Bruce *proceed*

1. Run Alfred-owned installs (`install: alfred`) — `install.mjs --install` covers core/hooks/scripts/rules
2. Document Bruce manual steps for each MCP/plugin (`install: bruce_manual`)
3. Write `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml`
4. Set `environment_manifest.status: approved` in project-status.yml

See `environment-procurement.md` + `playbook-architecture.md`.

