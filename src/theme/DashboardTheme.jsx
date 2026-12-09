import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import "./DashboardTheme.css";

const MODE_STORAGE_KEY = "servio_dashboard_theme_mode";
const DashboardThemeContext = createContext({ mode: "dark", toggleMode: () => {} });

function getInitialMode() {
  try {
    const saved = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "dark";
  }
}

const createDashboardTheme = (direction, mode) => {
  const dark = mode === "dark";
  const palette = dark
    ? {
        mode: "dark",
        primary: { main: "#f47920", light: "#fdba74", dark: "#c65b0a", contrastText: "#20130d" },
        secondary: { main: "#35302b", light: "#51483e", dark: "#201e1b", contrastText: "#f8f3e9" },
        background: { default: "#111110", paper: "#1b1a18" },
        text: { primary: "#f4f0e8", secondary: "#bfb7a9", disabled: "#777168" },
        divider: "rgba(233, 222, 207, 0.16)",
        success: { main: "#77c6a0" }, warning: { main: "#eebc6e" },
        error: { main: "#ef8d84" }, info: { main: "#91b6ce" },
        action: { hover: "rgba(246, 235, 218, 0.055)", selected: "rgba(244, 121, 32, 0.14)", disabled: "rgba(244, 240, 232, 0.38)", disabledBackground: "rgba(244, 240, 232, 0.08)" },
      }
    : {
        mode: "light",
        primary: { main: "#c95f12", light: "#e9873c", dark: "#984509", contrastText: "#fffaf5" },
        secondary: { main: "#51483e", light: "#706456", dark: "#383129", contrastText: "#ffffff" },
        background: { default: "#f5f4f0", paper: "#ffffff" },
        text: { primary: "#24211d", secondary: "#625c54", disabled: "#858078" },
        divider: "rgba(61, 51, 41, 0.17)",
        success: { main: "#2e7d56" }, warning: { main: "#a85c00" },
        error: { main: "#b42318" }, info: { main: "#246b8a" },
        action: { hover: "rgba(38, 33, 27, 0.045)", selected: "rgba(201, 95, 18, 0.12)", disabled: "rgba(36, 33, 29, 0.38)", disabledBackground: "rgba(36, 33, 29, 0.08)" },
      };

  return createTheme({
    direction,
    palette,
    typography: {
      fontFamily: "'Tajawal', 'Inter', system-ui, 'Segoe UI', Tahoma, Arial, sans-serif",
      fontSize: 14,
      h1: { fontWeight: 800 }, h2: { fontWeight: 800 }, h3: { fontWeight: 800 },
      h4: { fontWeight: 800, letterSpacing: "-0.025em" },
      h5: { fontWeight: 800, letterSpacing: "-0.02em" },
      h6: { fontWeight: 750 },
      body1: { lineHeight: 1.65 }, body2: { lineHeight: 1.6 },
      button: { fontWeight: 750, textTransform: "none", letterSpacing: 0 },
    },
    shape: { borderRadius: 4 },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { minHeight: 40, borderRadius: 8, paddingInline: 16, gap: 5, lineHeight: 1.3 }, containedPrimary: { boxShadow: "none" } },
      },
      MuiIconButton: { styleOverrides: { root: { flexShrink: 0 } } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiCard: { styleOverrides: { root: { border: `1px solid ${palette.divider}`, boxShadow: "none", backgroundImage: "none" } } },
      MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 8, backgroundColor: dark ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.78)", "& .MuiOutlinedInput-notchedOutline": { borderColor: palette.divider }, "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: dark ? "rgba(233, 222, 207, 0.42)" : "rgba(61, 51, 41, 0.38)" } } } },
      MuiTableCell: { styleOverrides: { root: { borderColor: palette.divider }, head: { color: palette.text.secondary, fontWeight: 750 } } },
      MuiTableRow: { styleOverrides: { root: { "&.MuiTableRow-hover:hover": { backgroundColor: palette.action.hover } } } },
      MuiTabs: { styleOverrides: { root: { minHeight: 48 }, indicator: { height: 3, borderRadius: 3 } } },
      MuiTab: { styleOverrides: { root: { minHeight: 48, textTransform: "none", color: palette.text.secondary, fontWeight: 700, "&.Mui-selected": { color: dark ? "#fdba74" : "#984509" } } } },
      MuiDialog: { defaultProps: { className: "dashboard-theme-portal", dir: direction }, styleOverrides: { paper: { border: `1px solid ${palette.divider}`, borderRadius: 10, backgroundImage: "none" } } },
      MuiDrawer: { defaultProps: { className: "dashboard-theme-portal" }, styleOverrides: { paper: { backgroundImage: "none" } } },
      MuiMenu: { defaultProps: { className: "dashboard-theme-portal" }, styleOverrides: { paper: { backgroundColor: palette.background.paper, color: palette.text.primary, backgroundImage: "none" }, list: { color: palette.text.primary } } },
      MuiPopover: { defaultProps: { className: "dashboard-theme-portal" }, styleOverrides: { paper: { backgroundColor: palette.background.paper, color: palette.text.primary, backgroundImage: "none" } } },
      MuiMenuItem: { styleOverrides: { root: { color: palette.text.primary, "&.Mui-selected": { backgroundColor: palette.action.selected }, "&.Mui-selected:hover, &:hover": { backgroundColor: palette.action.hover }, "&.Mui-disabled": { color: palette.text.disabled } } } },
      MuiAutocomplete: { styleOverrides: { paper: { backgroundColor: palette.background.paper, color: palette.text.primary }, listbox: { color: palette.text.primary }, option: { color: palette.text.primary, "&[aria-selected='true']": { backgroundColor: palette.action.selected }, "&.Mui-focused": { backgroundColor: palette.action.hover }, "&.Mui-disabled": { color: palette.text.disabled } } } },
      MuiPickerPopper: { styleOverrides: { paper: { backgroundColor: `${palette.background.paper} !important`, backgroundImage: "none !important", backdropFilter: "none !important", WebkitBackdropFilter: "none !important", opacity: "1 !important" } } },
      MuiPickersLayout: { styleOverrides: { root: { backgroundColor: `${palette.background.paper} !important`, backgroundImage: "none !important", backdropFilter: "none !important", WebkitBackdropFilter: "none !important", opacity: "1 !important" } } },
      MuiDialogActions: { styleOverrides: { root: { gap: 8, flexWrap: "wrap", padding: 16 } } },
      MuiCardActions: { styleOverrides: { root: { gap: 8, flexWrap: "wrap" } } },
      MuiAlert: { styleOverrides: { root: { alignItems: "flex-start" }, message: { minWidth: 0, overflowWrap: "anywhere" } } },
    },
  });
};

export function useDashboardThemeMode() {
  return useContext(DashboardThemeContext);
}

export function DashboardThemeProvider({ children, direction = "rtl" }) {
  const resolvedDirection = direction === "ltr" ? "ltr" : "rtl";
  const [mode, setMode] = useState(getInitialMode);
  const theme = useMemo(() => createDashboardTheme(resolvedDirection, mode), [resolvedDirection, mode]);
  const toggleMode = () => setMode((current) => current === "dark" ? "light" : "dark");

  useEffect(() => {
    try { window.localStorage.setItem(MODE_STORAGE_KEY, mode); } catch { /* Storage may be unavailable; the in-memory preference still works. */ }
  }, [mode]);

  const contextValue = useMemo(() => ({ mode, toggleMode }), [mode]);
  return (
    <DashboardThemeContext.Provider value={contextValue}>
      <ThemeProvider theme={theme}>
        <div className="dashboard-theme-scope" data-dashboard-mode={mode} dir={resolvedDirection}>
          {children}
        </div>
      </ThemeProvider>
    </DashboardThemeContext.Provider>
  );
}

export default DashboardThemeProvider;
