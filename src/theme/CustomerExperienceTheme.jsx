import { useEffect, useMemo, useState } from "react";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { useLanguage } from "../context/LanguageContext";
import { useTenant } from "../context/TenantContext";
import { getMenuDesign } from "../utils/menuDesign";
import "./CustomerExperience.css";
import "../pages/CustomerMenu.css";

const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)";
function getDeviceColorScheme() { if (typeof window === "undefined") return "light"; return window.matchMedia?.(COLOR_SCHEME_QUERY)?.matches ? "dark" : "light"; }

export default function CustomerExperienceTheme({ children }) {
  const { language } = useLanguage();
  const { storeInfo } = useTenant();
  const [mode, setMode] = useState(getDeviceColorScheme);
  const direction = language === "ar" ? "rtl" : "ltr";
  const design = useMemo(() => getMenuDesign(storeInfo?.menu_design), [storeInfo?.menu_design]);
  useEffect(() => { const mediaQuery = window.matchMedia(COLOR_SCHEME_QUERY); const updateMode = (event) => setMode(event.matches ? "dark" : "light"); mediaQuery.addEventListener?.("change", updateMode); return () => mediaQuery.removeEventListener?.("change", updateMode); }, []);
  const theme = useMemo(() => createTheme({ direction, palette: { mode, primary: { main: design.primaryColor, light: design.primaryColor, dark: design.primaryColor, contrastText: "#fff" }, secondary: { main: design.secondaryColor, contrastText: mode === "dark" ? "#fff" : "#151515" }, background: mode === "dark" ? { default: "#0A0A0C", paper: "#1b1a1a" } : { default: design.secondaryColor, paper: "#ffffff" }, text: mode === "dark" ? { primary: "#FAF7F2", secondary: "#b9b0aa", disabled: "#77746f" } : { primary: "#121215", secondary: "#6d6862", disabled: "#8a8e98" }, divider: mode === "dark" ? "rgba(255,255,255,.11)" : "rgba(18,18,21,.12)" }, typography: { fontFamily: "'Tajawal', 'Inter', system-ui, 'Segoe UI', sans-serif", button: { fontWeight: 800, textTransform: "none" }, h1: { fontWeight: 900 }, h2: { fontWeight: 900 }, h3: { fontWeight: 900 }, h4: { fontWeight: 900 }, h5: { fontWeight: 850 }, h6: { fontWeight: 850 } }, shape: { borderRadius: design.style === "mono" ? 2 : 12 }, components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } }, MuiButton: { styleOverrides: { root: { minHeight: 42, borderRadius: design.buttonVariant === "outline" ? 999 : design.style === "mono" ? 2 : 10, textTransform: "none" } } }, MuiOutlinedInput: { styleOverrides: { root: { backgroundColor: mode === "dark" ? "#292b31" : "#ffffff", borderRadius: design.buttonVariant === "outline" ? 10 : 8 } } } } }), [direction, mode, design]);
  const vars = { "--customer-design-primary": design.primaryColor, "--customer-design-surface": design.secondaryColor, "--customer-design-button": design.buttonVariant, "--customer-design-icon": design.iconVariant, "--customer-design-nav": design.navPlacement, "--customer-design-logo-placement": design.logoPlacement };
  return <ThemeProvider theme={theme}><div className={`customer-experience-theme customer-design-${design.style} customer-button-${design.buttonVariant} customer-icon-${design.iconVariant} customer-nav-${design.navPlacement}`} data-menu-style={design.style} data-color-scheme={mode} dir={direction} style={vars}>{children}</div></ThemeProvider>;
}
