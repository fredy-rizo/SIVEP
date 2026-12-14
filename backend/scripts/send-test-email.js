// Prueba rápida de SMTP: envía un correo de prueba con la configuración actual.
// Uso:  pnpm mail:test destino@correo.com
import dotenv from "dotenv";
import nodemailer from "nodemailer";
import {
  getSmtpConfig,
  getTransporter,
  isMailConfigured,
} from "../src/config/mailer.js";

dotenv.config();

const to = process.argv[2];
if (!to) {
  console.error("Uso: pnpm mail:test destino@correo.com");
  process.exit(1);
}

if (!isMailConfigured()) {
  console.error(
    "SMTP no configurado. Define SMTP_HOST, SMTP_USER y SMTP_PASS en backend/.env",
  );
  process.exit(1);
}

const { from, replyTo } = getSmtpConfig();

try {
  const info = await getTransporter().sendMail({
    from,
    to,
    replyTo: replyTo || undefined,
    subject: "Prueba de correo · SIVEP",
    text: [
      "Este es un correo de prueba de SIVEP.",
      "",
      "Si lo estás leyendo, la configuración SMTP funciona y las notificaciones",
      "de compras y solicitudes de efectivo podrán enviarse.",
      "",
      "Granja El Cairo · Universidad Nacional de Colombia, Sede Orinoquía",
    ].join("\n"),
  });

  console.log(`Correo enviado a ${to}`);
  console.log(`Remitente: ${from}`);
  console.log(`ID del mensaje: ${info.messageId}`);
  const preview = nodemailer.getTestMessageUrl(info);
  if (preview) console.log(`Vista previa: ${preview}`);
} catch (error) {
  console.error("No se pudo enviar el correo:", error.message);

  if (
    /535|BadCredentials|Username and Password not accepted/i.test(error.message)
  ) {
    console.error("");
    console.error("Gmail rechazó el usuario o la contraseña. Revisa esto:");
    console.error(
      "1. SMTP_USER debe ser el correo completo: ejemplo@gmail.com",
    );
    console.error("2. Gmail NO acepta la contraseña normal de la cuenta.");
    console.error("3. Debes activar la verificación en dos pasos y crear una");
    console.error("   contraseña de aplicación de 16 caracteres en:");
    console.error("   https://myaccount.google.com/apppasswords");
    console.error("4. Pega esos 16 caracteres en SMTP_PASS (sin espacios).");
  }

  process.exit(1);
}
