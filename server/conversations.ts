import { BadRequestException } from "@nestjs/common";
import { createHash } from "node:crypto";
import type { Sheet, Issue, Activity, Attachment } from "../shared";
export class Conversations {
  // Serialize writes to the same in-memory conversation, including sibling drafts.
  private mutations = new Map<string, Promise<unknown>>();
  async mutate<T>(key: string, action: () => Promise<T>) {
    const previous = this.mutations.get(key);
    const task = (previous ?? Promise.resolve()).then(action, action);
    this.mutations.set(key, task);
    try {
      return await task;
    } finally {
      if (this.mutations.get(key) === task) this.mutations.delete(key);
    }
  }
  note(
    sheet: Sheet,
    action: "intake" | "reply" | "revision" | "filed" | "dismissed",
    events: Activity[] = [],
  ) {
    const open = sheet.issues.filter((i) => !i.filed);
    sheet.activity = [
      ...(sheet.activity ?? []),
      ...events,
      {
        type: "review" as const,
        action,
        count: open.length,
        waiting: open.filter((i) => i.question).length,
        held: open.filter((i) => i.blocked).length,
      },
    ].slice(-120);
  }
  readonly history = new WeakMap<Issue, object[]>();
  readonly pending = new Map<string, Sheet>();
  readonly attachments = new Map<string, Attachment>();
  private submissions = new Map<
    string,
    { digest: string; result: Promise<{ token: string }> }
  >();
  async submit(
    requestId: string | undefined,
    payload: unknown,
    run: () => Promise<{ token: string }>,
  ) {
    if (!requestId) return run();
    const digest = createHash("sha256")
      .update(JSON.stringify(payload))
      .digest("hex");
    const existing = this.submissions.get(requestId);
    if (existing) {
      if (existing.digest !== digest)
        throw new BadRequestException(
          "Use a new request ID for a different submission.",
        );
      return existing.result;
    }
    const result = run();
    this.submissions.set(requestId, { digest, result });
    try {
      const sent = await result;
      setTimeout(
        () => this.submissions.delete(requestId),
        15 * 60 * 1000,
      ).unref();
      return sent;
    } catch (error) {
      this.submissions.delete(requestId);
      throw error;
    }
  }
  find(id: string) {
    for (const [token, sheet] of this.pending) {
      const issue = sheet.issues.find((i) => i.id === id);
      if (issue) return { sheet, issue, token };
    }
  }
  releaseClosed(token: string, sheet: Sheet) {
    if (sheet.issues.every((i) => i.filed)) {
      this.pending.delete(token);
      this.attachments.delete(sheet.id);
    }
  }
}
