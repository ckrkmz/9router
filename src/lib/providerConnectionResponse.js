import { isDeepStrictEqual } from "node:util";
import { AI_PROVIDERS } from "@/shared/constants/providers";

const secretKeys = new Set(["apikey", "cookies", "opendesigncontrolkey", "secretaccesskey"]);
const secretKeySuffix = /(?:secret|token|password|cookie|private_?key)$/i;

function isPlainObject(value) {
  if (!value || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function sanitizeProviderSpecificData(value) {
  if (Array.isArray(value)) return value.map(sanitizeProviderSpecificData);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !secretKeys.has(key.toLowerCase()) && !secretKeySuffix.test(key))
    .map(([key, field]) => [key, sanitizeProviderSpecificData(field)]));
}

export function mergeProviderSpecificData(stored, incoming) {
  const previous = isPlainObject(stored) ? stored : {};
  return {
    ...previous,
    ...Object.fromEntries(Object.entries(incoming || {}).map(([key, value]) => {
      const oldValue = Object.hasOwn(previous, key) ? previous[key] : undefined;
      if (isPlainObject(value) && isPlainObject(oldValue)) {
        return [key, mergeProviderSpecificData(oldValue, value)];
      }
      // An unchanged array may have redacted fields. A changed array replaces
      // the old one; stored credentials must not move to a different entry.
      if (Array.isArray(value) && Array.isArray(oldValue) &&
          isDeepStrictEqual(value, sanitizeProviderSpecificData(oldValue))) {
        return [key, oldValue];
      }
      return [key, value];
    })),
  };
}

export function usesAwsCredentialForm(provider) {
  return AI_PROVIDERS[provider]?.credentialForm === "aws";
}

export function toProviderConnectionResponse(connection) {
  const { apiKey, accessToken, refreshToken, idToken, ...safe } = connection;

  if (!connection.providerSpecificData) {
    return safe;
  }

  return { ...safe, providerSpecificData: sanitizeProviderSpecificData(connection.providerSpecificData) };
}
