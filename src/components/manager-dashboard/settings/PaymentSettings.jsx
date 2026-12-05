import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  CircularProgress,
  Divider,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import CreditCardRoundedIcon from "@mui/icons-material/CreditCardRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import supabase from "../../../supabase";
import { useLanguage } from "../../../context/LanguageContext";

function PaymentSettings() {
  const { language } = useLanguage();
  const isEnglish = language === "en";
  const [settings, setSettings] = useState({
    is_active: false,
    require_payment_confirmation: false,
    has_api_key: false,
  });
  const [keyDraft, setKeyDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [settingsLoadFailed, setSettingsLoadFailed] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setSettingsLoadFailed(false);
    setError("");
    const { data, error: requestError } = await supabase.functions.invoke("tenant-payments", {
      body: { action: "settings-get" },
    });
    if (requestError) {
      setError(isEnglish ? "Could not load payment settings." : "تعذر تحميل إعدادات الدفع.");
      setSettingsLoadFailed(true);
      setLoading(false);
      return;
    }
    setSettings({
      is_active: Boolean(data?.is_active),
      require_payment_confirmation: Boolean(data?.require_payment_confirmation),
      has_api_key: Boolean(data?.has_api_key),
    });
    setSettingsLoadFailed(false);
    setLoading(false);
  }, [isEnglish]);

  useEffect(() => { void loadSettings(); }, [loadSettings]);

  const saveSettings = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    const { data, error: requestError } = await supabase.functions.invoke("tenant-payments", {
      body: {
        action: "settings-save",
        api_key: keyDraft.trim() || undefined,
        is_active: settings.is_active,
        require_payment_confirmation: settings.require_payment_confirmation,
      },
    });
    if (requestError || !data?.saved) {
      setError(isEnglish ? "Could not save these settings. Check the key and try again." : "تعذر حفظ الإعدادات. تحقق من المفتاح وحاول مجددًا.");
      setSaving(false);
      return;
    }
    setSettings({
      is_active: Boolean(data.is_active),
      require_payment_confirmation: Boolean(data.require_payment_confirmation),
      has_api_key: Boolean(data.has_api_key),
    });
    setKeyDraft("");
    setNotice(isEnglish ? "Payment settings saved." : "تم حفظ إعدادات الدفع.");
    setSaving(false);
  };

  const testConnection = async () => {
    if (testing) return;
    setTesting(true);
    setError("");
    setNotice("");
    const { data, error: requestError } = await supabase.functions.invoke("tenant-payments", {
      body: { action: "settings-test", api_key: keyDraft.trim() || undefined },
    });
    if (requestError || !data?.connected) {
      setError(isEnglish ? "Tap connection failed. Verify the secret key and try again." : "فشل الاتصال بـ Tap. راجع المفتاح السري وحاول مرة أخرى.");
    } else {
      setNotice(isEnglish ? "Tap connection succeeded." : "نجح الاتصال بـ Tap.");
    }
    setTesting(false);
  };

  if (loading) {
    return <Box sx={{ py: 5, display: "grid", placeItems: "center" }}><CircularProgress /></Box>;
  }

  const hasUsableKey = settings.has_api_key || Boolean(keyDraft.trim());
  return (
    <Stack spacing={2.25}>
      <Box>
        <Typography variant="h6" component="h2" fontWeight={900}>
          {isEnglish ? "Online payments" : "الدفع الإلكتروني"}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: .45, lineHeight: 1.75 }}>
          {isEnglish
            ? "Connect this store's Tap account. The secret key is stored server-side and is never sent back to the browser."
            : "اربط حساب Tap الخاص بهذا المتجر. يُحفظ المفتاح السري على الخادم ولا يُعاد إرساله إلى المتصفح."}
        </Typography>
      </Box>

      {(error || notice) && (
        <Alert
          severity={error ? "error" : "success"}
          action={settingsLoadFailed ? <Button color="inherit" size="small" onClick={() => { void loadSettings(); }}>{isEnglish ? "Retry" : "إعادة المحاولة"}</Button> : undefined}
          onClose={() => { setError(""); setNotice(""); }}
        >
          {error || notice}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2.25 }, borderRadius: 2.5 }}>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.2} sx={{ alignItems: "center" }}>
            <Box sx={{ width: 44, height: 44, borderRadius: 2, display: "grid", placeItems: "center", bgcolor: "rgba(244,121,32,.10)", color: "primary.main" }}>
              <CreditCardRoundedIcon />
            </Box>
            <Box>
              <Typography fontWeight={900}>Tap Payments</Typography>
              <Typography variant="body2" color="text.secondary">
                {settings.has_api_key
                  ? (isEnglish ? "A merchant key is saved." : "تم حفظ مفتاح التاجر.")
                  : (isEnglish ? "No merchant key saved yet." : "لم يُحفظ مفتاح للتاجر بعد.")}
              </Typography>
            </Box>
          </Stack>

          <TextField
            fullWidth
            type="password"
            label={isEnglish ? "Tap secret API key" : "مفتاح Tap السري"}
            placeholder={isEnglish ? "Paste a Tap secret key" : "ألصق المفتاح السري من Tap"}
            value={keyDraft}
            onChange={(event) => setKeyDraft(event.target.value.slice(0, 500))}
            autoComplete="new-password"
            spellCheck={false}
            helperText={settings.has_api_key
              ? (isEnglish ? "Leave blank to keep the saved key; enter a new key to replace it." : "اتركه فارغًا للإبقاء على المفتاح المحفوظ، أو أدخل مفتاحًا جديدًا لاستبداله.")
              : (isEnglish ? "Use the secret key from the Tap merchant dashboard, not a publishable key." : "استخدم المفتاح السري من لوحة Tap، وليس المفتاح العام." )}
            slotProps={{ htmlInput: { maxLength: 500, dir: "ltr" } }}
          />

          <Divider />

          <FormControlLabel
            control={<Switch checked={settings.is_active} disabled={!hasUsableKey || saving} onChange={(event) => setSettings((current) => ({ ...current, is_active: event.target.checked, require_payment_confirmation: event.target.checked ? current.require_payment_confirmation : false }))} />}
            label={<Box><Typography fontWeight={800}>{isEnglish ? "Enable Tap for this store" : "تفعيل Tap لهذا المتجر"}</Typography><Typography variant="body2" color="text.secondary">{isEnglish ? "Customers can choose Tap when placing a table order." : "يمكن للعملاء اختيار Tap عند إرسال طلب الطاولة."}</Typography></Box>}
            sx={{ alignItems: "flex-start", mx: 0, gap: .75, "& .MuiFormControlLabel-label": { pt: .35 } }}
          />

          <FormControlLabel
            control={<Switch checked={settings.require_payment_confirmation} disabled={!settings.is_active || !hasUsableKey || saving} onChange={(event) => setSettings((current) => ({ ...current, require_payment_confirmation: event.target.checked }))} />}
            label={<Box><Typography fontWeight={800}>{isEnglish ? "Require successful online payment before accepting an order" : "اشتراط نجاح الدفع الإلكتروني قبل قبول الطلب"}</Typography><Typography variant="body2" color="text.secondary">{isEnglish ? "When enabled, unpaid online checkouts stay hidden from the kitchen. Cash is available when this requirement is off." : "عند التفعيل، تبقى الطلبات غير المدفوعة مخفية عن المطبخ. يتاح الدفع النقدي عند إيقاف هذا الشرط."}</Typography></Box>}
            sx={{ alignItems: "flex-start", mx: 0, gap: .75, "& .MuiFormControlLabel-label": { pt: .35 } }}
          />

          <Alert severity="info" icon={<CheckCircleOutlineRoundedIcon />} sx={{ borderRadius: 2 }}>
            {isEnglish
              ? "Card details are entered on Tap's hosted checkout. Servio confirms payment with Tap's server API before sending the order to the kitchen."
              : "تُدخل بيانات البطاقة في صفحة Tap المستضافة. ويتحقق سيرفيو من الدفع عبر خادم Tap قبل إرسال الطلب إلى المطبخ."}
          </Alert>

          <Stack direction={{ xs: "column-reverse", sm: "row" }} spacing={1} sx={{ justifyContent: "flex-end" }}>
            <Button variant="outlined" onClick={testConnection} disabled={testing || saving || (!settings.has_api_key && !keyDraft.trim())} sx={{ minHeight: 44, fontWeight: 800 }}>
              {testing ? <CircularProgress size={18} sx={{ mr: 1 }} /> : null}
              {isEnglish ? "Test connection" : "اختبار الاتصال"}
            </Button>
            <Button variant="contained" onClick={saveSettings} disabled={saving || testing || settingsLoadFailed} sx={{ minHeight: 44, fontWeight: 850 }}>
              {saving ? <CircularProgress size={18} color="inherit" sx={{ mr: 1 }} /> : null}
              {isEnglish ? "Save settings" : "حفظ الإعدادات"}
            </Button>
          </Stack>
        </Stack>
      </Paper>

      <Accordion variant="outlined" disableGutters sx={{ borderRadius: "10px !important", overflow: "hidden", "&::before": { display: "none" } }}>
        <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
          <Box>
            <Typography fontWeight={900}>{isEnglish ? "How to connect Tap" : "طريقة ربط Tap"}</Typography>
            <Typography variant="body2" color="text.secondary">
              {isEnglish ? "Official setup steps for a Saudi merchant account." : "خطوات الإعداد الرسمية لحساب التاجر في السعودية."}
            </Typography>
          </Box>
        </AccordionSummary>
        <AccordionDetails>
          <Stack spacing={1.2}>
            <Typography variant="body2" sx={{ lineHeight: 1.8 }}>
              {isEnglish
                ? "1. Create or activate your Tap merchant account. 2. Open Tap Dashboard → Accounts → the operator ID → Merchant. 3. Copy the Live Secret Key for production, or the Test Secret Key for testing. 4. Paste the secret key above, test the connection, then save and enable Tap."
                : "١. أنشئ حساب التاجر في Tap أو فعّله. ٢. افتح لوحة Tap ثم Accounts ← رقم المشغّل ← Merchant. ٣. انسخ Live Secret Key للإنتاج، أو Test Secret Key للاختبار. ٤. ألصق المفتاح السري أعلاه، اختبر الاتصال، ثم احفظ الإعدادات وفعّل Tap."}
            </Typography>
            <Typography variant="body2" sx={{ lineHeight: 1.8 }}>
              {isEnglish
                ? "Servio creates the hosted checkout, sends the return URL and webhook URL to Tap, verifies the signed webhook, and checks the amount, currency, order and payment status before accepting the order. No card data is stored in Servio."
                : "ينشئ سيرفيو صفحة الدفع المستضافة ويرسل إلى Tap رابط العودة ورابط webhook، ثم يتحقق من توقيع webhook والمبلغ والعملة ورقم الطلب وحالة الدفع قبل قبول الطلب. لا تُخزَّن بيانات البطاقات في سيرفيو."}
            </Typography>
            <Alert severity="warning" sx={{ borderRadius: 2 }}>
              {isEnglish
                ? "Never paste a Public Key here and never expose a Secret Key in frontend code, chat, email or screenshots."
                : "لا تلصق المفتاح العام هنا، ولا تكشف المفتاح السري في كود الواجهة أو المحادثات أو البريد أو لقطات الشاشة."}
            </Alert>
            <Typography variant="body2" sx={{ lineHeight: 1.8 }}>
              {isEnglish ? "Official documentation: " : "التوثيق الرسمي: "}
              <a href="https://developers.tap.company/docs/get-started.md" target="_blank" rel="noreferrer">Tap setup and API keys</a>{" · "}
              <a href="https://developers.tap.company/docs/webhook.md" target="_blank" rel="noreferrer">Tap webhooks</a>
            </Typography>
          </Stack>
        </AccordionDetails>
      </Accordion>

      <Alert severity="info" sx={{ borderRadius: 2 }}>
        <Typography fontWeight={900} sx={{ mb: .35 }}>
          {isEnglish ? "Tap or Moyasar in Saudi Arabia?" : "Tap أم Moyasar في السعودية؟"}
        </Typography>
        <Typography variant="body2" sx={{ lineHeight: 1.75 }}>
          {isEnglish
            ? "Both support Saudi payment methods such as Mada, cards and wallets. Tap is the provider currently integrated and tested in Servio. Moyasar is a strong Saudi-first alternative, especially if its onboarding, support or commercial offer fits your business better. Compare the final fees, settlement schedule, refund process and activation requirements directly with both providers before switching."
            : "كلاهما يدعم طرق دفع سعودية مثل مدى والبطاقات والمحافظ. Tap هي البوابة المربوطة والمختبرة حاليًا داخل سيرفيو. Moyasar بديل سعودي قوي، خصوصًا إذا كان التسجيل أو الدعم أو العرض التجاري أنسب لنشاطك. قارن الرسوم النهائية وجدول التحويلات وآلية الاسترداد ومتطلبات التفعيل مباشرة مع الشركتين قبل التغيير."}{" "}
          <a href="https://docs.moyasar.com/" target="_blank" rel="noreferrer">Moyasar Docs</a>
        </Typography>
      </Alert>
    </Stack>
  );
}

export default PaymentSettings;
