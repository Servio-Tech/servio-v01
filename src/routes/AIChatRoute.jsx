import { MenuProvider } from "../context/MenuContext";
import { OrdersProvider } from "../context/OrdersContext";
import { StoreInfoProvider } from "../context/StoreInfoContext";
import AIChatPage from "../pages/AIChatPage";

export default function AIChatRoute() {
  return <MenuProvider>
    <OrdersProvider>
      <StoreInfoProvider>
        <AIChatPage />
      </StoreInfoProvider>
    </OrdersProvider>
  </MenuProvider>;
}
