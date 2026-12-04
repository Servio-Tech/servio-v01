import { useNavigate } from "react-router-dom";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { Box, Button, Typography } from "@mui/material";
import { useCart } from "../../context/CartContext";
import { useLanguage } from "../../context/LanguageContext";
import { useTenant } from "../../context/TenantContext";
import { buildCustomerPagePath } from "../../utils/customerMenuNavigation";

export default function FloatingCartBar() {
  const { cartItems } = useCart();
  const { language } = useLanguage();
  const { slug, tableNumber } = useTenant();
  const navigate = useNavigate();
  const isEnglish = language === "en";
  const count = cartItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  if (!count) return null;
  const total = cartItems.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
  const currency = isEnglish ? "SAR" : "ر.س";

  return (
    <Box className="customer-floating-cart" dir={isEnglish ? "ltr" : "rtl"}>
      <Box className="customer-floating-cart-summary">
        <ShoppingBagOutlinedIcon aria-hidden="true" />
        <Box>
          <Typography className="customer-floating-cart-count" component="div">
            {count} {isEnglish ? (count === 1 ? "item" : "items") : "أصناف"}
          </Typography>
          <Typography className="customer-floating-cart-total" component="div">
            {total.toLocaleString(isEnglish ? "en-SA" : "ar-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}
          </Typography>
        </Box>
      </Box>
      <Button
        variant="contained"
        endIcon={<ArrowForwardRoundedIcon />}
        onClick={() => navigate(buildCustomerPagePath("cart", slug, tableNumber, window.location.search))}
      >
        {isEnglish ? "View cart" : "عرض السلة"}
      </Button>
    </Box>
  );
}
