import Link from "next/link";
import { ArrowLeft, Compass, ShieldCheck } from "lucide-react";
import { SarbonLogo } from "@/components/brand/SarbonLogo";

/**
 * Branded 404. Rendered inside the root layout, so it must not depend on
 * next-intl (a not-found can be reached before the locale is resolved); the copy
 * is therefore bilingual, matching the two supported locales.
 */
export default function NotFound() {
  return (
    <div data-student-surface="true" className="min-h-screen bg-[#F5F4EF]">
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
        <SarbonLogo variant="light" showPlatformTitle={false} />

        <div className="mt-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0C3F30] text-[#E5C873]">
          <Compass className="h-6 w-6" />
        </div>

        <p className="mt-6 text-sm font-semibold tracking-[0.2em] text-[#8A6D1F] uppercase">
          Error 404
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#1F2A26] sm:text-3xl">
          Page not found / Sahifa topilmadi
        </h1>
        <p className="mt-3 max-w-md text-sm text-[#5A625E]">
          The page you are looking for does not exist or has been moved.
          <br />
          Siz izlagan sahifa mavjud emas yoki boshqa manzilga koʻchirilgan.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/student/login"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0C3F30] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#082E23]"
          >
            <ArrowLeft className="h-4 w-4" />
            Student portal
          </Link>
          <Link
            href="/teacher/login"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#E4E2DA] bg-white px-5 text-sm font-semibold text-[#0C3F30] transition-colors hover:bg-[#F5F4EF]"
          >
            <ShieldCheck className="h-4 w-4" />
            Teacher portal
          </Link>
        </div>

        <p className="mt-10 text-xs text-[#5A625E]">
          SARBON LEARNING CENTER — IELTS MOCK TESTS
        </p>
      </div>
    </div>
  );
}
