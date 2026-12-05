export function buildTapCustomer({ name, email, orderId }) {
  const suppliedName = typeof name === "string" ? name.trim() : "";
  const suppliedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const safeOrderId = String(orderId || "").replace(/[^a-zA-Z0-9_-]/g, "");

  return {
    first_name: suppliedName || "Guest",
    email: suppliedEmail || `guest+${safeOrderId || "checkout"}@servio.invalid`,
  };
}
