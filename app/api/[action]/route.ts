import { cookies } from "next/headers";
async function proxy(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  if (
    ![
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
    ].includes(action)
  )
    return new Response(null, { status: 404 });
  if (
    req.method === "POST" &&
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 415 });
  if (Number(req.headers.get("content-length")) > 7 * 1024 * 1024)
    return Response.json(
      { message: "Choose an attachment under 5 MB." },
      { status: 413 },
    );
  const jar = await cookies();
  if (action === "logout" && req.method === "POST") {
    jar.delete("staff");
    return Response.json({ ok: true });
  }
  const result = await fetch(
    "http://127.0.0.1:" + (process.env.API_PORT || 4100) + "/" + action,
    {
      method: req.method,
      headers: {
        "x-session": jar.get("staff")?.value || "",
        "content-type": "application/json",
        "x-review": req.headers.get("x-review") || "",
      },
      body: req.method === "POST" ? await req.text() : undefined,
      cache: "no-store",
    },
  );
  if (action === "login" && result.ok) {
    const { session } = await result.json();
    jar.set("staff", session, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: 28800,
      secure: new URL(req.url).protocol === "https:",
    });
    return Response.json({ ok: true });
  }
  return new Response(result.body, {
    status: result.status,
    headers: { "content-type": "application/json" },
  });
}
export { proxy as GET, proxy as POST };
