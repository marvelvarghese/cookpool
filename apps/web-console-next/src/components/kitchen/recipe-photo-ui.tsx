"use client";

import * as React from "react";
import type { AiRecipeCheck, AiRecipeDraft } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CV_PAGE_BODY, CanvasBackButton, CanvasHead, CanvasMenuRow, CanvasPage, CanvasRowsCard, CanvasStepNumber, cvBarButton, cvRowButton } from "../canvas/kit";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { useBack } from "./back-ui";
import { AI_EDGE, AiChip } from "./receipt-scan-ui";
import { shrinkReceiptPhoto } from "./receipt-photo";
import { errorsFromDetails, noErrors, type RecipeFormErrors } from "./recipe-form";
import { RecipeFormScreen } from "./recipe-form-ui";
import { recipeHref } from "./recipes";
import { useSaveRecipe } from "./recipes-data";
import { useKitchenRouter } from "./transition-ui";
import { useReadRecipePhoto, useRecipePhotoShows } from "./recipe-photo-data";
import {
  PHOTO_UNUSABLE,
  RECIPE_PHOTO_HREF,
  RECIPE_PHOTO_LONG_SIDE,
  formFromDraft,
  photoCard,
  photoRequested,
  photoSavePlan,
  readingText,
  recipePhotoError,
  type DraftForm,
  type RecipePhotoError,
} from "./recipe-photo";

/**
 * Recipe from a photo (cookpool-ai AI-9, design §4, the canvas's AiImport),
 * in the new frame when AI is available, the server reads recipe photos and
 * this device's switch is on. It lives on New recipe (`/recipes/new`;
 * `?photo=1`, My recipes' "📷 From a photo", opens it at once): Pick → Reading
 * → the result (the card, Steps · Ingredients) → Open in editor (RC-5's form,
 * prefilled, each check marked) or Save recipe (the draft, to the create
 * route; then the new recipe). Nothing is saved before a tap, and the photo
 * is never stored.
 */

/** The Cook tab's entry (a canvas menu row, CV-17): a link to New recipe's photo step; nothing unless it shows. */
export function RecipePhotoEntry() {
  const { shows } = useRecipePhotoShows();
  if (!shows) return null;
  return (
    <CanvasMenuRow href={RECIPE_PHOTO_HREF} label="From a photo" value={<AiChip />} icon={<span aria-hidden>📷</span>} />
  );
}

/**
 * New recipe, with the photo step when it shows: the form (with "From a
 * photo" on top), or the flow. Once the flow has started it stays even when
 * the read says AI is off, so the refusal is read.
 */
export function NewRecipe() {
  const { shows, loading } = useRecipePhotoShows();
  const [photo, setPhoto] = React.useState(false);
  // `?photo=1` (My recipes' entry), read once the page is on screen: a client navigation commits the address after the first render.
  React.useEffect(() => {
    if (photoRequested(window.location.search)) setPhoto(true);
  }, []);
  const [fromForm, setFromForm] = React.useState(false);
  const [held, setHeld] = React.useState(false);
  React.useEffect(() => {
    if (photo && shows) setHeld(true);
  }, [photo, shows]);
  const back = useBack();

  if (photo && loading && !held) return <Skeleton className="-mx-4 -mt-3 h-40 rounded-none rounded-b-[32px] sm:-mx-6" aria-hidden />;
  if (photo && (shows || held)) {
    return (
      <RecipePhotoFlow
        onBack={() => {
          if (fromForm) setPhoto(false);
          else back();
        }}
        onTypeIt={() => {
          setHeld(false);
          setPhoto(false);
        }}
      />
    );
  }
  const top = shows ? (
    <CanvasRowsCard>
      <CanvasMenuRow
        accent
        label="From a photo"
        value={<AiChip />}
        icon={<span aria-hidden>📷</span>}
        onClick={() => {
          setFromForm(true);
          setPhoto(true);
        }}
      />
    </CanvasRowsCard>
  ) : null;
  return <RecipeFormScreen recipe={null} top={top} />;
}

type Phase = "pick" | "reading" | "result" | "problem" | "editor";
type Read = { draft: AiRecipeDraft; checks: AiRecipeCheck[]; start: DraftForm };

function Header({ onBack, meta }: { onBack: () => void; meta: string }) {
  return <CanvasHead back={<CanvasBackButton onBack={onBack} />} trailing={<AiChip />} tile={<span aria-hidden className="text-[40px]">📖</span>} eyebrow="New recipe" title="Recipe from a photo" meta={meta} />;
}

const SHIMMER = `
@keyframes cookpool-photo-shimmer{0%{background-position:-200px 0}100%{background-position:200px 0}}
.cookpool-photo-sk{background:linear-gradient(90deg,hsl(var(--muted)) 0,hsl(var(--background)) 40px,hsl(var(--muted)) 80px);background-size:400px 100%;animation:cookpool-photo-shimmer 1.2s linear infinite}
@media (prefers-reduced-motion: reduce){.cookpool-photo-sk{animation:none}}`;

function Thumb({ url, className }: { url: string | null; className?: string }) {
  return url ? (
    <img src={url} alt="" className={cn("shrink-0 rounded-[14px] object-cover", className)} />
  ) : (
    <span aria-hidden className={cn("block shrink-0 rounded-[14px] bg-[repeating-linear-gradient(hsl(var(--cp-soon-tint))_0_9px,hsl(var(--border))_9px_10px)]", className)} />
  );
}

export function RecipePhotoFlow({ onBack, onTypeIt }: { onBack: () => void; onTypeIt: () => void }) {
  const read = useReadRecipePhoto();
  const save = useSaveRecipe();
  const router = useKitchenRouter();
  const [phase, setPhase] = React.useState<Phase>("pick");
  const [photoUrl, setPhotoUrl] = React.useState<string | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [error, setError] = React.useState<RecipePhotoError | null>(null);
  const [result, setResult] = React.useState<Read | null>(null);
  const [tab, setTab] = React.useState<"steps" | "lines">("steps");
  const [editor, setEditor] = React.useState<{ n: number; errors: RecipeFormErrors | null; focus: string | null }>({ n: 0, errors: null, focus: null });
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [elapsed, setElapsed] = React.useState(0);
  const abort = React.useRef<AbortController | null>(null);
  const urlRef = React.useRef<string | null>(null);
  const seq = React.useRef(0);

  const setPhoto = React.useCallback((url: string | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = url;
    setPhotoUrl(url);
  }, []);
  React.useEffect(
    () => () => {
      abort.current?.abort();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );
  React.useEffect(() => {
    if (phase !== "reading") return;
    const t0 = Date.now();
    setElapsed(0);
    const t = window.setInterval(() => setElapsed(Date.now() - t0), 500);
    return () => window.clearInterval(t);
  }, [phase]);

  const take = (file: File) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setProblem(null);
    setError(null);
    setResult(null);
    setSaveError(null);
    setPhoto(null);
    setPhase("reading");
    void (async () => {
      let image: string;
      try {
        const shrunk = await shrinkReceiptPhoto(file, RECIPE_PHOTO_LONG_SIDE);
        if (controller.signal.aborted) return;
        setPhoto(URL.createObjectURL(shrunk.blob));
        image = shrunk.base64;
      } catch {
        if (controller.signal.aborted) return;
        setProblem(PHOTO_UNUSABLE);
        setPhase("pick");
        return;
      }
      const r = await read(image, controller.signal);
      if (controller.signal.aborted) return;
      if (!r.ok) {
        setError(recipePhotoError(r.error, r.status));
        setPhase("problem");
        return;
      }
      const start = formFromDraft(r.data.draft, r.data.checks, () => `ai_${(seq.current += 1)}`);
      setResult({ draft: r.data.draft, checks: r.data.checks, start });
      setTab("steps");
      setPhase("result");
    })();
  };

  const cancel = () => {
    abort.current?.abort();
    setPhoto(null);
    setPhase("pick");
  };

  const openEditor = (errors: RecipeFormErrors | null = null, focus: string | null = null) => {
    setEditor((e) => ({ n: e.n + 1, errors, focus }));
    setPhase("editor");
  };

  const saveRecipe = async () => {
    if (!result) return;
    const plan = photoSavePlan(result.draft, result.start.form);
    if (plan.kind === "editor") {
      openEditor(plan.errors);
      return;
    }
    setSaving(true);
    setSaveError(null);
    const r = await save({ recipeId: null, body: plan.body });
    setSaving(false);
    if (r.ok) {
      router.replace(recipeHref(r.data.recipe.id));
      return;
    }
    if (r.error.reason === "offline") return;
    if (r.status === 422) {
      const sent = { lineKeys: result.start.lineKeys, stepIndexes: result.draft.steps.map((_, i) => i), toolIndexes: result.draft.tools.map((_, i) => i) };
      openEditor(errorsFromDetails(r.error.details, sent, r.error.message));
      return;
    }
    setSaveError(r.error.message || "Couldn't save · try again");
  };

  if (phase === "editor" && result) {
    return (
      <RecipeFormScreen
        key={editor.n}
        recipe={null}
        start={{
          form: result.start.form,
          marks: result.start.marks,
          errors: editor.errors ?? (saveError ? { ...noErrors(), other: saveError } : null),
          kind: result.draft.kind,
          focus: editor.focus,
          onBack: () => setPhase("result"),
        }}
      />
    );
  }

  const toPick = () => {
    abort.current?.abort();
    setPhoto(null);
    setPhase("pick");
  };
  const headerBack = phase === "pick" ? onBack : phase === "reading" ? cancel : toPick;

  const meta = phase === "reading" ? "Reading the page…" : phase === "result" ? "Check it, then save" : "One recipe per photo";
  return (
    <CanvasPage label="Recipe from a photo">
      <style>{SHIMMER}</style>
      <Header onBack={headerBack} meta={meta} />
      <div data-cv="recipe-photo" className={CV_PAGE_BODY}>
      {phase === "pick" ? <Pick problem={problem} onPhoto={take} /> : null}
      {phase === "reading" ? (
        <div className="flex flex-col gap-2.5" aria-busy="true">
          <div className={cn("flex gap-3 rounded-[24px] bg-card p-3.5", AI_EDGE)}>
            <Thumb url={photoUrl} className="h-[84px] w-16" />
            <span className="flex flex-1 flex-col justify-center gap-2">
              <span className="text-[15px] font-extrabold">Reading the page…</span>
              <span role="status" className="text-[12px] font-semibold text-cp-accent-text">
                {readingText(elapsed)}
              </span>
            </span>
          </div>
          <span className="cookpool-photo-sk block h-16 rounded-[22px]" aria-hidden />
          <span className="cookpool-photo-sk block h-16 rounded-[22px]" aria-hidden />
          <span className="cookpool-photo-sk block h-16 rounded-[22px]" aria-hidden />
          <button type="button" className={cn(cvRowButton(false), "self-center bg-card")} onClick={cancel}>
            Cancel
          </button>
        </div>
      ) : null}
      {phase === "problem" && error ? (
        <div className="flex flex-col gap-3">
          <Thumb url={photoUrl} className="h-[120px] w-[92px] opacity-60" />
          <p role="alert" className="rounded-[22px] bg-cp-soon-tint px-4 py-3 text-[15px] font-bold text-cp-soon">
            {error.title}
          </p>
          <div className={cn("grid gap-2.5", error.kind === "failed" ? "grid-cols-[1fr_2fr]" : "grid-cols-1")}>
            <button type="button" className={cvBarButton(false)} onClick={onTypeIt}>
              Type it in
            </button>
            {error.kind === "failed" ? (
              <button type="button" className={cvBarButton(true)} onClick={toPick}>
                Try another photo
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {phase === "result" && result ? (
        <Result
          read={result}
          photoUrl={photoUrl}
          tab={tab}
          onTab={setTab}
          saving={saving}
          saveError={saveError}
          onEdit={(focus) => openEditor(null, focus)}
          onSave={() => void saveRecipe()}
        />
      ) : null}
      </div>
    </CanvasPage>
  );
}

function Pick({ problem, onPhoto }: { problem: string | null; onPhoto: (file: File) => void }) {
  const camera = React.useRef<HTMLInputElement>(null);
  const photos = React.useRef<HTMLInputElement>(null);
  const [over, setOver] = React.useState(false);
  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onPhoto(file);
  };
  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={() => photos.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
          if (file) onPhoto(file);
        }}
        className={cn(
          "cv-press flex h-[300px] flex-col items-center justify-center gap-2.5 rounded-[24px] border-2 border-dashed bg-card p-5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          over ? "border-primary bg-cp-accent-tint" : "border-cp-line",
        )}
      >
        <span aria-hidden className="text-[44px]">📖</span>
        <span className="text-[18px] font-extrabold">A cookbook page, a handwritten card, a screenshot</span>
        <span className="text-[13px] font-semibold text-muted-foreground">One recipe per photo</span>
      </button>
      {problem ? (
        <p role="alert" className="rounded-[22px] bg-cp-soon-tint px-4 py-3 text-center text-[13px] font-bold text-cp-soon">
          {problem}
        </p>
      ) : null}
      <div className="grid grid-cols-[1fr_2fr] gap-2.5">
        <button type="button" onClick={() => photos.current?.click()} className={cvBarButton(false)}>
          From photos
        </button>
        <button type="button" onClick={() => camera.current?.click()} className={cvBarButton(true)}>
          <span aria-hidden>📷</span> Take a photo
        </button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={take} />
      <input ref={photos} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={take} />
    </div>
  );
}

function Result({
  read,
  photoUrl,
  tab,
  onTab,
  saving,
  saveError,
  onEdit,
  onSave,
}: {
  read: Read;
  photoUrl: string | null;
  tab: "steps" | "lines";
  onTab: (t: "steps" | "lines") => void;
  saving: boolean;
  saveError: string | null;
  onEdit: (focus: string | null) => void;
  onSave: () => void;
}) {
  const card = photoCard(read.draft, read.checks, read.start);
  const tabs = [
    { key: "steps" as const, label: card.stepsTab },
    { key: "lines" as const, label: card.linesTab },
  ];
  return (
    <>
      <div className={cn("flex items-center gap-3 rounded-[24px] bg-card p-3.5", AI_EDGE)}>
        <Thumb url={photoUrl} className="h-[68px] w-[52px]" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[18px] font-extrabold">{card.title}</span>
          <span className="cv-num text-[13px] font-semibold text-muted-foreground">{card.meta}</span>
          {card.general.map((g) => (
            <span key={g} className="text-[12px] font-bold text-cp-soon">
              ⚠ {g}
            </span>
          ))}
        </span>
      </div>
      <div role="tablist" className="grid h-11 grid-cols-2 gap-1 rounded-[22px] bg-cp-line p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => onTab(t.key)}
            className={cn("cv-press rounded-[18px] text-[14px] font-extrabold", tab === t.key ? "bg-card text-foreground" : "text-muted-foreground")}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "steps" ? (
        <ol aria-label="Steps" className="flex flex-col gap-2.5 rounded-[24px] bg-card px-4 py-3.5">
          {card.steps.map((s, i) => (
            <li key={s.n} className={cn("flex gap-2.5", s.check && "-mx-2 rounded-[18px] bg-cp-soon-tint px-2 py-1.5")}>
              <CanvasStepNumber n={s.n} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[14px] font-semibold">{s.text}</span>
                {s.meta ? <span className="text-[12px] font-semibold text-muted-foreground">{s.meta}</span> : null}
                {s.check ? (
                  <span className="text-[12px] font-bold text-cp-soon">
                    ⚠ {s.check} ·{" "}
                    <button type="button" className="min-h-6 underline" onClick={() => onEdit(`${read.start.stepIds[i]}-step`)}>
                      Change
                    </button>
                  </span>
                ) : null}
              </span>
            </li>
          ))}
          {card.steps.length === 0 ? <li className="text-[13px] font-semibold text-muted-foreground">No steps on the page</li> : null}
        </ol>
      ) : (
        <ul aria-label="Ingredients" className="rounded-[24px] bg-card px-3.5 py-1">
          {card.lines.map((l, i) => (
            <li key={l.key} className={cn("flex items-center gap-3 py-2.5", i > 0 && "shadow-[inset_0_1px_0_hsl(var(--cp-line))]")}>
              <FoodIcon name={foodIconFor(l.name)} tile={42} size={26} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-bold">{l.name}</span>
                {l.check ? (
                  <span className="text-[12px] font-bold text-cp-soon">
                    ⚠ {l.check} ·{" "}
                    <button type="button" className="min-h-6 underline" onClick={() => onEdit(`${l.key}-name`)}>
                      Change
                    </button>
                  </span>
                ) : null}
              </span>
              <span className="cv-num shrink-0 text-[14px] font-extrabold">{l.amount}</span>
            </li>
          ))}
        </ul>
      )}
      <div data-toast-above="" data-cv="foot-bar" className="sticky bottom-[var(--cp-bottom-bar,0px)] z-30 -mx-5 mt-auto flex flex-col gap-2 bg-background px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3">
        <p className={cn("text-center text-[12px] font-semibold", read.checks.length > 0 ? "text-cp-soon" : "text-muted-foreground")}>{card.footer}</p>
        {saveError ? (
          <p role="alert" className="text-center text-[13px] font-bold text-cp-expired">
            {saveError}
          </p>
        ) : null}
        <div className="grid grid-cols-[1fr_2fr] gap-2.5">
          <button type="button" className={cvBarButton(false)} onClick={() => onEdit(null)}>
            Open in editor
          </button>
          <Button type="button" className={cvBarButton(true)} loading={saving} onClick={onSave}>
            Save recipe
          </Button>
        </div>
      </div>
    </>
  );
}
