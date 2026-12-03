const MIB = 1024 ** 2;

export const MIN_LOG_RETENTION_DAYS = 1;
export const MAX_LOG_RETENTION_DAYS = 90;
export const LOG_RETENTION_INTERVAL_MS = 60_000;

export const DISK_SPACE_THRESHOLDS = {
  warn: { fraction: 0.15, bytes: 2048 * MIB },
  critical: { fraction: 0.05, bytes: 512 * MIB },
};
