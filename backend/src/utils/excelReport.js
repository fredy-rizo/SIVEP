// ============================================================================
// Exportación de reportes a Excel (.xlsx) con diseño institucional
// ----------------------------------------------------------------------------
// ¿POR QUÉ? El CSV plano abre en Excel, pero sin logo, títulos ni formato. Este
// módulo arma un libro de Excel con la identidad de la Universidad Nacional de
// Colombia, encabezados fijos, filtros, anchos de columna y formatos de moneda.
// ¿CÓMO? `buildReportWorkbook` recibe las columnas y filas ya consultadas por
// los controladores y devuelve un Buffer listo para enviar como descarga.
// ============================================================================
import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Paleta institucional (la misma del frontend).
const UNAL_GUINDO = "FF8B1E3F";
const UNAL_GUINDO_CLARO = "FFC98AA0";
const UNAL_ARENA = "FFF7EFE4";
const UNAL_DORADO = "FFE0A526";
const TEXTO = "FF3A2A2E";
const GRIS_TEXTO = "FF6B5B60";
const BLANCO = "FFFFFFFF";

// El escudo está en los assets del frontend; se copia a los del backend para
// que el servidor no dependa de la ruta del cliente al desplegarse.
const LOGO_PATH = path.resolve(__dirname, "../assets/escudo-unal.png");

function loadLogo() {
  if (!fs.existsSync(LOGO_PATH)) return null;
  return fs.readFileSync(LOGO_PATH);
}

function formatFecha(value) {
  if (!value) return "Todos los registros";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatFechaHora(value = new Date()) {
  return value.toLocaleString("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Construye un libro de Excel con el diseño de los reportes SIVEP.
 *
 * @param {object} options
 * @param {string} options.sheetName  Nombre de la hoja (máx. 31 caracteres).
 * @param {string} options.title      Título del reporte.
 * @param {string} [options.orgName]  Nombre de la organización (tenant).
 * @param {string} [options.orgNit]   NIT de la organización.
 * @param {string} [options.orgCity]  Ciudad de la organización.
 * @param {string} [options.contactEmail]
 * @param {string} [options.contactPhone]
 * @param {string} [options.startDate]
 * @param {string} [options.endDate]
 * @param {Array<{header:string,width?:number,type?:string}>} options.columns
 * @param {Array<Array<*>>} options.rows
 * @param {Array<{label:string,value:number,type?:string}>} [options.totals]
 * @param {string} [options.note]
 * @returns {Promise<Buffer>}
 */
export async function buildReportWorkbook(options) {
  const {
    sheetName,
    title,
    orgName = "Granja El Cairo",
    orgNit = "",
    orgCity = "",
    contactEmail = "",
    contactPhone = "",
    startDate,
    endDate,
    columns,
    rows,
    totals = [],
    note = "",
  } = options;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SIVEP · Universidad Nacional de Colombia";
  workbook.lastModifiedBy = "SIVEP";
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.company = "Universidad Nacional de Colombia · Sede Orinoquía";

  const sheet = workbook.addWorksheet(sheetName.slice(0, 31), {
    views: [{ state: "frozen", ySplit: 7, showGridLines: false }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
    properties: { defaultRowHeight: 20 },
  });

  const lastCol = Math.max(columns.length, 6);
  const colLetter = (n) => {
    let s = "";
    while (n > 0) {
      const mod = (n - 1) % 26;
      s = String.fromCharCode(65 + mod) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  };
  const lastLetter = colLetter(lastCol);

  // Anchos: una columna oculta muy angosta para el logo y el resto según datos.
  sheet.getColumn(1).width = 11;
  columns.forEach((col, i) => {
    const letter = colLetter(i + 1);
    if (i === 0) {
      sheet.getColumn(letter).width = Math.max(col.width || 16, 14);
    } else {
      sheet.getColumn(letter).width = col.width || 16;
    }
  });

  // ---------------------------------------------------------------------
  // Encabezado institucional (filas 1 a 5)
  // ---------------------------------------------------------------------
  const logo = loadLogo();
  if (logo) {
    const imageId = workbook.addImage({ buffer: logo, extension: "jpeg" });
    sheet.addImage(imageId, {
      tl: { col: 0.05, row: 0.1 },
      ext: { width: 66, height: 83 },
      editAs: "oneCell",
    });
  }

  // Título principal sobre fondo guindo.
  sheet.mergeCells(`B1:${lastLetter}1`);
  const titleCell = sheet.getCell("B1");
  titleCell.value = `${orgName} · SIVEP`;
  titleCell.font = { name: "Calibri", size: 20, bold: true, color: { argb: BLANCO } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 38;

  sheet.mergeCells(`B2:${lastLetter}2`);
  const subtitleCell = sheet.getCell("B2");
  subtitleCell.value =
    "Sistema de Inventario, Ventas y Producción · Universidad Nacional de Colombia";
  subtitleCell.font = { name: "Calibri", size: 10.5, color: { argb: "FFFFE8D8" } };
  subtitleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(2).height = 26;

  // Franja guindo que cubre las filas 1 y 2 (se pinta después de fijar textos).
  for (let r = 1; r <= 2; r += 1) {
    for (let c = 2; c <= lastCol; c += 1) {
      sheet.getCell(r, c).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: UNAL_GUINDO },
      };
    }
  }

  // Título del reporte y metadatos.
  sheet.mergeCells(`B3:${lastLetter}3`);
  const reportCell = sheet.getCell("B3");
  reportCell.value = title;
  reportCell.font = { name: "Calibri", size: 16, bold: true, color: { argb: UNAL_GUINDO } };
  reportCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(3).height = 28;

  const periodLabel =
    startDate || endDate
      ? `Periodo: ${formatFecha(startDate)} a ${formatFecha(endDate)}`
      : "Periodo: todos los registros";
  sheet.mergeCells(`B4:${lastLetter}4`);
  const metaCell = sheet.getCell("B4");
  metaCell.value = `${periodLabel}     ·     Generado: ${formatFechaHora()}`;
  metaCell.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: GRIS_TEXTO } };
  metaCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  const orgBits = [
    orgCity ? `Sede: ${orgCity}` : "",
    orgNit ? `NIT: ${orgNit}` : "",
    contactEmail ? `Correo: ${contactEmail}` : "",
    contactPhone ? `Tel: ${contactPhone}` : "",
  ].filter(Boolean);
  sheet.mergeCells(`B5:${lastLetter}5`);
  const orgCell = sheet.getCell("B5");
  orgCell.value = orgBits.join("     ·     ");
  orgCell.font = { name: "Calibri", size: 9, color: { argb: GRIS_TEXTO } };
  orgCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  // Línea dorada bajo el encabezado.
  sheet.getRow(5).height = 8;
  for (let c = 2; c <= lastCol; c += 1) {
    sheet.getCell(5, c).border = {
      bottom: { style: "medium", color: { argb: UNAL_DORADO } },
    };
  }
  sheet.getRow(6).height = 6;

  // ---------------------------------------------------------------------
  // Tabla (fila 7 encabezados, fila 8 en adelante datos)
  // ---------------------------------------------------------------------
  const HEADER_ROW = 7;
  const header = sheet.getRow(HEADER_ROW);
  header.height = 30;
  columns.forEach((col, i) => {
    const cell = header.getCell(i + 1);
    cell.value = col.header;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: BLANCO } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: UNAL_GUINDO } };
    cell.alignment = {
      vertical: "middle",
      horizontal: i === 0 ? "left" : col.type === "currency" || col.type === "number" ? "right" : "center",
      wrapText: true,
    };
    cell.border = {
      bottom: { style: "thin", color: { argb: UNAL_GUINDO_CLARO } },
    };
  });

  const firstDataRow = HEADER_ROW + 1;
  rows.forEach((row, r) => {
    const excelRow = sheet.getRow(firstDataRow + r);
    excelRow.height = 22;
    row.forEach((value, c) => {
      const col = columns[c] || {};
      const cell = excelRow.getCell(c + 1);
      cell.value = value === null || value === undefined ? "" : value;
      cell.font = { name: "Calibri", size: 10, color: { argb: TEXTO } };
      cell.alignment = {
        vertical: "middle",
        horizontal:
          c === 0 ? "left" : col.type === "currency" || col.type === "number" ? "right" : "center",
        wrapText: col.type === "text",
      };
      if (col.type === "currency") {
        cell.numFmt = '"$" #,##0';
      } else if (col.type === "number") {
        cell.numFmt = "#,##0";
      }
      if (r % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: UNAL_ARENA } };
      }
      cell.border = {
        bottom: { style: "hair", color: { argb: "FFE4D8DC" } },
      };
    });
  });

  const lastDataRow = Math.max(firstDataRow, firstDataRow + rows.length - 1);
  if (rows.length > 0) {
    sheet.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: lastDataRow, column: columns.length },
    };
  }

  // ---------------------------------------------------------------------
  // Totales / resumen
  // ---------------------------------------------------------------------
  let nextRow = lastDataRow + 1;
  if (totals.length > 0) {
    nextRow += 1;
    totals.forEach((total) => {
      const row = sheet.getRow(nextRow);
      row.height = 24;
      // `column` es la columna (1-based) donde cae el valor; la etiqueta se
      // fusiona en las columnas anteriores para quedar justo a su izquierda.
      const valueIndex = Math.min(Math.max(total.column ?? 2, 2), columns.length);
      sheet.mergeCells(nextRow, 1, nextRow, Math.max(1, valueIndex - 1));
      const labelCell = row.getCell(1);
      labelCell.value = total.label;
      labelCell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: UNAL_GUINDO } };
      labelCell.alignment = { vertical: "middle", horizontal: "right", indent: 1 };

      const cell = row.getCell(valueIndex);
      cell.value = total.value;
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: UNAL_GUINDO } };
      cell.alignment = { vertical: "middle", horizontal: "right" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3E3E9" } };
      if (total.type === "currency") cell.numFmt = '"$" #,##0';
      else if (total.type === "number") cell.numFmt = "#,##0";
      nextRow += 1;
    });
  }

  // ---------------------------------------------------------------------
  // Pie de página dentro de la hoja y en la impresión
  // ---------------------------------------------------------------------
  nextRow += 1;
  sheet.mergeCells(nextRow, 1, nextRow, lastCol);
  const footer = sheet.getCell(nextRow, 1);
  footer.value =
    note ||
    "Reporte generado automáticamente por SIVEP. Universidad Nacional de Colombia · Sede Orinoquía.";
  footer.font = { name: "Calibri", size: 8.5, italic: true, color: { argb: GRIS_TEXTO } };
  footer.alignment = { vertical: "middle", horizontal: "left", wrapText: true };

  sheet.headerFooter.oddFooter =
    "&L&8SIVEP · Universidad Nacional de Colombia&C&8Generado con SIVEP&R&8Página &P de &N";

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export const excelContentType =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
