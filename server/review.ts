import { isPaymentCommitment } from "./intake";
import {
  fields,
  financialSummary,
  usesReference,
  required,
  labels,
  normalize,
  problem,
  money,
  type Field,
  type Issue,
  type Kind,
} from "../shared";
import { lookup, type Tool } from "./tools";
import { Db } from "./db";
import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
export const detailsSchema = z.record(
  z.string().max(40),
  z.string().trim().max(120),
);
export function clean(kind: Kind, raw: unknown) {
  const r = detailsSchema.safeParse(raw);
  if (!r.success) throw new BadRequestException("Invalid field values.");
  const result: Issue["details"] = {};
  for (const key of fields[kind]) {
    const value = normalize(key, r.data[key] || "");
    if (value) result[key] = value;
  }
  return result;
}
function ownerExcerpt(
  text: string,
  name: string,
  plot: string,
  possession: boolean,
) {
  const at = text.toLowerCase().indexOf(name.toLowerCase());
  if (at < 0) return;
  const before = text.slice(0, at),
    after = text.slice(at + name.length);
  if (/[\p{L}\d]$/u.test(before) || /^[\p{L}\d]/u.test(after)) return;
  const ownerLabel = /(?:\b(?:owner|malik)|مالک)\s*[:=-]?\s*$/i.test(before);
  const namedPlot =
    !before.trim() &&
    after
      .trimStart()
      .toUpperCase()
      .startsWith("OF " + plot.toUpperCase());
  const self =
    possession && /(?:\b(?:my name is|mera naam)|میرا نام)\s*$/i.test(before);
  if (ownerLabel || namedPlot || self) return text.slice(at, at + name.length);
}

export async function review(
  db: Db,
  plot: string,
  i: Issue,
  original = i.evidence,
  voiceCaption?: string,
) {
  const checks: string[] = [];
  const d = { ...i.details };
  const sources = { ...i.sources };
  const get = async (name: Tool, query = plot) => lookup(db, name, { query });
  let blocked = "",
    missing = "",
    question = "";
  function ask(key: string, q: string) {
    if (!missing) {
      missing = key;
      question = q;
    }
  }
  function block(reason: string) {
    blocked ||= reason;
  }
  if (i.kind === "review")
    return {
      ...i,
      checks,
      missing: "",
      question: "",
      blocked:
        "Choose a department and record type, then recheck the draft before approval.",
    };
  if (i.kind === "promise" && !isPaymentCommitment(i.evidence))
    block("No explicit commitment to pay was found in the original evidence.");
  if (
    !plot &&
    i.kind !== "lead" &&
    i.kind !== "invoice" &&
    !["serviceRequest", "marketingRequest"].includes(i.kind)
  )
    ask(
      "plot",
      "Which plot is this about? Please include the block, for example A-133.",
    );
  if (plot) {
    const p = await get("lookupPlot");
    if (!p)
      ask(
        "plot",
        "That plot was not found. Please check the block and plot number.",
      );
    else {
      checks.push(plot + " · " + p.marla + " marla · " + p.status);
      if (i.kind === "booking") {
        if (p.status !== "available")
          block("Plot is unavailable. Confirm an alternative with the sender.");
        if (d.size && Number(d.size) !== p.marla)
          block("Requested size does not match the plot register.");
        if (
          (
            await db.query(
              "SELECT id FROM filings WHERE plot=$1 AND kind='booking'",
              [plot],
            )
          ).length
        )
          block("A booking request has already been filed for this plot.");
      }
      if (["transfer", "promise"].includes(i.kind)) {
        const owner = await get("lookupOwner");
        // Typed spelling takes precedence over speech only when the sender
        // explicitly labels a single owner and the register independently agrees.
        if (owner && voiceCaption !== undefined && i.version <= 1) {
          const names = [
            ...voiceCaption.matchAll(
              /^[ \t]*(?:owner|مالک)[ \t]*[:=][ \t]*([^\r\n]+)$/gim,
            ),
          ];
          const typed = names.length === 1 ? names[0][1].trim() : "";
          if (typed && typed.toLowerCase() === owner.owner.toLowerCase()) {
            d.owner = typed;
            sources.owner = { origin: "Message", quote: typed };
          } else if (
            typed ||
            (d.owner && d.owner.toLowerCase() !== owner.owner.toLowerCase())
          ) {
            delete d.owner;
            delete sources.owner;
            ask(
              "owner",
              "Please type the full owner's name exactly as spelled on the ownership documents.",
            );
          }
        }
        // A register hit alone is not a sender claim. Only recover an exact
        // self-identification or explicitly named owner on initial intake.
        if (
          owner &&
          !d.owner &&
          missing !== "owner" &&
          !i.clarify?.includes("owner") &&
          i.version <= 1
        ) {
          const quote = ownerExcerpt(
            original,
            owner.owner,
            plot,
            d.request === "possession",
          );
          if (quote) {
            d.owner = quote;
            sources.owner = { origin: "Message", quote };
            if (
              d.request === "possession" &&
              d.buyer?.toLowerCase() === quote.toLowerCase()
            ) {
              delete d.buyer;
              delete sources.buyer;
            }
          }
        }
        checks.push(
          owner ? "Registered owner · " + owner.owner : "No registered owner",
        );
        if (!owner) block("No registered owner on file.");
        else if (d.owner && d.owner.toLowerCase() !== owner.owner.toLowerCase())
          ask(
            "owner",
            "Please confirm the full name on the ownership documents.",
          );
      }
      if (
        [
          "fee",
          "payment",
          "promise",
          "transfer",
          "financeRequest",
          "recoveryRequest",
          "transferRequest",
        ].includes(i.kind)
      ) {
        const dues = await get("lookupDues");
        checks.push(dues.ledger + " · PKR " + money(dues.dues_pkr) + " due");
        if (i.kind === "transfer" && dues.dues_pkr > 0)
          block(
            "Outstanding dues require clearance before transfer or possession.",
          );
        if (i.kind === "promise" && Number(d.amount) > dues.dues_pkr)
          block("Promised amount exceeds the recorded dues.");
      }
    }
  }
  if (i.kind === "booking" && d.dealer) {
    let dealer = await get("lookupDealer", d.dealer);
    if (!dealer && i.version <= 1 && sources.dealer?.origin === "Message") {
      const parts = sources.dealer.quote.split(/\s+[-–—]\s+|,\s+/);
      if (parts.length === 2 && parts.every(Boolean)) {
        const [agency, representative] = parts;
        const match = await get("lookupDealer", agency);
        if (
          match &&
          (!d.agent || d.agent.toLowerCase() === representative.toLowerCase())
        ) {
          dealer = match;
          d.dealer = agency;
          d.agent = representative;
          sources.dealer = { origin: "Message", quote: agency };
          sources.agent = { origin: "Message", quote: representative };
        }
      }
    }
    checks.push(
      dealer
        ? dealer.name +
            " · " +
            (dealer.active ? "active" : "inactive") +
            " · " +
            dealer.representative
        : "No matching dealer",
    );
    if (!dealer)
      ask("dealer", "Please confirm the registered dealer agency name.");
    else if (!dealer.active) block("Dealer registration is inactive.");
    else if (
      d.agent &&
      d.agent.toLowerCase() !== dealer.representative.toLowerCase()
    )
      ask("agent", "Please confirm the dealer representative’s name.");
  }
  for (const key of fields[i.kind]) {
    if (d[key] && problem(key, d[key]!)) ask(key, problem(key, d[key]!));
  }
  for (const key of i.clarify ?? []) {
    if (fields[i.kind].includes(key) && !d[key])
      ask(key, "Please confirm the " + labels[key].toLowerCase() + ".");
  }
  for (const key of required[i.kind])
    if (!d[key])
      ask(key, "Please share the " + labels[key].toLowerCase() + ".");
  if (d.request === "transfer" && !d.buyer)
    ask("buyer", "Who is the new owner?");
  if (usesReference(i.kind)) {
    if (!i.reference || problem("reference", i.reference))
      ask("reference", "Is payment ka reference number share kar dein?");
    else if (
      i.kind === "payment" &&
      (
        await db.query(
          "SELECT id FROM filings WHERE kind='payment' AND lower(reference)=lower($1)",
          [i.reference],
        )
      ).length
    )
      block("Payment reference already filed.");
  }
  if (d.price && d.token) {
    if (Number(d.token) > Number(d.price)) block("Token exceeds the price.");
    else
      checks.push(
        "Reported balance · PKR " +
          money(String(Number(d.price) - Number(d.token))),
      );
  }
  if (d.min && d.max && Number(d.min) > Number(d.max))
    block("Budget minimum exceeds maximum.");
  return {
    ...i,
    details: d,
    sources,
    summary: financialSummary(i.kind, d) ?? i.summary,
    checks,
    blocked,
    missing,
    question,
  };
}
