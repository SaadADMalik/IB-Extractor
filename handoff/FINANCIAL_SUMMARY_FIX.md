# Financial summary correction

## Plan and implementation

1. Reproduce the mismatch using [the original regression](payment-summary.test.cjs). The initial run still returned 32500 after staff entered 19765.
2. Derive deposit, repayment promise, booking and enquiry summaries from normalized fields. The browser previews the same calculation used in extraction and review. A missing or invalid amount does not carry forward a previous value. Staff can edit the underlying fields, while complaints, disputes and transfers retain editable summaries.
3. On recheck accept a previously generated summary accompanying changed fields, then replace it with the current calculation. Reject unrelated financial text. On approval recalculate server-side, reject any mismatch and persist the reviewed result.
4. Verify each correction path and repeat the original PostgreSQL scenario. Keep historical filings untouched.

## Verification

- Original standalone regression passed after the fix. The new permanent suite includes the same scenario.
- TypeScript, production build, 40 backend tests and 12 Playwright tests passed. Browser tests cover editing a booking price, changing both lead budget limits, rechecking a promise after network failure, previewing a corrected receipt, clearing an amount, receiving a replacement from the sender and refusing a stale approval.
- A separate PostgreSQL 17 database and the test provider exercised the real NestJS approval endpoint. The initial receipt was rechecked to 32500 and then 19765. Approval with the previous text returned HTTP 400 with zero filings. Correct approval stored one record with amount 19765 and summary “Reported deposit · verify PKR 19765”. A-133 dues remained 50000.
- The fix adds no provider requests. Live Gemini accuracy was not rerun. The earlier quota interruption, public deployment and repository handoff remain separate release checks.

Run `node --import tsx --test handoff/payment-summary.test.cjs`, `npm run check`, `npm test`, `npm run build` and `npm run e2e` to repeat the automated checks.
