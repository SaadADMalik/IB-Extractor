# One Inbox

A daily register for Etihad Town. A resident can report two problems in one message. Staff can file a streetlight complaint while Finance waits for a payment reference.

## Workflow

1. **Review workflow** — Separate sender intake at /simulate from staff review at /. Use the NestJS API to forward text, split A-133 into two proposals, ask the sender for missing information and update the Next.js register automatically. Keep pending items only in server memory. Check that filing one leaves its sibling open. Include a labeled sample and a Gemini adapter.
2. **Department coverage and tools** — Add Sales, Recovery, Marketing and Leads, and File Transfer and Possession alongside Finance and Customer Service. Implement plot, owner, dealer and dues lookups through shared Gemini function declarations and a read-only MCP server. Add business rules, rechecks, missing-field questions and editable routing. Test the same booking against available and unavailable plots.
3. **Voice, photos and evaluation** — Support recorded and uploaded voice notes, receipts, Urdu, corrections and replies. Extend evidence highlighting to transcripts and image previews. Run a labeled evaluation set with at least 18 cases, including malicious instructions and duplicate receipts. Report measured results and failures.
4. **Release and handoff** — Harden staff authentication and reviewer history, rate limits, Docker Compose and hosted PostgreSQL. Verify from a clean clone and a private browser. See RELEASE.md for the local walkthrough and remaining public handoff steps.

## Scope decisions

The brief names WhatsApp, bank SMS and email as sources. It does not specify a provider or require live integrations. The simulator stands in for message delivery. Staff should never need to paste a customer message into the register. The simulator is a demo assumption to confirm with Etihad. The simulator supports text, images and voice.

One message may have several destinations. Routing creates temporary proposals. Staff inspect the source, correct the proposed record and approve each separately. A sender reply supplies evidence and cannot approve a record. A late fee dispute never credits a payment. The reference requirement is an illustrative business rule.

## Local Docker Compose demo

Run `docker compose up --build -d` from the repository root with Linux containers enabled. Open http://127.0.0.1:3001 and http://127.0.0.1:3001/simulate. The default staff password is `register-demo`. For all submissions, set GEMINI_API_KEY in the root .env before starting. The image excludes .env and Compose passes settings at runtime.

This local demo uses a private PostgreSQL service with demo credentials and a separate volume for filings. Run `docker compose down` to stop it. Pending drafts disappear on shutdown. Approved records persist.

## Run locally

Use Node 24 and npm. Copy .env.example to .env if missing and edit .env in the project root. Local development prefers the project Gemini key over a machine-wide key. Other settings preserve shell overrides. Restart the API after changes. From the repository root run the following commands.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3000. Sign in using the local demo password `register-demo`. For named accounts, use STAFF_ACCOUNTS as described under deployment. The API listens on loopback port 4100. By default PGlite runs PostgreSQL locally in .data. To use a standalone PostgreSQL instance, set DATABASE_URL in .env before starting. Use an empty development database. The API creates tables and adds fictional plots on startup.

Open http://127.0.0.1:3000/simulate in another tab. Choose Use A-133 sample and Send message. Return to the staff register and review the two incoming issues. Edit and file the streetlight complaint. Finance stays pending. Reply TX-1234 in the sender tab and check that the open Finance draft updates without a refresh. Review and file it, then check Filed. Each sample submission is an independent exercise. Repeated approval of the same draft writes once.

Set GEMINI_API_KEY in .env before sending any message. GEMINI_MODEL is optional. Every preset, pasted message, upload and recording uses Gemini. Google receives the supplied content and relevant lookup outputs. Use fictional data only. Sample buttons populate the input. There is no local answer fallback. A missing key, rate limit or unusable response produces an error without a draft. Transient connection and server errors may be retried once within the stage deadline.

## Phase 2 walkthrough

- **Sales** — Compare Booking (A-118) with Unavailable plot (A-119). Check the dealer, PKR amounts and 36-month term. Change the price to 45 lac and select Recheck draft. A second booking for the same plot is blocked.
- **Finance and Customer Service** — A-133 splits into two records. Payment tests an embedded approval instruction. A deposit remains a verification request and cannot affect balances. Duplicate payment references are blocked.
- **Recovery** — Promise compares a PKR 100,000 commitment with B-117's outstanding balance and registered owner.
- **Marketing and Leads** — New lead preserves the correction to Block D and the PKR 7.5–8 million range. Reply with a fictional mobile number in the sender tab.
- **File Transfer and Possession** — Compare Possession on D-42 with Transfer on B-117. Outstanding dues block the latter.

The staff member can change a record type and recheck it. The server filters fields for the new route, refreshes lookups, asks one outstanding question at a time and revalidates before approval. The sample rules are illustrative. One submission supports a single plot and one issue per record type, except that separate service complaints can have independent drafts with distinct evidence.

## Agent and MCP

Live intake uses one bounded Gemini function-calling round (up to four read-only calls), followed by schema-constrained extraction. Tool arguments must occur in the source. Zod validates the result. The backend checks source excerpts, normalizes values and repeats the required lookups regardless of which tools the model selected. The model receives plot status and size or a match indicator. Staff see the full register checks. The agent and MCP expose no write or approval capability. Open Field evidence to inspect original excerpts, sender replies and staff changes. Amounts are claims until independently verified. An excerpt establishes where a value came from, not its truth. The model can still misread speech, handwriting or context.

Sender retries reuse a request ID for the same input. The API retains successful request IDs for 15 minutes in memory and serializes updates within each conversation. Replies require the current issue ID and version returned by the thread endpoint. Staff must recheck changed fields before approval. Run a single API instance while pending drafts and locks are in memory.

Start the app once to initialize the configured PostgreSQL schema. From the repository root launch the stdio server with `npm run --silent mcp`. A client can instead run `node --import tsx server/mcp.ts` with this directory as its working directory. Use a dedicated read-only DATABASE_URL for shared environments. With no URL the MCP server uses a separate in-memory seed database.

| Tool | Example arguments |
| --- | --- |
| lookupPlot | {"query":"A-118"} |
| lookupOwner | {"query":"B-117"} |
| lookupDealer | {"query":"Rehmat Estate"} |
| lookupDues | {"query":"B-117"} |

The seeded B-117 account has three overdue installments totaling PKR 300,000. The automated MCP test compares all four stdio calls with the application functions.

## Phase 3 media review

Open the sender simulator and choose **Voice sample** or **Receipt sample**. The files are local previews. Sending them submits the actual bytes to Gemini for transcription or OCR. Select **Send message**. In the staff register open the incoming issue to play the audio or enlarge the receipt. Check the highlighted source and the proposed fields. The voice sample corrects block C to D and asks for a phone number. The deposit slip proposes a PKR 125,000 verification request. Filing it leaves the balance unchanged.

For live Gemini processing choose **Attach file** or **Record voice**. Add a plot number in the optional caption if needed. Choose the original file from public/samples to exercise live transcription on the same example. All messages, media and relevant lookup data are sent to Google. Use fictional data. Recording requires a secure browser context (HTTPS or localhost) and microphone access. Recordings stop at 90 seconds. Files are limited to 5 MiB. Use JPEG, PNG, WebP, WAV, MP3, Ogg, FLAC, AAC or browser-decodable M4A/WebM. Recorder output is converted to mono WAV when necessary.

Unapproved attachments are kept in the API process. The register polls for metadata and text. Only authenticated staff can fetch an original attachment by draft ID. Filing the last issue releases the attachment. The database retains approved fields and the supporting excerpt, not the original media. Restarting the API discards pending work. Receipt images and transcripts are untrusted evidence. Check the original before approval.

## Live evaluation

[Recorded results](eval/reports/verification.md) separate first attempts, retries and post-fix checks. The [evaluation guide](eval/README.md) describes 101 labeled cases and 12 separate holdout cases. Run `npm run evaluate:check` offline. With a Gemini key, `npm run evaluate` sends the main fixtures to Gemini using an isolated in-memory database. The runner keeps the original attempts, including unsuccessful requests. Use `npm run evaluate -- --resume` to continue the latest compatible run. The earlier 18-case development result in `eval/results.json` is historical.

For a duplicate or abandoned draft, choose **Dismiss without filing** and confirm. Discard or recheck unsaved edits first. Only authorized staff can dismiss the current version. Dismissal is irreversible and creates no filing. Other issues remain open, and the last resolution releases the message and attachment from memory.

In the staff register, search and filter the queue, then focus a field to see its source where available. Expand **Agent activity** for model requests, optional lookups and mandatory register checks. For deposits, payment promises, bookings and lead budgets, edit the structured fields to update the summary automatically. Approval checks the summary against those fields. Recheck changed values or discard edits. A sender reply that arrives during editing requires another check. A reported deposit still needs independent verification. Filing it leaves the ledger unchanged.

## Verify

For the local Windows PostgreSQL 18 cluster created in this workspace, restart the database after a reboot from the project root in PowerShell before starting the app. This cluster listens on 127.0.0.1 port 55432 and is independent of the system service. This step only applies to the machine where the cluster was initialized.

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D '.data/pg18' -l '.data/pg18.log' start
```

```sh
npm run check
npm test
npm run build
npm run e2e
```

The browser tests use Microsoft Edge and launch isolated servers on ports 3100 and 4199 with an in-memory database. Run the build before browser tests. The Gemini adapter test uses a simulated response.

## GitHub Actions workflow map

The [checks workflow](.github/workflows/ci.yml) runs on pull requests, pushes to main and manual dispatch. It has read-only repository access. No Gemini key, external database or deployment secrets are required.

| Check | What it verifies | Local equivalent |
| --- | --- | --- |
| Unit and integration | TypeScript, field normalization, invoice scope, missing information, injection safeguards, plot rechecks and MCP tool parity | `npm run check` and `npm test` |
| Browser E2E | Production build, sender and staff handoff, authentication, approvals, duplicate prevention, corrections, mobile layout, voice and receipt previews | `npm run build` and `npm run e2e` |
| Secret scan | Tracked environment and database files plus a redacted scan of fetched Git history | `gitleaks git --log-opts="--all" --redact` |

The Playwright server uses a provider double in e2e/api.ts with an isolated test key. Its fixtures are excluded from the Docker image. Live tests require Gemini credentials and incur provider usage. CI uses Chromium with a simulated microphone and an isolated in-memory PostgreSQL database. Install Chromium locally with `npx playwright install chromium` on non-Windows systems. Windows development uses Edge. Live model evaluation stays manual because it sends sample data to the provider and consumes API quota.

## Current boundaries

Use separate browser profiles for sender and staff. Pending drafts, replies, attachments and sessions are process-local. Restarting discards them. Filing persists validated fields, evidence, reviewer identity and up to 100 rechecks plus the approval event in PostgreSQL. Filing does not credit a payment. Demo data is fictional. No external WhatsApp, email or SMS connector is included.

## Deployment and staff access

For a clean local demo use Docker Compose v2 and Linux containers. Copy .env.example to .env, add a Gemini key and run `docker compose up --build -d --wait`. Set INBOX_PORT to change the loopback port. Check `/api/health` for a database-backed readiness response. Compose is local only. Stop with `docker compose down` to retain the database volume.

For a private hosted trial build the Dockerfile and expose port 3000 through an HTTPS reverse proxy. Use one replica. Set DATABASE_URL to a dedicated PostgreSQL database, GEMINI_API_KEY and STAFF_ACCOUNTS via the host secret manager. Leave LOCAL_DEMO unset. Hosted mode skips fictional seed rows, so provision authorized plot and dealer data separately. Never expose the local Compose stack publicly.

STAFF_ACCOUNTS is a JSON array of objects with name, department and password strings. Use a unique random password of at least 16 characters per person. Sign in with that password alone. Department values are Sales, Finance, Recovery, Customer Service, Marketing and Leads, and File Transfer and Possession. Use * for an all-department reviewer who can reroute records. Named accounts replace the fallback password. Each authorized department sees the full original sender message and its media for a shared thread, plus only its own drafts. Restrict access accordingly.

Payment drafts require a reported payment or a supporting receipt in the source. The server checks the surrounding text for denials and future intentions and checks again before rerouting or approval. When a payment is unsupported, other supported drafts can still proceed. When none remain, the sender is asked for more information. These language checks are conservative and may miss unfamiliar wording. Staff must still verify the original source.

Sessions expire after eight hours and are revoked on logout. In-memory limits per minute across this single instance are 30 logins, 30 submissions and 90 replies. The app enforces a 7 MiB request cap and allows up to six simultaneous analyses, 100 pending messages and 25 pending attachments. Apply per-client limits and a matching body cap at the reverse proxy. Put the sender simulator behind a trial access gate. Account configuration and model credentials must remain server-side. This demo has no distributed sessions, durable pending queue or enterprise identity provider.

Watch the [67-second demo](handoff/One-Inbox.webm). See [the release review](RELEASE.md) for the tested scope and outstanding handoff steps.
