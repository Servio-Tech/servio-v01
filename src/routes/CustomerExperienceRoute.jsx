import { Outlet } from "react-router-dom";
import { BranchProvider } from "../context/BranchContext";
import { MenuProvider } from "../context/MenuContext";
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
          <MenuProvider>
            <CartProvider>
              <CustomerCheckoutProvider>
                <AIChatProvider>
                  <Outlet />
                </AIChatProvider>
              </CustomerCheckoutProvider>
            </CartProvider>
          </MenuProvider>
        </BranchProvider>
      </TenantProvider>
    </CustomerExperienceTheme>
  );
}
