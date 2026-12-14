// ============================================================================
// DATOS DE DEMOSTRACIÓN — compras en efectivo y notificaciones
// ----------------------------------------------------------------------------
// Este script complementa `seed-demo-sales.js`: una vez existen ventas y
// clientes de demostración, crea solicitudes de compra en efectivo (pendientes,
// aprobadas y rechazadas) y avisos internos para que la campana y el módulo de
// efectivo no se vean vacíos en las presentaciones.
//
// Uso:
//   node src/database/seed-demo-activity.js
//   node src/database/seed-demo-activity.js --clean   # borra SOLO lo de demo
//
// Es idempotente: los códigos de recibo y las claves de deduplicación evitan
// duplicados si se ejecuta más de una vez.
// ============================================================================

import "dotenv/config";
import mysql from "mysql2/promise";
import crypto from "node:crypto";

const CLEAN = process.argv.includes("--clean");
const ORGANIZATION_ID = Number(process.env.DEMO_ORG_ID || 1);
const REVIEWER_ID = Number(process.env.DEMO_REVIEWER_ID || 1);

const PENDING_COUNT = Number(process.env.DEMO_PENDING_CLAIMS || 7);
const APPROVED_COUNT = Number(process.env.DEMO_APPROVED_CLAIMS || 6);
const REJECTED_COUNT = Number(process.env.DEMO_REJECTED_CLAIMS || 3);
const SALE_NOTIFICATIONS = Number(process.env.DEMO_SALE_NOTIFICATIONS || 10);

const REJECTION_REASONS = [
  "El recibo no coincide con los productos declarados. Por favor verifica y vuelve a enviar la solicitud.",
  "El comprobante no permite leer el código de caja ni el valor pagado.",
  "El valor declarado es inferior al total del catálogo para los productos seleccionados.",
];

const NOTES = [
  "Solicitud de demostración para la capacitación del personal.",
  "Compra registrada en la feria campesina.",
  "Recibo de caja entregado en la granja.",
  "Pedido solicitado por WhatsApp y pagado en efectivo.",
];

function code(prefix, length = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return `${prefix}${out}`;
}

function maskDocument(value) {
  const str = String(value || "00000000");
  return str.length <= 4 ? str : `${str.slice(0, 2)}***${str.slice(-3)}`;
}

function demoEmail(name, document) {
  const slug = String(name || "cliente")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 24);
  return `${slug || "cliente"}.${maskDocument(document).replace(/\*/g, "")}@demo.sivep.local`;
}

function buildConfig() {
  return {
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
    ssl:
      String(process.env.MYSQL_SSL || "").toLowerCase() === "true"
        ? { rejectUnauthorized: false }
        : undefined,
    multipleStatements: false,
    charset: "utf8mb4",
  };
}

async function clean(connection) {
  console.log("Eliminando compras y notificaciones de demostración...");
  await connection.beginTransaction();
  try {
    // Notificaciones ligadas a las solicitudes demo.
    await connection.query(
      `DELETE n FROM notifications n
       JOIN cash_purchase_claims c
         ON n.related_type = 'cash_claim' AND n.related_id = c.id
       WHERE c.organization_id = ? AND c.claim_code LIKE 'CE-DEMO%'`,
      [ORGANIZATION_ID],
    );
    // Notificaciones de ventas creadas por este script.
    await connection.query(
      `DELETE FROM notifications
       WHERE organization_id = ?
         AND dedupe_key LIKE 'demo:sale:%'`,
      [ORGANIZATION_ID],
    );
    await connection.query(
      `DELETE FROM cash_purchase_claims
       WHERE organization_id = ? AND claim_code LIKE 'CE-DEMO%'`,
      [ORGANIZATION_ID],
    );
    await connection.commit();
    console.log("Limpieza completada.");
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function run() {
  const connection = await mysql.createConnection(buildConfig());

  try {
    if (CLEAN) {
      await clean(connection);
      return;
    }

    const [orgRows] = await connection.query(
      "SELECT id, name FROM organizations WHERE id = ?",
      [ORGANIZATION_ID],
    );
    if (orgRows.length === 0) throw new Error("La organización no existe");

    const [users] = await connection.query(
      `SELECT id, full_name, email FROM users
       WHERE organization_id = ? AND is_active = TRUE ORDER BY id`,
      [ORGANIZATION_ID],
    );
    const staff = users.length > 0 ? users : [{ id: REVIEWER_ID }];
    const reviewer = users.find((u) => u.id === REVIEWER_ID) || staff[0];

    const [products] = await connection.query(
      `SELECT id, name, unit, current_price
       FROM products WHERE organization_id = ? AND is_active = TRUE ORDER BY id`,
      [ORGANIZATION_ID],
    );
    if (products.length === 0) throw new Error("No hay productos activos");

    const [sales] = await connection.query(
      `SELECT s.id, s.invoice_number, s.sale_date, s.total, s.subtotal,
              s.payment_mode, s.payment_type, s.cash_receipt_code,
              c.id AS customer_id, c.full_name, c.document_type,
              c.document_number, c.phone, c.email
       FROM sales s
       JOIN customers c ON c.id = s.customer_id
       WHERE s.organization_id = ?
       ORDER BY s.sale_date DESC
       LIMIT 120`,
      [ORGANIZATION_ID],
    );
    if (sales.length === 0) {
      throw new Error("No hay ventas. Ejecuta primero seed-demo-sales.js");
    }

    // --- Evitar duplicados -------------------------------------------------
    const [existing] = await connection.query(
      `SELECT claim_code FROM cash_purchase_claims
       WHERE organization_id = ? AND claim_code LIKE 'CE-DEMO%'`,
      [ORGANIZATION_ID],
    );
    if (existing.length > 0) {
      console.log(
        `Ya existen ${existing.length} solicitudes demo. Usa --clean si quieres regenerarlas.`,
      );
      return;
    }

    const cashSales = sales.filter((s) => s.payment_mode === "efectivo");
    const poolSales = cashSales.length >= APPROVED_COUNT ? cashSales : sales;
    const used = new Set();

    const takeSale = (source) => {
      for (const sale of source) {
        if (!used.has(sale.id)) {
          used.add(sale.id);
          return sale;
        }
      }
      return null;
    };

    const claims = [];
    for (let i = 0; i < APPROVED_COUNT; i += 1) {
      const sale = takeSale(poolSales);
      if (sale) claims.push({ status: "aprobada", sale, index: i });
    }
    for (let i = 0; i < PENDING_COUNT; i += 1) {
      const sale = takeSale(sales);
      if (sale) claims.push({ status: "pendiente", sale, index: i });
    }
    for (let i = 0; i < REJECTED_COUNT; i += 1) {
      const sale = takeSale(sales);
      if (sale) claims.push({ status: "rechazada", sale, index: i });
    }

    const now = Date.now();
    await connection.beginTransaction();
    try {
      const claimIds = [];
      for (const item of claims) {
        const sale = item.sale;
        const daysAgo =
          item.status === "pendiente"
            ? (item.index % 4) + 0.2
            : (item.index % 12) + 1;
        const createdAt = new Date(now - daysAgo * 86400000);
        createdAt.setHours(9 + (item.index % 8), (item.index * 7) % 60, 0, 0);
        const purchaseDate = new Date(createdAt);

        const claimCode = code("CE-DEMO", 5);
        const receiptCode = `DEMO-CAJA-${createdAt
          .toISOString()
          .slice(0, 10)
          .replaceAll("-", "")}-${String(item.index + 1).padStart(2, "0")}-${claimCode.slice(-3)}`;

        // Ítems: para aprobadas se copian los de la venta; para las demás se
        // eligen productos al azar y se congela el precio del catálogo.
        let items;
        if (item.status === "aprobada") {
          const [saleItems] = await connection.query(
            `SELECT product_id, description, quantity, unit_price, total
             FROM sale_items WHERE sale_id = ?`,
            [sale.id],
          );
          items = saleItems.map((row) => ({
            product_id: row.product_id,
            product_name: row.description,
            product_unit:
              products.find((p) => p.id === row.product_id)?.unit || "unidad",
            unit_price: Number(row.unit_price),
            quantity: Number(row.quantity),
            total: Number(row.total),
          }));
        } else {
          const chosen = products
            .slice()
            .sort(() => Math.random() - 0.5)
            .slice(0, 1 + (item.index % 3));
          items = chosen.map((product) => {
            const quantity = 1 + ((item.index + product.id) % 4);
            const unitPrice = Number(product.current_price);
            return {
              product_id: product.id,
              product_name: product.name,
              product_unit: product.unit,
              unit_price: unitPrice,
              quantity,
              total: Math.round(unitPrice * quantity * 100) / 100,
            };
          });
        }

        const computedTotal =
          Math.round(items.reduce((sum, row) => sum + row.total, 0) * 100) / 100;
        const declaredTotal =
          item.status === "rechazada"
            ? Math.max(1000, Math.round(computedTotal * 0.6))
            : computedTotal;

        const reviewedAt =
          item.status === "pendiente"
            ? null
            : new Date(createdAt.getTime() + 6 * 3600000);

        const [result] = await connection.query(
          `INSERT INTO cash_purchase_claims
             (organization_id, claim_code, cash_receipt_code, document_type,
              document_number, full_name, phone, email, purchase_date,
              declared_total, computed_total, receipt_url, receipt_filename,
              notes, status, rejection_reason, reviewed_by, reviewed_at,
              sale_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ORGANIZATION_ID,
            claimCode,
            receiptCode,
            sale.document_type || "CC",
            sale.document_number || "00000000",
            sale.full_name,
            sale.phone,
            sale.email || demoEmail(sale.full_name, sale.document_number),
            purchaseDate,
            declaredTotal,
            computedTotal,
            `sivep-demo://recibo/${claimCode}.jpg`,
            `recibo-${claimCode}.jpg`,
            NOTES[item.index % NOTES.length],
            item.status,
            item.status === "rechazada"
              ? REJECTION_REASONS[item.index % REJECTION_REASONS.length]
              : null,
            item.status === "pendiente" ? null : reviewer.id,
            reviewedAt,
            item.status === "aprobada" ? sale.id : null,
            createdAt,
          ],
        );

        const claimId = result.insertId;
        claimIds.push(claimId);

        if (items.length > 0) {
          await connection.query(
            `INSERT INTO cash_purchase_claim_items
               (claim_id, product_id, product_name, product_unit, unit_price,
                quantity, total)
             VALUES ?`,
            [
              items.map((row) => [
                claimId,
                row.product_id,
                row.product_name,
                row.product_unit,
                row.unit_price,
                row.quantity,
                row.total,
              ]),
            ],
          );
        }

        const amount = computedTotal.toLocaleString("es-CO");
        const statusLabel =
          item.status === "aprobada"
            ? "aprobada"
            : item.status === "rechazada"
              ? "rechazada"
              : "recibida";
        const subjectStaff = `Nueva solicitud de efectivo · ${claimCode}`;
        const subjectCustomer = `Tu solicitud de efectivo fue ${statusLabel} · ${claimCode}`;
        const isRecent = daysAgo < 4;

        // Aviso interno en la campana para cada usuario del personal.
        for (const user of staff) {
          await connection.query(
            `INSERT IGNORE INTO notifications
               (organization_id, audience, channel, event_type,
                recipient_user_id, subject, body_text, link, related_type,
                related_id, dedupe_key, status, sent_at, read_at, created_at)
             VALUES (?, 'staff', 'in_app', ?, ?, ?, ?, ?, 'cash_claim', ?, ?, 'enviado', ?, ?, ?)`,
            [
              ORGANIZATION_ID,
              `cash_claim_${item.status}`,
              user.id,
              subjectStaff,
              `Solicitud ${claimCode} de ${sale.full_name} por $${amount}. Estado: ${statusLabel}.`,
              "/efectivo",
              claimId,
              `demo:claim:${claimCode}:inapp:${user.id}`,
              createdAt,
              isRecent ? null : new Date(createdAt.getTime() + 3600000),
              createdAt,
            ],
          );
        }

        // Correo (simulado, ya marcado como enviado) al comprador.
        await connection.query(
          `INSERT IGNORE INTO notifications
             (organization_id, audience, channel, event_type,
              recipient_email, subject, body_text, link, related_type,
              related_id, dedupe_key, status, sent_at, created_at)
           VALUES (?, 'customer', 'email', ?, ?, ?, ?, ?, 'cash_claim', ?, ?, 'enviado', ?, ?)`,
          [
            ORGANIZATION_ID,
            `cash_claim_${item.status}`,
            sale.email || demoEmail(sale.full_name, sale.document_number),
            subjectCustomer,
            `Hola ${sale.full_name}, tu solicitud ${claimCode} por $${amount} fue ${statusLabel}.`,
            "/efectivo",
            claimId,
            `demo:claim:${claimCode}:email:${sale.document_number}`,
            createdAt,
            createdAt,
          ],
        );
      }

      // --- Avisos de ventas recientes ------------------------------------
      for (let i = 0; i < Math.min(SALE_NOTIFICATIONS, sales.length); i += 1) {
        const sale = sales[i];
        const createdAt = new Date(sale.sale_date);
        const amount = Number(sale.total).toLocaleString("es-CO");
        const isRecent = i < 5;
        const subject = `Nueva compra ${sale.payment_mode === "efectivo" ? "en efectivo" : "en línea"} · ${sale.invoice_number} · $${amount}`;

        for (const user of staff.slice(0, 2)) {
          await connection.query(
            `INSERT IGNORE INTO notifications
               (organization_id, audience, channel, event_type,
                recipient_user_id, subject, body_text, link, related_type,
                related_id, dedupe_key, status, sent_at, read_at, created_at)
             VALUES (?, 'staff', 'in_app', 'sale_created', ?, ?, ?, ?, 'sale', ?, ?, 'enviado', ?, ?, ?)`,
            [
              ORGANIZATION_ID,
              user.id,
              subject,
              `Venta de ${sale.full_name} por $${amount}. Factura ${sale.invoice_number}.`,
              "/ventas",
              sale.id,
              `demo:sale:${sale.id}:inapp:${user.id}`,
              createdAt,
              isRecent ? null : new Date(createdAt.getTime() + 7200000),
              createdAt,
            ],
          );
        }
      }

      await connection.commit();

      console.log(`Organización: ${orgRows[0].name}`);
      console.log(
        `Solicitudes creadas: ${claims.filter((c) => c.status === "pendiente").length} pendientes, ` +
          `${claims.filter((c) => c.status === "aprobada").length} aprobadas, ` +
          `${claims.filter((c) => c.status === "rechazada").length} rechazadas.`,
      );
      console.log(`Notificaciones internas para ${staff.length} usuarios.`);
      console.log(`Ventas recientes destacadas: ${Math.min(SALE_NOTIFICATIONS, sales.length)}.`);
      console.log("Listo. Los módulos de efectivo, ventas y la campana ya tienen datos.");
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } finally {
    await connection.end();
  }
}

run().catch((error) => {
  console.error("Error:", error.message);
  if (error.sqlMessage) console.error("SQL:", error.sqlMessage);
  process.exitCode = 1;
});
