# One Inbox

[Live register](https://one-inbox-review-f8cfc17.vercel.app/) · [Sender simulator](https://one-inbox-review-f8cfc17.vercel.app/simulate) · [Local setup](#quick-start--docker-compose) · [Evaluation results](eval/reports/current.md)

## What it does

One Inbox turns English, Roman Urdu and Urdu messages, voice notes and photos into editable property records. Staff compare each draft with the original evidence, correct the fields and decide what to file.

Gemini chooses record types from department responsibilities and quotes the sender for each one. The server maps types to departments, verifies evidence and financial claims, and enforces access and approval. Vendor invoices go to Finance with the printed currency preserved.

If the route is unclear, an all-department reviewer can filter the inbox by **General review**. Choose a department and record type, then **Recheck draft**. Unrouted drafts cannot be filed. When the route is clear but information is missing, the normal follow-up workflow still applies.

One message can start several tasks. When a resident disputes a late fee and reports a broken streetlight, Customer Service can file the repair while Finance waits for a payment reference.

![Staff review showing a highlighted streetlight complaint beside a separate late-fee dispute](docs/review.png)

[View the daily register](docs/register.png). Both screenshots use fictional data and simulated model responses.

## Live Demo

Use fictional data only. The hosted trial sends messages and media to Gemini. The first request after an idle period can take longer while Render starts the API.

1. Sign in to the [staff register](https://one-inbox-review-f8cfc17.vercel.app/) with the reviewer password.
2. Open the [sender simulator](https://one-inbox-review-f8cfc17.vercel.app/simulate) in another tab of the **same browser profile**. Select **Use A-133 sample** and **Send message**.
3. In the register, open the service complaint. Compare the highlighted quote with the draft. Edit the summary and file the complaint. The Finance dispute stays open.
4. In the sender tab, reply with a fictional reference such as `TX-1234`. Watch the Finance draft update, review it and check **Filed** after approval.

## Demo Credentials

| Environment | Access |
| --- | --- |
| Hosted reviewer | Use the privately supplied reviewer password for all six departments and rerouting. |
| Hosted department | Use the corresponding department password to see only that department's drafts and filings. |
| Local Docker Compose | The default staff password is `register-demo` unless overridden. |

Sign-in requires a password only. Hosted passwords are kept out of this public repository. The hosted simulator requires an active staff session to limit use of the model API.

## Video Walkthrough

[Download the 67-second walkthrough](https://github.com/SaadADMalik/IB-Extractor/raw/refs/heads/main/handoff/One-Inbox.webm) or [open the video in GitHub](handoff/One-Inbox.webm). This earlier recording shows the review flow. Follow the live demo steps above for the current sign-in and simulator behavior.

## Features

| Department | Example record | What staff can check |
| --- | --- | --- |
| Sales | Plot booking | Availability, buyer, dealer, price, token and installment terms |
| Finance | Deposit claim or late-fee dispute | Amount, payment reference and possible duplicates |
| Recovery | Promise to pay | Owner, outstanding dues, promised amount and date |
| Customer Service and Complaints | Streetlight or drainage complaint | Location, duration and separate repair tasks |
| Marketing and Leads | Plot enquiry | Contact details, preferred block, size and budget range |
| File Transfer and Possession | Transfer or possession request | Plot, ownership and dues |

When the department is clear but no specialized record fits, staff can file a general request with a source quote and optional contact and date fields. For example, a refund request goes to Finance and a gate pass request goes to Customer Service. Filing records the request only. It cannot issue a refund, amend a booking or transfer ownership. Sales, Finance, Recovery and Transfer requests need a verified plot. Marketing and Customer Service requests can be independent of a plot.

Expand **Agent activity** to see the actual model calls, tool outcomes and review decisions. The summary shows the original draft count, matched lookups and summed model request time. It excludes queue time. Activity is hidden when sibling drafts are outside the reviewer’s permissions.

Staff can search and filter the register, inspect field evidence, preview media, correct routing, recheck edits and dismiss drafts. Each issue has an independent approval decision.

## Architecture

```mermaid
flowchart TD
  Sender[Next.js sender simulator] --> Proxy[Next.js API routes]
  Staff[Next.js staff register] <--> Proxy
  Proxy <--> API[NestJS API]
  API --> Queue[Bounded analysis queue]
  Queue --> Agent[Gemini transcription and extraction]
  Agent --> Tools[Read-only registry tools]
  MCP[MCP over stdio] --> Tools
  Tools -->|Read| DB[(PostgreSQL)]
  Agent --> Checks[Schema, evidence and registry checks]
  Checks --> Drafts[In-memory drafts]
  Drafts -->|Questions and review| API
  API -->|Staff approval and final checks| DB
```

Vercel hosts Next.js. Its server routes forward requests to one NestJS service on Render. The API uses Render PostgreSQL. Local Compose runs both application processes together and stores PostgreSQL data in a separate volume.

## How the AI Agent Works

1. **Validate intake.** Check text length, attachment size, MIME type and file signature. Reject empty or clearly unsupported input before extraction.
2. **Read the source.** Transcribe voice or read image text. Preserve the original evidence. Treat sender content in the JSON `msg` field as untrusted data.
3. **Look up context.** Gemini can request up to four read-only calls in one round. The server checks arguments against the source and independently performs required registry checks.
4. **Build drafts.** Validate structured output with Zod, match quotes to the source and normalize amounts and dates. Separate independent issues.
5. **Resolve uncertainty.** Ask the sender for missing information or flag conflicts for staff. Replies update the current version of the relevant draft.
6. **File after review.** Recheck the reviewer’s permissions, draft version and business rules. Store the approved record, evidence and reviewer history in PostgreSQL.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript |
| Backend | NestJS, TypeScript, Node.js |
| AI and validation | Gemini multimodal input, function calling, structured output, Zod |
| Storage | PostgreSQL 17 in Compose, PGlite for isolated development and tests |
| Interoperability | Model Context Protocol TypeScript SDK over stdio |
| Verification | Node.js test runner, Playwright, GitHub Actions, Gitleaks |

## Quick Start — Docker Compose

Install Docker with Compose v2 and Linux containers. From the repository root, copy `.env.example` to `.env` and set `GEMINI_API_KEY`. On PowerShell use `Copy-Item .env.example .env`.

```sh
docker compose up --build -d --wait
docker compose ps
```

Open the [local register](http://127.0.0.1:3001), [sender simulator](http://127.0.0.1:3001/simulate) and [database health check](http://127.0.0.1:3001/api/health). Sample buttons populate the input. Sending a sample uses the live model.

Run `docker compose down` to stop the stack and keep approved records. See [operations](docs/operations.md) for development without Docker and named staff accounts.

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Server-only key required for live intake. |
| `GEMINI_MODEL` | Optional model override. Compose defaults to `gemini-3.1-flash-lite`. |
| `DATABASE_URL` | PostgreSQL connection string. Compose supplies its own internal URL. |
| `STAFF_PASSWORD` | Local fallback password. |
| `STAFF_ACCOUNTS` | JSON array of named accounts with `name`, `department` and `password`. Use `*` for an all-department reviewer. |
| `INBOX_PORT` | Local Compose port, default `3001`. |
| `LOCAL_DEMO` | Enables local demo defaults. Leave unset on hosted services. |
| `RENDER_TRIAL` | Enables the dedicated trial API, fictional registry data and hosted access checks. |
| `TRIAL_ORIGIN` | Server-side Render HTTPS origin configured on Vercel. |
| `TRIAL_GATE` | Shared secret for Vercel server routes and the Render API. Keep it out of browser code and Git. |

## MCP Server

Run `npm ci` and then `npm run --silent mcp` from the repository root. For an MCP client, use command `node` with arguments `["--import", "tsx", "server/mcp.ts"]` and the repository as the working directory.

| Read-only tool | Example input |
| --- | --- |
| `lookupPlot` | `{"query":"A-118"}` |
| `lookupOwner` | `{"query":"B-117"}` |
| `lookupDealer` | `{"query":"Rehmat Estate"}` |
| `lookupDues` | `{"query":"B-117"}` |

By default the server uses a separate in-memory sample database. For shared data, initialize the schema with the app and supply a read-only `DATABASE_URL`. MCP exposes no approval or write tools.

## Testing and Evaluation

After `npm ci`, run these checks in order. The browser suite uses isolated services and a simulated provider.

```sh
npm run check
npm test
npm run build
npm run e2e
npm run evaluate:check
```

The offline evaluation check validates **101 labeled cases, 12 holdouts and 36 unfamiliar messages**. It does not measure model accuracy. For a live run, configure the Gemini key and run `npm run evaluate` followed by `npm run evaluate:report`. These calls consume quota.

See the [evaluation guide](eval/README.md), [recorded results and failures](eval/reports/current.md) and [CI workflow](.github/workflows/ci.yml). Historical scores apply to the tested versions. Real handwriting and spontaneous speech need additional coverage.

### Production releases

Pull requests run checks only. On `main`, the [release workflow](.github/workflows/ci.yml) waits for those checks, deploys the API to Render, verifies PostgreSQL and the commit, then deploys Next.js to Vercel. Smoke checks cover both pages, version agreement and anonymous access restrictions without using Gemini. See [release setup and rollback](docs/release.md) for the required credentials and recovery steps.

## Security and Data Integrity

- **Prompt injection.** System instructions are separate from sender text. The server restricts tool calls, checks quoted evidence and controls approval. Staff still verify the original source.
- **Retries and races.** Matching request IDs share an analysis job. Successful IDs remain cached for 15 minutes. Writes are serialized per conversation and stale versions are rejected.
- **Duplicate prevention.** PostgreSQL enforces unique filing IDs, one booking per plot and case-insensitive payment reference uniqueness.
- **Access control.** Department permissions apply on the server. Sessions expire after eight hours and logout revokes them. Staff assigned to a shared message can see its full source and attachments.
- **Capacity.** Three analyses run concurrently. Up to nine additional jobs wait for at most 15 seconds. Expired jobs leave the queue before model execution.

## Architecture decisions

| Choice | Reason and trade-off |
| --- | --- |
| One NestJS service | Conversation state and approval share one process. This keeps Compose small and limits horizontal scaling. |
| Bounded model loop | One planning round exposes read-only tools. The server validates tool arguments and repeats required checks independently. |
| Specialized records plus general requests | The model can route unfamiliar wording without inventing a financial transaction. Unclear destinations stay in General review until a reviewer chooses a route. |
| Temporary drafts | Keeping unapproved data in memory follows the approval requirement. Restarting discards pending work. |
| PostgreSQL for approved records | Unique indexes prevent duplicate payment references and bookings across concurrent approvals. |
| One multimodal provider | Text, voice and images share a single integration and quota. Provider delays and rate limits can affect all three. |

[Agent prompts](server/prompts.ts), [conversation state](server/conversations.ts) and [approval](server/approval.ts) are separate from the [HTTP controller](server/main.ts). The shared record definitions are in [shared.ts](shared.ts).

## Limitations

- The simulator represents WhatsApp, SMS and email delivery. Direct provider integrations are outside this demo.
- Drafts, attachments, sessions and queued jobs stay in one API process. Sleep or restart can discard them. Approved filings persist in PostgreSQL.
- The free Render service can take time to wake up. The current trial database expires **19 January 2027** unless migrated or upgraded.
- A filed payment records a reported transaction. It does not credit an account. Staff must independently verify receipts, identities and ambiguous details.
- Use fictional data for the trial. Gemini receives submitted content and selected lookup results. The hosted trial and local Compose defaults are intended for evaluation.
