import { success } from '../utils/apiResponse.js';
import * as supportLetterService from '../services/supportLetterService.js';
import fs from 'node:fs';

/**
 * Support letter controller (thin). All logic lives in supportLetterService.
 */

export async function generate(req, res, next) {
  try {
    const letter = await supportLetterService.generateSupportLetter(
      req.params.id,
      req.user,
      req
    );
    return success(res, { status: 201, message: 'Support letter generated', data: letter });
  } catch (err) {
    return next(err);
  }
}

export async function getByPlacement(req, res, next) {
  try {
    const letter = await supportLetterService.getSupportLetterByPlacement(
      req.params.id,
      req.user
    );
    return success(res, { message: 'Support letter retrieved', data: letter });
  } catch (err) {
    return next(err);
  }
}

export async function downloadPdf(req, res, next) {
  try {
    const result = await supportLetterService.getSupportLetterPdfPath(
      req.params.id,
      req.user
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="support-letter-${result.letterNumber}.pdf"`
    );
    const stream = fs.createReadStream(result.filePath);
    stream.pipe(res);
  } catch (err) {
    return next(err);
  }
}

export default { generate, getByPlacement, downloadPdf };
