import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTenant } from "./TenantContext";
import { useBranch } from "./BranchContext";

const AIChatContext = createContext(null);
const STORAGE_VERSION = "v1";
const TOKEN_INDEX_KEY = `servio.aiChat.tokens.${STORAGE_VERSION}`;
const welcomeMessage = () => ({
  id: "welcome", role: "assistant",
  content: "يا هلا بك، منورنا! عساك على القوة، وش تشهي اليوم؟ قل لي ذوقك أو ميزانيتك، وأرشّح لك من منيو مطعمنا.",
  item_ids: [],
});

const canUseStorage = () => {
  try {
    return typeof window !== "undefined" && Boolean(window.localStorage);
  } catch {
    return false;
  }
};
function createToken() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function getRestaurantToken(slug, branch) {
  const restaurantKey = `${String(slug || "").trim().toLowerCase()}:${String(branch || "main").trim().toLowerCase()}`;
  if (!canUseStorage()) return restaurantKey;
  try {
    const index = JSON.parse(window.localStorage.getItem(TOKEN_INDEX_KEY) || "{}");
    if (index[restaurantKey]) return index[restaurantKey];
    const token = createToken();
    window.localStorage.setItem(TOKEN_INDEX_KEY, JSON.stringify({ ...index, [restaurantKey]: token }));
    return token;
  } catch {
    return restaurantKey;
  }
}

function getStorageKey(scope) {
  try {
    const [slug = "", branch = "main"] = JSON.parse(scope);
    return `servio.aiChat.${STORAGE_VERSION}.${getRestaurantToken(slug, branch)}`;
  } catch {
    return `servio.aiChat.${STORAGE_VERSION}.unknown`;
  }
}

function loadPersistedState(scope, fallbackMessages) {
  if (!canUseStorage()) return { scope, messages: fallbackMessages, checkout: false };
  try {
    const saved = JSON.parse(window.localStorage.getItem(getStorageKey(scope)) || "null");
    if (!saved || saved.scope !== scope || !Array.isArray(saved.messages)) {
      return { scope, messages: fallbackMessages, checkout: false };
    }
    return {
      scope,
      messages: saved.messages.slice(-40),
      checkout: Boolean(saved.checkout),
    };
  } catch {
    return { scope, messages: fallbackMessages, checkout: false };
  }
}

function persistState(state) {
  if (!canUseStorage() || !state?.scope) return;
  try {
    window.localStorage.setItem(getStorageKey(state.scope), JSON.stringify({
      version: STORAGE_VERSION,
      scope: state.scope,
      messages: state.messages.slice(-40),
      checkout: Boolean(state.checkout),
      updatedAt: Date.now(),
    }));
  } catch {
    // التخزين اختياري؛ تستمر المحادثة في الذاكرة إذا امتلأ التخزين أو منعه المتصفح.
  }
}

export function AIChatProvider({ children }) {
  const { slug } = useTenant();
  const { branchSlug, publicBranchSlug } = useBranch();
  const branch = publicBranchSlug || branchSlug || "main";
  const scope = JSON.stringify([slug || "", branch]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const initialMessages = useMemo(() => [welcomeMessage()], [scope]);
  const [state, setState] = useState(() => loadPersistedState(scope, initialMessages));
  const loadedState = state.scope === scope ? state : loadPersistedState(scope, initialMessages);
  const messages = loadedState.messages;
  const checkout = Boolean(loadedState.checkout);

  useEffect(() => {
    if (state.scope !== scope) setState(loadPersistedState(scope, initialMessages));
  }, [scope, initialMessages, state.scope]);

  useEffect(() => {
    if (state.scope === scope) persistState(state);
  }, [scope, state]);

  const appendMessage = useCallback((message, expectedScope = scope) => {
    if (expectedScope !== scopeRef.current) return;
    setState((previous) => {
      if (expectedScope !== scopeRef.current) return previous;
      const current = previous.scope === scope
        ? previous
        : loadPersistedState(scope, initialMessages);
      return { ...current, messages: [...current.messages, { ...message, id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}` }].slice(-40) };
    });
  }, [scope, initialMessages]);

  const setCheckout = useCallback((value) => {
    setState((previous) => {
      const current = previous.scope === scope ? previous : loadPersistedState(scope, initialMessages);
      return { ...current, scope, checkout: Boolean(value) };
    });
  }, [scope, initialMessages]);

  const resetChat = useCallback(() => {
    setState({ scope, messages: [welcomeMessage()], checkout: false });
  }, [scope]);

  return <AIChatContext.Provider value={{ scope, messages, appendMessage, checkout, setCheckout, resetChat }}>
    {children}
  </AIChatContext.Provider>;
}

export function useAIChat() {
  const context = useContext(AIChatContext);
  if (!context) throw new Error("useAIChat must be used within AIChatProvider");
  return context;
}
