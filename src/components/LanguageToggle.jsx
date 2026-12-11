import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useLanguage } from "../context/LanguageContext";

/** زر لغة موحّد يعمل على الخلفيات الفاتحة والداكنة. */
export default function LanguageToggle({ compact = false, dark = false }) {
  const { language, scope, setLanguage, t, customerLocales = {} } = useLanguage();
  const theme = useTheme();
  const darkMode = dark || theme.palette.mode === "dark";
  const buttonSize = compact ? 30 : 38;
  const buttonStyles = {
    border: 0,
    borderRadius: 99,
    minWidth: buttonSize,
    minHeight: buttonSize,
    px: compact ? 0.55 : 1,
    py: compact ? 0.25 : 0.35,
    fontSize: compact ? ".67rem" : ".72rem",
    fontWeight: 900,
    color: darkMode ? "text.secondary" : "text.secondary",
    transition: "background-color .18s ease, color .18s ease, box-shadow .18s ease",
    "&.Mui-selected": {
      bgcolor: "primary.main",
      color: "primary.contrastText",
      boxShadow: darkMode ? "0 3px 10px rgba(244,121,32,.28)" : "none",
      "&:hover": { bgcolor: "primary.dark" },
    },
    "&:focus-visible": {
      outline: "2px solid",
      outlineColor: "primary.main",
      outlineOffset: 2,
    },
  };

  return (
    <ToggleButtonGroup
      exclusive
      value={language}
      onChange={(_, value) => value && setLanguage(value)}
      size="small"
      aria-label={t("language")}
      sx={{
        direction: "ltr",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 99,
        p: "2px",
        backgroundColor: "background.paper",
      }}
    >
      {(scope === "menu" ? Object.entries(customerLocales) : [["ar", { label: t("arabicLanguage") }], ["en", { label: t("englishLanguage") }]]).map(([code, locale]) => (
        <ToggleButton key={code} value={code} aria-label={locale.label} sx={buttonStyles}>
          {code === "ar" ? "ع" : code.toUpperCase()}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
