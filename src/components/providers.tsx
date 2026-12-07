"use client";

import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { StoreProvider } from "@/store/store";
import { FocusProvider } from "@/components/focus/focus-provider";
import { QuickCreateProvider } from "@/components/layout/quick-create";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <StoreProvider>
        <FocusProvider>
          <QuickCreateProvider>{children}</QuickCreateProvider>
        </FocusProvider>
      </StoreProvider>
    </ToastProvider>
  );
}
