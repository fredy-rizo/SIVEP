// ============================================================================
// CONFIGURACIÓN SMTP
// ----------------------------------------------------------------------------
// Compatible con cualquier proveedor que hable SMTP (Brevo, Gmail, el SMTP
// institucional de la UNAL, etc.). Si faltan las credenciales, el sistema no
// intenta enviar: las notificaciones internas siguen funcionando y los correos
// quedan marcados como omitidos.
// ============================================================================

import nodemailer from "nodemailer";

let transporter = null;

export function getSmtpConfig() {
  const host = String(process.env.SMTP_HOST || "").trim();
  const user = String(process.env.SMTP_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || "").trim();
  const port = Number(process.env.SMTP_PORT) || 587;

  return {
    host,
    user,
    pass,
    port,
    secure: String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465,
    // Si no se define SMTP_FROM se usa la misma cuenta autenticada. Así basta
    // con configurar host, usuario y contraseña.
    from: String(process.env.SMTP_FROM || "").trim() || user,
    // Opcional: las respuestas del comprador pueden ir a otro correo (por
    // ejemplo, el de la granja) aunque el envío salga desde tu cuenta.
    replyTo: String(process.env.SMTP_REPLY_TO || "").trim(),
    // Copia oculta de los correos dirigidos a compradores. Así el correo de
    // administración de la granja queda enterado sin exponer su dirección.
    customerBcc: String(process.env.CUSTOMER_NOTIFICATION_BCC || "").trim(),
  };
}

export function isMailConfigured() {
  const { host, user, pass } = getSmtpConfig();
  return Boolean(host && user && pass);
}

export function getTransporter() {
  if (!isMailConfigured()) return null;
  if (transporter) return transporter;

  const { host, port, secure, user, pass } = getSmtpConfig();
  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    // Una compra no puede quedarse esperando eternamente a un servidor lento.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transporter;
}
