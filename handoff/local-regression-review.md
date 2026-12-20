# One Inbox local regression review

Compared with local commit `496ebd3`. The PR is paused. This review exercises local logic with controlled model output and an isolated in-memory database. Prior live evaluation scores describe earlier builds.

## Assignment walkthrough

| Input | Observed draft or follow-up |
| --- | --- |
| A-118 booking | Sales verified availability and Rehmat Estate. Price PKR 4,400,000, token PKR 300,000 and term 36 months. |
| A-133 late fee and street light | Finance asked for a payment reference. Customer Service received a separate complaint. |
| B-117 promise | Recovery verified Zubair Ahmed and PKR 300,000 due. Promise PKR 100,000 by 25 Dec. |
| Ahmed Raza enquiry | Marketing and Leads received a 5 marla enquiry with a PKR 4,000,000 budget and contact number. |
| Block C corrected to D | The supplied transcript and an intentionally stale model prediction yielded Block D, 10 marla and PKR 7,500,000–8,000,000. The next question requested a phone number. |

The five inputs produced six drafts. The filings table remained empty. Transfer and possession are covered separately by the six-department tests.

## Regression evidence

- `server/evidence.test.ts` challenges the validator with mistaken field assignments. Examples include a transaction ID formatted like a plot, two distinct codes, phone numbers interpreted as money or references, stale amounts, corrected references, and conflicting people or blocks.
- `e2e/register.spec.ts` rechecks a draft, supplies the missing plot and sends concurrent approvals. It verifies one insert, one stored row and both audit events. The original implementation lost the recheck.
- `server/phase2.test.ts` checks all departments, the four read-only MCP tools and rejected tool arguments.

Run `npm test`, `npx tsc --noEmit --incremental false`, `npm run evaluate:check`, `npm run build` and `npm run e2e`. The inventory check validates the manifests and fixtures. Measuring model accuracy requires a separate live evaluation.

## Remaining limits

Identifier and correction recognition use language patterns. Unfamiliar wording may require staff review or an extra question. A leading plot-shaped code remains accepted shorthand. The tests do not establish accuracy on unseen real recordings or handwriting. Repeat the live evaluation, hosted PostgreSQL checks and deployment smoke test on the submission commit before release.
