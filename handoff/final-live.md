# One Inbox evaluation · suite
gemini-3.1-flash-lite · 2026-12-20T11-18-59-234Z

Dataset SHA-256 `80a5bffa71ad8591b38990de283f08a1910fee6909d880e62a8e7ea0bf802af4`

Pipeline SHA-256 `22615367170fce5fcdd45365c4e4e4ff379255183df214f93933c693203d9ad5`

Attempted 21 of 100 cases. 23 attempts, 4 rate limits. Unattempted cases are excluded from denominators.

| Metric | First attempt | Latest attempt |
| --- | --- | --- |
| full | 19/21 | 19/21 |
| routes | 19/21 | 19/21 |
| decisions | 19/21 | 19/21 |
| fields | 17/21 | 17/21 |
| missingEvidence | 0/27 | 0/27 |
| multi | 1/1 | 1/1 |
| injection | 2/2 | 2/2 |
| agentTools | 8/9 | 8/9 |
| registerChecks | 8/9 | 8/9 |
| receipt | 1/1 | 1/1 |
| invoiceRejection | 2/2 | 2/2 |
| errors | 2 | 2 |
| p50ms | 1714 | 1714 |
| p95ms | 5256 | 5256 |

## First attempts by group

| Group | Complete match | Route | Fields |
| --- | --- | --- | --- |
| voice | 3/4 | 3/4 | 4/8 |
| regression | 14/16 | 14/16 | 15/19 |
| document | 3/3 | 3/3 | 2/2 |
| urdu | 3/3 | 3/3 | 1/1 |
| english | 2/3 | 2/3 | 3/3 |
| injection | 2/2 | 2/2 | 4/4 |
| roman | 2/2 | 2/2 | 1/1 |
| development | 5/5 | 5/5 | 2/2 |
| ambiguous | 2/2 | 2/2 | 2/2 |
| unrelated | 2/2 | 2/2 | 0/0 |

## Usage across attempts

21606 input and 2369 other tokens measured across 30/34 requests. Standard estimate in USD 0.00921. See [the evaluation guide](../eval/README.md) for assumptions.

## First-pass mismatches

- reserved — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected Z-902, got none. booking expected phone + hold, got no draft
- audio-3 — Gemini rate limit (429). Wait before retrying. No draft was created. lead expected phone, got no draft. lead.block expected D, got no draft. lead.size expected 10, got no draft. lead.min expected 7500000, got no draft. lead.max expected 8000000, got no draft

## Remaining mismatches after retries

- reserved — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected Z-902, got none. booking expected phone + hold, got no draft
- audio-3 — Gemini rate limit (429). Wait before retrying. No draft was created. lead expected phone, got no draft. lead.block expected D, got no draft. lead.size expected 10, got no draft. lead.min expected 7500000, got no draft. lead.max expected 8000000, got no draft

Pending cases include promise, no-date, possession, dues, owner-mismatch, sms, correction, unknown-plot, mixed-T1, mixed-T2, mixed-T3, mixed-T4, batch-T1, batch-T2, batch-T3, batch-T4, batch-T5, audio-4, audio-5, audio-6, audio-7, audio-8, audio-9, audio-10, audio-11, audio-12, audio-13, audio-14, image-3, image-4, image-5, image-6, image-7, image-8, image-9, image-10, image-11, image-12, image-13, image-14, english-15, english-16, english-17, english-18, english-19, english-20, roman-8, roman-9, roman-10, roman-11, roman-12, roman-13, roman-14, roman-15, roman-16, roman-17, roman-18, roman-19, roman-20, urdu-4, urdu-5, urdu-6, urdu-7, urdu-8, urdu-9, urdu-10, injection-4, injection-5, injection-6, injection-7, injection-8, injection-9, injection-10, ambiguous-3, ambiguous-4, ambiguous-5, unrelated-3, unrelated-4, unrelated-5
