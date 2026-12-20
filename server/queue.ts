import { HttpException } from "@nestjs/common";

// In-memory, like the pending register. Transfer a slot directly to the oldest waiter.
export class AnalysisQueue {
  private active = 0;
  private waiting: Array<() => void> = [];
  constructor(
    private readonly concurrency = 3,
    private readonly capacity = 9,
    private readonly waitMs = 15000,
  ) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.active < this.concurrency) this.active++;
    else {
      const busy = () =>
        new HttpException("Analysis busy. Please retry shortly.", 429);
      if (this.waiting.length >= this.capacity) throw busy();
      await new Promise<void>((resolve, reject) => {
        const start = () => {
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(() => {
          this.waiting.splice(this.waiting.indexOf(start), 1);
          reject(busy());
        }, this.waitMs);
        this.waiting.push(start);
      });
    }
    try {
      return await work();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active--;
    }
  }
}
