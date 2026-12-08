import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Box, Chip, Typography } from "@mui/material";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import CartDrawer from "../components/cart/CartDrawer";
import CustomerPageHeader from "../components/menu/CustomerPageHeader";
import CustomerNavigation from "../components/menu/CustomerNavigation";
import { useCart } from "../context/CartContext";
import { useLanguage } from "../context/LanguageContext";
import { useTenant } from "../context/TenantContext";
import { buildCustomerMenuPath } from "../utils/customerMenuNavigation";

export default function CartPage() {
  const { language } = useLanguage();
  const { slug, tableNumber } = useTenant();
  const { setTable } = useCart();
  const location = useLocation();
  const navigate = useNavigate();
  const isEnglish = language !== "ar";
  const cashierMode = new URLSearchParams(location.search).get("cashier") === "1";
  const displayTable = cashierMode ? (isEnglish ? "Cashier" : "كاشير") : tableNumber;

  useEffect(() => {
    setTable(tableNumber || null);
  }, [setTable, tableNumber]);

  const returnToMenu = () => navigate(buildCustomerMenuPath(slug, displayTable, location.search));

  return (
    <Box className="customer-experience-page customer-cart-page">
      <Box className="customer-page-shell customer-cart-page-shell">
        <CustomerPageHeader tableNumber={displayTable} />
        <CustomerNavigation activePage="cart" canCallWaiter={!cashierMode && Boolean(tableNumber)} tableNumber={displayTable} />
        <Box className="customer-page-hero customer-cart-hero">
          <Box className="customer-page-hero-icon" aria-hidden="true"><ShoppingBagOutlinedIcon /></Box>
          <Box className="customer-page-hero-copy">
            <Chip size="small" label={isEnglish ? "READY TO ORDER" : "جاهز للتأكيد"} />
            <Typography variant="h4" component="h1">{isEnglish ? "Your cart" : "سلتك"}</Typography>
            <Typography color="text.secondary">{isEnglish ? "Review your choices, add a note, then send your order with confidence." : "راجع اختياراتك، أضف ملاحظتك، ثم أرسل طلبك بكل وضوح."}</Typography>
          </Box>
        </Box>
        <CartDrawer
          close={returnToMenu}
          cashierMode={cashierMode}
        />
      </Box>
    </Box>
  );
}
