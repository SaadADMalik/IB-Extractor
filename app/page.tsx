"use client";
import { Evidence } from "./media";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Sun,
  Landmark,
  FileCheck2,
  Inbox,
} from "lucide-react";
import {
  departments,
  Issue,
  Sheet,
  RecordRow,
  kinds,
  fields,
  labels,
  Kind,
  title,
  Field,
} from "../shared";
async function api(path: string, body?: unknown) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-review": "confirm",
          },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const json = await r.json();
  if (r.status === 403 && path === "inbox") throw Error("login");
  if (!r.ok) throw Error(json.message || "Please retry.");
  return json;
}
const ready = (i: Issue) => !i.blocked && !i.question;
export default function Page() {
  const [raw, set] = useState<Sheet[]>([]),
    [records, save] = useState<RecordRow[]>([]);
  const [focus, open] = useState(""),
    [filter, choose] = useState("All departments"),
    [archive, show] = useState(false);
  const [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [date, stamp] = useState("");
  const [edits, edit] = useState<Record<string, Partial<Issue>>>({});
  const [auth, login] = useState<boolean | null>(null),
    [password, enter] = useState("");
  const [live, online] = useState(false);
  const sheets = raw.map((s) => ({
    ...s,
    issues: s.issues.map((i) => ({
      ...i,
      ...edits[i.id],
      details: { ...i.details, ...edits[i.id]?.details },
    })),
  }));
  const sheet = sheets.find((s) => s.issues.some((i) => i.id === focus));
  const active = sheet?.issues.find((i) => i.id === focus);
  const rows = sheets.flatMap((s) =>
    s.issues
      .filter(
        (i) =>
          !i.filed &&
          (filter === "All departments" || departments[i.kind] === filter),
      )
      .map((i) => ({ i, s })),
  );
  function go(id = "", history = false) {
    open(id);
    show(history);
    warn("");
    window.scrollTo(0, 0);
  }
  async function run(fn: () => Promise<void>) {
    lock(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (auth === false) return;
    stamp(
      new Date().toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "Asia/Karachi",
      }),
    );
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const [incoming, history] = await Promise.all([
          api("inbox"),
          api("records"),
        ]);
        if (!stopped) {
          set(incoming);
          save(history);
          online(true);
          login(true);
        }
      } catch (e) {
        if (!stopped) {
          online(false);
          if ((e as Error).message === "login") login(false);
        }
      }
      if (!stopped) timer = setTimeout(refresh, 1500);
    }
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [auth]);
  function change(fields: Partial<Issue>) {
    edit((old) => ({ ...old, [focus]: { ...old[focus], ...fields } }));
  }
  function revise(i: Issue) {
    void run(async () => {
      await api("revise", i);
      set(await api("inbox"));
      edit((old) => ({ ...old, [i.id]: {} }));
    });
  }
  function field(key: Field, value: string) {
    change({ details: { ...edits[focus]?.details, [key]: value } });
  }
  function file(i: Issue) {
    void run(async () => {
      await api("approve", { ...i, plot: sheet!.plot });
      set(await api("inbox"));
      const next = sheet!.issues.find((x) => x.id !== i.id && !x.filed);
      go(next?.id);
      save(await api("records"));
    });
  }
  const idx = sheet && active ? sheet.source.indexOf(active.evidence) : 0;
  const alert = error && <p role="alert">{error}</p>;
  if (auth === null) return <main>Connecting to the register…</main>;
  if (!auth)
    return (
      <main style={{ maxWidth: 480 }}>
        <small>Etihad Town · One Inbox</small>
        <h1 style={{ fontSize: 44 }}>Staff sign in</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api("login", { password });
              enter("");
              login(true);
            });
          }}
        >
          <label>
            Staff password
            <input
              required
              autoComplete="current-password"
              type="password"
              value={password}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          {alert}
          <button disabled={busy} className="primary">
            Sign in
          </button>
        </form>
      </main>
    );
  return (
    <>
      <header>
        <nav>
          <button className="brand" onClick={() => go()}>
            <span className="logo">E</span>Etihad Town
          </button>
          <span className="divider" />
          One Inbox
          <button className="history" onClick={() => go("", !archive)}>
            {archive ? <Inbox /> : <FileCheck2 />}
            {archive ? "Register" : "Filed"} <b>{records.length}</b>
          </button>
          <button
            style={{ fontSize: 13 }}
            onClick={() =>
              run(async () => {
                await api("logout", {});
                window.location.reload();
              })
            }
          >
            Sign out
          </button>
        </nav>
      </header>
      <main>
        {alert}
        {sheet && active ? (
          <>
            <button className="back" onClick={() => go()}>
              <ArrowLeft /> Daily register
            </button>
            <small>
              {sheet.mode} · {sheet.issues.length}{" "}
              {sheet.issues.length === 1 ? "issue" : "issues"}
            </small>
            <h1>{sheet.plot ? "Plot " + sheet.plot : "Enquiry"}</h1>
            {sheet.media && (
              <Evidence
                key={sheet.id}
                id={sheet.id}
                audio={sheet.media === "audio"}
              />
            )}
            <blockquote dir="auto">
              {sheet.source.slice(0, idx)}
              <mark>{active.evidence}</mark>
              {sheet.source.slice(idx + active.evidence.length)}
            </blockquote>
            {sheet.issues.map((i, n) => (
              <section key={i.id}>
                <button
                  className="issue"
                  disabled={i.filed || busy}
                  onClick={() => go(i.id)}
                >
                  <small>0{n + 1}</small>
                  {title[i.kind]}
                  <span className={!ready(i) ? "amber" : ""}>
                    {i.filed
                      ? "Filed ✓"
                      : i.blocked
                        ? "On hold"
                        : ready(i)
                          ? "Ready"
                          : "Needs answer"}
                  </span>
                </button>
                {i.id === focus && !i.filed && (
                  <article>
                    <label>
                      Department and record type
                      <select
                        className="route"
                        value={i.kind}
                        disabled={busy}
                        onChange={(e) =>
                          change({ kind: e.target.value as Kind })
                        }
                      >
                        {kinds.map((k) => (
                          <option key={k} value={k}>
                            {departments[k]} · {title[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Summary
                      <input
                        maxLength={240}
                        value={i.summary}
                        onChange={(e) => change({ summary: e.target.value })}
                      />
                    </label>
                    <div className="fields">
                      {fields[i.kind].map((key) => (
                        <label key={key}>
                          {labels[key]}
                          <input
                            maxLength={120}
                            value={i.details[key] || ""}
                            placeholder="Not supplied"
                            onChange={(e) => field(key, e.target.value)}
                          />
                        </label>
                      ))}
                      {["fee", "payment"].includes(i.kind) && i.reference && (
                        <label>
                          Payment reference from reply
                          <input
                            maxLength={64}
                            value={i.reference}
                            onChange={(e) =>
                              change({ reference: e.target.value })
                            }
                          />
                        </label>
                      )}
                    </div>
                    <div className="checks">
                      <small>Register checks</small>
                      {i.checks.length ? (
                        i.checks.map((c) => <p key={c}>{c}</p>)
                      ) : (
                        <p>No matching property details supplied.</p>
                      )}
                      {i.blocked && <p role="alert">{i.blocked}</p>}
                      {i.question && (
                        <p className="amber">Asked the sender · {i.question}</p>
                      )}
                      {["fee", "payment", "promise"].includes(i.kind) && (
                        <p>Filing this record leaves the ledger unchanged.</p>
                      )}
                    </div>
                    <div className="reviewActions">
                      <button
                        disabled={busy || !i.summary.trim()}
                        onClick={() => revise(i)}
                      >
                        Recheck draft
                      </button>
                      <button
                        className="primary"
                        disabled={
                          busy ||
                          !ready(i) ||
                          !i.summary.trim() ||
                          !!edits[i.id]?.kind ||
                          !!edits[i.id]?.details
                        }
                        onClick={() => file(i)}
                      >
                        <Check />
                        {i.kind === "fee"
                          ? "File dispute"
                          : i.kind === "light"
                            ? "File complaint"
                            : "File record"}
                      </button>
                    </div>
                    {(edits[i.id]?.kind || edits[i.id]?.details) && (
                      <p>
                        Recheck your edits to refresh the register checks and
                        sender question.
                      </p>
                    )}
                  </article>
                )}
              </section>
            ))}
          </>
        ) : (
          <>
            <small>{date}</small>
            <div className="heading">
              <h1>{archive ? "Filed records" : "Daily register"}</h1>
              <small>
                <em />
                {live ? "Live inbox" : "Connecting…"}
              </small>
            </div>
            {archive ? (
              records.length ? (
                records.map((r) => (
                  <section className="record" key={r.id}>
                    <small>
                      {departments[r.kind]} ·{" "}
                      {new Date(r.created_at).toLocaleString("en-GB")}
                    </small>
                    <h2>
                      {r.plot || "Enquiry"} · {r.summary}
                    </h2>
                    {r.reference}
                    <p>
                      {Object.entries(r.details)
                        .map(([k, v]) => labels[k as Field] + " · " + v)
                        .join(" / ")}
                    </p>
                  </section>
                ))
              ) : (
                <p>No records filed yet.</p>
              )
            ) : (
              <>
                <div className="toolbar">
                  <span>
                    {busy ? "Reading…" : rows.length + " open"} ·{" "}
                    {new Set(rows.map((r) => r.s.id)).size}{" "}
                    {new Set(rows.map((r) => r.s.id)).size === 1
                      ? "message"
                      : "messages"}
                  </span>
                  <select
                    aria-label="Department"
                    value={filter}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {[
                      "All departments",
                      ...new Set(Object.values(departments)),
                    ].map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </div>
                {[true, false].map((ok) => {
                  const group = rows.filter(({ i }) => ready(i) === ok);
                  return group.length ? (
                    <section key={String(ok)}>
                      <small className={ok ? "" : "amber"}>
                        <em />
                        {ok ? "Ready to file" : "Needs attention"}{" "}
                        <b>{group.length}</b>
                      </small>
                      {group.map(({ i, s }) => (
                        <button
                          className="row"
                          key={i.id}
                          onClick={() => go(i.id)}
                        >
                          <span className="icon">
                            {ok ? <Sun /> : <Landmark />}
                          </span>
                          <strong>{s.plot || "Enquiry"}</strong>
                          <span className="what">
                            {i.summary}
                            <small>
                              {departments[i.kind]} · {s.mode}
                              {s.media === "audio"
                                ? " · Voice"
                                : s.media
                                  ? " · Image"
                                  : ""}
                            </small>
                          </span>
                          <span className={ok ? "action" : "action amber"}>
                            {ok
                              ? "Review"
                              : i.blocked
                                ? "On hold"
                                : "Awaiting reply"}
                            <ChevronRight />
                          </span>
                        </button>
                      ))}
                    </section>
                  ) : null;
                })}
                {!rows.length && !busy && <p>No open issues in this view.</p>}
                <footer>Only approved records are saved.</footer>
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}
