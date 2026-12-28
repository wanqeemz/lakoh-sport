"use client";
// DESIGNER JERSI (komponen utama): pelanggan reka jersi sendiri langkah demi langkah -
// gaya, warna, logo, nama & nombor, senarai pemain, kain - dengan pratonton 3D,
// undo/redo, simpan reka bentuk dan tambah ke troli.

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { FolderOpen,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ClipboardList,
  X,
  Copy,
  Crosshair,
  Grid3x3,
  ImagePlus,
  Link2,
  Loader2,
  Maximize2,
  Minus,
  Moon,
  Plus,
  Redo2,
  RotateCcw,
  Sun,
  SquareDashed,
  Trash2,
  TriangleAlert,
  Undo2,
  UserRound,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import type { CaptureFn, StudioMode } from "@/components/jersey/custom-jersey-3d";
import { JerseyPreview } from "@/components/jersey/jersey-preview";
import { clearDraft, readDraft, writeDraft } from "@/components/jersey/designer-draft";
import { duplicateNumbers, parsePlayerRows, rowProblems, rowToPlayer, type ImportRow } from "@/components/jersey/player-import";
import { ColorField } from "@/components/jersey/color-field";
import { DesignNameDialog } from "@/components/jersey/design-name-dialog";
import { SizeGuide } from "@/components/jersey/size-guide";
import { CUSTOMER_TOKEN_EVENT } from "@/lib/login-gate";
import { useDesignAssets } from "@/components/jersey/template/design-images";
import {
  createDefaultDesign,
  defaultNameLayer,
  defaultNumberLayer,
  fillPiece,
  placeNewImage,
} from "@/components/jersey/template/default-design";
import {
  loadJerseyTemplate,
  templatePiece,
  useJerseyTemplate,
  type JerseyTemplate,
} from "@/components/jersey/template/jersey-template";
import { migrateDesign, switchTemplate } from "@/components/jersey/template/migrate-design";
import { linkedCopy, linkedSiblings, matchingPiece, syncLinks } from "@/components/jersey/template/linked-layers";
import { LETTERING_FONT_CSS } from "@/components/jersey/template/lettering-fonts";
import { layerInSafeZone, TemplateEditor, type EditorSelection } from "@/components/jersey/template/template-editor";
import { SAFE_MARGIN_CM } from "@/components/jersey/template/render-template";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { uploadCustomJerseyImage, CustomJerseyUploadError } from "@/lib/api/custom-jersey";
import { getJerseyFabrics, surchargeLabel, type JerseyFabric } from "@/lib/api/fabrics";
import { saveDesign, SavedDesignError } from "@/lib/api/jersey-designs";
import { SavedDesignsSheet } from "@/components/jersey/saved-designs-sheet";
import { OrderApiError, updateCustomJerseyDesign } from "@/lib/api/orders";
import { useCartStore } from "@/lib/store/cart-store";
import {
  CUSTOM_JERSEY_MAX_PLAYERS,
  CUSTOM_JERSEY_PRICE_TIERS,
  JERSEY_SIZES,
  JERSEY_SIZE_GROUPS,
  assetUrl,
  customJerseyQuantity,
  customJerseyUnitPrice,
  nextPriceTier,
  type JerseyPlayer,
  type JerseySizeOption,
} from "@/lib/custom-jersey";
import {
  COLLAR_LABELS,
  COLLAR_STYLES,
  DESIGN_NOTES_MAX,
  TRIM_COLOR_GROUPS,
  colorGroupOf,
  printsNames,
  LETTERING_FONTS,
  LETTERING_FONT_LABELS,
  MAX_DESIGN_LAYERS,
  SLEEVE_LABELS,
  SLEEVE_STYLES,
  designForRequest,
  designStyle,
  pieceColor,
  pieceLabel,
  sleevelessAllowed,
  styleLabel,
  newLayerId,
  type DesignLayer,
  type ImageLayer,
  type JerseyDesign,
  type JerseyPiece,
  type JerseyStyle,
  type LetteringStyle,
  type TemplateDesign,
} from "@/lib/jersey-design";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const NAME_PATTERN = /^[A-Za-z .'-]*$/;
const MAIN_PIECES: JerseyPiece[] = ["FRONT", "BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "SIDE_LEFT", "SIDE_RIGHT", "PLACKET"];
const COLLAR_HINTS: Record<JerseyStyle["collar"], string> = {
  ROUND: "Crew neck, raglan sleeves, side panels",
  RETRO: "V-neck with fold-down collar and cuffs",
  BUTTON: "Polo collar, placket & 3 buttons",
};
const SLEEVE_HINTS: Record<JerseyStyle["sleeves"], string> = {
  SHORT: "Sleeves with cuffs",
  SLEEVELESS: "Round neck only · bound armholes",
};
const LETTERING_COLORS = [
  { name: "White", value: "#FFFFFF" },
  { name: "Black", value: "#111111" },
  { name: "Gold", value: "#D4A72C" },
  { name: "Red", value: "#C62828" },
  { name: "Navy", value: "#173B72" },
  { name: "Royal Blue", value: "#2457C5" },
] as const;

type PlayerRow = JerseyPlayer & { id: string };

const STUDIO_KEY = "lakoh-3d-studio";

// Langkah-langkah dalam designer.
const DESIGN_STEPS = [
  { id: "style", label: "Style" },
  { id: "fabric", label: "Fabric" },
  { id: "artwork", label: "Artwork" },
  { id: "colours", label: "Colours" },
  { id: "lettering", label: "Name & number" },
  { id: "players", label: "Players" },
  { id: "notes", label: "Notes" },
];

/** 2D template zoom levels: below 100% leaves room around the sheet to work near its edges. */
const TEMPLATE_ZOOM_STEPS = [0.35, 0.5, 0.75, 1, 1.5, 2, 2.5, 3] as const;

// FUNGSI: stepZoom - tahap zum seterusnya (masuk/keluar) bagi corak rata 2D.
function stepZoom(current: number, direction: 1 | -1) {
  const index = TEMPLATE_ZOOM_STEPS.findIndex((step) => step >= current - 0.001);
  const next = (index === -1 ? TEMPLATE_ZOOM_STEPS.length - 1 : index) + direction;
  return TEMPLATE_ZOOM_STEPS[Math.min(TEMPLATE_ZOOM_STEPS.length - 1, Math.max(0, next))];
}

/** Numbered heading for each design step. */
// KOMPONEN: StepTitle - tajuk bernombor bagi setiap langkah designer (1 Style, 2 Fabric, 3 Artwork ...).
function StepTitle({ step, title, hint, className }: { step: number; title: string; hint?: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 items-start gap-3 ${className ?? ""}`}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink font-heading text-lg font-extrabold text-brand">{step}</span>
      <div className="min-w-0">
        <h2 className="font-heading text-2xl font-bold uppercase leading-tight">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

// newPlayer: baris pemain baru (id rawak, nama kosong, nombor, saiz lalai M).
const newPlayer = (size: JerseySizeOption = "M", number = ""): PlayerRow => ({
  id: crypto.randomUUID(),
  name: "",
  number,
  size,
});

// money: format harga, contoh RM 20.00.
const money = (value: number) => `RM ${value.toFixed(2)}`;

// Customer login token from localStorage. undefined = not known yet (server render).
const TOKEN_EVENT = CUSTOMER_TOKEN_EVENT;
// FUNGSI: subscribeToken / readToken / clearToken - baca token log masuk pelanggan, dan kemas kini designer bila pelanggan log masuk atau keluar di tab lain.
function subscribeToken(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(TOKEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(TOKEN_EVENT, onChange);
  };
}
function readToken(): string | null {
  try {
    return localStorage.getItem("customerToken");
  } catch {
    return null;
  }
}
function clearToken() {
  try {
    localStorage.removeItem("customerToken");
  } catch {}
  window.dispatchEvent(new Event(TOKEN_EVENT));
}

/** What the designer is doing: a new jersey, or editing one in the cart / an order. */
/**
 * DesignerMode: designer digunakan untuk apa:
 *   new    -> reka bentuk baru (atau reka bentuk tersimpan yang dibuka);
 *   cart   -> ubah jersi custom dalam troli;
 *   order  -> ubah jersi dalam pesanan (dengan had jika sudah dibayar: bilangan jersi dan fabrik dikunci).
 */
export type DesignerMode =
  | { kind: "new" }
  | { kind: "cart"; cartItemId: string }
  | {
      kind: "order";
      orderId: number;
      itemId: number;
      orderNumber: string;
      // Paid orders keep the same number of jerseys (the amount is already paid).
      lockedQuantity: number | null;
      // Other custom jerseys in the same order (they share the bulk price).
      otherCustomQuantity: number;
    };

/** A saved design to start from when editing. */
// DesignerInitial: reka bentuk dan senarai pemain untuk dibuka (dari troli, pesanan atau My Designs).
export type DesignerInitial = {
  design: TemplateDesign;
  players: JerseyPlayer[];
};

/** A full design (cover-fitted image) runs to the edges on purpose: no safe zone warning. */
// FUNGSI: coversPiece - adakah lapisan gambar menutup seluruh bahagian (design penuh); design penuh dibenarkan sampai ke tepi tanpa amaran zon selamat.
function coversPiece(template: JerseyTemplate, layer: DesignLayer) {
  if (layer.kind !== "image") return false;
  const { bbox } = templatePiece(template, layer.piece);
  return layer.w >= (bbox.x1 - bbox.x0) * 0.95 && layer.h >= (bbox.y1 - bbox.y0) * 0.95;
}

/** The saved design (profile › My Designs) open in the designer. */
// SavedDesignRef: reka bentuk tersimpan yang sedang dibuka (id dan nama), untuk butang Save design.
export type SavedDesignRef = { id: number; name: string };

// ---------------------------------------------------------------------------
// Undo / redo history for the design
// ---------------------------------------------------------------------------
type History = { past: JerseyDesign[]; present: JerseyDesign; future: JerseyDesign[]; anchor: JerseyDesign | null };
type HistoryAction =
  | { type: "change"; design: JerseyDesign; commit: boolean }
  | { type: "undo" }
  | { type: "redo" };

// Sejarah perubahan untuk butang Undo / Redo.
/**
 * FUNGSI: historyReducer (UNDO / REDO)
 * APA: Simpan sejarah perubahan reka bentuk untuk butang Undo dan Redo.
 *   past    = senarai reka bentuk sebelum ini (paling banyak 60);
 *   present = reka bentuk sekarang;
 *   future  = reka bentuk yang di-undo (untuk redo).
 * SERET: semasa menyeret logo, setiap pergerakan memaparkan reka bentuk (commit: false) tetapi hanya KEDUDUKAN AKHIR
 *   disimpan dalam sejarah (anchor), supaya satu seretan = satu langkah undo.
 */
function historyReducer(state: History, action: HistoryAction): History {
  switch (action.type) {
    case "change": {
      if (!action.commit) {
        // Live update while dragging; remember where the gesture started.
        return { ...state, present: action.design, anchor: state.anchor ?? state.present };
      }
      const before = state.anchor ?? state.present;
      if (before === action.design) return { ...state, anchor: null };
      return { past: [...state.past, before].slice(-60), present: action.design, future: [], anchor: null };
    }
    case "undo": {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future], anchor: null };
    }
    case "redo": {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { past: [...state.past, state.present], present: next, future: rest, anchor: null };
    }
  }
}

// ---------------------------------------------------------------------------

// Komponen luar: muat templat jersi dahulu.
/**
 * KOMPONEN: JerseyDesigner (pintu masuk designer)
 * APA: Muat templat gaya jersi dahulu (useJerseyTemplate). Semasa memuat, tunjuk ikon berpusing;
 *   jika gagal, tunjuk butang cuba lagi. Bila siap, paparkan DesignerWorkspace.
 */
export function JerseyDesigner({
  mode,
  initial: saved,
  savedDesign,
}: {
  mode: DesignerMode;
  initial?: DesignerInitial;
  savedDesign?: SavedDesignRef;
}) {
  // A new jersey picks up where the customer left off (unsaved draft in this browser).
  const [draft] = useState(() => (mode.kind === "new" && !saved ? readDraft() : null));
  const initial = saved ?? (draft ? { design: draft.design, players: draft.players } : undefined);
  // Open on the saved design's style (older designs: round neck).
  const style: JerseyStyle = initial ? designStyle(initial.design) : { collar: "ROUND", sleeves: "SHORT" };
  const state = useJerseyTemplate(style);

  if (state.status === "error") {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
        <p role="alert" className="max-w-md text-muted-foreground">{state.error}</p>
        <Button onClick={() => void loadJerseyTemplate(style).catch(() => {})}>Try again</Button>
      </main>
    );
  }
  if (state.status !== "ready") {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        Loading the jersey template…
      </main>
    );
  }
  return (
    <DesignerWorkspace
      template={state.template}
      mode={mode}
      initial={initial}
      restoredDraft={Boolean(draft)}
      openedSavedDesign={savedDesign}
    />
  );
}

// Ruang kerja designer (semua panel dan pratonton).
/**
 * KOMPONEN: DesignerWorkspace (seluruh designer 7 langkah)
 * LANGKAH YANG DIPAPARKAN:
 *   1 Style    : kolar dan lengan (setiap kolar ada model 3D sendiri);
 *   2 Fabric   : jenis kain dan caj tambahannya;
 *   3 Artwork  : muat naik design penuh atau logo/penaja pada mana-mana bahagian;
 *   4 Colours  : warna badan, kolar, manset, pinggang;
 *   5 Name & number : gaya tulisan nama dan nombor;
 *   6 Players  : satu baris setiap pemain (nama, nombor, saiz), atau import dari Excel/CSV;
 *   7 Notes    : nota untuk pasukan pengeluaran.
 * Di sebelah: paparan 3D (CustomJersey3D) dan ringkasan harga (harga pukal ikut bilangan jersi + caj fabrik).
 * Reka bentuk baru disimpan sebagai draf dalam pelayar (designer-draft.ts) supaya tidak hilang.
 */
function DesignerWorkspace({
  template: initialTemplate,
  mode,
  initial,
  restoredDraft,
  openedSavedDesign,
}: {
  template: JerseyTemplate;
  mode: DesignerMode;
  initial?: DesignerInitial;
  restoredDraft: boolean;
  openedSavedDesign?: SavedDesignRef;
}) {
  const router = useRouter();
  const token = useSyncExternalStore(subscribeToken, readToken, () => undefined);
  const lockedQuantity = mode.kind === "order" ? mode.lockedQuantity : null;

  const [history, dispatch] = useReducer(historyReducer, undefined, () => ({
    past: [],
    present: initial ? migrateDesign(initial.design, initialTemplate).design : createDefaultDesign(initialTemplate),
    future: [],
    anchor: null,
  }));
  const design = history.present;

  // The template follows the design's style. Styles are loaded before switching
  // (and undo only returns to styles already loaded), so this is ready at once.
  const live = useJerseyTemplate(design.style);
  const template = live.status === "ready" ? live.template : initialTemplate;
  const [switchingStyle, setSwitchingStyle] = useState(false);

  // Every change goes through here so linked designs (front & back, left & right) stay in step.
  // setDesign: tukar reka bentuk melalui historyReducer (commit: true = satu langkah undo baru).
  const setDesign = (next: JerseyDesign, commit = true) => {
    const sameStyle = next.style.collar === design.style.collar && next.style.sleeves === design.style.sleeves;
    dispatch({ type: "change", design: sameStyle ? syncLinks(design, next, template) : next, commit });
  };

  const [selection, setSelection] = useState<EditorSelection>({ type: "piece", piece: "FRONT" });
  const [zoom, setZoom] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [players, setPlayers] = useState<PlayerRow[]>(() =>
    initial?.players.length
      ? initial.players.map((player) => ({ ...player, id: crypto.randomUUID() }))
      : [newPlayer("M", "10")]
  );
  const [activePlayerId, setActivePlayerId] = useState<string | null>(null);
  const [view, setView] = useState<{ piece: JerseyPiece; nonce: number }>({ piece: "FRONT", nonce: 0 });
  const [showGrid, setShowGrid] = useState(true);
  // Print safe zone in the artwork editor: on by default, so customers see what may be cut off.
  const [showSafeZone, setShowSafeZone] = useState(true);
  // "Set as default": new full designs also go on the matching part (front & back, left & right). Logos never do.
  const [linkMatching, setLinkMatching] = useState(true);
  const [letteringKind, setLetteringKind] = useState<"name" | "number">("name");
  // 3D background: remembered in this browser.
  const [studio, setStudio] = useState<StudioMode>(() => {
    try {
      return localStorage.getItem(STUDIO_KEY) === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  // FUNGSI: chooseStudio - tukar studio 3D cerah/gelap dan ingat pilihan dalam pelayar.
  function chooseStudio(mode: StudioMode) {
    setStudio(mode);
    try {
      localStorage.setItem(STUDIO_KEY, mode);
    } catch {}
  }
  const [adding, setAdding] = useState(false);
  // "Save design" (profile › My Designs): the saved copy this work updates, if any.
  const [savedAs, setSavedAs] = useState<SavedDesignRef | null>(openedSavedDesign ?? null);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  // "My saved designs" panel, and the work as it was last opened or saved (to warn before leaving it).
  const [savedListOpen, setSavedListOpen] = useState(false);
  const [savedPoint, setSavedPoint] = useState(() => ({ design, players }));
  // Changes since the design was opened or last saved to My Designs (drives the save buttons' reminder dot).
  const hasUnsaved = design !== savedPoint.design || players !== savedPoint.players;
  const [savingDesign, setSavingDesign] = useState(false);
  const [showDraftNotice, setShowDraftNotice] = useState(restoredDraft);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  // Imported list under review (null = still pasting), and whether to replace the current list.
  const [importRows, setImportRows] = useState<ImportRow[] | null>(null);
  const [importReplace, setImportReplace] = useState(true);
  const [showProblemsOnly, setShowProblemsOnly] = useState(false);
  // What the customer is typing in "How many jerseys?" (applied on Enter or leaving the box).
  const [countDraft, setCountDraft] = useState<string | null>(null);

  const captureRef = useRef<CaptureFn | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pendingUpload = useRef<{ piece: JerseyPiece; fill: boolean; replaceId?: string } | null>(null);

  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const replaceCustomJersey = useCartStore((s) => s.replaceCustomJersey);

  const { images, version: assetsVersion } = useDesignAssets(design);

  const activePlayer = players.find((player) => player.id === activePlayerId) ?? players[0];
  const previewName = activePlayer?.name ?? "";
  const previewNumber = activePlayer?.number ?? "";
  const previewPlayer = useMemo(() => ({ name: previewName, number: previewNumber }), [previewName, previewNumber]);

  const selectedLayer = selection?.type === "layer" ? design.layers.find((layer) => layer.id === selection.id) ?? null : null;
  const selectedPiece: JerseyPiece | null = selection?.type === "piece" ? selection.piece : selectedLayer?.piece ?? null;
  const style = design.style;
  const pieces = template.pieceKeys;
  const frontNumber = design.layers.find((layer) => layer.kind === "number" && layer.piece === "FRONT");
  const withNames = printsNames(design);
  const playerGrid = withNames ? "grid-cols-[28px_1fr_56px_72px_32px]" : "grid-cols-[28px_1fr_88px_32px]";

  // Bulk price uses this design's players plus other custom jerseys (cart or order).
  const inCart =
    mode.kind === "order"
      ? mode.otherCustomQuantity
      : customJerseyQuantity(
          mode.kind === "cart"
            ? cartItems.filter((item) => item.type !== "CUSTOM_JERSEY" || item.cartItemId !== mode.cartItemId)
            : cartItems
        );
  const totalQuantity = inCart + players.length;

  // Fabric: chosen by the customer; new designs start on the first fabric on offer.
  // After payment it stays as ordered (it set the price paid).
  const fabricLocked = lockedQuantity !== null;
  const [fabrics, setFabrics] = useState<JerseyFabric[] | null>(null);
  const [fabricsError, setFabricsError] = useState("");
  const [fabricsReload, setFabricsReload] = useState(0);
  // Simpan draf secara automatik setiap kali reka bentuk berubah.
  useEffect(() => {
    const controller = new AbortController();
    getJerseyFabrics(controller.signal)
      .then((list) => {
        setFabrics(list);
        setFabricsError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFabricsError(error instanceof Error ? error.message : "Unable to load fabrics");
      });
    return () => controller.abort();
  }, [fabricsReload]);
  const chosenFabric = fabrics?.find((fabric) => fabric.code === design.fabric) ?? null;
  // The design's fabric was withdrawn since it was chosen (only matters while it can still change).
  const fabricWithdrawn = !!fabrics && !!design.fabric && !chosenFabric;
  const selectedFabric = chosenFabric ?? (design.fabric || fabricLocked ? null : fabrics?.[0] ?? null);
  const fabricSurcharge = selectedFabric?.surcharge ?? 0;

  const tierPrice = customJerseyUnitPrice(totalQuantity);
  const unitPrice = tierPrice + fabricSurcharge;
  const nextTier = nextPriceTier(totalQuantity);

  // Turn the 3D view to a part of the jersey.
  // showPart: pusingkan kamera 3D ke bahagian tertentu (contoh selepas muat naik logo di belakang).
  const showPart = (piece: JerseyPiece) => setView((current) => ({ piece, nonce: current.nonce + 1 }));
  const [cameraZoom, setCameraZoom] = useState({ step: 0, nonce: 0 });
  const zoomBy = (step: number) => setCameraZoom((current) => ({ step, nonce: current.nonce + 1 }));

  // Keep unsaved work on a new jersey (not on first open, so visitors don't leave drafts).
  // A saved design opened from My Designs has its own copy, so it leaves the draft alone.
  const fromSavedDesign = Boolean(openedSavedDesign);
  const opened = useRef({ design, players });
  useEffect(() => {
    if (mode.kind !== "new" || fromSavedDesign) return;
    if (design === opened.current.design && players === opened.current.players) return;
    const timer = window.setTimeout(
      () => writeDraft(design, players.map(({ name, number, size }) => ({ name, number, size }))),
      600
    );
    return () => window.clearTimeout(timer);
  }, [mode.kind, fromSavedDesign, design, players]);

  // Mula semula dari reka bentuk lalai.
  // FUNGSI: startOver - mula semula: buang draf, reka bentuk lalai, seorang pemain (nombor 10, saiz M), pilih bahagian depan.
  function startOver() {
    clearDraft();
    dispatch({ type: "change", design: createDefaultDesign(template), commit: true });
    setPlayers([newPlayer("M", "10")]);
    setActivePlayerId(null);
    setSelection({ type: "piece", piece: "FRONT" });
    setShowDraftNotice(false);
  }

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y (not while typing in a field).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) dispatch({ type: "undo" });
      else if ((key === "z" && event.shiftKey) || key === "y") dispatch({ type: "redo" });
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Move the selected item by a distance in cm (the on-screen arrows). */
  // --- Fungsi mengubah lapisan (logo / tulisan) ---
  // FUNGSI: nudge - gerakkan lapisan sedikit (dalam cm) dengan butang anak panah.
  function nudge(layer: DesignLayer, dxCm: number, dyCm: number) {
    changeLayer(layer.id, { x: layer.x + dxCm / template.cmPerUnit, y: layer.y + dyCm / template.cmPerUnit });
  }

  // FUNGSI: goToLogin - bawa pelanggan ke log masuk dan kembali ke designer selepas itu (kerja disimpan sebagai draf).
  function goToLogin() {
    const here = `${window.location.pathname}${window.location.search}`;
    router.push(`/login?redirect=${encodeURIComponent(here)}`);
  }

  // FUNGSI: handleAuthError - jika server membalas 401 (sesi tamat), buang token dan minta pelanggan log masuk semula.
  function handleAuthError(error: unknown) {
    if (
      (error instanceof CustomJerseyUploadError || error instanceof OrderApiError || error instanceof SavedDesignError) &&
      error.status === 401
    )
      clearToken();
  }

  // --- Layers ---------------------------------------------------------------
  // FUNGSI: changeLayer - ubah sifat satu lapisan (kedudukan, saiz, putaran ...). Lapisan yang dipautkan depan/belakang diubah bersama.
  function changeLayer(id: string, changes: Partial<DesignLayer>) {
    setDesign({
      ...design,
      layers: design.layers.map((layer) => (layer.id === id ? ({ ...layer, ...changes } as DesignLayer) : layer)),
    });
  }

  // FUNGSI: removeLayer - padam lapisan (dan salinannya yang dipautkan).
  function removeLayer(id: string) {
    const layer = design.layers.find((item) => item.id === id);
    setDesign({ ...design, layers: design.layers.filter((item) => item.id !== id) });
    setSelection(layer ? { type: "piece", piece: layer.piece } : null);
  }

  /**
   * Bring an image forward (+1) or send it backward (−1), past the next image on
   * the same part — swapping with items on other parts would change nothing you
   * can see. Names and numbers always stay on top.
   */
  // FUNGSI: neighbourIndex - lapisan bersebelahan pada bahagian yang sama, untuk menukar susunan atas/bawah.
  function neighbourIndex(id: string, direction: 1 | -1) {
    const index = design.layers.findIndex((layer) => layer.id === id);
    const layer = design.layers[index];
    if (!layer || layer.kind !== "image") return -1;
    for (let i = index + direction; i >= 0 && i < design.layers.length; i += direction) {
      const other = design.layers[i];
      if (other.kind === "image" && other.piece === layer.piece) return i;
    }
    return -1;
  }

  // FUNGSI: moveLayer - naik atau turunkan lapisan (logo boleh di atas atau di bawah logo lain).
  function moveLayer(id: string, direction: 1 | -1) {
    const index = design.layers.findIndex((layer) => layer.id === id);
    const target = neighbourIndex(id, direction);
    if (index < 0 || target < 0) return;
    const layers = [...design.layers];
    const [moved] = layers.splice(index, 1);
    layers.splice(target, 0, moved);
    setDesign({ ...design, layers });
  }

  /** Link (or unlink) an image with a copy on the matching part. */
  // FUNGSI: setLinked - pautkan atau leraikan design penuh antara depan dan belakang ("Same design on the back").
  function setLinked(layer: ImageLayer, linked: boolean) {
    if (!linked) {
      const group = layer.linkId;
      setDesign({
        ...design,
        layers: design.layers.map((item) => (item.kind === "image" && item.linkId === group ? { ...item, linkId: undefined } : item)),
      });
      return;
    }
    const result = linkedCopy(layer, template);
    if (!result) return;
    if (design.layers.length >= MAX_DESIGN_LAYERS) {
      toast.add({ title: `A design can have at most ${MAX_DESIGN_LAYERS} items`, type: "error" });
      return;
    }
    const index = design.layers.findIndex((item) => item.id === layer.id);
    const layers = [...design.layers];
    layers[index] = { ...layer, linkId: result.linkId };
    layers.splice(index + 1, 0, result.copy);
    // Dispatch directly: nothing to sync, both copies are already in place.
    dispatch({ type: "change", design: { ...design, layers }, commit: true });
    showPart(result.copy.piece);
  }

  // FUNGSI: setLettering - ubah gaya tulisan nama atau nombor (fon, warna, garis luar).
  function setLettering(kind: "name" | "number", changes: Partial<LetteringStyle>) {
    setDesign({ ...design, lettering: { ...design.lettering, [kind]: { ...design.lettering[kind], ...changes } } });
    showPart("BACK");
  }

  // FUNGSI: copyLayerTo - salin logo ke bahagian lain (contoh dari depan ke lengan).
  function copyLayerTo(layer: ImageLayer, piece: JerseyPiece) {
    if (design.layers.length >= MAX_DESIGN_LAYERS) {
      toast.add({ title: `A design can have at most ${MAX_DESIGN_LAYERS} items`, type: "error" });
      return;
    }
    // Keep the same size and position relative to the piece centre.
    const from = templatePiece(template, layer.piece).center;
    const to = templatePiece(template, piece).center;
    const copy: ImageLayer = { ...layer, id: newLayerId(), linkId: undefined, piece, x: to.x + (layer.x - from.x), y: to.y + (layer.y - from.y) };
    setDesign({ ...design, layers: [...design.layers, copy] });
    setSelection({ type: "layer", id: copy.id });
    showPart(piece);
  }

  // Names and numbers on or off. Turning them off keeps their positions so turning back on restores them.
  const hiddenLettering = useRef<{ template: JerseyTemplate; layers: DesignLayer[] } | null>(null);
  // FUNGSI: setPrintNames - pilih "With name & number" atau "Without" (jersi kosong, saiz sahaja).
  function setPrintNames(on: boolean) {
    if (on === printsNames(design)) return;
    if (!on) {
      hiddenLettering.current = { template, layers: design.layers.filter((layer) => layer.kind !== "image") };
      setDesign({ ...design, printNames: false, layers: design.layers.filter((layer) => layer.kind === "image") });
      if (selectedLayer && selectedLayer.kind !== "image") setSelection({ type: "piece", piece: selectedLayer.piece });
      return;
    }
    // Saved positions only fit the style they were placed on.
    const saved = hiddenLettering.current;
    const restore =
      saved && saved.template === template && saved.layers.length
        ? saved.layers
        : [defaultNameLayer(template), defaultNumberLayer(template, "BACK")];
    hiddenLettering.current = null;
    const { printNames: _off, ...rest } = design;
    void _off;
    setDesign({ ...rest, layers: [...design.layers, ...restore] });
  }

  // --- Fungsi warna dan gaya jersi ---
  // FUNGSI: setPieceColors - tukar warna satu atau beberapa bahagian sekaligus (contoh kedua-dua manset).
  function setPieceColors(pieces: readonly JerseyPiece[], color: string) {
    setDesign({ ...design, colors: { ...design.colors, ...Object.fromEntries(pieces.map((piece) => [piece, color])) } });
  }

  // FUNGSI: changeStyle - tukar kolar atau lengan. Model dan templat baru dimuat, dan lapisan dipindahkan ke bahagian yang sepadan.
  async function changeStyle(changes: Partial<JerseyStyle>) {
    const wanted = { ...style, ...changes };
    // Only the round neck comes sleeveless; other collars are short sleeve.
    const next: JerseyStyle = {
      collar: wanted.collar,
      sleeves: wanted.sleeves === "SLEEVELESS" && sleevelessAllowed(wanted.collar) ? "SLEEVELESS" : "SHORT",
    };
    if (next.collar === style.collar && next.sleeves === style.sleeves) return;

    setSwitchingStyle(true);
    try {
      const target = await loadJerseyTemplate(next);
      // Each style has its own pattern: items keep their place on each part.
      const { design: moved, dropped } = switchTemplate(design, template, target);
      setDesign(moved);
      if (dropped) {
        toast.add({
          title: `Removed ${dropped} item${dropped > 1 ? "s" : ""}`,
          description: "This jersey doesn't have the part they were on. Press Undo to bring them back.",
          type: "info",
        });
      }
      if (selectedPiece && !target.pieces[selectedPiece]) setSelection({ type: "piece", piece: "FRONT" });
      showPart("FRONT");
    } catch {
      toast.add({ title: "Unable to load that jersey style", description: "Please try again.", type: "error" });
    } finally {
      setSwitchingStyle(false);
    }
  }

  // FUNGSI: toggleFrontNumber - tambah atau buang nombor kecil di bahagian depan.
  function toggleFrontNumber(on: boolean) {
    if (on && !frontNumber) setDesign({ ...design, layers: [...design.layers, defaultNumberLayer(template, "FRONT")] });
    if (!on && frontNumber) setDesign({ ...design, layers: design.layers.filter((layer) => layer !== frontNumber) });
    showPart("FRONT");
  }

  // --- Uploads --------------------------------------------------------------
  // --- Muat naik gambar/logo ---
  // FUNGSI: startUpload - buka pemilih fail untuk bahagian tertentu; fill = true untuk design penuh, false untuk logo/penaja.
  function startUpload(piece: JerseyPiece, fill: boolean, replaceId?: string) {
    if (!token) return goToLogin();
    if (!replaceId && design.layers.length >= MAX_DESIGN_LAYERS) {
      toast.add({ title: `A design can have at most ${MAX_DESIGN_LAYERS} items`, type: "error" });
      return;
    }
    pendingUpload.current = { piece, fill, replaceId };
    fileInput.current?.click();
  }

  /** Upload one or more images (several logos or designs at once). */
  // Semak fail (jenis, saiz), muat naik ke backend dan letak pada jersi.
  /**
   * FUNGSI: handleFiles (MUAT NAIK GAMBAR)
   * APA: Untuk setiap fail yang dipilih: muat naik ke server (uploadCustomJerseyImage, jenis ARTWORK), kemudian letak pada jersi.
   *   - Design penuh: diregangkan menutup seluruh bahagian, diletak DI BAWAH logo, dan disalin ke bahagian
   *     sepadan (depan + belakang) jika "Use the full design on ... too" ditanda.
   *   - Logo: diletak di tengah bahagian; beberapa logo sekaligus disusun sedikit berselerak supaya tidak bertindih tepat.
   *   - Ganti (replaceId): tukar gambar tetapi kekalkan kedudukan.
   * Kamera 3D dipusing ke bahagian itu supaya pelanggan terus nampak hasilnya.
   */
  async function handleFiles(fileList: FileList | null) {
    const target = pendingUpload.current;
    pendingUpload.current = null;
    if (!fileList?.length || !target || !token) return;

    const files = Array.from(fileList).slice(0, target.replaceId ? 1 : MAX_DESIGN_LAYERS);
    const accepted = files.filter((file) => {
      if (file.type !== "image/png" && file.type !== "image/jpeg") {
        toast.add({ title: `${file.name}: only PNG and JPG images are accepted`, type: "error" });
        return false;
      }
      if (file.size > MAX_FILE_BYTES) {
        toast.add({ title: `${file.name} is too large`, description: "Maximum size is 5MB.", type: "error" });
        return false;
      }
      return true;
    });
    if (!accepted.length) return;

    setUploading(true);
    let working = design;
    let lastId: string | null = null;
    try {
      for (const [index, file] of accepted.entries()) {
        const uploaded = await uploadCustomJerseyImage(token, file, "ARTWORK", file.name);
        const details = {
          uploadId: uploaded.id,
          fileUrl: uploaded.fileUrl,
          originalName: uploaded.originalName,
          pixelWidth: uploaded.width,
          pixelHeight: uploaded.height,
        };

        if (target.replaceId) {
          // Replace the picture, keep the position; adjust height to the new proportions.
          const old = working.layers.find((layer) => layer.id === target.replaceId);
          if (old?.kind === "image") {
            const replaced = { ...old, ...details, h: (old.w * uploaded.height) / Math.max(1, uploaded.width) };
            working = syncLinks(working, { ...working, layers: working.layers.map((layer) => (layer.id === old.id ? replaced : layer)) }, template);
          }
          continue;
        }

        if (working.layers.length >= MAX_DESIGN_LAYERS) {
          toast.add({ title: `A design can have at most ${MAX_DESIGN_LAYERS} items`, description: "Some images were not added.", type: "error" });
          break;
        }
        const placed = placeNewImage(template, target.piece, uploaded.width, uploaded.height, target.fill);
        // Several logos at once: fan them out a little so they don't stack exactly.
        const offset = target.fill ? 0 : index * 1.2;
        const layer: ImageLayer = { id: newLayerId(), kind: "image", piece: target.piece, ...details, ...placed, x: placed.x + offset, y: placed.y + offset };
        // "Set as default": a full design also goes on the matching part. Logos and
        // sponsors stay only where they were added (a copy can be made from the logo's own settings).
        const linked = linkMatching && target.fill ? linkedCopy(layer, template) : null;
        const added = linked ? [{ ...layer, linkId: linked.linkId }, linked.copy] : [layer];
        // Full designs go under logos; logos go on top (names and numbers always print on top).
        working = { ...working, layers: target.fill ? [...added, ...working.layers] : [...working.layers, ...added] };
        lastId = layer.id;
      }
      dispatch({ type: "change", design: working, commit: true });
      if (lastId) setSelection({ type: "layer", id: lastId });
      showPart(target.piece);
    } catch (error) {
      handleAuthError(error);
      if (working !== design) dispatch({ type: "change", design: working, commit: true });
      toast.add({ title: "Upload failed", description: error instanceof Error ? error.message : "Please try again.", type: "error" });
    } finally {
      setUploading(false);
    }
  }

  // --- Players --------------------------------------------------------------
  // --- Senarai pemain (nama, nombor, saiz) ---
  // FUNGSI: updatePlayer - ubah nama, nombor atau saiz seorang pemain.
  function updatePlayer(id: string, changes: Partial<JerseyPlayer>) {
    setPlayers((current) => current.map((player) => (player.id === id ? { ...player, ...changes } : player)));
  }

  /** Set how many jerseys: adds empty rows at the end, or removes rows from the end. */
  // FUNGSI: setPlayerCount - tetapkan bilangan jersi (butang +/- dan pilihan cepat); baris pemain ditambah atau dibuang.
  function setPlayerCount(wanted: number) {
    if (lockedQuantity !== null || !Number.isFinite(wanted)) return;
    const count = Math.min(CUSTOM_JERSEY_MAX_PLAYERS, Math.max(1, Math.round(wanted)));
    if (count === players.length) return;
    if (count > players.length) {
      const size = players[players.length - 1]?.size ?? "M";
      setPlayers([...players, ...Array.from({ length: count - players.length }, () => newPlayer(size))]);
      return;
    }
    const removed = players.slice(count);
    const filled = removed.filter((player) => player.name.trim() || player.number).length;
    if (
      filled &&
      withNames &&
      !window.confirm(`This removes the last ${removed.length} row${removed.length > 1 ? "s" : ""}, including ${filled} with a name or number. Continue?`)
    ) {
      return;
    }
    setPlayers(players.slice(0, count));
    if (activePlayerId && removed.some((player) => player.id === activePlayerId)) setActivePlayerId(null);
  }

  // FUNGSI: addPlayer - tambah satu baris pemain, dengan nombor seterusnya yang belum digunakan.
  function addPlayer() {
    if (players.length >= CUSTOM_JERSEY_MAX_PLAYERS || lockedQuantity !== null) return;
    const last = players[players.length - 1];
    const player = newPlayer(last?.size ?? "M");
    setPlayers((current) => [...current, player]);
    setActivePlayerId(player.id);
  }

  /** Step 1 of an import: read the pasted list and show it for review. */
  // FUNGSI: checkImport - baca teks yang ditampal (nama, nombor, saiz) dan tunjuk semakan sebelum diimport.
  function checkImport(text: string) {
    const rows = parsePlayerRows(text);
    if (!rows.length) {
      toast.add({ title: "No players found", description: "Paste one player per line: NAME, NUMBER, SIZE.", type: "error" });
      return;
    }
    setImportRows(rows);
    setShowProblemsOnly(rows.some((row) => rowProblems(row, withNames).length > 0));
  }

  // FUNGSI: editImportRow - betulkan satu baris dalam semakan import.
  function editImportRow(key: string, changes: Partial<ImportRow>) {
    setImportRows((rows) => rows?.map((row) => (row.key === key ? { ...row, ...changes } : row)) ?? rows);
  }

  /** Step 2: add the reviewed rows (rows with problems are only ever left out on purpose). */
  // Import senarai pemain yang ditampal atau dari fail.
  // FUNGSI: importPlayers - masukkan baris yang diimport, sama ada menggantikan senarai sedia ada atau menambah di hujung.
  function importPlayers(rows: ImportRow[], replace: boolean) {
    const skippedCount = (importRows?.length ?? 0) - rows.length;
    if (!rows.length) return;
    const imported = rows.map((row) => rowToPlayer(row, withNames));
    let next: PlayerRow[];
    let added: number;
    if (lockedQuantity !== null) {
      // Paid order: same number of jerseys, fill the existing rows in order.
      next = players.map((player, index) => (imported[index] ? { ...player, ...imported[index] } : player));
      added = Math.min(imported.length, players.length);
    } else {
      // "Add" keeps the filled-in rows (empty placeholder rows go). Without names
      // every row is just a size, so all of them are kept.
      const keep = replace ? [] : withNames ? players.filter((player) => player.name || player.number) : players;
      const room = Math.max(0, CUSTOM_JERSEY_MAX_PLAYERS - inCart - keep.length);
      added = Math.min(imported.length, room);
      next = [...keep, ...imported.slice(0, added).map((row) => ({ ...row, id: crypto.randomUUID() }))];
      if (!next.length) next = [newPlayer("M", "10")];
    }
    const cut = imported.length - added;
    setPlayers(next);
    setActivePlayerId(null);
    setImportOpen(false);
    setImportText("");
    setImportRows(null);
    const notes = [
      skippedCount > 0 ? `${skippedCount} line${skippedCount > 1 ? "s" : ""} with problems left out` : "",
      cut ? `${cut} not added (${lockedQuantity !== null ? `this order keeps ${lockedQuantity} jerseys` : `maximum ${CUSTOM_JERSEY_MAX_PLAYERS}`})` : "",
    ].filter(Boolean);
    toast.add({
      title: `${added} player${added === 1 ? "" : "s"} imported`,
      description: notes.join(" · ") || undefined,
      type: notes.length ? "info" : "success",
    });
  }

  // FUNGSI: importPlayersFile - baca fail Excel atau CSV senarai pemain (player-import.ts) dan tunjuk semakan.
  async function importPlayersFile(file: File | undefined) {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      toast.add({
        title: "Save the sheet as CSV first",
        description: "In Excel: File → Save As → CSV. Or copy the cells and paste them in the box.",
        type: "error",
      });
      return;
    }
    if (file.size > 512 * 1024) {
      toast.add({ title: "File is too large", description: "Use a CSV file under 500 KB.", type: "error" });
      return;
    }
    const text = await file.text();
    setImportText(text);
    checkImport(text);
  }

  // FUNGSI: removePlayer - buang seorang pemain (sekurang-kurangnya satu jersi mesti kekal).
  function removePlayer(id: string) {
    if (lockedQuantity !== null) return;
    setPlayers((current) => (current.length > 1 ? current.filter((player) => player.id !== id) : current));
  }

  // --- Save -------------------------------------------------------------------
  /** Names and numbers the server accepts (checked before any save). */
  // Semak senarai pemain sebelum ke troli.
  // FUNGSI: playersValid - bila jersi bernama, semak setiap nama (huruf, ruang dan . ' - sahaja) dan nombor (maksimum 2 digit); jika salah, tunjuk mesej ralat.
  function playersValid() {
    const invalid =
      withNames && players.find((player) => !NAME_PATTERN.test(player.name) || !/^\d{0,2}$/.test(player.number));
    if (invalid) {
      toast.add({
        title: "Please check the player list",
        description: "Names can use letters, spaces, . ' - only. Numbers can have up to 2 digits.",
        type: "error",
      });
    }
    return !invalid;
  }

  // cleanPlayerList: senarai pemain yang dibersihkan (ruang kosong dibuang) untuk dihantar ke server.
  const cleanPlayerList = () =>
    players.map(({ name, number, size }) =>
      withNames ? { name: name.trim().toUpperCase(), number, size } : { name: "", number: "", size }
    );

  // --- Save to My Designs (profile) ---------------------------------------------
  // FUNGSI: openSaveDesign - buka dialog nama untuk Save to My Designs (perlu log masuk).
  function openSaveDesign() {
    if (!token) return goToLogin();
    if (!playersValid()) return;
    setSaveDialogOpen(true);
  }

  /** Save the design to the customer's profile: update the open saved design, or keep a new one. */
  // Simpan reka bentuk ke profil pelanggan.
  /**
   * FUNGSI: handleSaveDesign (SIMPAN KE MY DESIGNS)
   * LANGKAH: tangkap gambar pratonton 3D -> muat naik sebagai PREVIEW -> simpan reka bentuk + pemain di server
   *   (baru, atau tulis ganti reka bentuk yang sedang dibuka). Selepas itu reka bentuk boleh dibuka semula atau dikongsi.
   */
  async function handleSaveDesign(name: string, asNew: boolean) {
    if (!token) return goToLogin();
    if (!captureRef.current) {
      toast.add({ title: "The 3D preview is still loading", description: "Please wait a moment.", type: "error" });
      return;
    }
    const withFabric: JerseyDesign = fabricLocked || !selectedFabric ? design : { ...design, fabric: selectedFabric.code };

    setSavingDesign(true);
    try {
      const previewBlob = await captureRef.current();
      const preview = await uploadCustomJerseyImage(token, previewBlob, "PREVIEW", "jersey-preview.png");
      const saved = await saveDesign(
        token,
        { name, design: designForRequest(withFabric), previewUploadId: preview.id, players: cleanPlayerList() },
        asNew ? undefined : savedAs?.id
      );
      setSavedAs({ id: saved.id, name: saved.name });
      setSavedPoint({ design, players });
      setSaveDialogOpen(false);
      toast.add({
        title: asNew || !savedAs ? "Design saved" : "Design updated",
        description: `“${saved.name}” is in Profile › My Designs.`,
        type: "success",
      });
    } catch (error) {
      handleAuthError(error);
      toast.add({
        title: "Unable to save the design",
        description: error instanceof Error ? error.message : "Please try again.",
        type: "error",
      });
    } finally {
      setSavingDesign(false);
    }
  }

  // Tambah ke troli (atau simpan perubahan pada troli/pesanan):
  // tangkap gambar pratonton 3D, kemudian simpan item.
  /**
   * FUNGSI: handleSave (ADD CUSTOM JERSEY TO CART / SIMPAN PERUBAHAN PESANAN)
   * SEMAKAN DAHULU: log masuk, senarai pemain sah, maksimum jersi setiap pesanan, bilangan terkunci untuk pesanan dibayar,
   *   fabrik masih ditawarkan, dan paparan 3D sudah sedia.
   * LANGKAH: tangkap pratonton 3D -> muat naik PREVIEW ->
   *   mod order: hantar perubahan ke server (updateCustomJerseyDesign) dan kembali ke halaman pesanan;
   *   mod new/cart: masukkan (atau ganti) jersi dalam troli dengan reka bentuk, pemain dan pratonton, kemudian buang draf.
   */
  async function handleSave() {
    if (!token) return goToLogin();

    if (!playersValid()) return;
    if (inCart + players.length > CUSTOM_JERSEY_MAX_PLAYERS) {
      toast.add({ title: `Maximum ${CUSTOM_JERSEY_MAX_PLAYERS} custom jerseys per order`, type: "error" });
      return;
    }
    if (lockedQuantity !== null && players.length !== lockedQuantity) {
      toast.add({ title: `This paid order must keep ${lockedQuantity} jerseys`, type: "error" });
      return;
    }
    if (!fabricLocked && (fabricWithdrawn || (fabrics?.length && !selectedFabric))) {
      toast.add({ title: "Please choose a fabric", description: "The fabric you picked is no longer available.", type: "error" });
      document.getElementById("fabric")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (!captureRef.current) {
      toast.add({ title: "The 3D preview is still loading", description: "Please wait a moment.", type: "error" });
      return;
    }
    // The fabric goes with the design (paid orders keep theirs as it was).
    const savedDesign: JerseyDesign = fabricLocked || !selectedFabric ? design : { ...design, fabric: selectedFabric.code };

    setAdding(true);
    try {
      const previewBlob = await captureRef.current();
      const preview = await uploadCustomJerseyImage(token, previewBlob, "PREVIEW", "jersey-preview.png");
      const cleanPlayers = cleanPlayerList();

      if (mode.kind === "order") {
        await updateCustomJerseyDesign(token, mode.orderId, mode.itemId, {
          design: designForRequest(savedDesign),
          previewUploadId: preview.id,
          players: cleanPlayers,
        });
        toast.add({ title: "Order updated", description: `Your jersey design for ${mode.orderNumber} was saved.`, type: "success" });
        router.push(`/orders/${mode.orderId}`);
        return;
      }

      const item = {
        type: "CUSTOM_JERSEY" as const,
        cartItemId: mode.kind === "cart" ? mode.cartItemId : crypto.randomUUID(),
        name: "Custom Jersey",
        image: preview.fileUrl,
        previewUploadId: preview.id,
        design: { ...savedDesign, notes: savedDesign.notes?.trim() || undefined },
        players: cleanPlayers,
        ...(selectedFabric
          ? { fabric: { code: selectedFabric.code, name: selectedFabric.name, surcharge: selectedFabric.surcharge } }
          : {}),
      };

      if (mode.kind === "cart") {
        replaceCustomJersey(mode.cartItemId, item);
        toast.add({ title: "Cart updated", description: "Your jersey design was saved.", type: "success" });
        router.push("/cart");
        return;
      }

      addItem(item);
      if (!fromSavedDesign) clearDraft();
      toast.add({
        title: "Custom jersey added to cart",
        description: `${players.length} jersey${players.length > 1 ? "s" : ""} · ${money(unitPrice)} each`,
        type: "success",
      });
    } catch (error) {
      handleAuthError(error);
      toast.add({
        title: mode.kind === "new" ? "Unable to add to cart" : "Unable to save changes",
        description: error instanceof Error ? error.message : "Please try again.",
        type: "error",
      });
    } finally {
      setAdding(false);
    }
  }

  const saveLabel = !token
    ? "Log in to save"
    : mode.kind === "order"
      ? "Save changes to order"
      : mode.kind === "cart"
        ? "Save changes to cart"
        : "Add Custom Jersey to Cart";

  // --- Render -------------------------------------------------------------------
  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-6 px-4 pb-28 pt-8 lg:px-8 lg:pb-12">
      <div className="relative isolate flex flex-col justify-center gap-6 overflow-hidden rounded-2xl bg-ink p-6 text-ink-foreground sm:min-h-[300px] sm:p-8 lg:min-h-[340px] xl:flex-row xl:items-center xl:justify-between">
        {/* Jersey artwork background (same treatment as the Home hero). */}
        <Image
          src="/images/customize-hero.webp"
          alt=""
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 1500px) 100vw, 1436px"
          className="pointer-events-none -z-20 object-cover object-[70%_22%]"
        />
        <div aria-hidden className="absolute inset-0 -z-10 bg-ink/55 sm:bg-transparent sm:bg-gradient-to-r sm:from-ink/90 sm:via-ink/45 sm:to-transparent" />
        <div className="space-y-3">
          <p className="flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/80">
            <span aria-hidden className="h-[3px] w-10 bg-brand" />
            Lakoh Sport Sublimation
          </p>
          <h1 className="text-display text-5xl font-extrabold sm:text-6xl">
            {mode.kind === "new" ? (
              <>
                Design your <span className="text-brand">jersey</span>
              </>
            ) : (
              <>
                Edit your <span className="text-brand">jersey</span>
              </>
            )}
          </h1>
          <p className="max-w-2xl text-balance text-ink-muted">
            Pick a style, add your artwork and sponsors, set the colours and the names.
            <span className="sm:block"> The live 3D view shows every change.</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openSaveDesign}
              disabled={adding || uploading || savingDesign}
              className="relative inline-flex items-center gap-2 rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-brand-foreground shadow-sm transition-colors hover:bg-brand/85 disabled:opacity-60"
            >
              <Bookmark className="size-4" /> {savedAs ? "Save design" : "Save my design"}
              {hasUnsaved && <UnsavedDot />}
            </button>
            {token && (
              <button
                type="button"
                onClick={() => setSavedListOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-ink/60 px-3.5 py-1.5 text-sm font-medium text-ink-foreground backdrop-blur-sm transition-colors hover:border-brand hover:bg-ink/80"
              >
                <FolderOpen className="size-4 text-brand" /> My saved designs
              </button>
            )}
          </div>
        </div>
        {/* Phones: one swipeable row. Wider screens: the steps wrap so all of them stay visible. */}
        <nav
          aria-label="Design steps"
          className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 xl:max-w-xl xl:shrink-0 xl:translate-y-8 xl:justify-end"
        >
          {DESIGN_STEPS.map((step, index) => (
            <a
              key={step.id}
              href={`#${step.id}`}
              className="flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-ink/60 py-1.5 pl-1.5 pr-3.5 text-sm font-medium text-ink-foreground backdrop-blur-sm transition-colors hover:border-brand hover:bg-ink/80"
            >
              <span className="flex size-6 items-center justify-center rounded-full bg-brand font-heading text-sm font-bold text-brand-foreground">{index + 1}</span>
              {step.label}
            </a>
          ))}
        </nav>
      </div>

      {mode.kind !== "new" && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
          {mode.kind === "cart" ? (
            <p>
              <span className="font-medium">Editing a jersey in your cart.</span>{" "}
              <span className="text-muted-foreground">Saving replaces it. </span>
              <Link href="/cart" className="underline">Cancel</Link>
            </p>
          ) : (
            <p>
              <span className="font-medium">Editing your jersey in order {mode.orderNumber}.</span>{" "}
              <span className="text-muted-foreground">
                {lockedQuantity !== null
                  ? `This order is paid, so it keeps ${lockedQuantity} jersey${lockedQuantity === 1 ? "" : "s"}. You can change the design, names, numbers and sizes. `
                  : "The order total will be recalculated and you can pay the new amount. "}
              </span>
              <Link href={`/orders/${mode.orderId}`} className="underline">Cancel</Link>
            </p>
          )}
        </div>
      )}

      {mode.kind === "new" && savedAs && (
        <div className="flex flex-col gap-2 rounded-xl border border-brand-strong/30 bg-brand/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-medium">Working on your saved design “{savedAs.name}”.</span>{" "}
            <span className="text-muted-foreground">Click Save design to keep your changes.</span>
          </p>
          <Link href="/profile/designs" className="shrink-0 underline">
            My Designs
          </Link>
        </div>
      )}

      {showDraftNotice && (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-medium">We restored the design you were working on.</span>{" "}
            <span className="text-muted-foreground">Your work is saved in this browser until you add it to the cart.</span>
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={startOver}>
              Start over
            </Button>
            <Button type="button" size="sm" onClick={() => setShowDraftNotice(false)}>
              Keep designing
            </Button>
          </div>
        </div>
      )}

      {token === null && (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-medium">Log in to upload your design.</span>{" "}
            <span className="text-muted-foreground">You can still try colours and lettering.</span>
          </p>
          <Button variant="brand" size="lg" onClick={goToLogin}>Log in to start designing</Button>
        </div>
      )}

      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg"
        multiple
        className="hidden"
        onChange={(event) => {
          void handleFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="min-w-0 space-y-6">
        {/* Jersey style */}
        <section id="style" className="scroll-mt-24 space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
          <StepTitle step={1} title="Jersey style" hint="Your artwork and lettering keep their place when you switch." />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Collar</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {COLLAR_STYLES.map((collar) => (
                  <StyleOption
                    key={collar}
                    selected={style.collar === collar}
                    label={COLLAR_LABELS[collar]}
                    hint={COLLAR_HINTS[collar]}
                    icon={<CollarIcon collar={collar} />}
                    disabled={switchingStyle}
                    onClick={() => void changeStyle({ collar })}
                  />
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Sleeves</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SLEEVE_STYLES.map((sleeves) => (
                  <StyleOption
                    key={sleeves}
                    selected={style.sleeves === sleeves}
                    label={SLEEVE_LABELS[sleeves]}
                    hint={SLEEVE_HINTS[sleeves]}
                    icon={<SleeveIcon sleeves={sleeves} />}
                    disabled={switchingStyle || (sleeves === "SLEEVELESS" && !sleevelessAllowed(style.collar))}
                    onClick={() => void changeStyle({ sleeves })}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Fabric */}
        <section id="fabric" className="scroll-mt-24 space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
          <StepTitle
            step={2}
            title="Fabric"
            hint={fabricLocked ? "This order is paid, so the fabric stays as ordered." : "Pick the material your jerseys are made from."}
          />
          {fabricsError ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-destructive">
              {fabricsError}
              <Button type="button" size="sm" variant="outline" onClick={() => setFabricsReload((value) => value + 1)}>
                Try again
              </Button>
            </p>
          ) : !fabrics ? (
            <p role="status" className="text-sm text-muted-foreground">
              <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
              Loading fabrics...
            </p>
          ) : !fabrics.length ? (
            <p className="text-sm text-muted-foreground">Our team will confirm the fabric with you.</p>
          ) : (
            <>
              {fabricWithdrawn && !fabricLocked && (
                <p className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> The fabric you chose is no longer available. Please pick another one.
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Fabric">
                {fabrics.map((fabric) => {
                  const selected = selectedFabric?.code === fabric.code;
                  return (
                    <button
                      key={fabric.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={fabricLocked && !selected}
                      onClick={() => !fabricLocked && setDesign({ ...design, fabric: fabric.code })}
                      className={`flex gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        selected ? "border-brand-strong bg-brand/10 ring-2 ring-brand-strong" : "hover:border-primary/50"
                      }`}
                    >
                      <FabricSwatch code={fabric.code} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <span className="font-semibold">{fabric.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              fabric.surcharge > 0 ? "bg-ink text-brand" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {surchargeLabel(fabric.surcharge)}
                          </span>
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{fabric.description}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Template editor */}
        <div id="artwork" className="scroll-mt-24 space-y-3 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <StepTitle step={3} title="Artwork" hint="Click a part to colour it or add images" className="mr-auto w-full sm:w-auto" />
            <Button type="button" size="icon" variant="outline" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!history.past.length} onClick={() => dispatch({ type: "undo" })}>
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="outline" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!history.future.length} onClick={() => dispatch({ type: "redo" })}>
              <Redo2 className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={showGrid ? "default" : "outline"}
              aria-label="Centimetre grid"
              title="Centimetre grid"
              aria-pressed={showGrid}
              onClick={() => setShowGrid((on) => !on)}
            >
              <Grid3x3 className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={showSafeZone ? "default" : "outline"}
              aria-label="Print safe zone"
              title="Print safe zone: keep logos and text inside the yellow line"
              aria-pressed={showSafeZone}
              onClick={() => setShowSafeZone((on) => !on)}
            >
              <SquareDashed className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="outline" aria-label="Zoom out" title="Zoom out" disabled={zoom <= TEMPLATE_ZOOM_STEPS[0]} onClick={() => setZoom((z) => stepZoom(z, -1))}>
              <ZoomOut className="h-4 w-4" />
            </Button>
            <span className="w-10 text-center text-xs text-muted-foreground">{Math.round(zoom * 100)}%</span>
            <Button type="button" size="icon" variant="outline" aria-label="Zoom in" title="Zoom in" disabled={zoom >= TEMPLATE_ZOOM_STEPS[TEMPLATE_ZOOM_STEPS.length - 1]} onClick={() => setZoom((z) => stepZoom(z, 1))}>
              <ZoomIn className="h-4 w-4" />
            </Button>
          </div>

          <TemplateEditor
            template={template}
            design={design}
            images={images}
            assetsVersion={assetsVersion}
            player={previewPlayer}
            selection={selection}
            zoom={zoom}
            showGrid={showGrid}
            showSafeZone={showSafeZone}
            onSelect={(next) => {
              setSelection(next);
              const layer = next?.type === "layer" ? design.layers.find((l) => l.id === next.id) : undefined;
              if (layer && layer.kind !== "image") setLetteringKind(layer.kind);
              const piece = next?.type === "piece" ? next.piece : layer?.piece;
              if (piece) showPart(piece);
            }}
            onChange={setDesign}
          />

          {showSafeZone && (
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-0.5 w-5 rounded bg-yellow-400" /> Print safe zone: keep logos and text inside this line
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-5 rounded-sm bg-red-500/40" /> Edge ({SAFE_MARGIN_CM} cm): may be cut off or sewn into the seam
              </span>
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Click a part to colour it or add images · drag to move · corners to resize · round handle to rotate (hold Shift for 15°
            steps) · drop an image on another part to move it there · Delete removes the selected item. Grid squares are 5 cm on a
            size {template.size} jersey.
          </p>

          {/* Selection panel */}
          <div className="rounded-xl border bg-muted/30 p-4">
            {selectedLayer && showSafeZone && !coversPiece(template, selectedLayer) && !layerInSafeZone(template, selectedLayer, design, previewPlayer) && (
              <p role="status" className="mb-3 flex items-start gap-2 rounded-lg border border-amber-400/60 bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                <span>
                  Part of this is outside the print safe zone. Move it inside the yellow line, or it may be cut off or sewn into the seam.
                </span>
              </p>
            )}
            {selectedLayer?.kind === "image" ? (
              <ImageLayerPanel
                layer={selectedLayer}
                uploading={uploading}
                onChange={(changes) => changeLayer(selectedLayer.id, changes)}
                onFill={() =>
                  setDesign({ ...design, layers: design.layers.map((l) => (l.id === selectedLayer.id ? fillPiece(template, selectedLayer) : l)) })
                }
                onCenter={() => changeLayer(selectedLayer.id, { x: templatePiece(template, selectedLayer.piece).center.x })}
                onReplace={() => startUpload(selectedLayer.piece, false, selectedLayer.id)}
                onAddLogo={() => startUpload(selectedLayer.piece, false)}
                onNudge={(dx, dy) => nudge(selectedLayer, dx, dy)}
                onPartOptions={() => setSelection({ type: "piece", piece: selectedLayer.piece })}
                onForward={() => moveLayer(selectedLayer.id, 1)}
                onBackward={() => moveLayer(selectedLayer.id, -1)}
                canForward={neighbourIndex(selectedLayer.id, 1) >= 0}
                canBackward={neighbourIndex(selectedLayer.id, -1) >= 0}
                matching={matchingPiece(template, selectedLayer.piece)}
                linked={linkedSiblings(design, selectedLayer).length > 0}
                onLinkedChange={(linked) => setLinked(selectedLayer, linked)}
                pieces={pieces}
                style={style}
                cmPerUnit={template.cmPerUnit}
                onCopyTo={(piece) => copyLayerTo(selectedLayer, piece)}
                onRemove={() => removeLayer(selectedLayer.id)}
              />
            ) : selectedLayer ? (
              <div className="space-y-3">
                <p className="font-medium">
                  {selectedLayer.kind === "name" ? "Player name" : selectedLayer.piece === "FRONT" ? "Front number" : "Back number"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Each player gets their own {selectedLayer.kind === "name" ? "name" : "number"} in this position. Drag to move, use the
                  corners to resize.
                </p>
                <RotationField value={selectedLayer.rotation} onChange={(rotation) => changeLayer(selectedLayer.id, { rotation })} />
                <NudgePad onNudge={(dx, dy) => nudge(selectedLayer, dx, dy)} />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => changeLayer(selectedLayer.id, { x: templatePiece(template, selectedLayer.piece).center.x })}
                  >
                    <Crosshair className="h-4 w-4" /> Centre across
                  </Button>
                  {selectedLayer.kind === "number" && selectedLayer.piece === "FRONT" && (
                    <Button type="button" size="sm" variant="outline" onClick={() => toggleFrontNumber(false)}>
                      <Trash2 className="h-4 w-4" /> Remove front number
                    </Button>
                  )}
                </div>
              </div>
            ) : selectedPiece ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{pieceLabel(selectedPiece, style)}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" disabled={uploading} onClick={() => startUpload(selectedPiece, true)}>
                      {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Maximize2 className="h-4 w-4" />} Upload full design
                    </Button>
                    <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => startUpload(selectedPiece, false)}>
                      <ImagePlus className="h-4 w-4" /> Add logo / sponsor
                    </Button>
                  </div>
                </div>
                {matchingPiece(template, selectedPiece) && (
                  <label className="flex items-start gap-2 rounded-lg border bg-background p-3 text-sm">
                    <input type="checkbox" className="mt-0.5" checked={linkMatching} onChange={(event) => setLinkMatching(event.target.checked)} />
                    <span>
                      <span className="font-medium">Use the full design on {pieceLabel(matchingPiece(template, selectedPiece)!, style).toLowerCase()} too</span>
                      <span className="block text-xs text-muted-foreground">
                        A new full design goes on both {pieceLabel(selectedPiece, style).toLowerCase()} and{" "}
                        {pieceLabel(matchingPiece(template, selectedPiece)!, style).toLowerCase()} and stays matched. Logos and sponsors are only
                        added to this part. Untick to design each part separately.
                      </span>
                    </span>
                  </label>
                )}
                <ColorField
                  label={colorGroupOf(selectedPiece).length > 1 ? "Cuffs colour (left & right)" : `${pieceLabel(selectedPiece, style)} colour`}
                  value={pieceColor(design, selectedPiece)}
                  onChange={(hex) => setPieceColors(colorGroupOf(selectedPiece), hex)}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Click a part of the template to start.</p>
            )}
          </div>
        </div>


          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 2xl:grid-cols-2">
        {/* Colours */}
        <div id="colours" className="scroll-mt-24 space-y-5 rounded-2xl border bg-card p-5 shadow-sm">
          <StepTitle step={4} title="Colours" />
          <ColorField label="Main colour (body and sleeves)" value={pieceColor(design, "FRONT")} onChange={(hex) => setPieceColors(MAIN_PIECES, hex)} />
          {/* Collar, cuffs and waist band each have their own colour; both cuffs always match. */}
          {TRIM_COLOR_GROUPS.filter((group) => group.pieces.some((piece) => pieces.includes(piece))).map((group) => (
            <ColorField
              key={group.key}
              label={`${
                group.key === "collar" && style.sleeves === "SLEEVELESS"
                  ? "Collar & armholes"
                  : group.key === "collar" && style.collar === "BUTTON"
                    ? "Collar & buttons"
                    : group.label
              } colour`}
              value={pieceColor(design, group.pieces[0])}
              onChange={(hex) => setPieceColors(group.pieces, hex)}
            />
          ))}
          <p className="text-xs text-muted-foreground">To colour one part only, click it on the template.</p>
          <div className="flex flex-wrap gap-1.5">
            {pieces.filter((piece) => piece !== "CUFF_RIGHT").map((piece) => (
              <button
                key={piece}
                type="button"
                onClick={() => {
                  setSelection({ type: "piece", piece });
                  showPart(piece);
                }}
                className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs ${
                  selection?.type === "piece" && selection.piece === piece ? "border-primary ring-1 ring-primary" : ""
                }`}
              >
                <span className="h-3 w-3 rounded-full border" style={{ backgroundColor: pieceColor(design, piece) }} />
                {piece === "CUFF_LEFT" ? "Cuffs" : pieceLabel(piece, style)}
              </button>
            ))}
          </div>
        </div>


        {/* Lettering */}
        <div id="lettering" className="scroll-mt-24 space-y-5 rounded-2xl border bg-card p-5 shadow-sm">
          <StepTitle step={5} title="Name & number" />
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Names and numbers">
            {([
              { on: true, title: "With name & number", hint: "Each player's name and number printed" },
              { on: false, title: "Without", hint: "Plain jerseys, sizes only" },
            ] as const).map((option) => {
              const selected = printsNames(design) === option.on;
              return (
                <button
                  key={option.title}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPrintNames(option.on)}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    selected ? "border-brand-strong bg-brand/10 ring-2 ring-brand-strong" : "hover:border-primary/50"
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span
                      className={`flex size-4 shrink-0 items-center justify-center rounded-full border-2 ${selected ? "border-brand-strong" : ""}`}
                    >
                      {selected && <span className="size-2 rounded-full bg-brand-strong" />}
                    </span>
                    {option.title}
                  </span>
                  <span className="mt-1 block pl-6 text-xs text-muted-foreground">{option.hint}</span>
                </button>
              );
            })}
          </div>
          {printsNames(design) ? (
          <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Lettering style</p>
            {/* Name and number each have their own style. */}
            <div className="inline-flex rounded-lg border p-0.5 text-sm" role="tablist" aria-label="Style for">
              {(["name", "number"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="tab"
                  aria-selected={letteringKind === kind}
                  onClick={() => setLetteringKind(kind)}
                  className={`rounded-md px-3 py-1 font-medium ${letteringKind === kind ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {kind === "name" ? "Name" : "Number"}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{letteringKind === "name" ? "Name" : "Number"} font</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {LETTERING_FONTS.map((font) => (
                <button
                  key={font}
                  type="button"
                  aria-pressed={design.lettering[letteringKind].font === font}
                  onClick={() => setLettering(letteringKind, { font })}
                  className={`rounded-lg border px-2 py-2 text-left ${
                    design.lettering[letteringKind].font === font ? "border-primary ring-2 ring-primary" : "hover:border-primary/50"
                  }`}
                >
                  <span
                    className="block truncate text-xl leading-none"
                    style={{ fontFamily: LETTERING_FONT_CSS[font].family, fontWeight: LETTERING_FONT_CSS[font].weight }}
                  >
                    {letteringKind === "name" ? "NAME" : "10"}
                  </span>
                  <span className="mt-1 block text-[10px] text-muted-foreground">{LETTERING_FONT_LABELS[font]}</span>
                </button>
              ))}
            </div>
          </div>
          <ColorField
            label={letteringKind === "name" ? "Name colour" : "Number colour"}
            value={design.lettering[letteringKind].color}
            swatches={LETTERING_COLORS}
            compact
            onChange={(color) => setLettering(letteringKind, { color })}
          />
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={design.lettering[letteringKind].outline !== null}
                onChange={(event) => setLettering(letteringKind, { outline: event.target.checked ? "#111111" : null })}
              />
              Outline
            </label>
            {design.lettering[letteringKind].outline !== null && (
              <ColorField
                value={design.lettering[letteringKind].outline!}
                swatches={LETTERING_COLORS}
                compact
                onChange={(outline) => setLettering(letteringKind, { outline })}
              />
            )}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const other = letteringKind === "name" ? "number" : "name";
              setDesign({ ...design, lettering: { ...design.lettering, [other]: { ...design.lettering[letteringKind] } } });
            }}
          >
            Use this style for the {letteringKind === "name" ? "number" : "name"} too
          </Button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={Boolean(frontNumber)} onChange={(event) => toggleFrontNumber(event.target.checked)} />
            Number on the front too
          </label>
          </>
          ) : (
            <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
              No names or numbers will be printed. In the player list, just choose a size for each jersey.
            </p>
          )}
        </div>


          </div>
        {/* Players */}
        <div id="players" className="scroll-mt-24 space-y-3 rounded-2xl border bg-card p-5 shadow-sm">
          <StepTitle
            step={6}
            title="Players"
            hint={
              <>
                One jersey per player. Click <UserRound className="inline h-3 w-3" /> to preview that player in 3D.
              </>
            }
          />
          {/* How many jerseys: the list below grows or shrinks to match. */}
          <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label htmlFor="jersey-count" className="text-sm font-medium">
                How many jerseys?
              </label>
              <div className="flex items-center">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-9 w-9 rounded-r-none"
                  aria-label="One less jersey"
                  disabled={lockedQuantity !== null || players.length <= 1}
                  onClick={() => setPlayerCount(players.length - 1)}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <input
                  id="jersey-count"
                  inputMode="numeric"
                  value={countDraft ?? String(players.length)}
                  disabled={lockedQuantity !== null}
                  onChange={(event) => /^\d{0,3}$/.test(event.target.value) && setCountDraft(event.target.value)}
                  onBlur={() => {
                    if (countDraft) setPlayerCount(Number(countDraft));
                    setCountDraft(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      event.currentTarget.blur();
                    }
                    if (event.key === "Escape") setCountDraft(null);
                  }}
                  className="h-9 w-16 border-y bg-background text-center text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-ring/50 disabled:opacity-60"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-9 w-9 rounded-l-none"
                  aria-label="One more jersey"
                  disabled={lockedQuantity !== null || players.length >= CUSTOM_JERSEY_MAX_PLAYERS}
                  onClick={() => setPlayerCount(players.length + 1)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {lockedQuantity === null ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Quick pick:</span>
                {[...CUSTOM_JERSEY_PRICE_TIERS].reverse().map((tier) => (
                  <button
                    key={tier.minQuantity}
                    type="button"
                    onClick={() => setPlayerCount(tier.minQuantity)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      players.length === tier.minQuantity ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-primary/50"
                    }`}
                  >
                    {tier.minQuantity} {tier.minQuantity === 1 ? "pc" : "pcs"} · {money(tier.unitPrice)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">This paid order keeps {lockedQuantity} jerseys.</p>
            )}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-xs text-muted-foreground">Not sure of the size?</p>
              <SizeGuide picked={players.map((player) => player.size)} />
            </div>
            <div className={`grid ${playerGrid} gap-2 px-1 text-xs font-medium text-muted-foreground`}>
              <span />
              {withNames ? (
                <>
                  <span>Name</span>
                  <span>No.</span>
                </>
              ) : (
                <span>Jersey</span>
              )}
              <span>Size</span>
              <span />
            </div>
            {players.map((player, index) => {
              const active = player.id === activePlayer?.id;
              return (
                <div key={player.id} className={`grid ${playerGrid} items-center gap-2`}>
                  <button
                    type="button"
                    aria-label="Preview this player"
                    aria-pressed={active}
                    onClick={() => {
                      setActivePlayerId(player.id);
                      showPart("BACK");
                    }}
                    className={`flex h-8 w-7 items-center justify-center rounded-md ${
                      active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    <UserRound className="h-4 w-4" />
                  </button>
                  {withNames ? (
                  <>
                  <input
                    aria-label="Player name"
                    maxLength={15}
                    value={player.name}
                    onFocus={() => setActivePlayerId(player.id)}
                    onChange={(event) => {
                      const value = event.target.value.toUpperCase();
                      if (NAME_PATTERN.test(value)) updatePlayer(player.id, { name: value });
                    }}
                    placeholder="NAME"
                    className="h-8 min-w-0 rounded-md border bg-background px-2 text-sm"
                  />
                  <input
                    aria-label="Player number"
                    inputMode="numeric"
                    maxLength={2}
                    value={player.number}
                    onFocus={() => setActivePlayerId(player.id)}
                    onChange={(event) => {
                      if (/^\d{0,2}$/.test(event.target.value)) updatePlayer(player.id, { number: event.target.value });
                    }}
                    placeholder="00"
                    className="h-8 min-w-0 rounded-md border bg-background px-2 text-sm"
                  />
                  </>
                  ) : (
                    <span className="text-sm text-muted-foreground">Jersey {index + 1}</span>
                  )}
                  <select
                    aria-label="Jersey size"
                    value={player.size}
                    onChange={(event) => updatePlayer(player.id, { size: event.target.value as JerseySizeOption })}
                    className="h-8 rounded-md border bg-background px-1 text-sm"
                  >
                    {JERSEY_SIZE_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.sizes.map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    aria-label="Remove player"
                    disabled={players.length <= 1 || lockedQuantity !== null}
                    onClick={() => removePlayer(player.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={addPlayer}
            disabled={players.length >= CUSTOM_JERSEY_MAX_PLAYERS || lockedQuantity !== null}
          >
            <Plus className="h-4 w-4" /> Add player
          </Button>
          <Button type="button" variant="ghost" className="w-full" aria-expanded={importOpen} onClick={() => setImportOpen((open) => !open)}>
            <ClipboardList className="h-4 w-4" /> Import player list (Excel / CSV)
          </Button>
          {importOpen && importRows && (
            <ImportReview
              rows={importRows}
              withNames={withNames}
              locked={lockedQuantity !== null}
              replace={importReplace}
              onReplaceChange={setImportReplace}
              problemsOnly={showProblemsOnly}
              onProblemsOnlyChange={setShowProblemsOnly}
              onEdit={editImportRow}
              onRemove={(key) => setImportRows((rows) => rows?.filter((row) => row.key !== key) ?? rows)}
              onBack={() => setImportRows(null)}
              onImport={(rows) => importPlayers(rows, lockedQuantity === null && importReplace)}
            />
          )}
          {importOpen && !importRows && (
            <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                Copy the cells from Excel or Google Sheets and paste them here, or choose a CSV file. One player per line:{" "}
                <span className="font-medium text-foreground">NAME, NUMBER, SIZE</span> ({JERSEY_SIZES.join(", ")}; empty = M). A header
                row is optional.
              </p>
              <textarea
                aria-label="Player list"
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
                rows={6}
                placeholder={"AHMAD\t10\tM\nHAFIZ\t7\tL\nSITI\t23\tS"}
                className="w-full rounded-md border bg-background p-2 font-mono text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer text-xs underline">
                  Choose CSV file
                  <input
                    type="file"
                    accept=".csv,.txt,text/csv,text/plain,.xlsx,.xls"
                    className="hidden"
                    onChange={(event) => {
                      void importPlayersFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
                <span className="ml-auto" />
                <Button type="button" size="sm" disabled={!importText.trim()} onClick={() => checkImport(importText)}>
                  Check list <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Notes for the team */}
        <div id="notes" className="scroll-mt-24 space-y-3 rounded-2xl border bg-card p-5 shadow-sm">
          <StepTitle
            step={7}
            title="Jersey notes"
            hint="Optional. Anything our team should know: fabric, collar details, sock or shorts matching, event date, special requests."
          />
          <textarea
            id="jersey-notes"
            aria-label="Jersey notes"
            value={design.notes ?? ""}
            maxLength={DESIGN_NOTES_MAX}
            rows={5}
            // Typing updates the preview live; the note joins the undo history when you leave the box.
            onChange={(event) => setDesign({ ...design, notes: event.target.value }, false)}
            onBlur={() => setDesign(design, true)}
            placeholder="e.g. Dri-fit fabric please. Team logo colours must match the attached file. Needed before 15 December for our tournament."
            className="w-full resize-y rounded-lg border bg-background p-3 text-sm leading-6 focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
          <p className="text-right text-xs text-muted-foreground">
            {(design.notes ?? "").length}/{DESIGN_NOTES_MAX}
          </p>
        </div>

        </div>

        {/* Live preview and price, always in view on large screens */}
        <aside className="order-first space-y-4 lg:sticky lg:top-20 lg:order-none">
          {/* 3D output */}
            <div className="space-y-2">
            <div
              className={`relative h-[380px] w-full overflow-hidden rounded-2xl border shadow-sm transition-colors duration-500 sm:h-[460px] ${
                studio === "dark"
                  ? "border-white/10 bg-[radial-gradient(ellipse_at_50%_0%,#3b4048_0%,#1d2026_42%,#0c0e11_100%)]"
                  : "bg-[radial-gradient(circle_at_50%_38%,#ffffff_0%,#eef2f7_55%,#d6deea_100%)]"
              }`}
            >
              {studio === "dark" && (
                <>
                  {/* Spotlight beam from above and the lit spot on the floor. */}
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-0 h-3/4 bg-[radial-gradient(ellipse_38%_70%_at_50%_0%,rgb(255_255_255/0.16),transparent_72%)]"
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-[radial-gradient(ellipse_34%_38%_at_50%_62%,rgb(255_255_255/0.09),transparent_75%)]"
                  />
                </>
              )}
              <JerseyPreview
                template={template}
                design={design}
                images={images}
                assetsVersion={assetsVersion}
                player={previewPlayer}
                view={view}
                zoom={cameraZoom}
                captureRef={captureRef}
                studio={studio}
              />
              {/* Zoom: closer, further, reset to the whole shirt (not full screen, so no expand icon) */}
              <div
                className={`absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-xl shadow-sm backdrop-blur ${
                  studio === "dark" ? "bg-white/10 text-white" : "bg-background/85 text-foreground"
                }`}
              >
                {(
                  [
                    { label: "Zoom in", icon: ZoomIn, onClick: () => zoomBy(-1) },
                    { label: "Zoom out", icon: ZoomOut, onClick: () => zoomBy(1) },
                    { label: "Reset view (whole jersey)", icon: RotateCcw, onClick: () => showPart(view.piece === "BACK" ? "BACK" : "FRONT") },
                  ] as const
                ).map((control) => (
                  <button
                    key={control.label}
                    type="button"
                    aria-label={control.label}
                    title={control.label}
                    onClick={control.onClick}
                    className={`flex size-9 items-center justify-center transition-colors ${studio === "dark" ? "hover:bg-white/15" : "hover:bg-muted"}`}
                  >
                    <control.icon className="size-4" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={openSaveDesign}
                disabled={adding || uploading || savingDesign}
                aria-label={savedAs ? "Save design" : "Save my design"}
                className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-brand-foreground shadow-md transition-transform hover:scale-[1.03] hover:bg-brand/90 disabled:opacity-60"
              >
                <Bookmark className="size-4" /> Save<span className="hidden sm:inline"> design</span>
                {hasUnsaved && <UnsavedDot />}
              </button>
              <div className="absolute left-3 top-3 flex gap-2">
                {(["front", "back"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => showPart(side === "front" ? "FRONT" : "BACK")}
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize shadow-sm ${
                      studio === "dark" ? "bg-white/10 text-white backdrop-blur hover:bg-white/20" : "bg-ink text-ink-foreground hover:bg-ink/85"
                    }`}
                  >
                    {side}
                  </button>
                ))}
              </div>
              {/* Light / Dark Studio switch */}
              <div
                role="radiogroup"
                aria-label="3D background"
                className={`absolute right-3 top-3 flex rounded-full p-0.5 text-[11px] font-semibold shadow-sm backdrop-blur ${
                  studio === "dark" ? "bg-white/10" : "bg-background/85"
                }`}
              >
                {(
                  [
                    { mode: "light", label: "Light", icon: Sun },
                    { mode: "dark", label: "Dark Studio", icon: Moon },
                  ] as const
                ).map((option) => {
                  const active = studio === option.mode;
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={option.mode === "dark" ? "Dark Studio Mode: spotlight and rim lighting" : "Light Mode"}
                      onClick={() => chooseStudio(option.mode)}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
                        active
                          ? "bg-brand text-brand-foreground"
                          : studio === "dark"
                            ? "text-white/70 hover:text-white"
                            : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <option.icon className="size-3.5" />
                      <span className={option.mode === "dark" ? "hidden sm:inline" : ""}>{option.label}</span>
                      {option.mode === "dark" && <span className="sm:hidden">Dark</span>}
                    </button>
                  );
                })}
              </div>
              <p
                className={`pointer-events-none absolute left-1/2 top-12 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-[11px] backdrop-blur ${
                  studio === "dark" ? "bg-white/10 text-white/70" : "bg-background/80 text-muted-foreground"
                }`}
              >
                Drag to rotate<span className="hidden sm:inline"> · Scroll to zoom</span>
              </p>
            </div>
            {activePlayer && (
              <p className="text-center text-sm text-muted-foreground">
                Previewing:{" "}
                <span className="font-medium text-foreground">
                  {withNames ? activePlayer.name || "No name" : `Jersey ${players.indexOf(activePlayer) + 1}`}
                </span>
                {withNames && activePlayer.number ? ` #${activePlayer.number}` : ""} · Size {activePlayer.size}
              </p>
            )}
          </div>

          {/* Price & save */}
              <section className="hidden overflow-hidden rounded-2xl border bg-card shadow-sm lg:block">
            <div className="flex items-center justify-between bg-ink px-5 py-3 text-ink-foreground">
              <h2 className="font-heading text-xl font-bold uppercase">Your order</h2>
              <span className="text-xs text-ink-muted">{styleLabel(style)}</span>
            </div>
            <div className="space-y-4 p-5">
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              {[...CUSTOM_JERSEY_PRICE_TIERS].reverse().map((tier, index, tiers) => {
                const upper = tiers[index + 1]?.minQuantity;
                return (
                  <div key={tier.minQuantity} className={`rounded-lg border p-2 ${tierPrice === tier.unitPrice ? "border-ink bg-ink text-ink-foreground" : ""}`}>
                    <p className={tierPrice === tier.unitPrice ? "text-ink-muted" : "text-muted-foreground"}>{upper ? `${tier.minQuantity}–${upper - 1}` : `${tier.minQuantity}+`} pcs</p>
                    <p className="font-semibold">{money(tier.unitPrice)}</p>
                  </div>
                );
              })}
            </div>
            <div className="space-y-1 text-sm">
              {selectedFabric && (
                <div className="flex justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">Fabric · {selectedFabric.name}</span>
                  <span className="font-medium">{surchargeLabel(selectedFabric.surcharge)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {players.length} jersey{players.length > 1 ? "s" : ""} × {money(unitPrice)}
                </span>
                <span className="font-heading text-2xl font-bold leading-none">{money(unitPrice * players.length)}</span>
              </div>
              {inCart > 0 && (
                <p className="text-xs text-muted-foreground">
                  Includes {inCart} other custom jersey{inCart > 1 ? "s" : ""} {mode.kind === "order" ? "in this order" : "in your cart"} for the
                  bulk price.
                </p>
              )}
              {nextTier && (
                <p className="rounded-md bg-brand/20 px-2.5 py-1.5 text-xs font-medium">
                  Add {nextTier.minQuantity - totalQuantity} more to pay {money(nextTier.unitPrice + fabricSurcharge)} each.
                </p>
              )}
            </div>
            <Button type="button" variant="brand" size="lg" className="h-11 w-full text-base" onClick={handleSave} disabled={adding || uploading}>
              {adding ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving your design...
                </>
              ) : (
                saveLabel
              )}
            </Button>
            <Button
              type="button"
              className="relative h-11 w-full bg-ink text-base text-ink-foreground hover:bg-ink/85"
              onClick={openSaveDesign}
              disabled={adding || uploading || savingDesign}
            >
              {savingDesign ? <Loader2 className="size-4 animate-spin" /> : <Bookmark className="size-4 text-brand" />}
              {savedAs ? "Save design" : "Save to My Designs"}
              {hasUnsaved && <UnsavedDot />}
            </Button>
            <SaveStatus savedAs={savedAs} hasUnsaved={hasUnsaved} />
            {token && (
              <button
                type="button"
                onClick={() => setSavedListOpen(true)}
                className="mx-auto flex items-center gap-1.5 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                <FolderOpen className="size-3.5" /> See my saved designs
              </button>
            )}
            <p className="text-center text-xs text-muted-foreground">Delivery is calculated at checkout.</p>
            </div>
          </section>

        </aside>
      </div>

      {/* Phone: price and save button stay at the bottom of the screen */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.25)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              {players.length} jersey{players.length > 1 ? "s" : ""} × {money(unitPrice)}
            </p>
            <p className="font-heading text-2xl font-bold leading-none">{money(unitPrice * players.length)}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="relative h-11 flex-col gap-0 border-ink px-3 text-[11px] font-semibold leading-tight"
            aria-label={savedAs ? "Save design" : "Save my design"}
            onClick={openSaveDesign}
            disabled={adding || uploading || savingDesign}
          >
            {savedAs && !hasUnsaved ? <BookmarkCheck className="size-5 text-emerald-600" /> : <Bookmark className="size-5" />}
            Save
            {hasUnsaved && <UnsavedDot />}
          </Button>
          <Button type="button" variant="brand" size="lg" className="h-11 px-5" onClick={handleSave} disabled={adding || uploading}>
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {adding ? "Saving..." : saveLabel}
          </Button>
        </div>
      </div>

      {token && (
        <SavedDesignsSheet
          open={savedListOpen}
          onOpenChange={setSavedListOpen}
          token={token}
          currentId={savedAs?.id}
          unsavedWarning={
            // A new jersey stays in this browser as a draft; anything else is lost when leaving.
            (mode.kind === "new" && !savedAs) || (design === savedPoint.design && players === savedPoint.players)
              ? null
              : savedAs && mode.kind === "new"
                ? `Your changes to “${savedAs.name}” aren't saved yet. Open another design anyway?`
                : "Your changes to this jersey aren't saved yet. Leave anyway?"
          }
        />
      )}

      <DesignNameDialog
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
        title={savedAs ? "Save design" : "Save to My Designs"}
        description={
          savedAs
            ? "Update your saved design, or keep these changes as a new design."
            : "Keep this jersey in your profile to open it again later. It is not added to your cart."
        }
        initialName={savedAs?.name ?? "My jersey design"}
        submitLabel={savedAs ? "Update design" : "Save design"}
        busy={savingDesign}
        onSubmit={(name) => handleSaveDesign(name, false)}
        secondary={savedAs ? { label: "Save as new", onClick: (name) => handleSaveDesign(name, true) } : undefined}
      />
        </main>
  );
}

// --- Komponen kecil yang digunakan dalam designer ---
// KOMPONEN: StyleOption - satu kad pilihan gaya (kolar/lengan) dengan ikon dan penerangan.
function StyleOption({
  selected,
  disabled,
  label,
  hint,
  icon,
  onClick,
}: {
  selected: boolean;
  disabled?: boolean;
  label: string;
  hint: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
        selected ? "border-primary bg-primary/5 ring-2 ring-primary" : "hover:border-primary/50"
      }`}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}

/** Small line drawings of each collar, as seen from the front. */
// KOMPONEN: CollarIcon / SleeveIcon - ikon kecil bagi setiap jenis kolar dan lengan.
function CollarIcon({ collar }: { collar: JerseyStyle["collar"] }) {
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M8 16 L17 9 H31 L40 16 V40 H8 Z" />
      {collar === "ROUND" && <path d="M17 9 C18 16 30 16 31 9" />}
      {collar === "RETRO" && (
        <>
          <path d="M17 9 L24 24 L31 9" />
          <path d="M17 9 L13 15 L20 18" />
          <path d="M31 9 L35 15 L28 18" />
        </>
      )}
      {collar === "BUTTON" && (
        <>
          <path d="M17 9 L13 16 L23 17 Z" />
          <path d="M31 9 L35 16 L25 17 Z" />
          <path d="M22 16 V27 H26 V16" />
          <circle cx={24} cy={20} r={0.9} fill="currentColor" />
          <circle cx={24} cy={24} r={0.9} fill="currentColor" />
        </>
      )}
    </svg>
  );
}

function SleeveIcon({ sleeves }: { sleeves: JerseyStyle["sleeves"] }) {
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      {sleeves === "SHORT" ? (
        <path d="M17 8 C19 13 29 13 31 8 L42 14 L38 22 L34 20 V40 H14 V20 L10 22 L6 14 Z" />
      ) : (
        <path d="M17 8 C19 13 29 13 31 8 L33 8 C33 15 35 18 37 19 V40 H11 V19 C13 18 15 15 15 8 Z" />
      )}
    </svg>
  );
}

/** On-screen arrows to move the selected item 0.5 cm (or 2 cm) at a time. */
// KOMPONEN: NudgePad - empat butang anak panah untuk menggerakkan lapisan sedikit demi sedikit.
function NudgePad({ onNudge }: { onNudge: (dxCm: number, dyCm: number) => void }) {
  const [step, setStep] = useState(0.5);
  const arrow = (label: string, icon: ReactNode, dx: number, dy: number) => (
    <Button
      type="button"
      size="icon"
      variant="outline"
      className="h-8 w-8"
      aria-label={`Move ${label} ${step} cm`}
      title={`Move ${label} ${step} cm (keyboard arrows also work)`}
      onClick={() => onNudge(dx * step, dy * step)}
    >
      {icon}
    </Button>
  );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm font-medium">Move</span>
      <div className="flex items-center gap-1">
        {arrow("left", <ArrowLeft className="h-4 w-4" />, -1, 0)}
        {arrow("up", <ArrowUp className="h-4 w-4" />, 0, -1)}
        {arrow("down", <ArrowDown className="h-4 w-4" />, 0, 1)}
        {arrow("right", <ArrowRight className="h-4 w-4" />, 1, 0)}
      </div>
      <div className="flex overflow-hidden rounded-md border text-xs" role="group" aria-label="Step size">
        {[0.5, 2].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={step === value}
            onClick={() => setStep(value)}
            className={`px-2 py-1 ${step === value ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
          >
            {value} cm
          </button>
        ))}
      </div>
    </div>
  );
}

// KOMPONEN: RotationField - gelangsar dan input darjah putaran lapisan.
function RotationField({ value, onChange }: { value: number; onChange: (rotation: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="w-14 text-muted-foreground">Rotation</span>
      <input
        type="range"
        min={-180}
        max={180}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="flex-1"
      />
      <span className="w-10 text-right tabular-nums">{Math.round(value)}°</span>
    </label>
  );
}

// Panel tetapan satu lapisan gambar (saiz, putaran, kedudukan).
// KOMPONEN: ImageLayerPanel - tetapan logo yang dipilih: saiz, putaran, isi bahagian, ganti, padam, susunan, pautan depan/belakang, salin ke bahagian lain.
function ImageLayerPanel({
  layer,
  uploading,
  onChange,
  onFill,
  onCenter,
  onReplace,
  onAddLogo,
  onPartOptions,
  onNudge,
  onForward,
  onBackward,
  canForward,
  canBackward,
  matching,
  linked,
  onLinkedChange,
  pieces,
  style,
  cmPerUnit,
  onCopyTo,
  onRemove,
}: {
  layer: ImageLayer;
  canForward: boolean;
  canBackward: boolean;
  matching: JerseyPiece | null;
  linked: boolean;
  onLinkedChange: (linked: boolean) => void;
  cmPerUnit: number;
  pieces: readonly JerseyPiece[];
  style: JerseyStyle;
  uploading: boolean;
  onChange: (changes: Partial<ImageLayer>) => void;
  onFill: () => void;
  onCenter: () => void;
  onReplace: () => void;
  onAddLogo: () => void;
  onPartOptions: () => void;
  onNudge: (dxCm: number, dyCm: number) => void;
  onForward: () => void;
  onBackward: () => void;
  onCopyTo: (piece: JerseyPiece) => void;
  onRemove: () => void;
}) {
  const resize = (factor: number) => onChange({ w: Math.max(0.5, layer.w * factor), h: Math.max(0.5, layer.h * factor) });
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-background">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetUrl(layer.fileUrl)!} alt="" className="h-full w-full object-contain" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{layer.originalName}</p>
          <p className="text-xs text-muted-foreground">
            On {pieceLabel(layer.piece, style).toLowerCase()} · about {(layer.w * cmPerUnit).toFixed(1)} × {(layer.h * cmPerUnit).toFixed(1)} cm
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={uploading} onClick={onAddLogo}>
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} Add logo / sponsor here
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onPartOptions}>
          {pieceLabel(layer.piece, style)} options
        </Button>
      </div>
      <RotationField value={layer.rotation} onChange={(rotation) => onChange({ rotation })} />
      <NudgePad onNudge={onNudge} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" aria-label="Smaller" title="Smaller" onClick={() => resize(1 / 1.1)}>
          <Minus className="h-4 w-4" />
        </Button>
        <Button type="button" size="sm" variant="outline" aria-label="Bigger" title="Bigger" onClick={() => resize(1.1)}>
          <Plus className="h-4 w-4" />
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onFill}>
          <Maximize2 className="h-4 w-4" /> Fill part
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCenter}>
          <Crosshair className="h-4 w-4" /> Centre left–right
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Bring forward"
          title="Bring forward (over the image above it on this part)"
          disabled={!canForward}
          onClick={onForward}
        >
          <ArrowUp className="h-4 w-4" /> Up
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Send backward"
          title="Send backward (under the image below it on this part)"
          disabled={!canBackward}
          onClick={onBackward}
        >
          <ArrowDown className="h-4 w-4" /> Down
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={onReplace}>
          <ImagePlus className="h-4 w-4" /> Replace
        </Button>
        <Button type="button" size="sm" variant="outline" className="text-destructive" onClick={onRemove}>
          <Trash2 className="h-4 w-4" /> Delete
        </Button>
        {!canForward && !canBackward && (
          <p className="w-full text-xs text-muted-foreground">
            Up / Down change which image sits on top when several images overlap on this part. Add another image here to use them —
            names and numbers always stay on top.
          </p>
        )}
      </div>
      {matching && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={linked} onChange={(event) => onLinkedChange(event.target.checked)} />
          <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
          <span>
            Same design on the {pieceLabel(matching, style).toLowerCase()}
            <span className="block text-xs text-muted-foreground">
              {linked ? "Changes apply to both parts. Untick to edit them separately." : "Tick to put a matching copy there."}
            </span>
          </span>
        </label>
      )}
      <label className="flex items-center gap-2 text-xs">
        <Copy className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-muted-foreground">Copy to (names and numbers stay on top)</span>
        <select
          className="h-8 rounded-md border bg-background px-2 text-sm"
          value=""
          onChange={(event) => {
            if (event.target.value) onCopyTo(event.target.value as JerseyPiece);
          }}
        >
          <option value="">Choose a part…</option>
          {pieces.filter((piece) => piece !== layer.piece).map((piece) => (
            <option key={piece} value={piece}>
              {pieceLabel(piece, style)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/**
 * Review step of the player import: every pasted line is shown, rows with a
 * problem (unknown size, number over 2 digits, bad name...) are marked with the
 * reason and can be fixed here. Nothing is left out unless the customer chooses to.
 */
// Semakan senarai pemain sebelum import.
// KOMPONEN: ImportReview - jadual semakan pemain yang diimport, dengan baris salah ditanda sebelum disahkan.
function ImportReview({
  rows,
  withNames,
  locked,
  replace,
  onReplaceChange,
  problemsOnly,
  onProblemsOnlyChange,
  onEdit,
  onRemove,
  onBack,
  onImport,
}: {
  rows: ImportRow[];
  withNames: boolean;
  locked: boolean;
  replace: boolean;
  onReplaceChange: (replace: boolean) => void;
  problemsOnly: boolean;
  onProblemsOnlyChange: (on: boolean) => void;
  onEdit: (key: string, changes: Partial<ImportRow>) => void;
  onRemove: (key: string) => void;
  onBack: () => void;
  onImport: (rows: ImportRow[]) => void;
}) {
  const problems = new Map(rows.map((row) => [row.key, rowProblems(row, withNames)]));
  const bad = rows.filter((row) => problems.get(row.key)!.length > 0);
  const good = rows.filter((row) => problems.get(row.key)!.length === 0);
  const dupes = withNames ? duplicateNumbers(rows) : new Set<string>();
  const shown = problemsOnly && bad.length ? bad : rows;
  const grid = withNames ? "grid-cols-[34px_minmax(0,1fr)_56px_84px_28px]" : "grid-cols-[34px_minmax(0,1fr)_84px_28px]";
  // Typing may only make a value valid or shorter (so a wrong value can still be corrected).
  const allowNumber = (next: string, current: string) => /^\d{0,2}$/.test(next) || next.length < current.length;

  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" /> {good.length} ready
        </span>
        {bad.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 font-medium text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> {bad.length} need fixing
          </span>
        )}
        {bad.length > 0 && (
          <label className="ml-auto flex items-center gap-1.5 text-muted-foreground">
            <input type="checkbox" checked={problemsOnly} onChange={(event) => onProblemsOnlyChange(event.target.checked)} />
            Show only rows to fix
          </label>
        )}
      </div>
      {dupes.size > 0 && (
        <p className="flex items-start gap-1.5 rounded-md bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Number{dupes.size > 1 ? "s" : ""} {[...dupes].join(", ")} {dupes.size > 1 ? "are" : "is"} used more than once. That&apos;s allowed,
          but check it isn&apos;t a typo.
        </p>
      )}

      <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
        <div className={`grid ${grid} gap-2 px-1 text-[11px] font-medium text-muted-foreground`}>
          <span>Line</span>
          {withNames ? (
            <>
              <span>Name</span>
              <span>No.</span>
            </>
          ) : (
            <span />
          )}
          <span>Size</span>
          <span />
        </div>
        {shown.map((row) => {
          const rowIssues = problems.get(row.key)!;
          const duplicate = withNames && /^\d+$/.test(row.number) && dupes.has(String(Number(row.number)));
          return (
            <div key={row.key} className={`rounded-md p-1 ${rowIssues.length ? "bg-destructive/5 ring-1 ring-destructive/30" : ""}`}>
              <div className={`grid ${grid} items-center gap-2`}>
                <span className="text-center text-xs text-muted-foreground">{row.line}</span>
                {withNames ? (
                  <>
                    <input
                      aria-label={`Name, line ${row.line}`}
                      value={row.name}
                      onChange={(event) => onEdit(row.key, { name: event.target.value.toUpperCase() })}
                      className="h-8 min-w-0 rounded-md border bg-background px-2 text-sm"
                    />
                    <input
                      aria-label={`Number, line ${row.line}`}
                      inputMode="numeric"
                      value={row.number}
                      onChange={(event) => allowNumber(event.target.value, row.number) && onEdit(row.key, { number: event.target.value })}
                      className={`h-8 min-w-0 rounded-md border bg-background px-2 text-sm ${duplicate ? "border-amber-500" : ""}`}
                    />
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">Jersey</span>
                )}
                <select
                  aria-label={`Size, line ${row.line}`}
                  value={row.size ?? ""}
                  onChange={(event) => {
                    const size = event.target.value as JerseySizeOption;
                    onEdit(row.key, { size, sizeText: size });
                  }}
                  className={`h-8 rounded-md border bg-background px-1 text-sm ${row.size ? "" : "border-destructive text-destructive"}`}
                >
                  {!row.size && <option value="">{row.sizeText || "?"} ✗</option>}
                  {JERSEY_SIZE_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.sizes.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label={`Leave out line ${row.line}`}
                  title="Leave out this line"
                  onClick={() => onRemove(row.key)}
                  className="flex h-8 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {rowIssues.length > 0 && <p className="mt-1 pl-[42px] text-[11px] text-destructive">{rowIssues.join(" · ")}</p>}
            </div>
          );
        })}
      </div>

      {!locked && (
        <div className="flex flex-wrap gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <input type="radio" name="import-mode" checked={replace} onChange={() => onReplaceChange(true)} /> Replace the current list
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" name="import-mode" checked={!replace} onChange={() => onReplaceChange(false)} /> Add to the current list
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> Edit pasted text
        </Button>
        <span className="ml-auto" />
        {bad.length > 0 && (
          <Button type="button" size="sm" variant="outline" disabled={!good.length} onClick={() => onImport(good)}>
            Skip {bad.length} &amp; import {good.length}
          </Button>
        )}
        <Button type="button" size="sm" disabled={bad.length > 0 || !rows.length} onClick={() => onImport(rows)}>
          {bad.length > 0 ? `Fix ${bad.length} row${bad.length > 1 ? "s" : ""} to import all` : `Import ${rows.length} player${rows.length === 1 ? "" : "s"}`}
        </Button>
      </div>
    </div>
  );
}

/** Texture hints for the fabrics we know; other fabrics get a plain knit swatch. */
const FABRIC_TEXTURES: Record<string, string> = {
  // Smooth, fine sheen.
  MICROFIBER: "linear-gradient(135deg, rgba(255,255,255,.35), rgba(255,255,255,0) 55%)",
  // Fine double-knit ribs.
  DRIFIT_INTERLOCK: "repeating-linear-gradient(90deg, rgba(255,255,255,.22) 0 1.5px, transparent 1.5px 4px)",
  // Little air holes.
  HONEYCOMB: "radial-gradient(circle at 50% 50%, rgba(10,20,40,.55) 0 1.6px, transparent 2px) 0 0 / 6px 6px",
  // Woven pattern.
  JACQUARD:
    "repeating-linear-gradient(45deg, rgba(255,255,255,.25) 0 2px, transparent 2px 7px), repeating-linear-gradient(-45deg, rgba(255,255,255,.15) 0 2px, transparent 2px 7px)",
  // Thick, firm, matt.
  MILANO: "repeating-linear-gradient(0deg, rgba(0,0,0,.18) 0 1px, transparent 1px 3px)",
};

// KOMPONEN: FabricSwatch - gambar kecil tekstur fabrik.
function FabricSwatch({ code }: { code: string }) {
  return (
    <span
      aria-hidden
      className="size-12 shrink-0 rounded-lg border border-black/10 bg-[#2457C5] shadow-inner"
      style={{ background: `${FABRIC_TEXTURES[code] ?? "repeating-linear-gradient(90deg, rgba(255,255,255,.15) 0 1px, transparent 1px 3px)"}, #2457C5` }}
    />
  );
}

/** Small pulsing dot on a save button: there are changes that aren't in My Designs yet. */
// KOMPONEN: UnsavedDot - titik kecil menandakan ada perubahan yang belum disimpan.
function UnsavedDot() {
  return (
    <span aria-hidden className="absolute -right-1 -top-1 flex size-3">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-75 motion-reduce:hidden" />
      <span className="relative inline-flex size-3 rounded-full border-2 border-background bg-amber-500" />
    </span>
  );
}

/** One line under the save button: saved, or changes waiting. */
// KOMPONEN: SaveStatus - teks status simpanan ("Not saved yet", "All changes saved", "Unsaved changes").
function SaveStatus({ savedAs, hasUnsaved }: { savedAs: SavedDesignRef | null; hasUnsaved: boolean }) {
  if (savedAs && !hasUnsaved)
    return (
      <p className="flex items-center justify-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
        <BookmarkCheck className="size-3.5" /> Saved as “{savedAs.name}”
      </p>
    );
  if (hasUnsaved)
    return (
      <p className="flex items-center justify-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
        <span aria-hidden className="size-2 rounded-full bg-amber-500" />
        {savedAs ? "Changes not saved yet" : "Not saved yet: save it to come back later"}
      </p>
    );
  return <p className="text-center text-xs text-muted-foreground">Keep it in Profile › My Designs to finish later.</p>;
}
