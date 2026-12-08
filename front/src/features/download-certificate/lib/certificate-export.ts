import type { BuildCertificateSvgOptions, CertificateRenderData } from '@/entities/certificate';

export const CERTIFICATE_PNG_WIDTH = 2400;
export const CERTIFICATE_PNG_HEIGHT = 1700;

export function buildSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => undefined);
      }
      resolve(img);
    };
    img.onerror = () => {
      reject(new Error('Failed to load certificate SVG image'));
    };
    img.src = src;
  });
}

export async function renderCertificateToPngDataUrl(
  certificate: CertificateRenderData,
  options: BuildCertificateSvgOptions = {},
): Promise<string> {
  const { buildCertificateSvg } = await import('@/entities/certificate');
  const svg = buildCertificateSvg(certificate, options);
  const svgDataUrl = buildSvgDataUrl(svg);
  const image = await loadImage(svgDataUrl);

  const canvas = document.createElement('canvas');
  canvas.width = CERTIFICATE_PNG_WIDTH;
  canvas.height = CERTIFICATE_PNG_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable');
  }

  ctx.drawImage(image, 0, 0, CERTIFICATE_PNG_WIDTH, CERTIFICATE_PNG_HEIGHT);
  return canvas.toDataURL('image/png');
}

function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function exportCertificatePng(
  certificate: CertificateRenderData,
  options: BuildCertificateSvgOptions = {},
): Promise<void> {
  const pngDataUrl = await renderCertificateToPngDataUrl(certificate, options);
  triggerDataUrlDownload(pngDataUrl, `MyHuquqPro-${certificate.publicCode}.png`);
}

export async function exportCertificatePdf(
  certificate: CertificateRenderData,
  options: BuildCertificateSvgOptions = {},
): Promise<void> {
  const pngDataUrl = await renderCertificateToPngDataUrl(certificate, options);
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  doc.addImage(pngDataUrl, 'PNG', 0, 0, width, height);
  doc.save(`MyHuquqPro-${certificate.publicCode}.pdf`);
}
