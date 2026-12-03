const PDFDocument = require("pdfkit");

function generatePrivateScreeningInvoicePdf(invoice, screening) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        margin: 50,
        bufferPages: true,
      });

      const chunks = [];

      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const pageWidth = doc.page.width;
      const left = 50;
      const right = pageWidth - 50;

      const price = Number(invoice.price);
      const vatRate = Number(invoice.vat_rate);
      const vatAmount = price * (vatRate / 100);
      const total = price + vatAmount;

      const formatMoney = (amount) => `${amount.toFixed(2)} EUR`;

      const formatDate = (date) => {
        if (!date) return "-";
        return new Date(date).toLocaleDateString("fi-FI");
      };

      // Header
      doc
        .fontSize(25)
        .fillColor("#fd7e14")
        .font("Helvetica-Bold")
        .text("RIO CINEMA", left, 50);

      doc
        .fontSize(10)
        .fillColor("#555555")
        .font("Helvetica")
        .text("PRIVATE SCREENING INVOICE", left, 82);

      doc
        .fontSize(10)
        .fillColor("#333333")
        .text("Rio Cinema", right - 150, 50, {
          width: 150,
          align: "right",
        });

      doc.moveTo(left, 115).lineTo(right, 115).stroke("#fd7e14");

      // Invoice details
      doc
        .fontSize(20)
        .fillColor("#222222")
        .font("Helvetica-Bold")
        .text("INVOICE", left, 140);

      doc
        .fontSize(10)
        .font("Helvetica")
        .fillColor("#333333")
        .text(`Invoice number: ${invoice.invoice_number}`, left, 180)
        .text(`Issue date: ${formatDate(invoice.created_at)}`, left, 198)
        .text(`Due date: ${formatDate(invoice.due_date)}`, left, 216);

      // Customer
      doc.font("Helvetica-Bold").fontSize(11).text("BILL TO", left, 260);

      doc
        .font("Helvetica")
        .fontSize(10)
        .text(screening.company_name || "", left, 280)
        .text(screening.contact_person || "", left, 296)
        .text(screening.email || "", left, 312)
        .text(`Business ID: ${screening.y_tunnus || "-"}`, left, 328);

      // Screening information
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .text("SCREENING DETAILS", left, 375);

      doc
        .font("Helvetica")
        .fontSize(10)
        .text(`Movie: ${screening.requested_movie_title || "-"}`, left, 395)
        .text(`Cinema: ${screening.location || "-"}`, left, 411)
        .text(
          `Screening date: ${formatDate(invoice.screening_date)}`,
          left,
          427,
        )
        .text(`Screening time: ${invoice.screening_time || "-"}`, left, 443);

      // Price table
      const tableTop = 490;
      const amountX = right - 130;

      doc.rect(left, tableTop, right - left, 28).fill("#fd7e14");

      doc
        .fillColor("#000000")
        .font("Helvetica-Bold")
        .fontSize(10)
        .text("DESCRIPTION", left + 10, tableTop + 9)
        .text("AMOUNT", amountX, tableTop + 9, {
          width: 120,
          align: "right",
        });

      doc
        .fillColor("#333333")
        .font("Helvetica")
        .text("Private screening", left + 10, tableTop + 42)
        .text(formatMoney(price), amountX, tableTop + 42, {
          width: 120,
          align: "right",
        });

      doc
        .text(`VAT (${vatRate}%)`, left + 10, tableTop + 65)
        .text(formatMoney(vatAmount), amountX, tableTop + 65, {
          width: 120,
          align: "right",
        });

      doc
        .moveTo(left, tableTop + 95)
        .lineTo(right, tableTop + 95)
        .stroke("#cccccc");

      doc
        .font("Helvetica-Bold")
        .fontSize(13)
        .fillColor("#fd7e14")
        .text("TOTAL", left + 10, tableTop + 110)
        .text(formatMoney(total), amountX, tableTop + 110, {
          width: 120,
          align: "right",
        });

      // Payment information
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor("#222222")
        .text("PAYMENT INFORMATION", left, 690);

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#555555")
        .text("Payment details will be provided by Rio Cinema.", left, 710);

      // Footer
      doc
        .fontSize(9)
        .fillColor("#888888")
        .text("Thank you for choosing Rio Cinema!", left, 770, {
          width: right - left,
          align: "center",
        });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = {
  generatePrivateScreeningInvoicePdf,
};
