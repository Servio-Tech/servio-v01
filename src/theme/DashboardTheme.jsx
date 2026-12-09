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
        primary: { main: "#f47920", light: "#ffb16f", dark: "#c65b0a", contrastText: "#21130a" },
        secondary: { main: "#303630", light: "#4b544b", dark: "#202520", contrastText: "#f5f1e8" },
        background: { default: "#101110", paper: "#191b19" },
        text: { primary: "#f5f1e8", secondary: "#b7b5ad", disabled: "#858980" },
        divider: "rgba(226, 232, 220, .14)",
        success: { main: "#72c49c", light: "#a8dfc1", dark: "#3c916a" },
        warning: { main: "#efbd68", light: "#f6d99c", dark: "#b27621" },
        error: { main: "#f08d84", light: "#ffc0ba", dark: "#b84f48" },
        info: { main: "#91b9d2", light: "#c0dceb", dark: "#4d7b97" },
        action: { hover: "rgba(255,255,255,.065)", selected: "rgba(244,121,32,.14)", disabled: "rgba(245,241,232,.38)", disabledBackground: "rgba(245,241,232,.08)" },
        dashboard: { bg: "#101110", sidebar: "#151715", surface: "#191b19", card: "#1e211e", raised: "#252925", input: "#141714" },
      }
    : {
        mode: "light",
        primary: { main: "#c95f12", light: "#e9873c", dark: "#984509", contrastText: "#fffaf5" },
        secondary: { main: "#51483e", light: "#706456", dark: "#383129", contrastText: "#ffffff" },
        background: { default: "#f5f4f0", paper: "#ffffff" },
        text: { primary: "#24211d", secondary: "#625c54", disabled: "#858078" },
        divider: "rgba(61, 51, 41, .17)",
        success: { main: "#2e7d56", light: "#569b78", dark: "#1b5b3d" },
        warning: { main: "#a85c00", light: "#c27b27", dark: "#7b4200" },
        error: { main: "#b42318", light: "#d65b51", dark: "#7f1710" },
        info: { main: "#246b8a", light: "#4f8eaa", dark: "#174d66" },
        action: { hover: "rgba(38,33,27,.055)", selected: "rgba(201,95,18,.12)", disabled: "rgba(36,33,29,.38)", disabledBackground: "rgba(36,33,29,.08)" },
        dashboard: { bg: "#f5f4f0", sidebar: "#fbfaf7", surface: "#ffffff", card: "#ffffff", raised: "#ffffff", input: "#ffffff" },
      };

  return createTheme({
    direction,
    palette,
    typography: {
      fontFamily: "'Tajawal', 'Inter', system-ui, 'Segoe UI', Tahoma, Arial, sans-serif",
      fontSize: 14,
      h1: { fontWeight: 800 }, h2: { fontWeight: 800 }, h3: { fontWeight: 800 },
      h4: { fontWeight: 800, letterSpacing: "-0.025em" }, h5: { fontWeight: 800, letterSpacing: "-0.02em" }, h6: { fontWeight: 750 },
      body1: { lineHeight: 1.65 }, body2: { lineHeight: 1.6 },
      button: { fontWeight: 750, textTransform: "none", letterSpacing: 0 },
    },
    shape: { borderRadius: 8 },
    components: {
      MuiCssBaseline: { styleOverrides: { body: { margin: 0, backgroundColor: palette.background.default } } },
      MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { minHeight: 40, borderRadius: 9, paddingInline: 16, gap: 5, lineHeight: 1.3 }, containedPrimary: { boxShadow: "none" } } },
      MuiIconButton: { styleOverrides: { root: { flexShrink: 0, borderRadius: 9 } } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiCard: { styleOverrides: { root: { border: `1px solid ${palette.divider}`, boxShadow: "none", backgroundImage: "none" } } },
      MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 9, backgroundColor: palette.dashboard.input, "& .MuiOutlinedInput-notchedOutline": { borderColor: palette.divider }, "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: dark ? "rgba(255,177,111,.58)" : "rgba(61,51,41,.42)" }, "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: palette.primary.main, borderWidth: 2 } } } },
      MuiInputBase: { styleOverrides: { root: { color: palette.text.primary } } },
      MuiTableCell: { styleOverrides: { root: { borderColor: palette.divider }, head: { color: palette.text.secondary, fontWeight: 750 } } },
      MuiTableRow: { styleOverrides: { root: { "&.MuiTableRow-hover:hover": { backgroundColor: palette.action.hover } } } },
      MuiTabs: { styleOverrides: { root: { minHeight: 48 }, indicator: { height: 3, borderRadius: 3 } } },
      MuiTab: { styleOverrides: { root: { minHeight: 48, textTransform: "none", color: palette.text.secondary, fontWeight: 700, "&.Mui-selected": { color: dark ? palette.primary.light : palette.primary.dark } } } },
      MuiDialog: { defaultProps: { className: "dashboard-theme-portal", dir: direction }, styleOverrides: { paper: { border: `1px solid ${palette.divider}`, borderRadius: 12, backgroundImage: "none" } } },
      MuiDrawer: { defaultProps: { className: "dashboard-theme-portal" }, styleOverrides: { paper: { backgroundImage: "none" } } },
      MuiMenu: { defaultProps: { className: "dashboard-theme-portal" }, styleOverrides: { paper: { backgroundColor: palette.background.paper, color: palette.text.primary, backgroundImage: "none", border: `1px solid ${palette.divider}` }, list: { color: palette.text.primary } } },
      MuiPopover: { defaultProps: { className: "dashboard-theme-portal" }, styleOverrides: { paper: { backgroundColor: palette.background.paper, color: palette.text.primary, backgroundImage: "none", border: `1px solid ${palette.divider}` } } },
      MuiMenuItem: { styleOverrides: { root: { color: palette.text.primary, borderRadius: 6, "&.Mui-selected": { backgroundColor: palette.action.selected }, "&.Mui-selected:hover, &:hover": { backgroundColor: palette.action.hover }, "&.Mui-disabled": { color: palette.text.disabled } } } },
      MuiAutocomplete: { styleOverrides: { paper: { backgroundColor: palette.background.paper, color: palette.text.primary, border: `1px solid ${palette.divider}` }, listbox: { color: palette.text.primary }, option: { color: palette.text.primary, "&[aria-selected='true']": { backgroundColor: palette.action.selected }, "&.Mui-focused": { backgroundColor: palette.action.hover }, "&.Mui-disabled": { color: palette.text.disabled } } } },
      MuiPickerPopper: { styleOverrides: { paper: { backgroundColor: `${palette.background.paper} !important`, backgroundImage: "none !important", opacity: "1 !important" } } },
      MuiPickersLayout: { styleOverrides: { root: { backgroundColor: `${palette.background.paper} !important`, backgroundImage: "none !important", opacity: "1 !important" } } },
      MuiDialogActions: { styleOverrides: { root: { gap: 8, flexWrap: "wrap", padding: 16 } } },
      MuiCardActions: { styleOverrides: { root: { gap: 8, flexWrap: "wrap" } } },
      MuiAlert: { styleOverrides: { root: { alignItems: "flex-start", borderRadius: 9 }, message: { minWidth: 0, overflowWrap: "anywhere" } } },
      MuiChip: { styleOverrides: { root: { fontWeight: 700, borderRadius: 7 } } },
    },
  });
};

export function useDashboardThemeMode() { return useContext(DashboardThemeContext); }

export function DashboardThemeProvider({ children, direction = "rtl" }) {
  const resolvedDirection = direction === "ltr" ? "ltr" : "rtl";
  const [mode, setMode] = useState(getInitialMode);
  const theme = useMemo(() => createDashboardTheme(resolvedDirection, mode), [resolvedDirection, mode]);
  const toggleMode = () => setMode((current) => current === "dark" ? "light" : "dark");
  useEffect(() => { try { window.localStorage.setItem(MODE_STORAGE_KEY, mode); } catch { /* optional preference */ } }, [mode]);
  const contextValue = useMemo(() => ({ mode, toggleMode }), [mode]);
  return <DashboardThemeContext.Provider value={contextValue}><ThemeProvider theme={theme}><div className="dashboard-theme-scope" data-dashboard-mode={mode} dir={resolvedDirection}>{children}</div></ThemeProvider></DashboardThemeContext.Provider>;
}

export default DashboardThemeProvider;
