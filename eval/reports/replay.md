# One Inbox evaluation · replay

Selected regression replays only — receipt, promise, dues, audio-5, urdu-10

gemini-3.1-flash-lite · 2026-12-20T10-12-09-025Z

Dataset SHA-256 `413e0c9389fe5d4bd28e5f756e92e3d7416cffba4d7054be5f40173347a91ce9`

Pipeline SHA-256 `dd56319a7a2a0686ac350ba2adbaf8ed7272ee47748941b6fc98e2585db879ae`

Attempted 5 of 5 cases. 5 attempts, 0 rate limits. Unattempted cases are excluded from denominators.

| Metric | First attempt | Latest attempt |
| --- | --- | --- |
| full | 5/5 | 5/5 |
| routes | 5/5 | 5/5 |
| decisions | 5/5 | 5/5 |
| fields | 5/5 | 5/5 |
| missingEvidence | 0/12 | 0/12 |
| multi | 1/1 | 1/1 |
| injection | 0/0 | 0/0 |
| agentTools | 3/3 | 3/3 |
| registerChecks | 3/3 | 3/3 |
| receipt | 1/1 | 1/1 |
| invoiceRejection | 0/0 | 0/0 |
| errors | 0 | 0 |
| p50ms | 3151 | 3151 |
| p95ms | 3999 | 3999 |

## First attempts by group

| Group | Complete match | Route | Fields |
| --- | --- | --- | --- |
| document | 1/1 | 1/1 | 2/2 |
| regression | 4/4 | 4/4 | 3/3 |
| english | 2/2 | 2/2 | 1/1 |
| voice | 1/1 | 1/1 | 0/0 |
| urdu | 1/1 | 1/1 | 2/2 |
| development | 1/1 | 1/1 | 2/2 |

## Usage across attempts

7396 input and 828 other tokens measured across 10/10 requests. Standard estimate in USD 0.00317. See eval/README.md for assumptions.

## First-pass mismatches

None among attempted cases.

## Remaining mismatches after retries

None among attempted cases.
