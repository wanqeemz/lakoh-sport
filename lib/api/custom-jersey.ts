// API JERSI CUSTOM: muat naik gambar/logo yang akan diletak pada jersi.
import { API_URL } from "@/lib/config";

export type CustomJerseyUpload = {
  id: number;
  kind: "ARTWORK" | "PREVIEW";
  fileUrl: string;
  originalName: string;
  width: number;
  height: number;
};

export class CustomJerseyUploadError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "CustomJerseyUploadError";
  }
}

/** Upload a customer's PNG/JPG (or the captured 3D preview) for a custom jersey. */
export async function uploadCustomJerseyImage(
  token: string,
  file: Blob,
  kind: "ARTWORK" | "PREVIEW",
  filename = "image.png"
): Promise<CustomJerseyUpload> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file, filename);

  const response = await fetch(`${API_URL}/api/custom-jersey/uploads`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.success) {
    const message =
      response.status === 401
        ? "Your session has expired. Please log in again."
        : data?.message || "Unable to upload image. Please try again.";
    throw new CustomJerseyUploadError(message, response.status);
  }

  return data.data as CustomJerseyUpload;
}
