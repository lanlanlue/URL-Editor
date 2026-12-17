import fs from 'fs';
import path from 'path';
import { fireEvent } from '@testing-library/dom';
import {
  detectEnvFromDomain,
  detectPortFromDomain,
  initUrlEditor,
} from './editor';
import { clearAllToasts } from './toast';

jest.mock('../../core/i18n', () => ({
  __esModule: true,
  default: {
    t: (key, opts) => {
      if (opts && typeof opts === 'object') {
        return `${key}:${JSON.stringify(opts)}`;
      }
      return key;
    },
    on: jest.fn(),
    off: jest.fn(),
  },
}));

describe('ui/components/editor', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = fs.readFileSync(
      path.resolve(__dirname, '../../../../src/index.html'),
      'utf8'
    );
  });

  afterEach(() => {
    clearAllToasts();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  test('detectEnvFromDomain and detectPortFromDomain identify env and port accurately', () => {
    expect(detectEnvFromDomain('url-editor.ointw.com')).toBe('prod');
    expect(detectEnvFromDomain('dev.url-editor.ointw.com')).toBe('dev');
    expect(detectEnvFromDomain('api-qa.example.com:8080')).toBe('qa');
    expect(detectEnvFromDomain('staging.example.com')).toBe('staging');
    expect(detectEnvFromDomain('localhost:3000')).toBeNull();
    expect(detectEnvFromDomain('127.0.0.1:8080')).toBeNull();

    expect(detectPortFromDomain('example.com:3000')).toBe('3000');
    expect(detectPortFromDomain('https://example.com:8080/path')).toBe('8080');
    expect(detectPortFromDomain('example.com')).toBeNull();
  });

  test('env and port chips stay synchronized with parsed domain', () => {
    initUrlEditor({ onSave: jest.fn(), onQrCode: jest.fn() });

    const input = document.getElementById('url-main-input');
    const parseBtn = document.getElementById('parse-btn');
    const devChip = document.querySelector('[data-env="dev"]');
    const prodChip = document.querySelector('[data-env="prod"]');
    const port3000Chip = document.querySelector('[data-port="3000"]');

    fireEvent.change(input, {
      target: { value: 'https://url-editor.ointw.com/' },
    });
    fireEvent.click(parseBtn);

    expect(prodChip.classList.contains('chip-btn--accent')).toBe(true);
    expect(prodChip.getAttribute('aria-pressed')).toBe('true');
    expect(devChip.classList.contains('chip-btn--accent')).toBe(false);

    fireEvent.click(devChip);
    expect(document.getElementById('domain').value).toBe(
      'dev.url-editor.ointw.com'
    );
    expect(devChip.classList.contains('chip-btn--accent')).toBe(true);
    expect(devChip.getAttribute('aria-pressed')).toBe('true');
    expect(prodChip.classList.contains('chip-btn--accent')).toBe(false);
    expect(prodChip.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(port3000Chip);
    expect(port3000Chip.classList.contains('chip-btn--accent')).toBe(true);
    expect(port3000Chip.getAttribute('aria-pressed')).toBe('true');
  });

  test('displays real-time URL metrics and 2048+ char length warning', () => {
    initUrlEditor({ onSave: jest.fn(), onQrCode: jest.fn() });

    const input = document.getElementById('url-main-input');
    const parseBtn = document.getElementById('parse-btn');
    const longUrl = `https://example.com/?q=${'a'.repeat(2060)}`;

    fireEvent.change(input, { target: { value: longUrl } });
    fireEvent.click(parseBtn);

    const metricsBar = document.getElementById('url-metrics-bar');
    const warningEl = document.getElementById('url-length-warning');
    expect(metricsBar.children.length).toBeGreaterThanOrEqual(3);
    expect(warningEl.classList.contains('hidden')).toBe(false);
    expect(warningEl.classList.contains('url-length-warning--warn')).toBe(true);
  });

  test('clicking QR Code button passes empty title instead of editor.title', () => {
    const onQrCode = jest.fn();
    initUrlEditor({ onSave: jest.fn(), onQrCode });

    const input = document.getElementById('url-main-input');
    fireEvent.change(input, { target: { value: 'https://example.com/test' } });
    fireEvent.click(document.getElementById('parse-btn'));
    fireEvent.click(document.getElementById('editor-qrcode-btn'));

    expect(onQrCode).toHaveBeenCalledWith('https://example.com/test', '');
  });
});
