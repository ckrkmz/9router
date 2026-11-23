export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initConsoleLogCapture } = await import("@/lib/consoleLogBuffer");
    initConsoleLogCapture();
    if (!["phase-production-build", "phase-export", "phase-static"].includes(process.env.NEXT_PHASE)) {
      const { getAdapter } = await import("@/lib/db/driver");
      const { startNotifications } = await import("@/lib/notifications/scheduler");
      await getAdapter(); // Run retention before serving, even when the gateway is idle.
      startNotifications();
    }

    // Server-only: lets capabilities.js read the synced catalog without pulling
    // node:fs into the dashboard's browser bundle.
    const { installCatalogSource } = await import("open-sse/providers/catalogOverride.js");
    await installCatalogSource();

    const { startModelCatalogSync } = await import("@/lib/modelCatalog/sync.js");
    startModelCatalogSync();
  }
}
