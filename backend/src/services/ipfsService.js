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
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  return 'application/octet-stream';
}

function mapIpfsNetworkError(err, actionLabel) {
  if (err instanceof AppError) return err;

  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return new AppError(
      `IPFS request timed out while ${actionLabel}. Please try again shortly.`,
      504
    );
  }

  const code = err?.cause?.code || err?.code;
  if (code === 'ECONNREFUSED' || code === 'EHOSTUNREACH') {
    return new AppError(
      env.ipfsProvider === 'pinata'
        ? 'Hosted Pinata IPFS service is currently unreachable.'
        : 'Local IPFS Kubo node is currently unreachable. Start the Kubo daemon and retry.',
      503
    );
  }

  return new AppError(
    `IPFS error while ${actionLabel}: ${err.message}`,
    502
  );
}

async function uploadBufferToKubo(fileBuffer, fileName, mimeType) {
  const formData = new FormData();
  const blob = new Blob([fileBuffer], { type: mimeType });
  formData.append('file', blob, fileName);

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
}

async function uploadBufferToPinata(fileBuffer, fileName, mimeType) {
  if (!env.pinataJwt) {
    throw new AppError(
      'Pinata IPFS credentials are not configured on the backend (set PINATA_JWT).',
      503
    );
  }

  // Try Pinata V3 Files API first (standard for current Pinata API keys)
  const v3FormData = new FormData();
  v3FormData.append('file', new Blob([fileBuffer], { type: mimeType }), fileName);
  v3FormData.append('network', 'public');
  v3FormData.append('name', fileName);

  const v3Response = await fetch('https://uploads.pinata.cloud/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.pinataJwt}`,
    },
    body: v3FormData,
    signal: AbortSignal.timeout(env.ipfsTimeoutMs),
  });

  if (v3Response.ok) {
    const v3Payload = await v3Response.json();
    const cid = v3Payload?.data?.cid;
    if (!cid) {
      throw new AppError('Pinata V3 IPFS response did not include a CID.', 502);
    }
    return {
      cid,
      size: Number(v3Payload.data.size || fileBuffer.length),
      name: v3Payload.data.name || fileName,
    };
  }

  // Fall back to legacy Pinata V1 pinning API if V3 rejects the key's scope
  if (v3Response.status !== 401 && v3Response.status !== 403) {
    throw new AppError(
      `Pinata IPFS upload failed (HTTP ${v3Response.status}).`,
      502
    );
  }

  const formData = new FormData();
  const blob = new Blob([fileBuffer], { type: mimeType });
  formData.append('file', blob, fileName);
  formData.append('pinataMetadata', JSON.stringify({ name: fileName }));
  formData.append('pinataOptions', JSON.stringify({ cidVersion: 1 }));

  const response = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.pinataJwt}`,
    },
    body: formData,
    signal: AbortSignal.timeout(env.ipfsTimeoutMs),
  });

  if (!response.ok) {
    throw new AppError(
      `Pinata IPFS upload failed (HTTP ${response.status}). Check PINATA_JWT permissions.`,
      response.status === 401 || response.status === 403 ? 503 : 502
    );
  }

  const payload = await response.json();
  if (!payload?.IpfsHash) {
    throw new AppError('Pinata IPFS response did not include an IpfsHash CID.', 502);
  }

  return {
    cid: payload.IpfsHash,
    size: Number(payload.PinSize || fileBuffer.length),
    name: fileName,
  };
}

export async function uploadBufferToIpfs(fileBuffer, fileName, mimeType) {
  try {
    if (env.ipfsProvider === 'pinata') {
      return await uploadBufferToPinata(fileBuffer, fileName, mimeType);
    }
    return await uploadBufferToKubo(fileBuffer, fileName, mimeType);
  } catch (err) {
    throw mapIpfsNetworkError(err, 'uploading file');
  }
}

export async function uploadFileToIpfs(filePath, fileName, mimeType) {
  const fileBuffer = await fs.readFile(filePath);
  return uploadBufferToIpfs(fileBuffer, fileName, mimeType);
}

async function getFileFromKubo(cleanCid) {
  const response = await fetch(
    `${env.kuboApiUrl}/cat?arg=${encodeURIComponent(cleanCid)}`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(env.ipfsTimeoutMs),
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    if (response.status === 500 && errText.toLowerCase().includes('not found')) {
      throw new AppError(`IPFS object not found for CID: ${cleanCid}`, 404);
    }
    throw new AppError(
      `Kubo IPFS retrieval failed (HTTP ${response.status}): ${errText || 'Unknown error'}`,
      502
    );
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    buffer,
    mimeType: detectImageMimeType(buffer),
  };
}

async function getFileFromPinata(cleanCid) {
  const primaryBase = `https://${env.pinataGatewayDomain}/ipfs/${encodeURIComponent(cleanCid)}`;
  const primaryUrl = env.pinataGatewayToken
    ? `${primaryBase}?pinataGatewayToken=${encodeURIComponent(env.pinataGatewayToken)}`
    : primaryBase;

  const candidateUrls = [
    primaryUrl,
    `https://gateway.pinata.cloud/ipfs/${encodeURIComponent(cleanCid)}`,
    `https://ipfs.io/ipfs/${encodeURIComponent(cleanCid)}`,
  ];

  // Deduplicate URLs in case pinataGatewayDomain already is gateway.pinata.cloud
  const uniqueUrls = [...new Set(candidateUrls)];
  let lastStatus = null;

  for (const url of uniqueUrls) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(env.ipfsTimeoutMs),
      });
      if (response.ok) {
        const buffer = Buffer.from(await response.arrayBuffer());
        return {
          buffer,
          mimeType: detectImageMimeType(buffer),
        };
      }
      lastStatus = response.status;
    } catch {
      // Try next public/Pinata gateway
    }
  }

  if (lastStatus === 404) {
    throw new AppError(`IPFS object not found for CID: ${cleanCid}`, 404);
  }
  throw new AppError(
    `Pinata IPFS gateway retrieval failed${lastStatus ? ` (HTTP ${lastStatus})` : ''}.`,
    502
  );
}

export async function getFileFromIpfs(cid) {
  if (!isValidCid(cid)) {
    throw new AppError('Invalid IPFS CID format.', 400);
  }

  const cleanCid = cid.trim();
  try {
    if (env.ipfsProvider === 'pinata') {
      return await getFileFromPinata(cleanCid);
    }
    return await getFileFromKubo(cleanCid);
  } catch (err) {
    throw mapIpfsNetworkError(err, 'retrieving file');
  }
}

export async function checkIpfsHealth() {
  if (env.ipfsProvider === 'pinata') {
    if (!env.pinataJwt) {
      return {
        status: 'not_configured',
        provider: 'pinata',
        error: 'PINATA_JWT is missing',
      };
    }

    try {
      const response = await fetch('https://api.pinata.cloud/data/testAuthentication', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${env.pinataJwt}`,
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) {
        return {
          status: 'unreachable',
          provider: 'pinata',
          httpStatus: response.status,
        };
      }
      const data = await response.json();
      return {
        status: 'connected',
        provider: 'pinata',
        message: data.message || 'Authenticated',
      };
    } catch (err) {
      return {
        status: 'disconnected',
        provider: 'pinata',
        error: env.nodeEnv === 'development' ? err.message : 'Pinata IPFS unreachable',
      };
    }
  }

  try {
    const response = await fetch(`${env.kuboApiUrl}/version`, {
      method: 'POST',
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      return { status: 'unreachable', provider: 'kubo', httpStatus: response.status };
    }

    const data = await response.json();
    return {
      status: 'connected',
      provider: 'kubo',
      version: data.Version,
    };
  } catch (err) {
    return {
      status: 'disconnected',
      provider: 'kubo',
      error: env.nodeEnv === 'development' ? err.message : 'IPFS daemon unreachable',
    };
  }
}
