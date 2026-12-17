"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Shield, ArrowRight } from "lucide-react";
import { SarbonLogo } from "@/components/brand/SarbonLogo";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export default function AccessGatePage() {
  const t = useTranslations();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.errorKey ? t(data.errorKey) : t("accessGate.invalidCode"));
        setLoading(false);
        return;
      }
      router.push(data.redirectTo || "/student");
      router.refresh();
    } catch {
      setError(t("common.errorGeneric"));
      setLoading(false);
    }
  }

  return (
    <div data-student-surface="true" className="min-h-screen flex flex-col bg-[#F5F4EF]">
      <header className="bg-[#0C3F30] text-white px-6 py-4 flex items-center justify-between">
        <SarbonLogo variant="dark" />
        <LanguageSelector variant="dark" />
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md sarbon-card p-8">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#DCEAE0] text-[#0C3F30] mb-4">
            <Shield className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-[#1F2A26]">{t("accessGate.title")}</h1>
          <p className="mt-1.5 text-sm text-[#5A625E] mb-6">
            {t("accessGate.description")}
          </p>

          {error && (
            <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="access-code">{t("accessGate.codeLabel")}</Label>
              <Input
                id="access-code"
                type="password"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
              {t("accessGate.submit")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
