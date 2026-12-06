"use client";
// Pemilih gambar/video untuk ulasan (dengan muat naik).

import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Play, X } from "lucide-react";

import { reviewMediaUrl } from "@/components/reviews/review-media";
import { REVIEW_MEDIA_MAX, REVIEW_VIDEO_MAX, uploadReviewMedia } from "@/lib/api/reviews";
import { isVideo, isVideoFile, MEDIA_ACCEPT, mediaFileProblem } from "@/lib/media";

type Uploading = { key: string; name: string; preview: string; video: boolean };

/**
 * My Review: add photos and videos (up to 6, 2 of them videos). Each file
 * uploads as soon as it is chosen; the list is saved with the review.
 */
export function ReviewMediaPicker({ value, onChange, onUploadingChange, disabled }: { value: string[]; onChange: (next: string[]) => void; onUploadingChange?: (uploading: boolean) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<Uploading[]>([]);
  const [problem, setProblem] = useState("");
  // Latest list, for uploads that finish one after another.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const busy = uploading.length > 0;
  useEffect(() => onUploadingChange?.(busy), [busy, onUploadingChange]);

  const total = value.length + uploading.length;
  const videos = value.filter(isVideo).length + uploading.filter((item) => item.video).length;

  // Muat naik fail yang dipilih.
  async function add(files: FileList | null) {
    if (!files?.length) return;
    const problems: string[] = [];
    const queue: { file: File; item: Uploading }[] = [];
    let count = total;
    let videoCount = videos;
    for (const file of files) {
      if (count >= REVIEW_MEDIA_MAX) {
        problems.push(`Add up to ${REVIEW_MEDIA_MAX} photos and videos.`);
        break;
      }
      const reason = mediaFileProblem(file);
      if (reason) {
        problems.push(reason);
        continue;
      }
      const video = isVideoFile(file);
      if (video && videoCount >= REVIEW_VIDEO_MAX) {
        problems.push(`Add up to ${REVIEW_VIDEO_MAX} videos.`);
        continue;
      }
      count++;
      if (video) videoCount++;
      queue.push({ file, item: { key: `${file.name}-${Math.random()}`, name: file.name, preview: URL.createObjectURL(file), video } });
    }
    setProblem([...new Set(problems)].join(" "));
    if (!queue.length) return;
    setUploading((current) => [...current, ...queue.map((entry) => entry.item)]);

    for (const { file, item } of queue) {
      try {
        const saved = await uploadReviewMedia(file);
        latest.current = [...latest.current, saved.url];
        onChange(latest.current);
      } catch (error) {
        setProblem(`${file.name}: ${error instanceof Error ? error.message : "upload failed"}`);
      } finally {
        URL.revokeObjectURL(item.preview);
        setUploading((current) => current.filter((other) => other.key !== item.key));
      }
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        Photos &amp; videos <span className="font-normal text-muted-foreground">(optional, {total}/{REVIEW_MEDIA_MAX})</span>
      </p>
      <ul className="flex flex-wrap gap-2">
        {value.map((url, index) => (
          <li key={url} className="relative size-20 overflow-hidden rounded-lg border bg-muted">
            {isVideo(url) ? (
              <>
                <video src={reviewMediaUrl(url)} muted playsInline preload="metadata" className="h-full w-full bg-ink object-cover" />
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="flex size-7 items-center justify-center rounded-full bg-ink/75 text-ink-foreground">
                    <Play className="ml-0.5 size-3.5 fill-current" />
                  </span>
                </span>
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={reviewMediaUrl(url)} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
            )}
            <button
              type="button"
              disabled={disabled}
              aria-label={`Remove ${isVideo(url) ? "video" : "photo"} ${index + 1}`}
              onClick={() => onChange(value.filter((other) => other !== url))}
              className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-ink/80 text-ink-foreground hover:bg-red-600 disabled:opacity-50"
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
        {uploading.map((item) => (
          <li key={item.key} className="relative size-20 overflow-hidden rounded-lg border bg-muted" aria-label={`Uploading ${item.name}`}>
            {item.video ? (
              <video src={item.preview} muted playsInline className="h-full w-full bg-ink object-cover opacity-50" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.preview} alt="" className="h-full w-full object-cover opacity-50" />
            )}
            <span className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="size-5 animate-spin" />
            </span>
          </li>
        ))}
        {total < REVIEW_MEDIA_MAX && (
          <li>
            <button
              type="button"
              disabled={disabled}
              onClick={() => input.current?.click()}
              className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-[11px] font-medium text-muted-foreground transition-colors hover:border-brand hover:text-foreground disabled:opacity-50"
            >
              <Camera className="size-5" />
              Add
            </button>
          </li>
        )}
      </ul>
      <p className="text-xs text-muted-foreground">Show off your kit or the pitch: JPG, PNG or WebP up to 10 MB, MP4, MOV or WebM videos up to 50 MB ({REVIEW_VIDEO_MAX} videos max).</p>
      {problem && (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}
      <input
        ref={input}
        type="file"
        multiple
        accept={MEDIA_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Add review photos and videos"
        onChange={(event) => {
          void add(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}

/** Same photos / videos in the same order. */
export const sameMedia = (a: string[], b: string[]) => a.length === b.length && a.every((url, index) => url === b[index]);
