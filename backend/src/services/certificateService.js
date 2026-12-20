import crypto from 'crypto';
import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import AppError from '../utils/AppError.js';
import {
  findCertificateByCode,
  findCertificateByOnchainId,
  findCertificatePdfByCode,
  findCertificatesByUserId,
  updateCertificatePdfStorage,
} from '../models/certificateModel.js';
import { readCertificateFromChain } from './blockchainService.js';
import { getFileFromIpfs, uploadBufferToIpfs } from './ipfsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const CERTIFICATES_DIR = path.resolve(__dirname, '../../certificates');
fs.mkdirSync(CERTIFICATES_DIR, { recursive: true });

export function buildVerificationUrl(certificateCode) {
  const baseOrigin = (env.allowedOrigins[0] || 'http://localhost:5173').replace(/\/$/, '');
  return `${baseOrigin}/verify/${encodeURIComponent(certificateCode)}`;
}

export async function generateQrPngBuffer(verificationUrl) {
  return QRCode.toBuffer(verificationUrl, {
    type: 'png',
    width: 220,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f3d2e',
      light: '#ffffff',
    },
  });
}

export async function generateQrDataUrl(verificationUrl) {
  return QRCode.toDataURL(verificationUrl, {
    width: 180,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f3d2e',
      light: '#ffffff',
    },
  });
}

export function assertCertificateEligible(cert) {
  if (!cert) {
    throw new AppError('Certificate not found.', 404);
  }

  const validStatus =
    cert.activityStatus === 'VERIFIED_ON_BLOCKCHAIN' ||
    cert.activityStatus === 'APPROVED';

  if (!validStatus || cert.txStatus !== 'CONFIRMED' || !cert.txHash || !cert.contractAddress) {
    throw new AppError(
      'Certificate cannot be generated before confirmed on-chain verification.',
      409
    );
  }
}

function formatNetworkLabel(cert) {
  if (cert.chainId === 11155111 || cert.network === 'sepolia') {
    return `Ethereum Sepolia (Chain ID ${cert.chainId || 11155111})`;
  }
  return `Ethereum Sepolia / Local EVM (Network: ${cert.network || 'hardhat'}, Chain ID ${cert.chainId || 'N/A'})`;
}

function renderCertificatePdfBuffer(cert, qrBuffer, verificationUrl) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 36,
      info: {
        Title: `Carbon Quest Certificate - ${cert.certificateCode}`,
        Author: 'Carbon Quest Verification Platform',
        Subject: `Verified Green Activity: ${cert.activityTitle}`,
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    // Soft mint background
    doc.rect(0, 0, pageWidth, pageHeight).fill('#f6fbf8');

    // Outer forest-green border and inner emerald accent border
    doc
      .lineWidth(4)
      .strokeColor('#0f3d2e')
      .rect(20, 20, pageWidth - 40, pageHeight - 40)
      .stroke();
    doc
      .lineWidth(1.5)
      .strokeColor('#22c55e')
      .rect(28, 28, pageWidth - 56, pageHeight - 56)
      .stroke();

    // Header band
    doc.rect(28, 28, pageWidth - 56, 86).fill('#0f3d2e');

    doc
      .fillColor('#dcfce7')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('CARBON QUEST  •  BLOCKCHAIN GREEN ACTIVITY VERIFICATION', 48, 44);

    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(24)
      .text('CERTIFICATE OF VERIFIED GREEN ACTION', 48, 64);

    // Certificate ID pill on top-right of header
    doc
      .roundedRect(pageWidth - 236, 46, 188, 48, 8)
      .fill('#15803d');
    doc
      .fillColor('#dcfce7')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('CERTIFICATE ID', pageWidth - 222, 54, { width: 160, align: 'center' });
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text(cert.certificateCode, pageWidth - 222, 69, { width: 160, align: 'center' });

    // Recipient & Activity Section
    let y = 136;
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(11)
      .text('This certificate confirms that', 48, y);

    y += 18;
    doc
      .fillColor('#06281e')
      .font('Helvetica-Bold')
      .fontSize(22)
      .text(cert.userName, 48, y);

    y += 28;
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(9.5)
      .text(`Contributor Wallet: ${cert.userWallet || 'N/A'}`, 48, y);

    y += 22;
    doc
      .fillColor('#0f3d2e')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text(cert.activityTitle, 48, y, { width: 520 });

    y += 26;
    // Key activity attributes in a clean green box
    doc
      .roundedRect(48, y, 520, 62, 8)
      .fillAndStroke('#ffffff', '#bbf7d0');

    doc
      .fillColor('#0f3d2e')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text('CATEGORY', 64, y + 12)
      .text('ACTIVITY DATE', 235, y + 12)
      .text('ADMIN VERIFICATION STATUS', 375, y + 12);

    doc
      .fillColor('#0f172a')
      .font('Helvetica')
      .fontSize(10.5)
      .text(cert.category, 64, y + 29, { width: 160 })
      .text(cert.activityDate, 235, y + 29, { width: 125 })
      .fillColor('#15803d')
      .font('Helvetica-Bold')
      .text(`Verified (${cert.activityStatus})`, 375, y + 29, { width: 185 });

    // Blockchain & IPFS Proof Panel
    y += 80;
    doc
      .roundedRect(48, y, 520, 184, 8)
      .fillAndStroke('#ffffff', '#dce7e0');

    doc
      .fillColor('#0f3d2e')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('ETHEREUM BLOCKCHAIN & IPFS VERIFICATION RECORD', 64, y + 14);

    const proofRows = [
      ['Blockchain Network:', formatNetworkLabel(cert)],
      ['On-Chain Cert ID:', `#${cert.onchainCertificateId} (Block #${cert.blockNumber ?? 'N/A'})`],
      ['Contract Address:', cert.contractAddress],
      ['Transaction Hash:', cert.txHash],
      ['IPFS Evidence CID:', cert.ipfsCid],
      ['Verified Timestamp:', new Date(cert.verifiedAt).toISOString()],
    ];

    let rowY = y + 38;
    for (const [label, value] of proofRows) {
      doc
        .fillColor('#475569')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(label, 64, rowY, { width: 120 });

      doc
        .fillColor('#0f172a')
        .font('Courier')
        .fontSize(8.5)
        .text(String(value), 186, rowY, { width: 368 });

      rowY += 22;
    }

    // QR Code Verification Box on the right
    const qrBoxX = pageWidth - 236;
    const qrBoxY = 148;
    doc
      .roundedRect(qrBoxX, qrBoxY, 188, 252, 10)
      .fillAndStroke('#ffffff', '#bbf7d0');

    doc
      .fillColor('#0f3d2e')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('SCAN TO VERIFY', qrBoxX + 14, qrBoxY + 16, {
        width: 160,
        align: 'center',
      });

    doc.image(qrBuffer, qrBoxX + 24, qrBoxY + 38, {
      fit: [140, 140],
      align: 'center',
    });

    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8)
      .text(verificationUrl, qrBoxX + 14, qrBoxY + 190, {
        width: 160,
        align: 'center',
      });

    doc
      .fillColor('#15803d')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('Tamper-Evident On-Chain Record', qrBoxX + 14, qrBoxY + 225, {
        width: 160,
        align: 'center',
      });

    // Footer disclaimer
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        'Carbon Quest certificates attest to administrator verification and immutable Ethereum + IPFS evidence anchoring.',
        48,
        pageHeight - 50,
        { width: pageWidth - 96, align: 'center' }
      );

    doc.end();
  });
}

export async function generateAndStoreCertificatePdf(certificateCode) {
  const cert = await findCertificateByCode(certificateCode);
  assertCertificateEligible(cert);

  const verificationUrl = buildVerificationUrl(cert.certificateCode);
  const qrBuffer = await generateQrPngBuffer(verificationUrl);
  const pdfBuffer = await renderCertificatePdfBuffer(cert, qrBuffer, verificationUrl);

  const safeFileName = `CarbonQuest-Certificate-${cert.certificateCode.replace(/[^a-zA-Z0-9-_]/g, '')}.pdf`;

  let pdfIpfsCid = null;
  try {
    const pinned = await uploadBufferToIpfs(pdfBuffer, safeFileName, 'application/pdf');
    pdfIpfsCid = pinned?.cid || null;
  } catch (err) {
    // Keep certificate issuance resilient even if IPFS pinning for the PDF fails transiently
    console.warn(`[Certificate IPFS Pin Warning] ${err.message}`);
  }

  const persistentRef = pdfIpfsCid
    ? `ipfs://${pdfIpfsCid}`
    : `db-storage://certificates/${safeFileName}`;

  await updateCertificatePdfStorage(cert.id, {
    pdfPath: persistentRef,
    pdfIpfsCid,
    pdfData: pdfBuffer,
  });

  return {
    cert,
    fileName: safeFileName,
    relativePath: persistentRef,
    pdfIpfsCid,
    pdfBuffer,
    qrBuffer,
    verificationUrl,
  };
}

export async function getUserCertificatesWithQr(userId) {
  const rows = await findCertificatesByUserId(userId);
  return Promise.all(
    rows.map(async (cert) => {
      const verificationUrl = buildVerificationUrl(cert.certificateCode);
      const qrDataUrl = await generateQrDataUrl(verificationUrl);
      return {
        ...cert,
        verificationUrl,
        qrDataUrl,
        downloadEndpoint: `/api/certificates/${encodeURIComponent(cert.certificateCode)}/download`,
      };
    })
  );
}

export async function getDownloadableCertificatePdf(certificateCode, requester) {
  const cert = await findCertificateByCode(certificateCode);
  assertCertificateEligible(cert);

  if (requester.role !== 'ADMIN' && cert.userId !== requester.id) {
    throw new AppError('Forbidden: you can only download your own certificates.', 403);
  }

  const safeFileName = `CarbonQuest-Certificate-${cert.certificateCode.replace(/[^a-zA-Z0-9-_]/g, '')}.pdf`;
  const storedPdf = await findCertificatePdfByCode(cert.certificateCode);

  if (storedPdf?.pdfData && Buffer.isBuffer(storedPdf.pdfData) && storedPdf.pdfData.length > 0) {
    return { cert, fileName: safeFileName, pdfBuffer: storedPdf.pdfData };
  }

  if (storedPdf?.pdfIpfsCid) {
    try {
      const ipfsFile = await getFileFromIpfs(storedPdf.pdfIpfsCid);
      if (ipfsFile?.buffer?.length > 0) {
        await updateCertificatePdfStorage(cert.id, {
          pdfPath: `ipfs://${storedPdf.pdfIpfsCid}`,
          pdfIpfsCid: storedPdf.pdfIpfsCid,
          pdfData: ipfsFile.buffer,
        });
        return { cert, fileName: safeFileName, pdfBuffer: ipfsFile.buffer };
      }
    } catch {
      // Fall through to deterministic regeneration and re-persistence
    }
  }

  const generated = await generateAndStoreCertificatePdf(cert.certificateCode);
  return {
    cert: generated.cert,
    fileName: generated.fileName,
    pdfBuffer: generated.pdfBuffer,
  };
}

export async function verifyPublicCertificate(identifier) {
  const trimmed = String(identifier || '').trim();
  if (!trimmed) {
    throw new AppError('Certificate ID is required.', 400);
  }

  const isNumericId = /^\d+$/.test(trimmed);
  const dbCert = isNumericId
    ? await findCertificateByOnchainId(Number(trimmed))
    : await findCertificateByCode(trimmed);

  // Unknown certificate in both DB and chain (if non-numeric and not in DB, cannot resolve an on-chain uint256 ID)
  if (!dbCert && !isNumericId) {
    return {
      verdict: 'INVALID',
      isVerified: false,
      reason: `No certificate record found for ID "${trimmed}". Rejected or pending activities never receive blockchain certificates.`,
      certificateId: trimmed,
      checks: {
        existsInDatabase: false,
        existsOnBlockchain: false,
        statusConfirmed: false,
        userAddressMatch: false,
        categoryMatch: false,
        ipfsCidMatch: false,
        metadataHashMatch: false,
        timestampMatch: false,
      },
      databaseRecord: null,
      blockchainRecord: null,
    };
  }

  const targetOnchainId = dbCert
    ? dbCert.onchainCertificateId
    : Number(trimmed);

  if (!Number.isInteger(targetOnchainId) || targetOnchainId <= 0) {
    return {
      verdict: 'INVALID',
      isVerified: false,
      reason: `Invalid certificate ID "${trimmed}".`,
      certificateId: trimmed,
      checks: {
        existsInDatabase: Boolean(dbCert),
        existsOnBlockchain: false,
        statusConfirmed: false,
        userAddressMatch: false,
        categoryMatch: false,
        ipfsCidMatch: false,
        metadataHashMatch: false,
        timestampMatch: false,
      },
      databaseRecord: null,
      blockchainRecord: null,
    };
  }

  let onChain;
  try {
    onChain = await readCertificateFromChain(targetOnchainId);
  } catch (err) {
    return {
      verdict: 'INVALID',
      isVerified: false,
      reason: `Cannot cross-check smart contract on Ethereum: ${err.message}`,
      certificateId: dbCert?.certificateCode || trimmed,
      checks: {
        existsInDatabase: Boolean(dbCert),
        existsOnBlockchain: false,
        statusConfirmed: false,
        userAddressMatch: false,
        categoryMatch: false,
        ipfsCidMatch: false,
        metadataHashMatch: false,
        timestampMatch: false,
      },
      databaseRecord: dbCert
        ? {
            certificateCode: dbCert.certificateCode,
            onchainCertificateId: dbCert.onchainCertificateId,
            userName: dbCert.userName,
            userWallet: dbCert.userWallet,
            activityTitle: dbCert.activityTitle,
            category: dbCert.category,
            activityDate: dbCert.activityDate,
            location: dbCert.location,
            ipfsCid: dbCert.ipfsCid,
            txHash: dbCert.txHash,
            blockNumber: dbCert.blockNumber,
            contractAddress: dbCert.contractAddress,
            chainId: dbCert.chainId,
            network: dbCert.network,
          }
        : null,
      blockchainRecord: null,
    };
  }

  if (!onChain.existsOnChain) {
    return {
      verdict: 'INVALID',
      isVerified: false,
      reason:
        dbCert
          ? 'Tamper warning: database record exists, but certificate does NOT exist on the CarbonQuest smart contract.'
          : `Certificate #${targetOnchainId} does not exist on the CarbonQuest smart contract.`,
      certificateId: dbCert?.certificateCode || trimmed,
      checks: {
        existsInDatabase: Boolean(dbCert),
        existsOnBlockchain: false,
        statusConfirmed: false,
        userAddressMatch: false,
        categoryMatch: false,
        ipfsCidMatch: false,
        metadataHashMatch: false,
        timestampMatch: false,
      },
      databaseRecord: dbCert || null,
      blockchainRecord: onChain,
    };
  }

  // On-chain exists; cross-check against PostgreSQL record
  if (!dbCert) {
    return {
      verdict: 'INVALID',
      isVerified: false,
      reason: `On-chain certificate #${targetOnchainId} exists on contract, but no matching Carbon Quest database record was found.`,
      certificateId: String(targetOnchainId),
      checks: {
        existsInDatabase: false,
        existsOnBlockchain: true,
        statusConfirmed: false,
        userAddressMatch: false,
        categoryMatch: false,
        ipfsCidMatch: false,
        metadataHashMatch: false,
        timestampMatch: false,
      },
      databaseRecord: null,
      blockchainRecord: onChain,
    };
  }

  const statusConfirmed =
    (dbCert.activityStatus === 'VERIFIED_ON_BLOCKCHAIN' ||
      dbCert.activityStatus === 'APPROVED') &&
    dbCert.txStatus === 'CONFIRMED' &&
    Boolean(dbCert.txHash);

  const userAddressMatch =
    Boolean(dbCert.userWallet) &&
    onChain.userAddress.toLowerCase() === dbCert.userWallet.toLowerCase();

  const categoryMatch = onChain.category === dbCert.category;
  const ipfsCidMatch =
    onChain.ipfsCid === dbCert.ipfsCid &&
    (!dbCert.evidenceIpfsCid || onChain.ipfsCid === dbCert.evidenceIpfsCid);

  const canonicalPayload = JSON.stringify({
    userId: dbCert.userId,
    title: String(dbCert.activityTitle || '').trim(),
    category: dbCert.category,
    description: String(dbCert.activityDescription || '').trim(),
    activityDate: dbCert.activityDate,
    location: String(dbCert.location || '').trim(),
    photoSha256: dbCert.evidenceSha256,
  });
  const recomputedMetadataHash = dbCert.evidenceSha256
    ? '0x' + crypto.createHash('sha256').update(canonicalPayload).digest('hex')
    : null;

  const metadataHashMatch =
    Boolean(dbCert.metadataHash) &&
    Boolean(dbCert.activityMetadataHash) &&
    onChain.metadataHash.toLowerCase() === dbCert.metadataHash.toLowerCase() &&
    onChain.metadataHash.toLowerCase() === dbCert.activityMetadataHash.toLowerCase() &&
    (!recomputedMetadataHash ||
      onChain.metadataHash.toLowerCase() === recomputedMetadataHash.toLowerCase());

  const dbVerifiedUnix = dbCert.verifiedAt
    ? Math.floor(new Date(dbCert.verifiedAt).getTime() / 1000)
    : 0;
  const timestampMatch =
    onChain.verifiedAtUnix > 0 &&
    Math.abs(onChain.verifiedAtUnix - dbVerifiedUnix) <= 2;

  const contractAddressMatch =
    Boolean(dbCert.contractAddress) &&
    onChain.contractAddress.toLowerCase() === dbCert.contractAddress.toLowerCase();

  const checks = {
    existsInDatabase: true,
    existsOnBlockchain: true,
    statusConfirmed,
    userAddressMatch,
    categoryMatch,
    ipfsCidMatch,
    metadataHashMatch,
    timestampMatch,
    contractAddressMatch,
  };

  const isVerified = Object.values(checks).every(Boolean);

  const explorerTxUrl =
    onChain.chainId === 11155111 && dbCert.txHash
      ? `https://sepolia.etherscan.io/tx/${dbCert.txHash}`
      : null;
  const explorerContractUrl =
    onChain.chainId === 11155111
      ? `https://sepolia.etherscan.io/address/${onChain.contractAddress}`
      : null;

  return {
    verdict: isVerified ? 'VERIFIED' : 'INVALID',
    isVerified,
    reason: isVerified
      ? 'Certificate verified: PostgreSQL metadata matches the CarbonQuest smart contract record.'
      : 'Certificate mismatch detected between PostgreSQL and the CarbonQuest smart contract.',
    certificateId: dbCert.certificateCode,
    onchainCertificateId: onChain.certificateId,
    checks,
    explorerTxUrl,
    explorerContractUrl,
    databaseRecord: {
      certificateCode: dbCert.certificateCode,
      onchainCertificateId: dbCert.onchainCertificateId,
      userName: dbCert.userName,
      userWallet: dbCert.userWallet,
      activityTitle: dbCert.activityTitle,
      category: dbCert.category,
      activityDate: dbCert.activityDate,
      location: dbCert.location,
      ipfsCid: dbCert.ipfsCid,
      photoUrl: `/api/activities/evidence/${dbCert.ipfsCid}`,
      txHash: dbCert.txHash,
      blockNumber: dbCert.blockNumber,
      contractAddress: dbCert.contractAddress,
      chainId: dbCert.chainId,
      network: dbCert.network,
      verifiedAt: new Date(dbVerifiedUnix * 1000).toISOString(),
    },
    blockchainRecord: {
      certificateId: onChain.certificateId,
      userAddress: onChain.userAddress,
      category: onChain.category,
      ipfsCid: onChain.ipfsCid,
      metadataHash: onChain.metadataHash,
      contractAddress: onChain.contractAddress,
      chainId: onChain.chainId,
      verifiedBy: onChain.verifiedBy,
      verifiedAtUnix: onChain.verifiedAtUnix,
      verifiedAt: new Date(onChain.verifiedAtUnix * 1000).toISOString(),
    },
  };
}
