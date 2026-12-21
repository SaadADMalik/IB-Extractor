import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import {
  usesReference,
  kinds,
  type Issue,
  type Sheet,
  type Activity,
} from "../shared";
import { withActivity } from "./activity";
import { clean, review, detailsSchema } from "./review";
import { intakeText, paymentContext } from "./intake";
import type { Db } from "./db";
import type { Access } from "./access";
import type { Conversations } from "./conversations";
export function requirePaymentEvidence(sheet: Sheet, issue: Issue) {
  if (
    issue.kind === "payment" &&
    !paymentContext(intakeText(sheet.source), issue.evidence)
  )
    throw new BadRequestException(
      "A payment needs a deposit claim or receipt in the original evidence.",
    );
}

export async function approve(
  db: Db,
  access: Access,
  conversations: Conversations,
  session: string,
  body: unknown,
  confirm: string,
) {
  const parsed = z
    .object({
      id: z.string().uuid(),
      plot: z.string(),
      kind: z.enum(kinds),
      summary: z.string().trim().min(1).max(240),
      reference: z.string().trim().max(64),
      evidence: z.string(),
      details: detailsSchema,
      version: z.number(),
    })
    .safeParse(body);
  if (!parsed.success)
    throw new BadRequestException("Check the supplied fields.");
  const { id, plot, kind, summary, reference, evidence, details, version } =
    parsed.data;
  access.require(session, kind);
  const thread = conversations.find(id)?.token;
  if (confirm !== "confirm") throw new ForbiddenException();
  const replay = async () => {
    const rows = await db.query(
      "SELECT id FROM filings WHERE id=$1 AND kind=$2",
      [id, kind],
    );
    if (!rows.length)
      throw new BadRequestException(
        "Draft closed without filing. Check the register.",
      );
    return { id, inserted: false };
  };
  if (!thread) return replay();
  return conversations.mutate(thread, async () => {
    const entry = conversations.find(id);
    if (!entry || entry.issue.filed) return replay();
    const { token, sheet, issue } = entry;
    access.require(session, issue.kind);
    if (
      confirm !== "confirm" ||
      kind !== issue.kind ||
      sheet.plot !== plot ||
      issue.evidence !== evidence
    )
      throw new ForbiddenException("Review expired. Reopen the message.");
    if (issue.version !== version)
      throw new BadRequestException("New information arrived. Review again.");
    requirePaymentEvidence(sheet, issue);
    if (issue.missing)
      throw new BadRequestException(
        "Wait for the sender or recheck corrected fields.",
      );
    if (
      reference !== issue.reference ||
      !isDeepStrictEqual(clean(kind, details), issue.details)
    )
      throw new BadRequestException("Recheck changed fields before filing.");
    const events: Activity[] = [];
    const current = await withActivity(events, () =>
      review(db, plot, {
        ...issue,
        summary,
        reference,
        details: clean(kind, details),
      }),
    );
    if (current.summary !== summary)
      throw new BadRequestException(
        "The summary differs from the checked financial fields. Recheck the draft before filing.",
      );
    if (
      current.blocked ||
      current.question ||
      JSON.stringify(current.checks) !== JSON.stringify(issue.checks)
    ) {
      throw new BadRequestException(
        current.blocked ||
          current.question ||
          "Values changed. Recheck before filing.",
      );
    }
    if (issue.version !== version || issue.filed)
      throw new BadRequestException("Draft changed. Review again.");
    const rows = await db.query(
      "INSERT INTO filings(id,plot,kind,summary,reference,evidence,details,source_id,reviewer,audit) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id",
      [
        id,
        plot || null,
        kind,
        current.summary,
        usesReference(kind) ? reference : "",
        evidence,
        JSON.stringify(current.details),
        sheet.id,
        access.reviewer(session).name,
        JSON.stringify([
          ...(conversations.history.get(issue) ?? []),
          {
            action: "approved",
            reviewer: access.reviewer(session).name,
            at: new Date().toISOString(),
            version,
          },
        ]),
      ],
    );
    if (!rows.length)
      throw new BadRequestException("Already filed. Check the register.");
    Object.assign(issue, current, { filed: true });
    conversations.note(sheet, "filed", events);
    conversations.releaseClosed(token, sheet);
    return { id, inserted: true };
  });
}
