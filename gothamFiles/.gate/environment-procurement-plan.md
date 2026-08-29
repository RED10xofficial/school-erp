# Environment procurement plan — 2026-08-29

**Profile:** mobile
**Preset:** react-native-mobile
**Skill manifest:** approved
**MCP detected in workspace:** codebase-memory-mcp
**Cursor plugins detected:** 1953b6cce7344d880a054c42b8dd21ca3e50ebd5, 82e6ae04b417bd1331abecbbb2d1c11473f64f5c, agents-sdk, antigravity, architecture-patterns, assets, best-practices, brainstorm-server, brainstorming, brainstorms, building-ai-agent-on-cloudflare, building-mcp-server-on-cloudflare, ce-babysit-pr, ce-brainstorm, ce-code-review, ce-commit, ce-commit-push-pr, ce-compound, ce-compound-refresh, ce-debug, ce-doc-review, ce-dogfood, ce-explain, ce-handoff, ce-ideate, ce-optimize, ce-plan, ce-polish, ce-pov, ce-product-pulse, ce-promote, ce-proof, ce-resolve-pr-feedback, ce-retune, ce-riffrec-feedback-analysis, ce-setup, ce-simplify-code, ce-strategy, ce-sweep, ce-test-browser, ce-test-xcode, ce-work, ce-worktree, claude-code, cloudflare, codex, codex-plugin-sync, commands, compound-engineering, connect-recommend, conventions, converters, custom-paths, d884ae04edebef577e82ff7c4e143debd0bbec99, data, dev, developer-experience, dispatching-parallel-agents, docs, durable-objects, examples, executing-plans, explicit-skill-requests, fe4f2e9999991b36568e3d81a13de06a2b26bb20, finishing-a-development-branch, fixtures, helpers, hooks, ideation, integration-issues, integrations, invalid-command-path, invalid-hooks-path, invalid-mcp-path, kimi, lfg, mcp-file, opencode, parsers, pi, plans, prompts, receiving-code-review, references, release, requesting-code-review, residual-review-findings, rules, sample-plugin, sandbox-sdk, scripts, session-history, shell-lint, skill-design, skills, solutions, specs, src, stripe, stripe-apps, stripe-best-practices, stripe-directory, stripe-docs, stripe-projects, subagent-driven-development, superpowers, systematic-debugging, targets, test-driven-development, tests, types, upgrade-stripe, using-git-worktrees, using-superpowers, utils, verification-before-completion, web-perf, windows, workers-best-practices, workflow, wrangler, writing-plans, writing-skills
**Alfred agents/commands:** reviewer-quality, reviewer-spec, robin-damian, robin-dick, robin-jason, robin-stephanie, robin-tim

Alfred **must** read `environment-procurement.md` and present this table to Bruce before cave / feature_loop.

| ID | Category | Item | Required | Install | Bruce steps |
|----|----------|------|----------|---------|-------------|
| alfred.core | alfred | Alfred skill, rule harness, hooks, Bat-computer scripts | yes | alfred | node .cursor/skills/alfred/install.mjs --install |
| hooks.tier1 | hooks | Cursor session hooks (tier 1) | yes | alfred |  |
| commands.bat_computer | commands | scripts/alfred-*.mjs Bat-computer | yes | alfred |  |
| commands.cursor_alfred | commands | Alfred slash commands (.cursor/commands/alfred-*) | no | alfred | Optional shortcuts — natural language remains primary; same intents as /alfred-status etc. |
| agents.robins | agents | Alfred Robin Cursor agents (.cursor/agents/robin-*) | no | alfred | Task dispatch @-references agent defs when present — robins-auto.md |
| mcp.context7 | mcp | Context7 — current library docs | yes | bruce_manual | Cursor Settings → MCP → enable Context7 plugin/server |
| rules.ponytail | rules | Ponytail rule | yes | alfred |  |
| rules.alfred_voice | rules | Alfred voice rule | yes | alfred |  |
| rules.code_structure | rules | Code structure rule | yes | alfred |  |
| rules.secrets_safety | rules | Secrets safety rule | yes | alfred |  |
| rules.gate_honesty | rules | Gate honesty rule | yes | alfred |  |
| rules.react_patterns | rules | React patterns rule | no | alfred |  |
| rules.api_contracts | rules | API contracts rule | no | alfred |  |
| rules.codebase_memory | rules | Codebase Memory MCP context-first rule | no | alfred |  |
| mcp.browser | mcp | Cursor IDE Browser — demo smoke | yes | bruce_manual | Cursor Settings → MCP → enable cursor-ide-browser |
| mcp.shadcn | mcp | shadcn MCP — UI components | no | bruce_manual | Cursor Settings → MCP → enable shadcn server |
| cli.gh | cli | GitHub CLI (gh) — PR/issues from terminal | no | bruce_manual | Install gh CLI + gh auth login; optional GitHub MCP in Cursor Settings |
| plugin.stripe | plugin | Stripe MCP / plugin — payment integration | no | bruce_manual | Cursor marketplace → Stripe plugin if available; else Stripe CLI + API keys in .env |
| plugin.observability | plugin | Observability MCP (Datadog / Sentry) — alerts and dashboards | no | bruce_manual | Cursor marketplace → Datadog or Sentry plugin; configure API token in Plugins → Configure |
| mcp.cloudflare | mcp | Cloudflare MCP — Workers/Pages/D1/R2 deploy | no | bruce_manual | Cursor Settings → MCP → enable Cloudflare plugin |
| hooks.tier3_git | hooks | Git pre-commit Gatekeeper (tier 3) | no | alfred_on_approval | After Alfred runs alfred-hooks.mjs install: git config core.hooksPath .githooks |
| plugin.alfred | plugin | Alfred Cursor plugin (optional zero-copy path) | no | bruce_manual | Cursor marketplace → install Alfred plugin → say Alfred ready in any project |
| plugin.context7 | plugin | Context7 Cursor plugin | no | bruce_manual | Cursor marketplace → Context7 plugin (enables MCP server) |
| plugin.superpowers | plugin | Superpowers plugin — TDD + verification skills | no | bruce_manual | Cursor marketplace → Superpowers plugin |
| cli.playwright | cli | Playwright browsers installed | no | alfred_on_approval | npx playwright install (after Bruce approves) |
| mcp.codebase-memory | mcp | Codebase Memory MCP — structural code intelligence | no | alfred_on_approval | Say *proceed* — Alfred runs Fox --cbm-install; reload Cursor; say *index this project* once. |
| plugin.compound-engineering | plugin | Compound Engineering plugin — review/TDD skills | no | detect_only | Detected in Cursor — use bundled plugin skills when task matches |

## After Bruce *proceed*

1. Run Alfred-owned installs (`install: alfred`) — `install.mjs --install` covers core/hooks/scripts/rules
2. Document Bruce manual steps for each MCP/plugin (`install: bruce_manual`)
3. Write `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml`
4. Set `environment_manifest.status: approved` in project-status.yml

See `environment-procurement.md` + `playbook-architecture.md`.

