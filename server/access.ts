import { ForbiddenException, HttpException } from "@nestjs/common";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { departments, type Kind } from "../shared";
const schema = z
  .array(
    z
      .object({
        name: z.string().trim().min(1).max(60),
        department: z
          .string()
          .refine(
            (v) =>
              v === "*" ||
              (v !== departments.review &&
                Object.values(departments).includes(v)),
          ),
        password: z
          .string()
          .max(200)
          .refine((v) => v.trim().length >= 16 && !v.includes("register-demo")),
      })
      .strict(),
  )
  .min(1)
  .max(100);
export function staff(env: NodeJS.ProcessEnv) {
  if (
    env.NODE_ENV === "production" &&
    env.LOCAL_DEMO !== "true" &&
    (!env.DATABASE_URL ||
      env.DATABASE_URL.includes("local-demo") ||
      !env.GEMINI_API_KEY?.trim() ||
      !env.STAFF_ACCOUNTS)
  )
    throw Error(
      "Production requires private PostgreSQL, Gemini and named staff credentials.",
    );
  if (!env.STAFF_ACCOUNTS)
    return [
      {
        name: "Demo reviewer",
        department: "*",
        password: env.STAFF_PASSWORD || "register-demo",
      },
    ];
  try {
    const users = schema.parse(JSON.parse(env.STAFF_ACCOUNTS));
    if (
      new Set(users.map((u) => u.password)).size !== users.length ||
      new Set(users.map((u) => u.name)).size !== users.length
    )
      throw Error();
    return users;
  } catch {
    throw Error(
      "Invalid STAFF_ACCOUNTS. Check departments, unique names and distinct passwords of at least 16 characters.",
    );
  }
}
const digest = (s: string) => createHash("sha256").update(s).digest();
export class Access {
  private sessions = new Map<
    string,
    { name: string; department: string; until: number }
  >();
  private limits = new Map<string, { count: number; until: number }>();
  constructor(
    private users: ReturnType<typeof staff>,
    private now = Date.now,
  ) {}
  limit(key: string, max = 30) {
    let x = this.limits.get(key);
    if (!x || this.now() >= x.until) {
      x = { until: this.now() + 60000, count: 0 };
      this.limits.set(key, x);
    }
    if (++x.count > max)
      throw new HttpException(
        "Too many requests. Try again in one minute.",
        429,
      );
  }
  login(password: unknown) {
    this.limit("login");
    const hash = digest(typeof password === "string" ? password : "");
    const u = this.users.find((u) => timingSafeEqual(digest(u.password), hash));
    if (!u) throw new ForbiddenException("Incorrect staff password.");
    const session = randomBytes(32).toString("hex");
    for (const [k, s] of this.sessions)
      if (this.now() >= s.until) this.sessions.delete(k);
    this.sessions.set(session, {
      name: u.name,
      department: u.department,
      until: this.now() + 28800000,
    });
    return { session };
  }
  logout(token: string) {
    this.sessions.delete(token);
  }
  reviewer(token: string) {
    const s = this.sessions.get(token);
    if (!s || this.now() >= s.until) {
      this.logout(token);
      throw new ForbiddenException("Please sign in again.");
    }
    return s;
  }
  allows(token: string, kind: Kind) {
    const d = this.reviewer(token).department;
    return d === "*" || d === departments[kind];
  }
  require(token: string, kind: Kind) {
    if (!this.allows(token, kind))
      throw new ForbiddenException("This draft belongs to another department.");
  }
}
