// Missing fields preserve the current policy on update; null clears it.
export function validateKeyPolicy(body) {
  const value = {};
  if (body.rpmLimit !== undefined) {
    const n = body.rpmLimit;
    if (n !== null && (!Number.isSafeInteger(n) || n < 1)) {
      return { error: "rpmLimit must be a positive integer or null" };
    }
    value.rpmLimit = n;
  }
  if (body.expiresAt !== undefined) {
    const s = body.expiresAt;
    if (s !== null) {
      if (typeof s !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s) ||
          !Number.isFinite(Date.parse(s)) || new Date(s).toISOString() !== s.replace(/(\d\d)Z$/, (_, sec) => s.includes(".") ? sec + "Z" : sec + ".000Z")) {
        return { error: "expiresAt must be a valid UTC timestamp or null" };
      }
    }
    value.expiresAt = s === null ? null : new Date(s).toISOString();
  }
  return { value };
}
