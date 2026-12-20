// Playwright-only provider double. Never imported by the application.
import { fixture, mediaSamples } from "./fixtures";
if (
  process.env.NODE_ENV !== "test" ||
  process.env.GEMINI_API_KEY !== "isolated-test" ||
  process.env.DATA_DIR !== "memory://"
)
  throw Error("Requires the isolated Playwright server");
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith("https://generativelanguage.googleapis.com/"))
    throw Error("Unexpected test request");
  const body = JSON.parse(String(init?.body));
  const part = body.contents[0].parts[0];
  const text = part.inlineData
    ? part.inlineData.mimeType.startsWith("audio/")
      ? mediaSamples.voice.text
      : mediaSamples.receipt.text
    : body.tools
      ? "skip"
      : JSON.stringify(fixture(JSON.parse(part.text).msg));
  return Response.json({
    candidates: [{ content: { role: "model", parts: [{ text }] } }],
  });
};
void import("../server/main");
