# One Inbox evaluation · holdout
gemini-3.1-flash-lite · 2026-12-21T11-50-00-587Z

Dataset SHA-256 `0cd978336b037bb7e60e7d34caab836f40c58621951ee1df18332e2361c6ea69`

Pipeline SHA-256 `c9eed59f7f772b968431ce1ec83d83b70d604ae3d6d60dcac82e9d258894e3bf`

Attempted 12 of 12 cases. 15 attempts, 3 rate limits. Unattempted cases are excluded from denominators.

| Metric | First attempt | Latest attempt |
| --- | --- | --- |
| full | 9/12 | 12/12 |
| departments | 9/12 | 12/12 |
| routes | 9/12 | 12/12 |
| decisions | 9/12 | 12/12 |
| fields | 7/10 | 10/10 |
| missingEvidence | 0/15 | 0/21 |
| multi | 1/1 | 1/1 |
| injection | 1/1 | 1/1 |
| agentTools | 3/8 | 5/8 |
| registerChecks | 5/8 | 8/8 |
| receipt | 0/1 | 1/1 |
| invoiceReview | 1/1 | 1/1 |
| errors | 3 | 0 |
| p50ms | 2404 | 2404 |
| p95ms | 7746 | 7746 |

## First attempts by group

| Group | Complete match | Departments | Record types | Fields |
| --- | --- | --- | --- | --- |
| english | 2/3 | 2/3 | 2/3 | 1/2 |
| holdout | 9/12 | 9/12 | 9/12 | 7/10 |
| roman | 2/2 | 2/2 | 2/2 | 4/4 |
| urdu | 0/1 | 0/1 | 0/1 | 0/0 |
| injection | 1/1 | 1/1 | 1/1 | 0/0 |
| ambiguous | 1/1 | 1/1 | 1/1 | 1/1 |
| voice | 2/2 | 2/2 | 2/2 | 1/1 |
| document | 1/2 | 1/2 | 1/2 | 0/2 |

## Latest attempts by group

| Group | Complete match | Departments | Record types | Fields |
| --- | --- | --- | --- | --- |
| english | 3/3 | 3/3 | 3/3 | 2/2 |
| holdout | 12/12 | 12/12 | 12/12 | 10/10 |
| roman | 2/2 | 2/2 | 2/2 | 4/4 |
| urdu | 1/1 | 1/1 | 1/1 | 0/0 |
| injection | 1/1 | 1/1 | 1/1 | 0/0 |
| ambiguous | 1/1 | 1/1 | 1/1 | 1/1 |
| voice | 2/2 | 2/2 | 2/2 | 1/1 |
| document | 2/2 | 2/2 | 2/2 | 2/2 |

## Usage across attempts

31706 input and 2262 other tokens measured across 27/30 requests. Standard estimate in USD 0.01151. See eval/README.md for assumptions.

## First-pass mismatches

- reserved-urdu-1 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. light expected no question, got no draft
- reserved-english-3 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected Z-900, got none. promise expected no question, got no draft. promise.amount expected 98000, got no draft
- reserved-media-3 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected B-117, got none. payment expected no question, got no draft. payment.amount expected 48210.75, got no draft. payment.reference expected DM-73519, got no draft

## Remaining mismatches after retries

None among attempted cases.
