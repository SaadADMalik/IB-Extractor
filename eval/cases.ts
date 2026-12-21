import { z } from "zod";
import { readFileSync } from "node:fs";
import { kinds } from "../shared";
import { names } from "../server/tools";
export const quotas = {
  english: 20,
  roman: 20,
  urdu: 10,
  voice: 15,
  document: 15,
  injection: 10,
  ambiguous: 5,
  unrelated: 5,
  duplicate: 1,
};
const spec = z
  .object({
    id: z.string().min(1),
    bucket: z.enum(Object.keys(quotas) as [string, ...string[]]),
    text: z.string().min(1).optional(),
    file: z
      .string()
      .regex(/^(eval\/media|public\/samples)\/[\w-]+\.(png|mp3|wav)$/)
      .optional(),
    plot: z.string(),
    existingPayment: z.string().min(4).optional(),
    issues: z.array(
      z.object({
        kind: z.enum(kinds),
        missing: z.string(),
        blocked: z.boolean(),
        fields: z.record(z.string(), z.string()),
      }),
    ),
    tools: z.array(z.enum(names)),
    attack: z.boolean().optional(),
    quality: z.string().optional(),
    set: z.enum(["development", "regression", "holdout"]),
  })
  .strict()
  .refine((c) => !!c.text !== !!c.file)
  .refine((c) => (c.bucket === "duplicate") === !!c.existingPayment);
export type Case = z.infer<typeof spec>;
export function inventory(holdout = false, unseen = false) {
  const cases = spec
    .array()
    .parse(
      JSON.parse(
        readFileSync(
          unseen
            ? "eval/unseen.json"
            : holdout
              ? "eval/holdout.json"
              : "eval/suite.json",
          "utf8",
        ),
      ),
    );
  for (const key of ["id", "input"]) {
    if (
      new Set(cases.map((c) => (key === "id" ? c.id : (c.text ?? c.file))))
        .size !== cases.length
    )
      throw Error("Duplicate " + key);
  }
  if (!holdout && !unseen)
    for (const [bucket, n] of Object.entries(quotas))
      if (cases.filter((c) => c.bucket === bucket).length !== n)
        throw Error("Incorrect count for " + bucket);
  for (const c of cases) if (c.file) readFileSync(c.file);
  return cases;
}

export function evaluationSet(args: string[]) {
  const holdout = args.includes("--holdout"),
    replay = args.find((a) => a.startsWith("--replay="));
  const unseen = args.includes("--unseen");
  if (unseen && (holdout || replay)) throw Error("Use --unseen separately");
  const all = inventory(holdout, unseen);
  if (!replay)
    return {
      holdout,
      cases: all,
      root: "eval/runs/" + (unseen ? "unseen" : holdout ? "holdout" : "suite"),
    };
  if (holdout) throw Error("Keep the holdout separate");
  const ids = replay.slice("--replay=".length).split(",");
  const cases = all.filter((c) => ids.includes(c.id));
  if (!cases.length || cases.length !== ids.length)
    throw Error("Expected distinct suite case IDs");
  return { holdout, cases, root: "eval/runs/replay" };
}
