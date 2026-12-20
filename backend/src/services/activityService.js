import crypto from 'crypto';
import AppError from '../utils/AppError.js';
import { formatActivityRow } from '../utils/activityFormatter.js';
import { removeUploadedFile } from '../middleware/uploadMiddleware.js';
import {
  createActivityWithEvidence,
  findActivitiesByUserId,
  findAllActivities,
  findEvidenceByCid,
  findUserActivityByMetadataHash,
} from '../models/activityModel.js';
import { getFileFromIpfs, uploadFileToIpfs } from './ipfsService.js';

export async function submitGreenActivity({
  userId,
  title,
  category,
  description,
  activityDate,
  location,
  file,
}) {
  const canonicalPayload = JSON.stringify({
    userId,
    title: title.trim(),
    category,
    description: description.trim(),
    activityDate,
    location: location.trim(),
    photoSha256: file.sha256Hash,
  });

  const metadataHash =
    '0x' + crypto.createHash('sha256').update(canonicalPayload).digest('hex');

  try {
    const duplicate = await findUserActivityByMetadataHash(userId, metadataHash);
    if (duplicate) {
      throw new AppError(
        'Duplicate submission detected. This exact activity and photograph were already submitted.',
        409
      );
    }

    const ipfsResult = await uploadFileToIpfs(
      file.path,
      file.originalname,
      file.mimetype
    );

    const { activity, evidence } = await createActivityWithEvidence({
      userId,
      title: title.trim(),
      category,
      description: description.trim(),
      activityDate,
      location: location.trim(),
      metadataHash,
      evidence: {
        ipfsCid: ipfsResult.cid,
        localPath: null,
        fileName: file.originalname,
        mimeType: file.mimetype,
        fileSizeBytes: file.size,
        sha256Hash: file.sha256Hash,
      },
    });

    return formatActivityRow({
      ...activity,
      ipfs_cid: evidence.ipfs_cid,
      local_path: evidence.local_path,
      file_name: evidence.file_name,
      mime_type: evidence.mime_type,
      file_size_bytes: evidence.file_size_bytes,
    });
  } finally {
    // Always remove temporary upload file once pinned to IPFS or on failure
    await removeUploadedFile(file.path);
  }
}

export async function getUserActivities(userId, statusFilter = null) {
  const rows = await findActivitiesByUserId(userId, statusFilter);
  return rows.map(formatActivityRow);
}

export async function getPublicActivities(filters = {}) {
  const rows = await findAllActivities(filters);
  return rows.map(formatActivityRow);
}

export async function retrieveEvidencePhotoByCid(cid) {
  const evidenceRecord = await findEvidenceByCid(cid);
  if (!evidenceRecord) {
    throw new AppError('No Carbon Quest evidence record found for this CID.', 404);
  }

  const fileData = await getFileFromIpfs(cid);
  return {
    buffer: fileData.buffer,
    mimeType: evidenceRecord.mime_type || fileData.mimeType,
    fileName: evidenceRecord.file_name,
  };
}
