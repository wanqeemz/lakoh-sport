// Keselamatan: tukar aksara khas (< > & " ') supaya teks pengguna selamat dimasukkan dalam HTML/email.
const replacements: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escape user-supplied text before placing it inside HTML (e.g. emails). */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => replacements[char] ?? char);
}
