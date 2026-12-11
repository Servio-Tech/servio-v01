import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Alert, Box, Button, Chip, CircularProgress, IconButton, Snackbar, TextField, Typography } from "@mui/material";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import CustomerPageHeader from "../components/menu/CustomerPageHeader";
import CustomerNavigation from "../components/menu/CustomerNavigation";
import AIWaiterProductCard from "../components/menu/AIWaiterProductCard";
import ItemDetailsDrawer from "../components/menu/ItemDetailsDrawer";
import CartDrawer from "../components/cart/CartDrawer";
import { useAIChat } from "../context/AIChatContext";
import { useCart } from "../context/CartContext";
import { useMenu } from "../context/MenuContext";
import { useTenant } from "../context/TenantContext";
import { useBranch } from "../context/BranchContext";
import { useCustomerCheckout } from "../context/CustomerCheckoutContext";
import { useLanguage } from "../context/LanguageContext";
import { buildCustomerPagePath } from "../utils/customerMenuNavigation.js";
import { buildAddonChoices, normalizeAddonLimit } from "../utils/menuItemOptions";
import { getCustomerItem, getFallbackWaiterResponse, isCheckoutIntent } from "../utils/aiWaiterCore.js";
import { requestAIWaiter } from "../utils/aiWaiterClient.js";
import { useWaiterMenu } from "../utils/useWaiterMenu.js";
import "./AIChatPage.css";

const AI_COPY = {
  ar: { quick: ["وش ترشّح لي؟", "أبي شيء سبايسي", "مشروب بارد", "شيء أقل من ٣٠ ريال"], eyebrow: "مساعدك على الطاولة", title: "وش تشتهي اليوم؟", subtitle: "اسألني عن المنيو، الترشيحات، أو خلّني أجهز لك ملخص الطلب.", connected: "متصل بالمنيو الحالية", waiting: "بانتظار الاتصال", loading: "نحمّل المنيو…", typing: "لحظة، أشوف لك شيء على ذوقك…", placeholder: "وش في خاطرك؟", messageLabel: "رسالتك للويتر الذكي", you: "أنت", assistant: "الويتر الذكي", restart: "بدء محادثة جديدة، دون مسح السلة", checkout: "أبشر! هذا ملخص سلتك وخيارات الدفع. راجعه، وإذا كل شيء تمام اضغط زر التأكيد. ما راح نرسل طلبك قبل تأكيدك.", emptyCart: "أبشر، بس سلتك لسى فاضية. اختر الصنف واضغط (+)، وبعدها أعرض لك الفاتورة عشان تأكد طلبك.", added: "أضفنا {name} لسلتك، بالعافية!", refresh: "إعادة المحاولة", warning: "تعذر تحديث المنيو. سلتك محفوظة، ونرجع نساعدك أول ما يتصل.", quickLabel: "اقتراحات لبدء المحادثة", invoiceLabel: "فاتورة الطلب وتأكيده", summary: "ملخص طلبك", review: "راجع الفاتورة قبل التأكيد", continue: "متابعة المحادثة", safety: "عندك حساسية؟ تأكد من فريق المطعم عن المكونات والتلامس العرضي قبل الطلب." },
  en: { quick: ["What do you recommend?", "I want something spicy", "A cold drink", "Something under 30 SAR"], eyebrow: "Your table assistant", title: "What are you craving today?", subtitle: "Ask about the menu, recommendations, or let me prepare your order summary.", connected: "Connected to the current menu", waiting: "Waiting for connection", loading: "Loading the menu…", typing: "One moment, I’m finding something for you…", placeholder: "What are you in the mood for?", messageLabel: "Your message to the smart waiter", you: "You", assistant: "Smart waiter", restart: "Start a new conversation without clearing the cart", checkout: "Here is your cart summary and checkout option. Review it and confirm when everything looks right. No order will be sent before you confirm.", emptyCart: "Your cart is empty. Choose an item first, then I’ll show you the invoice to review.", added: "Added {name} to your cart. Enjoy!", refresh: "Retry", warning: "The menu could not be refreshed. Your cart is safe; I’ll be ready when the connection returns.", quickLabel: "Suggestions to start the conversation", invoiceLabel: "Order invoice and confirmation", summary: "Your order summary", review: "Review the invoice before confirming", continue: "Continue chatting", safety: "Have an allergy? Confirm ingredients and cross-contact with the restaurant team before ordering." },
  ur: { quick: ["آپ کیا تجویز کرتے ہیں؟", "مجھے تیز مرچ والا کچھ چاہیے", "ٹھنڈا مشروب", "30 ریال سے کم کچھ"], eyebrow: "آپ کا ٹیبل اسسٹنٹ", title: "آج آپ کیا کھانا چاہتے ہیں؟", subtitle: "مینو اور تجاویز کے بارے میں پوچھیں، یا آرڈر کا خلاصہ بنوائیں۔", connected: "موجودہ مینو سے منسلک", waiting: "کنکشن کا انتظار", loading: "مینو لوڈ ہو رہا ہے…", typing: "ایک لمحہ، آپ کے لیے کچھ دیکھتا ہوں…", placeholder: "آپ کا دل کیا چاہتا ہے؟", messageLabel: "اسسٹنٹ کے لیے آپ کا پیغام", you: "آپ", assistant: "سمارٹ ویٹر", restart: "کارٹ صاف کیے بغیر نئی گفتگو", checkout: "یہ آپ کی ٹوکری کا خلاصہ ہے۔ جائزہ لیں اور تصدیق کریں؛ آپ کی تصدیق کے بغیر آرڈر نہیں بھیجا جائے گا۔", emptyCart: "آپ کی ٹوکری خالی ہے۔ پہلے کوئی چیز منتخب کریں، پھر میں رسید دکھاؤں گا۔", added: "{name} ٹوکری میں شامل کر دیا۔", refresh: "دوبارہ کوشش", warning: "مینو تازہ نہیں ہو سکا۔ آپ کی ٹوکری محفوظ ہے۔", quickLabel: "گفتگو شروع کرنے کی تجاویز", invoiceLabel: "آرڈر اور تصدیق", summary: "آرڈر کا خلاصہ", review: "تصدیق سے پہلے رسید دیکھیں", continue: "گفتگو جاری رکھیں", safety: "الرجی ہے؟ آرڈر سے پہلے عملے سے اجزا اور کراس کنٹیکٹ کی تصدیق کریں۔" },
  fil: { quick: ["Ano ang mairerekomenda mo?", "Gusto ko ng maanghang", "Malamig na inumin", "Mas mababa sa 30 SAR"], eyebrow: "Iyong table assistant", title: "Ano ang gusto mo ngayon?", subtitle: "Magtanong tungkol sa menu at mga rekomendasyon, o humingi ng buod ng order.", connected: "Nakakonekta sa kasalukuyang menu", waiting: "Naghihintay ng koneksyon", loading: "Nilo-load ang menu…", typing: "Sandali, naghahanap ako para sa iyo…", placeholder: "Ano ang gusto mo?", messageLabel: "Mensahe sa smart waiter", you: "Ikaw", assistant: "Smart waiter", restart: "Bagong usapan nang hindi binubura ang cart", checkout: "Narito ang buod ng cart. Suriin at kumpirmahin; walang order na ipapadala bago ang iyong kumpirmasyon.", emptyCart: "Walang laman ang cart. Pumili muna ng item at ipapakita ko ang invoice.", added: "Idinagdag ang {name} sa cart mo.", refresh: "Subukan muli", warning: "Hindi na-refresh ang menu. Ligtas ang cart mo.", quickLabel: "Mga mungkahing panimula", invoiceLabel: "Invoice at kumpirmasyon ng order", summary: "Buod ng order", review: "Suriin ang invoice bago kumpirmahin", continue: "Magpatuloy sa usapan", safety: "May allergy? Kumpirmahin ang mga sangkap at cross-contact sa staff bago umorder." },
  id: { quick: ["Apa rekomendasimu?", "Saya ingin yang pedas", "Minuman dingin", "Sesuatu di bawah 30 SAR"], eyebrow: "Asisten meja Anda", title: "Apa yang ingin Anda santap?", subtitle: "Tanyakan menu dan rekomendasi, atau minta ringkasan pesanan.", connected: "Terhubung ke menu terbaru", waiting: "Menunggu koneksi", loading: "Memuat menu…", typing: "Sebentar, saya carikan untuk Anda…", placeholder: "Anda ingin apa?", messageLabel: "Pesan Anda untuk pelayan pintar", you: "Anda", assistant: "Pelayan pintar", restart: "Mulai percakapan baru tanpa menghapus keranjang", checkout: "Berikut ringkasan keranjang Anda. Tinjau dan konfirmasi; pesanan tidak dikirim sebelum Anda mengonfirmasi.", emptyCart: "Keranjang Anda kosong. Pilih item dulu, lalu saya tampilkan tagihannya.", added: "{name} ditambahkan ke keranjang.", refresh: "Coba lagi", warning: "Menu tidak dapat diperbarui. Keranjang Anda aman.", quickLabel: "Saran untuk memulai percakapan", invoiceLabel: "Tagihan dan konfirmasi pesanan", summary: "Ringkasan pesanan", review: "Tinjau tagihan sebelum mengonfirmasi", continue: "Lanjutkan percakapan", safety: "Punya alergi? Konfirmasikan bahan dan kontak silang dengan staf sebelum memesan." },
  tr: { quick: ["Ne önerirsin?", "Baharatlı bir şey istiyorum", "Soğuk içecek", "30 SAR altında bir şey"], eyebrow: "Masa asistanınız", title: "Bugün ne yemek istersiniz?", subtitle: "Menü ve öneriler hakkında sorun veya sipariş özetinizi hazırlamamı isteyin.", connected: "Güncel menüye bağlı", waiting: "Bağlantı bekleniyor", loading: "Menü yükleniyor…", typing: "Bir saniye, sizin için bakıyorum…", placeholder: "Canınız ne çekiyor?", messageLabel: "Akıllı garsona mesajınız", you: "Siz", assistant: "Akıllı garson", restart: "Sepeti silmeden yeni sohbet başlat", checkout: "Sepet özetiniz burada. İnceleyip onaylayın; siz onaylamadan sipariş gönderilmez.", emptyCart: "Sepetiniz boş. Önce bir ürün seçin, sonra faturayı göstereyim.", added: "{name} sepete eklendi.", refresh: "Tekrar dene", warning: "Menü yenilenemedi. Sepetiniz güvende.", quickLabel: "Sohbeti başlatma önerileri", invoiceLabel: "Sipariş faturası ve onayı", summary: "Sipariş özeti", review: "Onaylamadan önce faturayı inceleyin", continue: "Sohbete devam et", safety: "Alerjiniz var mı? Sipariş vermeden önce malzemeleri ve çapraz teması personelle doğrulayın." },
};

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
  const { language } = useLanguage();
  const { cartItems, addToCart, setTable } = useCart();
  const { items, categoriesList, menuLoading, menuError, menuRefreshing, refreshMenu } = useMenu();
  const { scope, messages, appendMessage, checkout, setCheckout, resetChat } = useAIChat();
  const location = useLocation();
  const navigate = useNavigate();
  const cashierMode = new URLSearchParams(location.search).get("cashier") === "1";
  const copy = AI_COPY[language] || AI_COPY.en;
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
        appendMessage({ role: "assistant", content: cartItems.length ? copy.checkout : copy.emptyCart, item_ids: [] }, expectedScope);
      setCheckout(cartItems.length > 0);
      pendingRef.current = null;
      return;
    }
    setBusy(true);
    try {
      const result = await requestAIWaiter({ slug, branchSlug, language, messages: [...messages, userMessage], items: waiterItems, categories: categoriesList, signal: controller.signal });
      if (controller.signal.aborted) return;
      // Prices and cards always resolve from the latest menu, never from model text.
      const currentItems = menuRef.current.items;
      if (menuRef.current.revision !== expectedMenuRevision) {
        const currentFallback = getFallbackWaiterResponse(text, currentItems, menuRef.current.categoriesList, language);
        appendMessage({ role: "assistant", content: currentFallback.reply, item_ids: currentFallback.item_ids, mode: "fallback" }, expectedScope);
        return;
      }
      const availableIds = new Set(currentItems.filter((item) => item.available === true).map((item) => String(item.id)));
      const response = result.mode === "fallback"
        ? getFallbackWaiterResponse(text, currentItems, menuRef.current.categoriesList, language)
        : result;
      appendMessage({ role: "assistant", content: response.reply, item_ids: response.item_ids.filter((id) => availableIds.has(String(id))), mode: response.mode }, expectedScope);
    } catch {
      if (!controller.signal.aborted) {
        const fallback = getFallbackWaiterResponse(text, menuRef.current.items, menuRef.current.categoriesList, language);
        appendMessage({ role: "assistant", content: fallback.reply, item_ids: fallback.item_ids, mode: "fallback" }, expectedScope);
      }
    } finally {
      if (pendingRef.current === controller) { pendingRef.current = null; setBusy(false); }
    }
  };

  const addedNotice = (name) => setNotice(copy.added.replace("{name}", name));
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
      <CustomerNavigation activePage="chat" canCallWaiter={!cashierMode && Boolean(tableNumber)} tableNumber={displayTable} />
      <Box className="customer-page-hero ai-waiter-hero">
        <Box className="customer-page-hero-icon ai-waiter-hero-icon" aria-hidden="true">✦</Box>
        <Box className="customer-page-hero-copy">
          <Typography variant="overline">{copy.eyebrow}</Typography>
          <Typography variant="h4" component="h1">{copy.title}</Typography>
          <Typography color="text.secondary">{copy.subtitle}</Typography>
        </Box>
      </Box>
      <Box className="ai-waiter-panel">
        <Box className="ai-waiter-toolbar">
          <Box className="ai-waiter-toolbar-status"><span className={`ai-waiter-status-dot${ready ? " is-ready" : ""}`} /><Typography variant="caption">{menuLoading ? copy.loading : ready ? copy.connected : copy.waiting}</Typography></Box>
          <Box className="ai-waiter-toolbar-actions">
            {cartCount > 0 && <Button size="small" startIcon={<ShoppingBagOutlinedIcon />} onClick={openCart} disabled={checkoutBusy}>{cartCount}</Button>}
            <IconButton onClick={clearConversation} disabled={checkoutBusy} aria-label={copy.restart}><RestartAltRoundedIcon /></IconButton>
          </Box>
        </Box>
        {menuError && <Alert severity="warning" action={<Button color="inherit" onClick={() => { void refreshMenu(); }}>{copy.refresh}</Button>}>{copy.warning}</Alert>}
        <Box role="log" aria-label={copy.assistant} aria-live="polite" aria-relevant="additions" className="ai-waiter-log">
          {messages.map((message) => <Box key={message.id} className={`ai-waiter-message ${message.role === "user" ? "is-user" : "is-assistant"}`}>
            <Typography className="ai-waiter-speaker" variant="caption">{message.role === "user" ? copy.you : copy.assistant}</Typography>
            <Box className="ai-waiter-bubble"><Typography sx={{ lineHeight: 1.9, fontSize: ".94rem", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message.content}</Typography>
              {message.mode === "fallback" && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>اقتراح سريع من المنيو — الاتصال الذكي غير متاح الآن.</Typography>}
            </Box>
            {!!message.item_ids?.length && <Box className="ai-waiter-products">{message.item_ids.map((id) => {
              const item = items.find((entry) => String(entry.id) === String(id) && entry.available === true);
              return item ? <AIWaiterProductCard key={id} item={item} onAdd={addItem} disabled={!ready || menuRefreshing || checkoutBusy} /> : null;
            })}</Box>}
          </Box>)}
          {busy && <Box role="status" className="ai-waiter-typing"><CircularProgress size={14} /><span>{copy.typing}</span></Box>}
          {checkout && <Box component="section" aria-label={copy.invoiceLabel} className="ai-waiter-inline-checkout">
            <Box className="ai-waiter-inline-checkout-heading">
              <Box>
                <Typography variant="overline">{copy.summary}</Typography>
                <Typography component="h2" variant="h6">{copy.review}</Typography>
              </Box>
              <Button size="small" onClick={() => setCheckout(false)} disabled={checkoutBusy}>{copy.continue}</Button>
            </Box>
            <CartDrawer close={() => setCheckout(false)} cashierMode={cashierMode} compact />
          </Box>}
          <div ref={endRef} />
        </Box>
        {!checkout && <Box className="ai-waiter-quick-questions" aria-label={copy.quickLabel}>{copy.quick.map((question) => <Chip key={question} label={question} onClick={() => { void sendMessage(question); }} disabled={!ready || busy || checkoutBusy} variant="outlined" />)}</Box>}
        <Box component="form" className="ai-waiter-composer" onSubmit={(event) => { event.preventDefault(); void sendMessage(input); }}>
          <TextField value={input} onChange={(event) => setInput(event.target.value.slice(0, 1000))} placeholder={copy.placeholder} fullWidth multiline maxRows={3} disabled={!ready || checkoutBusy}
            slotProps={{ htmlInput: { maxLength: 1000, "aria-label": copy.messageLabel } }}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendMessage(input); } }} />
          <IconButton type="submit" aria-label="إرسال الرسالة" disabled={!input.trim() || !ready || busy || checkoutBusy} sx={{ bgcolor: "primary.main", color: "primary.contrastText", borderRadius: 2, width: 48, height: 48, flexShrink: 0 }}><SendRoundedIcon sx={{ transform: "rotate(180deg)" }} /></IconButton>
        </Box>
      </Box>
    <Typography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", mt: 1.5, lineHeight: 1.8 }}>{copy.safety}</Typography>
    </Box>
    {selectedItem && <ItemDetailsDrawer open onClose={() => setSelectedItemId(null)} itemDetails={getCustomerItem(selectedItem)} onAdded={addedNotice} />}
    <Snackbar open={Boolean(notice)} autoHideDuration={2500} onClose={() => setNotice("")} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} sx={{ bottom: "96px !important" }}>
      <Alert severity="success" variant="filled" onClose={() => setNotice("")} sx={{ borderRadius: 2 }}>{notice}</Alert>
    </Snackbar>
  </Box>;
}
