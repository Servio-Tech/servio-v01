import { lazy, Suspense, useState } from "react";
import Box from "@mui/material/Box";
import { useLanguage } from "../context/LanguageContext";
import { DashboardThemeProvider } from "../theme/DashboardTheme";
import CircularProgress from "@mui/material/CircularProgress";
import ManagerSidebar from "../components/manager-dashboard/ManagerSidebar";
import ManagerHeader from "../components/manager-dashboard/ManagerHeader";
import BranchTabs from "../components/manager-dashboard/BranchTabs";

const Reports = lazy(() => import("../components/manager-dashboard/Reports"));
const MenuControl = lazy(() => import("../components/manager-dashboard/menu-control/MenuControl"));
const MenuDesignSettings = lazy(() => import("../components/manager-dashboard/MenuDesignSettings"));
const QRCodeGenerate = lazy(() => import("../components/manager-dashboard/settings/QRCodesGenerate"));
const OrdersHistory = lazy(() => import("../components/manager-dashboard/orders/OrdersHistory"));
const SettingsLayout = lazy(() => import("../components/manager-dashboard/settings/SettingsLayout"));
const ShiftReports = lazy(() => import("../components/manager-dashboard/ShiftReports"));
const IngredientInventory = lazy(() => import("../components/manager-dashboard/IngredientInventory"));
const PromotionsManagement = lazy(() => import("../components/manager-dashboard/promotions/PromotionsManagement"));

function DashboardTabLoading() {
  return <Box role="status" aria-live="polite" sx={{ minHeight: 260, display: "grid", placeItems: "center" }}><CircularProgress size={28} /></Box>;
}

function ManagerDashboard() {
  const { language } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("reports");
  const handleDrawerToggle = () => setMobileOpen((open) => !open);

  return (
    <DashboardThemeProvider direction={language === "ar" ? "rtl" : "ltr"}>
      <Box
        data-language={language}
        sx={{
          display: "flex",
          minHeight: "100vh",
          minHeight: "100dvh",
          width: "100%",
          minWidth: 0,
          background: "radial-gradient(circle at 8% 0%, rgba(244,121,32,.08), transparent 25%), #111110",
        }}
      >
        <ManagerSidebar mobileOpen={mobileOpen} handleDrawerToggle={handleDrawerToggle} activeTab={activeTab} onSelectTab={setActiveTab} />
        <Box component="main" sx={{ flex: "1 1 0", minWidth: 0, minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
          <Box sx={{ position: "sticky", top: 0, zIndex: (theme) => theme.zIndex.appBar, borderBottom: "1px solid", borderColor: "divider", bgcolor: "rgba(17,17,16,.94)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" }}>
            <ManagerHeader activeTab={activeTab} onDrawerToggle={handleDrawerToggle} />
          </Box>
          <Box sx={{ flexGrow: 1, width: "100%", minWidth: 0, px: { xs: 1.5, sm: 2.5, lg: 3.5, xl: 4 }, py: { xs: 2, md: 3 } }}>
            <Box sx={{ width: "100%", maxWidth: 1720, mx: "auto" }}>
              <Box className="dashboard-manager-branches"><BranchTabs /></Box>
              <Box
                component="section"
                aria-label={language === "ar" ? "محتوى لوحة المدير" : "Manager dashboard content"}
                className={`dashboard-manager-content dashboard-manager-content--${activeTab}`}
                sx={{ minWidth: 0, width: "100%" }}
              >
                <Suspense fallback={<DashboardTabLoading />}>
                  {activeTab === "reports" && <Reports />}
                  {activeTab === "history" && <OrdersHistory />}
                  {activeTab === "shifts" && <ShiftReports managerOnlyFeatures />}
                  {activeTab === "menu" && <MenuControl />}
                  {activeTab === "menuDesign" && <MenuDesignSettings />}
                  {activeTab === "promotions" && <PromotionsManagement />}
                  {activeTab === "inventory" && <IngredientInventory canManage />}
                  {activeTab === "settings" && <SettingsLayout />}
                  {activeTab === "qrGen" && <QRCodeGenerate />}
                </Suspense>
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>
    </DashboardThemeProvider>
  );
}

export default ManagerDashboard;
