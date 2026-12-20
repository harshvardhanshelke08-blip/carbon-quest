import {
  getDownloadableCertificatePdf,
  getUserCertificatesWithQr,
  verifyPublicCertificate,
} from '../services/certificateService.js';

export async function listMyCertificates(req, res, next) {
  try {
    const certificates = await getUserCertificatesWithQr(req.user.id);
    res.status(200).json({
      success: true,
      data: {
        count: certificates.length,
        certificates,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function downloadCertificate(req, res, next) {
  try {
    const { fileName, pdfBuffer } = await getDownloadableCertificatePdf(
      req.params.certificateCode,
      req.user
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(pdfBuffer);
  } catch (err) {
    next(err);
  }
}

export async function verifyCertificate(req, res, next) {
  try {
    const verification = await verifyPublicCertificate(req.params.certificateId);
    res.status(200).json({
      success: true,
      data: verification,
    });
  } catch (err) {
    next(err);
  }
}
