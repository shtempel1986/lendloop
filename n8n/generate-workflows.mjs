import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = join(root, "workflows");
mkdirSync(outDir, { recursive: true });

const verifyCode = `const crypto = require('crypto');

function header(headers, name) {
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return String(value ?? '');
  }
  return '';
}

function timingSafeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

const item = $input.first();
const secret = $env.LENDLOOP_HMAC_SECRET;
if (!secret) {
  throw new Error('LENDLOOP_HMAC_SECRET is not set');
}

const headers = item.json.headers || {};
const signature = header(headers, 'x-lendloop-signature');
const timestamp = header(headers, 'x-lendloop-timestamp');
let raw = '';
if (item.binary && item.binary.data) {
  raw = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8');
} else if (typeof item.json.body === 'string') {
  raw = item.json.body;
} else if (item.json.body) {
  raw = JSON.stringify(item.json.body);
}

const now = Math.floor(Date.now() / 1000);
const ts = Number(timestamp);
const fresh = Number.isFinite(ts) && Math.abs(now - ts) <= 300;
const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(timestamp + '.' + raw).digest('hex');
const valid = Boolean(signature) && fresh && timingSafeEqual(signature, expected);

let payload = {};
if (valid) {
  payload = raw ? JSON.parse(raw) : {};
}

return [{
  json: {
    valid,
    reason: !signature || !timestamp ? 'missing' : !fresh ? 'stale' : valid ? 'ok' : 'mismatch',
    payload,
  },
}];`;

const notifyCode = `const payload = $json.payload || {};
const summary = [
  'LendLoop notification',
  payload.status || 'update',
  payload.toolName || 'tool',
  payload.recipientRole || 'member',
  payload.recipientDisplayName || 'Neighbor',
  (payload.startDate || '') + ' to ' + (payload.endDate || ''),
].join(' | ');

console.log(summary);

const slackUrl = $env.SLACK_WEBHOOK_URL;
if (slackUrl) {
  await this.helpers.httpRequest({
    method: 'POST',
    url: slackUrl,
    body: { text: summary },
    json: true,
  });
}

return [{
  json: {
    requestId: payload.requestId,
    status: payload.status,
    idempotencyKey: payload.idempotencyKey,
    summary: 'Notification sent',
  },
}];`;

const signWriteBackCode = `const crypto = require('crypto');
const secret = $env.LENDLOOP_HMAC_SECRET;
if (!secret) {
  throw new Error('LENDLOOP_HMAC_SECRET is not set');
}
return $input.all().map((item) => {
  const body = {
    idempotencyKey: item.json.idempotencyKey,
    status: 'sent',
    summary: item.json.summary || 'Notification sent',
    requestId: item.json.requestId,
    kind: item.json.kind || 'notification',
    event: item.json.status || item.json.event || 'status',
  };
  const rawBody = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = 'sha256=' + crypto.createHmac('sha256', secret).update(timestamp + '.' + rawBody).digest('hex');
  return { json: { rawBody, timestamp, signature } };
});`;

const signGetCode = `const crypto = require('crypto');
const secret = $env.LENDLOOP_HMAC_SECRET;
if (!secret) {
  throw new Error('LENDLOOP_HMAC_SECRET is not set');
}
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = 'sha256=' + crypto.createHmac('sha256', secret).update(timestamp + '.').digest('hex');
return [{ json: { timestamp, signature } }];`;

const expandLoansCode = `const loans = $json.loans || [];
if (!Array.isArray(loans) || loans.length === 0) {
  return [{ json: { empty: true } }];
}
return loans.map((loan) => ({ json: { empty: false, ...loan } }));`;

const signClaimCode = `const crypto = require('crypto');
const secret = $env.LENDLOOP_HMAC_SECRET;
if (!secret) {
  throw new Error('LENDLOOP_HMAC_SECRET is not set');
}
return $input.all().map((item) => {
  const body = {
    loanId: item.json.loanId,
    idempotencyKey: item.json.idempotencyKey,
  };
  const rawBody = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = 'sha256=' + crypto.createHmac('sha256', secret).update(timestamp + '.' + rawBody).digest('hex');
  return { json: { ...item.json, rawBody, timestamp, signature } };
});`;

const mergeClaimCode = `const loans = $('Sign claim').all();
return $input.all().map((item, index) => ({
  json: {
    ...loans[index].json,
    claimed: Boolean(item.json.claimed),
    duplicate: Boolean(item.json.duplicate),
  },
}));`;

const reminderNotifyCode = `const results = [];
for (const item of $input.all()) {
  const loan = item.json;
  const summary = 'Overdue reminder for ' + (loan.borrowerDisplayName || 'Neighbor') + ': ' + (loan.toolName || 'tool') + ' was due ' + (loan.endDate || '');
  console.log(summary);
  const slackUrl = $env.SLACK_WEBHOOK_URL;
  if (slackUrl) {
    await this.helpers.httpRequest({
      method: 'POST',
      url: slackUrl,
      body: { text: summary },
      json: true,
    });
  }
  results.push({
    json: {
      loanId: loan.loanId,
      requestId: loan.loanId,
      idempotencyKey: loan.idempotencyKey,
      kind: 'reminder',
      event: 'overdue',
      status: 'overdue',
      summary: 'Reminder sent',
    },
  });
}
return results;`;

const errorLogCode = `const execution = $json.execution || {};
const workflow = $json.workflow || {};
const message = (execution.error && execution.error.message) ? String(execution.error.message).slice(0, 180) : 'Workflow failed';
console.error('LendLoop workflow error', {
  workflowName: workflow.name || 'unknown',
  executionId: execution.id || 'unknown',
  message,
});
return [{
  json: {
    workflowName: workflow.name || 'unknown',
    executionId: String(execution.id || Date.now()),
    message,
  },
}];`;

const signErrorCode = `const crypto = require('crypto');
const secret = $env.LENDLOOP_HMAC_SECRET;
const convex = $env.CONVEX_SITE_URL;
if (!secret || !convex) {
  return [{ json: { skipWriteBack: true, ...$json } }];
}
const rawBody = JSON.stringify({
  workflowName: $json.workflowName,
  executionId: $json.executionId,
  message: $json.message,
});
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = 'sha256=' + crypto.createHmac('sha256', secret).update(timestamp + '.' + rawBody).digest('hex');
return [{ json: { ...$json, skipWriteBack: false, rawBody, timestamp, signature } }];`;

function node(partial) {
  return {
    typeVersion: 1,
    position: [0, 0],
    ...partial,
  };
}

const requestNotification = {
  name: "LendLoop Request Notification",
  nodes: [
    node({
      id: "rn-webhook",
      name: "Request Webhook",
      type: "n8n-nodes-base.webhook",
      typeVersion: 2,
      position: [0, 300],
      webhookId: "lendloop-request-notification",
      parameters: {
        httpMethod: "POST",
        path: "lendloop-request",
        responseMode: "responseNode",
        options: { rawBody: true },
      },
    }),
    node({
      id: "rn-verify",
      name: "Verify HMAC",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [240, 300],
      parameters: { mode: "runOnceForAllItems", jsCode: verifyCode },
    }),
    node({
      id: "rn-if",
      name: "Signature valid?",
      type: "n8n-nodes-base.if",
      typeVersion: 2,
      position: [480, 300],
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
          conditions: [
            {
              id: "valid-check",
              leftValue: "={{ $json.valid }}",
              rightValue: true,
              operator: { type: "boolean", operation: "true", singleValue: true },
            },
          ],
          combinator: "and",
        },
      },
    }),
    node({
      id: "rn-401",
      name: "Reject unsigned",
      type: "n8n-nodes-base.respondToWebhook",
      typeVersion: 1.1,
      position: [720, 480],
      parameters: {
        respondWith: "json",
        responseBody: '={{ { "error": "Unauthorized", "reason": $json.reason } }}',
        options: { responseCode: 401 },
      },
    }),
    node({
      id: "rn-notify",
      name: "Notify recipient",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [720, 200],
      parameters: { mode: "runOnceForAllItems", jsCode: notifyCode },
    }),
    node({
      id: "rn-sign",
      name: "Sign write-back",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [960, 200],
      parameters: { mode: "runOnceForAllItems", jsCode: signWriteBackCode },
    }),
    node({
      id: "rn-write",
      name: "Write activity to Convex",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [1200, 200],
      retryOnFail: true,
      maxTries: 4,
      waitBetweenTries: 2000,
      parameters: {
        method: "POST",
        url: "={{ $env.CONVEX_SITE_URL }}/n8n/activity",
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "X-LendLoop-Signature", value: "={{ $json.signature }}" },
            { name: "X-LendLoop-Timestamp", value: "={{ $json.timestamp }}" },
          ],
        },
        sendBody: true,
        specifyBody: "string",
        body: "={{ $json.rawBody }}",
        contentType: "raw",
        rawContentType: "application/json",
        options: { timeout: 10000 },
      },
    }),
    node({
      id: "rn-200",
      name: "Acknowledge",
      type: "n8n-nodes-base.respondToWebhook",
      typeVersion: 1.1,
      position: [1440, 200],
      parameters: {
        respondWith: "json",
        responseBody: '={{ { "ok": true } }}',
        options: { responseCode: 200 },
      },
    }),
  ],
  connections: {
    "Request Webhook": { main: [[{ node: "Verify HMAC", type: "main", index: 0 }]] },
    "Verify HMAC": { main: [[{ node: "Signature valid?", type: "main", index: 0 }]] },
    "Signature valid?": {
      main: [
        [{ node: "Notify recipient", type: "main", index: 0 }],
        [{ node: "Reject unsigned", type: "main", index: 0 }],
      ],
    },
    "Notify recipient": { main: [[{ node: "Sign write-back", type: "main", index: 0 }]] },
    "Sign write-back": { main: [[{ node: "Write activity to Convex", type: "main", index: 0 }]] },
    "Write activity to Convex": { main: [[{ node: "Acknowledge", type: "main", index: 0 }]] },
  },
  settings: { executionOrder: "v1" },
};

const overdueReminders = {
  name: "LendLoop Overdue Reminders",
  nodes: [
    node({
      id: "or-schedule",
      name: "Daily 08:00",
      type: "n8n-nodes-base.scheduleTrigger",
      typeVersion: 1.2,
      position: [0, 200],
      parameters: {
        rule: { interval: [{ field: "cronExpression", expression: "0 8 * * *" }] },
      },
    }),
    node({
      id: "or-manual",
      name: "Run manually",
      type: "n8n-nodes-base.manualTrigger",
      typeVersion: 1,
      position: [0, 400],
      parameters: {},
    }),
    node({
      id: "or-sign-get",
      name: "Sign overdue fetch",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [240, 300],
      parameters: { mode: "runOnceForAllItems", jsCode: signGetCode },
    }),
    node({
      id: "or-fetch",
      name: "Fetch overdue loans",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [480, 300],
      retryOnFail: true,
      maxTries: 4,
      waitBetweenTries: 2000,
      parameters: {
        method: "GET",
        url: "={{ $env.CONVEX_SITE_URL }}/n8n/overdue-loans",
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "X-LendLoop-Signature", value: "={{ $json.signature }}" },
            { name: "X-LendLoop-Timestamp", value: "={{ $json.timestamp }}" },
          ],
        },
        options: { timeout: 10000 },
      },
    }),
    node({
      id: "or-expand",
      name: "Expand loans",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [720, 300],
      parameters: { mode: "runOnceForAllItems", jsCode: expandLoansCode },
    }),
    node({
      id: "or-if-empty",
      name: "Has loans?",
      type: "n8n-nodes-base.if",
      typeVersion: 2,
      position: [960, 300],
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
          conditions: [
            {
              id: "empty-check",
              leftValue: "={{ $json.empty }}",
              rightValue: true,
              operator: { type: "boolean", operation: "false", singleValue: true },
            },
          ],
          combinator: "and",
        },
      },
    }),
    node({
      id: "or-sign-claim",
      name: "Sign claim",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [1200, 200],
      parameters: { mode: "runOnceForAllItems", jsCode: signClaimCode },
    }),
    node({
      id: "or-claim",
      name: "Claim reminder",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [1440, 200],
      retryOnFail: true,
      maxTries: 4,
      waitBetweenTries: 2000,
      parameters: {
        method: "POST",
        url: "={{ $env.CONVEX_SITE_URL }}/n8n/reminder-claim",
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "X-LendLoop-Signature", value: "={{ $json.signature }}" },
            { name: "X-LendLoop-Timestamp", value: "={{ $json.timestamp }}" },
          ],
        },
        sendBody: true,
        specifyBody: "string",
        body: "={{ $json.rawBody }}",
        contentType: "raw",
        rawContentType: "application/json",
        options: { timeout: 10000 },
      },
    }),
    node({
      id: "or-merge-claim",
      name: "Merge claim result",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [1680, 200],
      parameters: { mode: "runOnceForAllItems", jsCode: mergeClaimCode },
    }),
    node({
      id: "or-if-claimed",
      name: "Claimed?",
      type: "n8n-nodes-base.if",
      typeVersion: 2,
      position: [1920, 200],
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
          conditions: [
            {
              id: "claimed-check",
              leftValue: "={{ $json.claimed }}",
              rightValue: true,
              operator: { type: "boolean", operation: "true", singleValue: true },
            },
          ],
          combinator: "and",
        },
      },
    }),
    node({
      id: "or-notify",
      name: "Send reminder",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [2160, 120],
      parameters: { mode: "runOnceForAllItems", jsCode: reminderNotifyCode },
    }),
    node({
      id: "or-sign-write",
      name: "Sign reminder write-back",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [2400, 120],
      parameters: { mode: "runOnceForAllItems", jsCode: signWriteBackCode },
    }),
    node({
      id: "or-write",
      name: "Write reminder status",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [2640, 120],
      retryOnFail: true,
      maxTries: 4,
      waitBetweenTries: 2000,
      parameters: {
        method: "POST",
        url: "={{ $env.CONVEX_SITE_URL }}/n8n/activity",
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "X-LendLoop-Signature", value: "={{ $json.signature }}" },
            { name: "X-LendLoop-Timestamp", value: "={{ $json.timestamp }}" },
          ],
        },
        sendBody: true,
        specifyBody: "string",
        body: "={{ $json.rawBody }}",
        contentType: "raw",
        rawContentType: "application/json",
        options: { timeout: 10000 },
      },
    }),
  ],
  connections: {
    "Daily 08:00": { main: [[{ node: "Sign overdue fetch", type: "main", index: 0 }]] },
    "Run manually": { main: [[{ node: "Sign overdue fetch", type: "main", index: 0 }]] },
    "Sign overdue fetch": { main: [[{ node: "Fetch overdue loans", type: "main", index: 0 }]] },
    "Fetch overdue loans": { main: [[{ node: "Expand loans", type: "main", index: 0 }]] },
    "Expand loans": { main: [[{ node: "Has loans?", type: "main", index: 0 }]] },
    "Has loans?": {
      main: [
        [{ node: "Sign claim", type: "main", index: 0 }],
        [],
      ],
    },
    "Sign claim": { main: [[{ node: "Claim reminder", type: "main", index: 0 }]] },
    "Claim reminder": { main: [[{ node: "Merge claim result", type: "main", index: 0 }]] },
    "Merge claim result": { main: [[{ node: "Claimed?", type: "main", index: 0 }]] },
    "Claimed?": {
      main: [
        [{ node: "Send reminder", type: "main", index: 0 }],
        [],
      ],
    },
    "Send reminder": { main: [[{ node: "Sign reminder write-back", type: "main", index: 0 }]] },
    "Sign reminder write-back": { main: [[{ node: "Write reminder status", type: "main", index: 0 }]] },
  },
  settings: { executionOrder: "v1" },
};

const errorWorkflow = {
  name: "LendLoop Error Workflow",
  nodes: [
    node({
      id: "er-trigger",
      name: "Error Trigger",
      type: "n8n-nodes-base.errorTrigger",
      typeVersion: 1,
      position: [0, 300],
      parameters: {},
    }),
    node({
      id: "er-log",
      name: "Log sanitized error",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [240, 300],
      parameters: { mode: "runOnceForAllItems", jsCode: errorLogCode },
    }),
    node({
      id: "er-sign",
      name: "Sign error write-back",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [480, 300],
      parameters: { mode: "runOnceForAllItems", jsCode: signErrorCode },
    }),
    node({
      id: "er-if",
      name: "Can report?",
      type: "n8n-nodes-base.if",
      typeVersion: 2,
      position: [720, 300],
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
          conditions: [
            {
              id: "skip-check",
              leftValue: "={{ $json.skipWriteBack }}",
              rightValue: true,
              operator: { type: "boolean", operation: "false", singleValue: true },
            },
          ],
          combinator: "and",
        },
      },
    }),
    node({
      id: "er-write",
      name: "Report error to Convex",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [960, 200],
      retryOnFail: true,
      maxTries: 3,
      waitBetweenTries: 2000,
      parameters: {
        method: "POST",
        url: "={{ $env.CONVEX_SITE_URL }}/n8n/workflow-error",
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "X-LendLoop-Signature", value: "={{ $json.signature }}" },
            { name: "X-LendLoop-Timestamp", value: "={{ $json.timestamp }}" },
          ],
        },
        sendBody: true,
        specifyBody: "string",
        body: "={{ $json.rawBody }}",
        contentType: "raw",
        rawContentType: "application/json",
        options: { timeout: 10000 },
      },
    }),
  ],
  connections: {
    "Error Trigger": { main: [[{ node: "Log sanitized error", type: "main", index: 0 }]] },
    "Log sanitized error": { main: [[{ node: "Sign error write-back", type: "main", index: 0 }]] },
    "Sign error write-back": { main: [[{ node: "Can report?", type: "main", index: 0 }]] },
    "Can report?": {
      main: [
        [{ node: "Report error to Convex", type: "main", index: 0 }],
        [],
      ],
    },
  },
  settings: { executionOrder: "v1" },
};

writeFileSync(
  join(outDir, "request-notification.json"),
  JSON.stringify(requestNotification, null, 2) + "\n",
);
writeFileSync(
  join(outDir, "overdue-reminders.json"),
  JSON.stringify(overdueReminders, null, 2) + "\n",
);
writeFileSync(
  join(outDir, "error-workflow.json"),
  JSON.stringify(errorWorkflow, null, 2) + "\n",
);

console.log("Wrote n8n workflow JSON files");
