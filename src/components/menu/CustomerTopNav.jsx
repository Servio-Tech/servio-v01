import RestaurantMenuOutlinedIcon from "@mui/icons-material/RestaurantMenuOutlined";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RoomServiceOutlinedIcon from "@mui/icons-material/RoomServiceOutlined";
import { useLocation, useNavigate } from "react-router-dom";
import { useCart } from "../../context/CartContext";
import { useLanguage } from "../../context/LanguageContext";
import { useTenant } from "../../context/TenantContext";
import { useBranch } from "../../context/BranchContext";
import { getRecentCustomerOrders } from "../../utils/customerTracking";
import {
  buildCustomerMenuPath,
  buildCustomerMenuTrackingTarget,
  buildCustomerPagePath,
  preserveCustomerContext,
} from "../../utils/customerMenuNavigation.js";

export default function CustomerTopNav({ activePage = "menu", canCallWaiter = false, tableNumber: pageTableNumber }) {
  const { cartItems } = useCart();
  const { language } = useLanguage();
  const { slug, tableNumber: routeTableNumber } = useTenant();
  const { branchSlug } = useBranch();
  const navigate = useNavigate();
  const location = useLocation();
  const isEnglish = language === "en";
  const tableNumber = pageTableNumber ?? routeTableNumber;
  const itemCount = cartItems.reduce((count, item) => count + Number(item.quantity || 0), 0);
  const latestOrder = getRecentCustomerOrders(slug, branchSlug, Date.now(), tableNumber)[0] || null;
  const canRequestService = canCallWaiter && Boolean(tableNumber) && !/^(cashier|كاشير)$/i.test(String(tableNumber).trim());
  const items = [
    { key: "menu", label: isEnglish ? "Menu" : "المنيو", icon: <RestaurantMenuOutlinedIcon />, path: buildCustomerMenuPath(slug, tableNumber, location.search) },
    { key: "chat", label: isEnglish ? "AI waiter" : "الويتر الذكي", icon: <ChatBubbleOutlineRoundedIcon />, path: buildCustomerPagePath("chat", slug, tableNumber, location.search) },
    { key: "track", label: isEnglish ? "Track" : "التتبع", icon: <ReceiptLongOutlinedIcon /> },
    ...(canRequestService ? [{ key: "service", label: isEnglish ? "Help" : "المساعدة", icon: <RoomServiceOutlinedIcon />, path: buildCustomerPagePath("service", slug, tableNumber, location.search) }] : []),
  ];

  const openTracking = () => {
    const target = buildCustomerMenuTrackingTarget(slug, latestOrder, tableNumber);
    navigate(preserveCustomerContext(target.path, location.search), target.state ? { state: target.state } : undefined);
  };

  return (
    <nav className="customer-top-nav" aria-label={isEnglish ? "Customer navigation" : "تنقل العميل"}>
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
        </button>
      ))}
      <button
        type="button"
        className="customer-top-nav-cart"
        onClick={() => navigate(buildCustomerPagePath("cart", slug, tableNumber, location.search))}
        aria-label={`${isEnglish ? "Cart" : "السلة"}: ${itemCount}`}
      >
        <span>{isEnglish ? "Cart" : "السلة"}</span>
        <strong>{itemCount}</strong>
      </button>
    </nav>
  );
}
