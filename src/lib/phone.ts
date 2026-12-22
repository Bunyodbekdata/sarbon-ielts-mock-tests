/**
 * Normalizes a phone number string to canonical digits-only form.
 * - 9-digit Uzbekistan local numbers (e.g. "90 123 45 67") become "998901234567".
 * - International numbers retain their country code digits (7 to 15 digits).
 * - Returns null if fewer than 7 digits or more than 15 digits.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (digits.length === 9) {
    digits = `998${digits}`;
  }
  if (digits.length < 7 || digits.length > 15) {
    return null;
  }
  return digits;
}

/**
 * Formats a normalized phone string as a canonical login ID (e.g. "+998901234567").
 */
export function phoneToLoginId(normalizedDigits: string): string {
  return `+${normalizedDigits}`;
}

/**
 * Returns true if the input looks like a phone number (only phone characters and >= 7 digits).
 */
export function isPhoneLike(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/[a-zA-Z]/.test(trimmed)) return false;
  return normalizePhone(trimmed) !== null;
}

/**
 * Normalizes a Telegram username (accepts "@username", "username", or "https://t.me/username").
 * Returns canonical lowercase "@username" or null if invalid.
 */
export function normalizeTelegramUsername(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  let s = raw.trim();
  s = s.replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\//i, "");
  if (s.startsWith("@")) s = s.slice(1);
  if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(s)) {
    return null;
  }
  return `@${s.toLowerCase()}`;
}

/**
 * Normalizes a student contact that can be EITHER a phone number OR a Telegram username.
 */
export function normalizeContact(raw: string | null | undefined): {
  kind: "phone" | "telegram";
  normalized: string;
  display: string;
} | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (isPhoneLike(trimmed)) {
    const digits = normalizePhone(trimmed);
    if (digits) {
      return { kind: "phone", normalized: digits, display: trimmed };
    }
  }

  const tg = normalizeTelegramUsername(trimmed);
  if (tg) {
    return { kind: "telegram", normalized: tg, display: tg };
  }

  return null;
}
