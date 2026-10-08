import { success } from '../utils/apiResponse.js';
import * as documentService from '../services/documentService.js';

/**
 * Documents controller (thin). All logic lives in documentService.
 */

export async function list(req, res, next) {
  try {
    const { items, meta } = await documentService.listDocuments({
      user: req.user,
      placementId: req.params.id,
      query: req.query,
    });
    return success(res, { message: 'Documents retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function upload(req, res, next) {
  try {
    const doc = await documentService.uploadDocument({
      user: req.user,
      placementId: req.params.id,
      file: req.file,
      payload: req.body,
      req,
    });
    return success(res, { status: 201, message: 'Document uploaded', data: doc });
  } catch (err) {
    return next(err);
  }
}

export async function get(req, res, next) {
  try {
    const doc = await documentService.getDocument({
      user: req.user,
      documentId: req.params.id,
      forDownload: false,
    });
    return success(res, { message: 'Document retrieved', data: doc });
  } catch (err) {
    return next(err);
  }
}

export async function download(req, res, next) {
  try {
    const doc = await documentService.getDocument({
      user: req.user,
      documentId: req.params.id,
      forDownload: true,
    });
    return res.download(doc.filePath, doc.fileName, (err) => {
      if (err && !res.headersSent) return next(err);
    });
  } catch (err) {
    return next(err);
  }
}

export async function review(req, res, next) {
  try {
    const doc = await documentService.reviewDocument({
      user: req.user,
      documentId: req.params.id,
      payload: req.body,
      req,
    });
    return success(res, { message: 'Document updated', data: doc });
  } catch (err) {
    return next(err);
  }
}

export default { list, upload, get, download, review };


/**
 * Get version history for a document (Task #4)
 */
export async function getVersionHistory(req, res, next) {
  try {
    const history = await documentService.getDocumentVersionHistory({
      user: req.user,
      documentId: req.params.id,
    });
    return success(res, { 
      message: 'Version history retrieved', 
      data: history 
    });
  } catch (err) {
    return next(err);
  }
}
