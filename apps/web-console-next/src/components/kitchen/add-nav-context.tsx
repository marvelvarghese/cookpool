"use client";

import * as React from "react";

export interface AddNavState {
  mode: "add" | "capture";
  onAction: () => void;
}

interface AddNavContextValue {
  state: AddNavState | null;
  setAddNav: (next: AddNavState | null) => void;
}

const AddNavContext = React.createContext<AddNavContextValue>({
  state: null,
  setAddNav: () => {},
});

/** Shared bridge between /add's 3-snap drawer and the 5-slot bottom nav's center Add/Capture button (CK-2/CK-4). */
export function AddNavProvider({ children }: { children: React.ReactNode }) {
  const [state, setAddNav] = React.useState<AddNavState | null>(null);
  const value = React.useMemo(() => ({ state, setAddNav }), [state]);
  return <AddNavContext.Provider value={value}>{children}</AddNavContext.Provider>;
}

export function useAddNav() {
  return React.useContext(AddNavContext);
}
