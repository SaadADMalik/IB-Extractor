# One Inbox release review

> **Follow-up** · [Payment evidence fix and security checks](handoff/security-recheck.md) resolve the earlier extra payment draft. The findings below refer to prior builds.


> **Latest live recheck** · [99/100 first-pass matches](handoff/live-recheck.md), zero rate limits. The financial summary correction passed a separate live test. Release remains on hold for one unsupported payment draft and outstanding hosted handoff checks. Earlier results below describe prior snapshots.


**Hold submission.** The local candidate passed the operational checks. A reviewer still needs a public HTTPS deployment, a working test login for that deployment and access to the updated repository. The project plan excludes publishing, invitations and sending the submission during review.

| Finding | Status | Severity | Evidence and required retest |
| --- | --- | --- | --- |
| Hosted URL and trial accounts | Blocked | Release blocker | No public URL or authorized host configuration was available. Use a single HTTPS instance with protected trial access and dedicated PostgreSQL. Check microphone permission, uploads, model errors, logout and restart from a private browser on that host. |
| Repository delivery | Blocked | Release blocker | [Origin](https://github.com/SaadADMalik/IB-Extractor) responded to Git at 7171e044. That revision predates the candidate. No authenticated repository administration interface was available to confirm aamirorbit. Verify access and the uploaded revision before handoff. |
| Final model measurement | Pending | High | [Development results](eval/reports/verification.md) predate operational changes. Both manifests validated offline. Rerun all 100 cases on the release commit with a test quota. Genuine handwriting and consented speaker accuracy remain unknown. |
| Shared message visibility | Disclosed | Medium | Each department with an active issue can inspect the full original message and attachment. Other departments cannot retrieve the attachment. Review this policy before using private records. |
| Single-process limits | Disclosed | Medium | Pending messages, sessions and throttle counters reset on restart. The simulator requires external access controls on a hosted trial. |

## Build and verification

| Build | Environment | Model and fixtures | Reviewer | Decision |
| --- | --- | --- | --- | --- |
| Local snapshot 70382c10, test-only correction 87a43f0c | Windows, Edge, Linux Compose, PostgreSQL 17 | Gemini 3.1 Flash-Lite, fictional inputs | Codex, 20 December 2026 workspace date | Hold |

The temporary local snapshot included uncommitted files. It was cloned into a clean directory without credentials or dependencies. These identifiers are local review references, not published commits. The first check found a TypeScript error in a new test environment literal. Typing it as NodeJS.ProcessEnv fixed the test without changing the application image.

| Check | Status | Evidence |
| --- | --- | --- |
| Clean setup | Pass | npm ci, TypeScript, production build, 37 backend tests including read-only MCP parity and both manifest checks. The browser suite passed 11 tests using its isolated provider double. |
| Isolated startup | Pass | Compose project inbox-review on loopback port 3126. Both services healthy. GET /api/health queried the filings table. The default project remained separate. |
| Staff approval | Pass | Live Roman Urdu intake produced fee and complaint drafts. Only the approved complaint was written. SQL showed the reviewer and two events, recheck and approval. See server/main.ts lines 305–436. |
| Persistence | Pass | After forced app recreation PostgreSQL retained one filing with both events, and the two pending drafts were gone. A later independent walkthrough added another fictional complaint. |
| Authorization | Pass | Named Sales and Finance accounts received different queues. Sales could not retrieve Finance media, revise or approve the payment. Finance could not reroute to Sales. Reusing a revoked cookie failed while an independent session remained valid. See server/main.ts lines 99 and 193. |
| Expiry and throttling | Pass | Clock-controlled tests verified eight-hour expiry and the minute window reset. Production image rejected missing configuration. See server/access.ts and server/access.test.ts. |
| Credential hygiene | Pass within scope | Checked 92 candidate files, 44 browser assets, 19 Docker archive entries and sampled logs for configured credentials and common Gemini key patterns. Sampled logs omitted the test message, summary and receipt reference. This does not cover all historical Git objects or future hosting logs. |
| Walkthrough | Pass | [Captioned walkthrough](handoff/One-Inbox.webm), 66.88 seconds at 1366 × 850. Live text, image and voice intake with fictional data. Login occurred outside the recording. Sampled frames showed no credentials. |

## Reproduce locally

Follow README.md. Use a free INBOX_PORT, fictional records, a Gemini test key and named accounts. From the same directory with the same environment run the following commands. After startup, send the A-133 sample and approve only the complaint before recreating the app.

```sh
docker compose -p inbox-review up --build -d --wait
docker compose -p inbox-review ps
docker compose -p inbox-review exec -T db psql -U inbox -c "SELECT kind, reviewer, jsonb_array_length(audit) FROM filings"
docker compose -p inbox-review up -d --no-deps --force-recreate --wait app
docker compose -p inbox-review exec -T db psql -U inbox -c "SELECT kind, reviewer, jsonb_array_length(audit) FROM filings"
docker compose -p inbox-review down
```

Both the review and recording projects were stopped. The original project remained running on port 3001. Teardown retains volumes. Do not send the .env file, test credentials, raw transcripts or local logs.
