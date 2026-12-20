import fs from 'fs/promises';
import { env } from '../config/env.js';
import AppError from '../utils/AppError.js';

const CID_REGEX = /^[a-zA-Z0-9]{10,128}$/;

export function isValidCid(cid) {
  return typeof cid === 'string' && CID_REGEX.test(cid.trim());
}

export function detectImageMimeType(buffer) {
  if (!buffer || buffer.length < 12) return 'application/octet-stream';

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return 'application/octet-stream';
}

function mapIpfsNetworkError(err, actionLabel) {
  if (err instanceof AppError) return err;

  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return new AppError(
      `IPFS Kubo request timed out while ${actionLabel}. Please ensure the Kubo daemon is running.`,
      504
    );
  }

  const code = err?.cause?.code || err?.code;
  if (code === 'ECONNREFUSED' || code === 'EHOSTUNREACH') {
    return new AppError(
      'Local IPFS Kubo node is currently unreachable. Start the Kubo daemon and retry.',
      503
    );
  }

  return new AppError(
    `IPFS error while ${actionLabel}: ${err.message}`,
    502
  );
}

export async function uploadFileToIpfs(filePath, fileName, mimeType) {
  const fileBuffer = await fs.readFile(filePath);
  const formData = new FormData();
  const blob = new Blob([fileBuffer], { type: mimeType });
  formData.append('file', blob, fileName);

  try {
    const response = await fetch(
      `${env.kuboApiUrl}/add?pin=true&cid-version=1`,
      {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(env.ipfsTimeoutMs),
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new AppError(
        `Kubo IPFS upload failed (HTTP ${response.status}): ${errText || 'Unknown error'}`,
        502
      );
    }

    const rawText = await response.text();
    // Kubo may return NDJSON lines; take the last non-empty JSON line
    const lines = rawText.trim().split('\n').filter(Boolean);
    const lastJson = JSON.parse(lines[lines.length - 1]);

    if (!lastJson?.Hash) {
      throw new AppError('Kubo IPFS response did not include a CID hash.', 502);
    }

    return {
      cid: lastJson.Hash,
      size: Number(lastJson.Size || fileBuffer.length),
      name: lastJson.Name || fileName,
    };
  } catch (err) {
    throw mapIpfsNetworkError(err, 'uploading photograph');
  }
}

export async function getFileFromIpfs(cid) {
  if (!isValidCid(cid)) {
    throw new AppError('Invalid IPFS CID format.', 400);
  }

  try {
    const response = await fetch(
      `${env.kuboApiUrl}/cat?arg=${encodeURIComponent(cid.trim())}`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(env.ipfsTimeoutMs),
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      if (response.status === 500 && errText.toLowerCase().includes('not found')) {
        throw new AppError(`IPFS object not found for CID: ${cid}`, 404);
      }
      throw new AppError(
        `Kubo IPFS retrieval failed (HTTP ${response.status}): ${errText || 'Unknown error'}`,
        502
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    return {
      buffer,
      mimeType: detectImageMimeType(buffer),
    };
  } catch (err) {
    throw mapIpfsNetworkError(err, 'retrieving photograph');
  }
}

export async function checkIpfsHealth() {
  try {
    const response = await fetch(`${env.kuboApiUrl}/version`, {
      method: 'POST',
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      return { status: 'unreachable', httpStatus: response.status };
    }

    const data = await response.json();
    return {
      status: 'connected',
      version: data.Version,
    };
  } catch (err) {
    return {
      status: 'disconnected',
      error: env.nodeEnv === 'development' ? err.message : 'IPFS daemon unreachable',
    };
  }
}
