"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ShieldCheck, Lock, User, ArrowRight } from "lucide-react";
import { SarbonLogo } from "@/components/brand/SarbonLogo";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

interface LoginCardProps {
  portal: "student" | "teacher" | "admin";
  activateHref?: string;
}

export function LoginCard({ portal, activateHref }: LoginCardProps) {
  const t = useTranslations();
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const titleKey =
    portal === "student"
      ? "auth.studentPortalTitle"
      : portal === "teacher"
        ? "auth.teacherPortalTitle"
        : "auth.adminPortalTitle";
  const descKey =
    portal === "student"
      ? "auth.studentPortalDesc"
      : portal === "teacher"
        ? "auth.teacherPortalDesc"
        : "auth.adminPortalDesc";
  const placeholderKey =
    portal === "student"
      ? "auth.studentIdPlaceholder"
      : portal === "teacher"
        ? "auth.teacherIdPlaceholder"
        : "auth.adminIdPlaceholder";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal,
          loginId: loginId.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.errorKey ? t(data.errorKey) : t("auth.invalidCredentials"));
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
      {/* Left Brand Panel */}
      <aside className="lg:w-[44%] bg-[radial-gradient(ellipse_at_78%_22%,_#155D45_0%,_#0C3F30_52%,_#062018_100%)] text-white px-5 py-6 lg:px-14 lg:py-14 flex flex-col justify-between relative overflow-hidden">
        {/* Subtle geometric emerald lattice overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.09]"
          style={{
            backgroundImage:
              "linear-gradient(30deg, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(150deg, rgba(255,255,255,0.22) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-8 h-64 w-64 rounded-full bg-[#38A169]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-8 h-56 w-56 rounded-full bg-[#C8A64B]/15 blur-3xl"
        />

        <div className="relative flex items-center justify-between gap-3">
          <SarbonLogo variant="dark" showPlatformTitle={false} />
          <LanguageSelector variant="dark" />
        </div>

        <div className="relative mt-5 lg:my-0 max-w-md">
          {portal !== "student" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-medium text-[#E5C873] mb-3 lg:mb-5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              {portal === "teacher"
                ? t("auth.teacherPortalTitle")
                : t("auth.adminPortalTitle")}
            </span>
          )}
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
            {t("brand.title")}
          </h1>
          <p className="mt-1.5 lg:mt-2 text-sm lg:text-base text-[#DCEAE0] font-medium">
            {t("brand.subtitle")}
          </p>
          <div className="mt-8 hidden lg:grid grid-cols-2 gap-3 text-xs text-[#DCEAE0]/90">
            <div className="rounded-xl bg-white/[0.06] border border-white/12 p-3.5 backdrop-blur-sm">
              <div className="text-[#E5C873] font-semibold">
                {t("auth.featureTile1Title")}
              </div>
              <div className="mt-1 text-white/80">
                {t("auth.featureTile1Desc")}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.06] border border-white/12 p-3.5 backdrop-blur-sm">
              <div className="text-[#E5C873] font-semibold">
                {t("auth.featureTile2Title")}
              </div>
              <div className="mt-1 text-white/80">
                {t("auth.featureTile2Desc")}
              </div>
            </div>
          </div>
        </div>

        <p className="relative hidden lg:block text-xs text-[#DCEAE0]/70">
          {t("brand.copyright")}
        </p>
      </aside>

      {/* Right Form Area */}
      <main className="flex-1 flex flex-col items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md sarbon-card p-6 sm:p-8">
          <div className="mb-5 sm:mb-6">
            <h2 className="text-xl sm:text-2xl font-bold text-[#1F2A26] tracking-tight">
              {t(titleKey)}
            </h2>
            <p className="mt-1.5 text-sm text-[#5A625E]">{t(descKey)}</p>
          </div>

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
                  name="loginId"
                  autoComplete="username"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={t(placeholderKey)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="password">{t("auth.passwordLabel")}</Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5A625E]" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("auth.passwordPlaceholder")}
                  className="pl-10"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant={portal === "student" ? "primary" : "gold"}
              size="lg"
              disabled={loading}
              className="w-full mt-2"
            >
              {loading ? t("auth.signingIn") : t("auth.signInButton")}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          {activateHref && (
            <div className="mt-6 pt-5 border-t border-[#E4E2DA] text-center text-sm text-[#5A625E]">
              <span>{t("auth.activatePrompt")}</span>
              <Link
                href={activateHref}
                className="block mt-1 font-semibold text-[#0C3F30] hover:underline"
              >
                {t("auth.activateLink")}
              </Link>
            </div>
          )}
        </div>
        <p className="lg:hidden mt-5 text-center text-xs text-[#5A625E]">
          {t("brand.copyright")}
        </p>
      </main>
    </div>
  );
}
