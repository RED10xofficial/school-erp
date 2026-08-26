# Alfred — i18n / l10n

> Load when PRD or CONSTRAINTS declare multiple locales, RTL, or `i18n_required: true`.

---

## Architecture (before feature_loop)

Fox gate during `architecture`:

- `ARCHITECTURE.md` § Internationalization — locale strategy, fallback chain, RTL if needed
- `NFR.md` — supported locales list (not TBD)
- Set `project.i18n_required: true` in yaml when >1 locale

Default single-locale projects: set `i18n: skipped` on features with Fox `--skip-field --field openapi --reason "single locale MVP"` only when truly N/A.

---

## Feature loop

| Sub-step | Requirement |
|----------|-------------|
| 0 | Reflect-back lists locale-sensitive AC |
| 2 / 4 | Tests cover at least default + one alternate locale when declared |
| 4.5 | Review checks hard-coded strings / missing translation keys |
| 5 | Smoke `ac_paths` includes a non-default locale journey when multi-locale |

Fox: `--analyze` must not flag missing locale coverage when `i18n_required: true`.

---

## Will not

- Ship multi-locale PRD with all copy hard-coded English only
- Mark `i18n: skipped` without `--skip-field` artifact
