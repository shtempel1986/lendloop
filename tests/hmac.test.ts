import { describe, expect, it } from "vitest";
import {
  isTimestampFresh,
  signPayload,
  timingSafeEqual,
  verifySignedPayload,
} from "../convex/lib/hmac";

const SECRET = "test-hmac-secret-value";

describe("HMAC signing and verification", () => {
  it("accepts a valid signature over timestamp and raw body", async () => {
    const timestamp = "1700000000";
    const rawBody = '{"status":"pending"}';
    const signature = await signPayload(SECRET, timestamp, rawBody);

    await expect(
      verifySignedPayload({
        secret: SECRET,
        rawBody,
        signatureHeader: signature,
        timestampHeader: timestamp,
        nowSeconds: 1700000000,
      }),
    ).resolves.toEqual({ ok: true });
  });

  it("rejects a tampered body", async () => {
    const timestamp = "1700000000";
    const signature = await signPayload(SECRET, timestamp, '{"ok":true}');

    await expect(
      verifySignedPayload({
        secret: SECRET,
        rawBody: '{"ok":false}',
        signatureHeader: signature,
        timestampHeader: timestamp,
        nowSeconds: 1700000000,
      }),
    ).resolves.toEqual({ ok: false, reason: "mismatch" });
  });

  it("rejects missing headers", async () => {
    await expect(
      verifySignedPayload({
        secret: SECRET,
        rawBody: "",
        signatureHeader: null,
        timestampHeader: "1700000000",
        nowSeconds: 1700000000,
      }),
    ).resolves.toEqual({ ok: false, reason: "missing" });
  });

  it("rejects timestamps outside the replay window", async () => {
    const timestamp = "1700000000";
    const rawBody = "";
    const signature = await signPayload(SECRET, timestamp, rawBody);

    expect(isTimestampFresh(timestamp, 1700000000 + 301)).toBe(false);
    expect(isTimestampFresh(timestamp, 1700000000 + 300)).toBe(true);

    await expect(
      verifySignedPayload({
        secret: SECRET,
        rawBody,
        signatureHeader: signature,
        timestampHeader: timestamp,
        nowSeconds: 1700000000 + 301,
      }),
    ).resolves.toEqual({ ok: false, reason: "stale" });
  });

  it("compares signatures in constant time for equal-length values", () => {
    expect(timingSafeEqual("abcd", "abcd")).toBe(true);
    expect(timingSafeEqual("abcd", "abce")).toBe(false);
    expect(timingSafeEqual("abcd", "abc")).toBe(false);
  });
});
