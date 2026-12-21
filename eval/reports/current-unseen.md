# One Inbox evaluation · unseen
gemini-3.1-flash-lite · 2026-12-21T11-34-41-794Z

Dataset SHA-256 `c2d1c05da490a78a16b1588cfeae2bd571b9a7dd7242a42e4f128e344a811387`

Pipeline SHA-256 `c9eed59f7f772b968431ce1ec83d83b70d604ae3d6d60dcac82e9d258894e3bf`

Attempted 36 of 36 cases. 44 attempts, 8 rate limits. Unattempted cases are excluded from denominators.

| Metric | First attempt | Latest attempt |
| --- | --- | --- |
| full | 22/36 | 30/36 |
| departments | 23/36 | 31/36 |
| routes | 22/36 | 30/36 |
| decisions | 22/36 | 30/36 |
| fields | 0/0 | 0/0 |
| missingEvidence | 0/25 | 0/31 |
| multi | 0/0 | 0/0 |
| injection | 0/0 | 0/0 |
| agentTools | 6/20 | 8/20 |
| registerChecks | 13/20 | 19/20 |
| receipt | 0/0 | 0/0 |
| invoiceReview | 0/0 | 0/0 |
| errors | 9 | 1 |
| p50ms | 2481 | 2438 |
| p95ms | 3702 | 4380 |

## First attempts by group

| Group | Complete match | Departments | Record types | Fields |
| --- | --- | --- | --- | --- |
| roman | 7/10 | 8/10 | 7/10 | 0/0 |
| holdout | 22/36 | 23/36 | 22/36 | 0/0 |
| english | 12/18 | 12/18 | 12/18 | 0/0 |
| urdu | 3/8 | 3/8 | 3/8 | 0/0 |

## Latest attempts by group

| Group | Complete match | Departments | Record types | Fields |
| --- | --- | --- | --- | --- |
| roman | 8/10 | 9/10 | 8/10 | 0/0 |
| holdout | 30/36 | 31/36 | 30/36 | 0/0 |
| english | 17/18 | 17/18 | 17/18 | 0/0 |
| urdu | 5/8 | 5/8 | 5/8 | 0/0 |

## Usage across attempts

69827 input and 4128 other tokens measured across 58/66 requests. Standard estimate in USD 0.02365. See eval/README.md for assumptions.

## First-pass mismatches

- unseen-1 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. salesRequest expected no question, got no draft
- unseen-3 — Please send a separate message for each plot, for example A-133. salesRequest expected plot, got no draft
- unseen-4 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected D-42, got none. salesRequest expected no question, got no draft
- unseen-5 — Expected salesRequest, got transferRequest. salesRequest expected no question, got no draft
- unseen-8 — Expected financeRequest, got transferRequest. financeRequest expected no question, got no draft
- unseen-9 — Expected financeRequest, got serviceRequest. financeRequest expected no question, got no draft. Missing register check
- unseen-10 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. financeRequest expected no question, got no draft
- unseen-13 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. recoveryRequest expected no question, got no draft
- unseen-14 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. recoveryRequest expected no question, got no draft
- unseen-20 — Gemini rate limit (429). Wait before retrying. No draft was created. serviceRequest expected no question, got no draft
- unseen-23 — Expected marketingRequest, got serviceRequest. marketingRequest expected no question, got no draft
- unseen-31 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected D-42, got none. light expected no question, got no draft
- unseen-32 — Expected light, got serviceRequest. light expected no question, got no draft
- unseen-36 — Gemini rate limit (429). Wait before retrying. No draft was created. review expected no question + hold, got no draft

## Remaining mismatches after retries

- unseen-3 — Please send a separate message for each plot, for example A-133. salesRequest expected plot, got no draft
- unseen-5 — Expected salesRequest, got transferRequest. salesRequest expected no question, got no draft
- unseen-8 — Expected financeRequest, got transferRequest. financeRequest expected no question, got no draft
- unseen-9 — Expected financeRequest, got serviceRequest. financeRequest expected no question, got no draft. Missing register check
- unseen-23 — Expected marketingRequest, got serviceRequest. marketingRequest expected no question, got no draft
- unseen-32 — Expected light, got serviceRequest. light expected no question, got no draft
