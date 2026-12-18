# One Inbox

A daily register for Etihad Town. A resident can report two problems in one message. Staff can file a streetlight complaint while Finance waits for a payment reference.

## Four delivery phases

1. **Review workflow** — Separate sender intake at /simulate from staff review at /. Use the NestJS API to forward text, split A-133 into two proposals, ask the sender for missing information and update the Next.js register automatically. Keep pending items only in server memory. Check that filing one leaves its sibling open. Include a labeled sample and a Gemini adapter.
2. **Department coverage and tools** — Add Sales, Recovery, Marketing and Leads, and File Transfer and Possession alongside Finance and Customer Service. Implement plot, owner, dealer and dues lookups through shared Gemini function declarations and a read-only MCP server. Add business rules, rechecks, missing-field questions and editable routing. Test the same booking against available and unavailable plots.
3. **Voice, photos and evaluation** — Support recorded and uploaded voice notes, receipts, Urdu, corrections and replies. Extend evidence highlighting to transcripts and image previews. Run a labeled evaluation set with at least 18 cases, including malicious instructions and duplicate receipts. Report measured results and failures.
4. **Release and handoff** — Harden staff authentication and reviewer history, rate limits, Docker Compose and hosted PostgreSQL. Verify from a clean clone and a private browser. Publish the demo, README, test login and video under five minutes.

## Scope decisions

The brief names WhatsApp, bank SMS and email as sources. It does not specify a provider or require live integrations. The simulator stands in for message delivery. Staff should never need to paste a customer message into the register. The simulator is a demo assumption to confirm with Etihad. The simulator supports text, images and voice.

One message may have several destinations. Routing creates temporary proposals. Staff inspect the source, correct the proposed record and approve each separately. A sender reply supplies evidence and cannot approve a record. A late fee dispute never credits a payment. The reference requirement is an illustrative business rule.

## Run locally

Use Node 24 and npm. Copy .env.example to .env if missing and edit .env in the project root. Local development prefers the project Gemini key over a machine-wide key. Other settings preserve shell overrides. Restart the API after changes. From the repository root run the following commands.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3000. Sign in using the local demo password `register-demo`. Override STAFF_PASSWORD before running outside local development. The API listens on loopback port 4100. By default PGlite runs PostgreSQL locally in .data. To use a standalone PostgreSQL instance, set DATABASE_URL in .env before starting. Use an empty development database. The API creates tables and adds fictional plots on startup.

Open http://127.0.0.1:3000/simulate in another tab. Choose Use A-133 sample and Send message. Return to the staff register and review the two incoming issues. Edit and file the streetlight complaint. Finance stays pending. Reply TX-1234 in the sender tab and check that the open Finance draft updates without a refresh. Review and file it, then check Filed. Each sample submission is an independent exercise. Repeated approval of the same draft writes once.

For live analysis set GEMINI_API_KEY in .env and optionally GEMINI_MODEL. Sending custom text from the simulator submits it to Google. Use fictional data only. The nine preset text messages use deterministic extraction and real database checks. Editing a sample sends the custom message and relevant lookup outputs to Gemini. Never use real customer data in this demo.

## Phase 2 walkthrough

- **Sales** — Compare Booking (A-118) with Unavailable plot (A-119). Check the dealer, PKR amounts and 36-month term. Change the price to 45 lac and select Recheck draft. A second booking for the same plot is blocked.
- **Finance and Customer Service** — A-133 splits into two records. Payment tests an embedded approval instruction. A deposit remains a verification request and cannot affect balances. Duplicate payment references are blocked.
- **Recovery** — Promise compares a PKR 100,000 commitment with B-117's outstanding balance and registered owner.
- **Marketing and Leads** — New lead preserves the correction to Block D and the PKR 7.5–8 million range. Reply with a fictional mobile number in the sender tab.
- **File Transfer and Possession** — Compare Possession on D-42 with Transfer on B-117. Outstanding dues block the latter.

The staff member can change a record type and recheck it. The server filters fields for the new route, refreshes lookups, asks one outstanding question at a time and revalidates before approval. The sample rules are illustrative. One submission supports a single plot and one issue per record type.

## Agent and MCP

Live intake uses one bounded Gemini function-calling round (up to four read-only calls), followed by schema-constrained extraction. Tool arguments must occur in the source. Zod validates the result. The backend checks source excerpts, normalizes values and repeats the required lookups regardless of which tools the model selected. The agent and MCP expose no write or approval capability.

Start the app once to initialize the configured PostgreSQL schema. From the repository root launch the stdio server with `npm run --silent mcp`. A client can instead run `node --import tsx server/mcp.ts` with this directory as its working directory. Use a dedicated read-only DATABASE_URL for shared environments. With no URL the MCP server uses a separate in-memory seed database.

| Tool | Example arguments |
| --- | --- |
| lookupPlot | {"query":"A-118"} |
| lookupOwner | {"query":"B-117"} |
| lookupDealer | {"query":"Rehmat Estate"} |
| lookupDues | {"query":"B-117"} |

The seeded B-117 account has three overdue installments totaling PKR 300,000. The automated MCP test compares all four stdio calls with the application functions.

## Phase 3 media review

Open the sender simulator and choose **Voice sample** or **Receipt sample**. These two demos use local media and fixed transcripts for reliable offline playback. Select **Send message**. In the staff register open the incoming issue to play the audio or enlarge the receipt. Check the highlighted source and the proposed fields. The voice sample corrects block C to D and asks for a phone number. The deposit slip proposes a PKR 125,000 verification request. Filing it leaves the balance unchanged.

For live Gemini processing choose **Attach file** or **Record voice**. Add a plot number in the optional caption if needed. Choose the original file from public/samples to exercise live transcription on the same example. Custom text, uploaded media and relevant lookup data are sent to Google. Use fictional data. Recording requires a secure browser context (HTTPS or localhost) and microphone access. Recordings stop at 90 seconds. Files are limited to 5 MiB. Use JPEG, PNG, WebP, WAV, MP3, Ogg, FLAC, AAC or browser-decodable M4A/WebM. Recorder output is converted to mono WAV when necessary.

Unapproved attachments are kept in the API process. The register polls for metadata and text. Only authenticated staff can fetch an original attachment by draft ID. Filing the last issue releases the attachment. The database retains approved fields and the supporting excerpt, not the original media. Restarting the API discards pending work. Receipt images and transcripts are untrusted evidence. Check the original before approval.

## Live evaluation

Run **npm run evaluate** with a Gemini key for the 18 synthetic cases in eval/cases.ts. This sends the fixtures to Gemini, including the WAV and PNG. It uses isolated PostgreSQL in memory, independent of the local register. The runner compares the exact set of record types, selected normalized values and the expected missing field and hold state. No drafts are approved. Results are written after each case to eval/results.json. **npm run evaluate -- --resume** retries errors and skips completed predictions, including mismatches. A new full run replaces the report. Free-tier limits can interrupt the run. Never interpret a successful sample replay as a model accuracy measurement.

**18 December 2026 · gemini-3.1-flash-lite** — The resumed development run matched 18/18 record-type sets, 18/18 clarification and hold decisions and 13/13 selected field values. Two validation issues were fixed during development (multiline receipt evidence and missing plot lookup). Those cases were retried, and two rate-limit interruptions required resuming. This small development set includes one synthetic English recording, one generated receipt, Urdu script and Roman Urdu text. It does not measure real Urdu speech or noisy phone photos.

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

CI uses Chromium with a simulated microphone and an isolated in-memory PostgreSQL database. Install Chromium locally with `npx playwright install chromium` on non-Windows systems. Windows development uses Edge. Live model evaluation stays manual because it sends sample data to the provider and consumes API quota.

## Current boundaries

Local prototype only. One shared demo staff password. Use separate browser profiles for sender and staff. The server checks proposal identity, evidence, route, version and plot against the pending draft. Only the approval endpoint writes a filing. Pending messages and replies live only in the single API process and disappear on restart. Staff edits and sender tokens live in their browser tabs and reset on refresh. Staff endpoints require a session. Per-user identity, audit history and production login hardening remain in Phase 4. The ledger contains demo descriptions, not verified payment transactions. Live channel integration and deployment remain outside this milestone.
