// صفحة التطبيق `Menu` التي تجمع واجهة المسار وسلوكه.
import MenuFilterTabs from "../components/menu/MenuFilterTabs";
import MenuItemsList from "../components/menu/MenuItemsList";
import NotFound from "../components/NotFound";
import SuggestionBanner from "../components/menu/SuggestionBanner";
import CustomerNavigation from "../components/menu/CustomerNavigation";
import CustomerPageHeader from "../components/menu/CustomerPageHeader";
import MenuSearchBar from "../components/menu/MenuSearchBar";
import MenuHero from "../components/menu/MenuHero";
import TrialNotice from "../components/TrialNotice";
import { useMenu } from "../context/MenuContext";
import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Button from "@mui/material/Button";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import FilterAltRoundedIcon from "@mui/icons-material/FilterAltRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { useCart } from "../context/CartContext";
import { useTables } from "../context/TablesContext";
import { useTenant } from "../context/TenantContext";
import { useBranch } from "../context/BranchContext";
import { useLanguage } from "../context/LanguageContext";
import { useSuggestions } from "../context/SuggestionsContext";
import { useStore } from "../context/StoreInfoContext";
import { getMenuDesign } from "../utils/menuDesign";
import { useEffect, useState } from "react";
import "./CustomerMenu.css";

function Menu() {
  const { tables, loaded: tablesLoaded } = useTables();
  const { setTable } = useCart();
  const { tableNumber, tenant, slug, loading: tenantLoading } = useTenant();
  const { branchSlug } = useBranch();
  const { language } = useLanguage();
  const { suggestedItems = [] } = useSuggestions();
  const { items, menuError, refreshMenu } = useMenu();
  const { storeInfo } = useStore();
  const isEnglish = language === "en";
  const menuDesign = getMenuDesign(storeInfo?.menu_design);
  const menuStyle = menuDesign.style;
  const isLargeCards = menuDesign.density === "immersive";
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const toggleSearch = () => {
    const nextOpen = !searchOpen;
    setSearchOpen(nextOpen);
    if (nextOpen) {
      window.requestAnimationFrame(() => {
        document.querySelector(".customer-menu-inline-search input")?.focus();
      });
    }
  };
  const isCashierQr = new URLSearchParams(window.location.search).get("cashier") === "1";
  const orderLocation = isCashierQr ? (isEnglish ? "Cashier" : "كاشير") : tableNumber;
  const isValidTable = isCashierQr || (tableNumber
    ? tables.some((table) => String(table.table_number) === String(tableNumber))
    : true);

  useEffect(() => {
    setTable(isValidTable && tableNumber ? tableNumber : null);
  }, [tableNumber, isValidTable, setTable]);

  if (tenantLoading || (tenant && tableNumber && !isCashierQr && !tablesLoaded)) {
    return (
      <Box className="customer-menu customer-menu-loading" sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tenant) {
    return (
      <Box className="customer-menu" sx={{ minHeight: "100vh", py: 6 }}>
        <NotFound title="الكافيه غير موجود" message="تعذّر العثور على الكافيه من خلال هذا الرابط." />
      </Box>
    );
  }

  if (!isValidTable) {
    return (
      <Box className="customer-menu" sx={{ minHeight: "100vh", py: 6 }}>
        <NotFound title="رقم الطاولة غير صالح" message="تحقّق من رابط المنيو أو اطلب المساعدة من الموظف." />
      </Box>
    );
  }

  return (
      <Box className={`customer-menu customer-menu-style-${menuStyle}${suggestedItems.length ? " customer-menu-has-suggestions" : ""}`} data-menu-style={menuStyle} data-menu-nav-placement={menuDesign.navPlacement}>
      <div className="customer-menu-page-shell">
        <div className="customer-menu-header-shell">
          <CustomerPageHeader tableNumber={orderLocation} />
          {menuDesign.showInlineSearch && <div className="customer-menu-search"><MenuSearchBar /></div>}
        </div>
        <CustomerNavigation activePage="menu" canCallWaiter={!isCashierQr && Boolean(tableNumber)} tableNumber={orderLocation} />
        {isLargeCards ? (
          <div className={`customer-menu-filter-toolbar${searchOpen ? " is-search-open" : ""}`}>
            <div className="customer-menu-inline-search">
              <IconButton
                aria-label={searchOpen
                  ? (isEnglish ? "Close search" : "إغلاق البحث")
                  : (isEnglish ? "Open search" : "فتح البحث")}
                aria-expanded={searchOpen}
                aria-controls="customer-menu-inline-search-field"
                onClick={toggleSearch}
              >
                <SearchRoundedIcon />
              </IconButton>
              <div
                id="customer-menu-inline-search-field"
                className="customer-menu-inline-search-field"
                aria-hidden={!searchOpen}
              >
                <MenuSearchBar disabled={!searchOpen} />
              </div>
            </div>
            <IconButton aria-label={isEnglish ? "Open filters" : "فتح الفلاتر"} onClick={() => setFiltersOpen(true)}><FilterAltRoundedIcon /></IconButton>
          </div>
        ) : <div className="customer-menu-filter-shell"><MenuFilterTabs /></div>}
        <Drawer sx={{ zIndex: 1600 }} anchor={isEnglish ? "right" : "left"} open={filtersOpen} onClose={() => setFiltersOpen(false)}>
          <div className="customer-menu-filter-drawer" dir={isEnglish ? "ltr" : "rtl"}>
            <div className="customer-menu-filter-drawer-head"><strong>{isEnglish ? "Filter menu" : "فلترة المنيو"}</strong><IconButton aria-label={isEnglish ? "Close filters" : "إغلاق الفلاتر"} onClick={() => setFiltersOpen(false)}>×</IconButton></div>
            <MenuFilterTabs />
          </div>
        </Drawer>
        {(menuDesign.style === "current" || menuDesign.showHero) && <MenuHero />}
        <div className="customer-menu-content">
          {!isLargeCards && <SuggestionBanner />}
          {menuError && items.length > 0 && (
            <Alert
              severity="warning"
              action={
                <Button color="inherit" size="small" onClick={refreshMenu}>
                  {isEnglish ? "Retry" : "إعادة المحاولة"}
                </Button>
              }
              sx={{ mb: 2, borderRadius: 2 }}
            >
              {isEnglish
                ? "The menu could not be refreshed. Showing any items already loaded."
                : "تعذّر تحديث المنيو. سنعرض الأصناف التي تم تحميلها إن وُجدت."}
            </Alert>
          )}
          {slug === "mzaj-ryfy" && (
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
              {language === "ar"
                ? "تنويه: معلومات مسببات الحساسية للأصناف المستندة إلى صورة المنيو تقديرية وغير معتمدة من المطبخ. اسأل فريق الخدمة عن المكونات واحتمال التلامس العرضي قبل الطلب."
                : "Allergen details for items added from the photographed menu are estimates based on suggested recipes, not verified by the kitchen. Ask staff about ingredients and possible cross-contact before ordering."}
            </Alert>
          )}
          <div className="customer-menu-section-heading">
            <h2>{language === "en" ? "From the menu" : "من المنيو"}</h2>
            <p>{language === "en" ? "Choose what sounds good" : "اختر ما تشتهيه"}</p>
          </div>
          <div id="customer-menu-items">
            <MenuItemsList />
          </div>
          {isLargeCards && <div className="customer-menu-cards-suggestion"><SuggestionBanner /></div>}
        </div>
      </div>
      <TrialNotice />
    </Box>
  );
}

export default Menu;
