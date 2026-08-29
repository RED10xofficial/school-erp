# Explore — Admin AI operator (2026-08-26)

**Not F16.** F16 = parent progress Q&A, scrubbed signals, PrimaryGuardian AI consent.
**This ask:** in-admin Grok-like copilot (voice+chat) that proposes work; Admin approves; then executes.

## Recommendation
**Split-brain HITL copilot** — not a browser Grok, not a cloud LLM over the roster.

1. **Browser (Transformers.js):** Whisper-tiny STT + small intent model (Qwen 0.5B-class). Prompt = admin utterance only. No student names/IDs in model context.
2. **Server tools:** existing Hono APIs + Admin session/RBAC. Model emits structured intent; never raw SQL.
3. **Approval inbox:** every mutation is a Proposal card → Approve/Reject → audit. Matches Bruce’s “notify then do”.
4. **Optional copy (EN/ML):** India-hosted generation (e.g. Sarvam) with F16 redaction, or templates. Names spliced locally after.

## Rejected as primary
- **Full browser LLM as operator:** 8–20B needs gaming/M-series GPU; Kerala office PCs fail; WASM unusable. Loading roster into JS heap/IndexedDB is a worse DPDP surface (XSS, extensions, cache) than a redacted API. Tiny models hallucinate tools. Malayalam poor.
- **Workers AI / US LLM on raw admin data:** CF does not train on prompts, but GPU region unpublished — not India-local. DPDP Rules 2025: children + possible SDF traffic-data localisation (Rule 13(4)). Penalties up to ₹200 Cr for children’s-data breaches.

## DPDP (keep)
Local inference is still “processing”. Purpose limitation, security, erase, audit still apply. No child behavioural profiling. Chrome Web Speech STT sends audio to Google — use on-device Whisper instead.

## Decision (Bruce 2026-08-26)
Locked **split-brain HITL**. Not browser-LLM-as-operator. Not US-cloud roster dumps.

## Scope if promoted
**Promoted → F24** (`gothamFiles/docs/features/F24-admin-ai-copilot.md`). M4 jackpot; build **after F16**.
