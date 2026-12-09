import { Box, Card, CardContent, Chip, Typography } from "@mui/material";
import { useAnalytics } from "../../../context/AnalyticsContext";
import { useLanguage } from "../../../context/LanguageContext";

function AnalyticsOverview() {
  const { t, language } = useLanguage();
  const { todaysOrders, totalSalesToday, aovToday, salesGrowth, aovGrowth, ordersGrowth, analyticsReady } = useAnalytics();
  const ar = language === "ar";
  const metrics = [
    { label: ar ? "مبيعات اليوم التشغيلي" : "Operational day sales", value: totalSalesToday, unit: t("currencySar"), growth: salesGrowth },
    { label: t("managerAov"), value: aovToday, unit: t("currencySar"), growth: aovGrowth },
    { label: ar ? "طلبات اليوم التشغيلي" : "Operational day orders", value: todaysOrders.length, growth: ordersGrowth },
  ];
  return <Box>
    <Box sx={{ mb: 2 }}>
      <Typography sx={{ color: "primary.main", fontSize: ".72rem", fontWeight: 800, letterSpacing: ".12em", mb: .5 }}>SERVIO / {ar ? "اللمحة العامة" : "OVERVIEW"}</Typography>
      <Typography component="h2" sx={{ color: "text.primary", fontSize: { xs: "1.2rem", md: "1.4rem" }, fontWeight: 800 }}>{t("managerPerformance")}</Typography>
      <Typography sx={{ color: "text.secondary", fontSize: ".84rem", mt: .4 }}>{ar ? "مقارنة اليوم التشغيلي باليوم السابق" : "Operational day compared with the previous day"}</Typography>
    </Box>
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0,1fr))" }, gap: 2 }}>
      {metrics.map((metric) => <Card key={metric.label} elevation={0} sx={{ bgcolor: "background.paper", border: "1px solid", borderColor: "divider", borderRadius: "10px", color: "text.primary" }}>
        <CardContent sx={{ p: 2.5, "&:last-child": { pb: 2.5 } }}>
          <Typography sx={{ color: "text.secondary", fontSize: ".84rem", fontWeight: 600 }}>{metric.label}</Typography>
          <Box sx={{ display: "flex", alignItems: "end", justifyContent: "space-between", gap: 1, mt: 2 }}>
            <Typography sx={{ fontSize: { xs: "1.4rem", md: "1.75rem" }, fontWeight: 800, overflowWrap: "anywhere", lineHeight: 1.2 }}>{analyticsReady ? metric.value : "—"} <Box component="span" sx={{ fontSize: ".8rem", color: "text.secondary" }}>{metric.unit}</Box></Typography>
            {analyticsReady && <Chip size="small" label={`${Number(metric.growth) >= 0 ? "+" : ""}${metric.growth}%`} sx={{ direction: "ltr", bgcolor: "action.selected", color: Number(metric.growth) >= 0 ? "success.main" : "error.main", fontWeight: 700 }} />}
          </Box>
        </CardContent>
      </Card>)}
    </Box>
  </Box>;
}
export default AnalyticsOverview;
