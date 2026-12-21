import { cookies } from "next/headers";
export const maxDuration = 240;
const limit = 7 * 1024 * 1024;
async function boundedBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let bytes = 0,
    body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return body + decoder.decode();
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel().catch(() => {});
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}
async function proxy(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  if (
    ![
      "health",
      "login",
      "logout",
      "records",
      "send",
      "inbox",
      "thread",
      "reply",
      "revise",
      "attachment",
      "approve",
      "dismiss",
    ].includes(action)
  )
    return new Response(null, { status: 404 });
  if (
    req.method === "POST" &&
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  if (
    req.method === "POST" &&
    req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
      "application/json"
  )
    return new Response(null, { status: 415 });
  const body =
    req.method !== "POST"
      ? undefined
      : Number(req.headers.get("content-length")) > limit
        ? null
        : await boundedBody(req);
  if (body === null)
    return Response.json(
      { message: "Choose an attachment under 5 MB." },
      { status: 413 },
    );
  const jar = await cookies();
  const remote = process.env.TRIAL_ORIGIN;
  if (
    remote &&
    (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(remote) ||
      !process.env.TRIAL_GATE)
  )
    return Response.json(
      { message: "Trial configuration unavailable." },
      { status: 503 },
    );
  // A sleeping Render instance can respond with HTML even when the route expects JSON.
  // Wait on a safe readiness check, never replay a staff mutation or upload.
  const unavailable = () =>
    Response.json(
      {
        message:
          "The register service is starting or unavailable. Please retry shortly.",
      },
      {
        status: 503,
        headers: { "cache-control": "no-store", "retry-after": "5" },
      },
    );
  if (remote && action === "login" && req.method === "POST") {
    const until = Date.now() + 60000;
    while (true) {
      const health = await fetch(remote + "/health", {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (health?.ok === true) break;
      if (Date.now() >= until) return unavailable();
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  const result = await fetch(
    (remote || "http://127.0.0.1:" + (process.env.API_PORT || 4100)) +
      "/" +
      action,
    {
      signal: AbortSignal.timeout(action === "send" ? 220000 : 20000),
      redirect: "error",
      method: req.method,
      headers: {
        ...(remote ? { "x-trial-gate": process.env.TRIAL_GATE! } : {}),
        "x-session": jar.get("staff")?.value || "",
        "content-type": "application/json",
        "x-review": req.headers.get("x-review") || "",
      },
      body,
      cache: "no-store",
    },
  ).catch(() => null);
  if (!result) return unavailable();
  const data = await result.json().catch(() => null);
  if (!data || typeof data !== "object") return unavailable();
  if (action === "logout" && req.method === "POST") jar.delete("staff");
  if (action === "login" && result.ok) {
    const { session } = data;
    if (typeof session !== "string" || !session) return unavailable();
    jar.set("staff", session, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: 28800,
      secure:
        (process.env.NODE_ENV === "production" &&
          process.env.LOCAL_DEMO !== "true") ||
        new URL(req.url).protocol === "https:",
    });
    return Response.json({ ok: true });
  }
  return Response.json(data, {
    status: result.status,
    headers: {
      "cache-control": "private, no-store",
      ...(action === "health" && process.env.RELEASE_SHA
        ? { "x-frontend-commit": process.env.RELEASE_SHA }
        : {}),
      "content-type": "application/json",
    },
  });
}
export { proxy as GET, proxy as POST };
