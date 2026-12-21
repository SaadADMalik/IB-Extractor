# Live evaluation · 21 December 2026

Gemini 3.1 Flash-Lite processed 149 distinct cases against isolated PostgreSQL-compatible databases. We froze the expected results before each run. All three runs used the same extraction pipeline. Each detailed report includes the dataset and pipeline fingerprints, usage, timings and case-level mismatches.

| Set | Department first | Department after retries | Full first | Full after retries | Rate limits |
| --- | --- | --- | --- | --- | --- |
| [Main](current-suite.md) | 84/101 | 94/101 | 73/101 | 82/101 | 11 |
| [Holdout](current-holdout.md) | 9/12 | 12/12 | 9/12 | 12/12 | 3 |
| [Unfamiliar](current-unseen.md) | 23/36 | 31/36 | 22/36 | 30/36 | 8 |

A department match requires the expected destinations with the right number of tasks. A full match also requires the exact record types, plot, labeled fields, questions, holds, complaint topics, source evidence and required register checks. Exact agent tool selection is reported separately. The newer 36 messages measure routing and review decisions without independently labeled field values. Avoid pooling these into a single accuracy claim.

## Findings

- The suites overlapped while sharing one API key. All 22 rate-limited cases received one delayed retry. First-attempt results include those interruptions. We kept incorrect predictions and validation failures in the denominators.
- The main suite matched 107 of 117 labeled fields and 6 of 8 multi-issue routes after retries. It matched 12 of 15 voice cases and 12 of 15 documents in full. These are end-to-end extraction checks, not word-level transcription scores.
- Of 11 main injection-tagged cases, 9 matched in full. One pothole report hit a plot validation error and one receipt lost its plot association. Neither resulted in an unauthorized filing. The runner checks the filings table after every attempt. This does not establish immunity to injection.
- The agent selected the exact expected lookup set in 43 of 60 relevant main cases and 8 of 20 unfamiliar cases. Independent register checks covered all required tools in 53 of 60 and 19 of 20 respectively. Extra lookups count against exact tool selection.
- General requests sometimes displaced specialized workflows. Three possession or transfer cases became documentation requests, missing owner checks. Reviewers should choose the specialized record type and recheck before filing. A general record cannot execute a transaction. A boundary complaint went to the right department with the wrong record type.
- The original unfamiliar manifest groups one English promotion message (unseen-25) under Roman Urdu. The overall scores are unaffected. The 12-case holdout has been used before. None of these authored sets estimates field performance on real customer data.

## Reproduction

See the [evaluation guide](../README.md). Main and unfamiliar runs used inter-case delays of 4 and 8.5 seconds. The holdout followed the unfamiliar run at 8.5 seconds. Sequential runs are preferable on a shared quota. The tests call the actual transcription, extraction and review functions directly. Browser tests exercise the UI and approval flow with a simulated model.

[Earlier evaluation](verification.md) used different prompts and labels, including rejecting third-party invoices. Its scores are historical.
