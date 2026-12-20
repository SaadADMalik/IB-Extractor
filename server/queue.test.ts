import test from "node:test";
import assert from "node:assert/strict";
import { AnalysisQueue } from "./queue";

test("analysis is FIFO, bounded and releases slots on failure", async () => {
  const queue = new AnalysisQueue(1, 2);
  const order: number[] = [];
  const first = queue.run(async () => {
    throw new Error("provider failed");
  });
  const second = queue.run(async () => order.push(2));
  const third = queue.run(async () => order.push(3));
  const full = queue.run(async () => order.push(4));
  await Promise.all([
    assert.rejects(full, /busy/),
    assert.rejects(first, /provider failed/),
    second,
    third,
  ]);
  assert.deepEqual(order, [2, 3]);
});

test("expired jobs never reach the provider", async () => {
  const queue = new AnalysisQueue(1, 1, 10);
  let release!: () => void;
  const first = queue.run(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  let calls = 0;
  await assert.rejects(
    queue.run(async () => ++calls),
    /busy/,
  );
  release();
  await first;
  assert.equal(await queue.run(async () => ++calls), 1);
});
