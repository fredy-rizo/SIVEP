// ============================================================================
// SERVICIO DE NOTIFICACIONES — SIVEP
// ----------------------------------------------------------------------------
// REGLA DE ORO: una notificación NUNCA puede tumbar una compra.
//   - Los avisos se insertan en la tabla `notifications` (bandeja de salida).
//   - El envío real por SMTP lo hace un worker aparte, después del commit.
//   - Si el correo falla, se reintenta sin afectar la venta ni el inventario.
//
// Hay dos públicos:
//   - Comprador (audience='customer'): solo correo, porque no tiene cuenta.
//   - Personal (audience='staff'): campana interna + correo.
// ============================================================================

import { createHash } from "crypto";
import pool from "../config/database.js";
import {
  getSmtpConfig,
  getTransporter,
  isMailConfigured,
} from "../config/mailer.js";

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 20;
const WORKER_INTERVAL_MS = 30_000;

let workerTimer = null;
let processing = false;

// ---------------------------------------------------------------------------
// Utilidades de formato
// ---------------------------------------------------------------------------

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoney(value) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatQuantity(value) {
  const number = Number(value || 0);
  return Number.isInteger(number)
    ? String(number)
    : String(number).replace(/\.?0+$/, "");
}

function isValidEmail(value) {
  const email = String(value || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Correo de contacto que aparece en los mensajes. En pruebas se deja el buzón
// técnico (siveptech@gmail.com) para no escribirle todavía al correo de la
// granja. En producción basta con definir NOTIFICATION_CONTACT_EMAIL.
function contactEmail() {
  const configured = String(
    process.env.NOTIFICATION_CONTACT_EMAIL || "",
  ).trim();
  if (configured) return configured;
  return getSmtpConfig().user;
}

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function appUrl(path = "/") {
  const base = String(
    process.env.PUBLIC_APP_URL || "http://localhost:5173",
  ).replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

function dedupeKey(parts) {
  const raw = parts.filter(Boolean).join("|");
  return createHash("sha1").update(raw).digest("hex");
}

function itemsTable(items = []) {
  if (!items.length) return "";
  const rows = items
    .map((item) => {
      const label = item.variant_name
        ? `${item.description || item.product_name || "Producto"} · ${item.variant_name}`
        : item.description || item.product_name || "Producto";
      return `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;color:#4A4A4A">${escapeHtml(label)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:center;color:#4A4A4A">${escapeHtml(formatQuantity(item.quantity))} ${escapeHtml(item.unit_label || item.product_unit || "")}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;color:#4A4A4A;white-space:nowrap">${escapeHtml(formatMoney(item.total))}</td>
      </tr>`;
    })
    .join("");
  return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:12px 0;font-size:13px">
    <thead>
      <tr>
        <th style="text-align:left;padding-bottom:6px;color:#6B6B6B;font-weight:600">Producto</th>
        <th style="text-align:center;padding-bottom:6px;color:#6B6B6B;font-weight:600">Cantidad</th>
        <th style="text-align:right;padding-bottom:6px;color:#6B6B6B;font-weight:600">Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function codeBox(label, code) {
  return `<div style="text-align:center;background:#fdf2f5;border:2px dashed #8B1E3F;border-radius:12px;padding:16px;margin:18px 0">
    <div style="font-size:12px;color:#6B6B6B;margin-bottom:4px">${escapeHtml(label)}</div>
    <div style="font-size:26px;font-weight:800;letter-spacing:5px;color:#8B1E3F">${escapeHtml(code)}</div>
  </div>`;
}

function renderLayout(title, bodyHtml) {
  const contact = contactEmail();
  return `<!doctype html>
<html lang="es">
<body style="margin:0;padding:0;background:#F8F9FA">
  <div style="background:#F8F9FA;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden">
      <div style="background:#8B1E3F;padding:20px 24px;color:#ffffff">
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;opacity:.85">SIVEP · Granja El Cairo</div>
        <div style="font-size:20px;font-weight:700;margin-top:4px">${escapeHtml(title)}</div>
      </div>
      <div style="padding:24px;color:#4A4A4A;font-size:14px;line-height:1.6">
        ${bodyHtml}
      </div>
      <div style="padding:16px 24px;background:#F8F9FA;color:#6B6B6B;font-size:12px;line-height:1.5">
        Granja El Cairo · Universidad Nacional de Colombia, Sede Orinoquía<br />
        Dudas o reclamos: <a href="mailto:${escapeHtml(contact)}" style="color:#8B1E3F">${escapeHtml(contact)}</a>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function itemsText(items = []) {
  return items
    .map((item) => {
      const label = item.variant_name
        ? `${item.description || item.product_name || "Producto"} · ${item.variant_name}`
        : item.description || item.product_name || "Producto";
      return `- ${label}: ${formatQuantity(item.quantity)} ${item.unit_label || item.product_unit || ""} — ${formatMoney(item.total)}`;
    })
    .join("\n");
}

// ---------------------------------------------------------------------------
// Inserción en la bandeja de salida
// ---------------------------------------------------------------------------

async function insertNotification(executor, row) {
  const key = row.dedupeKey
    ? dedupeKey([
        row.eventType,
        row.organizationId,
        row.relatedType,
        row.relatedId,
        row.channel,
        row.recipientEmail || row.recipientUserId,
      ])
    : null;

  const [result] = await executor.query(
    `INSERT INTO notifications
       (organization_id, audience, channel, event_type, recipient_email,
        recipient_user_id, subject, body_text, body_html, link, related_type,
        related_id, dedupe_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      row.organizationId,
      row.audience,
      row.channel,
      row.eventType,
      row.recipientEmail || null,
      row.recipientUserId || null,
      row.subject,
      row.text || null,
      row.html || null,
      row.link || null,
      row.relatedType || null,
      row.relatedId || null,
      key,
    ],
  );

  // insertId 0 significa que la clave única ya existía (reenvío): no se duplica.
  return result.insertId || null;
}

// Encola un correo para el comprador. Si no hay email válido, no hace nada.
export async function queueCustomerEmail(executor, options) {
  const email = normalizeEmail(options.email);
  if (!isValidEmail(email)) return null;

  return insertNotification(executor, {
    organizationId: options.organizationId,
    audience: "customer",
    channel: "email",
    eventType: options.eventType,
    recipientEmail: email,
    subject: options.subject,
    text: options.text,
    html: options.html,
    link: options.link,
    relatedType: options.relatedType,
    relatedId: options.relatedId,
    dedupeKey: true,
  });
}

// Encola el aviso para todo el personal activo de la organización:
//   - una fila in_app por usuario (campana),
//   - una fila email por correo (sin repetir direcciones).
// `includeEmail = false` deja solo la campana (eventos informativos).
export async function queueStaffNotifications(executor, options) {
  const [users] = await executor.query(
    `SELECT id, email
     FROM users
     WHERE organization_id = ? AND is_active = TRUE
     ORDER BY id`,
    [options.organizationId],
  );

  const extraEmails = String(process.env.STAFF_NOTIFICATION_EMAILS || "")
    .split(",")
    .map((value) => normalizeEmail(value))
    .filter(isValidEmail);

  const emailed = new Set();
  const targets = [];

  for (const user of users) {
    targets.push({ channel: "in_app", userId: user.id });
    const email = normalizeEmail(user.email);
    if (
      options.includeEmail !== false &&
      isValidEmail(email) &&
      !emailed.has(email)
    ) {
      emailed.add(email);
      targets.push({ channel: "email", email });
    }
  }

  if (options.includeEmail !== false) {
    for (const email of extraEmails) {
      if (!emailed.has(email)) {
        emailed.add(email);
        targets.push({ channel: "email", email });
      }
    }
  }

  let created = 0;
  for (const target of targets) {
    const id = await insertNotification(executor, {
      organizationId: options.organizationId,
      audience: "staff",
      channel: target.channel,
      eventType: options.eventType,
      recipientEmail: target.email,
      recipientUserId: target.userId,
      subject: options.subject,
      text: options.text,
      html: options.html,
      link: options.link,
      relatedType: options.relatedType,
      relatedId: options.relatedId,
      dedupeKey: true,
    });
    if (id) created += 1;
  }
  return created;
}

// Envoltorio seguro: cualquier error de notificación se registra, pero no se
// propaga a la operación de negocio que ya terminó correctamente.
async function safeNotify(label, fn) {
  try {
    await fn();
  } catch (error) {
    console.error(
      `No se pudo encolar la notificación "${label}":`,
      error.message,
    );
  }
}

// ---------------------------------------------------------------------------
// Eventos de negocio
// ---------------------------------------------------------------------------

export async function notifyOnlinePurchase(executor, organizationId, sale) {
  const {
    saleId,
    invoiceNumber,
    pickupCode,
    total,
    customer = {},
    items = [],
  } = sale;

  const customerName = customer.full_name || "Comprador";

  const staffText = [
    `Se registró una nueva compra en línea.`,
    ``,
    `Factura: ${invoiceNumber}`,
    `Código de reclamo: ${pickupCode}`,
    `Comprador: ${customerName}`,
    `Documento: ${customer.document_type || ""} ${customer.document_number || ""}`,
    `Total pagado: ${formatMoney(total)}`,
    ``,
    `Productos:`,
    itemsText(items),
    ``,
    `Revisa la venta en el panel: ${appUrl("/ventas")}`,
  ].join("\n");

  const staffHtml = renderLayout(
    "Nueva compra en línea",
    `<p style="margin:0 0 12px">Se registró una nueva compra pagada en la pasarela de la UNAL.</p>
     ${codeBox("Código de reclamo", pickupCode)}
     <p style="margin:0 0 4px"><strong>Factura:</strong> ${escapeHtml(invoiceNumber)}</p>
     <p style="margin:0 0 4px"><strong>Comprador:</strong> ${escapeHtml(customerName)}</p>
     <p style="margin:0 0 4px"><strong>Documento:</strong> ${escapeHtml(customer.document_type || "")} ${escapeHtml(customer.document_number || "")}</p>
     <p style="margin:0 0 4px"><strong>Total pagado:</strong> ${escapeHtml(formatMoney(total))}</p>
     ${itemsTable(items)}
     <p style="margin:18px 0 0"><a href="${appUrl("/ventas")}" style="display:inline-block;background:#8B1E3F;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Ver la venta en el panel</a></p>`,
  );

  await safeNotify("compra en línea / personal", () =>
    queueStaffNotifications(executor, {
      organizationId,
      eventType: "purchase_online",
      subject: `Nueva compra en línea · ${invoiceNumber} · ${formatMoney(total)}`,
      text: staffText,
      html: staffHtml,
      link: "/ventas",
      relatedType: "sale",
      relatedId: saleId,
      includeEmail: true,
    }),
  );

  const buyerText = [
    `Hola ${customerName},`,
    ``,
    `Tu compra en la Granja El Cairo quedó registrada.`,
    ``,
    `Código de reclamo: ${pickupCode}`,
    `Factura: ${invoiceNumber}`,
    `Total: ${formatMoney(total)}`,
    ``,
    `Productos:`,
    itemsText(items),
    ``,
    `Presenta este código cuando vayas a recoger tus productos.`,
    `Si tienes dudas, escribe a ${contactEmail()}.`,
  ].join("\n");

  const buyerHtml = renderLayout(
    "¡Tu compra quedó registrada!",
    `<p style="margin:0 0 12px">Hola ${escapeHtml(customerName)}, recibimos tu compra y ya está registrada en el sistema.</p>
     ${codeBox("Tu código de reclamo", pickupCode)}
     <p style="margin:0 0 4px"><strong>Factura:</strong> ${escapeHtml(invoiceNumber)}</p>
     <p style="margin:0 0 4px"><strong>Total:</strong> ${escapeHtml(formatMoney(total))}</p>
     ${itemsTable(items)}
     <p style="margin:16px 0 0">Presenta este código cuando vayas a recoger tus productos.</p>`,
  );

  await safeNotify("compra en línea / comprador", () =>
    queueCustomerEmail(executor, {
      organizationId,
      email: customer.email,
      eventType: "purchase_online",
      subject: `Tu compra quedó registrada · ${pickupCode}`,
      text: buyerText,
      html: buyerHtml,
      link: "/",
      relatedType: "sale",
      relatedId: saleId,
    }),
  );
}

export async function notifyCashClaimCreated(executor, organizationId, claim) {
  const {
    claimId,
    claimCode,
    cashReceiptCode,
    fullName,
    documentType,
    documentNumber,
    declaredTotal,
    computedTotal,
    email,
    items = [],
  } = claim;

  const staffText = [
    `Llegó una nueva solicitud de compra en efectivo.`,
    ``,
    `Solicitud: ${claimCode}`,
    `Código de caja: ${cashReceiptCode}`,
    `Comprador: ${fullName}`,
    `Documento: ${documentType || ""} ${documentNumber || ""}`,
    `Valor declarado: ${formatMoney(declaredTotal)}`,
    `Total del catálogo: ${formatMoney(computedTotal)}`,
    ``,
    `Productos:`,
    itemsText(items),
    ``,
    `Revísala y valídala en: ${appUrl("/efectivo")}`,
  ].join("\n");

  const staffHtml = renderLayout(
    "Nueva solicitud de efectivo",
    `<p style="margin:0 0 12px">Llegó una solicitud que necesita validación manual del recibo de caja.</p>
     ${codeBox("Código de la solicitud", claimCode)}
     <p style="margin:0 0 4px"><strong>Código de caja:</strong> ${escapeHtml(cashReceiptCode)}</p>
     <p style="margin:0 0 4px"><strong>Comprador:</strong> ${escapeHtml(fullName)}</p>
     <p style="margin:0 0 4px"><strong>Documento:</strong> ${escapeHtml(documentType || "")} ${escapeHtml(documentNumber || "")}</p>
     <p style="margin:0 0 4px"><strong>Valor declarado:</strong> ${escapeHtml(formatMoney(declaredTotal))}</p>
     <p style="margin:0 0 4px"><strong>Total del catálogo:</strong> ${escapeHtml(formatMoney(computedTotal))}</p>
     ${itemsTable(items)}
     <p style="margin:18px 0 0"><a href="${appUrl("/efectivo")}" style="display:inline-block;background:#8B1E3F;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Revisar la solicitud</a></p>`,
  );

  await safeNotify("solicitud efectivo / personal", () =>
    queueStaffNotifications(executor, {
      organizationId,
      eventType: "cash_claim_created",
      subject: `Nueva solicitud de efectivo · ${claimCode}`,
      text: staffText,
      html: staffHtml,
      link: "/efectivo",
      relatedType: "cash_claim",
      relatedId: claimId,
      includeEmail: true,
    }),
  );

  const buyerText = [
    `Hola ${fullName},`,
    ``,
    `Recibimos tu solicitud de compra en efectivo.`,
    ``,
    `Código de seguimiento: ${claimCode}`,
    `Código de caja: ${cashReceiptCode}`,
    `Total del catálogo: ${formatMoney(computedTotal)}`,
    `Valor declarado: ${formatMoney(declaredTotal)}`,
    ``,
    `Estado: pendiente de validación.`,
    `Un administrador revisará tu recibo antes de descontar el inventario.`,
    ``,
    `Puedes consultar el estado con tu código y tu documento en:`,
    appUrl("/formulario-compra/efectivo"),
  ].join("\n");

  const buyerHtml = renderLayout(
    "Recibimos tu solicitud",
    `<p style="margin:0 0 12px">Hola ${escapeHtml(fullName)}, tu solicitud de compra en efectivo quedó registrada.</p>
     ${codeBox("Código de seguimiento", claimCode)}
     <p style="margin:0 0 4px"><strong>Código de caja:</strong> ${escapeHtml(cashReceiptCode)}</p>
     <p style="margin:0 0 4px"><strong>Total del catálogo:</strong> ${escapeHtml(formatMoney(computedTotal))}</p>
     <p style="margin:12px 0 0;background:#fff8e1;border:1px solid #f0d58a;border-radius:8px;padding:12px">
       <strong>Estado: pendiente.</strong> Un administrador revisará tu recibo antes de descontar el inventario.
     </p>
     <p style="margin:16px 0 0"><a href="${appUrl("/formulario-compra/efectivo")}" style="display:inline-block;background:#8B1E3F;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Consultar el estado</a></p>`,
  );

  await safeNotify("solicitud efectivo / comprador", () =>
    queueCustomerEmail(executor, {
      organizationId,
      email,
      eventType: "cash_claim_created",
      subject: `Recibimos tu solicitud · ${claimCode}`,
      text: buyerText,
      html: buyerHtml,
      link: "/formulario-compra/efectivo",
      relatedType: "cash_claim",
      relatedId: claimId,
    }),
  );
}

export async function notifyCashClaimReviewed(
  executor,
  organizationId,
  claim,
  result,
) {
  const { claimId, claimCode, fullName, email, cashReceiptCode } = claim;
  const approved = result.approved;
  const reason = result.reason || "";
  const invoiceNumber = result.invoiceNumber || "";

  const staffText = approved
    ? `La solicitud ${claimCode} fue aprobada. Se creó la venta ${invoiceNumber} y se descontó el inventario.`
    : `La solicitud ${claimCode} fue rechazada. Motivo: ${reason}`;

  const staffHtml = renderLayout(
    approved
      ? "Solicitud de efectivo aprobada"
      : "Solicitud de efectivo rechazada",
    approved
      ? `<p style="margin:0 0 12px">La solicitud de <strong>${escapeHtml(fullName)}</strong> fue aprobada.</p>
         ${codeBox("Código de reclamo", claimCode)}
         <p style="margin:0 0 4px"><strong>Factura:</strong> ${escapeHtml(invoiceNumber)}</p>
         <p style="margin:0 0 4px"><strong>Código de caja:</strong> ${escapeHtml(cashReceiptCode || "")}</p>
         <p style="margin:0 0 4px"><strong>Resultado:</strong> venta registrada, stock descontado y entrega marcada como realizada.</p>`
      : `<p style="margin:0 0 12px">La solicitud de <strong>${escapeHtml(fullName)}</strong> fue rechazada.</p>
         ${codeBox("Código de la solicitud", claimCode)}
         <p style="margin:0 0 4px"><strong>Motivo:</strong> ${escapeHtml(reason)}</p>`,
  );

  await safeNotify("revisión efectivo / personal", () =>
    queueStaffNotifications(executor, {
      organizationId,
      eventType: approved ? "cash_claim_approved" : "cash_claim_rejected",
      subject: approved
        ? `Solicitud aprobada · ${claimCode}`
        : `Solicitud rechazada · ${claimCode}`,
      text: staffText,
      html: staffHtml,
      link: "/efectivo",
      relatedType: "cash_claim",
      relatedId: claimId,
      includeEmail: false,
    }),
  );

  const buyerText = approved
    ? [
        `Hola ${fullName},`,
        ``,
        `Tu solicitud de compra en efectivo fue aprobada.`,
        ``,
        `Código de reclamo: ${claimCode}`,
        `Factura: ${invoiceNumber}`,
        `Código de caja: ${cashReceiptCode || ""}`,
        ``,
        `Ya puedes reclamar tus productos presentando este código.`,
        `Si tienes dudas, escribe a ${contactEmail()}.`,
      ].join("\n")
    : [
        `Hola ${fullName},`,
        ``,
        `Tu solicitud ${claimCode} fue rechazada.`,
        ``,
        `Motivo: ${reason}`,
        ``,
        `Si crees que es un error, comunícate con la granja:`,
        `${contactEmail()}`,
      ].join("\n");

  const buyerHtml = approved
    ? renderLayout(
        "¡Tu solicitud fue aprobada!",
        `<p style="margin:0 0 12px">Hola ${escapeHtml(fullName)}, tu compra en efectivo fue validada.</p>
         ${codeBox("Tu código de reclamo", claimCode)}
         <p style="margin:0 0 4px"><strong>Factura:</strong> ${escapeHtml(invoiceNumber)}</p>
         <p style="margin:0 0 4px"><strong>Código de caja:</strong> ${escapeHtml(cashReceiptCode || "")}</p>
         <p style="margin:16px 0 0">Ya puedes reclamar tus productos presentando este código.</p>`,
      )
    : renderLayout(
        "Tu solicitud fue rechazada",
        `<p style="margin:0 0 12px">Hola ${escapeHtml(fullName)}, revisamos tu solicitud <strong>${escapeHtml(claimCode)}</strong> y no pudo ser aprobada.</p>
         <p style="margin:0 0 4px"><strong>Motivo:</strong> ${escapeHtml(reason)}</p>
         <p style="margin:16px 0 0">Si crees que es un error, escríbenos a <a href="mailto:${escapeHtml(contactEmail())}" style="color:#8B1E3F">${escapeHtml(contactEmail())}</a>.</p>`,
      );

  await safeNotify("revisión efectivo / comprador", () =>
    queueCustomerEmail(executor, {
      organizationId,
      email,
      eventType: approved ? "cash_claim_approved" : "cash_claim_rejected",
      subject: approved
        ? `Tu solicitud fue aprobada · ${claimCode}`
        : `Tu solicitud fue rechazada · ${claimCode}`,
      text: buyerText,
      html: buyerHtml,
      link: "/formulario-compra/efectivo",
      relatedType: "cash_claim",
      relatedId: claimId,
    }),
  );
}

export async function notifyDirectSale(executor, organizationId, sale) {
  const { saleId, invoiceNumber, total, customer = {}, items = [] } = sale;
  const customerName = customer.full_name || "Cliente";

  const staffText = [
    `Se registró una venta directa.`,
    ``,
    `Factura: ${invoiceNumber}`,
    `Cliente: ${customerName}`,
    `Total: ${formatMoney(total)}`,
    ``,
    `Productos:`,
    itemsText(items),
  ].join("\n");

  const staffHtml = renderLayout(
    "Nueva venta registrada",
    `<p style="margin:0 0 12px">Se registró una venta directa en el panel.</p>
     <p style="margin:0 0 4px"><strong>Factura:</strong> ${escapeHtml(invoiceNumber)}</p>
     <p style="margin:0 0 4px"><strong>Cliente:</strong> ${escapeHtml(customerName)}</p>
     <p style="margin:0 0 4px"><strong>Total:</strong> ${escapeHtml(formatMoney(total))}</p>
     ${itemsTable(items)}
     <p style="margin:18px 0 0"><a href="${appUrl("/ventas")}" style="display:inline-block;background:#8B1E3F;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Ver la venta</a></p>`,
  );

  await safeNotify("venta directa / personal", () =>
    queueStaffNotifications(executor, {
      organizationId,
      eventType: "sale_direct",
      subject: `Nueva venta · ${invoiceNumber} · ${formatMoney(total)}`,
      text: staffText,
      html: staffHtml,
      link: "/ventas",
      relatedType: "sale",
      relatedId: saleId,
      includeEmail: true,
    }),
  );

  // Si el cliente tiene correo registrado, también se le confirma su compra.
  if (isValidEmail(customer.email)) {
    const buyerText = [
      `Hola ${customerName},`,
      ``,
      `Tu compra en la Granja El Cairo quedó registrada.`,
      ``,
      `Factura: ${invoiceNumber}`,
      `Código de reclamo: ${sale.pickupCode || ""}`,
      `Total: ${formatMoney(total)}`,
      ``,
      `Productos:`,
      itemsText(items),
    ].join("\n");

    const buyerHtml = renderLayout(
      "¡Tu compra quedó registrada!",
      `<p style="margin:0 0 12px">Hola ${escapeHtml(customerName)}, registramos tu compra.</p>
       ${sale.pickupCode ? codeBox("Tu código de reclamo", sale.pickupCode) : ""}
       <p style="margin:0 0 4px"><strong>Factura:</strong> ${escapeHtml(invoiceNumber)}</p>
       <p style="margin:0 0 4px"><strong>Total:</strong> ${escapeHtml(formatMoney(total))}</p>
       ${itemsTable(items)}`,
    );

    await safeNotify("venta directa / comprador", () =>
      queueCustomerEmail(executor, {
        organizationId,
        email: customer.email,
        eventType: "sale_direct",
        subject: `Tu compra quedó registrada · ${invoiceNumber}`,
        text: buyerText,
        html: buyerHtml,
        link: "/",
        relatedType: "sale",
        relatedId: saleId,
      }),
    );
  }
}

// ---------------------------------------------------------------------------
// Worker de envío
// ---------------------------------------------------------------------------

export async function processPendingEmails() {
  if (processing) return;

  if (!isMailConfigured()) {
    // Sin credenciales no tiene sentido acumular correos para siempre. Se
    // marcan como omitidos y la campana interna sigue funcionando.
    await pool.query(
      `UPDATE notifications
       SET status = 'omitido', last_error = 'SMTP no configurado'
       WHERE channel = 'email' AND status = 'pendiente'`,
    );
    return;
  }

  processing = true;
  try {
    const [rows] = await pool.query(
      `SELECT * FROM notifications
       WHERE channel = 'email' AND status = 'pendiente'
       ORDER BY id ASC
       LIMIT ?`,
      [BATCH_SIZE],
    );

    if (rows.length === 0) return;

    const transporter = getTransporter();
    const { from, replyTo, customerBcc } = getSmtpConfig();

    for (const row of rows) {
      const [claim] = await pool.query(
        `UPDATE notifications
         SET status = 'enviando', attempts = attempts + 1
         WHERE id = ? AND status = 'pendiente'`,
        [row.id],
      );
      if (claim.affectedRows === 0) continue;

      try {
        await transporter.sendMail({
          from,
          to: row.recipient_email,
          replyTo: replyTo || undefined,
          bcc:
            row.audience === "customer" && customerBcc
              ? customerBcc
              : undefined,
          subject: row.subject,
          text: row.body_text || undefined,
          html: row.body_html || undefined,
        });

        await pool.query(
          `UPDATE notifications
           SET status = 'enviado', sent_at = CURRENT_TIMESTAMP, last_error = NULL
           WHERE id = ?`,
          [row.id],
        );
      } catch (error) {
        const attempts = Number(row.attempts) + 1;
        const status = attempts >= MAX_ATTEMPTS ? "error" : "pendiente";
        await pool.query(
          `UPDATE notifications SET status = ?, last_error = ? WHERE id = ?`,
          [status, String(error?.message || error).slice(0, 2000), row.id],
        );
        console.error(
          `No se pudo enviar la notificación ${row.id} (intento ${attempts}):`,
          error.message,
        );
      }
    }
  } finally {
    processing = false;
  }
}

export function startNotificationWorker() {
  if (workerTimer) return;

  const run = () => {
    processPendingEmails().catch((error) => {
      console.error("Error en el worker de notificaciones:", error.message);
    });
  };

  // Se ejecuta al arrancar para vaciar lo que haya quedado pendiente.
  run();
  workerTimer = setInterval(run, WORKER_INTERVAL_MS);
  workerTimer.unref?.();
}

export function stopNotificationWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}
