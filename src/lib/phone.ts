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
