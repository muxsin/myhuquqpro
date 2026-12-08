import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CertificateRenderData } from '@/entities/certificate';
import uzMessages from '@/shared/i18n/messages/uz.json';
import {
  buildSvgDataUrl,
  CERTIFICATE_PNG_HEIGHT,
  CERTIFICATE_PNG_WIDTH,
  DownloadCertificateButtons,
  exportCertificatePdf,
  exportCertificatePng,
} from './index';

const { addImageMock, saveMock, jsPdfCtorMock, toastErrorMock } = vi.hoisted(() => {
  const addImage = vi.fn();
  const save = vi.fn();
  const ctor = vi.fn().mockImplementation(function JsPdfMock() {
    return {
      internal: {
        pageSize: {
          getWidth: () => 297,
          getHeight: () => 210,
        },
      },
      addImage,
      save,
    };
  });
  return {
    addImageMock: addImage,
    saveMock: save,
    jsPdfCtorMock: ctor,
    toastErrorMock: vi.fn(),
  };
});

vi.mock('jspdf', () => ({
  jsPDF: jsPdfCtorMock,
}));

vi.mock('sonner', () => ({
  toast: {
    error: toastErrorMock,
    success: vi.fn(),
  },
}));

const sampleCert: CertificateRenderData = {
  publicCode: 'MHP-2345-ABCD',
  holderName: 'Ali Valiyev',
  topicName: { uz: 'Konstitutsiyaviy huquq' },
  percent: 95,
  grade: 'A+',
  issuedAt: '2026-12-08T10:00:00.000Z',
};

describe('features/download-certificate', () => {
  const drawImageMock = vi.fn();
  const anchorClickMock = vi.fn();
  let lastImageSrc = '';
  let lastCanvasSize = { width: 0, height: 0 };

  beforeEach(() => {
    addImageMock.mockReset();
    saveMock.mockReset();
    jsPdfCtorMock.mockClear();
    toastErrorMock.mockReset();
    drawImageMock.mockReset();
    anchorClickMock.mockReset();
    lastImageSrc = '';
    lastCanvasSize = { width: 0, height: 0 };

    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = '';
      set src(value: string) {
        this._src = value;
        lastImageSrc = value;
        queueMicrotask(() => {
          this.onload?.();
        });
      }
      get src() {
        return this._src;
      }
      decode() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal('Image', MockImage);

    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        const fakeCanvas = {
          set width(w: number) {
            lastCanvasSize.width = w;
          },
          get width() {
            return lastCanvasSize.width;
          },
          set height(h: number) {
            lastCanvasSize.height = h;
          },
          get height() {
            return lastCanvasSize.height;
          },
          getContext: () => ({ drawImage: drawImageMock }),
          toDataURL: () => 'data:image/png;base64,ZmFrZQ==',
        };
        return fakeCanvas as unknown as HTMLCanvasElement;
      }
      if (tagName === 'a') {
        const link = origCreateElement('a');
        link.click = anchorClickMock;
        return link;
      }
      return origCreateElement(tagName);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('builds data:image/svg+xml URI without blob URLs', () => {
    const uri = buildSvgDataUrl('<svg></svg>');
    expect(uri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(uri).not.toContain('blob:');
  });

  it('exports 2400x1700 PNG via Canvas loading SVG as data:image/svg+xml', async () => {
    await exportCertificatePng(sampleCert, { locale: 'uz' });

    expect(lastImageSrc.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(lastCanvasSize).toEqual({
      width: CERTIFICATE_PNG_WIDTH,
      height: CERTIFICATE_PNG_HEIGHT,
    });
    expect(drawImageMock).toHaveBeenCalledWith(expect.anything(), 0, 0, 2400, 1700);
    expect(anchorClickMock).toHaveBeenCalledOnce();
  });

  it('exports 1-page A4 landscape PDF via lazy jsPDF import', async () => {
    await exportCertificatePdf(sampleCert, { locale: 'uz' });

    expect(jsPdfCtorMock).toHaveBeenCalledWith({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });
    expect(addImageMock).toHaveBeenCalledWith(
      'data:image/png;base64,ZmFrZQ==',
      'PNG',
      0,
      0,
      297,
      210,
    );
    expect(saveMock).toHaveBeenCalledWith('MyHuquqPro-MHP-2345-ABCD.pdf');
  });

  it('DownloadCertificateButtons triggers PNG and PDF exports and shows toast on error', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <DownloadCertificateButtons certificate={sampleCert} />
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: uzMessages.certificate.downloadPng }));
    await waitFor(() => expect(anchorClickMock).toHaveBeenCalledOnce());

    await user.click(screen.getByRole('button', { name: uzMessages.certificate.downloadPdf }));
    await waitFor(() => expect(saveMock).toHaveBeenCalledOnce());

    saveMock.mockImplementationOnce(() => {
      throw new Error('PDF failed');
    });
    await user.click(screen.getByRole('button', { name: uzMessages.certificate.downloadPdf }));
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(uzMessages.certificate.downloadError),
    );
  });
});
