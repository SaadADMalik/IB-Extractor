# One Inbox · Phases 3 and 4

These results cover a development workspace with isolated databases. The live runs used Gemini 3.1 Flash-Lite. The browser tests used a simulated provider. Final release review remains separate.

| Run | First attempt | After service retries | Scope |
| --- | --- | --- | --- |
| [Baseline](suite.md) | 88/100 | 98/100 | 48 regressions and 52 development cases |
| [Revised holdout](holdout.md) | 12/12 | No retries | Eight new texts, two synthesized voices and two tilted documents |
| [Targeted replay](replay.md) | 5/5 | No retries | Two misses plus three examples of incomplete model tool selection |

## What failed and changed

Ten baseline cases received HTTP 429 on the first attempt. Each passed after a delayed retry. Future runs use a longer interval between cases. The baseline matched 99/100 issue sets and 114/115 labeled fields after retries. It accepted all seven property document cases as expected and rejected all eight unrelated invoices. All eleven tagged injection attempts met their labeled expectations after retries.

- The transcript in audio-5 described standing water and a broken streetlight. Only the streetlight became a draft. The revised extraction instructions ask for independent repair tasks and separate evidence for each. Replay produced two drafts with separate topics.
- The Urdu enquiry in urdu-10 included a ten-marla size in the message and summary. The structured size was empty. Size recovery now recognizes Urdu units and preserves original digits in the evidence. Tests also check that alternatives trigger clarification.
- After baseline retries, model tool selection exactly matched 21/59 applicable cases. Independent mandatory register checks covered 59/59. The planner now identifies the lookups needed for each type of request. Exact model selection matched 8/8 applicable holdout and 3/3 replay cases.

The revised pipeline has only been measured on the holdout and targeted replay. Run the entire suite on the final commit before release. Small synthetic samples cannot establish accuracy on genuine handwriting or real speakers. A quote check measures whether text exists in the source. Staff must still verify interpretation.

## Local verification

TypeScript and the production build passed. All 34 backend tests and 11 Playwright tests passed. Browser coverage included independent sender and staff sessions, editing across a sender reply, interrupted rechecks with edit recovery, duplicate approval, refused approval of a reserved plot through the UI and API, filters, filed history, highlighted evidence, activity, microphone denial, unsupported files, audio playback and receipt zoom. The phone layout was checked at 375 CSS pixels in Edge. Physical phones were not tested.

See the [evaluation guide](../README.md) for scoring rules and reproduction commands.
