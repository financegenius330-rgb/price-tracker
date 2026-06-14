import nodemailer from "nodemailer";

export interface AlertPayload {
  productName: string;
  productUrl: string;
  appUrl?: string;
  oldPrice: number;
  newPrice: number;
  currency: string;
  reason: string;
}

/**
 * Send an alert through every configured channel. Channels are optional and
 * independent — if none are configured the alert is logged to the console so
 * the MVP still "works" out of the box. Add channels by extending this file.
 */
export async function sendAlert(payload: AlertPayload): Promise<void> {
  const tasks: Promise<unknown>[] = [];
  let delivered = false;

  if (process.env.SMTP_HOST && process.env.ALERT_TO) {
    tasks.push(sendEmail(payload));
    delivered = true;
  }
  if (process.env.WEBHOOK_URL) {
    tasks.push(sendWebhook(payload));
    delivered = true;
  }

  if (!delivered) {
    console.log(
      `[ALERT] ${payload.productName}: ${formatMoney(
        payload.oldPrice,
        payload.currency
      )} -> ${formatMoney(payload.newPrice, payload.currency)} — ${payload.reason}`
    );
    return;
  }

  await Promise.allSettled(tasks);
}

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency }).format(
      value
    );
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

async function sendEmail(p: AlertPayload): Promise<void> {
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });

  await transport.sendMail({
    from: process.env.ALERT_FROM || "Price Tracker <alerts@example.com>",
    to: process.env.ALERT_TO,
    subject: `💸 Price drop: ${p.productName}`,
    html: `
      <div style="font-family:system-ui,sans-serif;max-width:480px">
        <h2>Price drop alert</h2>
        <p><strong>${escapeHtml(p.productName)}</strong></p>
        <p style="font-size:18px">
          <span style="text-decoration:line-through;color:#888">
            ${formatMoney(p.oldPrice, p.currency)}
          </span>
          &rarr;
          <strong style="color:#16a34a">${formatMoney(
            p.newPrice,
            p.currency
          )}</strong>
        </p>
        <p style="color:#555">${escapeHtml(p.reason)}</p>
        <p><a href="${p.productUrl}">View product &rarr;</a></p>
      </div>`,
  });
}

async function sendWebhook(p: AlertPayload): Promise<void> {
  // Generic JSON + a Slack/Discord-friendly "text" field.
  await fetch(process.env.WEBHOOK_URL as string, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: `💸 ${p.productName}: ${formatMoney(
        p.oldPrice,
        p.currency
      )} → ${formatMoney(p.newPrice, p.currency)} (${p.reason})\n${p.productUrl}`,
      ...p,
    }),
  });
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string)
  );
}
