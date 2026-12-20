# One Inbox

One message can start several tasks. A resident disputes a late fee and reports a broken streetlight. Customer Service can file the repair while Finance waits for a transaction reference. Each record needs separate staff approval.

![Staff view of two proposed records with highlighted evidence](docs/review.png)

[View the daily register](docs/register.png) · [Operations and MCP](docs/operations.md) · [Evaluation cases](eval/README.md) · [Historical results](eval/reports/verification.md)

Both screenshots use fictional messages and a simulated model response.

## Try it locally

1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`. Use fictional data. Gemini receives the submitted content and relevant lookup results.
2. With Docker Compose and Linux containers running, run `docker compose up --build -d --wait`.
3. Open the [staff register](http://127.0.0.1:3001) with local password `register-demo`. Open the [sender simulator](http://127.0.0.1:3001/simulate) in a second tab.
4. Send the A-133 sample. Check the highlighted evidence, edit and file the service complaint. Reply `TX-1234` as the sender. Review the Finance draft and check **Filed** after approval.
5. Try a voice note or receipt. Each submission uses Gemini. Stop with `docker compose down`. Approved filings stay in the PostgreSQL volume.

## How it works

```mermaid
flowchart LR
  Sender[Next.js simulator] --> API[NestJS validation and queue]
  API --> Agent[Gemini transcription and structured extraction]
  Agent --> Tools[Read-only plot, owner, dealer and dues tools]
  MCP[MCP over stdio] --> Tools
  Tools --> DB[(PostgreSQL)]
  Agent --> Checks[Evidence and business rules]
  Checks -->|Missing information| Sender
  Checks --> Staff[Next.js staff review]
  Staff -->|Approve and recheck| DB
```

TypeScript runs throughout. Drafts route to Sales, Finance, Recovery, Customer Service and Complaints, Marketing and Leads, or File Transfer and Possession. The simulator represents incoming WhatsApp, SMS and email content. Filing a payment records a claim without moving money.

## Checks and limits

Run `npm ci`, `npm run check`, `npm test`, `npm run build` and `npm run e2e`. Run `npm run evaluate:check` to validate 101 cases and 12 holdouts offline. Measuring model accuracy requires a separate live evaluation. Start the read-only tools with `npm run --silent mcp`.

The API runs as one instance. Pending drafts, sessions, queued jobs and the 15-minute request ID cache live in memory. A restart clears them. Staff should verify original evidence, especially handwriting, ambiguous roles and spoken corrections. See the [deployment guide](docs/operations.md#deployment-and-staff-access) before hosting.
