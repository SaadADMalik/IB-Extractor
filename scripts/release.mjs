import { setTimeout as sleep } from "node:timers/promises";

const api = "https://one-inbox-saad-api.onrender.com";
const web = "https://one-inbox-review-f8cfc17.vercel.app";
const sha = process.env.RELEASE_SHA;
if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(sha ?? "")) throw Error("Expected a full commit SHA");

async function request(url, options = {}) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(25000), redirect: "error" });
}

async function waitForRelease(frontend) {
  const deadline = Date.now() + (frontend ? 120000 : 600000);
  const url = frontend ? web + "/api/health" : api + "/health";
  do {
    try {
      const response = await request(url);
      const health = await response.json();
      if (response.ok && health.ok === true && health.commit === sha &&
        (!frontend || response.headers.get("x-frontend-commit") === sha)) {
        console.log(url, "ready", sha);
        return;
      }
    } catch {
      // A cold start or rolling deployment can temporarily interrupt health checks.
    }
    await sleep(10000);
  } while (Date.now() < deadline);
  throw Error("Timed out verifying " + url + " at " + sha);
}

async function deployApi() {
  try {
    const hook = new URL(process.env.RENDER_DEPLOY_HOOK);
    if (hook.origin !== "https://api.render.com" ||
        hook.pathname !== "/deploy/srv-dcjuend9el5s73au59ig" ||
        !hook.searchParams.get("key")) throw Error();
    hook.searchParams.set("ref", sha);
    const result = await request(hook, { method: "POST" });
    if (!result.ok) throw Error();
  } catch {
    throw Error("Render deploy hook failed. Check the production secret and Render events.");
  }
  await waitForRelease(false);
}

async function smoke() {
  await waitForRelease(true);
  for (const path of ["/", "/simulate"]) {
    const page = await request(web + path);
    if (!page.ok || !(await page.text()).includes("/_next/"))
      throw Error("Missing Next.js page " + path);
  }
  const direct = await request(api + "/inbox");
  const inbox = await request(web + "/api/inbox");
  const send = await request(web + "/api/send", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  });
  if (direct.status !== 403 || inbox.status !== 403 || send.status !== 403 ||
      (await inbox.json()).message !== "Please sign in again.")
    throw Error("Anonymous access checks or frontend-to-API authentication failed");
  console.log("Pages, API gateway and anonymous access checks passed.");
}

switch (process.argv[2]) {
  case "deploy-api": await deployApi(); break;
  case "check-api": await waitForRelease(false); break;
  case "smoke": await smoke(); break;
  default: throw Error("Expected deploy-api, check-api or smoke");
}
