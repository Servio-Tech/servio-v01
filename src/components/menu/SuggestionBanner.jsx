import { useEffect, useState } from "react";
import { useSuggestions } from "../../context/SuggestionsContext";
import { useCart } from "../../context/CartContext";
import { useLanguage } from "../../context/LanguageContext";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import Badge from "@mui/material/Badge";

export default function SuggestionBanner() {
  const { suggestedItems = [] } = useSuggestions();
  const { addToCart } = useCart();
  const { language } = useLanguage();
  const [expanded, setExpanded] = useState(true);
  const suggestion = suggestedItems[0];
  const isArabic = language !== "en";

  useEffect(() => {
    if (suggestion) setExpanded(true);
  }, [suggestion?.id]);

  if (!suggestion) return null;

  if (!expanded) {
    return (
      <button
        type="button"
        className="customer-suggestion-reopen"
        onClick={() => setExpanded(true)}
        aria-label={isArabic ? "عرض الاقتراحات" : "Show suggestions"}
      >
        <Badge badgeContent={suggestedItems.length} color="primary" max={9}>
          <AutoAwesomeRoundedIcon />
        </Badge>
      </button>
    );
  }

  return (
    <section className="customer-suggestion-dock" aria-label={isArabic ? "اقتراح ذكي" : "Smart suggestion"}>
      <div className="customer-suggestion-icon"><AutoAwesomeRoundedIcon /></div>
      <img src={suggestion.image || "/logo-icon.webp"} alt="" className="customer-suggestion-image" />
      <div className="customer-suggestion-copy">
        <span>{isArabic ? "قد يناسب طلبك" : "A smart pick for you"}</span>
        <strong>{suggestion.name}</strong>
        <small>+{Number(suggestion.price || 0).toFixed(2)} {isArabic ? "ر.س" : "SAR"}</small>
      </div>
      <button type="button" className="customer-suggestion-add" onClick={() => addToCart(suggestion)}>
        <AddRoundedIcon />
        <span>{isArabic ? "أضف" : "Add"}</span>
      </button>
      <button type="button" className="customer-suggestion-close" onClick={() => setExpanded(false)} aria-label={isArabic ? "إغلاق الاقتراح" : "Close suggestion"}>
        <CloseRoundedIcon />
      </button>
    </section>
  );
}
