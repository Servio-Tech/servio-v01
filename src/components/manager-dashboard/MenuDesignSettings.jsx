import { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import CloudUploadRoundedIcon from "@mui/icons-material/CloudUploadRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import { useStore } from "../../context/StoreInfoContext";
import { useLanguage } from "../../context/LanguageContext";
import { useBranch } from "../../context/BranchContext";
import { compressImage } from "../../utils/compressImage";
import { MENU_DESIGN_DEFAULT, MENU_DESIGNS, getMenuDesign } from "../../utils/menuDesign";

const DESIGN_IDS = Object.keys(MENU_DESIGNS);
const buttonLabels = { filled: ["Filled", "ممتلئ"], outline: ["Outline", "مخطط"], soft: ["Soft", "ناعم"] };
const iconLabels = { outline: ["Outline", "مخطط"], filled: ["Filled", "ممتلئ"] };

function DesignPreview({ design }) {
  return <Box className={`menu-design-preview menu-design-preview--${design.id}`} style={{ "--preview-accent": design.primaryColor, "--preview-surface": design.secondaryColor }} aria-hidden="true"><span /><span /><i /><b /></Box>;
}

export default function MenuDesignSettings() {
  const { language } = useLanguage();
  const { storeInfo, updateStoreInfo } = useStore();
  const { subscription, subscriptionLoading } = useBranch();
  const ar = language !== "en";
  const isPro = subscription?.plan === "pro";
  const initial = useMemo(() => getMenuDesign({ ...MENU_DESIGN_DEFAULT, ...(storeInfo?.menu_design || {}) }), [storeInfo?.menu_design]);
  const [draft, setDraft] = useState(initial);
  const [storeName, setStoreName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => { setDraft(initial); setStoreName(storeInfo?.store_name || ""); setLogoUrl(storeInfo?.logo_url || ""); }, [initial, storeInfo?.store_name, storeInfo?.logo_url]);
  const selected = getMenuDesign(draft);
  const setDraftField = (key, value) => setDraft((current) => getMenuDesign({ ...current, [key]: value }));
  const choose = (id) => {
    const design = MENU_DESIGNS[id];
    if (design.tier === "pro" && !isPro) { setNotice({ severity: "info", text: ar ? "هذا القالب متاح في خطة Pro. يمكنك معاينته بعد الترقية." : "This template is available on Pro. Upgrade to preview it." }); return; }
    setDraft(getMenuDesign({ ...draft, style: id }));
  };
  const uploadLogo = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try { setLogoUrl(await compressImage(file, { maxWidth: 800, maxHeight: 800, quality: 0.8 })); }
    catch (error) { setNotice({ severity: "error", text: error.message || (ar ? "تعذر قراءة الشعار" : "Could not read logo") }); }
  };
  const save = async () => {
    if (saving) return;
    setSaving(true); setNotice(null);
    try {
      const result = await updateStoreInfo({ ...storeInfo, store_name: storeName.trim(), logo_url: logoUrl, menu_design: selected });
      setNotice(result?.error ? { severity: "error", text: result.error.message || (ar ? "تعذر الحفظ" : "Could not save") } : { severity: "success", text: ar ? "تم حفظ هوية وتصميم المنيو" : "Menu identity and design saved" });
    } finally { setSaving(false); }
  };

  return <Box sx={{ maxWidth: 1180, mx: "auto", pt: 1 }} dir={ar ? "rtl" : "ltr"}>
    <Box sx={{ mb: 2.5 }}><Typography variant="overline" sx={{ color: "primary.main", fontWeight: 900 }}>{ar ? "تجربة العميل / تخصيص المنيو" : "CUSTOMER EXPERIENCE / MENU CUSTOMIZATION"}</Typography><Typography component="h1" variant="h5" sx={{ fontWeight: 900 }}>{ar ? "ابنِ حضور المحل قبل أول طلب" : "Build the store presence before the first order"}</Typography><Typography color="text.secondary" sx={{ mt: .5 }}>{ar ? "اختر طابعًا كاملًا، ثم ثبّت اسم المحل وشعاره وأسلوب الأزرار والأيقونات في كل صفحات العميل." : "Choose a complete visual direction, then apply the store name, logo, button and icon language across every customer page."}</Typography></Box>
    <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, mb: 2.5, borderRadius: 3 }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ xs: "stretch", sm: "center" }}>
        <Avatar src={logoUrl || "/logo-icon.webp"} alt={storeName} variant="rounded" sx={{ width: 72, height: 72, border: "1px solid", borderColor: "divider" }} />
        <Box sx={{ flex: 1 }}><Typography fontWeight={900}>{ar ? "هوية المحل" : "Store identity"}</Typography><Typography variant="body2" color="text.secondary">{ar ? "الاسم والشعار يظهران في كل القوالب والصفحات." : "The name and logo appear across every template and customer page."}</Typography></Box>
        <TextField size="small" label={ar ? "اسم المحل" : "Store name"} value={storeName} onChange={(event) => setStoreName(event.target.value)} required sx={{ minWidth: { sm: 240 } }} />
        <Button component="label" variant="outlined" startIcon={<CloudUploadRoundedIcon />} sx={{ minHeight: 44, whiteSpace: "nowrap" }}>{ar ? "إضافة شعار" : "Add logo"}<input hidden type="file" accept="image/*" onChange={uploadLogo} /></Button>
      </Stack>
    </Paper>
    <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mb: 2.5 }}>
      <Paper variant="outlined" sx={{ p: 2, flex: 1, borderRadius: 3 }}><Typography fontWeight={900} sx={{ mb: 1 }}>{ar ? "الألوان" : "Colors"}</Typography><Stack direction="row" spacing={1.5}><TextField type="color" label={ar ? "اللون الأساسي" : "Primary"} value={selected.primaryColor} onChange={(e) => setDraftField("primaryColor", e.target.value.toUpperCase())} sx={{ flex: 1 }} /><TextField type="color" label={ar ? "الخلفية" : "Surface"} value={selected.secondaryColor} onChange={(e) => setDraftField("secondaryColor", e.target.value.toUpperCase())} sx={{ flex: 1 }} /></Stack></Paper>
      <Paper variant="outlined" sx={{ p: 2, flex: 1, borderRadius: 3 }}><Typography fontWeight={900} sx={{ mb: 1 }}>{ar ? "لغة المكونات" : "Component language"}</Typography><Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}><TextField select size="small" label={ar ? "الأزرار" : "Buttons"} value={selected.buttonVariant} onChange={(e) => setDraftField("buttonVariant", e.target.value)} SelectProps={{ native: true }} sx={{ flex: 1 }}>{Object.keys(buttonLabels).map((key) => <option key={key} value={key}>{buttonLabels[key][ar ? 1 : 0]}</option>)}</TextField><TextField select size="small" label={ar ? "الأيقونات" : "Icons"} value={selected.iconVariant} onChange={(e) => setDraftField("iconVariant", e.target.value)} SelectProps={{ native: true }} sx={{ flex: 1 }}>{Object.keys(iconLabels).map((key) => <option key={key} value={key}>{iconLabels[key][ar ? 1 : 0]}</option>)}</TextField></Stack></Paper>
    </Stack>
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "end", mb: 1.2 }}><Box><Typography variant="h6" fontWeight={900}>{ar ? "القوالب" : "Templates"}</Typography><Typography variant="body2" color="text.secondary">{ar ? "5 قوالب Starter مفتوحة + 5 قوالب Pro مقفلة للترقية." : "5 Starter templates open + 5 Pro templates locked for upgrade."}</Typography></Box><Chip label={subscriptionLoading ? "…" : isPro ? "PRO / 10 unlocked" : "STARTER / 5 unlocked"} color={isPro ? "success" : "default"} /></Box>
    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 1.5 }}>
      {DESIGN_IDS.map((id) => { const design = MENU_DESIGNS[id]; const locked = design.tier === "pro" && !isPro; const active = selected.style === id; return <Paper key={id} component="button" type="button" onClick={() => choose(id)} disabled={locked} aria-pressed={active} sx={{ position: "relative", p: 1.4, textAlign: "start", borderRadius: 3, border: "1px solid", borderColor: active ? design.primaryColor : "divider", bgcolor: active ? "action.selected" : "background.paper", color: "inherit", cursor: locked ? "not-allowed" : "pointer", opacity: locked ? .64 : 1, transition: "transform .2s ease, border-color .2s ease", "&:hover": locked ? {} : { transform: "translateY(-2px)", borderColor: design.primaryColor } }}><Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}><Typography fontWeight={900}>{ar ? design.labelAr : design.labelEn}</Typography>{locked ? <LockRoundedIcon fontSize="small" /> : active ? <CheckCircleRoundedIcon fontSize="small" sx={{ color: design.primaryColor }} /> : null}</Box><DesignPreview design={design} /><Typography variant="body2" color="text.secondary" sx={{ mt: 1, lineHeight: 1.55 }}>{ar ? design.descriptionAr : design.labelEn}</Typography><Typography variant="caption" sx={{ display: "block", mt: .7, fontWeight: 900, color: design.primaryColor }}>{design.buttonVariant.toUpperCase()} · {design.iconVariant.toUpperCase()} · {design.navPlacement.toUpperCase()}</Typography>{locked && <Typography variant="caption" sx={{ display: "block", mt: .5, fontWeight: 800 }}>{ar ? "متاح في Pro" : "Available on Pro"}</Typography>}</Paper>; })}
    </Box>
    <Paper variant="outlined" sx={{ mt: 2.5, p: 2, borderRadius: 3 }}><Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }} justifyContent="space-between"><Box><Typography fontWeight={900}>{ar ? `المحدد الآن: ${selected.labelAr}` : `Selected: ${selected.labelEn}`}</Typography><Typography variant="body2" color="text.secondary">{ar ? "التنقل والوظائف الأساسية تبقى موجودة في المنيو والسلة والمساعد والتتبع والمساعدة." : "Core functionality remains available in menu, cart, assistant, tracking and help."}</Typography></Box><Button variant="contained" startIcon={<SaveRoundedIcon />} onClick={save} disabled={saving || !storeName.trim()} sx={{ minHeight: 46, fontWeight: 900 }}>{saving ? (ar ? "جاري الحفظ..." : "Saving...") : (ar ? "حفظ التخصيص" : "Save customization")}</Button></Stack>{notice && <Alert severity={notice.severity} sx={{ mt: 1.5 }}>{notice.text}</Alert>}</Paper>
  </Box>;
}
