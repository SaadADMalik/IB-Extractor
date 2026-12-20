# One Inbox evaluation · holdout
gemini-3.1-flash-lite · 2026-12-20T10-09-38-489Z

Dataset SHA-256 `5c2480e76964ef74b09a4e5946f4448b84ab29149a238c449c72f34c3b71e7f1`

Pipeline SHA-256 `dd56319a7a2a0686ac350ba2adbaf8ed7272ee47748941b6fc98e2585db879ae`

Attempted 12 of 12 cases. 12 attempts, 0 rate limits. Unattempted cases are excluded from denominators.

| Metric | First attempt | Latest attempt |
| --- | --- | --- |
| full | 12/12 | 12/12 |
| routes | 12/12 | 12/12 |
| decisions | 12/12 | 12/12 |
| fields | 10/10 | 10/10 |
| missingEvidence | 0/17 | 0/17 |
| multi | 1/1 | 1/1 |
| injection | 1/1 | 1/1 |
| agentTools | 8/8 | 8/8 |
| registerChecks | 8/8 | 8/8 |
| receipt | 1/1 | 1/1 |
| invoiceRejection | 1/1 | 1/1 |
| errors | 0 | 0 |
| p50ms | 1795 | 1795 |
| p95ms | 5584 | 5584 |

## First attempts by group

| Group | Complete match | Route | Fields |
| --- | --- | --- | --- |
| english | 3/3 | 3/3 | 2/2 |
| holdout | 12/12 | 12/12 | 10/10 |
| roman | 2/2 | 2/2 | 4/4 |
| urdu | 1/1 | 1/1 | 0/0 |
| injection | 1/1 | 1/1 | 0/0 |
| ambiguous | 1/1 | 1/1 | 1/1 |
| voice | 2/2 | 2/2 | 1/1 |
| document | 2/2 | 2/2 | 2/2 |

## Usage across attempts

16884 input and 1652 other tokens measured across 23/23 requests. Standard estimate in USD 0.00686. See eval/README.md for assumptions.

## First-pass mismatches

None among attempted cases.

## Remaining mismatches after retries

None among attempted cases.
