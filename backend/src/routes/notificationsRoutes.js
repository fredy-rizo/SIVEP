import {
  listNotifications,
  unreadCount,
  markNotificationRead,
  markAllNotificationsRead,
} from "../controllers/notificationsController.js";
import { authenticateToken } from "../middleware/auth.js";

export default async function notificationsRoutes(fastify) {
  const auth = authenticateToken(fastify);

  fastify.get("/", { preHandler: auth }, listNotifications);
  fastify.get("/unread-count", { preHandler: auth }, unreadCount);
  fastify.patch("/:id/read", { preHandler: auth }, markNotificationRead);
  fastify.post("/read-all", { preHandler: auth }, markAllNotificationsRead);
}
