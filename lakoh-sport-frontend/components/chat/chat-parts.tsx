"use client";
// Bahagian CHAT yang dikongsi (pelanggan dan Office): lampiran, kotak tulis mesej, pemisah hari.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileText, Loader2, Paperclip, SendHorizontal, X } from "lucide-react";

import { CHAT_ACCEPT, CHAT_MAX_FILE_BYTES, fileSize, type ChatAttachment } from "@/lib/api/chat";
import { assetUrl } from "@/lib/custom-jersey";
import { cn } from "@/lib/utils";

const isImage = (type: string) => type.startsWith("image/");

/** An image (opens full size) or a file card (downloads) inside a chat bubble. */
// Papar lampiran (gambar atau fail).
export function MessageAttachment({ attachment, mine, onLoad }: { attachment: ChatAttachment; mine: boolean; onLoad?: () => void }) {
  const url = assetUrl(attachment.url) ?? attachment.url;
  if (isImage(attachment.type)) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl" aria-label={`Open ${attachment.name}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={attachment.name} onLoad={onLoad} className="max-h-60 w-auto max-w-full bg-muted object-contain" />
      </a>
    );
  }
  return (
    <a
      href={url}
      download={attachment.name}
      className={cn(
        "flex min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors",
        mine ? "border-brand-foreground/20 bg-brand-foreground/10 hover:bg-brand-foreground/15" : "bg-muted/50 hover:bg-muted"
      )}
    >
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", mine ? "bg-brand-foreground/15" : "bg-background")}>
        <FileText className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{attachment.name}</span>
        <span className="block text-[11px] opacity-70">
          {attachment.name.split(".").pop()?.toUpperCase()} · {fileSize(attachment.size)}
        </span>
      </span>
      <Download className="size-4 shrink-0 opacity-70" />
    </a>
  );
}

/**
 * Message box with an attach button: Enter sends, Shift+Enter adds a line.
 * A chosen file shows above the box (image thumbnail or file name) until sent.
 */
// Kotak tulis mesej dengan butang lampir fail.
export function ChatComposer({
  value,
  onChange,
  file,
  onFile,
  onSend,
  sending,
  placeholder,
  maxLength = 1000,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  file: File | null;
  onFile: (file: File | null) => void;
  onSend: () => void;
  sending: boolean;
  placeholder: string;
  maxLength?: number;
  autoFocus?: boolean;
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState("");
  const preview = useMemo(() => (file && isImage(file.type) ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const canSend = (value.trim() || file) && !sending;

  function pick(chosen: File | undefined) {
    setFileError("");
    if (!chosen) return;
    if (chosen.size > CHAT_MAX_FILE_BYTES) {
      setFileError("Files can be up to 10 MB.");
      return;
    }
    onFile(chosen);
    inputRef.current?.focus();
  }

  return (
    <div className="space-y-2">
      {file && (
        <div className="flex items-center gap-2.5 rounded-xl border bg-muted/40 p-2">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="size-11 rounded-lg object-cover" />
          ) : (
            <span className="flex size-11 items-center justify-center rounded-lg bg-background">
              <FileText className="size-5 text-muted-foreground" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{file.name}</span>
            <span className="block text-[11px] text-muted-foreground">{fileSize(file.size)}</span>
          </span>
          <button type="button" aria-label="Remove attachment" onClick={() => onFile(null)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>
      )}
      {fileError && <p role="alert" className="text-xs text-destructive">{fileError}</p>}
      <div className="flex items-end gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={CHAT_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          aria-label="Attach a photo or file"
          title="Attach a photo or file (up to 10 MB)"
          disabled={sending}
          onClick={() => fileRef.current?.click()}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <Paperclip className="size-4" />
        </button>
        <textarea
          ref={inputRef}
          rows={1}
          value={value}
          maxLength={maxLength}
          aria-label="Message"
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          onPaste={(event) => {
            const pasted = [...event.clipboardData.files][0];
            if (pasted) {
              event.preventDefault();
              pick(pasted);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (canSend) onSend();
            }
          }}
          className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border bg-background px-3 py-2.5 text-sm [field-sizing:content]"
        />
        <button
          type="button"
          aria-label="Send message"
          disabled={!canSend}
          onClick={onSend}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground transition-opacity hover:bg-brand/85 disabled:opacity-40"
        >
          {sending ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
        </button>
      </div>
    </div>
  );
}

/**
 * Keeps a message list scrolled to the newest message while the reader is at
 * the bottom, including when photos finish loading and make it taller.
 */
// Hook: kekal di bawah senarai mesej apabila mesej baru masuk.
export function useStickToBottom(listRef: React.RefObject<HTMLDivElement | null>) {
  const pinned = useRef(true);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const onScroll = () => {
      pinned.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    return () => list.removeEventListener("scroll", onScroll);
  }, [listRef]);
  /** New message or first load: always go to the bottom. */
  const toBottom = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
    pinned.current = true;
  }, [listRef]);
  /** A photo loaded: follow it only if the reader was at the bottom. */
  const onMediaLoad = useCallback(() => {
    const list = listRef.current;
    if (list && pinned.current) list.scrollTop = list.scrollHeight;
  }, [listRef]);
  return useMemo(() => ({ toBottom, onMediaLoad }), [toBottom, onMediaLoad]);
}

/** "Today" / "Yesterday" / "12 Nov 2026" separators between days. */
export function dayLabel(timestamp: string) {
  const zone = "Asia/Kuala_Lumpur";
  const day = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(date);
  const target = day(new Date(timestamp));
  const today = day(new Date());
  const yesterday = day(new Date(Date.now() - 86_400_000));
  if (target === today) return "Today";
  if (target === yesterday) return "Yesterday";
  return new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: zone }).format(new Date(timestamp));
}

export function DaySeparator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-1 text-[11px] font-medium text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
