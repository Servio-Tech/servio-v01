# Servio AI waiter

A read-only Saudi-Arabic menu assistant. It recommends existing available items and signals checkout intent; it does **not** add to carts, place orders, take payments, call staff, or send anything to KDS. Customers still review the existing cart and explicitly confirm through the application's existing checkout flow. This implementation does not deploy or change database schema.

## Files and exact export contract

`src/utils/aiWaiterCore.js` is browser-safe, stateless JavaScript with these named exports:

```js
isCheckoutIntent(text) // -> boolean
getCustomerItem(item) // -> item, or a shallow clone with numeric promotional price
getFallbackWaiterResponse(text, items, categories = [])
// -> { reply: string, item_ids: string[], checkout: boolean, mode: 'fallback' }
```

`isCheckoutIntent` normalizes Arabic diacritics and common letter variants and recognizes Saudi phrases such as `جهز لي`, `اطلب لي`, and `خلاص اعتمد الطلب`, plus common English checkout commands. Negated commands and questions about how to order are not checkout commands. This is deliberately a limited intent recognizer, not an order authorization.

`getCustomerItem` follows `MenuItemCard`: apply `Number(promotionPrice)` only when `promotionName` is truthy, the promotion price is finite, and it is lower than `Number(price || 0)`. The original item is never mutated. Without a qualifying promotion it returns the original object. Null/undefined inputs are passed through.

Pass only the **current** activity/branch menu to `getFallbackWaiterResponse`, not an old menu from another route. It never keeps a menu cache. Unavailable or invalid-priced items are excluded. The caller is responsible for tenant scoping of local data; the helper has no tenant lookup. Category names are joined using `category_id` and `categories[].id`.

`api/ai-waiter.js` exports the Vercel-compatible default handler and a named test factory:

```js
export default handler; // async (req, res)
createAiWaiterHandler({
  env, fetchImpl, createClientImpl, now,
  menuTimeoutMs, modelTimeoutMs, rateLimit,
} = {}) // -> async (req, res) handler
```

Production uses the defaults. Tests inject a complete fake `env` and `fetchImpl`, not real credentials. `req.body` may be a parsed object, JSON string, Buffer, or an unread Node request stream. The response interface is `setHeader`, `status(...).json(...)`, compatible with the local Vite API bridge and Vercel.

## HTTP contract

`POST /api/ai-waiter`, using `Content-Type: application/json`:

```json
{
  "slug": "example-cafe",
  "branch_slug": "main",
  "messages": [
    { "role": "user", "content": "أبغى برجر حار أقل من ٢٠ ريال" }
  ]
}
```

Both slugs are required, Latin URL-safe identifiers of 1–100 characters (letters, digits, hyphens, underscores). There must be 1–12 messages, each with exactly `role` (`user` or `assistant`) and `content` (1–2,000 characters after rejecting blank-only input). The last message must be from the user. Total content is limited to 10,000 JavaScript characters; the full request is limited to 16 KiB UTF-8. No client menu, prices, tenant IDs, system roles, or extra fields are accepted.

Successful replies, including graceful degradation, are JSON:

```json
{
  "reply": "هلا والله! من القائمة المتاحة أقترح عليك…",
  "item_ids": ["current-menu-item-id"],
  "checkout": false,
  "mode": "ai"
}
```

`mode` is `ai` or `fallback`; `reply` has at most 1,200 characters, `item_ids` has at most three string IDs. The backend validates model structure, distinct IDs, current availability, reply length, and common unsafe claims. An invalid response is replaced entirely by the deterministic fallback, not partially accepted. Model `checkout` is never authoritative: the last user message controls checkout. Checkout commands bypass generation and tell the customer to use the existing cart/checkout.

Validation errors return `{ "error": "..." }`: 400 for invalid structure, 403 for invalid/foreign Origin, 405 for non-POST (with `Allow: POST`), 413 for oversized input, 415 for an explicitly non-JSON media type, and 429 for rate limiting (with `Retry-After`). All responses set JSON content type, `Cache-Control: no-store, max-age=0`, and `X-Content-Type-Options: nosniff`.

## Server configuration

Reuse `getSupabaseConfig` in `api/supabaseConfig.js`:

| Purpose | Resolution order |
| --- | --- |
| Public Supabase URL | `SUPABASE_URL`, then `VITE_SUPABASE_URL`, then `REACT_APP_SUPABASE_URL` |
| Public key | `SUPABASE_ANON_KEY`, then `VITE_SUPABASE_KEY`, then `REACT_APP_SUPABASE_KEY` |

Use only an anonymous JWT or Supabase publishable key. `SUPABASE_SERVICE_ROLE_KEY` is never read. Known secret-key prefixes and JWTs with a role other than `anon` are refused even if accidentally placed in an anon-key variable. The anonymous client disables session persistence, refresh, and browser-session detection. No user bearer token is accepted or forwarded to Supabase.

Provider selection is deterministic:

1. If `SERVIO_AI_API_KEY` is set, use it with `SERVIO_AI_BASE_URL` (default `https://api.openai.com/v1`) and `SERVIO_AI_MODEL` (default `gpt-4o-mini`).
2. Otherwise, if `GEMINI_API_KEY` is set, reuse Google's OpenAI-compatible endpoint `https://generativelanguage.googleapis.com/v1beta/openai/`. Use the **existing `GEMINI_MODEL` value unchanged**, with `gemini-2.5-flash` only as the default when that variable is absent. The Gemini path does not overwrite its model/endpoint with unrelated `SERVIO_AI_MODEL` or `SERVIO_AI_BASE_URL` values.
3. Otherwise, use `OPENAI_API_KEY` with the Servio base/model settings and their OpenAI defaults.
4. Without any configured provider key, return a menu-backed fallback without a provider request.

All provider credentials are **server-only**. Do not use `VITE_` names for them, hardcode them, copy sandbox credentials into the project, or decrypt production secrets to configure this feature. The existing Vercel Gemini environment can be reused by name. In local Preview, keep ambient sandbox `OPENAI_API_KEY` unset unless explicitly supplied by the user; otherwise the default handler is designed to honor that alias. No test in this feature uses ambient environment keys.

The provider base URL must be HTTPS; credentials/query fragments and redirects are refused. Requests go to `chat/completions`, with Bearer authentication, JSON-object response format, temperature 0.3, and a bounded 600-token output request. Unsupported provider/model parameters or an unavailable configured model gracefully fall back rather than silently swapping the configured model.

Google-compatible API references, verified in the parent integration task:

- [OpenAI compatibility](https://aistudio.google.com/docs/openai)
- [Structured output](https://aistudio.google.com/docs/structured-output)

The application still validates output schema and text length itself; provider structured output is not a safety boundary.

## Authoritative menu and fallback

Every valid request uses only anonymous public RPCs with the request's `p_slug` and `p_branch_slug`:

- `get_public_waiter_menu` (preferred additive read including declared `ingredient_names`)
- `get_public_menu_item_details` (backward-compatible fallback when the additive read is absent/errors)
- `get_public_categories`
- `get_public_menu_promotions`

The additive read is maintained separately by the main integration; this backend does not apply its migration. It extends the existing scoped public details data with ingredient names only, never inventory quantities or routing fields. Failure of that read falls back to legacy details within the same menu deadline, with empty declared ingredient arrays when unavailable.

There are no table writes, ordering RPCs, service-key clients, or side-effect tools. Only `available === true` items from the public menu RPC are accepted by the backend. The first public promotion for an item is applied using the same customer-price rule as the menu UI; promotions for IDs outside the current menu cannot become suggestions. Model context contains only IDs, bounded names/descriptions, customer prices, availability, bounded declared ingredient names, and bounded category names—not internal routing fields, images, tenant identifiers, addons, or allergy guarantees.

Menu reads share a **4-second** deadline and AbortController; the model call, including response reading, has an **8-second** deadline and AbortController. Promise deadlines also bound the handler when a mocked/uncooperative fetch ignores abort. The RPCs request at most 201 item/promotion rows and 101 category rows; more than 200 items or 100 categories causes a fail-closed empty-ID fallback. Descriptions are limited to 500 characters; item names to 160; category/promotion names to 120. Declared ingredient names are deduplicated, control-character sanitized, and limited to 12 strings per item and 60 characters per name. Provider responses are limited to 32 KiB. The Supabase SDK/runtime handles transport parsing; configure infrastructure response/body limits for stronger pre-parsing protection.

Item/category source failure or a menu deadline produces a fallback with no IDs, never a stale tenant cache or client-supplied substitute. Promotion-only errors are additive like `MenuContext`: use authoritative regular prices, not an invented discount. If no provider is configured, it times out, fails, or produces invalid JSON/unknown IDs/unsafe common claims, use the freshly read public menu. The browser should likewise call the shared local fallback with its **current** menu when the endpoint/network is unavailable, while avoiding reuse of old branch data. A server-side empty-ID fallback may represent a real no-match or unavailable source and must not be automatically broadened to unrelated recommendations.

Fallback budgets normalize Arabic/Persian digits and Arabic decimal separators. `تحت`, `أقل من`, `under`, `below`, `less than`, and `<` are **strictly below** the amount; `حتى`, `ميزانيتي`, `لا يتجاوز`, `ما يزيد عن`, `up to`, `at most`, `<=`, and `٢٠ ريال أو أقل` are **inclusive**. A plain currency amount is an inclusive budget. Effective promotional prices, not original prices, are compared per item; this is not a calculation of a multi-item basket total.

Spicy/cold beverage matching uses only explicit item names, descriptions, and category names—not tags, inferred ingredients, or assumed serving temperature. Cold categories can support beverage matching; unnamed juice is not assumed cold. Non-spicy requests require explicit mild/non-spicy wording rather than the absence of a spicy label. No matching constraints means empty IDs, not unrelated cheaper suggestions. Allergy and ingredient-exclusion questions conservatively refer customers to staff, with no allergy-safe recommendations. Allergy guidance includes cross-contamination confirmation. Ingredient-detail questions bypass generation and quote only `ingredient_names` for a matched current-menu item, clearly saying they are declared components, **not a complete recipe or an allergy guarantee**. With only a description, it may quote that description as such, but does not turn it into an inferred ingredient list. Without declared names it asks staff and returns no ingredient-suggestion IDs. All local suggestions are limited to three IDs.

## Production limitations and operations

Same-origin checking applies when an Origin header is present. Exact request host/protocol/port matching supports same-origin HTTPS Vercel previews and same-origin `localhost`, `127.0.0.1`, and IPv6 localhost HTTP development. There is no wildcard CORS and no blanket production allowance for localhost; forwarded host is not used as an allowlist. Requests without Origin remain possible: this is a public anonymous endpoint, **not authentication**, and Origin protection cannot stop bots or native clients.

The in-memory limiter allows **8 requests per client per 60 seconds**, **60 total requests per 60 seconds per handler instance**, and at most **1,000 live client buckets**. Buckets expire; full tables fail closed. It hashes bounded client addresses, uses Vercel's platform address header only in Vercel, otherwise the socket address, and does not trust arbitrary `X-Forwarded-For`. In a local proxy all visitors may share a socket bucket. Invalid POSTs also consume a bucket; method/origin rejections do not.

This limiter is **instance-only**: cold starts reset it and concurrent serverless instances do not share quotas. Before substantial public traffic, add trusted-edge/distributed rate limiting, provider spend caps, monitoring, request-size protection, and appropriate Vercel execution duration. Menu plus model deadlines can total roughly 12 seconds, so the platform and client timeout should exceed that or fall back sooner on the client. Do not log keys, raw conversations, menu payloads, or provider errors. This endpoint intentionally logs none of them.

Menu text and user/assistant history are explicitly marked untrusted in the prompt. Prompt rules and pattern-based unsafe-text rejection reduce risk but are not a proof against prompt injection, hallucinations, novel unsafe claims, or every Arabic dialect construction. Allergy/ingredient/checkout questions bypass generation; other AI prose remains advisory. The server verifies item IDs and prices in context, but does not semantically prove every generated phrase or budget interpretation. Keep customer cards/prices and existing checkout validation authoritative. This feature is not medical/allergy advice. Conversations and public menu descriptions are forwarded to the configured AI provider when generation is enabled; avoid collecting personal/payment information and apply your provider privacy policy.

## Verification

```sh
node --test src/utils/aiWaiterCore.node.test.js api/ai-waiter.node.test.js
```

Tests inject fake environment values and mocked fetches only. Coverage includes Arabic/Persian budget boundaries, promotion parity, spicy/cold evidence, explicit non-spicy wording, no-match and allergy behavior, declared-ingredient answers, missing recipe data, additive RPC/legacy compatibility, checkout negation, public source/RPC scoping, anon-only configuration, tenant isolation, provider selection (Servio/Gemini/OpenAI), strict model ID/schema/text validation, provider/menu abort deadlines, origin handling, byte/message limits, and bounded instance rate limiting. No deployment, git commit, real provider request, or database modification is part of these tests.
