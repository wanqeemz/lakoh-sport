// Fungsi bantuan GAMBAR/VIDEO: kenal pasti video dan semak saiz fail sebelum muat naik.
/** Photos and videos stored on the server (product galleries, reviews). */

export const VIDEO_PATTERN = /\.(mp4|mov|webm)$/i;

/** True for a video url (by its file extension). */
export const isVideo = (url: string) => VIDEO_PATTERN.test(url.split("?")[0] ?? url);

/** A chosen file that is a video. */
export const isVideoFile = (file: File) => file.type.startsWith("video/") || VIDEO_PATTERN.test(file.name);

export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm";
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;

/** Why a chosen file can't be added, or null when it's fine. */
// Pulangkan sebab fail tidak boleh dimuat naik (jenis atau saiz), atau kosong jika OK.
export function mediaFileProblem(file: File) {
  if (isVideoFile(file)) return file.size > VIDEO_MAX_BYTES ? `${file.name}: videos can be up to 50 MB.` : null;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return `${file.name}: use JPG, PNG, WebP, MP4, MOV or WebM.`;
  return file.size > PHOTO_MAX_BYTES ? `${file.name}: photos can be up to 10 MB.` : null;
}
