import { handleAiStatus, handleAiUses } from "./handlers/ai.js";
import { handleAiAskStep, handleAiCheckStep, handleAiRescue, handleAiTranscribe } from "./handlers/ai-stove.js";
import { handleAiRecipePhoto } from "./handlers/ai-recipe-photo.js";
import { handleReceiptScan } from "./handlers/receipt-scan.js";
import type { Env } from "./env.js";
import { routeNotFound } from "./http.js";
import type { MeHandler, MeRoute } from "./router.js";

// Cookpool AI (cookpool-ai AI-2, design §1, §2): the caller's own routes under
// /v1/kitchen/me/ai. AI-3…AI-6 add theirs here (receipt, recipe-photo,
// transcribe, ask-step, swaps, idea), each with its handler in its own file.
//
// The off switch (cookpool-on-spliteco SX-2, design §0): the cooking AI is
// paused. Unless the COOKING_AI var is exactly "on" — and no environment in
// wrangler.template.jsonc sets it — every route below answers 404
// route_not_found like any unknown path, before its handler runs: stove help
// (ask-step, check-step, rescue), recipe drafts from a photo, AI uses,
// transcription and the AI status read. The handlers and ./ai/ stay so the
// feature can come back by setting COOKING_AI to "on" (and storing an
// ANTHROPIC_API_KEY again). The odometer read was deleted outright (Tripeco).
//
// Receipt scanning came back in SX-7 on SplitEco's AI, not Cookpool's: its
// route is NOT switched (./handlers/receipt-scan.ts).
export function cookingAiOn(env: Pick<Env, "COOKING_AI">): boolean {
  return env.COOKING_AI === "on";
}

function switched(handler: MeHandler): MeHandler {
  return (ctx, request, params) =>
    cookingAiOn(ctx.env) ? handler(ctx, request, params) : Promise.resolve(routeNotFound(ctx.requestId, new URL(request.url).pathname));
}

const COOKING_AI_ROUTES: readonly MeRoute[] = [
  {
    name: "kitchen.me.ai",
    pattern: /^\/v1\/kitchen\/me\/ai$/,
    methods: { GET: handleAiStatus },
  },
  {
    name: "kitchen.me.ai.uses",
    pattern: /^\/v1\/kitchen\/me\/ai\/uses$/,
    methods: { POST: handleAiUses },
  },
  // Voice and help at the stove (AI-5).
  {
    name: "kitchen.me.ai.transcribe",
    pattern: /^\/v1\/kitchen\/me\/ai\/transcribe$/,
    methods: { POST: handleAiTranscribe },
  },
  {
    name: "kitchen.me.ai.ask-step",
    pattern: /^\/v1\/kitchen\/me\/ai\/ask-step$/,
    methods: { POST: handleAiAskStep },
  },
  {
    name: "kitchen.me.ai.check-step",
    pattern: /^\/v1\/kitchen\/me\/ai\/check-step$/,
    methods: { POST: handleAiCheckStep },
  },
  {
    name: "kitchen.me.ai.rescue",
    pattern: /^\/v1\/kitchen\/me\/ai\/rescue$/,
    methods: { POST: handleAiRescue },
  },
  {
    // Recipe from a photo (AI-4): photo only, by the owner's scope.
    name: "kitchen.me.ai.recipe-photo",
    pattern: /^\/v1\/kitchen\/me\/ai\/recipe-photo$/,
    methods: { POST: handleAiRecipePhoto },
  },
];

export const AI_ROUTES: readonly MeRoute[] = [
  ...COOKING_AI_ROUTES.map((route) => ({
    ...route,
    methods: Object.fromEntries(
      Object.entries(route.methods).map(([method, handler]) => [method, switched(handler as MeHandler)]),
    ) as MeRoute["methods"],
  })),
  // Scan a receipt (SX-7): read by SplitEco's /scan, so on whatever COOKING_AI says.
  {
    name: "kitchen.me.ai.receipt",
    pattern: /^\/v1\/kitchen\/me\/ai\/receipt$/,
    methods: { POST: handleReceiptScan },
  },
];
