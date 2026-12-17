"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ShieldCheck,
  Lock,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  Sparkles,
  Laptop,
  Award,
  Palette,
} from "lucide-react";
import { SarbonLogo } from "@/components/brand/SarbonLogo";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { DarkModeToggle } from "@/components/student/ThemePicker";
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
  const [showPassword, setShowPassword] = useState(false);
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
    <div
      data-student-surface="true"
      className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-ink)] transition-colors duration-150"
    >
      {/* Clean Top Bar */}
      <header className="w-full border-b-2 border-[var(--border-subtle)] bg-[var(--bg-card)]/90 backdrop-blur-sm">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <SarbonLogo variant="light" showPlatformTitle={false} />
          <div className="flex items-center gap-2">
            <DarkModeToggle variant="light" />
            <LanguageSelector variant="light" />
          </div>
        </div>
      </header>

      {/* Main Centered 2-Card Tactile Grid */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Brand Sanctuary Card */}
          <aside className="lg:col-span-6 rounded-3xl border-2 border-[var(--brand-primary-lip)] border-b-[5px] bg-[var(--brand-topbar)] text-[var(--brand-topbar-text)] p-6 sm:p-8 lg:p-10 flex flex-col justify-between relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 right-0 h-56 w-56 rounded-full bg-[var(--brand-cta)]/15 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-0 h-52 w-52 rounded-full bg-white/10 blur-3xl"
            />

            <div className="relative space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-bold text-[var(--brand-cta)]">
                {portal === "student" ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    {t("auth.eyeComfortSanctuary")}
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    {portal === "teacher"
                      ? t("auth.teacherPortalTitle")
                      : t("auth.adminPortalTitle")}
                  </>
                )}
              </span>

              <div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[var(--brand-topbar-text)] leading-tight">
                  {t("brand.title")}
                </h1>
                <p className="mt-2 text-sm sm:text-base text-[var(--brand-topbar-sub)] font-medium">
                  {t("brand.subtitle")}
                </p>
              </div>

              <div className="pt-3 hidden sm:grid grid-cols-1 gap-3 text-xs">
                <div className="flex items-start gap-3 rounded-2xl bg-white/[0.07] border border-white/12 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-cta)]/20 text-[var(--brand-cta)]">
                    <Laptop className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-bold text-[var(--brand-topbar-text)]">
                      {t("auth.featureTile1Title")}
                    </div>
                    <div className="mt-0.5 text-[var(--brand-topbar-sub)]">
                      {t("auth.featureTile1Desc")}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl bg-white/[0.07] border border-white/12 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-cta)]/20 text-[var(--brand-cta)]">
                    <Award className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-bold text-[var(--brand-topbar-text)]">
                      {t("auth.featureTile2Title")}
                    </div>
                    <div className="mt-0.5 text-[var(--brand-topbar-sub)]">
                      {t("auth.featureTile2Desc")}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl bg-white/[0.07] border border-white/12 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-cta)]/20 text-[var(--brand-cta)]">
                    <Palette className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-bold text-[var(--brand-topbar-text)]">
                      {t("auth.featureTile3Title")}
                    </div>
                    <div className="mt-0.5 text-[var(--brand-topbar-sub)]">
                      {t("auth.featureTile3Desc")}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <p className="relative mt-6 pt-4 border-t border-white/10 text-xs text-[var(--brand-topbar-sub)]/80">
              {t("brand.copyright")}
            </p>
          </aside>

          {/* Right Tactile Sign-In Form Card */}
          <section className="lg:col-span-6 rounded-3xl border-2 border-[var(--border-subtle)] border-b-[5px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
            <div className="mb-6">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--text-ink)] tracking-tight">
                {t(titleKey)}
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                {t(descKey)}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border-2 border-[var(--danger-soft-border)] bg-[var(--danger-soft-bg)] px-4 py-3 text-sm font-medium text-[var(--danger-soft-ink)]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="loginId">{t("auth.loginIdLabel")}</Label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                  <Input
                    id="loginId"
                    name="loginId"
                    autoComplete="username"
                    required
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    placeholder={t(placeholderKey)}
                    className="pl-10 h-11 rounded-xl border-2"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="password">{t("auth.passwordLabel")}</Label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("auth.passwordPlaceholder")}
                    className="pl-10 pr-11 h-11 rounded-xl border-2"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? t("auth.hidePassword")
                        : t("auth.showPassword")
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-ink)] transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                variant="gold"
                size="lg"
                disabled={loading}
                className="w-full mt-2 h-12 text-sm uppercase tracking-wide"
              >
                {loading ? t("auth.signingIn") : t("auth.signInButton")}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            {activateHref && (
              <div className="mt-6 rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 text-center text-sm">
                <span className="text-[var(--text-muted)]">
                  {t("auth.activatePrompt")}
                </span>
                <Link
                  href={activateHref}
                  className="block mt-1 font-bold text-[var(--soft-accent-ink)] hover:underline"
                >
                  {t("auth.activateLink")}
                </Link>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
