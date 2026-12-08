import crypto from "node:crypto";
import { del, get, head, put } from "@vercel/blob";
import type {
  StorageDriver,
  StoragePutOptions,
  StoragePutResult,
  StorageRange,
  StorageReadResult,
} from "./types";

function getBlobAccess(): "private" | "public" {
  return process.env.BLOB_ACCESS === "public" ? "public" : "private";
}

export class VercelBlobStorageDriver implements StorageDriver {
  async put(
    key: string,
    data: Buffer | Uint8Array,
    options: StoragePutOptions
  ): Promise<StoragePutResult> {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
    await put(key, buf, {
      access: getBlobAccess(),
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: options.contentType,
      multipart: buf.byteLength > 4 * 1024 * 1024,
    });
    return { key, size: buf.byteLength, sha256 };
  }

  async getStream(
    key: string,
    range?: StorageRange
  ): Promise<StorageReadResult> {
    const meta = await head(key);
    const totalSize = meta.size;

    const headers: Record<string, string> = {};
    let resolvedRange: { start: number; end: number } | undefined;

    if (range && totalSize > 0) {
      const start = Math.max(0, range.start);
      const end = Math.min(totalSize - 1, range.end);
      if (start > end || start >= totalSize) {
        throw new Error("Invalid range");
      }
      headers.Range = `bytes=${start}-${end}`;
      resolvedRange = { start, end };
    }

    const res = await get(key, {
      access: getBlobAccess(),
      headers: Object.keys(headers).length ? headers : undefined,
    });

    const statusCode = res?.statusCode as number | undefined;
    if (!res || !res.stream || (statusCode !== 200 && statusCode !== 206)) {
      throw new Error("Blob not found");
    }

    const contentRange = res.headers?.get("content-range");
    return {
      stream: res.stream,
      size: totalSize,
      contentType: res.blob.contentType ?? meta.contentType,
      range: contentRange ? resolvedRange : undefined,
    };
  }

  async delete(key: string): Promise<void> {
    await del(key);
  }
}
