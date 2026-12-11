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
import { customerLocaleDirection } from "../utils/customerTranslation";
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
  const menuCopy = {
    ar: { notFound: "الكافيه غير موجود", notFoundMessage: "تعذّر العثور على الكافيه من خلال هذا الرابط.", invalidTable: "رقم الطاولة غير صالح", invalidTableMessage: "تحقّق من رابط المنيو أو اطلب المساعدة من الموظف.", closeSearch: "إغلاق البحث", openSearch: "فتح البحث", filters: "فتح الفلاتر", filterMenu: "فلترة المنيو", retry: "إعادة المحاولة", refreshError: "تعذّر تحديث المنيو. سنعرض الأصناف التي تم تحميلها إن وُجدت.", fromMenu: "من المنيو", choose: "اختر ما تشتهيه" },
    en: { notFound: "Cafe not found", notFoundMessage: "The cafe could not be found from this link.", invalidTable: "Invalid table number", invalidTableMessage: "Check the menu link or ask a staff member for help.", closeSearch: "Close search", openSearch: "Open search", filters: "Open filters", filterMenu: "Filter menu", retry: "Retry", refreshError: "The menu could not be refreshed. Showing any items already loaded.", fromMenu: "From the menu", choose: "Choose what sounds good" },
    ur: { notFound: "کیفے نہیں ملا", notFoundMessage: "اس لنک سے کیفے نہیں مل سکا۔", invalidTable: "غلط ٹیبل نمبر", invalidTableMessage: "مینو کا لنک چیک کریں یا عملے سے مدد لیں۔", closeSearch: "تلاش بند کریں", openSearch: "تلاش کھولیں", filters: "فلٹر کھولیں", filterMenu: "مینو فلٹر کریں", retry: "دوبارہ کوشش", refreshError: "مینو تازہ نہیں ہو سکا۔ پہلے سے لوڈ اشیا دکھائی جا رہی ہیں۔", fromMenu: "مینو سے", choose: "اپنی پسند منتخب کریں" },
    fil: { notFound: "Hindi nahanap ang cafe", notFoundMessage: "Hindi makita ang cafe mula sa link na ito.", invalidTable: "Maling numero ng mesa", invalidTableMessage: "Suriin ang menu link o humingi ng tulong sa staff.", closeSearch: "Isara ang paghahanap", openSearch: "Buksan ang paghahanap", filters: "Buksan ang mga filter", filterMenu: "I-filter ang menu", retry: "Subukan muli", refreshError: "Hindi na-refresh ang menu. Ipinapakita ang mga na-load na item.", fromMenu: "Mula sa menu", choose: "Piliin ang gusto mo" },
    id: { notFound: "Kafe tidak ditemukan", notFoundMessage: "Kafe tidak ditemukan dari tautan ini.", invalidTable: "Nomor meja tidak valid", invalidTableMessage: "Periksa tautan menu atau minta bantuan staf.", closeSearch: "Tutup pencarian", openSearch: "Buka pencarian", filters: "Buka filter", filterMenu: "Filter menu", retry: "Coba lagi", refreshError: "Menu tidak dapat diperbarui. Item yang sudah dimuat tetap ditampilkan.", fromMenu: "Dari menu", choose: "Pilih yang Anda suka" },
    tr: { notFound: "Kafe bulunamadı", notFoundMessage: "Bu bağlantıdan kafe bulunamadı.", invalidTable: "Geçersiz masa numarası", invalidTableMessage: "Menü bağlantısını kontrol edin veya personelden yardım isteyin.", closeSearch: "Aramayı kapat", openSearch: "Aramayı aç", filters: "Filtreleri aç", filterMenu: "Menüyü filtrele", retry: "Tekrar dene", refreshError: "Menü yenilenemedi. Yüklenen ürünler gösteriliyor.", fromMenu: "Menüden", choose: "Canınız ne çekiyorsa seçin" },
  }[language] || {};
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
        <NotFound title={menuCopy.notFound} message={menuCopy.notFoundMessage} />
      </Box>
    );
  }

  if (!isValidTable) {
    return (
      <Box className="customer-menu" sx={{ minHeight: "100vh", py: 6 }}>
        <NotFound title={menuCopy.invalidTable} message={menuCopy.invalidTableMessage} />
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
                  ? menuCopy.closeSearch
                  : menuCopy.openSearch}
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
            <IconButton aria-label={menuCopy.filters} onClick={() => setFiltersOpen(true)}><FilterAltRoundedIcon /></IconButton>
          </div>
        ) : <div className="customer-menu-filter-shell"><MenuFilterTabs /></div>}
        <Drawer sx={{ zIndex: 1600 }} anchor={customerLocaleDirection(language) === "rtl" ? "left" : "right"} open={filtersOpen} onClose={() => setFiltersOpen(false)}>
          <div className="customer-menu-filter-drawer" dir={customerLocaleDirection(language)}>
            <div className="customer-menu-filter-drawer-head"><strong>{menuCopy.filterMenu}</strong><IconButton aria-label={menuCopy.closeSearch} onClick={() => setFiltersOpen(false)}>×</IconButton></div>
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
                  {menuCopy.retry}
                </Button>
              }
              sx={{ mb: 2, borderRadius: 2 }}
            >
              {menuCopy.refreshError}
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
            <h2>{menuCopy.fromMenu}</h2>
            <p>{menuCopy.choose}</p>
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
