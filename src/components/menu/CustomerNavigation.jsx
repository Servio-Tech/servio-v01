import { useTenant } from "../../context/TenantContext";
import { getMenuDesign } from "../../utils/menuDesign";
import CustomerCardsTopNav from "./CustomerCardsTopNav";
import CustomerTopNav from "./CustomerTopNav";

export default function CustomerNavigation(props) {
  const { storeInfo } = useTenant();
  const isCardsDesign = getMenuDesign(storeInfo?.menu_design).style === "cards";

  return isCardsDesign
    ? <CustomerCardsTopNav {...props} />
    : <CustomerTopNav {...props} />;
}
