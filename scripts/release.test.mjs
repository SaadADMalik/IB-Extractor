import assert from "node:assert/strict";
import test from "node:test";

const sha = "1".repeat(40);
process.env.RELEASE_SHA = sha;
const hook = "https://api.render.com/deploy/srv-dcjuend9el5s73au59ig?key=example";

test("the hook targets the requested revision and checks readiness", async t => {
  process.argv[2] = "deploy-api";
  process.env.RENDER_DEPLOY_HOOK = hook;
  const calls = t.mock.method(globalThis, "fetch", async (url, options) => {
    if (options.method === "POST") {
      assert.equal(url.searchParams.get("ref"), sha);
      return Response.json({});
    }
    return Response.json({ ok: true, commit: sha });
  });
  await import("./release.mjs?deploy");
  assert.equal(calls.mock.callCount(), 2);
});

test("the deploy hook cannot be redirected to a different host", async t => {
  process.argv[2] = "deploy-api";
  process.env.RENDER_DEPLOY_HOOK = hook.replace("api.render.com", "example.org");
  const calls = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  await assert.rejects(import("./release.mjs?invalid"), /hook failed/);
  assert.equal(calls.mock.callCount(), 0);
});

test("the smoke test detects a broken gateway even when health is green", async t => {
  process.argv[2] = "smoke";
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/health"))
      return Response.json({ ok: true, commit: sha }, { headers: { "x-frontend-commit": sha } });
    if (url.endsWith("/inbox") || url.endsWith("/send"))
      return Response.json({ message: "Forbidden" }, { status: 403 });
    return new Response("/_next/");
  });
  await assert.rejects(import("./release.mjs?gateway"), /authentication failed/);
});
