import test from "node:test";
import assert from "node:assert/strict";
import { Access, staff } from "./access";
const user = {
  name: "A",
  department: "Finance",
  password: "fictional-account-123",
};
test("sessions expire independently, logout invalidates only the caller", () => {
  let now = 1;
  const access = new Access([user], () => now);
  const a = access.login(user.password).session,
    b = access.login(user.password).session;
  assert.notEqual(a, b);
  assert.equal(access.reviewer(a).name, user.name);
  access.require(a, "fee");
  assert.throws(() => access.require(a, "review"));
  assert.throws(() => access.require(a, "booking"));
  access.logout(a);
  assert.throws(() => access.reviewer(a));
  access.require(b, "payment");
  now += 28800000;
  assert.throws(() => access.reviewer(b));
});
test("throttle resets and login does not share the intake budget", () => {
  let clock = 0;
  const access = new Access([user], () => clock);
  for (let i = 0; i < 30; i++) access.limit("send");
  assert.throws(() => access.limit("send"), /Too many/);
  access.login(user.password);
  clock = 60000;
  access.limit("send");
});
test("hosted mode rejects demo defaults, unknown departments and ambiguous credentials", () => {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://db/inbox",
    GEMINI_API_KEY: "fixture",
  };
  assert.throws(() => staff(env));
  for (const users of [
    [user, user],
    [{ ...user, department: "unknown" }],
    [{ ...user, password: "register-demo" }],
  ])
    assert.throws(() =>
      staff({ ...env, STAFF_ACCOUNTS: JSON.stringify(users) }),
    );
  assert.deepEqual(staff({ ...env, STAFF_ACCOUNTS: JSON.stringify([user]) }), [
    user,
  ]);
});
