import { HMAC_MAX_SKEW_SECONDS } from "./constants";

const encoder = new TextEncoder();

function bytesToHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function timingSafeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  const length = Math.max(left.length, right.length);
  let mismatch = left.length === right.length ? 0 : 1;
  for (let i = 0; i < length; i += 1) {
    mismatch |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return mismatch === 0;
}

export async function hmacSha256Hex(
  secret: string,
  message: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message),
  );
  return bytesToHex(signature);
}

export function canonicalPayload(timestamp: string, rawBody: string): string {
  return `${timestamp}.${rawBody}`;
}

export async function signPayload(
  secret: string,
  timestamp: string,
  rawBody: string,
): Promise<string> {
  const hex = await hmacSha256Hex(secret, canonicalPayload(timestamp, rawBody));
  return `sha256=${hex}`;
}

export function parseSignatureHeader(header: string | null): string | null {
  if (!header) {
    return null;
  }
  const trimmed = header.trim();
  if (!trimmed.toLowerCase().startsWith("sha256=")) {
    return null;
  }
  const hex = trimmed.slice("sha256=".length).toLowerCase();
  return hexToBytes(hex) ? hex : null;
}

export function isTimestampFresh(
  timestampHeader: string | null,
  nowSeconds: number,
  maxSkewSeconds: number = HMAC_MAX_SKEW_SECONDS,
): boolean {
  if (!timestampHeader || !/^\d+$/.test(timestampHeader)) {
    return false;
  }
  const timestamp = Number(timestampHeader);
  if (!Number.isFinite(timestamp)) {
    return false;
  }
  return Math.abs(nowSeconds - timestamp) <= maxSkewSeconds;
}

export type HmacVerification =
  | { ok: true }
  | { ok: false; reason: "missing" | "malformed" | "stale" | "mismatch" };

export async function verifySignedPayload(options: {
  secret: string;
  rawBody: string;
  signatureHeader: string | null;
  timestampHeader: string | null;
  nowSeconds: number;
  maxSkewSeconds?: number;
}): Promise<HmacVerification> {
  const { secret, rawBody, signatureHeader, timestampHeader, nowSeconds } =
    options;
  if (!signatureHeader || !timestampHeader) {
    return { ok: false, reason: "missing" };
  }
  const providedHex = parseSignatureHeader(signatureHeader);
  if (!providedHex) {
    return { ok: false, reason: "malformed" };
  }
  if (
    !isTimestampFresh(
      timestampHeader,
      nowSeconds,
      options.maxSkewSeconds ?? HMAC_MAX_SKEW_SECONDS,
    )
  ) {
    return { ok: false, reason: "stale" };
  }
  const expected = await signPayload(secret, timestampHeader, rawBody);
  const expectedHex = parseSignatureHeader(expected);
  if (!expectedHex || !timingSafeEqual(providedHex, expectedHex)) {
    return { ok: false, reason: "mismatch" };
  }
  return { ok: true };
}
