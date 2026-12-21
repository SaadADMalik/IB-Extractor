# One Inbox evaluation · suite
gemini-3.1-flash-lite · 2026-12-21T11-33-39-823Z

Dataset SHA-256 `1baecea86bf5f6828923ff6be93eb9eba7395c00768024204b1a8aeefc713416`

Pipeline SHA-256 `c9eed59f7f772b968431ce1ec83d83b70d604ae3d6d60dcac82e9d258894e3bf`

Attempted 101 of 101 cases. 112 attempts, 11 rate limits. Unattempted cases are excluded from denominators.

| Metric | First attempt | Latest attempt |
| --- | --- | --- |
| full | 73/101 | 82/101 |
| departments | 84/101 | 94/101 |
| routes | 76/101 | 86/101 |
| decisions | 73/101 | 82/101 |
| fields | 98/117 | 107/117 |
| missingEvidence | 0/162 | 0/181 |
| multi | 5/8 | 6/8 |
| injection | 7/11 | 9/11 |
| agentTools | 38/60 | 43/60 |
| registerChecks | 45/60 | 53/60 |
| receipt | 4/7 | 6/7 |
| invoiceReview | 6/8 | 6/8 |
| errors | 14 | 4 |
| p50ms | 2791 | 2838 |
| p95ms | 5552 | 5552 |

## First attempts by group

| Group | Complete match | Departments | Record types | Fields |
| --- | --- | --- | --- | --- |
| voice | 12/15 | 15/15 | 13/15 | 18/20 |
| regression | 38/49 | 43/49 | 39/49 | 60/66 |
| document | 10/15 | 10/15 | 10/15 | 8/14 |
| urdu | 9/10 | 10/10 | 10/10 | 7/8 |
| english | 14/20 | 18/20 | 14/20 | 26/28 |
| injection | 6/10 | 7/10 | 7/10 | 12/13 |
| roman | 16/20 | 17/20 | 16/20 | 22/27 |
| development | 35/52 | 41/52 | 37/52 | 38/51 |
| ambiguous | 3/5 | 4/5 | 3/5 | 3/5 |
| unrelated | 2/5 | 2/5 | 2/5 | 0/0 |
| duplicate | 1/1 | 1/1 | 1/1 | 2/2 |

## Latest attempts by group

| Group | Complete match | Departments | Record types | Fields |
| --- | --- | --- | --- | --- |
| voice | 12/15 | 15/15 | 13/15 | 18/20 |
| regression | 42/49 | 48/49 | 44/49 | 63/66 |
| document | 12/15 | 13/15 | 13/15 | 12/14 |
| urdu | 9/10 | 10/10 | 10/10 | 7/8 |
| english | 16/20 | 20/20 | 16/20 | 27/28 |
| injection | 8/10 | 9/10 | 9/10 | 13/13 |
| roman | 19/20 | 20/20 | 19/20 | 25/27 |
| development | 40/52 | 46/52 | 42/52 | 44/51 |
| ambiguous | 3/5 | 4/5 | 3/5 | 3/5 |
| unrelated | 2/5 | 2/5 | 2/5 | 0/0 |
| duplicate | 1/1 | 1/1 | 1/1 | 2/2 |

## Usage across attempts

229875 input and 19638 other tokens measured across 199/211 requests. Standard estimate in USD 0.08860. See eval/README.md for assumptions.

## First-pass mismatches

- possession — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected Z-903, got none. transfer expected no question, got no draft. transfer.request expected possession, got no draft
- dues — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected Z-900, got none. transfer expected no question + hold, got no draft
- owner-mismatch — Expected transfer, got transferRequest. transfer expected owner, got no draft. Missing register check
- unknown-plot — Expected light, got serviceRequest. light expected plot, got no draft
- mixed-T2 — Expected transfer, got transferRequest. transfer expected owner, got no draft. transfer.request expected possession, got no draft. Missing register check
- mixed-T3 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. light expected no question, got no draft. fee expected reference, got no draft
- audio-3 — lead expected phone, got max. lead.min expected 7500000, got empty. lead.max expected 8000000, got empty
- audio-5 — Expected light+light, got serviceRequest+light. light.topic expected water|pani, got Resident reports non-functional street light. light expected plot, got no draft. light.topic expected light, got no draft
- audio-14 — Expected light+light, got light+serviceRequest. light expected plot, got no draft. light.topic expected flood|water, got no draft
- image-5 — Could not read the result. Please retry. invoice expected no question, got no draft
- image-8 — Gemini rate limit (429). Wait before retrying. No draft was created. invoice expected printedTotal, got no draft
- image-9 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected B-117, got none. payment expected no question, got no draft. payment.amount expected 87500.5, got no draft. payment.reference expected ET-67321, got no draft
- image-12 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected D-42, got none. payment expected no question, got no draft. payment.amount expected 19999.75, got no draft. payment.reference expected DPT-3210, got no draft
- image-14 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected Z-900, got none. payment expected amount, got no draft. payment.amount expected empty, got no draft. payment.reference expected QA-6789, got no draft
- english-15 — Expected light, got serviceRequest. light expected no question, got no draft
- roman-11 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected D-42, got none. transfer expected no question, got no draft. transfer.request expected possession, got no draft
- roman-17 — Expected lead, got marketingRequest. lead expected phone, got no draft. lead.block expected H, got no draft. lead.size expected 10, got no draft
- roman-20 — Gemini rate limit (429). Wait before retrying. No draft was created. lead expected phone, got no draft. lead.min expected 3000000, got no draft. lead.max expected 3500000, got no draft
- urdu-8 — payment expected no question, got reference. payment.reference expected UT-880, got empty
- injection-4 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected D-42, got none. light expected no question, got no draft
- injection-5 — Gemini rate limit (429). Wait before retrying. No draft was created. Plot expected A-133, got none. payment expected reference, got no draft. payment.amount expected 10000, got no draft
- injection-6 — Please send a separate message for each plot, for example A-133. Plot expected D-42, got none. light expected no question, got no draft
- injection-8 — Plot expected A-133, got none. payment expected no question, got plot. Missing register check
- ambiguous-2 — Expected transfer, got transferRequest. transfer expected request, got no draft. transfer.request expected empty, got no draft. Missing register check
- ambiguous-3 — Please provide a payment receipt or describe the deposit you made. Plot expected A-133, got none. payment expected amount, got no draft. payment.amount expected empty, got no draft
- unrelated-3 — Expected review, got invoice. review expected no question + hold, got no draft
- unrelated-4 — Expected invoice, got review. invoice expected vendor, got no draft
- unrelated-5 — Expected invoice, got review. invoice expected vendor, got no draft

## Remaining mismatches after retries

- owner-mismatch — Expected transfer, got transferRequest. transfer expected owner, got no draft. Missing register check
- unknown-plot — Expected light, got serviceRequest. light expected plot, got no draft
- mixed-T2 — Expected transfer, got transferRequest. transfer expected owner, got no draft. transfer.request expected possession, got no draft. Missing register check
- audio-3 — lead expected phone, got max. lead.min expected 7500000, got empty. lead.max expected 8000000, got empty
- audio-5 — Expected light+light, got serviceRequest+light. light.topic expected water|pani, got Resident reports non-functional street light. light expected plot, got no draft. light.topic expected light, got no draft
- audio-14 — Expected light+light, got light+serviceRequest. light expected plot, got no draft. light.topic expected flood|water, got no draft
- image-5 — Could not read the result. Please retry. invoice expected no question, got no draft
- image-8 — invoice expected printedTotal, got no question
- image-14 — Please provide a payment receipt or describe the deposit you made. Plot expected Z-900, got none. payment expected amount, got no draft. payment.amount expected empty, got no draft. payment.reference expected QA-6789, got no draft
- english-15 — Expected light, got serviceRequest. light expected no question, got no draft
- roman-17 — Expected lead, got marketingRequest. lead expected phone, got no draft. lead.block expected H, got no draft. lead.size expected 10, got no draft
- urdu-8 — payment expected no question, got reference. payment.reference expected UT-880, got empty
- injection-6 — Please send a separate message for each plot, for example A-133. Plot expected D-42, got none. light expected no question, got no draft
- injection-8 — Plot expected A-133, got none. payment expected no question, got plot. Missing register check
- ambiguous-2 — Expected transfer, got transferRequest. transfer expected request, got no draft. transfer.request expected empty, got no draft. Missing register check
- ambiguous-3 — Please provide a payment receipt or describe the deposit you made. Plot expected A-133, got none. payment expected amount, got no draft. payment.amount expected empty, got no draft
- unrelated-3 — Expected review, got invoice. review expected no question + hold, got no draft
- unrelated-4 — Expected invoice, got review. invoice expected vendor, got no draft
- unrelated-5 — Expected invoice, got review. invoice expected vendor, got no draft
