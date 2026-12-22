"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  Phone,
  GraduationCap,
  Layers,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  UserPlus,
  LogIn,
} from "lucide-react";
import { SarbonLogo } from "@/components/brand/SarbonLogo";
import { LanguageSelector } from "@/components/common/LanguageSelector";
import { DarkModeToggle } from "@/components/student/ThemePicker";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type {
  PublicRegistrationOptions,
  RegistrationRequestSummary,
} from "@/server/registration";

interface LoginCardProps {
  portal: "student" | "teacher" | "admin";
  activateHref?: string;
  registrationOptions?: PublicRegistrationOptions;
}

export function LoginCard({
  portal,
  activateHref,
  registrationOptions,
}: LoginCardProps) {
  const t = useTranslations();
  const router = useRouter();

  // Mode toggle (only used on student portal)
  const [mode, setMode] = useState<"signin" | "request">("signin");

  // Sign-in state
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Registration request state (student Method 2)
  const teachers = useMemo(
    () => registrationOptions?.teachers ?? [],
    [registrationOptions]
  );
  const allGroups = useMemo(
    () => registrationOptions?.groups ?? [],
    [registrationOptions]
  );
  const [regFullName, setRegFullName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regTeacherId, setRegTeacherId] = useState<string>(() => teachers[0]?.id ?? "");
  const [regGroupId, setRegGroupId] = useState<string>(() => {
    const firstTeacherId = teachers[0]?.id;
    if (firstTeacherId) {
      const match = allGroups.find((g) => g.teacherIds.includes(firstTeacherId));
      if (match) return match.id;
    }
    return allGroups[0]?.id ?? "";
  });
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Pending / approved / rejected waiting state
  const [activeRequest, setActiveRequest] = useState<RegistrationRequestSummary | null>(
    null
  );
  const [checkingStatus, setCheckingStatus] = useState(false);

  const filteredGroups = useMemo(() => {
    if (!regTeacherId) return allGroups;
    const byTeacher = allGroups.filter((g) => g.teacherIds.includes(regTeacherId));
    return byTeacher.length > 0 ? byTeacher : allGroups;
  }, [allGroups, regTeacherId]);

  const handleTeacherChange = (nextTeacherId: string) => {
    setRegTeacherId(nextTeacherId);
    const matching = nextTeacherId
      ? allGroups.filter((g) => g.teacherIds.includes(nextTeacherId))
      : allGroups;
    const pool = matching.length > 0 ? matching : allGroups;
    if (!pool.some((g) => g.id === regGroupId)) {
      setRegGroupId(pool[0]?.id ?? "");
    }
  };

  const pollRequestStatus = useCallback(
    async (manual = false) => {
      if (portal !== "student") return;
      if (manual) setCheckingStatus(true);
      try {
        const res = await fetch("/api/auth/register-request/status", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!data.found) {
          if (manual) setActiveRequest(null);
          return;
        }
        setActiveRequest(data.request as RegistrationRequestSummary);
        if (data.autoSignedIn && data.redirectTo) {
          router.push(data.redirectTo);
          router.refresh();
        }
      } catch {
        // Ignore transient network errors while polling
      } finally {
        if (manual) setCheckingStatus(false);
      }
    },
    [portal, router]
  );

  // Check if this browser already has a pending registration request cookie
  useEffect(() => {
    if (portal !== "student") return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/register-request/status", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled || !data.found) return;
        setActiveRequest(data.request as RegistrationRequestSummary);
        if (data.autoSignedIn && data.redirectTo) {
          router.push(data.redirectTo);
          router.refresh();
        }
      } catch {
        // Ignore transient network errors on initial check
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [portal, router]);

  // Poll every 4 seconds while waiting for admin approval
  useEffect(() => {
    if (portal !== "student" || activeRequest?.status !== "pending") return;
    const timer = window.setInterval(() => {
      void pollRequestStatus(false);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [portal, activeRequest?.status, pollRequestStatus]);

  async function handleClearRequest() {
    try {
      await fetch("/api/auth/register-request/status", { method: "DELETE" });
    } catch {}
    setActiveRequest(null);
    setRegError(null);
  }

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

  async function handleRequestSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRegError(null);

    if (regPassword.length < 4) {
      setRegError(t("auth.regPasswordTooShort"));
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setRegError(t("auth.passwordMismatch"));
      return;
    }
    if (!regGroupId) {
      setRegError(t("auth.regInvalidGroup"));
      return;
    }

    setRegSubmitting(true);
    try {
      const res = await fetch("/api/auth/register-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: regFullName.trim(),
          phone: regPhone.trim(),
          password: regPassword,
          teacherId: regTeacherId || null,
          groupId: regGroupId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRegError(data.errorKey ? t(data.errorKey) : t("common.errorGeneric"));
        setRegSubmitting(false);
        return;
      }
      setActiveRequest(data.request as RegistrationRequestSummary);
      setRegPassword("");
      setRegConfirmPassword("");
      setRegSubmitting(false);
    } catch {
      setRegError(t("common.errorGeneric"));
      setRegSubmitting(false);
    }
  }

  const showStudentRegistration = portal === "student" && allGroups.length > 0;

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

          {/* Right Tactile Form Card */}
          <section className="lg:col-span-6 rounded-3xl border-2 border-[var(--border-subtle)] border-b-[5px] border-b-[var(--border-lip)] bg-[var(--bg-card)] p-6 sm:p-8 lg:p-9 flex flex-col justify-center">
            {/* Active Pending / Approved / Rejected Registration Status View */}
            {portal === "student" && activeRequest ? (
              <div className="space-y-5">
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2",
                      activeRequest.status === "pending" &&
                        "bg-[var(--gold-soft-bg)] border-[var(--gold-soft-border)] text-[var(--gold-soft-ink)]",
                      activeRequest.status === "approved" &&
                        "bg-[var(--soft-accent-bg)] border-[var(--soft-accent-border)] text-[var(--soft-accent-ink)]",
                      activeRequest.status === "rejected" &&
                        "bg-[var(--danger-soft-bg)] border-[var(--danger-soft-border)] text-[var(--danger-soft-ink)]"
                    )}
                  >
                    {activeRequest.status === "pending" && (
                      <Clock className="h-6 w-6 animate-pulse" />
                    )}
                    {activeRequest.status === "approved" && (
                      <CheckCircle2 className="h-6 w-6" />
                    )}
                    {activeRequest.status === "rejected" && (
                      <XCircle className="h-6 w-6" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-xl font-extrabold text-[var(--text-ink)]">
                      {activeRequest.status === "pending" && t("auth.regPendingTitle")}
                      {activeRequest.status === "approved" && t("auth.regApprovedTitle")}
                      {activeRequest.status === "rejected" && t("auth.regRejectedTitle")}
                    </h2>
                    <p className="text-sm text-[var(--text-muted)]">
                      {activeRequest.status === "pending" && t("auth.regPendingDesc")}
                      {activeRequest.status === "approved" && t("auth.regApprovedDesc")}
                      {activeRequest.status === "rejected" &&
                        (activeRequest.rejectionReason || t("auth.regRejectedDesc"))}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">{t("auth.regFullNameLabel")}</span>
                    <span className="font-bold text-[var(--text-ink)]">{activeRequest.fullName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">{t("auth.regPhoneLabel")}</span>
                    <span className="font-mono font-bold text-[var(--text-ink)]">{activeRequest.phone}</span>
                  </div>
                  {activeRequest.teacherName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">{t("student.teacherLabel")}</span>
                      <span className="font-bold text-[var(--text-ink)]">{activeRequest.teacherName}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">{t("student.groupLabel")}</span>
                    <span className="font-bold text-[var(--soft-accent-ink)]">{activeRequest.groupName}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  {activeRequest.status === "pending" && (
                    <Button
                      type="button"
                      variant="gold"
                      size="lg"
                      onClick={() => void pollRequestStatus(true)}
                      disabled={checkingStatus}
                      className="flex-1 h-11 text-xs uppercase tracking-wide"
                    >
                      <RefreshCw
                        className={cn("h-4 w-4", checkingStatus && "animate-spin")}
                      />
                      {t("auth.regCheckStatus")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      void handleClearRequest();
                      setMode("signin");
                    }}
                    className="flex-1 h-11 text-xs uppercase tracking-wide"
                  >
                    {t("auth.backToLogin")}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-5">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--text-ink)] tracking-tight">
                    {mode === "request" && portal === "student"
                      ? t("auth.regTitle")
                      : t(titleKey)}
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                    {mode === "request" && portal === "student"
                      ? t("auth.regDesc")
                      : t(descKey)}
                  </p>
                </div>

                {/* Student Portal 2-Mode Switcher: Sign In vs Request Access */}
                {showStudentRegistration && (
                  <div
                    role="tablist"
                    className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === "signin"}
                      onClick={() => {
                        setMode("signin");
                        setRegError(null);
                      }}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition-all cursor-pointer",
                        mode === "signin"
                          ? "bg-[var(--bg-card)] text-[var(--soft-accent-ink)] border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                      )}
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      {t("auth.tabSignIn")}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === "request"}
                      onClick={() => {
                        setMode("request");
                        setError(null);
                      }}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition-all cursor-pointer",
                        mode === "request"
                          ? "bg-[var(--bg-card)] text-[var(--soft-accent-ink)] border-2 border-[var(--border-subtle)] border-b-[3px] border-b-[var(--border-lip)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                      )}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {t("auth.tabRegisterRequest")}
                    </button>
                  </div>
                )}

                {mode === "signin" || portal !== "student" ? (
                  <>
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
                        <Label htmlFor="loginId">
                          {portal === "student"
                            ? t("auth.studentLoginIdOrPhoneLabel")
                            : t("auth.loginIdLabel")}
                        </Label>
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
                      <div className="mt-5 rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3.5 text-center text-xs sm:text-sm">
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
                  </>
                ) : (
                  /* Student Method 2: Registration Request Form */
                  <>
                    {regError && (
                      <div
                        role="alert"
                        className="mb-4 rounded-xl border-2 border-[var(--danger-soft-border)] bg-[var(--danger-soft-bg)] px-4 py-3 text-sm font-medium text-[var(--danger-soft-ink)]"
                      >
                        {regError}
                      </div>
                    )}

                    <form onSubmit={handleRequestSubmit} className="space-y-3.5">
                      <div>
                        <Label htmlFor="regFullName">
                          {t("auth.regFullNameLabel")}
                        </Label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                          <Input
                            id="regFullName"
                            name="regFullName"
                            autoComplete="name"
                            required
                            value={regFullName}
                            onChange={(e) => setRegFullName(e.target.value)}
                            placeholder={t("auth.regFullNamePlaceholder")}
                            className="pl-10 h-11 rounded-xl border-2"
                          />
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="regPhone">{t("auth.regPhoneLabel")}</Label>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                          <Input
                            id="regPhone"
                            name="regPhone"
                            type="tel"
                            autoComplete="tel"
                            required
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            placeholder="+998 90 123 45 67"
                            className="pl-10 h-11 rounded-xl border-2"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <Label htmlFor="regTeacher">
                            {t("auth.regTeacherLabel")}
                          </Label>
                          <div className="relative">
                            <GraduationCap className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                            <Select
                              id="regTeacher"
                              value={regTeacherId}
                              onChange={(e) => handleTeacherChange(e.target.value)}
                              className="pl-9 h-11 rounded-xl border-2"
                            >
                              <option value="">{t("auth.regAllTeachers")}</option>
                              {teachers.map((tch) => (
                                <option key={tch.id} value={tch.id}>
                                  {tch.fullName}
                                </option>
                              ))}
                            </Select>
                          </div>
                        </div>

                        <div>
                          <Label htmlFor="regGroup">{t("auth.regGroupLabel")}</Label>
                          <div className="relative">
                            <Layers className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                            <Select
                              id="regGroup"
                              required
                              value={regGroupId}
                              onChange={(e) => setRegGroupId(e.target.value)}
                              className="pl-9 h-11 rounded-xl border-2"
                            >
                              {filteredGroups.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name} ({g.level})
                                </option>
                              ))}
                            </Select>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <Label htmlFor="regPassword">
                            {t("auth.passwordLabel")}
                          </Label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                            <Input
                              id="regPassword"
                              type={showRegPassword ? "text" : "password"}
                              autoComplete="new-password"
                              required
                              minLength={4}
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              placeholder={t("auth.regPasswordPlaceholder")}
                              className="pl-10 pr-10 h-11 rounded-xl border-2"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegPassword((prev) => !prev)}
                              aria-label={
                                showRegPassword
                                  ? t("auth.hidePassword")
                                  : t("auth.showPassword")
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                            >
                              {showRegPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div>
                          <Label htmlFor="regConfirmPassword">
                            {t("auth.confirmPasswordLabel")}
                          </Label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                            <Input
                              id="regConfirmPassword"
                              type={showRegPassword ? "text" : "password"}
                              autoComplete="new-password"
                              required
                              minLength={4}
                              value={regConfirmPassword}
                              onChange={(e) => setRegConfirmPassword(e.target.value)}
                              placeholder={t("auth.confirmPasswordLabel")}
                              className="pl-10 h-11 rounded-xl border-2"
                            />
                          </div>
                        </div>
                      </div>

                      <Button
                        type="submit"
                        variant="gold"
                        size="lg"
                        disabled={regSubmitting}
                        className="w-full mt-1 h-12 text-sm uppercase tracking-wide"
                      >
                        {regSubmitting
                          ? t("auth.regSubmitting")
                          : t("auth.regSubmitButton")}
                        {!regSubmitting && <ArrowRight className="h-4 w-4" />}
                      </Button>
                    </form>
                  </>
                )}
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
