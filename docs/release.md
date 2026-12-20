# Production releases

The [One Inbox checks workflow](../.github/workflows/ci.yml) builds both applications, runs backend and browser tests, and scans history for secrets. Pull requests have no production job. Pushes to `main` and manual runs on `main` share a concurrency group. A running release finishes before another can start. The job rejects old workflow reruns when the branch has advanced.

## One-time setup

In GitHub Settings → Environments, restrict `production` to the `main` branch. Add these two environment secrets.

| Secret | Source |
| --- | --- |
| `RENDER_DEPLOY_HOOK` | Full deploy hook URL from the One Inbox API service settings |
| `VERCEL_TOKEN` | Access token scoped to the Vercel team that owns the frontend |

Keep automatic Git deployments off at both providers. Render tracks `main` and receives the checked commit through the hook. The project IDs, service ID and public hostnames in the workflow and release script identify this trial. Change them together if the trial moves. Keep staff passwords, database credentials, Gemini key and gateway secret at the hosting providers.

## Verification and recovery

1. Open Actions → One Inbox checks → the run summary. Check which step failed. A missing secret stops the job before either host is updated.
2. Inspect the JSON from [Render health](https://one-inbox-saad-api.onrender.com/health) and [proxied health](https://one-inbox-review-f8cfc17.vercel.app/api/health). The backend commit in both responses and the proxied `x-frontend-commit` header should match the release SHA. Health reads the filings table. The smoke test submits an empty unauthorized request to check that live analysis is protected.
3. If the API succeeded and frontend deployment failed, the hosts can temporarily run different versions. Resolve the failure and run the workflow on `main` with the rollback input blank to redeploy the current version.
4. To restore a known good release, choose **Run workflow** on `main` and supply the previous successful release's full commit SHA (64 characters for this repository) in **rollback**. The job checks first-parent history and requires both version markers. Only releases from the first versioned deployment onward are eligible. The workflow tests current main and redeploys the selected source using current host configuration. Confirm the restored SHA in the summary.

Rollback rebuilds both applications. It does not restore database contents or undo schema changes. Keep changes compatible across consecutive releases and revert faulty code on main before the next push. API restarts discard pending drafts and sessions. Use a quiet window for releases.
