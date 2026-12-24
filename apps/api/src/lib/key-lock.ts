const locks = new Map<string, Promise<unknown>>();

/**
 * Runs work on one key at a time. ponytail: only inside one Worker isolate, because KV has no
 * transactions; two isolates can still race.
 */
export async function withKeyLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(fn);
  locks.set(key, run);
  try {
    return await run;
  } finally {
    if (locks.get(key) === run) locks.delete(key);
  }
}
