import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Invoice, Prescription } from '@/types/hms';
import { formatDate, formatInrPdf } from './utils';

export function downloadPrescriptionPdf(rx: Prescription) {
  const doc = new jsPDF();
  doc.setFillColor(11, 107, 179);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(19);
  doc.setFont('helvetica', 'bold');
  doc.text('MediCare India HMS', 14, 14);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('42, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038  |  Emergency: 108 / 112', 14, 21);
  doc.text('Digital Medical Prescription (ABDM Demo Format)  |  Fictional Demonstration Document', 14, 27);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`Prescription ID: ${rx.prescriptionCode}`, 14, 45);
  doc.text(`Date: ${formatDate(rx.consultationDate)}`, 148, 45);

  doc.setFontSize(9.8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Patient: ${rx.patientName} (${rx.patientCode || `ID #${rx.patientId}`})`, 14, 54);
  if (rx.patientAadhaarId) {
    doc.text(`Aadhaar ID: ${rx.patientAadhaarId}`, 130, 54);
  }
  doc.text(`Doctor: ${rx.doctorName}`, 14, 61);
  doc.text(
    `NMC/Council Reg. No.: ${rx.doctorNmcRegNo || 'NMC-DEMO'}  |  ${rx.doctorQualification || 'MBBS, MD'}`,
    14,
    68
  );
  doc.text(`Department: ${rx.departmentName || 'General Medicine'}`, 14, 75);

  doc.setDrawColor(20, 184, 166);
  doc.setLineWidth(0.7);
  doc.line(14, 80, 196, 80);

  doc.setFont('helvetica', 'bold');
  doc.text('Diagnosis:', 14, 89);
  doc.setFont('helvetica', 'normal');
  doc.text(rx.diagnosis, 36, 89);

  autoTable(doc, {
    startY: 97,
    head: [['Medicine / Formulation', 'Dosage', 'Frequency', 'Duration', 'Notes']],
    body: rx.medicines.map((m) => [m.medicineName, m.dosage, m.frequency, m.duration, m.notes || '—']),
    headStyles: { fillColor: [13, 148, 136] },
    styles: { fontSize: 9.2, cellPadding: 4 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 12;
  if (rx.instructions) {
    doc.setFont('helvetica', 'bold');
    doc.text('Instructions:', 14, finalY);
    doc.setFont('helvetica', 'normal');
    doc.text(doc.splitTextToSize(rx.instructions, 180), 14, finalY + 6);
  }
  if (rx.precautions) {
    doc.setFont('helvetica', 'bold');
    doc.text('Precautions:', 14, finalY + 22);
    doc.setFont('helvetica', 'normal');
    doc.text(doc.splitTextToSize(rx.precautions, 180), 14, finalY + 28);
  }

  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text('MediCare India HMS — Synthetic demo Rx only, not for actual clinical use. Aligned with NMC/ABDM sample format.', 14, 282);
  doc.save(`${rx.prescriptionCode}.pdf`);
}

export function downloadInvoicePdf(inv: Invoice) {
  const doc = new jsPDF();
  doc.setFillColor(11, 107, 179);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(19);
  doc.setFont('helvetica', 'bold');
  doc.text('MediCare India HMS', 14, 14);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`GSTIN: ${inv.gstin || '29AABCM1234F1Z5'}  |  Bengaluru, Karnataka 560038`, 14, 21);
  doc.text('Hospital Billing Statement (INR)  |  Test-Mode Demonstration Receipt', 14, 27);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice: ${inv.invoiceCode}`, 14, 46);
  doc.text(`Status: ${inv.status}`, 148, 46);

  doc.setFontSize(9.8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Billed To: ${inv.patientName} (${inv.patientCode || `ID #${inv.patientId}`})`, 14, 55);
  doc.text(`Issued: ${formatDate(inv.createdAt)}   |   Due: ${formatDate(inv.dueDate)}`, 14, 62);
  if (inv.doctorName) doc.text(`Attending Doctor: ${inv.doctorName}`, 14, 69);

  autoTable(doc, {
    startY: 77,
    head: [['Category', 'Description', 'Qty', 'Unit Price', 'Line Total']],
    body: inv.items.map((i) => [
      i.category,
      i.description,
      String(i.quantity),
      formatInrPdf(i.unitPrice),
      formatInrPdf(i.lineTotal ?? i.quantity * i.unitPrice),
    ]),
    headStyles: { fillColor: [11, 107, 179] },
    styles: { fontSize: 9.2, cellPadding: 4 },
  });

  const y = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(9.5);
  doc.text(`Subtotal: ${formatInrPdf(inv.subtotal)}`, 132, y);
  doc.text(`Discount: -${formatInrPdf(inv.discount)}`, 132, y + 6.5);
  doc.text(`CGST: ${formatInrPdf(inv.cgst ?? 0)}   SGST: ${formatInrPdf(inv.sgst ?? 0)}`, 132, y + 13);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(`Total: ${formatInrPdf(inv.totalAmount)}`, 132, y + 22);
  doc.setTextColor(13, 148, 136);
  doc.text(`Paid: ${formatInrPdf(inv.amountPaid)}`, 132, y + 29);
  doc.setTextColor(185, 28, 28);
  doc.text(`Balance Due: ${formatInrPdf(inv.balanceDue)}`, 132, y + 36);

  if (inv.payments && inv.payments.length > 0) {
    doc.setTextColor(15, 23, 42);
    autoTable(doc, {
      startY: y + 46,
      head: [['Transaction ID', 'Method', 'Amount', 'Status', 'Date']],
      body: inv.payments.map((p) => [p.transactionId, p.paymentMethod, formatInrPdf(p.amount), p.status, formatDate(p.paidAt)]),
      headStyles: { fillColor: [71, 85, 105] },
      styles: { fontSize: 8.5, cellPadding: 3 },
    });
  }

  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text('Healthcare clinical services are GST-exempt under Notification No. 12/2017-Central Tax (Rate). Demo statement only.', 14, 282);
  doc.save(`${inv.invoiceCode}.pdf`);
}
