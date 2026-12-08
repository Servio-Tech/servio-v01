import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ViewQuiltRoundedIcon from "@mui/icons-material/ViewQuiltRounded";
import ViewAgendaRoundedIcon from "@mui/icons-material/ViewAgendaRounded";
import CollectionsRoundedIcon from "@mui/icons-material/CollectionsRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import { useStore } from "../../context/StoreInfoContext";
import { useLanguage } from "../../context/LanguageContext";

const OPTIONS = [
  { id: "current", icon: <ViewQuiltRoundedIcon />, ar: "التصميم الحالي", en: "Current layout", hintAr: "شبكة عملية ومناسبة لكل أنواع المنيو.", hintEn: "A practical grid for every menu.", preview: "current" },
  { id: "bars", icon: <ViewAgendaRoundedIcon />, ar: "تصميم البارات", en: "Bar layout", hintAr: "قائمة أفقية سريعة للمقارنة والطلب.", hintEn: "A compact horizontal list for quick ordering.", preview: "bars" },
  { id: "cards", icon: <CollectionsRoundedIcon />, ar: "الكروت الكبيرة", en: "Large cards", hintAr: "صورة كاملة مع النص فوقها وتجربة بصرية أقوى.", hintEn: "Full-bleed imagery with text over the card.", preview: "cards" },
];

const DEFAULT = { style: "current", filterMode: "tabs" };

function Preview({ type }) {
  return <Box className={`menu-design-preview menu-design-preview--${type}`} aria-hidden="true">
    <Box className="menu-design-preview-image" />
    <Box className="menu-design-preview-copy"><Box className="menu-design-preview-line menu-design-preview-line--wide" /><Box className="menu-design-preview-line" /><Box className="menu-design-preview-price" /></Box>
  </Box>;
}

export default function MenuDesignSettings() {
  const { language } = useLanguage();
  const { storeInfo, updateStoreInfo } = useStore();
  const ar = language !== "en";
  const [draft, setDraft] = useState({ ...DEFAULT, ...(storeInfo?.menu_design || {}) });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => { setDraft({ ...DEFAULT, ...(storeInfo?.menu_design || {}) }); }, [storeInfo?.menu_design]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setNotice("");
    try {
      const result = await updateStoreInfo({ ...storeInfo, menu_design: draft });
      setNotice(result?.error ? (result.error.message || (ar ? "تعذر الحفظ" : "Could not save")) : (ar ? "تم حفظ تصميم المنيو" : "Menu design saved"));
    } finally { setSaving(false); }
  };

  return <Box sx={{ maxWidth: 1120, mx: "auto", pt: 1 }} dir={ar ? "rtl" : "ltr"}>
    <Box sx={{ mb: 2.5 }}>
      <Typography variant="overline" sx={{ color: "primary.main", fontWeight: 900, letterSpacing: ar ? 0 : ".12em" }}>{ar ? "تجربة العميل" : "CUSTOMER EXPERIENCE"}</Typography>
      <Typography component="h1" variant="h5" sx={{ fontWeight: 900 }}>{ar ? "تصميم المنيو" : "Menu design"}</Typography>
      <Typography color="text.secondary" sx={{ mt: .5 }}>{ar ? "اختر طريقة عرض الأصناف التي تظهر للعميل عند فتح رابط المنيو." : "Choose how guests see the menu when they open its link."}</Typography>
    </Box>
    <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
      {OPTIONS.map((option) => {
        const selected = draft.style === option.id;
        return <Paper key={option.id} component="button" type="button" onClick={() => setDraft((current) => ({ ...current, style: option.id, filterMode: option.id === "cards" ? "drawer" : "tabs" }))} sx={{ flex: 1, textAlign: "start", p: 1.5, borderRadius: 3, border: "1px solid", borderColor: selected ? "primary.main" : "divider", bgcolor: selected ? "rgba(244,121,32,.08)" : "background.paper", color: "inherit", cursor: "pointer", boxShadow: selected ? "0 0 0 2px rgba(244,121,32,.16)" : "none", transition: "all .2s ease", "&:hover": { borderColor: "primary.main", transform: "translateY(-2px)" } }} aria-pressed={selected}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.2 }}><Box sx={{ display: "flex", alignItems: "center", gap: .8, color: selected ? "primary.main" : "text.secondary" }}>{option.icon}<Typography fontWeight={900}>{ar ? option.ar : option.en}</Typography></Box>{selected && <CheckCircleRoundedIcon color="primary" fontSize="small" />}</Box>
          <Preview type={option.preview} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, lineHeight: 1.6 }}>{ar ? option.hintAr : option.hintEn}</Typography>
        </Paper>;
      })}
    </Stack>
    <Paper variant="outlined" sx={{ mt: 2.5, p: { xs: 1.7, sm: 2.2 }, borderRadius: 3, bgcolor: "rgba(255,255,255,.02)" }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }} justifyContent="space-between" sx={{ width: "100%" }}>
        <Box><Typography fontWeight={850}>{ar ? "الفلاتر والتنقل" : "Filters and navigation"}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: .35 }}>{draft.style === "cards" ? (ar ? "سيظهر زر الفلترة ويفتح Drawer جانبي، مع شريط تنقل سفلي آمن." : "A filter button opens a side drawer with safe bottom navigation.") : (ar ? "ستظهر التصنيفات كأشرطة أفقية أعلى الأصناف." : "Categories stay as horizontal tabs above the items.")}</Typography></Box>
        <Button variant="contained" startIcon={<SaveRoundedIcon />} onClick={save} disabled={saving} sx={{ alignSelf: { xs: "flex-end", sm: "auto" }, marginInlineStart: "auto", minHeight: 44, flexShrink: 0, whiteSpace: "nowrap", fontWeight: 900, px: 3 }}>{saving ? (ar ? "جاري الحفظ..." : "Saving...") : (ar ? "حفظ التصميم" : "Save design")}</Button>
      </Stack>
      {notice && <Typography role="status" color={notice.includes("تعذر") || notice.includes("Could not") ? "error" : "success.main"} sx={{ mt: 1.5, fontWeight: 750 }}>{notice}</Typography>}
    </Paper>
  </Box>;
}
