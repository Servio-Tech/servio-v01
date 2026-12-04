import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Alert, Box, Button, Chip, CircularProgress, IconButton, Snackbar, TextField, Typography } from "@mui/material";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import CustomerMenuBottomNav from "../components/menu/CustomerMenuBottomNav";
import CustomerPageHeader from "../components/menu/CustomerPageHeader";
import CustomerTopNav from "../components/menu/CustomerTopNav";
import AIWaiterProductCard from "../components/menu/AIWaiterProductCard";
import ItemDetailsDrawer from "../components/menu/ItemDetailsDrawer";
import CartDrawer from "../components/cart/CartDrawer";
import { useAIChat } from "../context/AIChatContext";
import { useCart } from "../context/CartContext";
import { useMenu } from "../context/MenuContext";
import { useTenant } from "../context/TenantContext";
import { useBranch } from "../context/BranchContext";
import { useCustomerCheckout } from "../context/CustomerCheckoutContext";
import { buildCustomerPagePath } from "../utils/customerMenuNavigation.js";
import { buildAddonChoices, normalizeAddonLimit } from "../utils/menuItemOptions";
import { getCustomerItem, getFallbackWaiterResponse, isCheckoutIntent } from "../utils/aiWaiterCore.js";
import { requestAIWaiter } from "../utils/aiWaiterClient.js";
import { useWaiterMenu } from "../utils/useWaiterMenu.js";
import "./AIChatPage.css";

const quickQuestions = ["وش ترشّح لي؟", "أبي شيء سبايسي", "مشروب بارد", "شيء أقل من ٣٠ ريال"];

function getMenuRevision(items, categories) {
  return JSON.stringify({
    items: (Array.isArray(items) ? items : []).map((item) => ({
      id: String(item?.id ?? ""),
      available: item?.available === true,
      price: item?.price ?? null,
      promotionName: item?.promotionName ?? "",
      promotionPrice: item?.promotionPrice ?? null,
      name: item?.name ?? "",
      description: item?.description ?? "",
      category_id: item?.category_id ?? null,
    })),
    categories: (Array.isArray(categories) ? categories : []).map((category) => ({
      id: String(category?.id ?? ""), name: category?.name ?? "",
    })),
  });
}

export default function AIChatPage() {
  const { slug, tableNumber, loading: tenantLoading } = useTenant();
  const { branchSlug, loading: branchLoading } = useBranch();
  const { cartItems, addToCart, setTable } = useCart();
  const { items, categoriesList, menuLoading, menuError, menuRefreshing, refreshMenu } = useMenu();
  const { scope, messages, appendMessage, checkout, setCheckout, resetChat } = useAIChat();
  const location = useLocation();
  const navigate = useNavigate();
  const cashierMode = new URLSearchParams(location.search).get("cashier") === "1";
  const displayTable = cashierMode ? "كاشير" : tableNumber;
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const checkoutBusy = useCustomerCheckout()?.isSending || false;
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [notice, setNotice] = useState("");
  const pendingRef = useRef(null);
  const endRef = useRef(null);
  const selectedItem = items.find((item) => item.id === selectedItemId && item.available === true);
  const ready = !tenantLoading && !branchLoading && !menuLoading && !menuError && Boolean(slug && branchSlug);
  const waiterItems = useWaiterMenu({ slug, branchSlug, items, enabled: ready && !menuRefreshing });
  const menuRevision = useMemo(() => getMenuRevision(waiterItems, categoriesList), [waiterItems, categoriesList]);
  const menuRef = useRef({ items: waiterItems, categoriesList });
  menuRef.current = { items: waiterItems, categoriesList, revision: menuRevision };
  const cartCount = cartItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  useEffect(() => { setTable(tableNumber || null); }, [setTable, tableNumber]);
  useEffect(() => {
    setInput(""); setBusy(false); setSelectedItemId(null); setNotice("");
    return () => { pendingRef.current?.abort(); pendingRef.current = null; };
  }, [scope]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "auto", block: "nearest" }); }, [messages.at(-1)?.id, busy, checkout]);

  const sendMessage = async (rawText) => {
    const text = String(rawText || "").trim().slice(0, 1000);
    if (!text || pendingRef.current || !ready || checkoutBusy) return;
    const controller = new AbortController();
    pendingRef.current = controller;
    const expectedScope = scope;
    const expectedMenuRevision = menuRevision;
    const userMessage = { role: "user", content: text };
    appendMessage(userMessage, expectedScope);
    setInput("");
    if (isCheckoutIntent(text)) {
      appendMessage({ role: "assistant", content: cartItems.length
        ? "أبشر! هذا ملخص سلتك وخيارات الدفع. راجعه، وإذا كل شيء تمام اضغط زر التأكيد. ما راح نرسل طلبك قبل تأكيدك."
        : "أبشر، بس سلتك لسى فاضية. اختر الصنف واضغط (+)، وبعدها أعرض لك الفاتورة عشان تأكد طلبك.", item_ids: [] }, expectedScope);
      setCheckout(cartItems.length > 0);
      pendingRef.current = null;
      return;
    }
    setBusy(true);
    try {
      const result = await requestAIWaiter({ slug, branchSlug, messages: [...messages, userMessage], items: waiterItems, categories: categoriesList, signal: controller.signal });
      if (controller.signal.aborted) return;
      // Prices and cards always resolve from the latest menu, never from model text.
      const currentItems = menuRef.current.items;
      if (menuRef.current.revision !== expectedMenuRevision) {
        const currentFallback = getFallbackWaiterResponse(text, currentItems, menuRef.current.categoriesList);
        appendMessage({ role: "assistant", content: currentFallback.reply, item_ids: currentFallback.item_ids, mode: "fallback" }, expectedScope);
        return;
      }
      const availableIds = new Set(currentItems.filter((item) => item.available === true).map((item) => String(item.id)));
      const response = result.mode === "fallback"
        ? getFallbackWaiterResponse(text, currentItems, menuRef.current.categoriesList)
        : result;
      appendMessage({ role: "assistant", content: response.reply, item_ids: response.item_ids.filter((id) => availableIds.has(String(id))), mode: response.mode }, expectedScope);
    } catch {
      if (!controller.signal.aborted) {
        const fallback = getFallbackWaiterResponse(text, menuRef.current.items, menuRef.current.categoriesList);
        appendMessage({ role: "assistant", content: fallback.reply, item_ids: fallback.item_ids, mode: "fallback" }, expectedScope);
      }
    } finally {
      if (pendingRef.current === controller) { pendingRef.current = null; setBusy(false); }
    }
  };

  const addedNotice = (name) => setNotice(`أضفنا ${name} لسلتك، بالعافية!`);
  const addItem = (id) => {
    const item = items.find((entry) => entry.id === id && entry.available === true);
    if (!item || !ready || menuRefreshing) { setNotice("لحظة، نحدّث توفر الصنف. جرّب مرة ثانية."); return; }
    const choices = buildAddonChoices(item, items);
    if (choices.length && normalizeAddonLimit(item.max_addons, choices.length) > 0) { setSelectedItemId(id); return; }
    addToCart(getCustomerItem(item));
    addedNotice(item.name);
  };
  const openCart = () => navigate(buildCustomerPagePath("cart", slug, displayTable, location.search));
  const clearConversation = () => {
    if (checkoutBusy) return;
    pendingRef.current?.abort(); pendingRef.current = null;
    setBusy(false); setInput(""); resetChat();
  };

  return <Box className="customer-experience-page ai-waiter-page">
    <Box className="customer-page-shell ai-waiter-shell">
      <CustomerPageHeader tableNumber={displayTable} />
      <CustomerTopNav activePage="chat" canCallWaiter={!cashierMode && Boolean(tableNumber)} tableNumber={displayTable} />
      <Box className="ai-waiter-heading">
        <Box className="ai-waiter-avatar" aria-hidden="true"><AutoAwesomeOutlinedIcon /></Box>
        <Box sx={{ flex: 1 }}>
          <Typography component="h1" variant="h5">الويتر الذكي</Typography>
          <Typography color="text.secondary" variant="body2" sx={{ mt: .4 }}>من ذوقك إلى سلتك، بكل بساطة.</Typography>
        </Box>
        <IconButton onClick={clearConversation} disabled={checkoutBusy} aria-label="بدء محادثة جديدة، دون مسح السلة"><RestartAltRoundedIcon /></IconButton>
      </Box>
      <Box className="ai-waiter-status">
        <span className={`ai-waiter-status-dot${ready ? " is-ready" : ""}`} />
        <Typography variant="caption" color="text.secondary">{menuLoading ? "نحمّل منيو المطعم…" : ready ? "اقتراحات من منيو المطعم الحالي" : "بانتظار اتصال المنيو"}</Typography>
        {cartCount > 0 && <Button size="small" startIcon={<ShoppingBagOutlinedIcon />} onClick={openCart} disabled={checkoutBusy}>{cartCount} في سلتك</Button>}
      </Box>
      {menuError && <Alert severity="warning" action={<Button color="inherit" onClick={() => { void refreshMenu(); }}>إعادة المحاولة</Button>} sx={{ mb: 1.5 }}>تعذر تحديث المنيو. سلتك محفوظة، ونرجع نساعدك أول ما يتصل.</Alert>}
      <Box className="ai-waiter-panel">
        <Box role="log" aria-label="المحادثة مع الويتر الذكي" aria-live="polite" aria-relevant="additions" className="ai-waiter-log">
          {messages.map((message) => <Box key={message.id} className={`ai-waiter-message ${message.role === "user" ? "is-user" : "is-assistant"}`}>
            <Typography className="ai-waiter-speaker" variant="caption">{message.role === "user" ? "أنت" : "الويتر الذكي"}</Typography>
            <Box className="ai-waiter-bubble"><Typography sx={{ lineHeight: 1.9, fontSize: ".94rem", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message.content}</Typography>
              {message.mode === "fallback" && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>اقتراح سريع من المنيو — الاتصال الذكي غير متاح الآن.</Typography>}
            </Box>
            {!!message.item_ids?.length && <Box className="ai-waiter-products">{message.item_ids.map((id) => {
              const item = items.find((entry) => String(entry.id) === String(id) && entry.available === true);
              return item ? <AIWaiterProductCard key={id} item={item} onAdd={addItem} disabled={!ready || menuRefreshing || checkoutBusy} /> : null;
            })}</Box>}
          </Box>)}
          {busy && <Box role="status" className="ai-waiter-typing"><CircularProgress size={14} /><span>لحظة، أشوف لك شيء على ذوقك…</span></Box>}
          <div ref={endRef} />
        </Box>
        {!checkout && <Box className="ai-waiter-quick-questions" aria-label="اقتراحات لبدء المحادثة">{quickQuestions.map((question) => <Chip key={question} label={question} onClick={() => { void sendMessage(question); }} disabled={!ready || busy || checkoutBusy} variant="outlined" />)}</Box>}
        <Box component="form" className="ai-waiter-composer" onSubmit={(event) => { event.preventDefault(); void sendMessage(input); }}>
          <TextField value={input} onChange={(event) => setInput(event.target.value.slice(0, 1000))} placeholder="وش في خاطرك؟" fullWidth multiline maxRows={3} disabled={!ready || checkoutBusy}
            slotProps={{ htmlInput: { maxLength: 1000, "aria-label": "رسالتك للويتر الذكي" } }}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendMessage(input); } }} />
          <IconButton type="submit" aria-label="إرسال الرسالة" disabled={!input.trim() || !ready || busy || checkoutBusy} sx={{ bgcolor: "primary.main", color: "primary.contrastText", borderRadius: 2, width: 48, height: 48, flexShrink: 0 }}><SendRoundedIcon sx={{ transform: "rotate(180deg)" }} /></IconButton>
        </Box>
      </Box>
      {checkout && <Box component="section" aria-label="مراجعة الطلب وتأكيده" className="ai-waiter-checkout">
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
          <Typography component="h2" variant="h6">راجع طلبك، وعلى بركة الله</Typography>
          <Button onClick={() => setCheckout(false)} disabled={checkoutBusy}>متابعة المحادثة</Button>
        </Box>
        <CartDrawer close={() => setCheckout(false)} cashierMode={cashierMode} compact />
      </Box>}
      {!checkout && cartCount > 0 && <Button fullWidth variant="outlined" onClick={() => { void sendMessage("خلاص اعتمد الطلب"); }} disabled={!ready || busy || checkoutBusy} sx={{ mt: 1.5, fontWeight: 850 }}>راجع طلبك وأكّده</Button>}
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", mt: 1.5, lineHeight: 1.8 }}>عندك حساسية؟ تأكد من فريق المطعم عن المكونات والتلامس العرضي قبل الطلب.</Typography>
    </Box>
    <CustomerMenuBottomNav activePage="chat" canCallWaiter={!cashierMode && Boolean(tableNumber)} tableNumber={displayTable} />
    {selectedItem && <ItemDetailsDrawer open onClose={() => setSelectedItemId(null)} itemDetails={getCustomerItem(selectedItem)} onAdded={addedNotice} />}
    <Snackbar open={Boolean(notice)} autoHideDuration={2500} onClose={() => setNotice("")} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} sx={{ bottom: "96px !important" }}>
      <Alert severity="success" variant="filled" onClose={() => setNotice("")} sx={{ borderRadius: 2 }}>{notice}</Alert>
    </Snackbar>
  </Box>;
}
