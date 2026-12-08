import { NextResponse } from "next/server";
import Papa from "papaparse";
import ExcelJS from "exceljs";
import { AuthError, requireRole } from "@/server/authz";
import { getClientMeta, verifyOrigin } from "@/server/http";
import {
  bulkImportStudentsCore,
  type BulkImportStudentRow,
} from "@/server/admin/users";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function mapRawRow(raw: Record<string, unknown>): BulkImportStudentRow {
  const norm = new Map<string, string>();
  for (const [k, v] of Object.entries(raw)) {
    const cleanKey = k.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    norm.set(cleanKey, String(v ?? "").trim());
  }

  const fullName =
    norm.get("fullname") ||
    norm.get("name") ||
    norm.get("studentname") ||
    "";
  const loginId = norm.get("studentid") || norm.get("loginid") || norm.get("id") || undefined;
  const email = norm.get("email") || undefined;
  const phone = norm.get("phone") || undefined;
  const groupName = norm.get("group") || norm.get("groupname") || undefined;
  const rawTarget = norm.get("targetband") || norm.get("target") || "";
  const targetNum = Number.parseFloat(rawTarget);

  return {
    fullName,
    loginId,
    email,
    phone,
    groupName,
    targetBand:
      Number.isFinite(targetNum) && targetNum >= 0 && targetNum <= 9
        ? targetNum
        : undefined,
  };
}

export async function POST(request: Request) {
  if (!verifyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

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

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form" }, { status: 400 });
  }

  const fileEntry = form.get("file");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json({ error: "Import file is required" }, { status: 400 });
  }
  if (fileEntry.size <= 0 || fileEntry.size > MAX_IMPORT_BYTES) {
    return NextResponse.json(
      { error: "File must be between 1 byte and 5 MB" },
      { status: 400 }
    );
  }

  const lowerName = (fileEntry.name || "").toLowerCase();
  const parsedRows: BulkImportStudentRow[] = [];

  if (lowerName.endsWith(".csv") || fileEntry.type === "text/csv") {
    const text = await fileEntry.text();
    const res = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
    });
    for (const r of res.data) {
      parsedRows.push(mapRawRow(r));
    }
  } else if (lowerName.endsWith(".xlsx")) {
    const ab = await fileEntry.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(ab);
    const sheet = wb.worksheets[0];
    if (!sheet) {
      return NextResponse.json({ error: "Empty Excel workbook" }, { status: 400 });
    }
    const unwrapExcelCell = (v: unknown): string => {
      if (v === null || v === undefined) return "";
      if (typeof v === "object") {
        const obj = v as Record<string, unknown>;
        if (Array.isArray(obj.richText)) {
          return obj.richText
            .map((part) =>
              part && typeof part === "object" && "text" in part
                ? String((part as { text?: unknown }).text ?? "")
                : ""
            )
            .join("");
        }
        if ("text" in obj && typeof obj.text === "string") {
          return obj.text;
        }
        if ("hyperlink" in obj && typeof obj.hyperlink === "string") {
          return obj.hyperlink;
        }
        if ("result" in obj && obj.result !== undefined && obj.result !== null) {
          return String(obj.result);
        }
      }
      return String(v);
    };

    const headers: string[] = [];
    sheet.eachRow((row, rowNumber) => {
      const vals = (row.values as unknown[]).slice(1);
      if (rowNumber === 1) {
        vals.forEach((v) => headers.push(unwrapExcelCell(v)));
      } else {
        const obj: Record<string, unknown> = {};
        headers.forEach((h, idx) => {
          obj[h] = unwrapExcelCell(vals[idx]);
        });
        if (Object.values(obj).some((v) => String(v).trim() !== "")) {
          parsedRows.push(mapRawRow(obj));
        }
      }
    });
  } else {
    return NextResponse.json(
      { error: "Unsupported file format. Upload .csv or .xlsx" },
      { status: 400 }
    );
  }

  if (parsedRows.length === 0) {
    return NextResponse.json({ error: "No rows found in uploaded file" }, { status: 400 });
  }

  const meta = getClientMeta(request);
  const result = await bulkImportStudentsCore(actor, parsedRows, meta);

  return NextResponse.json({
    ok: true,
    created: result.created,
    errors: result.errors,
  });
}
