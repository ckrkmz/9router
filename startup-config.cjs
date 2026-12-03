const { isLoopbackIp } = require("./trusted-proxies.cjs");

function hasConfiguredJwtSecret(secret) {
  const value = secret?.trim().toLowerCase();
  return Boolean(value) && value !== "change-me-to-a-long-random-secret";
}

function validateDashboardStartup(host, secret) {
  const name = host?.trim().toLowerCase();
  if (name === "localhost" || isLoopbackIp(name)) return;
  if (!hasConfiguredJwtSecret(secret)) {
    throw new Error("JWT_SECRET must be set to a long, random value when the server listens on a non-loopback address.");
  }
}

module.exports = { hasConfiguredJwtSecret, validateDashboardStartup };
