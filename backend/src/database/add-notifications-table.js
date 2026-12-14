// ============================================================================
// CREA LA TABLA `notifications` EN UNA BASE DE DATOS EXISTENTE
// ----------------------------------------------------------------------------
// El servidor ya ejecuta `ensureNotificationsTable()` al arrancar, pero en
// producción conviene crear la tabla de forma explícita, sin volver a correr
// todas las migraciones. Este script es idempotente y solo crea/verifica la
// bandeja de salida de notificaciones.
//
// Uso:
//   node src/database/add-notifications-table.js
//   ENV_FILE=.env.production node src/database/add-notifications-table.js
// ============================================================================

import fs from "node:fs";
import dotenv from "dotenv";

const envFile = process.env.ENV_FILE || ".env";
if (!fs.existsSync(envFile)) {
  throw new Error(`No existe el archivo de entorno: ${envFile}`);
}
dotenv.config({ path: envFile });

const mysql = (await import("mysql2/promise")).default;
const { notificationsMigrations, ensureNotificationsTable } = await import(
  "./notificationsSchema.js"
);

const config = {
  host: process.env.MYSQL_HOST,
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  ssl:
    String(process.env.MYSQL_SSL || "").toLowerCase() === "true"
      ? { rejectUnauthorized: false }
      : undefined,
  connectTimeout: 30000,
};

async function main() {
  if (!config.host || !config.user || !config.database) {
    throw new Error(
      "Faltan variables MYSQL_HOST, MYSQL_USER o MYSQL_DATABASE en el entorno.",
    );
  }

  console.log(
    `Conectando a ${config.host}:${config.port}/${config.database} (${envFile})...`,
  );
  const connection = await mysql.createConnection(config);

  try {
    const [before] = await connection.query(
      `SELECT COUNT(*) AS total FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications'`,
    );
    console.log(
      before[0].total > 0
        ? "La tabla notifications ya existe; se verifican sus índices."
        : "La tabla notifications no existe; se va a crear.",
    );

    await ensureNotificationsTable(connection);

    const [columns] = await connection.query(
      "SHOW COLUMNS FROM notifications",
    );
    const [indexes] = await connection.query(
      "SHOW INDEX FROM notifications",
    );

    console.log(`Tabla lista con ${columns.length} columnas:`);
    console.log(columns.map((c) => c.Field).join(", "));
    console.log(
      `Índices: ${[...new Set(indexes.map((i) => i.Key_name))].join(", ")}`,
    );
    console.log(
      `Sentencias de creación verificadas: ${notificationsMigrations.length}`,
    );
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Error:", error.message);
  if (error.sqlMessage) console.error("SQL:", error.sqlMessage);
  process.exitCode = 1;
});
