import i18next from '../../core/i18n';
import {
  createQrCodeSvg,
  getQrCapacityInfo,
  renderQrCodeToCanvas,
} from '../../utils/qrCodeGenerator';
import { showToast } from '../components/toast';

let currentUrl = '';
let currentTitle = '';
let currentLogo = null;
let copyStatusTimer = null;

function fallbackCopyText(value, containerEl = null) {
  if (
    typeof document === 'undefined' ||
    typeof document.execCommand !== 'function'
  ) {
    return false;
  }
  const mountTarget =
    containerEl || document.querySelector('dialog[open]') || document.body;
  if (!mountTarget) return false;

  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.opacity = '0';
  mountTarget.appendChild(textarea);

  let ok = false;
  try {
    if (typeof textarea.focus === 'function') {
      textarea.focus({ preventScroll: true });
    }
    textarea.select();
    if (typeof textarea.setSelectionRange === 'function') {
      textarea.setSelectionRange(0, value.length);
    }
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    textarea.remove();
  }
  return ok;
}

function copyText(value, containerEl = null) {
  if (!value) return Promise.resolve(false);
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    let settled = false;
    const timeoutPromise = new Promise((resolve) => {
      setTimeout(() => {
        if (!settled) resolve('__timeout__');
      }, 500);
    });
    return Promise.race([
      navigator.clipboard
        .writeText(value)
        .then(() => {
          settled = true;
          return true;
        })
        .catch(() => {
          settled = true;
          return false;
        }),
      timeoutPromise,
    ]).then((res) => {
      if (res === true) return true;
      return fallbackCopyText(value, containerEl);
    });
  }
  return Promise.resolve(fallbackCopyText(value, containerEl));
}

function selectCodeText(element) {
  if (
    !element ||
    typeof window === 'undefined' ||
    typeof window.getSelection !== 'function' ||
    typeof document.createRange !== 'function'
  ) {
    return;
  }
  try {
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  } catch {
    // Ignore selection errors in restricted environments.
  }
}

function updateQrMetrics(url) {
  const metricsEl = document.getElementById('qrcode-metrics');
  if (!metricsEl) return;
  const info = getQrCapacityInfo(url);
  const summary = i18next.t('qrcode.metricsSummary', {
    chars: info.chars,
    bytes: info.bytes,
    maxBytes: info.maxBytes,
    version: info.version,
  });

  metricsEl.className = 'qrcode-metrics';
  if (info.exceedsCapacity) {
    metricsEl.classList.add('qrcode-metrics--danger');
    metricsEl.textContent = `${summary} · ${i18next.t('qrcode.capacityExceededWarn', { maxBytes: info.maxBytes })}`;
  } else if (info.density === 'high') {
    metricsEl.classList.add('qrcode-metrics--warn');
    metricsEl.textContent = `${summary} · ${i18next.t('qrcode.densityHighWarn')}`;
  } else {
    metricsEl.textContent = summary;
  }
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else {
    dialog.removeAttribute('open');
    dialog.classList.add('hidden');
  }
}

function getQrOptions() {
  return {
    margin: 4,
    dark: document.getElementById('qrcode-dark-color')?.value || '#000000',
    light: document.getElementById('qrcode-light-color')?.value || '#ffffff',
    rounded: document.getElementById('qrcode-rounded')?.checked || false,
    logo: currentLogo,
  };
}

function renderCurrentQrCode() {
  const canvas = document.getElementById('qrcode-canvas');
  if (canvas && currentUrl)
    renderQrCodeToCanvas(canvas, currentUrl, getQrOptions());
}

function loadLogo(file) {
  currentLogo = null;
  const supportedTypes = new Set(['image/png', 'image/jpeg']);
  if (
    !file ||
    !supportedTypes.has(file.type) ||
    file.size > 2 * 1024 * 1024 ||
    typeof FileReader === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    renderCurrentQrCode();
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      currentLogo = image;
      renderCurrentQrCode();
    };
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
}

/**
 * Initializes the QR code modal dialog handlers.
 */
export function initQrCodeModal() {
  const dialog = document.getElementById('qrcode-modal');
  if (!dialog || dialog.dataset.qrInitialized === 'true') return;
  dialog.dataset.qrInitialized = 'true';

  const closeBtn = document.getElementById('qrcode-close-btn');
  const copyBtn = document.getElementById('qrcode-copy-btn');

  const handleClose = () => closeDialog(dialog);

  if (closeBtn) closeBtn.addEventListener('click', handleClose);

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      handleClose();
    }
  });

  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      if (!currentUrl) return;
      const statusEl = document.getElementById('qrcode-copy-status');
      const codeEl = document.getElementById('qrcode-text-code');
      copyText(currentUrl, dialog).then((ok) => {
        clearTimeout(copyStatusTimer);
        if (ok) {
          copyBtn.textContent = i18next.t('urlList.card.copied');
          copyBtn.classList.add('is-copied');
          if (statusEl) {
            statusEl.textContent = i18next.t('qrcode.copySuccess');
            statusEl.classList.remove('hidden', 'is-error');
          }
          showToast(i18next.t('qrcode.copySuccess'), {
            type: 'success',
            duration: 2500,
          });
          copyStatusTimer = setTimeout(() => {
            copyBtn.textContent = i18next.t('qrcode.copyBtn');
            copyBtn.classList.remove('is-copied');
            if (statusEl) {
              statusEl.textContent = '';
              statusEl.classList.add('hidden');
            }
          }, 2000);
        } else {
          selectCodeText(codeEl);
          copyBtn.textContent = i18next.t('qrcode.copyFailedShort');
          copyBtn.classList.remove('is-copied');
          if (statusEl) {
            statusEl.textContent = i18next.t('qrcode.copyFailed');
            statusEl.classList.remove('hidden');
            statusEl.classList.add('is-error');
          }
          showToast(i18next.t('qrcode.copyFailed'), {
            type: 'warning',
            duration: 3000,
          });
          copyStatusTimer = setTimeout(() => {
            copyBtn.textContent = i18next.t('qrcode.copyBtn');
          }, 2000);
        }
      });
    });
  }

  ['qrcode-dark-color', 'qrcode-light-color', 'qrcode-rounded'].forEach(
    (id) => {
      const control = document.getElementById(id);
      control?.addEventListener('input', renderCurrentQrCode);
      control?.addEventListener('change', renderCurrentQrCode);
    }
  );

  document
    .getElementById('qrcode-logo-file')
    ?.addEventListener('change', (event) => {
      loadLogo(event.target.files?.[0]);
    });

  document
    .getElementById('qrcode-download-btn')
    ?.addEventListener('click', () => {
      if (!currentUrl) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 1024;
        renderQrCodeToCanvas(canvas, currentUrl, getQrOptions());
        if (typeof canvas.toDataURL !== 'function') return;
        const link = document.createElement('a');
        link.href = canvas.toDataURL('image/png');
        link.download = `${(currentTitle || 'url-editor-qr').replace(/[^a-z0-9_-]+/gi, '-')}.png`;
        link.click();
      } catch (err) {
        console.warn('[QRCode Canvas Export Failed]:', err);
        // Canvas export can be unavailable in restricted browser contexts.
      }
    });

  document
    .getElementById('qrcode-download-svg-btn')
    ?.addEventListener('click', () => {
      if (!currentUrl || typeof Blob === 'undefined' || !URL.createObjectURL)
        return;
      const svg = createQrCodeSvg(currentUrl, getQrOptions());
      if (!svg) return;
      const objectUrl = URL.createObjectURL(
        new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
      );
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${(currentTitle || 'url-editor-qr').replace(/[^a-z0-9_-]+/gi, '-')}.svg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    });
}

/**
 * Opens the QR Code modal and renders the QR code for the specified URL.
 * @param {string} url
 * @param {string} [title]
 */
export function openQrCodeModal(url, title = '') {
  if (!url) return;
  currentUrl = url;
  currentTitle = title;
  currentLogo = null;

  const dialog = document.getElementById('qrcode-modal');
  if (!dialog) return;

  const titleEl = document.getElementById('qrcode-title');
  const subtitleEl = document.getElementById('qrcode-subtitle');
  const textEl = document.getElementById('qrcode-text-code');
  const copyStatusEl = document.getElementById('qrcode-copy-status');
  const canvas = document.getElementById('qrcode-canvas');
  const copyBtn = document.getElementById('qrcode-copy-btn');

  if (titleEl) titleEl.textContent = i18next.t('qrcode.title');
  if (subtitleEl) {
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const editorTitle = i18next.t('editor.title');
    if (cleanTitle && cleanTitle !== url && cleanTitle !== editorTitle) {
      subtitleEl.textContent = cleanTitle;
      subtitleEl.classList.remove('hidden');
    } else {
      subtitleEl.textContent = '';
      subtitleEl.classList.add('hidden');
    }
  }
  if (textEl) textEl.textContent = url;
  if (copyStatusEl) {
    copyStatusEl.textContent = '';
    copyStatusEl.classList.remove('is-error');
    copyStatusEl.classList.add('hidden');
  }
  if (copyBtn) {
    copyBtn.textContent = i18next.t('qrcode.copyBtn');
    copyBtn.classList.remove('is-copied');
  }
  updateQrMetrics(url);

  const logoInput = document.getElementById('qrcode-logo-file');
  if (logoInput) logoInput.value = '';

  if (canvas) {
    renderQrCodeToCanvas(canvas, url, getQrOptions());
  }

  dialog.classList.remove('hidden');
  if (typeof dialog.showModal === 'function' && !dialog.open) {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', 'true');
    dialog.classList.remove('hidden');
  }
}
