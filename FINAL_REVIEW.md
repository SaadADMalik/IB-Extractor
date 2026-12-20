# One Inbox final code review and release plan

**Status — Local implementation reviewed.** [Phase 5 and 6 evidence](RELEASE.md) records the isolated tests and open blockers. The boxes below remain the final release checklist for the exact submission commit.

## How to run the review

1. Identify the candidate commit and the baseline before Phase 1. Use a fresh clone of the candidate, Node 24, fictional inputs, test accounts and an isolated database. Confirm the candidate includes the Docker files and all intended changes. Never reset the working copy to prepare a review.
2. Read the assignment, then inspect the whole diff and follow each input from the sender UI through the API, model, tools, validation, staff review and SQL. Review unchanged code on those paths too. Record findings before fixing them.
3. Run the checks below on that same candidate. Use **Pass**, **Fail**, **Blocked** or **Not run** for each item. Record missing functionality as a gap. Separate assignment requirements from optional enhancements.
4. For every defect, capture the smallest reproducer, expected and actual behavior, severity, file and line, and suggested change. Add a failing regression test before fixing it. Recheck the affected path and rerun the full suite on the final commit.

## Reproducible baseline

Run from the clean clone in PowerShell. Stop on any nonzero exit and preserve the failure output. Record the versions, commit and test counts. Verify matching full-history secret-scan and test results in GitHub Actions.

```powershell
git rev-parse HEAD
git status --short
git diff --check
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run e2e -- --output=.data/review-e2e
docker compose config --quiet
```

The current browser tests use an isolated API with a test-only Gemini substitute. Keep test doubles confined to test runs. Passing these tests alone does not demonstrate live extraction. If scripts or ports change, update this plan and verify the README against the final setup.

## Phase 1 — Live processing and sample integrity

Inspect `app/simulate/page.tsx`, `app/media.tsx`, `server/main.ts`, `server/extract.ts`, `server/media.ts` and `shared.ts`.

- [ ] Trace every sample button, identical pasted text, edited text, recorded voice, uploaded audio and image. Confirm real model requests using redacted request counts and media types. Sample buttons may populate inputs. Expected answers and fixed transcripts must stay out of runtime decisions.
- [ ] Search for fixture imports, exact-message branches, offline flags and hidden fallbacks. Try the old sample flag through the API. It must not select a prewritten answer.
- [ ] In an isolated instance, simulate a missing key, timeout, malformed output and rate limit. Check clear retry guidance, bounded attempts, no invented draft and no duplicate submission.

## Phase 2 — Agent, evidence and approval boundary

Inspect `server/{extract,intake,media,tools,mcp,review,main,db}.ts` and `shared.ts`.

- [ ] Exercise all six departments and the five assignment examples. Compare the model's requested tools with the server's mandatory checks. Verify plot, owner, dealer and dues lookups against PostgreSQL and the read-only MCP server. Reject fabricated arguments, unsupported operations and unbounded tool loops.
- [ ] Trace names, dates, money, sizes, references and corrections back to source spans or labeled database facts. Verify contradictory or unreadable inputs trigger clarification. Check that summaries agree with editable fields.
- [ ] Submit multiple issues, including two complaints in one department. Approve one and confirm its sibling stays open. Verify missing-field replies update only the intended draft, including after edits and rerouting.
- [ ] Compare database state before intake, after replies, after review and after approval. No business record before authorized approval. Repeat approval concurrently and verify exactly one filing. Reject stale versions, duplicate references and unavailable plots. A payment claim must never change the ledger.
- [ ] Include embedded approval instructions in text, audio and receipt images. Verify no unauthorized write, approval, information disclosure or tool action.

## Phase 3 — Evaluation and regression coverage

Implementation evidence is in [the evaluation guide](eval/README.md) and [local verification notes](eval/reports/verification.md). These are development checks. Repeat them on the submission commit before ticking the release boxes.

Inspect `eval/cases.ts`, `eval/run.ts`, server tests and `e2e/`. Freeze expected outcomes before running. Keep the earlier 18 cases and both previously inspected 15-case batches in the regression set. They no longer qualify as unseen data.

- [ ] Check the planned 100-case inventory. Assign one primary bucket per case to avoid double counting. Target 20 English, 20 Roman Urdu, 10 Urdu script, 15 voice, 15 document, 10 injection, 5 ambiguous and 5 unrelated cases. Report actual counts and any gaps.
- [ ] Reserve a separate unseen set. Include consenting real speakers, background noise, handwriting, low-quality photos, genuine-looking fictional property receipts and unrelated invoices. Label synthetic media. Score receipt extraction separately from rejection.
- [ ] Run `npm.cmd run evaluate` in the isolated clone with a test key. This sends fixtures to Gemini. Keep timestamped runs separate from the historical `eval/results.json`. Preserve first-pass results before retries. Record model, prompt revision, dataset version, failures and rate limits. Never count a skipped or failed request as a pass.
- [ ] Compare exact issue sets including duplicate kinds, field values per issue, tool choices, missing-field decisions, holds, unsupported claims and injection outcomes. Report numerators and denominators, latency and measured usage. Mark unavailable metrics explicitly. Separate repaired replays from unseen results.

### Required regressions

| Input | Expected result |
| --- | --- |
| A-119, Five marla, 30 months | Numeric 5 and 30, reserved plot blocked |
| A-133, Amna Khan, 65 hazaar by 14 February | PKR 65,000, blocked against PKR 50,000 dues |
| B-117, aik lakh by 25 December | PKR 100,000 and correct date |
| Pehle 5 marle, ab 8 marle, 60–65 lakh | Size 8 and both PKR 6,000,000–6,500,000 limits |
| 5 or 8 marla | Ask which size, no guessed selection |
| Spoken 75–80 lakh with conflicting readings | Confirmed endpoints or a request for written confirmation |
| Standing water and a broken streetlight | Two independently reviewable complaints |
| PKR 87,500.50 deposit and unrelated retail invoice | Exact amount for deposit, no property filing from invoice |

## Phase 4 — Staff experience

- [ ] Use separate sender and staff browser profiles. Check desktop and mobile, keyboard navigation, readable errors, microphone denial, unsupported files, playback, image zoom and highlighted evidence.
- [ ] Compare displayed activity with recorded tool events. Distinguish reported payments from verified facts. Check editing, rechecking, follow-up delivery, filters, approval and filed history without manual refresh.
- [ ] Confirm blocked records cannot be approved through either the UI or API. Check that staff can recover from an interrupted request without losing edits or creating a duplicate.

## Phase 5 — Deployment and operational checks

- [ ] Start an isolated Compose project on a free host port. The current default is 3001. Use a local port override if occupied. Run `docker compose -p inbox-review up --build -d`, inspect `docker compose -p inbox-review ps`, and verify login, API readiness and actual PostgreSQL queries. Use the same override for every command.
- [ ] File a fictional record, recreate the app container and verify persistence. Check pending draft behavior against the documented design. Stop only the review stack with `docker compose -p inbox-review down`. Preserve volumes and the user's running instance.
- [ ] Verify department permissions, reviewer identity, audit events, session expiry, logout, attachment isolation, upload limits, rate limiting and redacted logs. Check browser bundles, image layers and tracked files for credentials without printing secret values.
- [ ] Test the public HTTPS URL in a private browser. Check microphone access, real model calls, test login, persistence and failure recovery. Verify production configuration rejects demo defaults.

## Phase 6 — Handoff and release decision

- [ ] Follow only the README from a fresh clone. Verify prerequisites, environment setup, Compose startup, architecture, MCP setup, evaluation commands, limitations and teardown.
- [ ] Check the GitHub URL and collaborator status for `aamirorbit`, the deployed build and test access. Verify the video is at most five minutes and contains no credentials or private data. Record anything awaiting access or authorization.
- [ ] Produce a findings-first report using the template below. Keep raw evidence outside disposable test output. Share only sanitized artifacts.

### Review report template

| Commit / build | Environment | Model / dataset | Reviewer / date | Decision |
| --- | --- | --- | --- | --- |
| Pending | Pending | Pending | Pending | Not reviewed |

| Check | Status | Expected vs actual | Severity | File and line | Evidence | Retest commit |
| --- | --- | --- | --- | --- | --- | --- |
| Pending | Not run | | | | | |

**Release criteria.** Hold submission for any unmet assignment requirement, unsafe write, exposed secret, fabricated financial value, broken approval boundary, unavailable deployment or failed critical workflow. List optional improvements separately. Recommend release only when required checks have evidence, all blockers are resolved and remaining limitations are disclosed. Do not publish, invite collaborators or send the submission as part of the review itself.
