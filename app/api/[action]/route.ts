import { cookies } from "next/headers";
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
  const result = await fetch(
    (remote || "http://127.0.0.1:" + (process.env.API_PORT || 4100)) +
      "/" +
      action,
    {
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
  );
  if (action === "logout" && req.method === "POST") jar.delete("staff");
  if (action === "login" && result.ok) {
    const { session } = await result.json();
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
  return new Response(result.body, {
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
