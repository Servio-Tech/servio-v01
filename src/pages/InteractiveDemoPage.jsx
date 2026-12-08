import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import BakeryDiningRoundedIcon from "@mui/icons-material/BakeryDiningRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CoffeeRoundedIcon from "@mui/icons-material/CoffeeRounded";
import FastfoodRoundedIcon from "@mui/icons-material/FastfoodRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import RestaurantMenuRoundedIcon from "@mui/icons-material/RestaurantMenuRounded";
import RoomServiceRoundedIcon from "@mui/icons-material/RoomServiceRounded";
import ShoppingBagRoundedIcon from "@mui/icons-material/ShoppingBagRounded";
import StorefrontRoundedIcon from "@mui/icons-material/StorefrontRounded";
import { Link as RouterLink } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext";
import "./InteractiveDemoPage.css";

const SAMPLE_ITEMS = [
  { id: "coffee", name: "قهوة اليوم", nameEn: "House coffee", description: "تحميص يومي بطابع متوازن", descriptionEn: "A balanced daily roast", price: 14, category: "drinks", icon: CoffeeRoundedIcon },
  { id: "latte", name: "لاتيه بارد", nameEn: "Iced latte", description: "إسبريسو مع حليب بارد", descriptionEn: "Espresso with chilled milk", price: 18, category: "drinks", icon: CoffeeRoundedIcon },
  { id: "croissant", name: "كرواسون زبدة", nameEn: "Butter croissant", description: "مخبوز طازجًا كل صباح", descriptionEn: "Freshly baked each morning", price: 12, category: "bakery", icon: BakeryDiningRoundedIcon },
  { id: "toast", name: "توست الأفوكادو", nameEn: "Avocado toast", description: "اختيار خفيف لوجبتك", descriptionEn: "A light choice for your meal", price: 24, category: "food", icon: FastfoodRoundedIcon },
];

const COPY = {
  ar: {
    back: "الرئيسية", eyebrow: "جرّب SERVIO بنفسك", title: "منيو تجريبي.\nوتدفق طلب من البداية للنهاية.", intro: "تصفّح كأنك على طاولة في المقهى. أرسل طلبًا تجريبيًا، ثم شاهده يصل إلى شاشة الفريق.", sample: "بيانات تجريبية — لا يتم إرسال طلب حقيقي", customer: "تجربة العميل", team: "شاشة الفريق", table: "طاولة 12", reset: "إعادة التجربة", menu: "قائمة اليوم", menuNote: "أصناف للعرض والتجربة فقط", all: "الكل", drinks: "مشروبات", bakery: "مخبوزات", food: "وجبات", add: "أضف", cart: "طلبك", cartEmpty: "لم تضف أصنافًا بعد", cartHint: "اختر صنفًا من القائمة لتبدأ", subtotal: "المجموع التجريبي", send: "إرسال الطلب التجريبي", orderSent: "تم إرسال الطلب التجريبي", sent: "وصل الطلب إلى فريق المقهى التجريبي", track: "حالة الطلب", status: ["تم الاستلام", "قيد التجهيز", "جاهز للاستلام"], call: "اطلب مساعدة الموظف", callDone: "تم إرسال النداء", callSent: "تم إرسال نداء تجريبي إلى الفريق", demoOrder: "طلب تجريبي", orderEmpty: "لا توجد طلبات تجريبية بعد", orderEmptyHint: "أرسل طلبًا من تبويب تجربة العميل ليظهر هنا", next: "تحديث حالة الطلب", allDone: "اكتملت الرحلة التجريبية", videoTitle: "شاهد استعراض SERVIO", videoText: "فيديو تعريفي سريع يمرّ على أبرز مزايا المنصة. التجربة التفاعلية أعلاه تعمل دون اتصال ببيانات حقيقية.", videoLabel: "استعراض مرئي لمدة 41 ثانية", footer: "هل تريد إعداد SERVIO لمطعمك؟", start: "ابدأ التجربة", demoBadge: "ديمو مباشر", loadingVideo: "متصفحك لا يدعم تشغيل الفيديو.", currency: "ر.س", item: "صنف", items: "أصناف", sampleCafe: "مقهى التجربة", total: "الإجمالي", waiterCall: "طلب مساعدة من الطاولة 12", cashDesk: "منطقة الكاشير", orderNumber: "طلب #D-204",
  },
  en: {
    back: "Home", eyebrow: "Try SERVIO for yourself", title: "A sample menu.\nA sample order from start to finish.", intro: "Browse as if you were seated at the cafe. Send a sample order, then watch it reach the team screen.", sample: "Sample data — no real order is sent", customer: "Guest experience", team: "Team screen", table: "Table 12", reset: "Restart demo", menu: "Today’s menu", menuNote: "Sample items for this demo", all: "All", drinks: "Drinks", bakery: "Bakery", food: "Food", add: "Add", cart: "Your order", cartEmpty: "Nothing added yet", cartHint: "Choose an item to get started", subtotal: "Sample subtotal", send: "Send sample order", orderSent: "Sample order sent", sent: "Order received by the sample cafe team", track: "Order status", status: ["Received", "Preparing", "Ready for pickup"], call: "Call a team member", callDone: "Call sent", callSent: "Sample service call sent to the team", demoOrder: "Sample order", orderEmpty: "No sample orders yet", orderEmptyHint: "Send an order in the guest tab to see it here", next: "Update order status", allDone: "Sample journey complete", videoTitle: "Watch the SERVIO overview", videoText: "A short introduction to the platform’s main features. The interactive demo above does not connect to live data.", videoLabel: "41-second product overview", footer: "Ready to set up SERVIO for your restaurant?", start: "Start your trial", demoBadge: "Interactive demo", loadingVideo: "Your browser does not support video playback.", currency: "SAR", item: "item", items: "items", sampleCafe: "Demo cafe", total: "Total", waiterCall: "Service call from Table 12", cashDesk: "Cashier station", orderNumber: "Order #D-204",
  },
};

function formatPrice(value, language, currency) {
  const formatted = new Intl.NumberFormat(language === "ar" ? "ar-SA" : "en-US", { maximumFractionDigits: 0 }).format(value);
  return `${formatted} ${currency}`;
}

export default function InteractiveDemoPage() {
  const { language } = useLanguage();
  const ar = language !== "en";
  const c = COPY[ar ? "ar" : "en"];
  const [view, setView] = useState("customer");
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState({});
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderStage, setOrderStage] = useState(0);
  const [callSent, setCallSent] = useState(false);

  const visibleItems = SAMPLE_ITEMS.filter((item) => category === "all" || item.category === category);
  const cartItems = useMemo(() => SAMPLE_ITEMS.filter((item) => cart[item.id] > 0), [cart]);
  const count = cartItems.reduce((sum, item) => sum + cart[item.id], 0);
  const total = cartItems.reduce((sum, item) => sum + item.price * cart[item.id], 0);
  const nextStage = Math.min(orderStage + 1, c.status.length - 1);

  const adjustItem = (id, amount) => {
    setCart((current) => {
      const next = { ...current, [id]: Math.max(0, (current[id] || 0) + amount) };
      if (next[id] === 0) delete next[id];
      return next;
    });
  };

  const resetDemo = () => {
    setView("customer");
    setCategory("all");
    setCart({});
    setOrderPlaced(false);
    setOrderStage(0);
    setCallSent(false);
  };

  return (
    <Box className="servio-demo" dir={ar ? "rtl" : "ltr"}>
      <Box component="header" className="servio-demo-header">
        <Container maxWidth="lg" className="servio-demo-header-inner">
          <Stack direction="row" spacing={1} alignItems="center" component={RouterLink} to="/" className="servio-demo-brand">
            <Box component="img" src="/logo192.png" alt="" />
            <Box><strong>SERVIO</strong><small>{c.demoBadge}</small></Box>
          </Stack>
          <Button component={RouterLink} to="/" color="inherit" startIcon={<ArrowBackRoundedIcon sx={{ transform: ar ? "none" : "rotate(180deg)" }} />} className="servio-demo-back">
            {c.back}
          </Button>
        </Container>
      </Box>

      <Box component="main">
        <Container maxWidth="lg" className="servio-demo-main">
          <Stack className="servio-demo-intro" spacing={1.5}>
            <Chip size="small" label={c.eyebrow} className="servio-demo-eyebrow" />
            <Typography component="h1" className="servio-demo-title">{c.title.split("\n").map((line, index) => <span key={line} className={index ? "accent" : ""}>{line}</span>)}</Typography>
            <Typography className="servio-demo-lead">{c.intro}</Typography>
            <Alert severity="info" icon={<CheckCircleRoundedIcon />} className="servio-demo-sample-note">{c.sample}</Alert>
          </Stack>

          <Box className="servio-demo-workspace">
            <Box className="servio-demo-toolbar">
              <Box role="group" aria-label={ar ? "اختر طريقة عرض الديمو" : "Choose demo view"} className="servio-demo-tabs">
                <button type="button" aria-pressed={view === "customer"} onClick={() => setView("customer")}>
                  <RestaurantMenuRoundedIcon />{c.customer}
                </button>
                <button type="button" aria-pressed={view === "team"} onClick={() => setView("team")}>
                  <StorefrontRoundedIcon />{c.team}{orderPlaced && <span className="servio-demo-tab-count">1</span>}
                </button>
              </Box>
              <Stack direction="row" spacing={1} alignItems="center" className="servio-demo-toolbar-meta">
                <Chip size="small" icon={<ShoppingBagRoundedIcon />} label={c.table} className="servio-demo-table-chip" />
                <IconButton aria-label={c.reset} onClick={resetDemo} className="servio-demo-reset"><ReplayRoundedIcon /></IconButton>
              </Stack>
            </Box>

            {view === "customer" ? (
              <Box className="servio-demo-customer-layout">
                <Box className="servio-demo-menu-panel">
                  <Stack direction="row" justifyContent="space-between" alignItems="center" className="servio-demo-menu-heading">
                    <Box><Typography component="h2">{c.sampleCafe}</Typography><Typography variant="body2">{c.menu}</Typography></Box>
                    <Box className="servio-demo-cafe-icon"><StorefrontRoundedIcon /></Box>
                  </Stack>
                  <Divider />
                  <Stack direction="row" spacing={1} className="servio-demo-categories" role="group" aria-label={ar ? "تصنيف الأصناف" : "Menu categories"}>
                    {[["all", c.all], ["drinks", c.drinks], ["bakery", c.bakery], ["food", c.food]].map(([id, label]) => (
                      <button type="button" key={id} className={category === id ? "is-active" : ""} aria-pressed={category === id} onClick={() => setCategory(id)}>{label}</button>
                    ))}
                  </Stack>
                  <Typography className="servio-demo-menu-note">{c.menuNote}</Typography>
                  <Box className="servio-demo-products">
                    {visibleItems.map((item) => {
                      const ItemIcon = item.icon;
                      return <Box component="article" key={item.id} className="servio-demo-product">
                        <Box className={`servio-demo-product-icon icon-${item.category}`}><ItemIcon /></Box>
                        <Box className="servio-demo-product-copy"><strong>{ar ? item.name : item.nameEn}</strong><span>{ar ? item.description : item.descriptionEn}</span><b>{formatPrice(item.price, language, c.currency)}</b></Box>
                        <Button aria-label={`${c.add} ${ar ? item.name : item.nameEn}`} disabled={orderPlaced} onClick={() => adjustItem(item.id, 1)} className="servio-demo-add"><AddRoundedIcon />{c.add}</Button>
                      </Box>;
                    })}
                  </Box>
                  {callSent && <Alert severity="success" className="servio-demo-inline-alert">{c.callSent}</Alert>}
                  <Button variant="outlined" disabled={callSent} startIcon={<RoomServiceRoundedIcon />} onClick={() => setCallSent(true)} className="servio-demo-call">{callSent ? c.callDone : c.call}</Button>
                </Box>

                <Box component="aside" aria-label={c.cart} className="servio-demo-order-panel">
                  <Stack direction="row" justifyContent="space-between" alignItems="center" className="servio-demo-order-title">
                    <Typography component="h2">{c.cart}</Typography>
                    {count > 0 && <Chip size="small" label={`${count} ${count === 1 ? c.item : c.items}`} />}
                  </Stack>
                  {cartItems.length === 0 ? (
                    <Box className="servio-demo-empty-cart"><ShoppingBagRoundedIcon /><strong>{c.cartEmpty}</strong><span>{c.cartHint}</span></Box>
                  ) : (
                    <Stack className="servio-demo-cart-lines" spacing={1.2}>
                      {cartItems.map((item) => <Box key={item.id} className="servio-demo-cart-line">
                        <Box><strong>{ar ? item.name : item.nameEn}</strong><span>{formatPrice(item.price * cart[item.id], language, c.currency)}</span></Box>
                        <Stack direction="row" alignItems="center" spacing={0.5} className="servio-demo-quantity">
                          <IconButton size="small" disabled={orderPlaced} aria-label={ar ? "تقليل الكمية" : "Decrease quantity"} onClick={() => adjustItem(item.id, -1)}><RemoveRoundedIcon fontSize="small" /></IconButton>
                          <span>{cart[item.id]}</span>
                          <IconButton size="small" disabled={orderPlaced} aria-label={ar ? "زيادة الكمية" : "Increase quantity"} onClick={() => adjustItem(item.id, 1)}><AddRoundedIcon fontSize="small" /></IconButton>
                        </Stack>
                      </Box>)}
                      <Divider />
                      <Box className="servio-demo-total"><span>{c.subtotal}</span><strong>{formatPrice(total, language, c.currency)}</strong></Box>
                      <Button variant="contained" disabled={!count || orderPlaced} onClick={() => { setOrderPlaced(true); setOrderStage(0); }} className="servio-demo-submit">{orderPlaced ? c.orderSent : c.send}</Button>
                    </Stack>
                  )}

                  {orderPlaced && <Box className="servio-demo-tracking">
                    <Alert severity="success">{c.sent}</Alert>
                    <Typography component="h3">{c.track} · {c.orderNumber}</Typography>
                    <Box className="servio-demo-status-list">
                      {c.status.map((label, index) => <Box key={label} className={`servio-demo-status ${index <= orderStage ? "is-complete" : ""}`}>
                        <span className="servio-demo-status-dot">{index < orderStage ? <CheckCircleRoundedIcon /> : index + 1}</span><span>{label}</span>
                      </Box>)}
                    </Box>
                    {orderStage === c.status.length - 1 && <Typography className="servio-demo-complete">{c.allDone}</Typography>}
                  </Box>}
                </Box>
              </Box>
            ) : (
              <Box className="servio-demo-team-view">
                <Stack direction="row" justifyContent="space-between" alignItems="center" className="servio-demo-team-head">
                  <Box><Typography component="h2">{c.cashDesk}</Typography><Typography variant="body2">{c.demoOrder}</Typography></Box>
                  <Chip size="small" label={orderPlaced ? c.status[orderStage] : c.demoBadge} className={orderPlaced ? "servio-demo-live-chip" : "servio-demo-sample-chip"} />
                </Stack>
                {orderPlaced ? <Box className="servio-demo-team-order">
                  <Stack direction="row" justifyContent="space-between" alignItems="center"><strong>{c.orderNumber}</strong><span>{c.table}</span></Stack>
                  <Divider />
                  {cartItems.map((item) => <Box key={item.id} className="servio-demo-team-line"><span>{cart[item.id]}× {ar ? item.name : item.nameEn}</span><b>{formatPrice(item.price * cart[item.id], language, c.currency)}</b></Box>)}
                  <Divider />
                  <Box className="servio-demo-team-total"><span>{c.total}</span><strong>{formatPrice(total, language, c.currency)}</strong></Box>
                  {callSent && <Alert severity="warning" icon={<RoomServiceRoundedIcon />}>{c.waiterCall}</Alert>}
                  <Button fullWidth variant="contained" disabled={orderStage === c.status.length - 1} onClick={() => setOrderStage(nextStage)} className="servio-demo-submit">{orderStage === c.status.length - 1 ? c.allDone : c.next}</Button>
                  <Typography className="servio-demo-status-hint">{c.track}: {c.status[orderStage]}</Typography>
                </Box> : (
                  <Box className="servio-demo-team-empty"><ShoppingBagRoundedIcon /><strong>{c.orderEmpty}</strong><span>{c.orderEmptyHint}</span></Box>
                )}
                {!orderPlaced && callSent && <Alert severity="warning" icon={<RoomServiceRoundedIcon />} className="servio-demo-team-call">{c.waiterCall}</Alert>}
              </Box>
            )}
          </Box>

          <Box component="section" className="servio-demo-video-section">
            <Box className="servio-demo-video-copy"><Chip size="small" label={c.videoLabel} /><Typography component="h2">{c.videoTitle}</Typography><Typography>{c.videoText}</Typography></Box>
            <Box className="servio-demo-video-frame"><video controls playsInline preload="metadata" poster="/demo/servio-overview-poster.jpg" aria-label={c.videoTitle}>
              <source src="/demo/servio-overview.mp4" type="video/mp4" />{c.loadingVideo}
            </video></Box>
          </Box>

          <Box component="section" className="servio-demo-footer-cta">
            <Typography component="h2">{c.footer}</Typography>
            <Button component={RouterLink} to="/register" variant="contained" endIcon={<ArrowBackRoundedIcon sx={{ transform: ar ? "none" : "rotate(180deg)" }} />}>{c.start}</Button>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}
