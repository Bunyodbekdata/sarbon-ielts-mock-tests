"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
}

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, kind: ToastKind = "info") => {
      const id = Math.random().toString(36).slice(2);
      setItems((prev) => [...prev, { id, message, kind }]);
      setTimeout(() => dismiss(id), 4500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              "pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg transition-all duration-150",
              item.kind === "success" &&
                "border-[#C6DEC9] bg-[#DCEAE0] text-[#0C3F30]",
              item.kind === "error" &&
                "border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]",
              item.kind === "info" &&
                "border-[#E4E2DA] bg-white text-[#1F2A26]"
            )}
          >
            {item.kind === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            {item.kind === "error" && (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            {item.kind === "info" && (
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#0C3F30]" />
            )}
            <span className="flex-1 font-medium">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
