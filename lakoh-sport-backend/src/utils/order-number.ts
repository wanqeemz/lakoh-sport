// Jana NOMBOR PESANAN yang mudah dibaca, contoh: LS-20261206-000052.
// Format: LS-<tahun><bulan><hari>-<id pesanan 6 digit>.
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