// Alamat backend API (dari .env.local: NEXT_PUBLIC_API_URL).
export const API_URL = process.env.NEXT_PUBLIC_API_URL;

if (!API_URL) {
  throw new Error(
    "NEXT_PUBLIC_API_URL is not configured"
  );
}