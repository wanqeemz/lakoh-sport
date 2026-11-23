export function generateOrderNumber(
  orderId: number,
  date = new Date()
) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  const paddedId = String(orderId).padStart(6, "0");

  return `LS-${year}${month}${day}-${paddedId}`;
}