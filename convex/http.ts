import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER } from "./lib/constants";
import { todayUtc } from "./lib/dates";
import { verifySignedPayload } from "./lib/hmac";
import { overdueIdempotencyKey } from "./lib/idempotency";

const http = httpRouter();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function authorize(
  request: Request,
  rawBody: string,
): Promise<Response | null> {
  const secret = process.env.LENDLOOP_HMAC_SECRET;
  if (!secret) {
    return json({ error: "Automation secret is not configured." }, 503);
  }
  const result = await verifySignedPayload({
    secret,
    rawBody,
    signatureHeader: request.headers.get(SIGNATURE_HEADER),
    timestampHeader: request.headers.get(TIMESTAMP_HEADER),
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (!result.ok) {
    return json({ error: "Unauthorized", reason: result.reason }, 401);
  }
  return null;
}

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const denied = await authorize(request, "");
    if (denied) {
      return denied;
    }
    const today = todayUtc();
    const loans = await ctx.runQuery(internal.requests.listOverdue, { today });
    const pending = [];
    for (const loan of loans) {
      const key = overdueIdempotencyKey(loan.loanId, today);
      const existing = await ctx.runQuery(
        internal.automation.getByIdempotencyKey,
        { idempotencyKey: key },
      );
      if (existing && existing.status !== "failed") {
        continue;
      }
      pending.push({
        ...loan,
        idempotencyKey: key,
      });
    }
    return json({ today, loans: pending });
  }),
});

http.route({
  path: "/n8n/reminder-claim",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const denied = await authorize(request, rawBody);
    if (denied) {
      return denied;
    }
    const body = JSON.parse(rawBody) as {
      loanId?: string;
      idempotencyKey?: string;
    };
    if (!body.loanId || !body.idempotencyKey) {
      return json({ error: "loanId and idempotencyKey are required." }, 400);
    }
    const today = todayUtc();
    const expected = overdueIdempotencyKey(body.loanId, today);
    if (body.idempotencyKey !== expected) {
      return json({ error: "Idempotency key does not match today." }, 400);
    }
    const result = await ctx.runMutation(internal.automation.claim, {
      requestId: body.loanId as never,
      kind: "reminder",
      event: "overdue",
      summary: "Overdue reminder queued.",
      idempotencyKey: body.idempotencyKey,
    });
    return json(result);
  }),
});

http.route({
  path: "/n8n/activity",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const denied = await authorize(request, rawBody);
    if (denied) {
      return denied;
    }
    const body = JSON.parse(rawBody) as {
      idempotencyKey?: string;
      status?: "sent" | "failed" | "skipped";
      summary?: string;
      requestId?: string;
      kind?: "notification" | "reminder" | "workflow_error";
      event?: string;
    };
    if (!body.idempotencyKey || !body.status || !body.summary) {
      return json(
        { error: "idempotencyKey, status, and summary are required." },
        400,
      );
    }
    const result = await ctx.runMutation(internal.automation.complete, {
      idempotencyKey: body.idempotencyKey,
      status: body.status,
      summary: body.summary.slice(0, 180),
      requestId: body.requestId as never,
      kind: body.kind,
      event: body.event,
    });
    return json(result);
  }),
});

http.route({
  path: "/n8n/workflow-error",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const denied = await authorize(request, rawBody);
    if (denied) {
      return denied;
    }
    const body = JSON.parse(rawBody) as {
      workflowName?: string;
      executionId?: string;
      message?: string;
    };
    const workflowName = (body.workflowName ?? "unknown").slice(0, 80);
    const executionId = (body.executionId ?? String(Date.now())).slice(0, 80);
    const idempotencyKey = `error:${workflowName}:${executionId}`;
    await ctx.runMutation(internal.automation.complete, {
      idempotencyKey,
      status: "failed",
      summary: (body.message ?? "Workflow failed.").slice(0, 180),
      kind: "workflow_error",
      event: workflowName,
    });
    return json({ ok: true });
  }),
});

export default http;
