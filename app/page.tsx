"use client";
import { ActivityLog } from "./activity";
import { Evidence } from "./media";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Search,
  MessageSquare,
  Mic,
  Image as Photo,
  SlidersHorizontal,
  FileCheck2,
  Inbox,
} from "lucide-react";
import {
  departments,
  isRequest,
  Issue,
  Sheet,
  RecordRow,
  kinds,
  fields,
  financialSummary,
  usesReference,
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
          signal: AbortSignal.timeout(path === "login" ? 95000 : 25000),
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-review": "confirm",
          },
          body: JSON.stringify(body),
        }
      : { cache: "no-store", signal: AbortSignal.timeout(25000) },
  ).catch(() => {
    throw Error(
      "Connection interrupted. Check the register before retrying. Unsaved edits remain in this tab.",
    );
  });
  const json = await r.json().catch(() => {
    throw Error(
      "Could not read the response. Check the register before retrying.",
    );
  });
  if (r.status === 403 && (path === "inbox" || path === "records"))
    throw Error("login");
  if (!r.ok) throw Error(json.message || "Please retry.");
  return json;
}
const ready = (i: Issue) => !i.blocked && !i.question;
function displaySummary(summary: string) {
  return summary.replace(
    /\bPKR (\d{4,})(?![\d,])/g,
    (_, digits: string) =>
      "PKR " + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","),
  );
}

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
  const [versions, remember] = useState<Record<string, number>>({});
  const [slow, setSlow] = useState(false);
  const [live, online] = useState(false);
  const [query, search] = useState(""),
    [status, selectStatus] = useState("All"),
    [quote, highlight] = useState("");
  const matches = (...parts: unknown[]) =>
    parts.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const historyRows = records.filter((r) =>
    matches(
      r.plot,
      r.summary,
      r.reference,
      departments[r.kind],
      ...Object.values(r.details),
    ),
  );
  const sheets = raw.map((s) => ({
    ...s,
    issues: s.issues.map((i) => {
      const changes = edits[i.id];
      const kind = changes?.kind ?? i.kind;
      const details = { ...i.details, ...changes?.details };
      const summary =
        financialSummary(kind, details) ??
        changes?.summary ??
        (kind === i.kind ? i.summary : title[kind]);
      return { ...i, ...changes, kind, details, summary };
    }),
  }));
  const sheet = sheets.find((s) => s.issues.some((i) => i.id === focus));
  const active = sheet?.issues.find((i) => i.id === focus);
  const visible = sheets.flatMap((s) =>
    s.issues
      .filter(
        (i) =>
          !i.filed &&
          matches(
            s.plot,
            s.source,
            i.summary,
            i.reference,
            departments[i.kind],
            ...Object.values(i.details),
          ) &&
          (filter === "All departments" || departments[i.kind] === filter),
      )
      .map((i) => ({ i, s })),
  );
  const queueStatus = (i: Issue) =>
    i.blocked ? "On hold" : i.question ? "Waiting" : "Ready";
  const rows = visible.filter(
    ({ i }) => status === "All" || queueStatus(i) === status,
  );
  const searchBox = (
    <div className="find">
      <Search aria-hidden="true" />
      <input
        aria-label="Search register"
        type="search"
        placeholder="Search plot, name or reference"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
    </div>
  );
  function go(id = "", history = false) {
    highlight("");
    if (history !== archive) search("");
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
    if (auth === false || busy) return;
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
    const patience = setTimeout(() => {
      if (!stopped && auth === null) setSlow(true);
    }, 2500);
    let failures = 0;
    async function refresh() {
      try {
        const incoming = await api("inbox");
        if (stopped) return;
        const history = await api("records");
        if (!Array.isArray(incoming) || !Array.isArray(history))
          throw Error("Invalid register response");
        failures = 0;
        if (!stopped) {
          set(incoming);
          save(history);
          online(true);
          login(true);
        }
      } catch (e) {
        if (!stopped) {
          failures++;
          setSlow(true);
          online(false);
          if ((e as Error).message === "login") {
            setSlow(false);
            login(false);
            return;
          }
        }
      }
      if (!stopped)
        timer = setTimeout(
          refresh,
          failures ? Math.min(10000, 2000 * failures) : 1500,
        );
    }
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(patience);
    };
  }, [auth, busy]);
  function change(fields: Partial<Issue>) {
    if (active)
      remember((prev) =>
        prev[focus] === undefined ? { ...prev, [focus]: active.version } : prev,
      );
    edit((old) => ({ ...old, [focus]: { ...old[focus], ...fields } }));
  }
  function revise(i: Issue) {
    void run(async () => {
      await api("revise", i);
      set(await api("inbox"));
      discard(i.id);
    });
  }
  function discard(id: string) {
    edit((old) => ({ ...old, [id]: {} }));
    remember((old) => {
      const next = { ...old };
      delete next[id];
      return next;
    });
    highlight("");
  }
  function field(key: Field, value: string) {
    change({ details: { ...edits[focus]?.details, [key]: value } });
  }
  function dismiss(i: Issue) {
    if (
      !window.confirm(
        "Dismiss this draft without filing it? Other issues stay open. This cannot be undone.",
      )
    )
      return;
    void run(async () => {
      await api("dismiss", { id: i.id, version: i.version });
      discard(i.id);
      set(await api("inbox"));
      go(sheet?.issues.find((x) => x.id !== i.id && !x.filed)?.id);
    });
  }
  function file(i: Issue) {
    void run(async () => {
      await api("approve", { ...i, plot: sheet!.plot });
      discard(i.id);
      set(await api("inbox"));
      const next = sheet!.issues.find((x) => x.id !== i.id && !x.filed);
      go(next?.id);
      save(await api("records"));
    });
  }
  const edited = !!active && !!Object.keys(edits[active.id] ?? {}).length;
  const stale =
    active &&
    edited &&
    versions[active.id] !== undefined &&
    versions[active.id] !== active.version;
  const excerpt =
    quote && sheet?.source.includes(quote) ? quote : active?.evidence || "";
  const idx = sheet?.source.indexOf(excerpt) ?? 0;
  const evidenceFor = (key: Field | "reference") => {
    const src = active?.sources?.[key];
    highlight(src?.origin === "Message" ? src.quote : "");
  };
  const alert = error && <p role="alert">{error}</p>;
  if (auth === null && !slow) return <main>Connecting to the register…</main>;
  if (!auth)
    return (
      <main style={{ maxWidth: 480 }}>
        <small>Etihad Town · One Inbox</small>
        <h1 style={{ fontSize: 44 }}>Staff sign in</h1>
        {auth === null && !busy && (
          <p role="status">
            Connecting to the register. The service may take a minute to start.
            You can sign in now.
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              login(false);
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
            {busy ? "Signing in…" : "Sign in"}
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
      <main className={active ? "workspace" : "queue"}>
        {alert}
        {!live && (
          <p role="status" className="offline">
            Reconnecting to the register. Your edits are still in this tab.
          </p>
        )}
        {sheet && active ? (
          <>
            <button className="back" onClick={() => go()}>
              <ArrowLeft /> Daily register
            </button>
            <div className="reviewGrid">
              <aside className="sourcePane">
                <small>
                  {sheet.mode} · {sheet.issues.length}{" "}
                  {sheet.issues.length === 1 ? "issue" : "issues"}
                </small>
                <h1>
                  {sheet.plot
                    ? "Plot " + sheet.plot
                    : isRequest(active.kind)
                      ? departments[active.kind] + " request"
                      : sheet.issues[0]?.kind === "invoice"
                        ? "Invoice review"
                        : sheet.issues[0]?.kind === "review"
                          ? "General review"
                          : "Enquiry"}
                </h1>
                {sheet.plotOrigin === "Reply" && (
                  <small>Plot supplied by sender reply</small>
                )}
                <div className="sourceCard">
                  <small>
                    {sheet.media ? "Original submission" : "Original message"}
                  </small>
                  {sheet.media && (
                    <Evidence
                      key={sheet.id}
                      id={sheet.id}
                      audio={sheet.media === "audio"}
                    />
                  )}
                  <blockquote dir="auto">
                    {sheet.source.slice(0, idx)}
                    <mark>{excerpt}</mark>
                    {sheet.source.slice(idx + excerpt.length)}
                  </blockquote>
                  {quote && (
                    <button className="restore" onClick={() => highlight("")}>
                      Show issue excerpt
                    </button>
                  )}
                </div>
                <div className="verification">
                  <small>Register checks</small>
                  {(edits[focus]?.kind ||
                    edits[focus]?.details ||
                    edits[focus]?.reference !== undefined) && (
                    <p>
                      Showing the last checked values. Recheck your edits to
                      update these results.
                    </p>
                  )}
                  {active.checks.length ? (
                    active.checks.map((c) => (
                      <p key={c}>
                        <span aria-hidden="true">·</span>
                        {c}
                      </p>
                    ))
                  ) : (
                    <p>No register checks available.</p>
                  )}
                  {[
                    "fee",
                    "payment",
                    "promise",
                    "financeRequest",
                    "recoveryRequest",
                  ].includes(active.kind) && (
                    <p className="notice">
                      Reported by sender. Filing leaves the ledger unchanged.
                    </p>
                  )}
                </div>
                <ActivityLog key={sheet.id} events={sheet.activity ?? []} />
              </aside>
              <div className="draftPane">
                <small>
                  Staff review · {sheet.issues.filter((i) => !i.filed).length}{" "}
                  open
                </small>
                {sheet.issues.map((i, n) => (
                  <section key={i.id}>
                    <button
                      aria-expanded={i.id === focus}
                      className="issue"
                      disabled={i.filed || busy}
                      onClick={() => go(i.id)}
                    >
                      <small>0{n + 1}</small>
                      {isRequest(i.kind)
                        ? departments[i.kind] + " request"
                        : title[i.kind]}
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
                        {(i.question || i.blocked) && (
                          <div className="attention" aria-live="polite">
                            {i.blocked && <p role="alert">{i.blocked}</p>}
                            {i.question && (
                              <p>
                                {sheet.issues.find(
                                  (other) => other.question && !other.filed,
                                )?.id === i.id
                                  ? "Asked the sender"
                                  : "Next question"}{" "}
                                · {i.question}
                              </p>
                            )}
                          </div>
                        )}
                        {isRequest(i.kind) && (
                          <p className="notice">
                            Filing logs this request only. For a booking,
                            deposit, payment promise, transfer or possession,
                            choose the specific record type and recheck its
                            requirements.
                          </p>
                        )}
                        <label>
                          Department and record type
                          <select
                            className="route"
                            value={i.kind}
                            disabled={busy}
                            onChange={(e) =>
                              change({
                                kind: e.target.value as Kind,
                                summary: undefined,
                              })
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
                          <textarea
                            className="draftSummary"
                            readOnly={
                              financialSummary(i.kind, i.details) !== undefined
                            }
                            rows={3}
                            maxLength={240}
                            value={i.summary}
                            onChange={(e) =>
                              change({ summary: e.target.value })
                            }
                          />
                        </label>
                        {financialSummary(i.kind, i.details) !== undefined && (
                          <small>
                            Summary updates automatically when you edit the
                            fields below.
                          </small>
                        )}
                        <div className="fields">
                          {fields[i.kind].map((key) => (
                            <label key={key}>
                              {labels[key]}
                              <input
                                maxLength={120}
                                onFocus={() => evidenceFor(key)}
                                className={
                                  i.missing === key ? "needsValue" : ""
                                }
                                value={i.details[key] || ""}
                                placeholder="Not supplied"
                                onChange={(e) => field(key, e.target.value)}
                              />
                            </label>
                          ))}
                          {usesReference(i.kind) && (
                            <label>
                              {i.sources?.reference?.origin === "Reply"
                                ? "Payment reference from reply"
                                : "Reported payment reference"}
                              <input
                                maxLength={64}
                                onFocus={() => evidenceFor("reference")}
                                placeholder="Not supplied"
                                className={
                                  i.missing === "reference" ? "needsValue" : ""
                                }
                                value={i.reference}
                                onChange={(e) =>
                                  change({ reference: e.target.value })
                                }
                              />
                            </label>
                          )}
                        </div>
                        {i.sources && (
                          <details className="checks">
                            <summary>Field evidence</summary>
                            {[...fields[i.kind], "reference" as const].map(
                              (key) => {
                                const entry = i.sources?.[key];
                                if (!entry) return null;
                                const changed =
                                  key === "reference"
                                    ? edits[i.id]?.reference !== undefined
                                    : edits[i.id]?.details?.[key] !== undefined;
                                return (
                                  <p key={key}>
                                    <strong>
                                      {key === "reference"
                                        ? "Reference"
                                        : labels[key]}
                                    </strong>{" "}
                                    ·{" "}
                                    {changed
                                      ? "Edited, recheck required"
                                      : entry.origin + " · " + entry.quote}
                                  </p>
                                );
                              },
                            )}
                          </details>
                        )}
                        {stale && (
                          <p className="attention" role="status">
                            This draft changed while you were editing. Compare
                            your edits with the updated fields before
                            continuing.
                          </p>
                        )}
                        {edited && (
                          <button
                            className="discard"
                            onClick={() => discard(i.id)}
                            disabled={busy}
                          >
                            Discard edits
                          </button>
                        )}
                        {!edited && (
                          <button
                            className="discard"
                            disabled={busy || !live}
                            onClick={() => dismiss(i)}
                          >
                            Dismiss without filing
                          </button>
                        )}
                        <div className="reviewActions">
                          <button
                            disabled={busy || !live || !i.summary.trim()}
                            onClick={() => revise(i)}
                          >
                            Recheck draft
                          </button>
                          <button
                            className="primary"
                            disabled={
                              busy ||
                              !live ||
                              !ready(i) ||
                              stale ||
                              !i.summary.trim() ||
                              !!edits[i.id]?.kind ||
                              edits[i.id]?.reference !== undefined ||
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
                        {(edits[i.id]?.kind ||
                          edits[i.id]?.reference !== undefined ||
                          edits[i.id]?.details) && (
                          <p>
                            Recheck your edits to refresh the register checks
                            and sender question.
                          </p>
                        )}
                      </article>
                    )}
                  </section>
                ))}
              </div>
            </div>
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
            {archive && searchBox}
            {archive ? (
              historyRows.length ? (
                historyRows.map((r) => (
                  <section className="record" key={r.id}>
                    <small>
                      {departments[r.kind]} ·{" "}
                      {new Date(r.created_at).toLocaleString("en-GB")} ·{" "}
                      {r.reviewer || "Legacy filing"}
                    </small>
                    <h2>
                      {r.plot ||
                        (isRequest(r.kind)
                          ? "Request"
                          : r.kind === "invoice"
                            ? "Invoice"
                            : "Enquiry")}{" "}
                      · {displaySummary(r.summary)}
                    </h2>
                    {r.reference}
                    {!!r.audit?.length && (
                      <details>
                        <summary>Review history</summary>
                        {r.audit.map((a, j) => (
                          <p key={j}>
                            {a.reviewer} · {a.action} version {a.version} ·{" "}
                            {new Date(a.at).toLocaleString("en-GB")}
                          </p>
                        ))}
                      </details>
                    )}
                    <p>
                      {Object.entries(r.details)
                        .map(([k, v]) => labels[k as Field] + " · " + v)
                        .join(" / ")}
                    </p>
                  </section>
                ))
              ) : (
                <p>
                  {query
                    ? "No filed records match your search."
                    : "No records filed yet."}
                </p>
              )
            ) : (
              <>
                <div className="toolbar">
                  {searchBox}
                  <div className="dept">
                    <SlidersHorizontal aria-hidden="true" />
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
                </div>
                <div
                  className="queueTabs"
                  role="group"
                  aria-label="Filter by status"
                >
                  {["All", "Ready", "Waiting", "On hold"].map((t) => (
                    <button
                      key={t}
                      aria-pressed={status === t}
                      onClick={() => selectStatus(t)}
                    >
                      {t}{" "}
                      <b>
                        {
                          visible.filter(
                            ({ i }) => t === "All" || queueStatus(i) === t,
                          ).length
                        }
                      </b>
                    </button>
                  ))}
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
                            {s.media === "image" ? (
                              <Photo />
                            ) : s.media === "audio" ? (
                              <Mic />
                            ) : (
                              <MessageSquare />
                            )}
                          </span>
                          <strong>
                            {s.plot ||
                              (isRequest(i.kind)
                                ? "Request"
                                : i.kind === "review"
                                  ? "General review"
                                  : i.kind === "invoice"
                                    ? "Invoice"
                                    : "Enquiry")}
                          </strong>
                          <span className="what">
                            {displaySummary(i.summary)}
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
                {!rows.length && !busy && (
                  <div className="empty">
                    <Inbox />
                    <h2>No open issues in this view</h2>
                    {query ||
                    status !== "All" ||
                    filter !== "All departments" ? (
                      <button
                        onClick={() => {
                          search("");
                          choose("All departments");
                          selectStatus("All");
                        }}
                      >
                        Clear filters
                      </button>
                    ) : (
                      <p>Incoming messages will appear here automatically.</p>
                    )}
                  </div>
                )}
                <footer>Only approved records are saved.</footer>
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}
