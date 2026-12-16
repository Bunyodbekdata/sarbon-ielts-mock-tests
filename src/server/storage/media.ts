import "server-only";

/**
 * Central media-type policy.
 *
 * Every uploaded binary is verified by sniffing its magic bytes instead of
 * trusting the client-supplied `Content-Type`. The canonical (sniffed) MIME type
 * is what gets persisted and later re-used when the file is streamed back, so a
 * client can never store `text/html` for an audio slot and have the platform
 * serve it back inline as executable markup.
 */

export type MediaKind = "audio" | "image" | "pdf";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function startsWithAscii(buf: Buffer, offset: number, text: string): boolean {
  const slice = buf.subarray(offset, offset + text.length);
  return slice.length === text.length && slice.toString("ascii") === text;
}

/** Best-effort magic-byte sniffing for the formats the platform supports. */
export function sniffBinaryMime(buf: Buffer): string | null {
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return "audio/webm"; // EBML header (WebM / Matroska)
  }
  if (buf.length >= 4 && startsWithAscii(buf, 0, "OggS")) {
    return "audio/ogg";
  }
  if (buf.length >= 12 && startsWithAscii(buf, 4, "ftyp")) {
    return "audio/mp4"; // ISO base media (MP4 / M4A); browsers record audio-only here
  }
  if (buf.length >= 3 && startsWithAscii(buf, 0, "ID3")) {
    return "audio/mpeg";
  }
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    return "audio/mpeg"; // MPEG frame sync (MP3 / ADTS AAC)
  }
  if (buf.length >= 12 && startsWithAscii(buf, 0, "RIFF") && startsWithAscii(buf, 8, "WAVE")) {
    return "audio/wav";
  }
  if (buf.length >= 12 && startsWithAscii(buf, 0, "RIFF") && startsWithAscii(buf, 8, "WEBP")) {
    return "image/webp";
  }
  if (buf.length >= PNG_SIGNATURE.length && buf.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return "image/png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (buf.length >= 5 && startsWithAscii(buf, 0, "%PDF-")) {
    return "application/pdf";
  }
  return null;
}

/**
 * Returns the canonical MIME type for the given bytes, or null when the bytes do
 * not match the expected kind. The declared value is only used as a tie-breaker
 * between acceptable audio containers.
 */
export function resolveMediaMime(
  declared: string,
  buf: Buffer,
  kind: MediaKind
): string | null {
  const sniffed = sniffBinaryMime(buf);
  if (!sniffed) return null;

  if (kind === "audio") {
    if (!sniffed.startsWith("audio/")) return null;
    // Safari can report `video/mp4` for audio-only MediaRecorder output.
    if (sniffed === "audio/mp4" && declared.includes("mp4")) return "audio/mp4";
    return sniffed;
  }
  if (kind === "image") {
    return sniffed.startsWith("image/") ? sniffed : null;
  }
  return sniffed === "application/pdf" ? "application/pdf" : null;
}

export function extensionForMime(mime: string): string {
  switch (mime) {
    case "audio/webm":
      return "webm";
    case "audio/ogg":
      return "ogg";
    case "audio/mp4":
      return "m4a";
    case "audio/mpeg":
      return "mp3";
    case "audio/wav":
      return "wav";
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "application/pdf":
      return "pdf";
    default:
      return "bin";
  }
}

const INLINE_SAFE_MIMES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

/**
 * Content types that are safe to serve back inline. Anything else (including an
 * empty or attacker-chosen type) is downgraded to a non-renderable binary
 * download so stored uploads can never execute as same-origin markup.
 */
export function safeResponseMime(mime: string | null | undefined): string {
  const normalized = (mime ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return INLINE_SAFE_MIMES.has(normalized) ? normalized : "application/octet-stream";
}
