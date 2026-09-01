class AsyncOperationQueue {
  constructor(delayMs = 350) {
    this.delayMs = delayMs;
    this.queue = [];
    this.processing = false;
  }

  async enqueue(fn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject, retries: 0 });
      this.processNext();
    });
  }

  async processNext() {
    if (this.processing || this.queue.length === 0) {
      return;
    }

    this.processing = true;
    const item = this.queue.shift();

    try {
      const result = await item.fn();
      item.resolve(result);
    } catch (err) {
      if (err.status === 429 || err.code === 429 || (err.message && err.message.toLowerCase().includes('rate limit'))) {
        const retryAfterSec = err.retry_after || err.rawError?.retry_after || (item.retries + 1) * 2;
        console.warn(`[Discord MCP] Rate limited. Waiting ${retryAfterSec}s before retrying (attempt ${item.retries + 1})...`);
        
        item.retries += 1;
        if (item.retries <= 3) {
          await new Promise((r) => setTimeout(r, retryAfterSec * 1000 + 500));
          this.queue.unshift(item); // Re-queue at head
        } else {
          item.reject(new Error(`Discord API rate limit exceeded after 3 retries: ${err.message}`));
        }
      } else {
        item.reject(err);
      }
    } finally {
      await new Promise((r) => setTimeout(r, this.delayMs));
      this.processing = false;
      this.processNext();
    }
  }
}

export const opQueue = new AsyncOperationQueue(350);
