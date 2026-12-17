"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { KeyRound, Lock, User, ArrowRight } from "lucide-react";
import { SarbonLogo } from "@/components/brand/SarbonLogo";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

interface ActivateCardProps {
  portal: "student" | "teacher";
  loginHref: string;
}

export function ActivateCard({ portal, loginHref }: ActivateCardProps) {
  const t = useTranslations();
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const placeholderKey =
    portal === "student" ? "auth.studentIdPlaceholder" : "auth.teacherIdPlaceholder";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError(t("auth.passwordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("auth.passwordMismatch"));
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal,
          loginId: loginId.trim(),
          code: code.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.errorKey ? t(data.errorKey) : t("auth.invalidActivationCode"));
        setLoading(false);
        return;
      }
      router.push(data.redirectTo || `/${portal}`);
      router.refresh();
    } catch {
      setError(t("common.errorGeneric"));
      setLoading(false);
    }
  }

  return (
    <div data-student-surface="true" className="min-h-screen flex flex-col lg:flex-row bg-[#F5F4EF]">
      <aside className="lg:w-[44%] bg-[#0C3F30] text-white px-8 py-10 lg:px-14 lg:py-14 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <SarbonLogo variant="dark" showPlatformTitle={false} />
          <LanguageSelector variant="dark" />
        </div>
        <div className="my-10 lg:my-0 max-w-md">
          <h1 className="text-3xl font-bold tracking-tight text-white">
            {t("brand.title")}
          </h1>
          <p className="mt-2 text-base text-[#DCEAE0]">{t("brand.subtitle")}</p>
        </div>
        <p className="text-xs text-[#DCEAE0]/70">{t("brand.copyright")}</p>
      </aside>

      <main className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md sarbon-card p-8">
          <h2 className="text-2xl font-bold text-[#1F2A26] tracking-tight">
            {t("auth.activateTitle")}
          </h2>
          <p className="mt-1.5 text-sm text-[#5A625E] mb-6">{t("auth.activateDesc")}</p>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="loginId">{t("auth.loginIdLabel")}</Label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5A625E]" />
                <Input
                  id="loginId"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={t(placeholderKey)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="code">{t("auth.activationCodeLabel")}</Label>
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5A625E]" />
                <Input
                  id="code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="XXXXXXXXXX"
                  className="pl-10 font-mono uppercase"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="newPassword">{t("auth.newPasswordLabel")}</Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5A625E]" />
                <Input
                  id="newPassword"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="confirmPassword">{t("auth.confirmPasswordLabel")}</Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5A625E]" />
                <Input
                  id="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={loading}
              className="w-full mt-2"
            >
              {loading ? t("common.saving") : t("auth.activateButton")}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E4E2DA] text-center text-sm">
            <Link href={loginHref} className="font-semibold text-[#0C3F30] hover:underline">
              {t("auth.backToLogin")}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
