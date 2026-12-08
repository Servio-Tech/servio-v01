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
import { MENU_DESIGN_DEFAULT, getMenuDesign } from "../../utils/menuDesign";

const OPTIONS = [
  { id: "current", icon: <ViewQuiltRoundedIcon />, ar: "الشبكة الكلاسيكية", en: "Classic grid", hintAr: "بحث ظاهر، تصنيفات سريعة، وبطاقات متوازنة للطلب السريع.", hintEn: "Visible search, quick categories, and balanced cards.", preview: "current", featureAr: "أفضل للمنيو المتنوع", featureEn: "Best for broad menus" },
  { id: "bars", icon: <ViewAgendaRoundedIcon />, ar: "القائمة السريعة", en: "Quick list", hintAr: "صف واحد لكل صنف؛ ممتاز للمقارنة والطلب المتكرر.", hintEn: "One row per item for fast scanning and repeat orders.", preview: "bars", featureAr: "أسرع في الاختيار", featureEn: "Fastest to scan" },
  { id: "cards", icon: <CollectionsRoundedIcon />, ar: "التجربة البصرية", en: "Immersive cards", hintAr: "صور كبيرة، تنقل علوي، وفلاتر تفتح عند الطلب.", hintEn: "Large imagery, top navigation, and on-demand filters.", preview: "cards", featureAr: "أقوى للمطاعم", featureEn: "Best for visual brands" },
];

const DEFAULT = MENU_DESIGN_DEFAULT;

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
  const [draft, setDraft] = useState(getMenuDesign({ ...DEFAULT, ...(storeInfo?.menu_design || {}) }));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => { setDraft(getMenuDesign({ ...DEFAULT, ...(storeInfo?.menu_design || {}) })); }, [storeInfo?.menu_design]);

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
        return <Paper key={option.id} component="button" type="button" onClick={() => setDraft(getMenuDesign({ ...draft, style: option.id }))} sx={{ flex: 1, textAlign: "start", p: 1.5, borderRadius: 3, border: "1px solid", borderColor: selected ? "primary.main" : "divider", bgcolor: selected ? "rgba(244,121,32,.08)" : "background.paper", color: "inherit", cursor: "pointer", boxShadow: selected ? "0 0 0 2px rgba(244,121,32,.16)" : "none", transition: "all .2s ease", "&:hover": { borderColor: "primary.main", transform: "translateY(-2px)" } }} aria-pressed={selected}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.2 }}><Box sx={{ display: "flex", alignItems: "center", gap: .8, color: selected ? "primary.main" : "text.secondary" }}>{option.icon}<Typography fontWeight={900}>{ar ? option.ar : option.en}</Typography></Box>{selected && <CheckCircleRoundedIcon color="primary" fontSize="small" />}</Box>
          <Preview type={option.preview} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, lineHeight: 1.6 }}>{ar ? option.hintAr : option.hintEn}</Typography>
          <Typography variant="caption" sx={{ display: "block", mt: .8, color: selected ? "primary.main" : "text.secondary", fontWeight: 800 }}>{ar ? option.featureAr : option.featureEn}</Typography>
        </Paper>;
      })}
    </Stack>
    <Paper variant="outlined" sx={{ mt: 2.5, p: { xs: 1.7, sm: 2.2 }, borderRadius: 3, bgcolor: "rgba(255,255,255,.02)" }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }} justifyContent="space-between" sx={{ width: "100%" }}>
        <Box><Typography fontWeight={850}>{ar ? "تجربة العميل الناتجة" : "Resulting customer experience"}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: .35 }}>{draft.style === "cards" ? (ar ? "يتحول التنقل للأعلى، وتظهر الصور كواجهة أساسية، وتفتح الفلاتر والبحث عند الطلب." : "Navigation moves to the top, imagery becomes primary, and search/filters open on demand.") : draft.style === "bars" ? (ar ? "يبقى التنقل بالأسفل، بينما تتحول الأصناف إلى قائمة مضغوطة للتمرير والاختيار السريع." : "Bottom navigation stays familiar while items become a compact, fast-scanning list.") : (ar ? "تنقل سفلي مألوف مع بحث وتصنيفات ظاهرة وشبكة متوازنة." : "Familiar bottom navigation with visible search, categories, and a balanced grid.")}</Typography></Box>
        <Button variant="contained" startIcon={<SaveRoundedIcon />} onClick={save} disabled={saving} sx={{ alignSelf: { xs: "flex-end", sm: "auto" }, marginInlineStart: "auto", minHeight: 44, flexShrink: 0, whiteSpace: "nowrap", fontWeight: 900, px: 3 }}>{saving ? (ar ? "جاري الحفظ..." : "Saving...") : (ar ? "حفظ التصميم" : "Save design")}</Button>
      </Stack>
      {notice && <Typography role="status" color={notice.includes("تعذر") || notice.includes("Could not") ? "error" : "success.main"} sx={{ mt: 1.5, fontWeight: 750 }}>{notice}</Typography>}
    </Paper>
  </Box>;
}
