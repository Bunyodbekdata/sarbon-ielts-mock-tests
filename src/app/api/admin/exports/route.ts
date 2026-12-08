import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { AuthError, requireRole } from "@/server/authz";
import {
  getAdminAllResults,
  getAdminGroupsData,
  getAdminLogsData,
  getAdminStudentsList,
} from "@/server/admin/queries";
import { getClientMeta } from "@/server/http";
import { logActivity } from "@/server/audit";

export async function GET(request: Request) {
  let actor;
  try {
    actor = await requireRole("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.code },
        { status: err.code === "UNAUTHENTICATED" ? 401 : 403 }
      );
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "results";
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const groupId = url.searchParams.get("groupId") || undefined;

  let sheetName = "Export";
  let headers: string[] = [];
  let rows: Array<Array<string | number>> = [];

  if (type === "results") {
    sheetName = "Results";
    const data = await getAdminAllResults({ groupId });
    headers = [
      "Student ID",
      "Student Name",
      "Groups",
      "Test Title",
      "Module",
      "Status",
      "Raw Score",
      "Band Score",
      "Submitted At",
    ];
    rows = data.results.map((r) => [
      r.studentLoginId,
      r.studentName,
      r.groupNames.join(", "),
      r.testTitle,
      r.module,
      r.status,
      r.rawScore ?? "",
      r.bandScore !== null ? r.bandScore.toFixed(1) : "",
      new Date(r.submittedAt).toISOString(),
    ]);
  } else if (type === "students") {
    sheetName = "Students";
    const data = await getAdminStudentsList({ groupId });
    headers = [
      "Student ID",
      "Full Name",
      "Email",
      "Phone",
      "Groups",
      "Target Band",
      "Status",
      "Last Login",
    ];
    rows = data.students.map((s) => [
      s.loginId,
      s.fullName,
      s.email ?? "",
      s.phone,
      s.groupNames.join(", "),
      s.targetBand.toFixed(1),
      s.status,
      s.lastLoginAt ? new Date(s.lastLoginAt).toISOString() : "",
    ]);
  } else if (type === "groups") {
    sheetName = "Groups";
    const data = await getAdminGroupsData();
    headers = ["Group Name", "Level", "Status", "Teachers", "Student Count"];
    rows = data.groups.map((g) => [
      g.name,
      g.level,
      g.status,
      g.teachers.map((t) => `${t.fullName} (${t.loginId})`).join(", "),
      g.students.length,
    ]);
  } else if (type === "logs") {
    sheetName = "Activity Logs";
    const data = await getAdminLogsData();
    headers = ["Timestamp", "Actor", "Action", "Target Type", "Target ID", "IP"];
    rows = data.activityLogs.map((l) => [
      new Date(l.createdAt).toISOString(),
      l.actorLabel,
      l.action,
      l.targetType ?? "",
      l.targetId ?? "",
      l.ip ?? "",
    ]);
  } else {
    return NextResponse.json({ error: "Unsupported export type" }, { status: 400 });
  }

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: actor.id,
    actorRole: actor.role,
    action: "admin.export",
    targetType: type,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { type, format, rowCount: rows.length },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "csv") {
    const sanitizeCsvCell = (val: string | number | null): string | number | null => {
      if (typeof val !== "string") return val;
      if (/^[=+\-@\t\r]/.test(val)) {
        return `'${val}`;
      }
      return val;
    };
    const safeRows = rows.map((r) => r.map(sanitizeCsvCell));
    const csv = Papa.unparse({ fields: headers, data: safeRows });
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sarbon-${type}-${stamp}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);
  const headerRow = ws.addRow(headers);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0C3F30" },
    };
  });
  for (const r of rows) {
    ws.addRow(r);
  }
  ws.columns.forEach((col) => {
    col.width = 22;
  });

  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="sarbon-${type}-${stamp}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
