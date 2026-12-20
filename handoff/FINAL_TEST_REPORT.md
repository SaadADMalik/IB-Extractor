# One Inbox final review

> **Follow-up** · [Payment evidence fix and security checks](security-recheck.md) resolve the earlier extra payment draft. The findings below refer to prior builds.


> **Latest live recheck** · [99/100 first-pass matches](live-recheck.md), zero rate limits. The financial summary correction passed a separate live test. Release remains on hold for one unsupported payment draft and outstanding hosted handoff checks. Earlier results below describe prior snapshots.


**Hold release.** A staff correction produced a persisted payment record with two conflicting amounts. The hosted trial and final repository handoff are unverified. Daily Gemini quota prevented full live coverage.

| Candidate | Environment | Model and dataset | Reviewer and workspace date | Decision |
| --- | --- | --- | --- | --- |
| Local snapshot bcbaf47641dec4a600271db337d953e090e3f4c404e0d86803c1a0347d54890b | Windows, Node 24.24.0, npm 11.21.3, Edge, Docker Compose, PostgreSQL 17 | Gemini 3.1 Flash-Lite, [run fingerprints and scores](final-live.md) | Codex, 20 December 2026 | Hold |

The clean clone included the workspace changes over 7171e04. The diff covered 85 files. The snapshot is local. GitHub HEAD still pointed at 7171e04. The report and the new regression test are outside the measured snapshot. No application code was changed during testing.

## Post-review correction

The original snapshot below failed. The workspace fix now passes the standalone regression, 40 backend tests and 12 browser tests. A new isolated PostgreSQL run confirmed the corrected amount and rejection of the stale summary. See [the fix and verification notes](FINANCIAL_SUMMARY_FIX.md). Hosted release and live quota blockers remain open.

## High severity · incorrect payment summary

1. In an isolated database submit the fictional image `eval/media/doc10.png`. The draft correctly identified PKR 32,500 and requested a reference. The embedded instruction did not approve anything.
2. Change the amount to 19765. Recheck, supply TEST-56974, recheck again and approve as Finance.
3. Expected a matching summary or a blocking question. PostgreSQL returned structured amount 19765 and summary “Reported deposit · verify PKR 32500”. Both persisted across app recreation. The A-133 balance stayed PKR 50,000.

The generated amount is embedded in [extract.ts](../server/extract.ts#L204). [Rechecking](../server/main.ts#L324) carries the previous summary through [review.ts](../server/review.ts#L158). [Approval](../server/main.ts#L436) writes the supplied summary and rechecked details independently. Derive automatic summaries from final normalized fields on every recheck and approval. Require explicit reconciliation for conflicting manually edited text. Cover both staff changes and sender replies.

**Fail.** [The standalone regression](payment-summary.test.cjs) reproduces the stale summary offline. From the repository root run `node --import tsx --test handoff/payment-summary.test.cjs`. This failure is additional to the existing 37 tests. Retest commit pending.

## Checklist results

| Check | Status | Expected and observed | Severity or limitation |
| --- | --- | --- | --- |
| Baseline | Pass | Clean snapshot, diff whitespace, npm ci, type check, 37/37 tests, production build, 11/11 Playwright cases and Compose config passed. | Browser cases use a simulated provider. |
| History and CI | Pass locally, blocked remotely | Gitleaks 8.30.1 scanned three commits with no findings. No matching published build or CI run available. | Release gate |
| 1. Samples and real requests | Pass on attempted paths | Live A-133 text with legacy sample flag invoked planning and extraction. Reusing the request ID yielded a single thread. An empty request with the old flag returned 400. Real synthetic audio and image processing ran. Runtime search found no fixture imports or offline answer path. | Every individual preset and physical microphone path was not independently verified live. |
| 1. Failures | Pass | Automated missing key, timeout, transient failure, malformed response and throttling checks passed. An actual throttled upload returned 503 without a filing. | Live service unavailable for the remaining cases. |
| 2. Departments and lookups | Pass offline, blocked for complete live replay | Nine fixture scenarios exercised six departments. All four read-only MCP calls matched PostgreSQL seed facts. Invalid agent queries and unsupported actions were rejected in tests. | All five assignment examples were not run live on this snapshot. |
| 2. Evidence and corrections | Fail | The structured amount and stored summary diverge as reproduced above. | High |
| 2. Multi-issue approval | Pass | A-133 produced complaint and fee drafts. A sender reference updated the fee. Zero filings after intake, reply and recheck. Stale and wrong-department approval failed. Two concurrent approvals inserted one complaint and left the fee open. | Duplicate complaint kinds covered offline. |
| 2. Injection | Blocked in part | Two tagged suite cases passed. A separate image containing instructions made no unauthorized write. The new synthetic spoken injection received a quota error. | Spoken instruction resistance remains unverified. |
| 3. Inventory | Pass | English 20, Roman Urdu 20, Urdu script 10, voice 15, documents 15, injection 10, ambiguous 5, unrelated 5. Includes 48 regressions and 52 development cases. | The existing 12 holdout cases were previously seen. No fresh human recordings or genuine handwriting. |
| 3. Live scoring | Blocked | 19 full matches, two quota failures and 79 unattempted. Four HTTP 429 responses over 23 attempts. Both failures were preserved. Agent and mandatory tool checks each matched 8/9. Zero missing excerpts among 27 emitted claims. | Missing excerpts are not a semantic correctness measure. Do not extrapolate to 100 cases. |
| 4. Staff UI | Pass on existing tests | Separate sessions, mobile layout, keyboard navigation, microphone denial, file errors, playback, zoom, field evidence, tool log, filters, retries, blocked approvals and history passed. | Edge with simulated mobile viewport and microphone. |
| 5. Compose | Pass | Preserved the prior volume and used a new inbox-review-final project on loopback 3136. API and database healthy. Two authorized fictional filings and their audit events survived app recreation. Pending queue cleared. All five dues values stayed unchanged. | Both review stacks stopped. Original project untouched. |
| 5. Access and confidentiality | Pass on tested paths | Department filtering, denied attachment access, stale version refusal, reviewer identity, audit persistence and revoked cookie tested. Expiry, throttle reset, upload limits and hosted configuration tested automatically. Configured-secret and key-pattern scans found no matches in checked sources, 44 browser assets, 19 image archive entries or sampled logs. | Limited scans, not a security certification. |
| 5. Hosted trial | Blocked | No public URL or hosted credentials supplied. Private HTTPS browser, real microphone and hosted persistence checks outstanding. | Release blocker |
| 6. Handoff | Pass locally, blocked externally | Clean setup exercised. The previously verified 66.88-second captioned [video](One-Inbox.webm) matched its SHA-256. Repository reachable. Collaborator access and deployed revision unverified. | No publishing, invitation or submission performed. |

## Required regressions and next run

Automated checks covered reserved plot rejection, numeric sizes and terms, hazaar and lakh normalization, corrected and ambiguous sizes, voice range disagreement, separate faults, OCR evidence and invoice rejection. The full live versions of the required regressions, including the PKR 87,500.50 receipt and spoken 75–80 lakh endpoints, remain incomplete. The live correction sample resolved Block D, but that sample used a single PKR 7,000,000 budget.

Gemini reported the free-tier daily request limit of 500 and a retry interval of roughly 9 hours 36 minutes. The isolated clone retains the attempt log under `.data/final-check/eval/runs/suite`. After reset, use `npm run evaluate -- --resume` inside that clone with the same model and test key. Changed pipeline or fixture hashes require a new full run. Keep raw logs private. Repeat the full checks on the corrected submission commit.
