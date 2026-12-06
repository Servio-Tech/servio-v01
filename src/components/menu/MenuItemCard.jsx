import { useState } from "react";
import ItemDetailsDrawer from "./ItemDetailsDrawer";
import MenuItemImage from "./MenuItemImage";
import { useMenu } from "../../context/MenuContext";
import { useCart } from "../../context/CartContext";
import { useLanguage } from "../../context/LanguageContext";
import { useTenant } from "../../context/TenantContext";
import { buildAddonChoices, normalizeAddonLimit } from "../../utils/menuItemOptions";
import { getMenuItemDescription, getMenuItemName } from "../../utils/localizedMenuText";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import Chip from "@mui/material/Chip";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";

export default function MenuItemCard({ itemDetails, priority = false }) {
  const { addToCart } = useCart();
  const { loadItemImage, items = [] } = useMenu();
  const { language } = useLanguage();
  const { storeInfo } = useTenant();
  const isArabic = language !== "en";
  const currency = storeInfo?.currency || (isArabic ? "ر.س" : "SAR");
  const originalPrice = Number(itemDetails.price || 0);
  const hasPromotion = Boolean(itemDetails.promotionName)
    && Number.isFinite(Number(itemDetails.promotionPrice))
    && Number(itemDetails.promotionPrice) < originalPrice;
  const customerItem = hasPromotion ? { ...itemDetails, price: Number(itemDetails.promotionPrice) } : itemDetails;
  const localizedItem = { ...customerItem, name: getMenuItemName(customerItem, language), description: getMenuItemDescription(customerItem, language) };
  const price = Number(customerItem.price || 0).toLocaleString(isArabic ? "ar-SA" : "en-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const oldPrice = originalPrice.toLocaleString(isArabic ? "ar-SA" : "en-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const hasAllergy = Array.isArray(itemDetails.allergens) && itemDetails.allergens.length > 0;
  const addonChoices = buildAddonChoices(itemDetails, items);
  const needsCustomization = normalizeAddonLimit(itemDetails.max_addons, addonChoices.length) > 0 && addonChoices.length > 0;
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const addItem = (event) => {
    event.stopPropagation();
    if (needsCustomization) {
      setIsDrawerOpen(true);
      return;
    }
    addToCart(localizedItem);
  };

  return (
    <>
      <Card id={`customer-menu-item-${itemDetails.id}`} className="customer-menu-item-card">
        <Box component="button" type="button" className="customer-menu-item-image-button" onClick={() => setIsDrawerOpen(true)} aria-label={isArabic ? `عرض تفاصيل ${localizedItem.name}` : `View ${localizedItem.name} details`} aria-haspopup="dialog">
          <MenuItemImage
            src={itemDetails.image}
            alt={localizedItem.name}
            imageLoading={itemDetails.imageLoading}
            imageError={itemDetails.imageError}
            loadImage={() => loadItemImage(itemDetails.id)}
            priority={priority}
            width="100%"
            height="100%"
            borderRadius={0}
          />
          {hasAllergy && (
            <Tooltip title={isArabic ? "يحتوي على مسببات حساسية" : "Contains allergens"} arrow>
              <Box className="customer-menu-allergy-badge" component="span"><WarningAmberRoundedIcon /></Box>
            </Tooltip>
          )}
          {hasPromotion && <Chip className="customer-menu-promo-badge" icon={<LocalOfferOutlinedIcon />} label={itemDetails.promotionName} size="small" />}
        </Box>
        <Box className="customer-menu-item-body">
          <Box component="button" type="button" className="customer-menu-item-open" onClick={() => setIsDrawerOpen(true)} aria-haspopup="dialog">
            <Typography className="customer-menu-item-title" component="h3">{localizedItem.name}</Typography>
            {localizedItem.description && <Typography className="customer-menu-item-description" component="p">{localizedItem.description}</Typography>}
          </Box>
          <Box className="customer-menu-item-price-row">
            <Box className="customer-menu-item-price">
              {hasPromotion && <Typography component="span" className="customer-menu-item-old-price">{oldPrice} {currency}</Typography>}
              <Typography component="span" className="customer-menu-item-current-price">{price} {currency}</Typography>
            </Box>
            <Button className="customer-menu-item-add" variant="contained" onClick={addItem} startIcon={<AddRoundedIcon />}>
              {needsCustomization ? (isArabic ? "اختيار" : "Choose") : (isArabic ? "إضافة للسلة" : "Add")}
            </Button>
          </Box>
        </Box>
      </Card>
      <ItemDetailsDrawer open={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} itemDetails={localizedItem} />
    </>
  );
}
