const MOST_KEPT = 1_000;

/** One answer per question for a while. Failures are never kept. */
export function shortMemory<T>(
  load: (key: string) => Promise<T>,
  keepForMs: number,
  now: () => number = Date.now,
): (key: string) => Promise<T> {
  const kept = new Map<string, { answer: Promise<T>; until: number }>();
  return (key) => {
    const at = now();
    const known = kept.get(key);
    if (known && known.until > at) return known.answer;
    kept.delete(key);
    // The oldest go first, because a Map remembers the order.
    for (const [oldest, { until }] of kept) {
      if (until > at && kept.size < MOST_KEPT) break;
      kept.delete(oldest);
    }
    const answer = load(key);
    const entry = { answer, until: at + keepForMs };
    kept.set(key, entry);
    answer.catch(() => {
      if (kept.get(key) === entry) kept.delete(key);
    });
    return answer;
  };
}

/** What it comes to, unless it takes longer than this. */
export async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
