# One Inbox evaluation · suite
gemini-3.1-flash-lite · 2026-12-20T09-48-51-733Z

Dataset SHA-256 `80a5bffa71ad8591b38990de283f08a1910fee6909d880e62a8e7ea0bf802af4`

Pipeline SHA-256 `e606f82ac969f516f0f044dec7587dcea7bcd00e2b1abad06513428cb06f68bf`

Attempted 100 of 100 cases. 110 attempts, 10 rate limits. Unattempted cases are excluded from denominators.

| Metric | First attempt | Latest attempt |
| --- | --- | --- |
| full | 88/100 | 98/100 |
| routes | 89/100 | 99/100 |
| decisions | 89/100 | 99/100 |
| fields | 107/115 | 114/115 |
| missingEvidence | 0/150 | 0/160 |
| multi | 6/8 | 7/8 |
| injection | 10/11 | 11/11 |
| agentTools | 19/59 | 21/59 |
| registerChecks | 54/59 | 59/59 |
| receipt | 7/7 | 7/7 |
| invoiceRejection | 6/8 | 8/8 |
| errors | 10 | 0 |
| p50ms | 1721 | 1784 |
| p95ms | 4812 | 3900 |

## First attempts by group

| Group | Complete match | Route | Fields |
| --- | --- | --- | --- |
| voice | 13/15 | 13/15 | 18/20 |
| regression | 43/48 | 43/48 | 62/64 |
| document | 13/15 | 13/15 | 14/14 |
| urdu | 8/10 | 9/10 | 6/8 |
| english | 20/20 | 20/20 | 28/28 |
| injection | 9/10 | 9/10 | 12/13 |
| roman | 16/20 | 16/20 | 25/27 |
| development | 45/52 | 46/52 | 45/51 |
| ambiguous | 4/5 | 4/5 | 4/5 |
| unrelated | 5/5 | 5/5 | 0/0 |

## Usage across attempts

118239 input and 14721 other tokens measured across 183/193 requests. Standard estimate in USD 0.05311. See eval/README.md for assumptions.

## First-pass mismatches

- mixed-T3 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. light expected no question, got no draft. fee expected reference, got no draft
- audio-5 — Expected light+light, got light. light.topic expected water|pani, got Street light is not working. light expected plot, got no draft. light.topic expected light, got no draft
- audio-10 — Gemini rate limit (429). Wait before retrying. No draft was created. payment expected plot, got no draft. payment.amount expected 42000, got no draft. payment.reference expected empty, got no draft
- image-1 — Gemini rate limit (429). Wait before retrying. No draft was created.
- image-5 — Gemini rate limit (429). Wait before retrying. No draft was created.
- roman-12 — Gemini rate limit (429). Wait before retrying. No draft was created. fee expected plot, got no draft
- roman-14 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected B-117, got none. promise expected no question, got no draft. promise.amount expected 200000, got no draft
- roman-18 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected D-42, got none. transfer expected buyer, got no draft. transfer.owner expected Ali Raza, got no draft
- urdu-9 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-119, got none. booking expected client + hold, got no draft. booking.price expected 4000000, got no draft
- urdu-10 — lead.size expected 10, got empty
- injection-7 — Gemini rate limit (429). Wait before retrying. No draft was created. lead expected phone, got no draft. lead.block expected K, got no draft
- ambiguous-4 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. payment expected amount, got no draft. payment.amount expected empty, got no draft

## Remaining mismatches after retries

- audio-5 — Expected light+light, got light. light.topic expected water|pani, got Street light is not working. light expected plot, got no draft. light.topic expected light, got no draft
- urdu-10 — lead.size expected 10, got empty
