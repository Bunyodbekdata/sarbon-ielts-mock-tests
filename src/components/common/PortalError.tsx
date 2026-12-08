"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function PortalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("common");
  return (
    <Card className="max-w-lg mx-auto my-12">
      <CardContent className="p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FEE2E2] text-[#991B1B]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-[#1F2A26] mb-4">
          {t("errorGeneric")}
        </p>
        <Button variant="primary" onClick={reset}>
          {t("retry")}
        </Button>
      </CardContent>
    </Card>
  );
}
