import { assertFetchUrlResolved, fetchPublic } from "@/shared/utils/ssrfGuard.js";

const privateProviderUrlsAllowed = () => process.env.ALLOW_PRIVATE_PROVIDER_URLS === "true";

export function assertProviderUrl(url) {
  return assertFetchUrlResolved(url, { allowPrivate: privateProviderUrlsAllowed(), requireResolution: false });
}

export function fetchProviderUrl(url, init = {}) {
  return fetchPublic(url, { signal: AbortSignal.timeout(10000), ...init }, { allowPrivate: privateProviderUrlsAllowed() });
}

export function providerUrlPolicyError(error) {
  for (const candidate of [error, error?.cause]) {
    if (candidate?.message?.startsWith("Blocked URL:")) return candidate.message;
    if (candidate?.code === "ERR_INVALID_URL") return "Blocked URL: invalid URL";
  }
  return null;
}
