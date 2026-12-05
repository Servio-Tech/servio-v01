// COMPONENTS
import CartItemCard from "./CartItemCard";

// MUI COMPONENTS
import Alert from "@mui/material/Alert";
import Stack from "@mui/material/Stack";
import Divider from "@mui/material/Divider";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import CircularProgress from "@mui/material/CircularProgress";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";

// HOOKS
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// CONTEXTS
import { useCart } from "../../context/CartContext";
import { useOrders } from "../../context/OrdersContext";
import { useTenant } from "../../context/TenantContext";
import { useBranch } from "../../context/BranchContext";
import { useLanguage } from "../../context/LanguageContext";
import { useMenu } from "../../context/MenuContext";
import supabase from "../../supabase";
import { getCustomerTrackingPath, saveCustomerOrder } from "../../utils/customerTracking";
import { getCartLineKey } from "../../utils/cartItemUtils";
import { clearCustomerPaymentAttempt, clearCustomerPaymentDraft, isActiveCustomerPaymentDraft, matchesCustomerPaymentItems, readCustomerPaymentDraft, saveCustomerPaymentDraft } from "../../utils/customerPaymentDraft";
import { getUnavailableCartItemNames, isUnavailableMenuOrderError } from "../../utils/publicOrderErrors";
import { preserveCustomerContext } from "../../utils/customerMenuNavigation";
import { useCustomerCheckout } from "../../context/CustomerCheckoutContext";

const createTrackingToken = () => {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const createPaymentRequestId = () => {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const hashPaymentSignature = async (signature) => {
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(signature));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
};

function CartDrawer({ close, cashierMode = false, compact = false, onSendingChange }) {
  const { cartItems, tableNumber, clearCart } = useCart();
  const { addOrder } = useOrders();
  const { slug, storeInfo } = useTenant();
  const { branchSlug } = useBranch();
  const { refreshMenu } = useMenu();
  const sharedCheckout = useCustomerCheckout();
  const navigate = useNavigate();
  const location = useLocation();
  const { language } = useLanguage();
  const isEnglish = language === "en";
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [menuNeedsRefresh, setMenuNeedsRefresh] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState({ loading: false, available: false, required: false, error: false });
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [activePaymentDraft, setActivePaymentDraft] = useState(() => {
    const draft = readCustomerPaymentDraft(slug);
    return draft?.branchSlug === (branchSlug || "main") ? draft : null;
  });
  const [paymentLocked, setPaymentLocked] = useState(() => {
    const draft = readCustomerPaymentDraft(slug);
    return draft?.branchSlug === (branchSlug || "main") && isActiveCustomerPaymentDraft(draft);
  });
  const [restoredPaymentRetry, setRestoredPaymentRetry] = useState(false);
  const paymentAttemptRef = useRef(null);
  const sendingRef = useRef(false);

  useEffect(() => { onSendingChange?.(sending); }, [sending, onSendingChange]);

  const loadPaymentConfig = async () => {
    if (!slug || cashierMode) return;
    setPaymentConfig((current) => ({ ...current, loading: true, error: false }));
    const { data, error } = await supabase.functions.invoke("tenant-payments", {
      body: { action: "public-config", slug },
    });
    if (error) {
      setPaymentConfig({ loading: false, available: false, required: false, error: true });
      return;
    }
    setPaymentConfig({ loading: false, available: Boolean(data?.available), required: Boolean(data?.required), error: false });
  };

  useEffect(() => { void loadPaymentConfig(); }, [slug, cashierMode]);
  useEffect(() => {
    const draft = readCustomerPaymentDraft(slug);
    if (!draft || draft.branchSlug !== (branchSlug || "main")) {
      setPaymentLocked(false);
      setActivePaymentDraft(null);
      setRestoredPaymentRetry(false);
      return;
    }

    setActivePaymentDraft(draft);
    if (isActiveCustomerPaymentDraft(draft)) {
      setPaymentLocked(true);
      setRestoredPaymentRetry(false);
      if (!draft.orderId && matchesCustomerPaymentItems(cartItems, draft.items)) {
        setNotes(typeof draft.notes === "string" ? draft.notes.slice(0, 500) : "");
        setPaymentMethod("tap");
      }
      return;
    }

    setPaymentLocked(false);
    if (draft.status === "failed" && matchesCustomerPaymentItems(cartItems, draft.items) && !restoredPaymentRetry) {
      setNotes(typeof draft.notes === "string" ? draft.notes.slice(0, 500) : "");
      setPaymentMethod("tap");
      setRestoredPaymentRetry(true);
    } else if (draft.status === "failed" && !matchesCustomerPaymentItems(cartItems, draft.items)) {
      setRestoredPaymentRetry(false);
    }
  }, [slug, branchSlug, cartItems, restoredPaymentRetry]);
  useEffect(() => {
    if (paymentConfig.required) setPaymentMethod("tap");
    else if (!paymentConfig.available) setPaymentMethod((current) => current === "tap" ? "cash" : current);
  }, [paymentConfig.required, paymentConfig.available]);

  const totalPrice = cartItems.reduce(
    (acc, item) => acc + (Number(item.price) || 0) * Number(item.quantity || 0),
    0,
  );
  const itemCount = cartItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const currency = storeInfo?.currency || (isEnglish ? "SAR" : "ر.س");
  const formatPrice = (value) => Number(value || 0).toLocaleString(
    isEnglish ? "en-SA" : "ar-SA",
    { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  );
  const openPendingPaymentTracking = () => {
    if (!activePaymentDraft?.orderId || !activePaymentDraft?.paymentSessionId || !activePaymentDraft?.trackingToken) return;
    const query = new URLSearchParams(location.search);
    query.set("payment_session", activePaymentDraft.paymentSessionId);
    if (activePaymentDraft.tableNumber && activePaymentDraft.tableNumber !== "غير محدد") query.set("table", activePaymentDraft.tableNumber);
    const path = getCustomerTrackingPath(slug, {
      orderId: activePaymentDraft.orderId,
      trackingToken: activePaymentDraft.trackingToken,
      tableNumber: activePaymentDraft.tableNumber,
    });
    navigate(`${path}?${query.toString()}`, {
      state: { trackingToken: activePaymentDraft.trackingToken, tableNumber: activePaymentDraft.tableNumber || null },
    });
  };
  const startNewPaymentOrder = () => {
    // The old gateway attempt remains safely recorded on the server, but it must
    // not be reused when the customer explicitly starts a separate order.
    clearCustomerPaymentDraft(slug);
    clearCustomerPaymentAttempt(slug);
    try {
      window.localStorage?.removeItem(`servio.paymentAttempt.${slug}`);
      window.sessionStorage?.removeItem(`servio.paymentAttempt.${slug}`);
    } catch { /* storage is optional */ }
    paymentAttemptRef.current = null;
    setActivePaymentDraft(null);
    setPaymentLocked(false);
    setRestoredPaymentRetry(false);
    setSendError("");
  };
  const handleConfirmOrder = async () => {
    if (cartItems.length === 0 || sendingRef.current || (compact && !cashierMode && (paymentConfig.loading || paymentConfig.error))) return;
    const submissionToken = sharedCheckout?.beginSubmission();
    if (sharedCheckout && !submissionToken) return;
    sendingRef.current = true;
    setSending(true);
    setSendError("");
    setMenuNeedsRefresh(false);

    const newOrder = {
      items: cartItems,
      total_price: totalPrice,
      table_number: cashierMode ? "كاشير" : (tableNumber || "غير محدد"),
      notes: notes,
    };

    let paymentRequestStarted = false;
    let paymentDraftForRequest = null;
    let paymentUncertain = false;
    try {
      if (!cashierMode && paymentMethod === "tap") {
        if (!paymentConfig.available) throw new Error("PAYMENT_GATEWAY_NOT_ACTIVE");
        const signature = JSON.stringify({
          slug,
          branchSlug,
          items: cartItems,
          totalPrice,
          tableNumber: tableNumber || "غير محدد",
          notes,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim().toLowerCase(),
        });
        const signatureHash = await hashPaymentSignature(signature);
        const attemptStorageKey = `servio.paymentAttempt.${slug}`;
        const existingDraft = readCustomerPaymentDraft(slug);
        if (isActiveCustomerPaymentDraft(existingDraft) && existingDraft.branchSlug === (branchSlug || "main")) {
          const resumable = !existingDraft.orderId && existingDraft.signatureHash === signatureHash &&
            /^[0-9a-f-]{36}$/i.test(existingDraft.requestId || "") && /^[0-9a-f]{64}$/.test(existingDraft.trackingToken || "");
          if (resumable) paymentAttemptRef.current = {
            signatureHash,
            requestId: existingDraft.requestId,
            trackingToken: existingDraft.trackingToken,
          };
        }
        if (paymentAttemptRef.current?.signatureHash !== signatureHash) {
          let savedAttempt = null;
          try { savedAttempt = JSON.parse(window.localStorage.getItem(attemptStorageKey) || "null"); } catch { /* التخزين اختياري */ }
          const canResume = savedAttempt?.signatureHash === signatureHash &&
            /^[0-9a-f-]{36}$/i.test(savedAttempt?.requestId || "") && /^[0-9a-f]{64}$/.test(savedAttempt?.trackingToken || "");
          paymentAttemptRef.current = canResume
            ? savedAttempt
            : { signatureHash, requestId: createPaymentRequestId(), trackingToken: createTrackingToken() };
          try { window.localStorage.setItem(attemptStorageKey, JSON.stringify(paymentAttemptRef.current)); } catch { /* التخزين اختياري */ }
        }
        const attempt = paymentAttemptRef.current;
        paymentDraftForRequest = {
          status: "starting",
          signatureHash,
          requestId: attempt.requestId,
          trackingToken: attempt.trackingToken,
          branchSlug: branchSlug || "main",
          items: cartItems,
          totalPrice,
          tableNumber: tableNumber || "غير محدد",
          notes,
        };
        saveCustomerPaymentDraft(slug, paymentDraftForRequest);
        setActivePaymentDraft(paymentDraftForRequest);
        setPaymentLocked(true);
        paymentRequestStarted = true;
        const { data, error } = await supabase.functions.invoke("tenant-payments", {
          body: {
            action: "create-checkout",
            slug,
            branch_slug: branchSlug || "main",
            request_id: attempt.requestId,
            tracking_token: attempt.trackingToken,
            items: cartItems,
            total_price: totalPrice,
            table_number: tableNumber || "غير محدد",
            notes,
            ...(customerName.trim() ? { customer_name: customerName.trim() } : {}),
            ...(customerEmail.trim() ? { customer_email: customerEmail.trim().toLowerCase() } : {}),
          },
        });
        if (error || !data?.order_id || !data?.tracking_token || !data?.payment_session_id) throw error || new Error("PAYMENT_START_FAILED");
        if (!(["captured", "failed"].includes(data.status)) && (!data.checkout_url || data.status !== "initiated")) throw new Error("PAYMENT_LINK_MISSING");
        const orderId = data.order_id;
        const trackingToken = data.tracking_token;
        paymentAttemptRef.current = null;
        clearCustomerPaymentAttempt(slug, attempt.requestId);
        try { window.sessionStorage.setItem(`servio.orderTracking.${slug}.${orderId}`, trackingToken); } catch { /* التخزين المحلي اختياري */ }
        saveCustomerOrder({ slug, branchSlug, orderId, trackingToken, tableNumber: tableNumber || null, createdAt: data.created_at });
        const confirmedDraft = {
          ...paymentDraftForRequest,
          orderId,
          paymentSessionId: data.payment_session_id,
          status: data.status,
        };
        saveCustomerPaymentDraft(slug, confirmedDraft);
        setActivePaymentDraft(confirmedDraft);
        const trackUrl = `/track/${encodeURIComponent(slug)}/${orderId}?payment_session=${encodeURIComponent(data.payment_session_id)}`;
        if (data.status === "captured") {
          clearCustomerPaymentDraft(slug, orderId, {
            expectedRequestId: attempt.requestId,
            expectedPaymentSessionId: data.payment_session_id,
          });
          setPaymentLocked(false);
          clearCart();
          setNotes("");
          navigate(preserveCustomerContext(trackUrl, location.search), { state: { trackingToken, tableNumber: tableNumber || null } });
          return;
        }
        if (data.status === "failed") {
          setPaymentLocked(false);
          navigate(preserveCustomerContext(trackUrl, location.search), { state: { trackingToken, tableNumber: tableNumber || null } });
          return;
        }
        window.location.assign(data.checkout_url);
        return;
      }

      const result = await addOrder(newOrder);
      if (result?.error || !result?.data) throw result?.error || new Error("لم يصل تأكيد حفظ الطلب");
      const { order_id: orderId, tracking_token: trackingToken } = result.data;
      if (!orderId || !trackingToken) throw new Error("لم يصل رمز تتبع الطلب");
      try {
        window.sessionStorage.setItem(`servio.orderTracking.${slug}.${orderId}`, trackingToken);
      } catch {
        // تمرير الرمز داخل حالة التنقل يبقي الصفحة الحالية قابلة للفتح إذا منع المتصفح التخزين.
      }
      saveCustomerOrder({ slug, branchSlug, orderId, trackingToken, tableNumber: tableNumber || null, createdAt: result.data.created_at });
      clearCart();
      setNotes("");
      // تمرير رقم الطاولة يتيح زر الرجوع إعادة فتح المنيو من نفس الطاولة فورًا.
      navigate(preserveCustomerContext(`/track/${encodeURIComponent(slug)}/${orderId}`, location.search), { state: { trackingToken, tableNumber: tableNumber || null } });
    } catch (error) {
      console.error("تعذر إرسال الطلب العام:", { code: error?.code, status: error?.status, message: error?.message });
      let responseCode = String(error?.code || "");
      try {
        const responseBody = await error?.context?.clone?.().json();
        responseCode = String(responseBody?.code || responseCode);
      } catch { /* بعض أخطاء الشبكة لا تحمل استجابة JSON */ }
      const definiteNoPayment = ["INVALID_CHECKOUT", "STORE_NOT_FOUND", "PAYMENT_NOT_ACTIVE", "ORDER_REJECTED"].includes(responseCode);
      if (paymentRequestStarted && !cashierMode && paymentMethod === "tap") {
        if (definiteNoPayment) {
          clearCustomerPaymentDraft(slug, undefined, { expectedRequestId: paymentDraftForRequest?.requestId });
          const latestDraft = readCustomerPaymentDraft(slug);
          const newerActiveDraft = isActiveCustomerPaymentDraft(latestDraft) &&
            latestDraft.branchSlug === (branchSlug || "main") &&
            latestDraft.requestId !== paymentDraftForRequest?.requestId;
          setPaymentLocked(Boolean(newerActiveDraft));
          setActivePaymentDraft(newerActiveDraft ? latestDraft : null);
        } else {
          paymentUncertain = true;
          const currentDraft = readCustomerPaymentDraft(slug) || paymentDraftForRequest;
          if (currentDraft) {
            const uncertainDraft = { ...currentDraft, status: "uncertain" };
            saveCustomerPaymentDraft(slug, uncertainDraft);
            setActivePaymentDraft(uncertainDraft);
          }
          setPaymentLocked(true);
        }
      }
      if (!cashierMode && paymentMethod === "tap" && definiteNoPayment) {
        paymentAttemptRef.current = null;
        clearCustomerPaymentAttempt(slug, paymentDraftForRequest?.requestId);
      }
      const errorMessage = String(error?.message || "");
      if (isUnavailableMenuOrderError(error)) {
        setMenuNeedsRefresh(true);
        let unavailableNames = [];
        try {
          if (slug && branchSlug) {
            const { data, error: menuError } = await supabase.rpc("get_public_menu_item_details", {
              p_slug: slug,
              p_branch_slug: branchSlug,
            });
            if (!menuError) unavailableNames = getUnavailableCartItemNames(cartItems, data || []);
          }
        } catch {
          // رسالة السبب تبقى مفهومة حتى عند تعذر تحديث المنيو وقت الخطأ.
        }
        const names = unavailableNames.slice(0, 3).map((name) => `“${name.slice(0, 80)}”`).join(isEnglish ? ", " : "، ");
        const additional = unavailableNames.length > 3 ? (isEnglish ? ", and other items" : "، وأصناف أخرى") : "";
        setSendError(names
          ? (isEnglish
            ? `Couldn’t place the order: ${names}${additional} ${unavailableNames.length > 1 ? "are" : "is"} no longer available. Remove them and try again. Your cart is saved.`
            : `تعذر إرسال الطلب: ${names}${additional} غير متاح حاليًا. أزل الصنف من السلة ثم حاول مجددًا؛ ستبقى بقية الأصناف محفوظة.`)
          : (isEnglish
            ? "One or more items are no longer available. Refresh the menu, remove unavailable items, and try again. Your cart is saved."
            : "تعذر إرسال الطلب لأن صنفًا أو أكثر لم يعد متاحًا. حدّث المنيو وأزل الصنف غير المتاح؛ ستبقى بقية الأصناف محفوظة."));
      } else if (/ONLINE_PAYMENT_REQUIRED|PAYMENT_GATEWAY_NOT_ACTIVE/.test(errorMessage)) {
        setPaymentMethod("tap");
        void loadPaymentConfig();
        setSendError(isEnglish
          ? "This store requires successful online payment. Reload payment options and try again."
          : "يشترط هذا المتجر نجاح الدفع الإلكتروني. أعد تحميل خيارات الدفع ثم حاول مجددًا.");
      } else if (errorMessage === "PAYMENT_RESUME_REQUIRED") {
        setSendError(isEnglish
          ? "You can resume the previous payment, or start a separate order after changing the cart or payment method."
          : "يمكنك استئناف الدفع السابق، أو بدء طلب منفصل بعد تعديل السلة أو طريقة الدفع.");
      } else if (/ORDER_ITEM_PRICE_MISMATCH|ORDER_TOTAL_MISMATCH/.test(errorMessage)) {
        setMenuNeedsRefresh(true);
        setSendError(isEnglish
          ? "An item price changed since you opened the menu. Refresh the menu and review your cart before trying again."
          : "تغيّر سعر صنف منذ فتح المنيو. حدّث المنيو وراجع السلة قبل المحاولة مجددًا.");
      } else {
        setSendError(paymentUncertain
          ? (isEnglish
            ? "Tap’s result is not confirmed yet. You can resume it, or start a separate order with different items or another payment method."
            : "لم تتأكد نتيجة Tap بعد. يمكنك استئنافها، أو بدء طلب منفصل بأصناف أو طريقة دفع مختلفة.")
          : (isEnglish
            ? "Your order couldn’t be sent. Check your connection and try again; your cart is saved."
            : "تعذر إرسال الطلب الآن. تحقق من الاتصال وحاول مرة أخرى؛ سلتك محفوظة."));
      }
    } finally {
      sendingRef.current = false;
      if (submissionToken) sharedCheckout.finishSubmission(submissionToken);
      setSending(false);
    }
  };

  const content = (
    <>
      <Box
        sx={{
          p: { xs: 1.8, sm: 2.5 },
          pb: 1.5,
        }}
      >
        <Box
          sx={{
            pb: 1,
            borderBottom: "1px solid",
            borderColor: "divider",
            mb: 2,
          }}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Typography variant="h6" component="h2" sx={{ fontWeight: 900 }}>
              {isEnglish ? `Items in your cart (${itemCount})` : `الأصناف في السلة (${itemCount})`}
            </Typography>
          </Box>
        </Box>

        {cartItems.length > 0 ? (
          <>
            <Stack spacing={1.2}>
            {cartItems.map((item) => (
              compact ? <Box key={getCartLineKey(item)} sx={{ display: "flex", justifyContent: "space-between", gap: 1, py: .8, borderBottom: "1px solid", borderColor: "divider" }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 800, overflowWrap: "anywhere" }}>{item.quantity} × {item.name}</Typography>
                  {!!item.selected_addons?.length && <Typography variant="caption" color="text.secondary">{item.selected_addons.map((addon) => addon.name).join("، ")}</Typography>}
                </Box>
                <Typography sx={{ fontWeight: 800, flexShrink: 0 }}>{formatPrice(Number(item.price) * Number(item.quantity))} {currency}</Typography>
              </Box> : <CartItemCard key={getCartLineKey(item)} cartItemDetails={item} disabled={sending} />
            ))}
            </Stack>

            <TextField
              fullWidth
              multiline
              rows={2}
              label={isEnglish ? "Order notes (optional)" : "ملاحظات الطلب (اختيارية)"}
              placeholder={isEnglish ? "For example: no sugar, extra ice…" : "مثال: دون سكر، ثلج إضافي…"}
              variant="outlined"
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, 500))}
              disabled={sending}
              helperText={`${notes.length}/500`}
              slotProps={{ htmlInput: { "aria-label": isEnglish ? "Optional order notes" : "ملاحظات الطلب الاختيارية", maxLength: 500 } }}
              sx={{ mt: 2, "& .MuiOutlinedInput-root": { borderRadius: "8px", fontSize: ".9rem" }, "& .MuiFormHelperText-root": { textAlign: "end", mx: .5 } }}
            />

            {restoredPaymentRetry && (
              <Alert severity="warning" sx={{ mt: 1.5, borderRadius: 2 }}>
                {isEnglish
                  ? "The previous payment was confirmed as failed. Your cart and note are restored; review them and confirm to start a new checkout."
                  : "تأكد فشل الدفع السابق. أعدنا عناصر السلة وملاحظتك؛ راجعها ثم أكّد لبدء محاولة جديدة."}
              </Alert>
            )}
            {paymentLocked && (
              <Alert
                severity="warning"
                action={
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={.5} sx={{ alignItems: "flex-end" }}>
                    {activePaymentDraft?.orderId && activePaymentDraft?.paymentSessionId && (
                      <Button color="inherit" size="small" onClick={openPendingPaymentTracking}>{isEnglish ? "Resume / check" : "استئناف / تحقق"}</Button>
                    )}
                    <Button color="inherit" size="small" onClick={startNewPaymentOrder}>{isEnglish ? "Start new order" : "بدء طلب جديد"}</Button>
                  </Stack>
                }
                sx={{ mt: 1.5, borderRadius: 2 }}
              >
                {isEnglish
                  ? (activePaymentDraft?.orderId
                    ? "A previous payment is still being verified. You can resume it, or start a separate order with different items or cash."
                    : "The previous payment attempt is not confirmed. Resume it, or start a new order and choose different items or cash.")
                  : (activePaymentDraft?.orderId
                    ? "ما زالت حالة الدفع السابقة قيد التحقق. يمكنك استئنافها، أو بدء طلب منفصل بأصناف مختلفة أو نقدًا."
                    : "محاولة الدفع السابقة لم تتأكد بعد. يمكنك استئنافها، أو بدء طلب جديد واختيار أصناف مختلفة أو الدفع نقدًا.")}
              </Alert>
            )}

            {!cashierMode && paymentConfig.loading && (
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 1.5, color: "text.secondary" }}>
                <CircularProgress size={16} />
                <Typography variant="body2">{isEnglish ? "Loading payment options…" : "جارٍ تحميل خيارات الدفع…"}</Typography>
              </Stack>
            )}
            {!cashierMode && paymentConfig.error && (
              <Alert
                severity="warning"
                action={<Button color="inherit" size="small" onClick={() => { void loadPaymentConfig(); }}>{isEnglish ? "Retry" : "إعادة المحاولة"}</Button>}
                sx={{ mt: 1.5, borderRadius: 2 }}
              >
                {isEnglish ? "Payment options could not be loaded. Cash may be unavailable if the store requires online payment." : "تعذر تحميل خيارات الدفع. قد لا يتاح النقد إذا كان المتجر يشترط الدفع الإلكتروني."}
              </Alert>
            )}
            {compact && !paymentConfig.available && !paymentConfig.loading && !paymentConfig.error && <Typography variant="body2" sx={{ mt: 1.5, fontWeight: 800 }}>
              {isEnglish ? "Payment: cash at the store" : "طريقة الدفع: نقدًا لدى المتجر"}
            </Typography>}
            {!cashierMode && paymentConfig.available && (
              <FormControl sx={{ mt: 1.5 }}>
                <Typography variant="subtitle2" fontWeight={900} sx={{ mb: .5 }}>
                  {isEnglish ? "Payment method" : "طريقة الدفع"}
                </Typography>
                <RadioGroup row value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                  {!paymentConfig.required && (
                    <FormControlLabel value="cash" control={<Radio />} label={isEnglish ? "Cash at the store" : "نقدًا لدى المتجر"} />
                  )}
                  <FormControlLabel value="tap" control={<Radio />} label={isEnglish ? "Pay online with Tap" : "الدفع الإلكتروني عبر Tap"} />
                </RadioGroup>
                {paymentConfig.required && (
                  <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                    {isEnglish ? "This store requires successful payment before the kitchen receives the order." : "يشترط هذا المتجر نجاح الدفع قبل وصول الطلب إلى المطبخ."}
                  </Typography>
                )}
              </FormControl>
            )}
            {!cashierMode && paymentMethod === "tap" && (
              <Stack spacing={1.2} sx={{ mt: 1.5 }}>
                <TextField
                  fullWidth
                  label={isEnglish ? "Name for the invoice (optional)" : "الاسم للفاتورة (اختياري)"}
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value.slice(0, 120))}
                  autoComplete="name"
                  disabled={sending}
                />
                  <TextField
                  fullWidth
                  type="email"
                  label={isEnglish ? "Email for the payment receipt (optional)" : "البريد الإلكتروني لإيصال الدفع (اختياري)"}
                  value={customerEmail}
                  onChange={(event) => setCustomerEmail(event.target.value.slice(0, 254))}
                  autoComplete="email"
                  disabled={sending}
                />
                <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                  {isEnglish ? "Name and email are optional. Add them only if you want the payment receipt." : "الاسم والبريد اختياريان. أضفهما فقط إذا أردت إيصال الدفع."}
                </Typography>
              </Stack>
            )}
          </>
        ) : (
          <Stack sx={{ flex: 1, justifyContent: "center", alignItems: "center", textAlign: "center", px: 2, py: 4 }} spacing={1.2}>
            <Box sx={{ width: 64, height: 64, display: "grid", placeItems: "center", mb: .5, borderRadius: "8px", bgcolor: "rgba(244,121,32,.1)", color: "primary.main" }}>
              <ShoppingBagOutlinedIcon sx={{ fontSize: 32 }} />
            </Box>
            <Typography variant="h6" component="h3" fontWeight={900}>
              {isEnglish ? "Your cart is empty" : "سلتك فارغة"}
            </Typography>
            <Typography color="text.secondary" sx={{ maxWidth: 280, lineHeight: 1.65 }}>
              {isEnglish ? "Add something tasty from the menu to get started." : "أضف ما تشتهيه من المنيو للبدء."}
            </Typography>
          </Stack>
        )}
      </Box>

      {cartItems.length > 0 ? <Box
        sx={{
          position: "sticky",
          bottom: 0,
          zIndex: 3,
          flexShrink: 0,
          px: { xs: 2, sm: 2.5 },
          pt: 1.5,
          pb: "calc(16px + env(safe-area-inset-bottom, 0px))",
          borderTop: "1px solid",
          borderColor: "divider",
          backgroundColor: "background.paper",
          boxShadow: "0 -8px 20px rgba(18,18,21,.08)",
          display: "flex",
          flexDirection: "column",
          gap: 1.25,
        }}
      >
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Typography
            variant="body2"
            sx={{ color: "text.secondary", fontWeight: 800 }}
          >
            {isEnglish ? `Total · ${itemCount} items` : `الإجمالي · ${itemCount} صنف`}
          </Typography>
          <Typography
            variant="h5"
            sx={{ fontWeight: 800, color: "primary.main" }}
          >
            {formatPrice(totalPrice)} {currency}
          </Typography>
        </Box>

        {sendError && (
          <Alert
            severity="error"
            action={menuNeedsRefresh ? (
              <Button
                color="inherit"
                size="small"
                onClick={() => { void refreshMenu(); }}
              >
                {isEnglish ? "Refresh menu" : "تحديث المنيو"}
              </Button>
            ) : undefined}
            sx={{ borderRadius: 2 }}
          >
            {sendError}
          </Alert>
        )}

        <Button
          fullWidth
          variant="contained"
          size="large"
          disabled={sending || sharedCheckout?.isSending || (compact && !cashierMode && (paymentConfig.loading || paymentConfig.error))}
          onClick={handleConfirmOrder}
          sx={{ minHeight: 50, borderRadius: "8px", fontWeight: 850, fontSize: "1rem" }}
        >
          {sending
            ? (isEnglish ? "Sending order…" : "جارٍ إرسال الطلب…")
            : (restoredPaymentRetry && paymentMethod === "tap" && !cashierMode
              ? (isEnglish ? "Retry Tap payment" : "إعادة محاولة الدفع عبر Tap")
            : (paymentMethod === "tap" && !cashierMode
              ? (paymentLocked && !activePaymentDraft?.orderId
                ? (isEnglish ? "Resume previous attempt" : "استئناف المحاولة السابقة")
                : (isEnglish ? "Continue to Tap" : "المتابعة إلى Tap"))
              : (isEnglish ? "Place order" : "تأكيد وإرسال الطلب")))}
        </Button>
      </Box> : (
        <Box sx={{ px: 2, pb: "calc(16px + env(safe-area-inset-bottom, 0px))" }}>
          <Divider sx={{ mb: 1.5 }} />
          <Button fullWidth variant="contained" onClick={close} sx={{ minHeight: 48, borderRadius: 2, fontWeight: 800 }}>
            {isEnglish ? "Continue browsing" : "متابعة التصفح"}
          </Button>
        </Box>
      )}
    </>
  );

  return (
    <Box
      component="section"
      className="customer-cart-page-content"
      sx={{
        display: "flex",
        flexDirection: "column",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2,
        backgroundColor: "background.paper",
      }}
    >
      {content}
    </Box>
  );
}

export default CartDrawer;
