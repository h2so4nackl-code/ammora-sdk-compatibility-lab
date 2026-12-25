/** Replay test harness: fail any attempted Fetch API network read. */
globalThis.fetch=async()=>{throw new Error("Offline replay network access forbidden");};
