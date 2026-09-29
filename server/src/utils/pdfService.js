import PDFDocument from 'pdfkit';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getActive as getBrandingConfig } from '../services/brandingConfigService.js';

/**
 * PDF generation service for official support letters.
 *
 * Generates a professional PDF suitable for university use.
 * Uses PDFKit (already installed as project dependency).
 *
 * File storage: local filesystem under server/storage/support-letters/.
 * Files use cryptographically random names to prevent path traversal.
 */

const STORAGE_DIR = path.resolve(
  process.cwd(),
  'storage',
  'support-letters'
);

function ensureStorageDir() {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
}

function generateSafeFilename() {
  return `${crypto.randomUUID()}.pdf`;
}

/**
 * Generate a support-letter PDF.
 *
 * @param {Object} data - Placement and letter information
 * @param {string} data.letterId  - The SupportLetter DB id — used as the filename
 *                                  so the file can always be found by id later.
 * @param {string} data.letterNumber - Official letter number
 * @param {string} data.issueDate - Issue date (YYYY-MM-DD)
 * @param {Object} data.student - { firstName, lastName, studentId }
 * @param {Object} data.organization - { name }
 * @param {Object} data.department - { name, code }
 * @param {Object} data.placement - { startDate, expectedEndDate, placementSource }
 * @param {string} data.qrToken - Opaque QR verification token
 * @param {string} [data.frontendUrl] - Base URL for verification
 * @returns {Promise<{ filePath: string, fileName: string, mimeType: string, fileSize: number }>}
 */
export async function generateSupportLetterPdf(data) {
  ensureStorageDir();

  // Load active branding config (falls back gracefully when none is configured).
  // A null user arg means stamp/signature paths are excluded — fine for PDF
  // generation which only needs the text fields.
  let branding = null;
  try {
    branding = await getBrandingConfig(null);
  } catch {
    // Non-fatal: branding unavailable, use built-in defaults below.
  }

  const universityName =
    branding?.universityName ?? 'UNIVERSITY INTERNSHIP MANAGEMENT SYSTEM';
  const collegeName = branding?.collegeName ?? '';
  const universityAddress = branding?.address ?? '';
  const universityPhone = branding?.phone ?? '';
  const universityEmail = branding?.email ?? '';

  // Use the letter DB id as the filename so we can always retrieve it later.
  // Falls back to a random UUID for legacy calls that don't pass letterId.
  const fileName = data.letterId ? `${data.letterId}.pdf` : generateSafeFilename();
  const filePath = path.join(STORAGE_DIR, fileName);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 60, bottom: 60, left: 72, right: 72 },
      info: {
        Title: `Support Letter ${data.letterNumber}`,
        Author: 'UIMMS - University Internship Management System',
        Subject: 'Internship Support Letter',
      },
    });

    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const pageWidth = doc.page.width - 144;
    const centerX = 72;

    // ── University heading ──
    doc
      .font('Helvetica-Bold')
      .fontSize(16)
      .text(universityName, centerX, 60, {
        width: pageWidth,
        align: 'center',
      });

    // College / institute name (shown only when configured)
    let headingY = 82;
    if (collegeName) {
      doc
        .font('Helvetica')
        .fontSize(11)
        .text(collegeName, centerX, headingY, {
          width: pageWidth,
          align: 'center',
        });
      headingY += 16;
    }

    // Address / contact line (shown only when configured)
    const contactParts = [universityAddress, universityPhone, universityEmail].filter(Boolean);
    if (contactParts.length > 0) {
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#555555')
        .text(contactParts.join('  |  '), centerX, headingY, {
          width: pageWidth,
          align: 'center',
        })
        .fillColor('#000000');
      headingY += 14;
    }

    doc
      .font('Helvetica')
      .fontSize(10)
      .text('Internship Support Letter', centerX, headingY, {
        width: pageWidth,
        align: 'center',
      });

    // ── Horizontal line ──
    const lineY = headingY + 18;
    doc.moveTo(centerX, lineY).lineTo(centerX + pageWidth, lineY).stroke();

    // ── Letter info ──
    let y = lineY + 20;
    const labelWidth = 140;

    doc.font('Helvetica-Bold').fontSize(10);
    doc.text('Letter Number:', centerX, y);
    doc.font('Helvetica').text(data.letterNumber, centerX + labelWidth, y);
    y += 20;

    doc.font('Helvetica-Bold').text('Issue Date:', centerX, y);
    doc.font('Helvetica').text(data.issueDate, centerX + labelWidth, y);
    y += 20;

    doc.font('Helvetica-Bold').text('Placement Status:', centerX, y);
    doc.font('Helvetica').text(data.placement.status || 'ACTIVE', centerX + labelWidth, y);
    y += 30;

    // ── Student information ──
    doc.font('Helvetica-Bold').fontSize(11).text('Student Information', centerX, y);
    y += 18;
    doc.font('Helvetica').fontSize(10);

    doc.font('Helvetica-Bold').text('Name:', centerX, y);
    doc.font('Helvetica').text(
      `${data.student.firstName} ${data.student.lastName}`,
      centerX + labelWidth,
      y
    );
    y += 18;

    doc.font('Helvetica-Bold').text('Student ID:', centerX, y);
    doc.font('Helvetica').text(data.student.studentId, centerX + labelWidth, y);
    y += 18;

    doc.font('Helvetica-Bold').text('Department:', centerX, y);
    doc.font('Helvetica').text(
      `${data.department.name} (${data.department.code})`,
      centerX + labelWidth,
      y
    );
    y += 30;

    // ── Host organization ──
    doc.font('Helvetica-Bold').fontSize(11).text('Host Organization', centerX, y);
    y += 18;
    doc.font('Helvetica').fontSize(10);

    doc.font('Helvetica-Bold').text('Organization:', centerX, y);
    doc.font('Helvetica').text(data.organization.name, centerX + labelWidth, y);
    y += 30;

    // ── Placement details ──
    doc.font('Helvetica-Bold').fontSize(11).text('Placement Details', centerX, y);
    y += 18;
    doc.font('Helvetica').fontSize(10);

    doc.font('Helvetica-Bold').text('Start Date:', centerX, y);
    doc.font('Helvetica').text(
      new Date(data.placement.startDate).toLocaleDateString('en-GB'),
      centerX + labelWidth,
      y
    );
    y += 18;

    doc.font('Helvetica-Bold').text('Expected End Date:', centerX, y);
    doc.font('Helvetica').text(
      new Date(data.placement.expectedEndDate).toLocaleDateString('en-GB'),
      centerX + labelWidth,
      y
    );
    y += 18;

    doc.font('Helvetica-Bold').text('Source:', centerX, y);
    doc.font('Helvetica').text(
      data.placement.placementSource === 'OPPORTUNITY'
        ? 'University-listed opportunity'
        : 'Student-found organization',
      centerX + labelWidth,
      y
    );
    y += 30;

    // ── Body text ──
    doc.font('Helvetica-Bold').fontSize(11).text('Declaration', centerX, y);
    y += 18;
    doc.font('Helvetica').fontSize(10);
    doc.text(
      'This letter confirms that the above-named student has been assigned to an ' +
        'approved internship placement at the host organization listed above. This ' +
        'document is issued by the university internship coordination office.',
      centerX,
      y,
      { width: pageWidth }
    );
    y += 50;

    // ── Verification section ──
    doc.font('Helvetica-Bold').fontSize(10).text('Verification', centerX, y);
    y += 16;
    doc.font('Helvetica').fontSize(9);
    doc.text(
      'This document can be verified online using the QR code below or by visiting:',
      centerX,
      y,
      { width: pageWidth }
    );
    y += 20;

    const verifyUrl = `${data.frontendUrl || 'http://localhost:5173'}/verify/${data.qrToken}`;
    doc.font('Helvetica').fillColor('#0066cc').text(verifyUrl, centerX, y, {
      width: pageWidth,
      link: verifyUrl,
    });
    y += 20;

    doc.font('Helvetica').fillColor('#000000');
    doc.text(
      `Verification Code: ${data.letterNumber || data.qrToken}`,
      centerX,
      y,
      { width: pageWidth }
    );
    y += 30;

    // ── QR code placeholder ──
    doc.rect(centerX, y, 100, 100).stroke();
    doc.font('Helvetica').fontSize(8).text('[QR Code]', centerX + 25, y + 42, {
      width: 50,
      align: 'center',
    });
    y += 120;

    // ── Signature area ──
    doc.moveTo(centerX, y).lineTo(centerX + 200, y).stroke();
    y += 10;
    doc.font('Helvetica').fontSize(9);
    doc.text('Authorized Signature', centerX, y);
    y += 14;
    doc.text('Internship Coordination Office', centerX, y);
    y += 14;
    doc.text(data.issueDate, centerX, y);

    // ── Footer ──
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#888888')
      .text(
        `Generated by UIMMS | Letter: ${data.letterNumber} | Do not modify`,
        centerX,
        doc.page.height - 40,
        { width: pageWidth, align: 'center' }
      );

    doc.end();

    stream.on('finish', () => {
      const stats = fs.statSync(filePath);
      resolve({
        filePath,
        fileName,
        mimeType: 'application/pdf',
        fileSize: stats.size,
      });
    });

    stream.on('error', (err) => {
      reject(err);
    });
  });
}

/**
 * Retrieve the file path for a stored support-letter PDF.
 */
export function getSupportLetterFilePath(fileName) {
  const safeName = path.basename(fileName);
  const fullPath = path.join(STORAGE_DIR, safeName);
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

/**
 * Remove a stored file (cleanup on failure).
 */
export async function removeFile(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // best-effort cleanup
  }
}

export default { generateSupportLetterPdf, getSupportLetterFilePath, removeFile };
