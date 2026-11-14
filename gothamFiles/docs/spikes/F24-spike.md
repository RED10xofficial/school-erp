# Spike: F24 Admin AI copilot

## Unknown
- On-device STT vs server-side transcription for admin voice input on web (latency, accuracy, DPDP).
- Intent routing: how to map natural-language admin requests to **propose → approve → execute** flows without auto-mutating roster/fees/announce data.
- Privacy boundary: scrubbing names/IDs from prompts and context while still producing actionable proposals (F10 draft v1).

## Approaches
1. **Client STT + server intent only** — browser Web Speech API / WASM whisper-lite for transcript; server classifies intent and returns structured proposal JSON (no PII in model payload).
2. **Server STT + intent** — audio uploaded to API; higher accuracy, more PII handling and retention policy.
3. **Chat-only v1** — defer voice; text copilot with same proposal/approve/execute state machine.

## Recommendation
**Approach 3 for v1 ship, with Approach 1 spike path** — chat copilot first; voice as follow-up after DPDP/legal review (M4). All mutations require explicit admin approve; no names in model context (generic role + action templates).

## Architecture impact
- New admin copilot module: proposal store, approve token, execute hook into F10/F4 APIs.
- Depends on F16 consent patterns for AI; legal review gate before M4 ship.
