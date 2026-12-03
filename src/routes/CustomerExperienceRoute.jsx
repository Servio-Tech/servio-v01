import { Outlet } from "react-router-dom";
import { BranchProvider } from "../context/BranchContext";
import { CartProvider } from "../context/CartContext";
import { TenantProvider } from "../context/TenantContext";
import CustomerExperienceTheme from "../theme/CustomerExperienceTheme";
import { AIChatProvider } from "../context/AIChatContext";
import { CustomerCheckoutProvider } from "../context/CustomerCheckoutContext";

export default function CustomerExperienceRoute() {
  return (
    <CustomerExperienceTheme>
      <TenantProvider>
        <BranchProvider>
          <CartProvider>
            <CustomerCheckoutProvider>
              <AIChatProvider>
                <Outlet />
              </AIChatProvider>
            </CustomerCheckoutProvider>
          </CartProvider>
        </BranchProvider>
      </TenantProvider>
    </CustomerExperienceTheme>
  );
}
