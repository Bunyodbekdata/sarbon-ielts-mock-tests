import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { AuthError, requireRole } from "@/server/authz";
import { db } from "@/server/db";
import { bandTableRows, bandTables } from "@/server/db/schema";
import { validateBandTableRows } from "@/lib/scoring/bands";
import { getClientMeta, verifyOrigin } from "@/server/http";
import { logActivity } from "@/server/audit";

const updateBandTableSchema = z.object({
  notes: z.string().max(1000).nullable().optional(),
  rows: z.array(
    z.object({
      minRaw: z.number().int().min(0),
      maxRaw: z.number().int().min(0),
      band: z.number().min(0).max(9),
    })
  ),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ tableId: string }> }
) {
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

  const { tableId } = await context.params;
  const table = await db
    .select()
    .from(bandTables)
    .where(eq(bandTables.id, tableId))
    .get();
  if (!table) {
    return NextResponse.json({ error: "Band table not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = updateBandTableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid band table payload" }, { status: 400 });
  }

  const check = validateBandTableRows(parsed.data.rows, table.totalQuestions);
  if (!check.valid) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const now = Date.now();
  await db.transaction(async (tx) => {
    await tx.delete(bandTableRows).where(eq(bandTableRows.tableId, tableId));
    await tx.insert(bandTableRows).values(
      parsed.data.rows.map((r) => ({
        id: crypto.randomUUID(),
        tableId,
        minRaw: r.minRaw,
        maxRaw: r.maxRaw,
        band: r.band,
      }))
    );
    await tx
      .update(bandTables)
      .set({
        notes: parsed.data.notes !== undefined ? parsed.data.notes : table.notes,
        updatedAt: now,
      })
      .where(eq(bandTables.id, tableId));
  });

  const meta = getClientMeta(request);
  await logActivity({
    actorUserId: actor.id,
    actorRole: actor.role,
    action: "scoring.update_table",
    targetType: "band_table",
    targetId: tableId,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { rowCount: parsed.data.rows.length },
    now,
  });

  return NextResponse.json({ ok: true });
}
