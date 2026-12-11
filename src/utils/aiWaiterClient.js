import { getFallbackWaiterResponse } from "./aiWaiterCore.js";

export async function requestAIWaiter({ slug, branchSlug, language = "ar", messages, items, categories, signal, timeoutMs = 12000, fetchImpl = fetch }) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, timeoutMs);
  const latestText = messages.filter((message) => message.role === "user").at(-1)?.content || "";
  try {
    const response = await fetchImpl("/api/ai-waiter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ slug, branch_slug: branchSlug, language, messages: messages.filter((message) => message.id !== "welcome").slice(-12).map(({ role, content }) => ({ role, content })) }),
      signal: controller.signal,
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) throw new Error("AI_UNAVAILABLE");
    const data = await response.json();
    if (typeof data.reply !== "string" || !data.reply.trim() || !Array.isArray(data.item_ids) || !["ai", "fallback"].includes(data.mode)) throw new Error("AI_INVALID_RESPONSE");
    const availableIds = new Set(items.filter((item) => item.available === true).map((item) => String(item.id)));
    return {
      reply: data.reply.slice(0, 1200),
      item_ids: [...new Set(data.item_ids.filter((id) => availableIds.has(String(id))).map(String))].slice(0, 3),
      // Only user intent can open checkout, never the model's own decision.
      checkout: getFallbackWaiterResponse(latestText, items, categories, language).checkout,
      mode: data.mode,
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    return getFallbackWaiterResponse(latestText, items, categories, language);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
