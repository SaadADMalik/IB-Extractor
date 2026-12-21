import {
  Activity as Pulse,
  ChevronDown,
  Check,
  AlertTriangle,
  Database,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import type { Activity } from "../shared";

const tools: Record<string, string> = {
  lookupPlot: "Plot",
  lookupDealer: "Dealer",
  lookupOwner: "Owner",
  lookupDues: "Dues",
};
function eventLine(e: Activity) {
  if (e.type === "tool")
    return {
      Icon: Database,
      title: (tools[e.name] ?? e.name) + (e.found ? " found" : " unavailable"),
      info: e.actor === "agent" ? "Agent lookup" : "Register check",
      warning: !e.found,
    };
  if (e.type === "model") {
    const ok = e.status >= 200 && e.status < 300;
    const name = {
      plan: "Tool planning",
      extract: "Record extraction",
      image: "Image text",
      audio: "Voice transcription",
    }[e.stage];
    return {
      Icon: ok ? Sparkles : AlertTriangle,
      title: name,
      info:
        (ok ? "Gemini" : "Request failed " + (e.status || "")) +
        " · " +
        (e.ms / 1000).toFixed(1) +
        "s",
      warning: !ok,
    };
  }
  return {
    Icon: e.action === "reply" ? MessageSquare : Check,
    title: {
      intake: "Drafts checked",
      reply: "Reply processed",
      revision: "Staff changes checked",
      filed: "Record filed",
      dismissed: "Draft dismissed without filing",
    }[e.action],
    info: [
      e.count + " open",
      e.waiting ? e.waiting + " awaiting reply" : "",
      e.held ? e.held + " on hold" : "",
    ]
      .filter(Boolean)
      .join(" · "),
    warning: false,
  };
}
export function ActivityLog({ events }: { events: Activity[] }) {
  if (!events.length) return null;
  const modelCalls = events.filter((e) => e.type === "model");
  const elapsed = modelCalls.reduce((sum, e) => sum + e.ms, 0);
  const lookups = events.filter((e) => e.type === "tool");
  const initial = events.find(
    (e) => e.type === "review" && e.action === "intake",
  );
  const stats = [
    initial?.type === "review" &&
      initial.count + " " + (initial.count === 1 ? "draft" : "drafts"),
    lookups.length > 0 &&
      lookups.filter((e) => e.found).length +
        "/" +
        lookups.length +
        " lookups matched",
    modelCalls.length > 0 && (elapsed / 1000).toFixed(1) + "s model time",
  ].filter(Boolean);
  return (
    <details className="eventLog">
      <summary>
        <Pulse />
        <span className="eventHeading">
          <span>Agent activity</span>
          <span className="eventStats">{stats.join(" · ")}</span>
        </span>
        <ChevronDown />
      </summary>
      <ol>
        {events.map((e, i) => {
          const { Icon, title, info, warning } = eventLine(e);
          return (
            <li key={i} className={warning ? "amber" : ""}>
              <Icon aria-hidden="true" />
              <span>{title}</span>
              <span>{info}</span>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
