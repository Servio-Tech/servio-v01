import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

const CustomerCheckoutContext = createContext(null);

// Owns only a submission lock, never cart data or payment settings. The provider
// lives above customer routes so remounting CartDrawer cannot send a second order.
export function CustomerCheckoutProvider({ children }) {
  const tokenRef = useRef(null);
  const [isSending, setIsSending] = useState(false);
  const beginSubmission = useCallback(() => {
    if (tokenRef.current) return null;
    const token = Symbol("customer-checkout");
    tokenRef.current = token;
    setIsSending(true);
    return token;
  }, []);
  const finishSubmission = useCallback((token) => {
    if (tokenRef.current !== token) return;
    tokenRef.current = null;
    setIsSending(false);
  }, []);
  const value = useMemo(() => ({ isSending, beginSubmission, finishSubmission }), [isSending, beginSubmission, finishSubmission]);
  return <CustomerCheckoutContext.Provider value={value}>{children}</CustomerCheckoutContext.Provider>;
}

// Staff/legacy use of CartDrawer retains its local guard if not in customer layout.
export function useCustomerCheckout() { return useContext(CustomerCheckoutContext); }
