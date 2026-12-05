"use client";

import * as React from "react";
import { Camera, ImagePlus, Plus, X } from "lucide-react";
import type { Pantry } from "@saas/contracts/kitchen";
import { formatINR, KsSegmented, KsSheet, KsSheetHeader, ksToast } from "@/components/ks";
import { pantryName } from "@/components/kitchen/kitchen-staples";
import { useReadReceipt } from "@/components/kitchen/receipt-data";
import { shrinkReceiptPhoto } from "@/components/kitchen/receipt-photo";
import { configureDraft, draftOfReceiptLine, type KsAddDraft } from "./catalogue";
import { useKsAddDrafts, useKsKitchenPeople } from "./data";

export type KsScanMode = "receipt" | "multi";

export interface KsScanSheetProps {
  open: boolean;
  onClose: () => void;
  /** The kitchen being stocked; null is your own pantry. */
  kitchen: Pantry | null;
  /** The tab it opens on (default Receipt OCR). */
  initialMode?: KsScanMode;
  onAdded?: (count: number) => void;
}

const MODES = [
  { id: "receipt" as const, label: "Receipt OCR" },
  { id: "multi" as const, label: "Multi-Photo" },
];

/**
 * Scan a receipt or several photos into a queue, then stock them (prototype
 * openScanReceiptOrPhotoModal, inventory §3.6). Each photo is read by the
 * existing receipt scan (POST /v1/kitchen/me/ai/receipt → SplitEco /scan).
 */
export function KsScanSheet({ open, onClose, kitchen, initialMode = "receipt", onAdded }: KsScanSheetProps) {
  const name = kitchen ? pantryName(kitchen) : "Mine";
  const [mode, setMode] = React.useState<KsScanMode>(initialMode);
  const [queue, setQueue] = React.useState<KsAddDraft[]>([]);
  const [reading, setReading] = React.useState(false);
  const [photos, setPhotos] = React.useState(0);
  const [total, setTotal] = React.useState<number | null>(null);
  const [manual, setManual] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const cameraRef = React.useRef<HTMLInputElement>(null);
  const pickRef = React.useRef<HTMLInputElement>(null);
  const readReceipt = useReadReceipt();
  const { meId } = useKsKitchenPeople(kitchen);
  const add = useKsAddDrafts(kitchen, "pantry");

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setQueue([]);
      setPhotos(0);
      setTotal(null);
      setManual("");
    }
  }, [open, initialMode]);

  const switchMode = (m: KsScanMode) => {
    if (m === mode) return;
    setMode(m);
    setQueue([]);
    setPhotos(0);
    setTotal(null);
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    try {
      const shrunk = await shrinkReceiptPhoto(file);
      const r = await readReceipt(shrunk.base64);
      if (!r.ok) {
        ksToast(`Couldn't read that photo: ${r.error.message}`);
        return;
      }
      const drafts = r.data.lines.map((l) => draftOfReceiptLine(l, meId)).filter((d): d is KsAddDraft => d !== null);
      if (drafts.length === 0) ksToast("No items found in that photo");
      setPhotos((n) => n + 1);
      if (mode === "receipt") {
        setQueue(drafts);
        setTotal(r.data.total ?? r.data.sumMinor / 100);
      } else setQueue((q) => [...q, ...drafts]);
    } catch {
      ksToast("Couldn't read that photo");
    } finally {
      setReading(false);
    }
  };

  const addManual = () => {
    const t = manual.trim();
    if (!t) return;
    setQueue((q) => [...q, { ...configureDraft(t, meId), price: 0 }]);
    setManual("");
  };

  const commit = async () => {
    if (queue.length === 0 || busy) return;
    setBusy(true);
    const r = await add(queue);
    setBusy(false);
    if (r.added === 0) {
      ksToast("Couldn't add the scanned items");
      return;
    }
    ksToast(r.failed.length ? `Added ${r.added} of ${queue.length} scanned items` : `Added ${r.added} scanned items to pantry`);
    onAdded?.(r.added);
    onClose();
  };

  const fileInputs = (
    <>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={pickRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
    </>
  );
  const photoButtons = (
    <div className="flex flex-wrap justify-center gap-1.5">
      <button type="button" disabled={reading} onClick={() => cameraRef.current?.click()} className="pressable inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50">
        <Camera className="h-3.5 w-3.5" aria-hidden /> {mode === "receipt" ? "Take photo" : "Snap item"}
      </button>
      <button type="button" disabled={reading} onClick={() => pickRef.current?.click()} className="pressable inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50">
        <ImagePlus className="h-3.5 w-3.5" aria-hidden /> Choose photo
      </button>
    </div>
  );

  return (
    <KsSheet open={open} onClose={onClose} label={mode === "receipt" ? "Scan Grocery Receipt" : "Multi-Photo Capture"}>
      <div className="flex h-[500px] flex-col px-5 pb-6 pt-1">
        <div className="mb-3 shrink-0">
          <KsSheetHeader eyebrow={`Adding to ${name}`} title={mode === "receipt" ? "Scan Grocery Receipt" : "Multi-Photo Capture"} onClose={onClose} />
        </div>
        <KsSegmented options={MODES} value={mode} onChange={switchMode} label="Scan mode" className="mb-3 shrink-0 grid-cols-2" />

        <div className="relative mb-3 flex h-36 shrink-0 flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-[#0D131A] p-4 text-center">
          <div className="scan-line absolute inset-x-6 top-2 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent" />
          {fileInputs}
          {reading ? (
            <p className="text-xs font-bold text-emerald-400">Reading photo…</p>
          ) : mode === "receipt" ? (
            photos > 0 ? (
              <>
                <p className="text-xs font-bold text-emerald-400">Receipt Detected · {queue.length} Items</p>
                <p className="mb-2 mt-1 text-[11px] text-slate-400">
                  Total {formatINR(total ?? queue.reduce((s, d) => s + d.price, 0))} · Ready to add to {name}
                </p>
                {photoButtons}
              </>
            ) : (
              <>
                <p className="mb-2 text-xs font-bold text-white">Take or choose a photo of your receipt</p>
                {photoButtons}
              </>
            )
          ) : (
            <>
              <p className="mb-2 text-xs font-bold text-white">Tap to snap multiple items ({photos} captured)</p>
              {photoButtons}
              <div className="mt-2 flex w-full max-w-[260px] items-center gap-1.5">
                <input
                  type="text"
                  value={manual}
                  onChange={(e) => setManual(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addManual()}
                  placeholder="Or type an item"
                  aria-label="Add an item by name"
                  className="min-w-0 flex-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-400 focus:outline-none"
                />
                <button type="button" onClick={addManual} aria-label="Add item" className="pressable rounded-lg bg-white/15 p-1.5 text-white">
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            </>
          )}
        </div>

        <div className="no-scrollbar mb-3 flex-1 space-y-1.5 overflow-y-auto">
          {queue.map((item, i) => (
            <div key={`${item.name}-${i}`} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs ks-dark:bg-white/5">
              <span className="min-w-0 truncate font-semibold text-slate-900 ks-dark:text-white">
                {item.name} · {item.qty} {item.unit}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="font-bold tabular-nums text-emerald-600">{formatINR(item.price)}</span>
                <button type="button" aria-label={`Remove ${item.name}`} onClick={() => setQueue((q) => q.filter((_, j) => j !== i))} className="pressable text-slate-400">
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            </div>
          ))}
          {queue.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              {mode === "receipt" ? "Scan a receipt above to see its items" : "Snap items above to build a multi-item batch"}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => void commit()}
          disabled={queue.length === 0 || busy}
          className="pressable w-full shrink-0 rounded-xl bg-[#0F172A] py-3.5 text-sm font-bold text-white disabled:opacity-45 ks-dark:bg-emerald-500 ks-dark:text-slate-950"
        >
          Add {queue.length} Items to {name}
        </button>
      </div>
    </KsSheet>
  );
}
