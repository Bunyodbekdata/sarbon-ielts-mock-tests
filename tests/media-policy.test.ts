import { describe, expect, it } from "vitest";
import {
  extensionForMime,
  resolveMediaMime,
  safeResponseMime,
  sniffBinaryMime,
} from "@/server/storage/media";

function bytes(...values: number[]): Buffer {
  return Buffer.from(values);
}

describe("media type policy (stored-XSS guard)", () => {
  it("detects a WebM/Opus recording from its EBML header", () => {
    const webm = bytes(0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02, 0x03);
    expect(sniffBinaryMime(webm)).toBe("audio/webm");
    expect(resolveMediaMime("audio/webm;codecs=opus", webm, "audio")).toBe(
      "audio/webm"
    );
    expect(extensionForMime("audio/webm")).toBe("webm");
  });

  it("rejects an HTML payload uploaded into an audio slot", () => {
    const html = Buffer.from("<!doctype html><script>alert(1)</script>", "utf8");
    // Even when the client claims a valid audio type, the bytes decide.
    expect(resolveMediaMime("audio/webm", html, "audio")).toBeNull();
    expect(resolveMediaMime("audio/mpeg", html, "audio")).toBeNull();
  });

  it("rejects an image payload uploaded as a PDF", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect(resolveMediaMime("application/pdf", png, "pdf")).toBeNull();
    expect(resolveMediaMime("image/png", png, "image")).toBe("image/png");
  });

  it("recognises the supported containers", () => {
    expect(sniffBinaryMime(Buffer.from("OggS\0\0\0\0", "binary"))).toBe("audio/ogg");
    expect(
      sniffBinaryMime(
        Buffer.from([
          0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
          0x00, 0x00, 0x02, 0x00,
        ])
      )
    ).toBe("audio/mp4");
    expect(sniffBinaryMime(Buffer.from("ID3\u0004", "binary"))).toBe("audio/mpeg");
    expect(sniffBinaryMime(Buffer.from("%PDF-1.7", "ascii"))).toBe("application/pdf");
    expect(sniffBinaryMime(Buffer.from("not a media file", "ascii"))).toBeNull();
  });

  it("only lets well-known media types be served inline", () => {
    expect(safeResponseMime("audio/webm")).toBe("audio/webm");
    expect(safeResponseMime("audio/webm; codecs=opus")).toBe("audio/webm");
    expect(safeResponseMime("application/pdf")).toBe("application/pdf");
    expect(safeResponseMime("text/html")).toBe("application/octet-stream");
    expect(safeResponseMime("image/svg+xml")).toBe("application/octet-stream");
    expect(safeResponseMime(null)).toBe("application/octet-stream");
  });
});
