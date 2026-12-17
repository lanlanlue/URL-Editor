import fs from 'fs';
import path from 'path';
import { fireEvent } from '@testing-library/dom';
import { initQrCodeModal, openQrCodeModal } from './qrCodeModal';
import { clearAllToasts } from '../components/toast';

jest.mock('../../core/i18n', () => ({
  __esModule: true,
  default: {
    t: (key, opts) => {
      if (opts && typeof opts === 'object') {
        return `${key}:${JSON.stringify(opts)}`;
      }
      return key;
    },
  },
}));

describe('ui/modals/qrCodeModal', () => {
  beforeEach(() => {
    document.body.innerHTML = fs.readFileSync(
      path.resolve(__dirname, '../../../../src/index.html'),
      'utf8'
    );
    const canvas = document.getElementById('qrcode-canvas');
    if (canvas) {
      canvas.getContext = jest.fn().mockReturnValue({
        fillStyle: '',
        fillRect: jest.fn(),
        beginPath: jest.fn(),
        roundRect: jest.fn(),
        fill: jest.fn(),
        drawImage: jest.fn(),
      });
    }
    initQrCodeModal();
  });

  afterEach(() => {
    clearAllToasts();
    document.body.innerHTML = '';
    delete navigator.clipboard;
    delete document.execCommand;
  });

  test('keeps modal title as qrcode.title and displays card title in subtitle', () => {
    openQrCodeModal('https://example.com/qa', 'QA Portal');

    expect(document.getElementById('qrcode-title').textContent).toBe(
      'qrcode.title'
    );
    const subtitle = document.getElementById('qrcode-subtitle');
    expect(subtitle.textContent).toBe('QA Portal');
    expect(subtitle.classList.contains('hidden')).toBe(false);
  });

  test('hides subtitle when opened from editor without a distinct card title', () => {
    openQrCodeModal('https://example.com/qa', '');

    expect(document.getElementById('qrcode-title').textContent).toBe(
      'qrcode.title'
    );
    expect(
      document.getElementById('qrcode-subtitle').classList.contains('hidden')
    ).toBe(true);
  });

  test('shows toast and status feedback when copying QR Code URL', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    openQrCodeModal('https://example.com/copy-me', 'Copy Card');
    fireEvent.click(document.getElementById('qrcode-copy-btn'));

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(writeText).toHaveBeenCalledWith('https://example.com/copy-me');
    expect(document.getElementById('qrcode-copy-status').textContent).toBe(
      'qrcode.copySuccess'
    );
    const toast = document.querySelector('.toast-item--success');
    expect(toast).not.toBeNull();
    expect(toast.textContent).toContain('qrcode.copySuccess');
  });

  test('shows capacity warning for overly long URLs', () => {
    const longUrl = `https://example.com/?payload=${'a'.repeat(300)}`;
    openQrCodeModal(longUrl, '');

    const metricsEl = document.getElementById('qrcode-metrics');
    expect(metricsEl.classList.contains('qrcode-metrics--danger')).toBe(true);
    expect(metricsEl.textContent).toContain('qrcode.capacityExceededWarn');
  });

  test('mounts fallback textarea inside open dialog when Clipboard API fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: jest.fn().mockRejectedValue(new Error('NotAllowedError')),
      },
    });

    const dialog = document.getElementById('qrcode-modal');
    let parentDuringCopy = null;
    document.execCommand = jest.fn(() => {
      const textarea = dialog.querySelector('textarea');
      parentDuringCopy = textarea ? textarea.parentNode : null;
      return true;
    });

    openQrCodeModal('https://example.com/fallback', 'Fallback');
    fireEvent.click(document.getElementById('qrcode-copy-btn'));

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(parentDuringCopy).toBe(dialog);
    const copyBtn = document.getElementById('qrcode-copy-btn');
    expect(copyBtn.classList.contains('is-copied')).toBe(true);
    expect(copyBtn.textContent).toBe('urlList.card.copied');
    expect(document.getElementById('qrcode-copy-status').textContent).toBe(
      'qrcode.copySuccess'
    );
    expect(document.querySelector('.toast-item--success')).not.toBeNull();
  });

  test('shows manual-copy error feedback when both clipboard API and execCommand fail', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: jest.fn().mockRejectedValue(new Error('Denied')),
      },
    });
    document.execCommand = jest.fn(() => false);

    openQrCodeModal('https://example.com/manual', 'Manual');
    fireEvent.click(document.getElementById('qrcode-copy-btn'));

    await new Promise((resolve) => setTimeout(resolve, 0));

    const copyBtn = document.getElementById('qrcode-copy-btn');
    const statusEl = document.getElementById('qrcode-copy-status');
    expect(copyBtn.textContent).toBe('qrcode.copyFailedShort');
    expect(statusEl.classList.contains('is-error')).toBe(true);
    expect(statusEl.classList.contains('hidden')).toBe(false);
    expect(statusEl.textContent).toBe('qrcode.copyFailed');
    expect(document.querySelector('.toast-item--warning')).not.toBeNull();
  });
});
