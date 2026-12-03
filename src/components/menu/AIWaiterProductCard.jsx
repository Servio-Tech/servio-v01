import { Box, IconButton, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import MenuItemImage from "./MenuItemImage";
import { useMenu } from "../../context/MenuContext";
import { useTenant } from "../../context/TenantContext";
import { getCustomerItem } from "../../utils/aiWaiterCore.js";

export default function AIWaiterProductCard({ item, onAdd, disabled = false }) {
  const { loadItemImage } = useMenu();
  const { storeInfo } = useTenant();
  const customerItem = getCustomerItem(item);
  const price = Number(customerItem.price).toLocaleString("ar-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const currency = storeInfo?.currency || "ر.س";
  return <Box component="article" className="ai-waiter-product-card">
    <MenuItemImage src={item.image} alt={item.name} imageLoading={item.imageLoading} imageError={item.imageError}
      loadImage={() => loadItemImage(item.id)} width={64} height={64} borderRadius="8px" />
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography component="h3" sx={{ fontWeight: 850, fontSize: ".9rem", overflowWrap: "anywhere", lineHeight: 1.4 }}>{item.name}</Typography>
      <Typography color="primary.main" sx={{ fontWeight: 850, fontSize: ".86rem", mt: .5 }}>{price} {currency}</Typography>
      {item.promotionName && <Typography variant="caption" color="text.secondary">{item.promotionName}</Typography>}
    </Box>
    <IconButton aria-label={`أضف ${item.name} إلى السلة`} disabled={disabled || item.available !== true}
      onClick={() => onAdd(item.id)} sx={{ bgcolor: "action.selected", color: "primary.main", borderRadius: 2, width: 44, height: 44, flexShrink: 0 }}>
      <AddRoundedIcon />
    </IconButton>
  </Box>;
}
