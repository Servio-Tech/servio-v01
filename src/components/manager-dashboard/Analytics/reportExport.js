// A single export model is built from the same already-loaded values used on screen.
// It deliberately contains no customer data or database access.
export function safeSpreadsheetCell(value) {
  if (typeof value !== "string") return value == null ? "" : value;
  // Spreadsheet applications can interpret formulas after whitespace or control characters.
  return /^[\s\u0000-\u001f]*[=+\-@]/u.test(value) || /^[\t\r\n]/.test(value)
    ? `'${value}`
    : value;
}

export function createSafeCsv(sections) {
  const rows = sections.flatMap(({ title, columns, rows: data }) => [
    [title],
    columns,
    ...data,
    [],
  ]);
  return `\uFEFF${rows.map((row) => row.map((value) => `"${String(safeSpreadsheetCell(value)).replace(/"/g, '""')}"`).join(",")).join("\r\n")}`;
}

const validDateString = (date, locale) => {
  if (!date) return "";
  const value = new Date(date);
  return Number.isNaN(value.getTime())
    ? ""
    : new Intl.DateTimeFormat(locale, {
        dateStyle: "short",
        timeStyle: "short",
      }).format(value);
};

export function buildReportExportModel({
  report,
  tableTurnover,
  tableTurnoverDetails,
  series,
  range,
  text,
  currency,
  analyticsCurrency = currency,
  analytics,
  language,
}) {
  const ar = language === "ar";
  const locale = ar ? "ar-SA" : "en-SA";
  const label = (arabic, english) => (ar ? arabic : english);
  const sections = [
    {
      name: label("الملخص", "Summary"),
      title: text.csvTitle,
      columns: [
        label("المؤشر", "Metric"),
        label("القيمة", "Value"),
        label("الوحدة", "Unit"),
      ],
      rows: [
        [text.csvFrom, range.from, ""],
        [text.csvTo, range.to, ""],
        [text.gross, report.gross, currency],
        [text.net, report.net, currency],
        [text.vat, report.vat, currency],
        [text.orders, report.orderCount, ""],
        [text.average, report.averageOrder, currency],
        [text.itemQuantity, report.itemQuantity, ""],
        [text.table, tableTurnover.tableCount, ""],
        [text.turnsPerTable, tableTurnover.averageTurnsPerTable, ""],
        [
          text.averageDuration,
          tableTurnover.averageMinutes ?? "",
          text.minutes,
        ],
      ],
    },
    {
      name: label("اتجاه المبيعات", "Sales trend"),
      title: label("المبيعات حسب الفترة المختارة", "Sales in selected period"),
      columns: [label("الفترة", "Period"), text.gross, currency],
      rows: series.map((point) => [point.label, point.total, currency]),
    },
    {
      name: label("إيرادات الطاولات", "Table revenue"),
      title: text.tableRevenue,
      columns: [text.table, text.tableOrders, text.gross, currency],
      rows: report.tableRevenue.map((table) => [
        table.tableNumber || text.unspecifiedTable,
        table.orderCount,
        table.revenue,
        currency,
      ]),
    },
    {
      name: label("تفاصيل الطاولات", "Table details"),
      title: text.tableOrderDetails,
      columns: [
        text.table,
        text.orderNumber,
        text.orderTime,
        `${text.previousOrderGap} (${text.minutes})`,
        `${text.orderDuration} (${text.minutes})`,
        text.gross,
        currency,
      ],
      rows: tableTurnoverDetails.flatMap((table) =>
        table.orders.map((order) => [
          table.table,
          order.orderNumber,
          validDateString(order.createdAt, locale),
          order.gapMinutes ?? "",
          order.durationMinutes ?? "",
          order.totalPrice,
          currency,
        ]),
      ),
    },
    {
      name: label("الأصناف", "Items"),
      title: text.topItems,
      columns: [text.rank, text.item, text.quantity, text.itemSales, currency],
      rows: report.topItems.map((item, index) => [
        index + 1,
        item.name || text.unknownItem,
        item.quantity,
        item.revenue,
        currency,
      ]),
    },
  ];
  const overviewTitle = label(
    "لمحة اليوم التشغيلي",
    "Operational day overview",
  );
  const overviewRows = analytics?.analyticsReady
    ? [
        [
          label("المبيعات", "Sales"),
          analytics.totalSalesToday,
          analyticsCurrency,
          analytics.salesGrowth,
        ],
        [
          label("متوسط الطلب", "Average order"),
          Number(analytics.aovToday),
          analyticsCurrency,
          analytics.aovGrowth,
        ],
        [
          label("الطلبات", "Orders"),
          analytics.todaysOrders.length,
          "",
          analytics.ordersGrowth,
        ],
      ]
    : [
        [
          label("بيانات اللمحة غير متاحة", "Overview data unavailable"),
          "",
          "",
          "",
        ],
      ];
  sections.push({
    name: label("اللمحة", "Overview"),
    title: overviewTitle,
    columns: [
      label("المؤشر", "Metric"),
      label("القيمة", "Value"),
      label("الوحدة", "Unit"),
      label("التغير عن اليوم السابق %", "Change vs previous day %"),
    ],
    rows: overviewRows,
  });
  if (analytics?.analyticsReady) {
    sections.push(
      {
        name: label("اتجاه اللمحة", "Overview trend"),
        title: analytics.isDaily
          ? label("لمحة المبيعات اليومية", "Daily overview trend")
          : label("لمحة آخر ٧ أيام", "Last 7 days overview trend"),
        columns: [
          label("الفترة", "Period"),
          label("المبيعات", "Sales"),
          analyticsCurrency,
        ],
        rows: analytics.currentLabels.map((point, index) => [
          point,
          analytics.currentSales[index] ?? 0,
          analyticsCurrency,
        ]),
      },
      {
        name: label("أصناف اللمحة", "Overview items"),
        title: label("أعلى أصناف اليوم التشغيلي", "Operational day top items"),
        columns: [
          text.rank,
          text.item,
          text.quantity,
          text.itemSales,
          analyticsCurrency,
        ],
        rows: analytics.topProducts.map((product, index) => [
          index + 1,
          product.name,
          product.quantity,
          product.totalRevenue,
          analyticsCurrency,
        ]),
      },
      {
        name: label("الطلبات الأخيرة", "Recent orders"),
        title: label(
          "آخر طلبات اليوم التشغيلي",
          "Operational day recent orders",
        ),
        columns: [
          text.table,
          label("الحالة", "Status"),
          label("عدد الأصناف", "Item count"),
          text.orderTime,
          text.gross,
          analyticsCurrency,
        ],
        rows: analytics.recentOrders.map((order) => [
          order.table_number || order.table || "—",
          order.status || "",
          order.items?.length || 0,
          validDateString(order.created_at, locale),
          Number(order.total_price) || 0,
          analyticsCurrency,
        ]),
      },
    );
  }
  return {
    sections,
    rtl: ar,
    filename: `servio-report-${range.from}-${range.to}`,
  };
}

export function createWorkbook(model, ExcelJS) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SERVIO";
  workbook.subject = model.title || "Manager data export";
  workbook.title = model.title || "SERVIO";
  for (const section of model.sections) {
    const sheet = workbook.addWorksheet(section.name, {
      views: [{ rightToLeft: model.rtl, state: "frozen", ySplit: 1 }],
    });
    sheet.properties.defaultRowHeight = 22;
    sheet.columns = section.columns.map((column, columnIndex) => ({
      header: safeSpreadsheetCell(column),
      width: Math.min(
        42,
        Math.max(
          16,
          String(column).length + 6,
          ...section.rows.map((row) => String(row[columnIndex] ?? "").length + 2),
        ),
      ),
    }));
    for (const values of section.rows)
      sheet.addRow(values.map(safeSpreadsheetCell));
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFF4E7" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF24201D" },
    };
    sheet.getRow(1).alignment = {
      horizontal: model.rtl ? "right" : "left",
      vertical: "middle",
      wrapText: true,
    };
    sheet.getRow(1).border = {
      bottom: { style: "medium", color: { argb: "FFF47920" } },
    };
    sheet.getRow(1).height = 28;
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.eachCell((cell) => {
        cell.alignment = {
          horizontal: typeof cell.value === "number" ? "right" : model.rtl ? "right" : "left",
          vertical: "middle",
          wrapText: true,
        };
        cell.font = { color: { argb: "FF24201D" } };
        cell.border = {
          bottom: { style: "hair", color: { argb: "FFE9E2D9" } },
        };
        if (rowNumber % 2 === 0) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFFF7EF" },
          };
        }
      });
    });
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: section.rows.length + 1, column: section.columns.length },
    };
  }
  return workbook;
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

export function downloadCsv(model) {
  saveBlob(
    new Blob([createSafeCsv(model.sections)], {
      type: "text/csv;charset=utf-8",
    }),
    `${model.filename}.csv`,
  );
}

export async function downloadXlsx(model) {
  const imported = await import("exceljs");
  const ExcelJS = imported.default || imported;
  const buffer = await createWorkbook(model, ExcelJS).xlsx.writeBuffer();
  saveBlob(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `${model.filename}.xlsx`,
  );
}

// Build a native print document from report data so PDF output stays text and tables.
function escapePdfHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function formatPdfValue(value, locale) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
  }
  return value == null ? "" : String(value);
}

export function buildReportPdfHtml(model) {
  const locale = model.rtl ? "ar-SA" : "en-SA";
  const title = model.sections?.[0]?.title || (model.rtl ? "تقرير سيرفيو" : "SERVIO report");
  const sections = (model.sections || []).map(({ title: sectionTitle, columns = [], rows = [] }) => {
    const header = columns.map((column) => `<th scope="col" dir="auto">${escapePdfHtml(column)}</th>`).join("");
    const body = rows.length
      ? rows.map((row) => `<tr>${row.map((value) => `<td dir="auto">${escapePdfHtml(formatPdfValue(value, locale))}</td>`).join("")}</tr>`).join("")
      : `<tr><td colspan="${Math.max(columns.length, 1)}">${model.rtl ? "لا توجد بيانات" : "No data"}</td></tr>`;
    return `<section class="report-section"><h2>${escapePdfHtml(sectionTitle || "")}</h2><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></section>`;
  }).join("");

  if (!sections) throw new Error("Report has no tabular sections");
  return `<!doctype html>
<html lang="${model.rtl ? "ar" : "en"}" dir="${model.rtl ? "rtl" : "ltr"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapePdfHtml(title)}</title>
<style>
@page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;color:#20212a;font-family:Arial,"Noto Sans Arabic",sans-serif;font-size:11pt;line-height:1.55}h1{margin:0 0 9mm;color:#171A2F;font-size:20pt}h2{margin:0 0 3mm;color:#171A2F;font-size:14pt;break-after:avoid}.report-section{margin:0 0 8mm}table{width:100%;border-collapse:collapse;table-layout:auto;font-size:10pt}thead{display:table-header-group}tr{break-inside:avoid}th,td{border:1px solid #d9dde5;padding:6px 8px;text-align:start;vertical-align:top;overflow-wrap:anywhere}th{background:#171A2F!important;color:#fff!important;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}tbody tr:nth-child(even){background:#f7f8fa!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.toolbar{display:flex;justify-content:flex-end;margin:0 0 8mm}.toolbar button{border:0;border-radius:5px;background:#f47920;color:#fff;padding:9px 14px;font:inherit;font-weight:700;cursor:pointer}@media print{.toolbar{display:none!important}a{color:inherit;text-decoration:none}}
</style></head>
<body><div class="toolbar"><button type="button" onclick="window.print()">${model.rtl ? "طباعة / حفظ PDF" : "Print / Save PDF"}</button></div><h1>${escapePdfHtml(title)}</h1>${sections}</body></html>`;
}

export function openReportPdfPrintDialog(model) {
  if (typeof window === "undefined") throw new Error("PDF printing is only available in a browser");
  const printWindow = window.open("", "_blank", "width=1000,height=800");
  if (!printWindow) throw new Error("Allow pop-ups to print or save this report as PDF");
  printWindow.onload = () => {
    printWindow.focus();
    printWindow.print();
  };
  printWindow.document.open();
  printWindow.document.write(buildReportPdfHtml(model));
  printWindow.document.close();
}
