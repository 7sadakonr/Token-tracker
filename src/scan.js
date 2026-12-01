export function createScanner({ store, readers, minIntervalMs = 30000, now = Date.now }) {
  let last = null;

  return {
    scan() {
      const time = now();
      if (last && time - last.lastScan < minIntervalMs) return last;

      const errors = [];
      for (const { name, read } of readers) {
        try {
          const result = read();
          store.upsert(result.records);
          errors.push(...result.errors);
        } catch (e) {
          errors.push(`${name}: ${e.message}`);
        }
      }
      last = { lastScan: time, errors };
      return last;
    },
  };
}
