const { BlockList, isIP } = require("node:net");

function normalizeIp(value) {
  const ip = typeof value === "string" ? value.trim() : "";
  const family = isIP(ip);
  if (family === 4) return ip;
  if (family !== 6 || ip.includes("%")) return null;
  const canonical = new URL(`http://[${ip}]`).hostname.slice(1, -1);
  const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

function isLoopbackIp(value) {
  const ip = normalizeIp(value);
  return ip === "::1" || Boolean(ip?.startsWith("127."));
}

function parseTrustedProxies(value = "") {
  const lists = { 4: new BlockList(), 6: new BlockList() };
  const invalid = [];
  for (const entry of value.split(",").map(s => s.trim()).filter(Boolean)) {
    const [ip, prefix, ...rest] = entry.split("/");
    const family = isIP(ip);
    const bits = family === 4 ? 32 : 128;
    if (!family || ip.includes("%") || rest.length ||
        (prefix !== undefined && (!/^\d{1,3}$/.test(prefix) || Number(prefix) > bits))) {
      invalid.push(entry);
      continue;
    }
    const size = prefix === undefined ? bits : Number(prefix);
    const normalized = normalizeIp(ip);
    if (family === 6 && isIP(normalized) === 4 && size >= 96) {
      // A mapped IPv4 address or subnet names IPv4 peers, too.
      lists[4].addSubnet(normalized, size - 96, "ipv4");
    } else {
      lists[family].addSubnet(ip, size, `ipv${family}`);
    }
  }
  return {
    invalid,
    isTrusted(value) {
      const ip = normalizeIp(value);
      if (!ip) return false;
      const family = isIP(ip);
      // BlockList implicitly matches IPv4 against broad IPv6 ranges; keep
      // families separate so, e.g., ::/0 does not also trust IPv4 peers.
      return isLoopbackIp(ip) || lists[family].check(ip, `ipv${family}`);
    },
  };
}

function resolveClientIp(socketIp, forwardedFor, trusted, { realIp, hasForwarding = false } = {}) {
  const peer = normalizeIp(socketIp);
  if (!peer || !trusted.isTrusted(socketIp)) return peer;
  if (forwardedFor === undefined) {
    if (realIp !== undefined) return normalizeIp(realIp);
    return hasForwarding ? null : peer;
  }
  const hops = String(forwardedFor).split(",");
  for (let i = hops.length - 1; i >= 0; i--) {
    const hop = hops[i].trim();
    const ip = normalizeIp(hop);
    if (ip && !trusted.isTrusted(hop)) return ip;
  }
  // With forwarding present, an unusable chain gives no proof of the client IP.
  return null;
}

module.exports = { isLoopbackIp, normalizeIp, parseTrustedProxies, resolveClientIp };
