export interface StoragePutOptions {
  contentType: string;
}

export interface StoragePutResult {
  key: string;
  size: number;
  sha256: string;
}

export interface StorageRange {
  start: number;
  end: number;
}

export interface StorageReadResult {
  stream: ReadableStream<Uint8Array>;
  size: number;
  contentType?: string;
  range?: { start: number; end: number };
}

export interface StorageDriver {
  put(
    key: string,
    data: Buffer | Uint8Array,
    options: StoragePutOptions
  ): Promise<StoragePutResult>;
  getStream(key: string, range?: StorageRange): Promise<StorageReadResult>;
  delete(key: string): Promise<void>;
}
