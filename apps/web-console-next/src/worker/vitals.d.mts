// Types for vitals.mjs (cookpool-native NV-3). Structural, so neither the app
// nor its tests need the Workers types.

export interface VitalsDataset {
  writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void;
}

export type VitalName = "LCP" | "INP" | "CLS" | "FCP" | "TTFB" | "launch-painted" | "tab-switch";

export interface VitalPoint {
  name: VitalName;
  value: number;
  rating: "good" | "needs-improvement" | "poor" | "";
  route: string;
  launch: "cold" | "warm" | "";
  device: "ios" | "android" | "desktop" | "other";
  display: "installed" | "browser";
  net: "4g" | "3g" | "2g" | "slow-2g" | "unknown";
}

export declare const VITALS_PATH: "/api/v1/vitals";
export declare const MAX_BODY: number;
export declare const MAX_POINTS: number;
export declare const METRICS: Readonly<Record<VitalName, number>>;
export declare const RATINGS: readonly string[];
export declare const DEVICES: readonly string[];
export declare const DISPLAYS: readonly string[];
export declare const NETS: readonly string[];
export declare const LAUNCHES: readonly string[];
export declare function normalizeRoute(pathname: string): string;
export declare function parseVitals(text: string): VitalPoint[] | null;
export declare function handleVitals(request: Request, dataset: VitalsDataset | undefined): Promise<Response>;
