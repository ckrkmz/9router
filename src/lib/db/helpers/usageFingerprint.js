import { createHash } from "node:crypto";

// Reporting identity only; never use this value to authenticate a request.
export const fingerprint = raw => "usage:" + createHash("sha256").update(raw).digest("hex");
