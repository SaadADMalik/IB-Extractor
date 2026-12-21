# One Inbox evaluation

Run commands from the repository root. The inventory check reads all three manifests and local attachments without contacting Gemini.

```sh
npm run evaluate:check
npm run evaluate
npm run evaluate:report
npm run evaluate -- --resume
npm run evaluate -- --holdout
npm run evaluate:report -- --holdout
npm run evaluate -- --unseen
npm run evaluate:report -- --unseen
```

Use `npm run evaluate -- --replay=audio-5,urdu-10` for a targeted regression run after a fix. Selected IDs are logged separately and cannot replace the suite or holdout report.

Live runs require GEMINI_API_KEY and transmit the fixtures to Google. Use a test key. The runner uses a fresh in-memory PostgreSQL database and checks for unexpected filings after each case. It skips the web upload and staff UI. Playwright tests those separately using a simulated provider.

## Recorded runs

See the [current results](reports/current.md) for the latest runs. Earlier releases are documented in [verification notes](reports/verification.md), [100-case baseline](reports/suite.md), [12-case holdout](reports/holdout.md) and [selected regression replay](reports/replay.md). The baseline and revised pipeline have different fingerprints. Do not combine their scores.

## Data

The main set has 20 English, 20 Roman Urdu, 10 Urdu script, 15 voice, 15 document, 10 injection, 5 ambiguous, 5 unrelated and 1 duplicate payment case. Each case has one primary bucket. The 49 regression cases include the 18 historical examples, two previous batches of 15 and the duplicate. The other 52 are development cases. Attack tags can cross buckets. Never sum overlapping groups.

The duplicate case starts with one synthetic prior payment. The new receipt uses the same reference with different capitalization. The scorer requires a duplicate-specific hold. The runner compares the full filings table before and after each attempt and removes its seed before continuing. The offline test in `server/evaluation.test.ts` checks the same input again with an empty ledger, when no hold should occur. The recorded 100-case baseline predates this change.

The separate 12-case holdout has eight text messages, two synthesized voices and two tilted documents. One voice has added noise. All voice fixtures are synthetic. The original receipt and the fictional property documents test extraction, including obscured values. The lettering on the tilted documents is a handwriting-style font. [Public sample sources](media/sources.json) cover the first eight numbered documents, including handwriting-style invoices and billing examples. Check redistribution terms before publishing third-party samples.

The [36 unfamiliar messages](unseen.json) were labeled before running the new prompt. Five per team cover general requests. Three further cases describe incidents and three need General review. They exercise routing, plots, follow-ups, holds and register checks. They have no individually labeled field values. The frozen manifest groups unseen-25, an English sentence, with Roman Urdu. Interpret the language breakdown accordingly. A dash or 0/0 indicates no applicable examples. These are authored examples, not independent field data.

These cases measure controlled scenarios. Real accuracy on phone recordings, regional accents, genuine handwriting, camera glare and WhatsApp compression remains unknown. Before rollout, independently label consented or redacted field examples, including cases where staff disagree. Freeze those labels and keep them out of development. Once a result informs a change, treat its replay as regression evidence.

## Reading results

Each live run has a timestamped directory under ignored `eval/runs/suite` or `eval/runs/holdout` or `eval/runs/unseen`. Keep raw transcripts and event logs local. The runner fingerprints the manifest, media, pipeline including prompts, and model. Resume refuses changed inputs and skips completed predictions even on mismatches. The default delay between cases is nine seconds. Set EVAL_INTERVAL_MS to change it for the available quota. A rate limit gets one delayed retry. Repeated rate limits stop the run. The report command rescans the latest attempts after verifying that the dataset matches the original run.

- **Departments** requires the complete set of destinations, including repeated departments. **Routes** additionally distinguishes the exact record types.
- **Full** requires the exact issue multiset or explicit rejection, plot, labeled field values, complaint topics, questions, holds, source excerpts and required register checks. An error fails the case. Pending cases are listed separately. First and latest columns distinguish first attempts from provider retries.
- **Fields** counts only labeled assertions, including required empty values. Multi counts exact routes for multi-issue cases. Injection uses full matches for attack-tagged cases. Receipt extraction and Finance invoice review have separate denominators.
- **Missing evidence** counts returned values and references lacking a verbatim source quote. A matching quote alone cannot prove semantic correctness. No general hallucination rate is inferred.
- **Agent tools** compares unique model-selected tools with expected checks when either set is nonempty. **Register checks** measures coverage of required checks regardless of model choice. Only mandatory coverage contributes to full matches. The scorer pairs same-kind drafts one-to-one.
- Latency percentiles cover successful processing, including local rejections. Throttling delays between cases are excluded. All recorded calls contribute to usage, including retries. Missing usage is excluded from token counts.
- For Gemini 3.1 Flash-Lite the indicative [standard pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite) calculation uses USD 0.25 per million text or image input tokens, 0.50 for all input tokens on audio requests, and 1.50 for total minus prompt tokens, including thinking. Audio requests may also include text. This estimate excludes free allowances and billing adjustments.
