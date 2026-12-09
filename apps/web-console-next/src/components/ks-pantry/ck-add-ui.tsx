"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Home, ImagePlus, MapPin, Plus, Search, Users, X } from "lucide-react";
import type { Pantry } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { KsItemIcon, KsPressable, KsSheet, KsSheetHeader, formatINR, ksToast } from "@/components/ks";
import { useAddNav } from "@/components/kitchen/add-nav-context";
import { usePantries, usePantryItems } from "@/components/kitchen/pantry-data";
import { pantryKey } from "@/components/kitchen/pantry";
import { useKitchenView } from "@/components/kitchen/kitchen-view";
import { KITCHEN_VIEW_KEY } from "@/components/kitchen/kitchen-staples";
import { useMyBalances } from "@/components/kitchen/people-data";
import { ksPantrySubline, ksPickerSubline } from "@/components/kitchen/ks-pantry";
import { useReadReceipt } from "@/components/kitchen/receipt-data";
import { shrinkReceiptPhoto } from "@/components/kitchen/receipt-photo";
import { draftOfReceiptLine } from "./catalogue";
import { useKsAddDrafts, useKsCatalogue, useKsKitchenPeople } from "./data";
import {
  CK_ADD_SNAP_Y,
  CK_ADD_UNITS,
  CK_QUICK_TAGS,
  buildInitialAddRows,
  camHeightFor,
  commitRowNumericField,
  editRowNumericField,
  filterAddRows,
  mergeDetectedRows,
  nextSnapFromDrag,
  nextSnapFromWheel,
  toKsAddDrafts,
  type CkAddRow,
  type CkAddSnap,
  type CkAddUnit,
  type CkDetectedItem,
  type CkScanKind,
} from "./ck-add";

const ACTIVE_KEY = "cookpool.ks.activePantry";

/**
 * Camera-first Add page with 3-snap GPU-animated swipeable drawer (cookpool-clay-kitchen CK-4).
 * Matches `renderAddPageView` in cookpool_spliteco_shared_kitchen_auto_split-2.html while wiring
 * camera/photo capture to Cookpool's real receipt/item AI reader (`useReadReceipt`) and batch stock
 * commit (`useKsAddDrafts`).
 */
export function CkAddPage() {
  const router = useRouter();
  const { setAddNav } = useAddNav();
  const pantries = usePantries();
  const balances = useMyBalances();
  const [kitchenView, setKitchenView] = useKitchenView();
  const list = React.useMemo(() => pantries.data ?? [], [pantries.data]);
  const [storedKey, setStoredKey] = React.useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      setStoredKey(window.localStorage.getItem(ACTIVE_KEY));
    } catch {
      setStoredKey(null);
    }
  }, []);

  const active: Pantry | null = React.useMemo(() => {
    if (!list.length) return null;
    const target = storedKey || (kitchenView !== "all" ? kitchenView : null);
    return list.find((p) => pantryKey(p) === target) ?? list.find((p) => p.kind === "group") ?? list[0]!;
  }, [list, storedKey, kitchenView]);

  const activeKey = active ? pantryKey(active) : "personal";
  const activeItems = usePantryItems(activeKey, active !== null);
  const itemCount = activeItems.data?.items?.length ?? 0;

  const memberCount = React.useCallback(
    (p: Pantry) => (p.kind === "personal" ? 1 : (balances.data?.groups.find((g) => g.orgId === p.orgId)?.memberCount ?? null)),
    [balances.data],
  );

  const chooseKitchen = (key: string) => {
    try {
      window.localStorage.setItem(ACTIVE_KEY, key);
      window.localStorage.setItem(KITCHEN_VIEW_KEY, key);
    } catch {
      // Ignore private-mode storage errors
    }
    setStoredKey(key);
    setKitchenView(key);
    setPickerOpen(false);
  };

  const catalogue = useKsCatalogue(active, true);
  const { meId } = useKsKitchenPeople(active);
  const addDrafts = useKsAddDrafts(active, "pantry");
  const readReceipt = useReadReceipt();

  const [rows, setRows] = React.useState<CkAddRow[]>([]);
  const seededRef = React.useRef(false);
  React.useEffect(() => {
    if (!seededRef.current && catalogue.length > 0) {
      seededRef.current = true;
      setRows(buildInitialAddRows(catalogue));
    }
  }, [catalogue]);

  const [snap, setSnap] = React.useState<CkAddSnap>("rest");
  const [dragY, setDragY] = React.useState<number | null>(null);
  const [scanKind, setScanKind] = React.useState<CkScanKind>("item");
  const [search, setSearch] = React.useState("");
  const [reading, setReading] = React.useState(false);
  const [flashing, setFlashing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [editingRowId, setEditingRowId] = React.useState<string | null>(null);
  const [camStatus, setCamStatus] = React.useState<"starting" | "live" | "denied" | "unsupported">("starting");

  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const galleryInputRef = React.useRef<HTMLInputElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const stopCamera = React.useCallback(() => {
    const s = streamRef.current;
    if (s) {
      s.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = React.useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCamStatus("unsupported");
      return;
    }
    setCamStatus("starting");
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCamStatus("live");
    } catch {
      setCamStatus("denied");
    }
  }, []);

  React.useEffect(() => {
    if (snap === "full") {
      stopCamera();
      return;
    }
    void startCamera();
    return () => {
      stopCamera();
    };
  }, [snap, startCamera, stopCamera]);

  const currentY = dragY ?? CK_ADD_SNAP_Y[snap];
  const isFull = snap === "full" && dragY === null;
  const fullProg = currentY < CK_ADD_SNAP_Y.rest ? 1 - currentY / CK_ADD_SNAP_Y.rest : 0;
  const camHeight = camHeightFor(currentY);
  const radius = currentY < 30 ? Math.round((currentY / 30) * 26) : 26;

  const filtered = React.useMemo(() => filterAddRows(rows, search), [rows, search]);
  const checkedRows = React.useMemo(() => rows.filter((r) => r.checked), [rows]);
  const checkedTotal = React.useMemo(() => checkedRows.reduce((s, r) => s + (Number(r.price) || 0), 0), [checkedRows]);
  const editingRow = React.useMemo(() => rows.find((r) => r.rowId === editingRowId) ?? null, [rows, editingRowId]);

  const triggerFlash = React.useCallback(() => {
    setFlashing(false);
    requestAnimationFrame(() => setFlashing(true));
    window.setTimeout(() => setFlashing(false), 320);
  }, []);

  const onPhotoFile = React.useCallback(
    async (file: File | undefined) => {
      if (!file || reading) return;
      triggerFlash();
      setReading(true);
      try {
        const shrunk = await shrinkReceiptPhoto(file);
        const res = await readReceipt(shrunk.base64);
        if (!res.ok) {
          ksToast(`Couldn't read photo: ${res.error.message}`);
          return;
        }
        const drafts = res.data.lines
          .map((line) => draftOfReceiptLine(line, meId))
          .filter((d): d is NonNullable<typeof d> => d !== null);
        if (drafts.length === 0) {
          ksToast("No items found in that photo");
          return;
        }
        const detected: CkDetectedItem[] = drafts.map((d) => ({
          name: d.name,
          category: d.category,
          unit: d.unit,
          qty: d.qty,
          price: d.price,
          days: d.days,
        }));
        setRows((prev) => mergeDetectedRows(prev, detected, scanKind === "receipt"));
        ksToast(
          scanKind === "receipt"
            ? `Captured ${detected.length} receipt item${detected.length === 1 ? "" : "s"}`
            : `Captured ${detected[0]!.name}`,
        );
      } catch {
        ksToast("Couldn't read that photo");
      } finally {
        setReading(false);
      }
    },
    [meId, readReceipt, reading, scanKind, triggerFlash],
  );

  const openCamera = React.useCallback(() => {
    const video = videoRef.current;
    if (camStatus === "live" && video && video.readyState >= 2 && video.videoWidth > 0) {
      triggerFlash();
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              const file = new File([blob], `capture-${Date.now()}.jpg`, { type: "image/jpeg" });
              void onPhotoFile(file);
            }
          },
          "image/jpeg",
          0.85,
        );
        return;
      }
    }
    triggerFlash();
    cameraInputRef.current?.click();
  }, [camStatus, onPhotoFile, triggerFlash]);

  const commitChecked = React.useCallback(async () => {
    if (busy) return;
    const drafts = toKsAddDrafts(rows, meId);
    if (drafts.length === 0) {
      ksToast("Tick at least one item first");
      return;
    }
    setBusy(true);
    const res = await addDrafts(drafts);
    setBusy(false);
    if (res.added === 0) {
      ksToast("Couldn't add selected items");
      return;
    }
    const label = active?.name ?? "Pantry";
    ksToast(`Added ${res.added} item${res.added === 1 ? "" : "s"} to ${label}`);
    router.push("/pantry");
  }, [active?.name, addDrafts, busy, meId, router, rows]);

  // Register center nav Capture/Add morph
  React.useEffect(() => {
    setAddNav({
      mode: snap === "full" ? "add" : "capture",
      onAction: snap === "full" ? () => void commitChecked() : openCamera,
    });
    return () => setAddNav(null);
  }, [commitChecked, openCamera, setAddNav, snap]);

  const toggleCheck = (rowId: string) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, checked: !r.checked } : r)));
  };

  const updateField = (rowId: string, field: "qty" | "price", val: string) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? editRowNumericField(r, field, val) : r)));
  };

  const commitField = (rowId: string, field: "qty" | "price") => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? commitRowNumericField(r, field) : r)));
  };

  const updateRowMeta = (rowId: string, patch: Partial<Pick<CkAddRow, "unit" | "tag" | "note">>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const addSearchedCustom = () => {
    const name = search.trim();
    if (!name) return;
    setRows((prev) => [
      {
        rowId: `cust_${Date.now()}`,
        name,
        category: "Pantry",
        unit: "pcs",
        qty: 1,
        qtyText: "1",
        price: 50,
        priceText: "50",
        days: 7,
        checked: true,
        tag: "Custom",
        note: "",
        recentOrder: -1,
      },
      ...prev,
    ]);
    setSearch("");
    ksToast(`Added "${name}" to list`);
  };

  // Drawer handle drag
  const onHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, input")) return;
    const startY = e.clientY;
    const startDrawerY = CK_ADD_SNAP_Y[snap];
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      if (Math.abs(dy) > 4) moved = true;
      setDragY(Math.min(560, Math.max(0, startDrawerY + dy)));
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const dy = ev.clientY - startY;
      const curY = startDrawerY + dy;
      const next = nextSnapFromDrag(startDrawerY, curY, dy, moved, snap);
      setDragY(null);
      setSnap(next);
      if (next !== "full" && scrollRef.current) scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const onDrawerWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const atTop = !scrollRef.current || scrollRef.current.scrollTop <= 1;
    const next = nextSnapFromWheel(e.deltaY, atTop, snap);
    if (next) setSnap(next);
  };

  const exactMatch = search.trim() && filtered.some((r) => r.name.toLowerCase() === search.trim().toLowerCase());

  return (
    <div
      data-ks="tab-screen"
      className="ks-root cookpool-canvas screen-enter fixed inset-0 z-[5] flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] md:static md:inset-auto md:z-auto md:h-[calc(100dvh-66px)] md:pt-0"
    >
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void onPhotoFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void onPhotoFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div className="relative flex-1 overflow-hidden">
        {/* Top Bar — Kitchen switcher header with rounded-square icon & Gallery pill */}
        <div
          className="relative z-10 flex items-center justify-between gap-2 px-4 pb-1.5 pt-2 transition-all duration-300"
          style={{
            opacity: Math.max(0, 1 - fullProg * 1.5),
            pointerEvents: fullProg > 0.45 ? "none" : "auto",
            transform: isFull ? "translateY(-8px)" : undefined,
          }}
        >
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="pressable flex min-w-0 items-center gap-2.5 text-left"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#8C6239] text-white shadow-sm">
              <MapPin className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h1 className="truncate font-ks-display text-base font-extrabold leading-tight text-[#2B2118] ks-dark:text-white">
                  {active?.name ?? "Kitchen"}
                </h1>
                <ChevronDown className="h-4 w-4 shrink-0 text-[#8C6239] ks-dark:text-[#C89F7B]" aria-hidden />
              </div>
              <p className="truncate text-[11px] font-medium text-slate-500 ks-dark:text-slate-400">
                {active ? ksPantrySubline(active, memberCount(active), itemCount) : " "}
              </p>
            </div>
          </button>

          <KsPressable
            onClick={() => galleryInputRef.current?.click()}
            aria-label="Choose photo from gallery"
            title="Choose from gallery"
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-stone-200/80 bg-white px-3 py-1.5 text-xs font-bold text-[#2B2118] shadow-sm ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
          >
            <ImagePlus className="h-3.5 w-3.5 text-[#8C6239] ks-dark:text-[#C89F7B]" aria-hidden />
            <span>Gallery</span>
          </KsPressable>
        </div>

        {/* Wide Camera Viewfinder */}
        <div
          className="relative z-10 px-2.5 pt-0.5 transition-all duration-300"
          style={{
            opacity: Math.max(0, 1 - fullProg * 1.4),
            transform: `scale(${1 - 0.06 * fullProg})`,
            pointerEvents: fullProg > 0.45 ? "none" : "auto",
          }}
        >
          <div
            className="cam-stage-box relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border-2 border-[#8C6239]/45 bg-[#1A1410] p-4 shadow-lg"
            style={{ height: `${camHeight}px` }}
          >
            {/* Live Camera Stream injected directly inside the viewfinder box */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={cn(
                "pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300",
                camStatus === "live" ? "opacity-100" : "opacity-0",
              )}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/40 via-black/10 to-black/50" />
            <div className={cn("pointer-events-none absolute inset-0 z-30 bg-white opacity-0", flashing && "shutter-flash")} />
            <div className="scan-line absolute inset-x-6 top-2 z-10 h-0.5 bg-gradient-to-r from-transparent via-[#C89F7B] to-transparent" />

            <div className="relative z-10 flex w-full items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/45 px-2.5 py-1 text-[10px] font-bold text-[#E6CCB2] backdrop-blur-sm">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    camStatus === "live" ? "animate-pulse bg-emerald-400" : "bg-amber-400",
                  )}
                />
                {reading
                  ? "Reading photo…"
                  : camStatus === "live"
                    ? "Camera Live"
                    : camStatus === "starting"
                      ? "Starting camera…"
                      : "Camera standby"}
              </span>
              <span className="rounded-lg bg-black/35 px-2 py-0.5 text-[10px] text-white/80 backdrop-blur-sm">
                {snap === "cam-max" ? "Expanded View" : "Drag drawer down for bigger cam"}
              </span>
            </div>

            {camStatus === "denied" ? (
              <div className="relative z-10 flex flex-col items-center gap-2 text-center">
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="pressable rounded-xl border border-[#C89F7B]/70 bg-black/60 px-4 py-2 text-xs font-bold text-white backdrop-blur-sm"
                >
                  Enable Live Camera
                </button>
                <p className="text-[10px] text-white/70">Or tap Capture / Gallery to pick a photo</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={openCamera}
                disabled={reading}
                className="detect-pulse relative z-10 cursor-pointer rounded-xl border border-[#C89F7B]/70 bg-black/45 px-5 py-2.5 text-center backdrop-blur-sm"
              >
                <p className="text-xs font-bold text-white">
                  {reading
                    ? "Scanning items with AI…"
                    : scanKind === "receipt"
                      ? "Scan Receipt · Auto-fill items & prices"
                      : "Scan Grocery Item · Auto-detect"}
                </p>
                <p className="mt-0.5 text-[10px] text-[#C89F7B]">Tap here or Capture below to snap</p>
              </button>
            )}

            <div className="relative z-10 flex w-full items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setScanKind("receipt")}
                className={cn(
                  "rounded-lg px-3 py-1 text-[10px] font-semibold transition",
                  scanKind === "receipt" ? "bg-[#8C6239] text-white" : "bg-white/10 text-white/80",
                )}
              >
                Receipt
              </button>
              <button
                type="button"
                onClick={() => setScanKind("item")}
                className={cn(
                  "rounded-lg px-3 py-1 text-[10px] font-semibold transition",
                  scanKind === "item" ? "bg-[#8C6239] text-white" : "bg-white/10 text-white/80",
                )}
              >
                Item
              </button>
            </div>
          </div>
        </div>

        {/* GPU-Animated 3-Snap Swipeable White Drawer */}
        <div
          onWheel={onDrawerWheel}
          style={{
            top: 0,
            transform: `translate3d(0, ${Math.round(currentY)}px, 0)`,
            borderTopLeftRadius: `${radius}px`,
            borderTopRightRadius: `${radius}px`,
            transition: dragY !== null ? "none" : undefined,
          }}
          className="add-drawer-sheet absolute inset-x-0 bottom-0 z-20 flex flex-col bg-white shadow-[0_-10px_35px_rgba(74,55,40,0.14)] ks-dark:bg-[#1C1612]"
        >
          <div
            onPointerDown={onHandlePointerDown}
            className="shrink-0 cursor-grab select-none touch-none px-5 pb-2 pt-2.5 active:cursor-grabbing"
          >
            <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-stone-200 ks-dark:bg-white/15" />

            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {isFull ? (
                  <KsPressable
                    onClick={() => setSnap("rest")}
                    aria-label="Collapse drawer"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-[#4A3728] ks-dark:bg-white/10 ks-dark:text-[#E6CCB2]"
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden />
                  </KsPressable>
                ) : null}
                <h2 className="truncate font-ks-display text-sm font-bold text-[#2B2118] ks-dark:text-white">Add Items</h2>
              </div>

              {checkedRows.length > 0 ? (
                <KsPressable
                  onClick={() => void commitChecked()}
                  disabled={busy}
                  className="shrink-0 rounded-xl bg-[#4A3728] px-3.5 py-1.5 text-xs font-bold tabular-nums text-white shadow-sm ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                >
                  {busy ? "Adding…" : `Add Selected (${checkedRows.length}) · ${formatINR(checkedTotal)}`}
                </KsPressable>
              ) : (
                <span className="text-[11px] font-medium text-slate-400">Tick items below</span>
              )}
            </div>

            <div className="mb-1.5 flex items-center gap-2 rounded-xl bg-stone-100 px-3.5 py-2 ks-dark:bg-white/10">
              <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search items"
                placeholder="Search items..."
                className="flex-1 bg-transparent text-xs font-medium text-[#2B2118] placeholder-slate-400 focus:outline-none ks-dark:text-white"
              />
              {search ? (
                <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="text-slate-400">
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-[1fr_64px_64px_34px] items-center gap-2 px-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span>Item · Unit</span>
              <span className="text-center">Qty</span>
              <span className="text-center">Price</span>
              <span className="text-center">✓</span>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="no-scrollbar flex-1 divide-y divide-stone-100 overflow-y-auto px-4 ks-dark:divide-white/5"
            style={{
              paddingBottom: snap === "rest" ? "360px" : snap === "cam-max" ? "600px" : "100px",
            }}
          >
            {filtered.map((c) => (
              <div
                key={c.rowId}
                className={cn(
                  "grid grid-cols-[1fr_64px_64px_34px] items-center gap-2 rounded-xl px-1.5 py-2.5 transition-colors",
                  c.checked && "bg-[#F5EDE4]/80 ks-dark:bg-[#9C6644]/15",
                )}
              >
                <button
                  type="button"
                  onClick={() => setEditingRowId(c.rowId)}
                  className="flex min-w-0 items-center gap-2.5 text-left"
                >
                  <KsItemIcon name={c.name} category={c.category} className="h-8 w-8 rounded-xl" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[#2B2118] ks-dark:text-white">{c.name}</p>
                    <p className="flex items-center gap-1 truncate text-[10px] font-semibold text-[#8C6239] ks-dark:text-[#C89F7B]">
                      <span>{c.unit}</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-70" aria-hidden />
                      {c.tag ? <span className="font-normal text-slate-400">· {c.tag}</span> : null}
                    </p>
                  </div>
                </button>

                <div className="flex items-center justify-center rounded-lg bg-stone-100 px-1.5 py-1.5 ks-dark:bg-white/10">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`${c.name} quantity`}
                    value={c.qtyText}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => updateField(c.rowId, "qty", e.target.value)}
                    onBlur={() => commitField(c.rowId, "qty")}
                    className="w-full bg-transparent text-center font-ks-display text-xs font-bold tabular-nums text-[#2B2118] focus:outline-none ks-dark:text-white"
                  />
                </div>

                <div className="flex items-center justify-center rounded-lg bg-stone-100 px-1.5 py-1.5 ks-dark:bg-white/10">
                  <span className="mr-0.5 text-[10px] text-slate-400">₹</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`${c.name} price`}
                    value={c.priceText}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => updateField(c.rowId, "price", e.target.value)}
                    onBlur={() => commitField(c.rowId, "price")}
                    className="w-full bg-transparent text-center font-ks-display text-xs font-bold tabular-nums text-[#2B2118] focus:outline-none ks-dark:text-white"
                  />
                </div>

                <KsPressable
                  onClick={() => toggleCheck(c.rowId)}
                  aria-label={`Mark ${c.name}`}
                  aria-pressed={c.checked}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg transition-all",
                    c.checked
                      ? "bg-[#8C6239] text-white shadow-sm"
                      : "bg-stone-100 text-slate-400 hover:text-[#8C6239] ks-dark:bg-white/10",
                  )}
                >
                  <Check className={cn("h-4 w-4", c.checked ? "stroke-[3]" : "opacity-40")} aria-hidden />
                </KsPressable>
              </div>
            ))}

            {search.trim() && !exactMatch ? (
              <div className="space-y-2.5 py-4 text-center">
                {filtered.length === 0 ? (
                  <p className="text-xs text-slate-400">No &ldquo;{search.trim()}&rdquo; in recent or catalogue</p>
                ) : null}
                <KsPressable
                  onClick={addSearchedCustom}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#4A3728] px-4 py-2.5 text-xs font-bold text-white shadow-sm ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  <span>Add &ldquo;{search.trim()}&rdquo;</span>
                </KsPressable>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Measurement & Details Modal */}
      <KsSheet open={editingRow !== null} onClose={() => setEditingRowId(null)} label="Measurement and details">
        {editingRow ? (
          <div className="space-y-4 px-5 pb-6 pt-1">
            <KsSheetHeader
              eyebrow="Measurement & Details"
              title={editingRow.name}
              onClose={() => setEditingRowId(null)}
            />

            <div>
              <span className="mb-2 block text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">
                Select Measurement Unit
              </span>
              <div className="grid grid-cols-4 gap-2">
                {CK_ADD_UNITS.map((u: CkAddUnit) => (
                  <KsPressable
                    key={u}
                    onClick={() => updateRowMeta(editingRow.rowId, { unit: u })}
                    className={cn(
                      "rounded-xl py-2.5 text-xs font-bold transition",
                      editingRow.unit === u
                        ? "bg-[#4A3728] text-white shadow-sm ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                        : "bg-stone-100 text-slate-700 ks-dark:bg-white/10 ks-dark:text-slate-200",
                    )}
                  >
                    {u}
                  </KsPressable>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">
                Tag (optional)
              </span>
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                {CK_QUICK_TAGS.map((tg) => (
                  <KsPressable
                    key={tg}
                    onClick={() => updateRowMeta(editingRow.rowId, { tag: editingRow.tag === tg ? "" : tg })}
                    className={cn(
                      "shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                      editingRow.tag === tg
                        ? "bg-[#8C6239] text-white"
                        : "bg-stone-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                    )}
                  >
                    {tg}
                  </KsPressable>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">
                Note (optional)
              </label>
              <input
                type="text"
                value={editingRow.note}
                onChange={(e) => updateRowMeta(editingRow.rowId, { note: e.target.value })}
                placeholder="e.g. For Sunday biryani..."
                className="w-full rounded-xl bg-stone-100 px-3.5 py-2.5 text-xs font-medium text-[#2B2118] focus:outline-none ks-dark:bg-white/10 ks-dark:text-white"
              />
            </div>

            <KsPressable
              onClick={() => setEditingRowId(null)}
              className="w-full rounded-xl bg-[#4A3728] py-3 text-sm font-bold text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
            >
              Done
            </KsPressable>
          </div>
        ) : null}
      </KsSheet>

      {/* Kitchen Switcher Sheet */}
      <KsSheet open={pickerOpen} onClose={() => setPickerOpen(false)} label="Switch kitchen">
        <div className="space-y-3 px-5 pb-6 pt-1">
          <KsSheetHeader eyebrow="Adding to" title="Switch Kitchen" onClose={() => setPickerOpen(false)} />
          <div className="space-y-2">
            {list.map((p) => {
              const key = pantryKey(p);
              const isSelected = key === activeKey;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => chooseKitchen(key)}
                  className={cn(
                    "pressable flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition",
                    isSelected
                      ? "border-[#8C6239] bg-[#F5EDE4]/70 ks-dark:border-[#C89F7B] ks-dark:bg-[#9C6644]/15"
                      : "border-stone-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-white/5",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                        isSelected
                          ? "bg-[#8C6239] text-white"
                          : "bg-stone-100 text-[#4A3728] ks-dark:bg-white/10 ks-dark:text-[#E6CCB2]",
                      )}
                    >
                      {p.kind === "personal" ? <Home className="h-5 w-5" aria-hidden /> : <Users className="h-5 w-5" aria-hidden />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-ks-display text-sm font-bold text-[#2B2118] ks-dark:text-white">{p.name}</p>
                      <p className="truncate text-[11px] text-slate-500 ks-dark:text-slate-400">
                        {ksPickerSubline(p, memberCount(p))}
                      </p>
                    </div>
                  </div>
                  {isSelected ? (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#8C6239] text-white">
                      <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </KsSheet>
    </div>
  );
}
