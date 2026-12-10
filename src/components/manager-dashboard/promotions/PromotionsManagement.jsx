import { useCallback, useEffect, useMemo, useState } from "react";
import supabase from "../../../supabase";
import { useMenu } from "../../../context/MenuContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useStore } from "../../../context/StoreInfoContext";
import { useBranch } from "../../../context/BranchContext";
import { useTenant } from "../../../context/TenantContext";
import { useHistory } from "../../../context/HistoryContext";
import { calculatePromotionAnalytics } from "../../../utils/promotionAnalytics";
import dayjs from "dayjs";
import "dayjs/locale/ar";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import InputAdornment from "@mui/material/InputAdornment";
import Switch from "@mui/material/Switch";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Divider from "@mui/material/Divider";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import ShoppingCartRoundedIcon from "@mui/icons-material/ShoppingCartRounded";
import SavingsRoundedIcon from "@mui/icons-material/SavingsRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";

const emptyForm = { id: "", name: "", startsDate: "", startsTime: "", endsDate: "", endsTime: "", discountType: "percentage", discountValue: "10", enabled: true, items: [] };
const calculateSalePrice = (price, discountType, discountValue) => {
  const original = Number(price || 0);
  const discount = Number(discountValue);
  if (!Number.isFinite(original) || !Number.isFinite(discount) || discount <= 0) return "";
  const originalCents = Math.round(original * 100);
  const discountCents = Math.round(discount * 100);
  const saleCents = discountType === "percentage"
    ? Math.round(originalCents * (10000 - discountCents) / 10000)
    : originalCents - discountCents;
  return (Math.max(0, saleCents) / 100).toFixed(2);
};
const localInputValue = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};
const dateLabel = (value, locale) => value ? new Date(value).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—";

function PromotionKpiCard({ icon, label, value, hint }) {
  return <Box sx={{ p: 1.6, minWidth: 0, border: "1px solid", borderColor: "divider", borderRadius: 2.5, bgcolor: "background.paper" }}>
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, color: "primary.main" }}>
      <Box sx={{ width: 34, height: 34, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 1.75, bgcolor: "rgba(244,121,32,.12)" }}>{icon}</Box>
      <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.45 }}>{label}</Typography>
    </Box>
    <Typography variant="h5" fontWeight={950} sx={{ mt: 1, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
    {hint && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: .25 }}>{hint}</Typography>}
  </Box>;
}

export default function PromotionsManagement() {
  const { language } = useLanguage();
  const { storeInfo } = useStore();
  const { tenantId } = useTenant();
  const { selectedBranchId, selectedBranch } = useBranch();
  const { items: menuItems = [], categoriesList = [], refreshMenu } = useMenu();
  const { finishedOrders = [], ordersLoading, ordersLoadError } = useHistory();
  const ar = language === "ar";
  const currency = storeInfo?.currency || (ar ? "ر.س" : "SAR");
  const [promotions, setPromotions] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const copy = ar ? {
    eyebrow: "عروض المنيو", title: "إدارة العروض", intro: "أنشئ عروضًا محددة المدة واختر الأصناف وحدد خصمًا بالنسبة أو بمبلغ ثابت.",
    create: "إنشاء عرض", edit: "تعديل", delete: "حذف", name: "اسم العرض", nameHint: "مثال: عرض نهاية الأسبوع", allCategories: "الكل", categoryLabel: "تصنيفات المنيو", noMatchingItems: "لا توجد أصناف تطابق هذا البحث أو التصنيف.",
    discountType: "نوع الخصم", percentage: "نسبة مئوية", fixed: "مبلغ ثابت", percentValue: "نسبة الخصم (%)", fixedValue: "مبلغ الخصم", discountTag: "خصم",
    start: "تاريخ بداية العرض", end: "تاريخ نهاية العرض", startTime: "ساعة البداية", endTime: "ساعة النهاية", selectItems: "الأصناف المشمولة", search: "ابحث عن صنف بالاسم",
    chosen: "صنف مختار", old: "السعر الأصلي", sale: "السعر بعد الخصم", publish: "تفعيل العرض", enabled: "مفعّل", disabled: "متوقف",
    save: "حفظ العرض", cancel: "إلغاء", empty: "لا توجد عروض لهذا الفرع بعد.", loading: "جارٍ تحميل العروض…",
    scheduled: "مجدول", live: "ساري الآن", expired: "منتهي", off: "متوقف", starts: "يبدأ", ends: "ينتهي", items: "أصناف",
    saved: "تم حفظ العرض بنجاح.", deleted: "تم حذف العرض.", itemRequired: "اختر صنفًا واحدًا على الأقل.",
    invalidDates: "تحقق من وقت البداية والنهاية؛ يجب أن تكون النهاية بعد البداية.", invalidPrices: "يجب أن يكون سعر العرض أقل من السعر الأصلي وألا يقل عن صفر.", invalidDiscount: "أدخل خصمًا أكبر من صفر، وبحد أقصى 100٪، ويجب أن يقل المبلغ الثابت عن سعر كل صنف.",
    deleteConfirm: "هل تريد حذف هذا العرض؟", loadError: "تعذر تحميل العروض.", emptyItems: "لا توجد أصناف متاحة في هذا الفرع.",
    kpiTitle: "قراءة أداء العروض", kpiHint: "محسوبة من الطلبات المدفوعة غير الملغاة داخل مدة العرض.", totalPromotions: "إجمالي العروض", livePromotions: "العروض السارية الآن", beneficiaries: "الطلبات المستفيدة", orderedUnits: "مرات طلب أصناف العرض", discountedRevenue: "مبيعات أصناف العروض", savings: "الوفر الممنوح", ordersLoading: "جارٍ تحميل مؤشرات الطلبات…", ordersError: "تعذّر تحميل سجل الطلبات؛ مؤشرات العروض غير متاحة حاليًا.", beneficiariesShort: "طلبات مستفيدة", orderedUnitsShort: "وحدة مباعة", revenueShort: "مبيعات الأصناف", savingsShort: "وفر للعميل",
  } : {
    eyebrow: "MENU PROMOTIONS", title: "Manage promotions", intro: "Schedule limited-time offers, choose menu items and set a percentage or fixed-amount discount.",
    create: "Create promotion", edit: "Edit", delete: "Delete", name: "Promotion name", nameHint: "e.g. Weekend offer", allCategories: "All", categoryLabel: "Menu categories", noMatchingItems: "No menu items match this search or category.",
    discountType: "Discount type", percentage: "Percentage", fixed: "Fixed amount", percentValue: "Discount (%)", fixedValue: "Discount amount", discountTag: "Off",
    start: "Start date", end: "End date", startTime: "Start time", endTime: "End time", selectItems: "Included menu items", search: "Search menu items",
    chosen: "selected item", old: "Regular price", sale: "Price after discount", publish: "Enable promotion", enabled: "Enabled", disabled: "Paused",
    save: "Save promotion", cancel: "Cancel", empty: "No promotions for this branch yet.", loading: "Loading promotions…",
    scheduled: "Scheduled", live: "Live now", expired: "Ended", off: "Paused", starts: "Starts", ends: "Ends", items: "items",
    saved: "Promotion saved.", deleted: "Promotion deleted.", itemRequired: "Choose at least one menu item.",
    invalidDates: "Check the start and end times; the end must be later than the start.", invalidPrices: "Offer prices must be non-negative and below each regular price.", invalidDiscount: "Enter a discount greater than zero and no more than 100%; a fixed amount must be below every item price.",
    deleteConfirm: "Delete this promotion?", loadError: "Could not load promotions.", emptyItems: "No available menu items in this branch.",
    kpiTitle: "Promotion performance", kpiHint: "Calculated from paid, non-cancelled orders placed during each promotion.", totalPromotions: "Total promotions", livePromotions: "Live now", beneficiaries: "Beneficiary orders", orderedUnits: "Promoted units ordered", discountedRevenue: "Promotion item sales", savings: "Customer savings", ordersLoading: "Loading order metrics…", ordersError: "Order history could not be loaded; promotion metrics are unavailable.", beneficiariesShort: "beneficiary orders", orderedUnitsShort: "units sold", revenueShort: "item sales", savingsShort: "customer savings",
  };

  const loadPromotions = useCallback(async () => {
    if (!tenantId || !selectedBranchId) { setPromotions([]); return; }
    setLoading(true);
    setError("");
    const { data, error: loadError } = await supabase.from("menu_promotions")
      .select("id,name,starts_at,ends_at,enabled,discount_type,discount_value,created_at,menu_promotion_items(id,menu_item_id,original_price,sale_price)")
      .eq("tenant_id", tenantId).eq("branch_id", selectedBranchId).order("created_at", { ascending: false });
    if (loadError) setError(loadError.message || copy.loadError);
    else setPromotions(data || []);
    setLoading(false);
  }, [tenantId, selectedBranchId]);

  useEffect(() => { void loadPromotions(); }, [loadPromotions]);

  const availableItems = useMemo(() => menuItems.filter((item) => item.available !== false), [menuItems]);
  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return availableItems.filter((item) => (
      (categoryFilter === "all" || String(item.category_id) === String(categoryFilter))
      && (!query || String(item.name || "").toLocaleLowerCase().includes(query))
    ));
  }, [availableItems, search, categoryFilter]);
  const selectedIds = useMemo(() => new Set(form.items.map((item) => String(item.menu_item_id))), [form.items]);
  const promotionAnalytics = useMemo(() => calculatePromotionAnalytics(promotions, finishedOrders), [promotions, finishedOrders]);
  const livePromotions = useMemo(() => {
    const now = Date.now();
    return promotions.filter((promotion) => promotion.enabled && new Date(promotion.starts_at).getTime() <= now && new Date(promotion.ends_at).getTime() > now).length;
  }, [promotions]);
  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const beginEdit = (promotion) => {
    setError(""); setSuccess("");
    setFormOpen(true);
    const startsAt = localInputValue(promotion.starts_at);
    const endsAt = localInputValue(promotion.ends_at);
    setForm({
      id: promotion.id,
      name: promotion.name || "",
      startsDate: startsAt.slice(0, 10),
      startsTime: startsAt.slice(11, 16),
      endsDate: endsAt.slice(0, 10),
      endsTime: endsAt.slice(11, 16),
      discountType: promotion.discount_type || "percentage",
      discountValue: String(promotion.discount_value ?? "10"),
      enabled: Boolean(promotion.enabled),
      items: (promotion.menu_promotion_items || []).map((item) => ({ menu_item_id: item.menu_item_id, sale_price: String(item.sale_price) })),
    });
    setSearch("");
  };

  const toggleItem = (item) => {
    setForm((current) => {
      const present = current.items.some((entry) => String(entry.menu_item_id) === String(item.id));
      return { ...current, items: present
        ? current.items.filter((entry) => String(entry.menu_item_id) !== String(item.id))
        : [...current.items, { menu_item_id: item.id, sale_price: calculateSalePrice(item.price, current.discountType, current.discountValue) }] };
    });
  };
  const setDiscountField = (key, value) => setForm((current) => {
    const discountType = key === "discountType" ? value : current.discountType;
    const discountValue = key === "discountValue" ? value : current.discountValue;
    return {
      ...current,
      [key]: value,
      items: current.items.map((entry) => {
        const item = availableItems.find((row) => String(row.id) === String(entry.menu_item_id));
        return { ...entry, sale_price: calculateSalePrice(item?.price, discountType, discountValue) };
      }),
    };
  });
  const discountAmount = Number(form.discountValue);
  const discountIsValid = Number.isFinite(discountAmount) && discountAmount > 0
    && (form.discountType !== "percentage" || discountAmount <= 100)
    && form.items.every((entry) => {
      const item = availableItems.find((row) => String(row.id) === String(entry.menu_item_id));
      const sale = Number(calculateSalePrice(item?.price, form.discountType, form.discountValue));
      return item && Number.isFinite(sale) && sale >= 0 && sale < Number(item.price || 0);
    });

  const handleSave = async (event) => {
    event.preventDefault(); setError(""); setSuccess("");
    if (!form.items.length) { setError(copy.itemRequired); return; }
    const starts = new Date(`${form.startsDate}T${form.startsTime}`); const ends = new Date(`${form.endsDate}T${form.endsTime}`);
    if (!form.startsDate || !form.startsTime || !form.endsDate || !form.endsTime || Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime()) || ends <= starts) { setError(copy.invalidDates); return; }
    if (!discountIsValid) { setError(copy.invalidDiscount); return; }
    const itemPayload = form.items.map((entry) => ({ menu_item_id: entry.menu_item_id }));
    setSaving(true);
    try {
      const { error: saveError } = await supabase.rpc("save_menu_promotion", {
        p_promotion_id: form.id || null,
        p_branch_id: selectedBranchId,
        p_name: form.name.trim(),
        p_starts_at: starts.toISOString(),
        p_ends_at: ends.toISOString(),
        p_enabled: form.enabled,
        p_items: itemPayload,
        p_discount_type: form.discountType,
        p_discount_value: discountAmount,
      });
      if (saveError) throw saveError;
      setForm({ ...emptyForm }); setFormOpen(false); setSearch(""); setSuccess(copy.saved);
      await loadPromotions();
      void refreshMenu?.();
    } catch (saveError) {
      setError(saveError?.message || copy.loadError);
    } finally { setSaving(false); }
  };

  const togglePromotion = async (promotion) => {
    setError(""); setSuccess("");
    const { error: updateError } = await supabase.from("menu_promotions").update({ enabled: !promotion.enabled })
      .eq("id", promotion.id).eq("tenant_id", tenantId).eq("branch_id", selectedBranchId);
    if (updateError) setError(updateError.message || copy.loadError);
    else { await loadPromotions(); void refreshMenu?.(); }
  };
  const deletePromotion = async (promotion) => {
    if (!window.confirm(copy.deleteConfirm)) return;
    setError(""); setSuccess("");
    const { error: deleteError } = await supabase.from("menu_promotions").delete()
      .eq("id", promotion.id).eq("tenant_id", tenantId).eq("branch_id", selectedBranchId);
    if (deleteError) setError(deleteError.message || copy.loadError);
    else { setPromotions((current) => current.filter((entry) => entry.id !== promotion.id)); setSuccess(copy.deleted); void refreshMenu?.(); }
  };

  const statusOf = (promotion) => {
    const now = Date.now();
    if (!promotion.enabled) return { label: copy.off, color: "default" };
    if (new Date(promotion.starts_at).getTime() > now) return { label: copy.scheduled, color: "info" };
    if (new Date(promotion.ends_at).getTime() <= now) return { label: copy.expired, color: "default" };
    return { label: copy.live, color: "success" };
  };
  const amount = (value) => Number(value || 0).toLocaleString(ar ? "ar-SA" : "en-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return <Box dir={ar ? "rtl" : "ltr"} sx={{ minWidth: 0, color: "text.primary" }}>
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: { xs: "stretch", sm: "flex-end" }, flexDirection: { xs: "column", sm: "row" }, gap: 2, mb: 2.5 }}>
      <Box>
        <Typography variant="overline" sx={{ display: "block", color: "primary.main", fontWeight: 900, letterSpacing: ".12em", lineHeight: 1.3 }}>{copy.eyebrow}</Typography>
        <Typography component="h1" variant="h5" sx={{ color: "text.primary", fontWeight: 900, mt: .5 }}>{copy.title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{copy.intro}{selectedBranch?.name ? ` · ${selectedBranch.name}` : ""}</Typography>
      </Box>
      {!formOpen && <Button onClick={() => { setError(""); setForm({ ...emptyForm }); setFormOpen(true); }} variant="contained" startIcon={<AddRoundedIcon />} sx={{ fontWeight: 850, px: 2.25, alignSelf: { xs: "stretch", sm: "auto" } }}>{copy.create}</Button>}
    </Box>

    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {success && <Alert severity="success" onClose={() => setSuccess("")} sx={{ mb: 2 }}>{success}</Alert>}

    <Box sx={{ mb: 3 }}>
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1, flexWrap: "wrap", mb: 1.25 }}>
        <Typography variant="h6" fontWeight={900}>{copy.kpiTitle}</Typography>
        <Typography variant="caption" color="text.secondary">{copy.kpiHint}</Typography>
      </Box>
      {ordersLoadError && <Alert severity="warning" sx={{ mb: 1.25 }}>{copy.ordersError}</Alert>}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2,minmax(0,1fr))", sm: "repeat(3,minmax(0,1fr))", xl: "repeat(6,minmax(0,1fr))" }, gap: 1 }}>
        <PromotionKpiCard icon={<LocalOfferOutlinedIcon fontSize="small" />} label={copy.totalPromotions} value={promotions.length} />
        <PromotionKpiCard icon={<EventRoundedIcon fontSize="small" />} label={copy.livePromotions} value={livePromotions} />
        <PromotionKpiCard icon={<PeopleAltRoundedIcon fontSize="small" />} label={copy.beneficiaries} value={ordersLoading || ordersLoadError ? "—" : promotionAnalytics.summary.beneficiaryOrders} />
        <PromotionKpiCard icon={<ShoppingCartRoundedIcon fontSize="small" />} label={copy.orderedUnits} value={ordersLoading || ordersLoadError ? "—" : promotionAnalytics.summary.orderedUnits} />
        <PromotionKpiCard icon={<PaymentsRoundedIcon fontSize="small" />} label={copy.discountedRevenue} value={ordersLoading || ordersLoadError ? "—" : `${amount(promotionAnalytics.summary.discountedRevenue)} ${currency}`} />
        <PromotionKpiCard icon={<SavingsRoundedIcon fontSize="small" />} label={copy.savings} value={ordersLoading || ordersLoadError ? "—" : `${amount(promotionAnalytics.summary.savings)} ${currency}`} />
      </Box>
    </Box>

    {formOpen && <Box component="form" onSubmit={handleSave} sx={{ mb: 3, p: { xs: 1.5, sm: 2.25 }, border: "1px solid", borderColor: "primary.main", borderRadius: 3, bgcolor: "background.paper", boxShadow: "0 12px 35px rgba(244,121,32,.08)" }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, mb: 2 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}><LocalOfferOutlinedIcon color="primary" /><Typography variant="h6" fontWeight={900}>{form.id ? copy.edit : copy.create}</Typography></Box>
        <IconButton aria-label={copy.cancel} size="small" onClick={() => { setForm({ ...emptyForm }); setFormOpen(false); setError(""); }}><DeleteOutlineRoundedIcon /></IconButton>
      </Box>
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale={ar ? "ar" : "en"}>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))" }, gap: 1.5 }}>
        <TextField required fullWidth label={copy.name} placeholder={copy.nameHint} value={form.name} onChange={(event) => setField("name", event.target.value)} inputProps={{ maxLength: 80 }} sx={{ gridColumn: { sm: "1 / -1" } }} />
        <DatePicker label={copy.start} value={form.startsDate ? dayjs(form.startsDate) : null} onChange={(value) => setField("startsDate", value?.isValid() ? value.format("YYYY-MM-DD") : "")} format="YYYY/MM/DD" slotProps={{ field: { clearable: true }, textField: { required: true, fullWidth: true, size: "small", slotProps: { inputLabel: { shrink: true } } } }} />
        <TextField required fullWidth type="time" label={copy.startTime} value={form.startsTime} onChange={(event) => setField("startsTime", event.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { dir: "ltr" } }} />
        <DatePicker label={copy.end} value={form.endsDate ? dayjs(form.endsDate) : null} onChange={(value) => setField("endsDate", value?.isValid() ? value.format("YYYY-MM-DD") : "")} format="YYYY/MM/DD" slotProps={{ field: { clearable: true }, textField: { required: true, fullWidth: true, size: "small", slotProps: { inputLabel: { shrink: true } } } }} />
        <TextField required fullWidth type="time" label={copy.endTime} value={form.endsTime} onChange={(event) => setField("endsTime", event.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { dir: "ltr" } }} />
        <TextField select fullWidth label={copy.discountType} value={form.discountType} onChange={(event) => setDiscountField("discountType", event.target.value)}>
          <MenuItem value="percentage">{copy.percentage}</MenuItem>
          <MenuItem value="fixed">{copy.fixed}</MenuItem>
        </TextField>
        <TextField required fullWidth type="number" label={form.discountType === "percentage" ? copy.percentValue : `${copy.fixedValue} (${currency})`} value={form.discountValue} onChange={(event) => setDiscountField("discountValue", event.target.value)} inputProps={{ min: 0.01, max: form.discountType === "percentage" ? 100 : undefined, step: 0.01 }} />
      </Box>
      </LocalizationProvider>
      <Box sx={{ display: "flex", alignItems: "center", gap: .5, mt: 1 }}><Switch checked={form.enabled} onChange={(event) => setField("enabled", event.target.checked)} color="success" /><Typography variant="body2" fontWeight={750}>{copy.publish}</Typography></Box>
      <Divider sx={{ my: 1.5 }} />
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: { xs: "stretch", lg: "center" }, flexDirection: { xs: "column", lg: "row" }, flexWrap: "wrap", gap: 1, mb: 1.25 }}>
        <Typography variant="subtitle1" fontWeight={900}>{copy.selectItems} <Typography component="span" variant="caption" color="text.secondary">({form.items.length} {copy.chosen})</Typography></Typography>
        <Box sx={{ display: "flex", alignItems: "center", flexDirection: { xs: "column", sm: "row" }, gap: 1, minWidth: 0, maxWidth: "100%" }}>
          <TextField size="small" placeholder={copy.search} value={search} onChange={(event) => setSearch(event.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} sx={{ width: { xs: "100%", sm: 240 }, flexShrink: 0 }} />
          <Box role="group" aria-label={copy.categoryLabel} sx={{ display: "flex", alignItems: "center", gap: .75, width: { xs: "100%", sm: "auto" }, minWidth: 0, maxWidth: "100%", overflowX: "auto", py: .25, scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
            {[{ id: "all", label: copy.allCategories }, ...categoriesList.map((category) => ({ id: category.id, label: ar ? category.name : (category.name_en || category.name) }))].map((category) => {
              const selected = String(categoryFilter) === String(category.id);
              return <Chip key={category.id} label={category.label} clickable aria-pressed={selected} color={selected ? "primary" : "default"} variant={selected ? "filled" : "outlined"} onClick={() => setCategoryFilter(category.id)} sx={{ flexShrink: 0, fontWeight: selected ? 800 : 650 }} />;
            })}
          </Box>
        </Box>
      </Box>
      {!availableItems.length ? <Alert severity="info">{copy.emptyItems}</Alert> : !filteredItems.length ? <Alert severity="info">{copy.noMatchingItems}</Alert> : <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2,minmax(0,1fr))" }, gap: 1, maxHeight: 360, overflowY: "auto", p: .25 }}>
        {filteredItems.map((item) => {
          const selected = selectedIds.has(String(item.id));
          const selectedData = form.items.find((entry) => String(entry.menu_item_id) === String(item.id));
          return <Box key={item.id} sx={{ display: "flex", alignItems: "center", gap: .75, p: 1, border: "1px solid", borderColor: selected ? "primary.main" : "divider", borderRadius: 2, bgcolor: selected ? "action.selected" : "background.default", minWidth: 0 }}>
            <Switch size="small" checked={selected} onChange={() => toggleItem(item)} slotProps={{ input: { "aria-label": `${selected ? (ar ? "إزالة" : "Remove") : (ar ? "تضمين" : "Include")} ${item.name}` } }} />
            <Box sx={{ flex: 1, minWidth: 0 }}><Typography variant="body2" fontWeight={850} noWrap>{item.name}</Typography><Typography variant="caption" color="text.secondary">{copy.old}: {amount(item.price)} {currency}</Typography></Box>
            {selected && <TextField size="small" type="number" label={copy.sale} value={selectedData?.sale_price ?? ""} slotProps={{ input: { readOnly: true }, htmlInput: { "aria-label": `${copy.sale} ${item.name}` } }} sx={{ width: 145 }} />}
          </Box>;
        })}
      </Box>}
      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 2 }}><Button color="inherit" onClick={() => { setForm({ ...emptyForm }); setFormOpen(false); setError(""); }}>{copy.cancel}</Button><Button type="submit" variant="contained" disabled={saving || !form.name.trim() || !form.startsDate || !form.startsTime || !form.endsDate || !form.endsTime || !form.items.length} sx={{ fontWeight: 850 }}>{saving ? <CircularProgress size={20} color="inherit" /> : copy.save}</Button></Box>
    </Box>}

    {loading ? <Box role="status" sx={{ display: "flex", justifyContent: "center", py: 5 }}><CircularProgress size={24} /><Typography color="text.secondary" sx={{ ml: 1 }}>{copy.loading}</Typography></Box>
      : promotions.length === 0 ? <Box sx={{ textAlign: "center", py: 6, px: 2, border: "1px dashed", borderColor: "divider", borderRadius: 3, bgcolor: "background.paper" }}><EventRoundedIcon sx={{ fontSize: 34, color: "text.secondary", mb: .5 }} /><Typography fontWeight={850}>{copy.empty}</Typography></Box>
      : <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "repeat(2,minmax(0,1fr))" }, gap: 1.5 }}>
        {promotions.map((promotion) => {
          const status = statusOf(promotion);
          return <Box key={promotion.id} sx={{ p: 2, border: "1px solid", borderColor: "divider", borderRadius: 3, bgcolor: "background.paper", transition: "border-color .2s, transform .2s", "&:hover": { borderColor: "primary.main", transform: "translateY(-2px)" } }}>
            <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1 }}>
              <Box sx={{ minWidth: 0 }}><Box sx={{ display: "flex", gap: .9, alignItems: "center", flexWrap: "wrap" }}><Typography variant="h6" fontWeight={900} sx={{ overflowWrap: "anywhere" }}>{promotion.name}</Typography><Chip size="small" label={status.label} color={status.color} /><Chip size="small" variant="outlined" label={`${copy.discountTag} ${promotion.discount_type === "percentage" ? `${amount(promotion.discount_value)}%` : `${amount(promotion.discount_value)} ${currency}`}`} /></Box><Typography variant="caption" color="text.secondary">{promotion.menu_promotion_items?.length || 0} {copy.items}</Typography></Box>
              <Box sx={{ display: "flex", alignItems: "center", gap: .25 }}><IconButton size="small" aria-label={`${copy.edit} ${promotion.name}`} onClick={() => beginEdit(promotion)}><EditOutlinedIcon fontSize="small" /></IconButton><IconButton size="small" color="error" aria-label={`${copy.delete} ${promotion.name}`} onClick={() => void deletePromotion(promotion)}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Box>
            </Box>
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, mt: 1.5, p: 1.2, borderRadius: 2, bgcolor: "background.default" }}><Box><Typography variant="caption" color="text.secondary">{copy.starts}</Typography><Typography variant="body2" fontWeight={750}>{dateLabel(promotion.starts_at, ar ? "ar-SA" : "en-SA")}</Typography></Box><Box><Typography variant="caption" color="text.secondary">{copy.ends}</Typography><Typography variant="body2" fontWeight={750}>{dateLabel(promotion.ends_at, ar ? "ar-SA" : "en-SA")}</Typography></Box></Box>
            <Box sx={{ mt: 1.25, display: "flex", flexWrap: "wrap", gap: .75 }}>{(promotion.menu_promotion_items || []).map((entry) => {
              const item = availableItems.find((row) => String(row.id) === String(entry.menu_item_id));
              return <Chip key={entry.id} variant="outlined" size="small" label={`${item?.name || (ar ? "صنف" : "Item")}: ${amount(entry.original_price)} → ${amount(entry.sale_price)} ${currency}`} />;
            })}</Box>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2,minmax(0,1fr))", sm: "repeat(4,minmax(0,1fr))" }, gap: .75, mt: 1.25 }}>
              {[
                [<PeopleAltRoundedIcon fontSize="small" />, copy.beneficiariesShort, "beneficiaryOrders", false],
                [<ShoppingCartRoundedIcon fontSize="small" />, copy.orderedUnitsShort, "orderedUnits", false],
                [<PaymentsRoundedIcon fontSize="small" />, copy.revenueShort, "discountedRevenue", true],
                [<SavingsRoundedIcon fontSize="small" />, copy.savingsShort, "savings", true],
              ].map(([icon, label, key, monetary]) => <Box key={key} sx={{ p: .9, borderRadius: 1.75, bgcolor: "action.hover", minWidth: 0 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: .5, color: "primary.main" }}>{icon}<Typography variant="caption" color="text.secondary" noWrap>{label}</Typography></Box>
                <Typography variant="body2" fontWeight={900} sx={{ mt: .35, fontVariantNumeric: "tabular-nums" }}>{ordersLoading || ordersLoadError ? "—" : `${monetary ? amount(promotionAnalytics.byPromotion[promotion.id]?.[key]) : (promotionAnalytics.byPromotion[promotion.id]?.[key] || 0)}${monetary ? ` ${currency}` : ""}`}</Typography>
              </Box>)}
            </Box>
            <Divider sx={{ my: 1.25 }} />
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><Typography variant="body2" fontWeight={800}>{promotion.enabled ? copy.enabled : copy.disabled}</Typography><Switch checked={Boolean(promotion.enabled)} onChange={() => void togglePromotion(promotion)} color="success" slotProps={{ input: { "aria-label": `${copy.publish} ${promotion.name}` } }} /></Box>
          </Box>;
        })}
      </Box>}
  </Box>;
}
