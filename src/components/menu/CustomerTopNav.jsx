import RestaurantMenuOutlinedIcon from "@mui/icons-material/RestaurantMenuOutlined";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RoomServiceOutlinedIcon from "@mui/icons-material/RoomServiceOutlined";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import { useLocation, useNavigate } from "react-router-dom";
import { useLanguage } from "../../context/LanguageContext";
import { useTenant } from "../../context/TenantContext";
import { useBranch } from "../../context/BranchContext";
import { useCart } from "../../context/CartContext";
import { getRecentCustomerOrders } from "../../utils/customerTracking";
import { getMenuDesign } from "../../utils/menuDesign";
import {
  buildCustomerMenuPath,
  buildCustomerMenuTrackingTarget,
  buildCustomerPagePath,
  preserveCustomerContext,
} from "../../utils/customerMenuNavigation.js";

export default function CustomerTopNav({ activePage = "menu", canCallWaiter = false, tableNumber: pageTableNumber }) {
  const { language } = useLanguage();
  const { slug, tableNumber: routeTableNumber, storeInfo } = useTenant();
  const { branchSlug } = useBranch();
  const { cartItems = [] } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const isEnglish = language === "en";
  const navCopy = {
    ar: { menu: "المنيو", cart: "السلة", chat: "مساعد", track: "التتبع", service: "المساعدة", aria: "تنقل العميل" },
    en: { menu: "Menu", cart: "Cart", chat: "Assist", track: "Track", service: "Help", aria: "Customer navigation" },
    ur: { menu: "مینو", cart: "کارٹ", chat: "مددگار", track: "ٹریک", service: "مدد", aria: "صارف کی نیویگیشن" },
    fil: { menu: "Menu", cart: "Cart", chat: "Tulong", track: "Subaybay", service: "Tulong", aria: "Navigation ng customer" },
    id: { menu: "Menu", cart: "Keranjang", chat: "Asisten", track: "Lacak", service: "Bantuan", aria: "Navigasi pelanggan" },
    tr: { menu: "Menü", cart: "Sepet", chat: "Asistan", track: "Takip", service: "Yardım", aria: "Müşteri navigasyonu" },
  }[language] || {};
  const navigationSearch = new URLSearchParams(location.search);
  navigationSearch.set("lang", language);
  const customerSearch = `?${navigationSearch.toString()}`;
  const menuDesign = getMenuDesign(storeInfo?.menu_design);
  const tableNumber = pageTableNumber ?? routeTableNumber;
  const latestOrder = getRecentCustomerOrders(slug, branchSlug, Date.now(), tableNumber)[0] || null;
  const canRequestService = canCallWaiter && Boolean(tableNumber) && !/^(cashier|كاشير)$/i.test(String(tableNumber).trim());
  const items = [
    { key: "menu", label: navCopy.menu, icon: <RestaurantMenuOutlinedIcon />, path: buildCustomerMenuPath(slug, tableNumber, customerSearch) },
    { key: "cart", label: navCopy.cart, icon: <ShoppingBagOutlinedIcon />, path: buildCustomerPagePath("cart", slug, tableNumber, customerSearch), count: cartItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0) },
    { key: "chat", label: navCopy.chat, icon: <ChatBubbleOutlineRoundedIcon />, path: buildCustomerPagePath("chat", slug, tableNumber, customerSearch) },
    { key: "track", label: navCopy.track, icon: <ReceiptLongOutlinedIcon /> },
    ...(canRequestService ? [{ key: "service", label: navCopy.service, icon: <RoomServiceOutlinedIcon />, path: buildCustomerPagePath("service", slug, tableNumber, customerSearch) }] : []),
  ];

  const openTracking = () => {
    const target = buildCustomerMenuTrackingTarget(slug, latestOrder, tableNumber);
    navigate(preserveCustomerContext(target.path, customerSearch), target.state ? { state: target.state } : undefined);
  };

  return (
    <nav className={`customer-top-nav customer-top-nav--${menuDesign.style} customer-top-nav--${menuDesign.navPlacement}`} style={{ "--customer-nav-count": items.length }} aria-label={isEnglish ? "Customer navigation" : "تنقل العميل"}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          className={`customer-top-nav-item${activePage === item.key ? " is-active" : ""}`}
          onClick={() => item.key === "track" ? openTracking() : item.key !== activePage && navigate(item.path)}
          aria-current={activePage === item.key ? "page" : undefined}
        >
          {item.icon}
          <span>{item.label}</span>
          {item.count > 0 && <strong className="customer-top-nav-count" aria-label={`${item.count}`}>{item.count > 99 ? "99+" : item.count}</strong>}
        </button>
      ))}
    </nav>
  );
}
