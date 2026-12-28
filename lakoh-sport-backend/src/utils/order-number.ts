// Jana NOMBOR PESANAN yang mudah dibaca, contoh: LS-20261206-000052.
// Format: LS-<tahun><bulan><hari>-<id pesanan 6 digit>.
/**
 * FUNGSI: generateOrderNumber
 * APA: Hasilkan nombor pesanan yang mudah dibaca manusia, contohnya LS-20261217-000002.
 * INPUT:
 *   - orderId: id pesanan dalam pangkalan data (nombor auto-increment, unik).
 *   - date: tarikh pesanan; jika tidak diberi, guna tarikh hari ini.
 * OUTPUT: teks "LS-<tahun><bulan><hari>-<id 6 digit>".
 * CARA: padStart(2, "0") menjadikan bulan/hari sentiasa 2 digit (contoh 7 -> "07"),
 *   dan padStart(6, "0") menjadikan id 6 digit (contoh 2 -> "000002").
 * KENAPA: id pangkalan data sudah unik, jadi nombor ini juga unik. Tarikh di depan
 *   memudahkan staf dan pelanggan mengenal pesanan semasa bercakap atau mencari.
 */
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