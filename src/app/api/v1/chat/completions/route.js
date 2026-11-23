import { inferenceRoute } from "@/lib/observability/inferenceRoute.js";
import { handleBudgetChat } from "@/sse/handlers/budgetChat.js";
import { handleChat } from "@/sse/handlers/chat.js";
import { initTranslators } from "open-sse/translator/index.js";

let initialized = false;

/**
 * Initialize translators once
 */
async function ensureInitialized() {
  if (!initialized) {
    await initTranslators();
    initialized = true;
  }
}

/**
 * Handle CORS preflight
 */
export async function OPTIONS() {
  return new Response(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "*"
    }
  });
}

export const POST = inferenceRoute(dispatchPost);

async function dispatchPost(request) {
  const metered = await handleBudgetChat(request);
  if (metered) return metered;
  // Fallback to local handling
  await ensureInitialized();
  
  return await handleChat(request);
}

