import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTenant } from "./TenantContext";
import { useBranch } from "./BranchContext";

const AIChatContext = createContext(null);
const welcomeMessage = () => ({
  id: "welcome", role: "assistant",
  content: "يا هلا بك، منورنا! عساك على القوة، وش تشهي اليوم؟ قل لي ذوقك أو ميزانيتك، وأرشّح لك من منيو مطعمنا.",
  item_ids: [],
});

export function AIChatProvider({ children }) {
  const { slug, tableNumber } = useTenant();
  const { branchSlug, publicBranchSlug } = useBranch();
  const { search } = useLocation();
  const query = new URLSearchParams(search);
  const table = tableNumber || query.get("table") || (query.get("cashier") === "1" ? "cashier" : "");
  const scope = JSON.stringify([slug || "", publicBranchSlug || branchSlug || "", table]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const [state, setState] = useState({ scope: null, messages: [], checkout: false });
  const initialMessages = useMemo(() => [welcomeMessage()], [scope]);
  const messages = state.scope === scope ? state.messages : initialMessages;
  const checkout = state.scope === scope && state.checkout;

  const appendMessage = useCallback((message, expectedScope = scope) => {
    if (expectedScope !== scopeRef.current) return;
    setState((previous) => {
      if (expectedScope !== scopeRef.current) return previous;
      const current = previous.scope === scope ? previous : { scope, messages: initialMessages, checkout: false };
      return { ...current, messages: [...current.messages, { ...message, id: globalThis.crypto.randomUUID() }].slice(-40) };
    });
  }, [scope, initialMessages]);

  const setCheckout = useCallback((value) => {
    setState((previous) => ({
      scope,
      messages: previous.scope === scope ? previous.messages : initialMessages,
      checkout: Boolean(value),
    }));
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
