// ============================================================================
// NOTIFICACIONES — BANDEJA DE SALIDA (OUTBOX) Y AVISOS INTERNOS
// ----------------------------------------------------------------------------
// Cada fila es UNA entrega para UN destinatario por UN canal:
//   - channel = 'email'  → se envía por SMTP.
//   - channel = 'in_app' → aparece en la campana del panel para ese usuario.
//
// Se guardan dentro de la misma transacción del negocio para no perder avisos,
// pero el envío ocurre después del commit. Si el correo falla, la compra no se
// ve afectada: la fila queda en 'error' y el worker la reintenta.
// ============================================================================

export const notificationsMigrations = [
  `CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    organization_id INT NOT NULL,
    audience ENUM('customer', 'staff') NOT NULL,
    channel ENUM('email', 'in_app') NOT NULL,
    event_type VARCHAR(60) NOT NULL,
    recipient_email VARCHAR(255) NULL,
    recipient_user_id INT NULL,
    subject VARCHAR(255) NOT NULL,
    body_text MEDIUMTEXT NULL,
    body_html MEDIUMTEXT NULL,
    link VARCHAR(255) NULL,
    related_type VARCHAR(30) NULL,
    related_id INT NULL,
    dedupe_key VARCHAR(191) NULL,
    status ENUM('pendiente', 'enviando', 'enviado', 'error', 'omitido')
      NOT NULL DEFAULT 'pendiente',
    attempts INT NOT NULL DEFAULT 0,
    last_error TEXT NULL,
    read_at TIMESTAMP NULL,
    sent_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_notifications_dedupe (dedupe_key),
    INDEX idx_notifications_org (organization_id, created_at),
    INDEX idx_notifications_outbox (status, channel, created_at),
    INDEX idx_notifications_user (recipient_user_id, channel, read_at),
    INDEX idx_notifications_related (related_type, related_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,
];

// Se llama al arrancar el servidor y también desde `db:migrate`, siempre con
// CREATE TABLE IF NOT EXISTS, así que repetirlo no hace daño.
export async function ensureNotificationsTable(executor) {
  for (const migration of notificationsMigrations) {
    await executor.query(migration);
  }
}
