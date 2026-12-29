"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER } from "./lib/constants";
import { signPayload } from "./lib/hmac";

const MAX_ATTEMPTS = 4;

function backoffMs(attempt: number): number {
  return Math.min(30_000, 1000 * 2 ** (attempt - 1));
}

async function postSignedJson(url: string, secret: string, body: unknown) {
  const rawBody = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = await signPayload(secret, timestamp, rawBody);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      [SIGNATURE_HEADER]: signature,
      [TIMESTAMP_HEADER]: timestamp,
    },
    body: rawBody,
  });
  if (!response.ok) {
    throw new Error(`Webhook failed with status ${response.status}`);
  }
}

export const deliverRequestNotification = internalAction({
  args: {
    requestId: v.id("requests"),
    status: v.string(),
    updatedAt: v.number(),
    attempt: v.number(),
  },
  handler: async (ctx, args) => {
    const payload = await ctx.runQuery(internal.requests.notificationPayload, {
      requestId: args.requestId,
    });
    if (!payload) {
      return;
    }

    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_HMAC_SECRET;

    if (!webhookUrl || !secret) {
      await ctx.runMutation(internal.automation.complete, {
        idempotencyKey: payload.idempotencyKey,
        status: "skipped",
        summary: "Notification skipped: automation is not configured.",
        requestId: args.requestId,
        kind: "notification",
        event: payload.status,
      });
      return;
    }

    const claim = await ctx.runMutation(internal.automation.claim, {
      requestId: args.requestId,
      kind: "notification",
      event: payload.status,
      summary: "Notification queued.",
      idempotencyKey: payload.idempotencyKey,
    });
    if (!claim.claimed) {
      return;
    }

    try {
      await postSignedJson(webhookUrl, secret, {
        event: "request.status",
        requestId: payload.requestId,
        status: payload.status,
        toolName: payload.toolName,
        startDate: payload.startDate,
        endDate: payload.endDate,
        recipientDisplayName: payload.recipientDisplayName,
        recipientRole: payload.recipientRole,
        idempotencyKey: payload.idempotencyKey,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Notification delivery failed.";
      if (args.attempt < MAX_ATTEMPTS) {
        await ctx.scheduler.runAfter(
          backoffMs(args.attempt),
          internal.actions.deliverRequestNotification,
          { ...args, attempt: args.attempt + 1 },
        );
        await ctx.runMutation(internal.automation.complete, {
          idempotencyKey: payload.idempotencyKey,
          status: "failed",
          summary: `Notification retry scheduled: ${message}`,
          requestId: args.requestId,
          kind: "notification",
          event: payload.status,
        });
        return;
      }
      await ctx.runMutation(internal.automation.complete, {
        idempotencyKey: payload.idempotencyKey,
        status: "failed",
        summary: `Notification failed after retries: ${message}`,
        requestId: args.requestId,
        kind: "notification",
        event: payload.status,
      });
    }
  },
});
