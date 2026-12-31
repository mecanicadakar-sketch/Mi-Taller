import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Budget, Workshop } from '../types/tallerya';
import { formatDateSpanish } from './dateUtils';
import { formatWhatsAppPhone } from '../services/whatsappReminderService';

export interface BudgetPrintHeaderData {
  nombreTaller: string;
  subtitulo: string;
  direccion: string;
  telefono: string;
  email: string;
  validez: string;
  garantia: string;
  logoUrl?: string;
}

/**
 * Normalizes legacy "Taller de Mecánica Dakar" / "Taller Mecánica Dakar" names
 * to "Mecánica Dakar" while keeping any other custom workshop name intact.
 */
export function normalizeBudgetWorkshopName(rawName?: string): string {
  const clean = (rawName || '').trim();
  if (!clean) return 'MiTaller';
  if (
    /^(taller(\s+de)?\s+)?mecanicadakar$/i.test(clean) ||
    /^taller(\s+de)?\s+mec[aá]nica\s+dakar$/i.test(clean)
  ) {
    return 'Mecánica Dakar';
  }
  return clean;
}

export function loadBudgetHeaderData(workshop?: Workshop | null): BudgetPrintHeaderData {
  let saved: Partial<BudgetPrintHeaderData> = {};
  try {
    const raw = localStorage.getItem('mitaller_print_header_data');
    if (raw) {
      saved = JSON.parse(raw);
    }
  } catch {
    // ignore invalid localStorage JSON
  }

  const resolvedName = normalizeBudgetWorkshopName(
    saved.nombreTaller || workshop?.nombreTaller || 'MiTaller'
  );

  return {
    nombreTaller: resolvedName,
    subtitulo: saved.subtitulo ?? 'Servicios Mecánicos y Diagnóstico Computarizado',
    direccion: saved.direccion ?? workshop?.direccion ?? '',
    telefono: saved.telefono ?? workshop?.telefono ?? '',
    email: saved.email ?? workshop?.email ?? '',
    validez: saved.validez ?? '10 días hábiles',
    garantia: saved.garantia ?? 'Garantía de 3 meses en repuestos originales y mano de obra.',
    logoUrl: saved.logoUrl || workshop?.logoUrl || '',
  };
}

function getSafeFilename(numeroPresupuesto: string): string {
  const safeNum = (numeroPresupuesto || 'Presupuesto')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return `Presupuesto_${safeNum}.pdf`;
}

function formatMoney(value?: number): string {
  return `$${Number(value || 0).toLocaleString('es-AR')}`;
}

export function buildBudgetPDFDocument(
  budget: Budget,
  headerData: BudgetPrintHeaderData
): { doc: jsPDF; blob: Blob; filename: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const filename = getSafeFilename(budget.numeroPresupuesto);

  const workshopName = normalizeBudgetWorkshopName(headerData.nombreTaller);

  // Subtle top accent bar
  doc.setFillColor(245, 158, 11); // amber-500
  doc.rect(0, 0, pageWidth, 3, 'F');

  let leftTextX = margin;
  const logoSource = headerData.logoUrl || '';
  if (logoSource && logoSource.startsWith('data:image/')) {
    try {
      const format = logoSource.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoSource, format, margin, 12, 16, 16, undefined, 'FAST');
      leftTextX = margin + 20;
    } catch {
      leftTextX = margin;
    }
  } else {
    // Clean amber wrench-style monogram badge when no data-URL logo is available
    doc.setFillColor(15, 23, 42); // slate-900
    doc.roundedRect(margin, 12, 13, 13, 2.5, 2.5, 'F');
    doc.setTextColor(245, 158, 11);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    const initials = workshopName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'MT';
    doc.text(initials, margin + 6.5, 20.5, { align: 'center' });
    leftTextX = margin + 17;
  }

  // Workshop Name & Contact (left column)
  doc.setTextColor(15, 23, 42); // slate-900
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(workshopName, leftTextX, 18.5);

  let cursorY = 23.5;
  if (headerData.subtitulo) {
    doc.setTextColor(71, 85, 105); // slate-600
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(headerData.subtitulo, leftTextX, cursorY);
    cursorY += 4.5;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139); // slate-500
  if (headerData.direccion) {
    doc.text(headerData.direccion, leftTextX, cursorY);
    cursorY += 4;
  }
  if (headerData.telefono) {
    doc.text(`Tel / WhatsApp: ${headerData.telefono}`, leftTextX, cursorY);
    cursorY += 4;
  }
  if (headerData.email) {
    doc.text(headerData.email, leftTextX, cursorY);
    cursorY += 4;
  }

  // Budget Number Badge & Date (right column)
  const badgeText = budget.numeroPresupuesto || 'PRESUPUESTO';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const badgeWidth = Math.max(36, doc.getTextWidth(badgeText) + 10);
  const badgeX = pageWidth - margin - badgeWidth;
  doc.setFillColor(254, 243, 199); // amber-100
  doc.setDrawColor(252, 211, 77); // amber-300
  doc.roundedRect(badgeX, 12, badgeWidth, 7.5, 1.5, 1.5, 'FD');
  doc.setTextColor(120, 53, 15); // amber-900
  doc.text(badgeText, badgeX + badgeWidth / 2, 17, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Fecha: ${formatDateSpanish(budget.fecha)}`, pageWidth - margin, 24.5, { align: 'right' });

  if (headerData.validez) {
    const validezText = `Validez: ${headerData.validez}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const valWidth = doc.getTextWidth(validezText) + 6;
    const valX = pageWidth - margin - valWidth;
    doc.setFillColor(236, 253, 245); // emerald-50
    doc.setDrawColor(167, 243, 208); // emerald-200
    doc.roundedRect(valX, 27, valWidth, 5.8, 1.2, 1.2, 'FD');
    doc.setTextColor(4, 120, 87); // emerald-700
    doc.text(validezText, valX + valWidth / 2, 31, { align: 'center' });
  }

  // Divider line
  const dividerY = Math.max(cursorY + 3, 37);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(margin, dividerY, pageWidth - margin, dividerY);

  // Client & Vehicle card
  const cardY = dividerY + 6;
  const cardHeight = budget.clienteTelefono ? 20 : 16;
  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, cardY, contentWidth, cardHeight, 2.5, 2.5, 'FD');

  const colMidX = margin + contentWidth / 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('CLIENTE', margin + 5, cardY + 5.5);
  doc.text('VEHÍCULO / DETALLE', colMidX + 2, cardY + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(budget.clienteNombre || '-', margin + 5, cardY + 11);
  doc.text(budget.vehiculoInfo || '-', colMidX + 2, cardY + 11, {
    maxWidth: contentWidth / 2 - 7,
  });

  if (budget.clienteTelefono) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Teléfono: ${budget.clienteTelefono}`, margin + 5, cardY + 16);
  }

  // Items Section Title
  const tableTitleY = cardY + cardHeight + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('DETALLE DE SERVICIOS Y REPUESTOS', margin, tableTitleY);

  // Items Table
  const tableBody = (budget.items || []).map((item) => {
    const qty = Number(item.cantidad) || 0;
    const unit = Number(item.precioUnitario) || 0;
    const sub = Number(item.subtotal) || qty * unit;
    return [
      item.descripcion || '-',
      String(qty),
      formatMoney(unit),
      formatMoney(sub),
    ];
  });

  autoTable(doc, {
    startY: tableTitleY + 3,
    head: [['DESCRIPCIÓN', 'CANT.', 'PRECIO UNIT.', 'SUBTOTAL']],
    body: tableBody.length > 0 ? tableBody : [['Sin ítems cargados', '-', '-', '$0']],
    theme: 'plain',
    margin: { left: margin, right: margin },
    headStyles: {
      textColor: [71, 85, 105],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
      lineWidth: { bottom: 0.5 },
      lineColor: [203, 213, 225],
    },
    bodyStyles: {
      textColor: [30, 41, 59],
      fontSize: 9.5,
      cellPadding: { top: 3.5, bottom: 3.5, left: 2, right: 2 },
      lineWidth: { bottom: 0.25 },
      lineColor: [226, 232, 240],
    },
    columnStyles: {
      0: { cellWidth: 'auto', halign: 'left' },
      1: { cellWidth: 18, halign: 'center' },
      2: { cellWidth: 32, halign: 'right' },
      3: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalTableY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? (tableTitleY + 25);

  // Totals section
  let totalsY = finalTableY + 4;
  if (totalsY > pageHeight - 60) {
    doc.addPage();
    totalsY = 20;
  }

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(margin, totalsY, pageWidth - margin, totalsY);
  totalsY += 7;

  const totalsLabelX = pageWidth - margin - 72;
  if ((budget.descuento || 0) > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Descuento aplicado:', totalsLabelX, totalsY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(4, 120, 87);
    doc.text(`-${formatMoney(budget.descuento)}`, pageWidth - margin, totalsY, { align: 'right' });
    totalsY += 6;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL ESTIMADO:', totalsLabelX, totalsY);
  doc.setTextColor(217, 119, 6); // amber-600
  doc.text(formatMoney(budget.total), pageWidth - margin, totalsY, { align: 'right' });

  // Warranty & Signatures
  const footerStartY = Math.max(totalsY + 18, Math.min(pageHeight - 45, totalsY + 26));
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(margin, footerStartY, pageWidth - margin, footerStartY);

  let afterFooterLineY = footerStartY + 7;
  if (headerData.garantia) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(headerData.garantia, margin, afterFooterLineY, { maxWidth: contentWidth });
    afterFooterLineY += 16;
  } else {
    afterFooterLineY += 12;
  }

  const sigWidth = 65;
  const sigY = Math.min(afterFooterLineY + 10, pageHeight - 18);
  doc.setDrawColor(203, 213, 225);
  doc.line(margin + 5, sigY, margin + 5 + sigWidth, sigY);
  doc.line(pageWidth - margin - 5 - sigWidth, sigY, pageWidth - margin - 5, sigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Firma del Cliente', margin + 5 + sigWidth / 2, sigY + 5, { align: 'center' });
  doc.text('Firma del Taller', pageWidth - margin - 5 - sigWidth / 2, sigY + 5, { align: 'center' });

  const blob = doc.output('blob');
  return { doc, blob, filename };
}

export function downloadBudgetPDF(
  budget: Budget,
  headerData: BudgetPrintHeaderData
): string {
  const { doc, filename } = buildBudgetPDFDocument(budget, headerData);
  doc.save(filename);
  return filename;
}

export interface ShareBudgetPDFResult {
  mode: 'shared' | 'downloaded_and_opened' | 'cancelled';
  filename: string;
}

/**
 * Sends the budget as a PDF via WhatsApp:
 * - On mobile / browsers supporting Web Share API with files, attaches the real PDF directly.
 * - On desktop browsers (where wa.me cannot attach local files), downloads the PDF automatically
 *   and opens the client's WhatsApp chat ready to attach/drag the file.
 */
export async function shareBudgetPDFViaWhatsApp(
  budget: Budget,
  headerData: BudgetPrintHeaderData
): Promise<ShareBudgetPDFResult> {
  const { blob, filename, doc } = buildBudgetPDFDocument(budget, headerData);
  const workshopName = normalizeBudgetWorkshopName(headerData.nombreTaller);

  const message =
    `Hola *${budget.clienteNombre}*, le enviamos el presupuesto *${budget.numeroPresupuesto}* de *${workshopName}* en formato PDF` +
    `${budget.vehiculoInfo ? ` para su vehículo *${budget.vehiculoInfo}*` : ''}.\n` +
    `💰 *Total estimado:* ${formatMoney(budget.total)}\n\n` +
    `Quedamos a su disposición para coordinar los trabajos. ¡Muchas gracias!`;

  // Try native file sharing (works on Android / iOS / supported browsers)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      const pdfFile = new File([blob], filename, { type: 'application/pdf' });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] });

      if (canShareFiles) {
        await navigator.share({
          title: `Presupuesto ${budget.numeroPresupuesto} - ${workshopName}`,
          text: message,
          files: [pdfFile],
        });
        return { mode: 'shared', filename };
      }
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { mode: 'cancelled', filename };
    }
    // Fall through to download + WhatsApp chat fallback
  }

  // Fallback for desktop browsers: download the PDF and open WhatsApp Web/App chat
  doc.save(filename);

  const encodedText = encodeURIComponent(message);
  const cleanPhone = formatWhatsAppPhone(budget.clienteTelefono || '');
  const waUrl = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;

  window.open(waUrl, '_blank');
  return { mode: 'downloaded_and_opened', filename };
}
