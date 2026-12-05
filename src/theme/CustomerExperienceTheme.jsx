import { useEffect, useMemo, useState } from "react";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { useLanguage } from "../context/LanguageContext";
import "./CustomerExperience.css";
import "../pages/CustomerMenu.css";

const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)";

function getDeviceColorScheme() {
  if (typeof window === "undefined") return "light";
  return window.matchMedia?.(COLOR_SCHEME_QUERY)?.matches ? "dark" : "light";
}

export default function CustomerExperienceTheme({ children }) {
  const { language } = useLanguage();
  const [mode, setMode] = useState(getDeviceColorScheme);
  const direction = language === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    const mediaQuery = window.matchMedia(COLOR_SCHEME_QUERY);
    const updateMode = (event) => setMode(event.matches ? "dark" : "light");
    if (mediaQuery.addEventListener) mediaQuery.addEventListener("change", updateMode);
    else mediaQuery.addListener(updateMode);
    return () => {
      if (mediaQuery.removeEventListener) mediaQuery.removeEventListener("change", updateMode);
      else mediaQuery.removeListener(updateMode);
    };
  }, []);

  const theme = useMemo(() => createTheme({
    direction,
    palette: {
      mode,
      primary: { main: "#D9531E", light: "#E9794D", dark: "#B84214", contrastText: "#FAF7F2" },
      secondary: { main: "#121215", light: "#303035", dark: "#0A0A0C", contrastText: "#FAF7F2" },
      background: mode === "dark"
        ? { default: "#0A0A0C", paper: "#1b1a1a" }
        : { default: "#FAF7F2", paper: "#ffffff" },
      text: mode === "dark"
        ? { primary: "#FAF7F2", secondary: "#b9b0aa", disabled: "#77746f" }
        : { primary: "#121215", secondary: "#6d6862", disabled: "#8a8e98" },
      divider: mode === "dark" ? "rgba(255,255,255,.11)" : "rgba(18,18,21,.12)",
      action: {
        selected: mode === "dark" ? "rgba(217,83,30,.18)" : "rgba(217,83,30,.10)",
      },
      info: mode === "dark"
        ? { main: "#70b5d5", light: "#b4e2f2", dark: "#4188a6" }
        : { main: "#2f7894", light: "#66a0b6", dark: "#20566e" },
      success: { main: "#25845d" },
      warning: { main: "#a65a10" },
      error: { main: "#c33e37" },
    },
    typography: {
      fontFamily: "'Tajawal', 'Inter', system-ui, 'Segoe UI', sans-serif",
      button: { fontWeight: 800, textTransform: "none" },
      h1: { fontWeight: 900 },
      h2: { fontWeight: 900 },
      h3: { fontWeight: 900 },
      h4: { fontWeight: 900 },
      h5: { fontWeight: 850 },
      h6: { fontWeight: 850 },
    },
    shape: { borderRadius: 4 },
    components: {
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiCard: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiMenu: {
        styleOverrides: {
          paper: ({ theme }) => ({ backgroundColor: theme.palette.background.paper, color: theme.palette.text.primary, backgroundImage: "none" }),
          list: ({ theme }) => ({ color: theme.palette.text.primary }),
        },
      },
      MuiPopover: {
        styleOverrides: {
          paper: ({ theme }) => ({ backgroundColor: theme.palette.background.paper, color: theme.palette.text.primary, backgroundImage: "none" }),
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: ({ theme }) => ({
            color: theme.palette.text.primary,
            "&.Mui-selected": { backgroundColor: theme.palette.action.selected },
            "&.Mui-selected:hover, &:hover": { backgroundColor: theme.palette.action.hover },
            "&.Mui-disabled": { color: theme.palette.text.disabled },
          }),
        },
      },
      MuiAutocomplete: {
        styleOverrides: {
          paper: ({ theme }) => ({ backgroundColor: theme.palette.background.paper, color: theme.palette.text.primary }),
          listbox: ({ theme }) => ({ color: theme.palette.text.primary }),
          option: ({ theme }) => ({
            color: theme.palette.text.primary,
            "&[aria-selected='true']": { backgroundColor: theme.palette.action.selected },
            "&.Mui-focused": { backgroundColor: theme.palette.action.hover },
            "&.Mui-disabled": { color: theme.palette.text.disabled },
          }),
        },
      },
      MuiButton: { styleOverrides: { root: { minHeight: 42, borderRadius: 8, textTransform: "none" } } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: mode === "dark" ? "#292b31" : "#ffffff",
            borderRadius: 8,
          },
        },
      },
    },
  }), [direction, mode]);

  return (
    <ThemeProvider theme={theme}>
      <div className="customer-experience-theme" data-color-scheme={mode} dir={direction}>
        {children}
      </div>
    </ThemeProvider>
  );
}
