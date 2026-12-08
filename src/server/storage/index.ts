import "server-only";
import { LocalStorageDriver } from "./local";
import { VercelBlobStorageDriver } from "./vercel-blob";
import type { StorageDriver } from "./types";

export type {
  StorageDriver,
  StoragePutOptions,
  StoragePutResult,
  StorageRange,
  StorageReadResult,
} from "./types";

let cachedDriver: StorageDriver | null = null;

export function getStorage(): StorageDriver {
  if (cachedDriver) return cachedDriver;
  const driverName = process.env.STORAGE_DRIVER || "local";
  cachedDriver =
    driverName === "vercel-blob"
      ? new VercelBlobStorageDriver()
      : new LocalStorageDriver();
  return cachedDriver;
}
