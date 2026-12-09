import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import { useLanguage } from "../../context/LanguageContext";
import { useDashboardThemeMode } from "../../theme/DashboardTheme";

export default function DashboardThemeToggle({ compact = false }) {
  const { language } = useLanguage();
  const { mode, toggleMode } = useDashboardThemeMode();
  const ar = language === "ar";
  const label = mode === "dark"
    ? (ar ? "التبديل إلى الوضع الفاتح" : "Switch to light mode")
    : (ar ? "التبديل إلى الوضع الداكن" : "Switch to dark mode");

  return (
    <Tooltip title={label}>
      <IconButton
        aria-label={label}
        onClick={toggleMode}
        size={compact ? "small" : "medium"}
        sx={{
          width: compact ? 34 : 42,
          height: compact ? 34 : 42,
          color: "text.secondary",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          bgcolor: "background.paper",
          "&:hover": { bgcolor: "action.hover", color: "primary.main", borderColor: "primary.main" },
        }}
      >
        {mode === "dark" ? <LightModeRoundedIcon fontSize="small" /> : <DarkModeRoundedIcon fontSize="small" />}
      </IconButton>
    </Tooltip>
  );
}
