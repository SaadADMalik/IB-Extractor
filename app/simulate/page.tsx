"use client";
import { useState, useEffect, useRef } from "react";
import { Capture, Preview, demoSelection, Selected } from "../media";
import { Send } from "lucide-react";
import { sample, examples, labels, Field } from "../../shared";
async function post(action: string, data: unknown) {
  const res = await fetch("/api/" + action, {
    signal: AbortSignal.timeout(action === "send" ? 230000 : 25000),
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  }).catch(() => {
    throw Error(
      "Connection interrupted. Your message is still here. Please retry.",
    );
  });
  const result = await res.json().catch(() => null);
  if (res.status === 413)
    throw Error(
      "Attachment too large for this host. Please choose a smaller file.",
    );
  if (!result || typeof result !== "object")
    throw Error(
      "The register service is starting or unavailable. Please retry shortly.",
    );
  if (action === "send" && res.status === 403)
    throw Error(
      "Sign in to the staff register in this browser before sending a trial message.",
    );
  if (!res.ok) throw Error(result.message || "Please retry.");
  return result;
}
type Thread = {
  question?: string;
  missing?: string;
  issue?: string;
  version?: number;
  closed?: boolean;
};
export default function Sender() {
  const [attachment, select] = useState<Selected>(),
    [recording, record] = useState(false);
  const [text, type] = useState(""),
    [token, track] = useState(""),
    [reply, answer] = useState("");
  const [state, update] = useState<Thread>({}),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    if (!token || busy || state.closed) return;
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const t = await post("thread", { token });
        if (!stopped) {
          update(t);
          warn((prev) =>
            prev === "Connection interrupted. Retrying…" ? "" : prev,
          );
        }
      } catch {
        if (!stopped) warn("Connection interrupted. Retrying…");
      }
      if (!stopped) timer = setTimeout(check, 1500);
    }
    void check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [token, busy, state.closed]);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!busy) {
      setWaiting(false);
      return;
    }
    const t = setTimeout(() => setWaiting(true), 8000);
    return () => clearTimeout(t);
  }, [busy]);
  const attempt = useRef<{
    text: string;
    attachment?: Selected;
    id: string;
  } | null>(null);
  async function send() {
    lock(true);
    warn("");
    try {
      if (token) {
        update(
          await post("reply", {
            token,
            reference: reply,
            issue: state.issue,
            version: state.version,
          }),
        );
        answer("");
      } else {
        if (
          !attempt.current ||
          attempt.current.text !== text ||
          attempt.current.attachment !== attachment
        )
          attempt.current = { text, attachment, id: crypto.randomUUID() };
        const sent = await post("send", {
          requestId: attempt.current.id,
          source: text.trim(),
          media: attachment?.media,
          demo: attachment?.demo,
        });
        attempt.current = null;
        track(sent.token);
        update(await post("thread", sent));
      }
    } catch (e) {
      warn((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <header>
        <nav>
          <span className="brand">
            <span className="logo">E</span>Etihad Town
          </span>
          <small className="history">Sender demo</small>
        </nav>
      </header>
      <main style={{ maxWidth: 620 }}>
        <small>Resident · Dealer · Staff</small>
        <h1 style={{ fontSize: 44 }}>Message the office</h1>
        {!token ? (
          <>
            <p>
              Send text, a receipt or a voice note in English, Urdu or Roman
              Urdu. Each sample uses the live property register.
            </p>
            <div className="scenarios">
              {Object.entries(examples).map(([name, value]) => (
                <button
                  key={name}
                  disabled={busy || recording}
                  aria-pressed={text === value}
                  onClick={() => {
                    select(undefined);
                    type(value);
                    warn("");
                  }}
                >
                  {value === sample ? "Use A-133 sample" : name}
                </button>
              ))}
              {(["receipt", "voice"] as const).map((key) => (
                <button
                  key={key}
                  disabled={busy || recording}
                  aria-pressed={attachment?.demo === key}
                  onClick={() => {
                    type("");
                    warn("");
                    select(demoSelection(key));
                  }}
                >
                  {key === "voice" ? "Voice sample" : "Receipt sample"}
                </button>
              ))}
            </div>
            <Capture
              value={attachment}
              set={select}
              busy={busy}
              warn={warn}
              recording={recording}
              record={record}
            />
            <textarea
              disabled={busy || !!attachment?.demo}
              aria-label="Message"
              dir="auto"
              placeholder={
                attachment?.demo
                  ? "Sample ready to send"
                  : attachment?.media?.mime.startsWith("audio/")
                    ? "Optional note. For exact spelling, type Owner: followed by the full name on its own line."
                    : attachment
                      ? "Optional note or plot number"
                      : "Salam, plot A-133…"
              }
              maxLength={3000}
              value={text}
              onChange={(e) => type(e.target.value)}
            />
            <p>
              All messages and samples go to Gemini. Use fictional data only.
            </p>
            <button
              className="primary"
              disabled={busy || recording || (!text.trim() && !attachment)}
              onClick={send}
            >
              <Send />
              {busy ? "Sending…" : "Send message"}
            </button>
            {waiting && (
              <p role="status">
                Still waiting for analysis. Keep this tab open. You don’t need
                to resend.
              </p>
            )}
          </>
        ) : (
          <>
            {attachment && (
              <Preview url={attachment.url} audio={attachment.audio} />
            )}
            {text && <blockquote dir="auto">{text}</blockquote>}
            <small>
              {state.closed ? "Conversation closed" : "Delivered to the office"}
            </small>
            {state.question && (
              <article>
                <strong>Etihad Town</strong>
                <p>{state.question}</p>
                <label>
                  {state.missing === "reference"
                    ? "Payment reference"
                    : state.missing === "plot"
                      ? "Plot number"
                      : labels[state.missing as Field]}
                  <input
                    value={reply}
                    placeholder={
                      state.missing === "reference" ? "TX-1234" : "Your answer"
                    }
                    onChange={(e) => answer(e.target.value)}
                    maxLength={64}
                  />
                </label>
                <button
                  disabled={busy || !reply.trim()}
                  className="primary"
                  onClick={send}
                >
                  Send reply
                </button>
              </article>
            )}
            {(!state.question || state.closed) && (
              <button
                className="back"
                onClick={() => {
                  track("");
                  select(undefined);
                  type("");
                  answer("");
                  update({});
                  warn("");
                }}
              >
                Start another message
              </button>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </main>
    </>
  );
}
