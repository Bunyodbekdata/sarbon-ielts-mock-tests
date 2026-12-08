import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import type {
  StorageDriver,
  StoragePutResult,
  StorageRange,
  StorageReadResult,
} from "./types";

function sanitizeAndResolve(baseDir: string, key: string): string {
  if (!key || key.includes("\0") || path.isAbsolute(key)) {
    throw new Error("Invalid storage key");
  }
  const normalized = key.replace(/\\/g, "/");
  if (normalized.split("/").some((seg) => seg === ".." || seg === ".")) {
    throw new Error("Path traversal rejected");
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, normalized);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error("Path escapes storage root");
  }
  return resolvedTarget;
}

export class LocalStorageDriver implements StorageDriver {
  private readonly baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = path.resolve(
      /*turbopackIgnore: true*/
      baseDir || process.env.STORAGE_LOCAL_DIR || "./storage"
    );
  }

  async put(
    key: string,
    data: Buffer | Uint8Array
  ): Promise<StoragePutResult> {
    const target = sanitizeAndResolve(this.baseDir, key);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    await fsp.writeFile(target, buf);
    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
    return { key, size: buf.byteLength, sha256 };
  }

  async getStream(
    key: string,
    range?: StorageRange
  ): Promise<StorageReadResult> {
    const target = sanitizeAndResolve(this.baseDir, key);
    const stat = await fsp.stat(target);
    const totalSize = stat.size;

    if (range && totalSize > 0) {
      const start = Math.max(0, range.start);
      const end = Math.min(totalSize - 1, range.end);
      if (start > end || start >= totalSize) {
        throw new Error("Invalid range");
      }
      const nodeStream = fs.createReadStream(target, { start, end });
      return {
        stream: Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>,
        size: totalSize,
        range: { start, end },
      };
    }

    const nodeStream = fs.createReadStream(target);
    return {
      stream: Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>,
      size: totalSize,
    };
  }

  async delete(key: string): Promise<void> {
    const target = sanitizeAndResolve(this.baseDir, key);
    await fsp.rm(target, { force: true });
  }
}
