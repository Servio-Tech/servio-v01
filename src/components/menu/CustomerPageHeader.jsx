import { Box, Chip, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import { useLanguage } from "../../context/LanguageContext";
import { useTenant } from "../../context/TenantContext";
import LanguageToggle from "../LanguageToggle";
import { getMenuDesign } from "../../utils/menuDesign";

export default function CustomerPageHeader({ tableNumber = "" }) {
  const { language } = useLanguage();
  const { tenant, storeInfo } = useTenant();
  const theme = useTheme();
  const isArabic = language === "ar";
  const isEnglish = language !== "ar";
  const design = getMenuDesign(storeInfo?.menu_design);
  const storeName = storeInfo?.store_name || storeInfo?.name || tenant?.name || (isEnglish ? "Your restaurant" : "مطعمك");
  const logo = storeInfo?.logo_url || tenant?.logo_url || "/logo-icon.webp";
  const isCashier = /^(cashier|كاشير)$/i.test(String(tableNumber || "").trim());
  const logoClass = design.logoPlacement === "center" ? " customer-page-header--center" : "";

  return <Box className={`customer-page-header${logoClass}`}>
    <Box className="customer-page-header-brand">
      <Box component="img" className="customer-page-header-logo" src={logo} alt={storeName} onError={(event) => { event.currentTarget.src = "/logo-icon.webp"; }} />
      <Box sx={{ minWidth: 0 }}>
        {design.storeNameVisible !== false && <Typography className="customer-page-header-store" component="p" noWrap>{storeName}</Typography>}
        <Typography className="customer-page-header-context" component="span">{isEnglish ? "Order from your table" : "اطلب من طاولتك"}</Typography>
      </Box>
    </Box>
    <Box className="customer-page-header-actions">
      {tableNumber && <Chip className="customer-page-table-chip" size="small" icon={<PlaceOutlinedIcon />} label={isCashier ? (isArabic ? "طلب الكاشير" : "Cashier order") : (isArabic ? `طاولة ${tableNumber}` : `Table ${tableNumber}`)} />}
      <LanguageToggle compact dark={theme.palette.mode === "dark"} />
    </Box>
  </Box>;
}
