import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePortalRole } from "@/server/authz";
import { db } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MarkAllReadButton } from "@/components/common/MarkAllReadButton";

export const dynamic = "force-dynamic";

export default async function StudentNotificationsPage() {
  const user = await requirePortalRole("student");
  const t = await getTranslations();
  const locale = await getLocale();

  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(50);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#1F2A26]">
          {t("nav.notifications")}
        </h1>
        {rows.some((r) => !r.readAt) && (
          <MarkAllReadButton label={t("notifications.markAllRead")} />
        )}
      </div>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-[#5A625E]">
            {t("notifications.empty")}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((n) => {
            let params: Record<string, string | number> = {};
            try {
              params = JSON.parse(n.paramsJson);
            } catch {}
            return (
              <Card
                key={n.id}
                className={!n.readAt ? "border-[#C8A64B] bg-[#FBF3DC]/20" : ""}
              >
                <CardContent className="p-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      {!n.readAt && (
                        <Badge variant="gold">{t("common.newBadge")}</Badge>
                      )}
                      <span className="text-xs text-[#5A625E]">
                        {formatDateTime(n.createdAt, locale)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#1F2A26]">
                      {t(n.titleKey, params)}
                    </p>
                  </div>
                  {n.link && (
                    <Link
                      href={n.link}
                      className="text-xs font-semibold text-[#0C3F30] hover:underline shrink-0"
                    >
                      {t("common.view")}
                    </Link>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
