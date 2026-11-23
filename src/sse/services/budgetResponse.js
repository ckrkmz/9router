// Observe only the provider's final OpenAI usage frame. Never buffer an entire
// stream, estimate from text, or interpret payload fragments as billing data.
export function meteredStream(body, finish) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "", data = [], frameSize = 0, usage = null, ended = false, partial = false;
  function line(text) {
    if (text.endsWith("\r")) text = text.slice(0, -1);
    if (!text) {
      const payload = data.join("\n");
      data = []; frameSize = 0;
      if (!payload || ended) return;
      if (payload === "[DONE]") { ended = true; return; }
      try {
        const event = JSON.parse(payload);
        usage = Array.isArray(event.choices) && !event.choices.length ? event.usage : null;
      } catch { usage = null; }
    } else if (text.startsWith("data:")) {
      frameSize += text.length;
      if (frameSize > 262144) { partial = true; return; }
      data.push(text.slice(5).trimStart());
    }
  }
  return new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await reader.read();
        if (done) {
          finish(ended && !partial ? usage : null);
          controller.close(); return;
        }
        if (!partial) {
          const lines = (pending + decoder.decode(value, { stream: true })).split("\n");
          pending = lines.pop();
          for (const text of lines) { line(text); if (partial) break; }
          if (pending.length > 262144) partial = true;
        }
        controller.enqueue(value);
      } catch (e) { finish(null); controller.error(e); }
    },
    async cancel(reason) {
      try { finish(null); } finally { await reader.cancel(reason); }
    },
  });
}
