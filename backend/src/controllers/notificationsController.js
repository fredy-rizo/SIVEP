import pool from "../config/database.js";

// ============================================================================
// BANDEJA DE NOTIFICACIONES INTERNAS
// ----------------------------------------------------------------------------
// Solo se devuelven las filas `in_app` dirigidas al usuario autenticado dentro
// de su organización. El correo es un canal aparte y no se muestra aquí.
// ============================================================================

export async function listNotifications(request, reply) {
  const limit = Math.min(Number(request.query.limit) || 30, 100);
  const onlyUnread = String(request.query.onlyUnread) === "true";

  try {
    const [rows] = await pool.query(
      `SELECT id, event_type, subject, body_text, link, read_at, created_at
       FROM notifications
       WHERE organization_id = ?
         AND recipient_user_id = ?
         AND channel = 'in_app'
         ${onlyUnread ? "AND read_at IS NULL" : ""}
       ORDER BY id DESC
       LIMIT ?`,
      [request.organizationId, request.user.id, limit],
    );

    return reply.send({ notifications: rows });
  } catch (error) {
    console.error("Error listando notificaciones:", error);
    return reply.code(500).send({ error: "Error interno del servidor" });
  }
}

export async function unreadCount(request, reply) {
  try {
    const [rows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM notifications
       WHERE organization_id = ?
         AND recipient_user_id = ?
         AND channel = 'in_app'
         AND read_at IS NULL`,
      [request.organizationId, request.user.id],
    );

    return reply.send({ unread: Number(rows[0]?.total || 0) });
  } catch (error) {
    console.error("Error contando notificaciones:", error);
    return reply.code(500).send({ error: "Error interno del servidor" });
  }
}

export async function markNotificationRead(request, reply) {
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return reply.code(400).send({ error: "Notificación inválida" });
  }

  try {
    const [result] = await pool.query(
      `UPDATE notifications
       SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
       WHERE id = ? AND organization_id = ? AND recipient_user_id = ?
         AND channel = 'in_app'`,
      [id, request.organizationId, request.user.id],
    );

    if (result.affectedRows === 0) {
      return reply.code(404).send({ error: "Notificación no encontrada" });
    }

    return reply.send({ message: "Notificación marcada como leída" });
  } catch (error) {
    console.error("Error marcando notificación:", error);
    return reply.code(500).send({ error: "Error interno del servidor" });
  }
}

export async function markAllNotificationsRead(request, reply) {
  try {
    const [result] = await pool.query(
      `UPDATE notifications
       SET read_at = CURRENT_TIMESTAMP
       WHERE organization_id = ? AND recipient_user_id = ?
         AND channel = 'in_app' AND read_at IS NULL`,
      [request.organizationId, request.user.id],
    );

    return reply.send({
      message: "Notificaciones marcadas como leídas",
      updated: result.affectedRows,
    });
  } catch (error) {
    console.error("Error marcando notificaciones:", error);
    return reply.code(500).send({ error: "Error interno del servidor" });
  }
}
