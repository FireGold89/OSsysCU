/* ─── main.js — 核心應用邏輯 ───────────────────────────── */
const API = `${window.location.origin}/api`;

/** 所有 /api 請求帶 Session Cookie（登入後上傳／PDF 等） */
(function patchFetchCredentials() {
  const origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const opts = init ? { ...init } : {};
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('/api/') && !opts.credentials) {
      opts.credentials = 'include';
    }
    return origFetch(input, opts);
  };
})();

// ─── 主題（Light / Dark）──────────────────────────────────
const Theme = {
  STORAGE_KEY: 'qs_theme',

  init() {
    this._syncToggleUI();
    document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.set(btn.getAttribute('data-theme-pick')));
    });
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        if (!localStorage.getItem(this.STORAGE_KEY)) {
          this.set(e.matches ? 'dark' : 'light', { animate: true, persist: false });
        }
      });
    }
  },

  get() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  },

  set(theme, opts = {}) {
    const next = theme === 'light' ? 'light' : 'dark';
    const { animate = true, persist = true } = opts;
    if (animate) {
      document.documentElement.classList.add('theme-animate');
      setTimeout(() => document.documentElement.classList.remove('theme-animate'), 320);
    }
    document.documentElement.setAttribute('data-theme', next);
    if (persist) localStorage.setItem(this.STORAGE_KEY, next);
    this._syncToggleUI();
    if (typeof Dashboard !== 'undefined' && Dashboard.charts && App.currentProject) {
      const page = document.getElementById('page-project-lens');
      if (page?.classList.contains('active') && Dashboard._lastScStats) {
        Dashboard.renderCharts(Dashboard._lastScStats);
      }
    }
  },

  toggle() {
    this.set(this.get() === 'dark' ? 'light' : 'dark');
  },

  _syncToggleUI() {
    const current = this.get();
    document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
      const on = btn.getAttribute('data-theme-pick') === current;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  },

  cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  },

  chartPalette() {
    return {
      paid: this.cssVar('--success') || '#10b981',
      unpaid: this.cssVar('--chart-unpaid') || '#374151',
      grid: this.cssVar('--chart-grid') || '#21262d',
      text: this.cssVar('--chart-text') || '#8b949e',
      label: this.cssVar('--chart-label') || '#e6edf3',
      segments: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'],
    };
  },
};

/** 頂欄文字縮放（localStorage qs_text_scale） */
const TextScale = {
  STORAGE_KEY: 'qs_text_scale',
  LEVELS: [0.9, 1, 1.1, 1.25],
  _index: 1,

  init() {
    const saved = parseFloat(localStorage.getItem(this.STORAGE_KEY));
    let idx = this.LEVELS.indexOf(saved);
    if (idx < 0) {
      idx = this.LEVELS.findIndex((z) => Math.abs(z - saved) < 0.001);
    }
    if (idx < 0) idx = 1;
    this._index = idx;
    this.apply(this.LEVELS[idx], { persist: false });
    document.getElementById('textScaleDown')?.addEventListener('click', () => this.step(-1));
    document.getElementById('textScaleUp')?.addEventListener('click', () => this.step(1));
    this._syncButtons();
  },

  step(delta) {
    const next = Math.max(0, Math.min(this.LEVELS.length - 1, this._index + delta));
    if (next === this._index) return;
    this._index = next;
    this.apply(this.LEVELS[next], { persist: true });
  },

  apply(zoom, { persist = true } = {}) {
    const z = Number(zoom);
    if (!Number.isFinite(z) || z <= 0) return;
    document.documentElement.style.setProperty('--ui-zoom', String(z));
    if (persist) {
      try { localStorage.setItem(this.STORAGE_KEY, String(z)); } catch (_) { /* ignore */ }
    }
    const label = document.getElementById('textScaleLabel');
    if (label) label.textContent = `${Math.round(z * 100)}%`;
    this._syncButtons();
    if (typeof Dashboard !== 'undefined' && Dashboard.charts && App.currentProject) {
      const page = document.getElementById('page-project-lens');
      if (page?.classList.contains('active') && Dashboard._lastScStats) {
        Dashboard.renderCharts(Dashboard._lastScStats);
      }
    }
  },

  _syncButtons() {
    const down = document.getElementById('textScaleDown');
    const up = document.getElementById('textScaleUp');
    if (down) down.disabled = this._index <= 0;
    if (up) up.disabled = this._index >= this.LEVELS.length - 1;
  },
};

function isUploadPath(filename) {
  const s = String(filename || '').trim().replace(/\\/g, '/');
  if (!s || s.startsWith('/') || s.includes('..')) return false;
  const name = s.split('/').pop() || '';
  if (/^(-|—|n\/?a|ok|yes|no|true|false|quotation saved|saved|tick)$/i.test(s)
      || /^(✔|✓|√|是|有|無)$/.test(s)) return false;
  return /\.(pdf|png|jpe?g|gif|webp)$/i.test(name);
}

function uploadUrl(filename) {
  if (!isUploadPath(filename)) return null;
  const parts = String(filename).replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent);
  return `${window.location.origin}/api/uploads/${parts.join('/')}`;
}

/** 應用內文件預覽（PDF / 圖片） */
const DocViewer = {
  PANEL_SIZE_KEY: 'qs_doc_viewer_size',
  _resizeInited: false,

  _initResize() {
    if (this._resizeInited) return;
    const panel = document.getElementById('docViewerPanel');
    const handleE = document.getElementById('docViewerResizeE');
    const handleS = document.getElementById('docViewerResizeS');
    const handleSE = document.getElementById('docViewerResizeSE');
    if (!panel) return;
    this._resizeInited = true;

    const startDrag = (mode, e, cursor) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = panel.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = rect.width;
      const startH = rect.height;
      document.body.style.cursor = cursor;
      document.body.style.userSelect = 'none';

      const onMove = (ev) => {
        let w = startW;
        let h = startH;
        if (mode.includes('e')) w = startW + (ev.clientX - startX);
        if (mode.includes('s')) h = startH + (ev.clientY - startY);
        this._setPanelSize(w, h);
      };
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        this._savePanelSize();
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    };

    handleE?.addEventListener('mousedown', (e) => startDrag('e', e, 'ew-resize'));
    handleS?.addEventListener('mousedown', (e) => startDrag('s', e, 'ns-resize'));
    handleSE?.addEventListener('mousedown', (e) => startDrag('es', e, 'nwse-resize'));
    handleSE?.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._resetPanelSize();
    });
  },

  _panelLimits() {
    const pad = 32;
    return {
      minW: 480,
      minH: 320,
      maxW: window.innerWidth - pad,
      maxH: window.innerHeight - pad,
    };
  },

  _setPanelSize(w, h) {
    const panel = document.getElementById('docViewerPanel');
    if (!panel) return;
    const { minW, minH, maxW, maxH } = this._panelLimits();
    panel.style.width = `${Math.round(Math.max(minW, Math.min(w, maxW)))}px`;
    panel.style.height = `${Math.round(Math.max(minH, Math.min(h, maxH)))}px`;
    panel.style.maxWidth = 'none';
  },

  _applySavedPanelSize() {
    const panel = document.getElementById('docViewerPanel');
    if (!panel) return;
    try {
      const raw = localStorage.getItem(this.PANEL_SIZE_KEY);
      if (!raw) return;
      const { w, h } = JSON.parse(raw);
      if (w > 0 && h > 0) this._setPanelSize(w, h);
    } catch (e) { /* ignore */ }
  },

  _savePanelSize() {
    const panel = document.getElementById('docViewerPanel');
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    localStorage.setItem(this.PANEL_SIZE_KEY, JSON.stringify({
      w: Math.round(rect.width),
      h: Math.round(rect.height),
    }));
  },

  _resetPanelSize() {
    const panel = document.getElementById('docViewerPanel');
    if (!panel) return;
    panel.style.width = '';
    panel.style.height = '';
    panel.style.maxWidth = '';
    localStorage.removeItem(this.PANEL_SIZE_KEY);
  },

  async open(filePath, title = '文件預覽') {
    const url = uploadUrl(filePath);
    if (!url) {
      toast('此記錄沒有 PDF', 'warning');
      return;
    }
    const ext = (filePath.split('.').pop() || '').toLowerCase();
    const isImage = ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext);
    return this.openUrl(url, title, {
      kind: isImage ? 'image' : 'pdf',
      downloadName: filePath.split('/').pop(),
    });
  },

  async openBlob(blob, title = '文件預覽', opts = {}) {
    this._revokeBlob();
    const blobUrl = URL.createObjectURL(blob);
    this._blobUrl = blobUrl;
    return this.openUrl(blobUrl, title, { ...opts, skipHead: true });
  },

  _revokeBlob() {
    if (this._blobUrl) {
      URL.revokeObjectURL(this._blobUrl);
      this._blobUrl = null;
    }
  },

  async openUrl(url, title = '文件預覽', opts = {}) {
    const {
      kind = 'pdf', downloadUrl, downloadName, skipHead = false,
      themes, theme, onThemeChange, subtitle,
      appendixOptions, onAppendixChange,
    } = opts;
    const modal = document.getElementById('docViewerModal');
    const frame = document.getElementById('docViewerFrame');
    const img = document.getElementById('docViewerImg');
    const loading = document.getElementById('docViewerLoading');
    const errBox = document.getElementById('docViewerError');
    const errMsg = document.getElementById('docViewerErrorMsg');
    const errLink = document.getElementById('docViewerErrorLink');
    const openTab = document.getElementById('docViewerOpenTab');
    const download = document.getElementById('docViewerDownload');
    const printBtn = document.getElementById('docViewerPrint');

    document.getElementById('docViewerTitle').textContent = title;
    const subEl = document.getElementById('docViewerSubtitle');
    if (subEl) {
      if (subtitle) {
        subEl.textContent = subtitle;
        subEl.style.display = '';
      } else {
        subEl.textContent = '';
        subEl.style.display = 'none';
      }
    }
    const dlHref = downloadUrl || url;
    if (openTab) openTab.href = url;
    if (download) {
      download.href = dlHref;
      if (downloadName) download.download = downloadName;
      else download.removeAttribute('download');
    }
    if (errLink) errLink.href = url;
    if (printBtn) printBtn.style.display = kind === 'pdf' ? '' : 'none';
    this._syncThemePicker({
      themes, theme, onThemeChange, appendixOptions, onAppendixChange,
    });

    frame.style.display = 'none';
    frame.src = 'about:blank';
    img.style.display = 'none';
    img.removeAttribute('src');
    errBox.style.display = 'none';
    loading.style.display = '';
    this._initResize();
    this._applySavedPanelSize();
    modal.classList.add('open');
    this._onKey = (e) => { if (e.key === 'Escape') this.close(); };
    document.addEventListener('keydown', this._onKey);

    const showError = (msg) => {
      loading.style.display = 'none';
      if (errMsg) errMsg.textContent = msg;
      errBox.style.display = '';
    };

    if (kind === 'image') {
      img.onload = () => { loading.style.display = 'none'; };
      img.onerror = () => {
        img.style.display = 'none';
        showError('無法載入圖片，請用「新分頁開啟」或「下載」');
      };
      img.style.display = 'block';
      img.src = url;
      return;
    }

    frame.onload = () => { loading.style.display = 'none'; };
    frame.onerror = () => showError('無法載入 PDF，請用「新分頁開啟」');
    frame.style.display = 'block';
    frame.src = `${url}${url.includes('#') ? '' : '#view=FitH'}`;

    if (skipHead) return;

    try {
      const r = await fetch(url, { method: 'HEAD' });
      if (!r.ok) {
        loading.style.display = 'none';
        if (errMsg) {
          errMsg.textContent = r.status === 404
            ? '文件不在伺服器（需掛載資料目錄 /data）'
            : `伺服器回應 ${r.status}，可嘗試新分頁開啟`;
        }
        errBox.style.display = '';
      }
    } catch (e) { /* 仍嘗試 iframe 載入 */ }
  },

  setLoading(on) {
    const loading = document.getElementById('docViewerLoading');
    const frame = document.getElementById('docViewerFrame');
    if (loading) loading.style.display = on ? '' : 'none';
    if (frame && on) frame.style.display = 'none';
  },

  _syncThemePicker(opts) {
    const bar = document.getElementById('docViewerThemeBar');
    const sel = document.getElementById('docViewerTheme');
    const themeLabel = document.getElementById('docViewerThemeLabel');
    const apxSep = document.getElementById('docViewerAppendixSep');
    const apxLabel = document.getElementById('docViewerAppendixLabel');
    const voWrap = document.getElementById('docViewerAppendixVoWrap');
    const contraWrap = document.getElementById('docViewerAppendixContraWrap');
    const voChk = document.getElementById('docViewerAppendixVo');
    const contraChk = document.getElementById('docViewerAppendixContra');
    if (!bar || !sel) return;

    const themes = opts?.themes;
    const hasThemes = !!themes?.length;
    const apx = opts?.appendixOptions;
    const hasVoOpt = apx?.vo != null;
    const hasContraOpt = apx?.contra != null;
    const hasAppendix = hasVoOpt || hasContraOpt;

    if (!hasThemes && !hasAppendix) {
      bar.style.display = 'none';
      sel.onchange = null;
      this._themeChangeHandler = null;
      this._appendixChangeHandler = null;
      return;
    }

    bar.style.display = 'flex';
    if (themeLabel) themeLabel.style.display = hasThemes ? '' : 'none';
    sel.style.display = hasThemes ? '' : 'none';
    if (hasThemes) {
      sel.innerHTML = themes.map(t => {
        const id = escHtml(t.id);
        const label = escHtml(t.label);
        const on = t.id === opts.theme ? ' selected' : '';
        return `<option value="${id}"${on}>${label}</option>`;
      }).join('');
      this._themeChangeHandler = opts.onThemeChange || null;
      sel.onchange = () => {
        const fn = this._themeChangeHandler;
        if (fn) fn(sel.value);
      };
    } else {
      sel.onchange = null;
      this._themeChangeHandler = null;
    }

    if (apxSep) apxSep.style.display = hasThemes && hasAppendix ? '' : 'none';
    if (apxLabel) apxLabel.style.display = hasAppendix ? '' : 'none';
    if (voWrap) voWrap.style.display = hasVoOpt ? '' : 'none';
    if (contraWrap) contraWrap.style.display = hasContraOpt ? '' : 'none';
    if (voChk && hasVoOpt) {
      voChk.checked = !!apx.vo.checked;
      voChk.onchange = () => {
        const fn = this._appendixChangeHandler;
        if (fn) fn('vo', voChk.checked);
      };
    }
    if (contraChk && hasContraOpt) {
      contraChk.checked = !!apx.contra.checked;
      contraChk.onchange = () => {
        const fn = this._appendixChangeHandler;
        if (fn) fn('contra', contraChk.checked);
      };
    }
    this._appendixChangeHandler = opts.onAppendixChange || null;
  },

  print() {
    const frame = document.getElementById('docViewerFrame');
    if (!frame?.contentWindow) {
      toast('請先開啟 PDF 預覽', 'warning');
      return;
    }
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (e) {
      toast('無法直接打印，請用「新分頁開啟」後打印', 'warning');
    }
  },

  close() {
    if (this._onKey) document.removeEventListener('keydown', this._onKey);
    this._revokeBlob();
    this._syncThemePicker(null);
    const modal = document.getElementById('docViewerModal');
    if (modal) modal.classList.remove('open');
    const frame = document.getElementById('docViewerFrame');
    if (frame) frame.src = 'about:blank';
    const img = document.getElementById('docViewerImg');
    if (img) img.removeAttribute('src');
  },

  onBackdrop(e) {
    if (e.target.id === 'docViewerModal') this.close();
  },
};

// ─── 工具函數 ──────────────────────────────────────────────
const FMT_DECIMALS = 2;

function fmt(num, decimals = FMT_DECIMALS) {
  if (num == null || num === '') return '—';
  const n = parseFloat(num);
  if (isNaN(n)) return '—';
  return 'HK$' + n.toLocaleString('en-HK', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Excel 會計格式：負數用括號 (1,500) */
function fmtAcct(num, decimals = FMT_DECIMALS) {
  if (num == null || num === '') return '—';
  const n = parseFloat(num);
  if (isNaN(n)) return '—';
  const abs = Math.abs(n).toLocaleString('en-HK', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return n < 0 ? `(HK$${abs})` : `HK$${abs}`;
}

function fmtPct(val) {
  if (val == null || val === '') return '—';
  const n = parseFloat(val);
  if (isNaN(n)) return '—';
  return n.toFixed(FMT_DECIMALS) + '%';
}

function fmtNumPlain(num, decimals = FMT_DECIMALS) {
  if (num == null || num === '') return '';
  const n = parseFloat(num);
  if (isNaN(n)) return '';
  return n.toLocaleString('en-HK', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** 解析表單金額（支援 3,657.30） */
function parseAmt(val) {
  if (val == null || val === '') return NaN;
  const s = String(val).replace(/,/g, '').trim();
  if (s === '' || s === '-' || s === '.') return NaN;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

function parseAmtOrZero(val) {
  const n = parseAmt(val);
  return Number.isNaN(n) ? 0 : n;
}

function parseAmtOrNull(val) {
  if (val == null || val === '') return null;
  const n = parseAmt(val);
  return Number.isNaN(n) ? null : n;
}

/** 表單輸入框顯示（含千分位，例 3,657.30） */
function fmtInputNum(num, decimals = FMT_DECIMALS) {
  if (num == null || num === '') return '';
  const n = typeof num === 'number' ? num : parseAmt(num);
  if (Number.isNaN(n)) return '';
  return n.toLocaleString('en-HK', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** 輸入過程千分位（不強補 .00，blur 時再用 fmtInputNum） */
function fmtInputLive(raw) {
  let s = String(raw ?? '').replace(/,/g, '');
  if (s === '') return '';
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  if (s === '') return neg ? '-' : '';
  const dot = s.indexOf('.');
  let intPart = (dot >= 0 ? s.slice(0, dot) : s).replace(/\D/g, '');
  let decPart = dot >= 0 ? s.slice(dot + 1).replace(/\D/g, '').slice(0, FMT_DECIMALS) : null;
  if (!intPart) intPart = '0';
  const intFmt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let out = intFmt;
  if (dot >= 0) {
    out += decPart != null && decPart.length ? `.${decPart}` : '.';
  }
  return neg ? `-${out}` : out;
}

function _amtDigitsBeforeCursor(val, cursor) {
  return String(val).slice(0, cursor).replace(/[^\d]/g, '').length;
}

function _amtCursorAfterFormat(formatted, digitsBefore) {
  if (digitsBefore <= 0) return 0;
  let digits = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    if (/\d/.test(formatted[i])) digits += 1;
    if (digits >= digitsBefore) return i + 1;
  }
  return formatted.length;
}

/** 金額輸入框：type=number step=0.01 → text + 千分位；讀值用 parseAmt / parseAmtOrZero */
const AmountInput = {
  _selector: 'input[type=number][step="0.01"]:not(.no-amt-fmt), input.amt-input:not(.no-amt-fmt), input.iso-amt-input',

  init(root = document) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll(this._selector).forEach((el) => this.enhance(el));
  },

  enhance(el) {
    if (!el || el.dataset.amtBound === '1') return;
    el.dataset.amtBound = '1';
    if (el.type === 'number') {
      el.type = 'text';
      el.inputMode = 'decimal';
    }
    el.classList.add('amt-input');
    if (el.value !== '') {
      const n = parseAmt(el.value);
      el.value = Number.isNaN(n) ? el.value : fmtInputNum(n);
    }
    el.addEventListener('focus', () => {
      if (el.readOnly || el.disabled) return;
      const n = parseAmt(el.value);
      if (!Number.isNaN(n)) el.value = n === 0 ? '' : String(n);
    });
    el.addEventListener('input', () => {
      if (el.readOnly || el.disabled) return;
      const digitsBefore = _amtDigitsBeforeCursor(el.value, el.selectionStart ?? el.value.length);
      const next = fmtInputLive(el.value);
      if (next === el.value) return;
      el.value = next;
      const pos = _amtCursorAfterFormat(next, digitsBefore);
      try { el.setSelectionRange(pos, pos); } catch (_) { /* ignore */ }
    });
    el.addEventListener('blur', () => {
      if (el.value === '') return;
      const n = parseAmt(el.value);
      el.value = Number.isNaN(n) ? el.value : fmtInputNum(n);
    });
  },

  read(el) {
    return parseAmtOrZero(el?.value);
  },

  set(el, num) {
    if (el) el.value = fmtInputNum(num);
  },
};

/** 支出金額：會計括號格式 (HK$1,500.00)，零值不加括號 */
function fmtExpense(val, decimals = FMT_DECIMALS) {
  if (val == null || val === '') return '—';
  const n = parseFloat(val);
  if (isNaN(n)) return '—';
  if (n === 0) return fmtAcct(0);
  return fmtAcct(n < 0 ? n : -Math.abs(n));
}

function fmtIpExpenditure(val) {
  return fmtExpense(val);
}

/** 金額色調：負數 → 紅；role=expense 正值（支出）→ 紅；role=income 正值 → 綠 */
function amtClass(num, role = 'auto') {
  const n = parseFloat(num);
  if (isNaN(n) || num === '' || num == null) return '';
  if (n < 0) return 'negative';
  if (role === 'expense' && n > 0) return 'negative';
  if (role === 'income' && n > 0) return 'positive';
  return '';
}

function setAmtEl(el, num, role = 'auto') {
  if (!el) return;
  if (num == null || num === '') {
    el.textContent = '—';
  } else if (role === 'expense') {
    el.textContent = fmtExpense(num);
  } else {
    const n = parseFloat(num);
    el.textContent = !isNaN(n) && n < 0 ? fmtAcct(num) : fmt(num);
  }
  el.classList.remove('negative', 'positive');
  const cls = amtClass(num, role);
  if (cls) el.classList.add(cls);
}

/** 項目名稱中英欄位（兼容舊 project_name） */
function projectNameParts(p) {
  let en = (p?.project_name_en || '').trim();
  let zh = (p?.project_name_zh || '').trim();
  const legacy = (p?.project_name || '').trim();
  if (!en && !zh && legacy) {
    if (/[\u4e00-\u9fff]/.test(legacy)) {
      if (/[A-Za-z]/.test(legacy)) {
        for (const sep of [' / ', ' · ', '｜', ' | ']) {
          if (legacy.includes(sep)) {
            const i = legacy.indexOf(sep);
            en = legacy.slice(0, i).trim();
            zh = legacy.slice(i + sep.length).trim();
            break;
          }
        }
        if (!en && !zh) en = legacy;
      } else {
        zh = legacy;
      }
    } else {
      en = legacy;
    }
  }
  return { en, zh };
}

/** 側欄／下拉用：報價編號 — 項目名 */
function projectSelectLabel(p, maxLen = 40) {
  const qno = (p?.quotation_no || '').trim();
  const code = (p?.project_code || '').trim();
  const head = qno || code;
  const name = projectNameOneLine(p, maxLen);
  if (name && name !== head) return `${head} — ${name}`;
  return head || '—';
}

function projectBadgeCode(p) {
  return (p?.quotation_no || p?.project_code || '—').trim();
}

/** 單行項目名稱（中文優先，無中文則英文） */
function projectNameOneLine(p, maxLen) {
  const { en, zh } = projectNameParts(p);
  let s = zh || en || p?.project_code || '—';
  if (maxLen && s.length > maxLen) s = s.slice(0, maxLen) + '...';
  return s;
}

/** 項目名稱 HTML（中文主行，英文副行） */
function projectNameHtml(p) {
  const { en, zh } = projectNameParts(p);
  if (!en && !zh) return escHtml(p?.project_code || '—');
  const primary = zh || en;
  const secondary = zh && en && zh !== en ? en : '';
  if (!secondary) {
    return `<span class="proj-name-en">${escHtml(primary)}</span>`;
  }
  return `<span class="proj-name-en">${escHtml(primary)}</span><span class="proj-name-zh">${escHtml(secondary)}</span>`;
}

/** 表格公司名稱：中文優先，英文副行 */
function formatCompanyNameHtml(en, zh) {
  const e = (en || '').trim();
  const z = (zh || '').trim();
  if (!e && !z) return '—';
  const primary = z || e;
  const secondary = z && e && z !== e ? e : '';
  if (!secondary) {
    return `<div class="proj-name-block"><div class="proj-name-en">${escHtml(primary)}</div></div>`;
  }
  return `<div class="proj-name-block"><div class="proj-name-en">${escHtml(primary)}</div><div class="proj-name-zh">${escHtml(secondary)}</div></div>`;
}

/** 單行公司名稱（中文優先） */
function formatCompanyPrimary(en, zh) {
  const e = (en || '').trim();
  const z = (zh || '').trim();
  return z || e || '—';
}

/** 付款記錄公司名稱（缺中文時從分判商資料補） */
function paymentCompanyNameHtml(row) {
  let en = row?.company_name_en;
  let zh = row?.company_name_zh;
  if ((!zh || !en) && row?.sc_no && App.scList?.length) {
    const sc = App.scList.find(s => s.sc_no === row.sc_no);
    if (sc) {
      if (!en) en = sc.company_name_en;
      if (!zh) zh = sc.company_name_zh;
    }
  }
  return formatCompanyNameHtml(en, zh);
}

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function projectStatusInfo(status) {
  const map = {
    Active: { label: '進行中', badge: 'success', en: 'Active' },
    Completed: { label: '已完成', badge: 'info', en: 'Completed' },
    'On Hold': { label: '暫停', badge: 'warning', en: 'On Hold' },
  };
  return map[status] || { label: status || '—', badge: 'muted', en: status || '' };
}

function projectStatusBadgeHtml(status) {
  const m = projectStatusInfo(status);
  const pulse = status === 'Active' ? ' is-active' : '';
  return `<span class="badge badge-${m.badge} dash-hero-status-badge${pulse}"><span class="dash-status-dot"></span>${m.label}</span>`;
}

function updateDashProjectHero(project, ipPeriod) {
  const proj = project || {};
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || '—';
  };
  const displayCode = proj.quotation_no || proj.project_code;
  set('dashProjCode', displayCode);
  const personEl = document.getElementById('dashProjPerson');
  if (personEl) {
    const personHtml = fmtProjectPerson(proj);
    personEl.innerHTML = personHtml && personHtml !== '—' ? personHtml : '—';
  }
  const nameEl = document.getElementById('dashProjName');
  if (nameEl) nameEl.innerHTML = projectNameHtml(proj);
  const period = ipPeriod?.site_period_text || proj.site_period_text;
  set('dashProjPeriod', period);
  set('dashProjMc', proj.main_contractor);
  const statusTop = document.getElementById('dashProjStatus');
  const statusMeta = document.getElementById('dashProjStatusMeta');
  if (statusTop) statusTop.innerHTML = proj.status ? projectStatusBadgeHtml(proj.status) : '';
  if (statusMeta) {
    statusMeta.innerHTML = proj.status
      ? `<div class="dash-hero-status-detail">${projectStatusBadgeHtml(proj.status)}<span class="dash-hero-status-detail-en">${projectStatusInfo(proj.status).en}</span></div>`
      : '—';
  }
  const amt = parseFloat(proj.contract_amount);
  const amtEl = document.getElementById('dashHeroContractAmt');
  if (amtEl) amtEl.textContent = !isNaN(amt) && amt !== 0 ? fmt(amt) : '—';
}

/** 工程項目負責人（顯示全名） */
function fmtProjectPerson(p) {
  if (!p) return '—';
  const name = (p.person_in_charge || p.project_manager || '').trim();
  return name ? escHtml(name) : '—';
}

function updateDashIpTotals(ip) {
  const t = ip?.totals || {};
  const incomeEl = document.getElementById('dashIpIncome');
  const expEl = document.getElementById('dashIpExpenditure');
  const advEl = document.getElementById('dashIpAdvance');
  if (!incomeEl || !expEl || !advEl) return;
  const hasAny = ip && (
    ip.items?.length ||
    parseFloat(t.total_income) ||
    parseFloat(t.total_expenditure) ||
    parseFloat(t.advance)
  );
  if (!hasAny) {
    incomeEl.textContent = expEl.textContent = advEl.textContent = '—';
    [incomeEl, expEl, advEl].forEach(el => el.classList.remove('negative', 'positive'));
    return;
  }
  incomeEl.textContent = fmtAcct(t.total_income);
  incomeEl.classList.toggle('positive', parseFloat(t.total_income) > 0);
  expEl.textContent = fmtIpExpenditure(t.total_expenditure);
  expEl.classList.add('negative');
  advEl.textContent = fmtAcct(t.advance);
  advEl.classList.toggle('negative', parseFloat(t.advance) < 0);
  const advCard = advEl.closest('.stat-card');
  if (advCard) {
    advCard.classList.toggle('danger', parseFloat(t.advance) < 0);
    advCard.classList.toggle('warning', parseFloat(t.advance) >= 0);
  }
}

const ContractCalcNav = {
  openMsC(msNo) {
    const ms = (msNo || '').trim();
    if (!ms) return;
    if (!App.currentProject?.id) {
      toast('請先選擇項目', 'warning');
      return;
    }
    App.navigate('sc-contract-registry', { scr: { q: ms, clearYear: true } });
  },

  openPayments(scNo) {
    const sc = (scNo || '').trim();
    if (!sc) return;
    if (!App.currentProject?.id) {
      toast('請先選擇項目', 'warning');
      return;
    }
    Payments._pendingFilterScNo = sc;
    Payments._pendingTab = 'records';
    App.navigate('payments', { tab: 'records' });
  },

  openVo(scNo) {
    const sc = (scNo || '').trim();
    if (!sc) return;
    if (!App.currentProject?.id) {
      toast('請先選擇項目', 'warning');
      return;
    }
    ScVoReg._pendingFilterSc = sc;
    App.navigate('sc-vo-reg');
  },

  msLinkHtml(msNo) {
    const ms = (msNo || '').trim();
    if (!ms) return '';
    const arg = JSON.stringify(ms);
    return `<button type="button" class="calc-nav-link calc-ms-no" title="分判合約編號登記" onclick="ContractCalcNav.openMsC(${arg})">${escHtml(ms)}</button>`;
  },

  scHeadHtml(seq, label, scNo) {
    const sc = (scNo || '').trim();
    const title = escHtml(label || '—');
    if (!sc) return `<strong>(${seq}) ${title}</strong>`;
    const arg = JSON.stringify(sc);
    return `<strong class="calc-sc-head">(${seq}) <button type="button" class="calc-nav-link" title="分判付款登記" onclick="ContractCalcNav.openPayments(${arg})">${title}</button></strong>`;
  },

  voLabelHtml(label, scNo) {
    const text = escHtml(label || 'VO');
    const sc = (scNo || '').trim();
    if (!sc) return text;
    const arg = JSON.stringify(sc);
    return `<button type="button" class="calc-nav-link calc-vo-link" title="變更及扣款登記" onclick="ContractCalcNav.openVo(${arg})">${text}</button>`;
  },
};

function _calcDetailLine(label, amount, opts = {}) {
  const muted = opts.muted !== false;
  let amt = '';
  if (opts.margin_note) {
    const note = String(opts.margin_note);
    const short = note.length > 72 ? `${note.slice(0, 72)}…` : note;
    amt = `<span class="calc-inline-amt calc-margin-note" title="${escHtml(note)}">${escHtml(short)}</span>`;
  } else if (amount != null && amount !== '') {
    amt = `<span class="calc-inline-amt ${muted ? 'calc-inline-amt-muted' : ''}">${fmtAcct(amount)}</span>`;
  }
  const text = opts.rawHtml ? label : escHtml(label);
  return `<div class="calc-detail-line ${opts.vo ? 'calc-vo-line' : ''}"><span class="calc-detail-text">${text}</span>${amt}</div>`;
}

function contractCalcTableHtml(calc) {
  if (!calc) return '';
  const a = parseFloat(calc.main_contract_amount) || 0;
  const b = parseFloat(calc.sub_total_b) || 0;
  const c = parseFloat(calc.material_other_c ?? calc.excluded_c) || 0;
  const labour = parseFloat(calc.labour_allocation) || 0;
  const labourHold = calc.labour_hold === true;
  const d = parseFloat(calc.total_d);
  const totalD = Number.isFinite(d) ? d : b + c + (labourHold ? 0 : labour);
  const e = parseFloat(calc.profit_e);
  const profitE = Number.isFinite(e) ? e : a - totalD;
  const f = parseFloat(calc.profit_rate);
  const profitRate = Number.isFinite(f) ? f : (a ? (profitE / a * 100) : 0);
  const rateClass = profitRate < 0 ? 'negative' : 'positive';

  const groups = calc.subcontract_groups || [];
  let subDetail = '';
  if (groups.length) {
    const detailBlocks = groups.map((g) => {
      const ms = g.sub_contract_no ? ContractCalcNav.msLinkHtml(g.sub_contract_no) : '';
      const headLabel = `${ContractCalcNav.scHeadHtml(g.seq, g.label, g.sc_no)} ${ms}`;
      const headAmt = (g.vo_lines || []).length ? g.base_amount : g.amount;
      let block = _calcDetailLine(headLabel, headAmt, {
        muted: false,
        vo: false,
        rawHtml: true,
        margin_note: g.margin_note && !headAmt ? g.margin_note : null,
      });
      (g.vo_lines || []).forEach((vo) => {
        block += _calcDetailLine(
          ContractCalcNav.voLabelHtml(vo.label, vo.sc_no || g.sc_no),
          vo.amount || 0,
          { vo: true, rawHtml: true },
        );
      });
      return block;
    }).join('');
    subDetail = `
        <tr class="calc-sub-block-row">
          <td></td>
          <td class="calc-detail calc-detail-stack">${detailBlocks}</td>
          <td class="calc-amt-empty"></td>
          <td class="calc-code"></td>
        </tr>`;
  } else {
    const lines = calc.subcontract_lines || [];
    if (lines.length) {
      const detailBlocks = lines.map((ln) => {
        if (ln.kind === 'vo') {
          return _calcDetailLine(
            ContractCalcNav.voLabelHtml(ln.label, ln.sc_no),
            ln.amount,
            { vo: true, rawHtml: true },
          );
        }
        const ms = ln.sub_contract_no ? ` ${ContractCalcNav.msLinkHtml(ln.sub_contract_no)}` : '';
        const head = `${ContractCalcNav.scHeadHtml(ln.seq, ln.label, ln.sc_no)}${ms}`;
        return _calcDetailLine(head, ln.amount, {
          margin_note: ln.margin_note,
          rawHtml: true,
        });
      }).join('');
      subDetail = `
        <tr class="calc-sub-block-row">
          <td></td>
          <td class="calc-detail calc-detail-stack">${detailBlocks}</td>
          <td class="calc-amt-empty"></td>
          <td class="calc-code"></td>
        </tr>`;
    } else {
      subDetail = `<tr class="calc-sub-row"><td></td><td class="calc-detail form-hint" colspan="2">尚無分判資料（請維護判項 SC 或「分判合約編號」）</td><td></td></tr>`;
    }
  }

  const labourAmt = labourHold
    ? '<span class="calc-hold">暫定 HOLD</span>'
    : `<span class="${amtClass(labour, 'expense')}">${fmtExpense(labour)}</span>`;
  const labourFormula = labourHold ? '（暫不計入 D）' : '';

  return `
    <table class="contract-calc-table contract-calc-full">
      <thead>
        <tr>
          <th class="calc-th-label">項目</th>
          <th class="calc-th-detail">明細 / 公式</th>
          <th class="calc-th-amt">金額 (HK$)</th>
          <th class="calc-th-code"></th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="calc-label">承建金額</td>
          <td class="calc-formula"></td>
          <td class="calc-value">${fmtAcct(a)}</td>
          <td class="calc-code">(A)</td>
        </tr>
        <tr class="calc-section-head">
          <td class="calc-label">分判承包商</td>
          <td class="calc-formula form-hint">分判合約編號 · 分判合約金額</td>
          <td></td>
          <td></td>
        </tr>
        ${subDetail}
        <tr class="calc-row-total">
          <td></td>
          <td class="calc-formula"></td>
          <td class="calc-value ${amtClass(b, 'expense')}">${fmtExpense(b)}</td>
          <td class="calc-code">(B)</td>
        </tr>
        <tr>
          <td class="calc-label">物料及其他支出</td>
          <td class="calc-formula form-hint">分判付款登記 · 非分判 (SC) 支出加總</td>
          <td class="calc-value ${amtClass(c, 'expense')}">${fmtExpense(c)}</td>
          <td class="calc-code">(C)</td>
        </tr>
        <tr>
          <td class="calc-label">財務會作調撥（人工分攤）</td>
          <td class="calc-formula">${labourFormula}</td>
          <td class="calc-value">${labourAmt}</td>
          <td class="calc-code"></td>
        </tr>
        <tr class="calc-row-total">
          <td class="calc-label">成本小計</td>
          <td class="calc-formula">(D) = (B)+(C)+調撥</td>
          <td class="calc-value ${amtClass(totalD, 'expense')}">${fmtExpense(totalD)}</td>
          <td class="calc-code">(D)</td>
        </tr>
        <tr>
          <td class="calc-label">現時利潤</td>
          <td class="calc-formula">(E) = (A) − (D)</td>
          <td class="calc-value ${rateClass}">${fmtAcct(profitE)}</td>
          <td class="calc-code">(E)</td>
        </tr>
        <tr class="calc-row-total">
          <td class="calc-label">預計利潤率</td>
          <td class="calc-formula">(F) = (E) ÷ (A) × 100%</td>
          <td class="calc-value ${rateClass}">${fmtPct(profitRate)}</td>
          <td class="calc-code">(F)</td>
        </tr>
      </tbody>
    </table>`;
}

function renderContractCalc(calc, containerId) {
  const el = document.getElementById(containerId);
  if (!el || !calc) return;
  el.innerHTML = contractCalcTableHtml(calc);
}

function fmtDate(str) {
  if (!str) return '—';
  const d = new Date(str);
  if (isNaN(d)) return str;
  return d.toLocaleDateString('zh-HK', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

/** 推導父級判項編號（M-011.26 → M-011，SC-003A → SC-003） */
function deriveParentScNo(scNo) {
  if (!scNo) return scNo;
  const s = String(scNo).trim();
  if (s.includes('.')) return s.replace(/\.[^.]+$/, '');
  const m = s.match(/^(.+?)([A-Z]\d*)$/);
  if (m && m[1] !== s && m[2].length <= 3) return m[1];
  return s;
}

/** 解析工程描述（OCR 表格文字 → 明細列） */
function parseDescriptionItems(text) {
  if (!text || !String(text).trim()) {
    return { title: '', items: [], plain: '' };
  }
  const raw = String(text).replace(/\r\n/g, '\n');
  const norm = raw.replace(/项次/g, '項次').replace(/项目描述/g, '項目描述');
  const headerRe = /項次[\s\t]*項目描述[\s\t]*數量[\s\t]*單位[\s\t]*單價[\s\S]*?金額/;
  const headerMatch = norm.match(headerRe);
  if (headerMatch) {
    const headerStart = norm.indexOf(headerMatch[0]);
    const title = norm.slice(0, headerStart).replace(/\s+/g, ' ').trim();
    const after = norm.slice(headerStart + headerMatch[0].length).trim();
    const items = [];
    const rowRe = /(\d+)\s+([^\t\n]+?)\s+(\d+(?:\.\d+)?)\s+([^\t\n\d]+?)\s+([\d,]+(?:\.\d+)?)\s+([\d,]+(?:\.\d+)?)/g;
    let m;
    while ((m = rowRe.exec(after)) !== null) {
      items.push({
        no: m[1], description: m[2].trim(), qty: m[3], unit: m[4].trim(),
        unit_price: m[5].replace(/,/g, ''), amount: m[6].replace(/,/g, ''),
      });
    }
    if (!items.length) {
      after.split('\n').forEach((line, i) => {
        const parts = line.split('\t');
        if (parts.length >= 2 && parts[1]) {
          items.push({
            no: parts[0] || String(i + 1), description: parts[1],
            qty: parts[2] || '', unit: parts[3] || '',
            unit_price: parts[4] || '', amount: parts[5] || '',
          });
        }
      });
    }
    if (items.length) return { title, items, plain: '' };
  }
  const lines = norm.split('\n').map(l => l.trim()).filter(l => l !== '');
  const headerIdx = lines.findIndex(l => l.includes('項目描述') && l.includes('\t'));
  if (headerIdx >= 0) {
    const title = lines.slice(0, headerIdx).filter(Boolean).join(' ').trim();
    const items = [];
    for (let i = headerIdx + 1; i < lines.length; i++) {
      const parts = lines[i].split('\t');
      if (parts.length < 2 || !parts[1]) continue;
      items.push({
        no: parts[0] || String(items.length + 1), description: parts[1],
        qty: parts[2] || '', unit: parts[3] || '',
        unit_price: parts[4] || '', amount: parts[5] || '',
      });
    }
    return { title, items, plain: '' };
  }
  return { title: '', items: [], plain: raw.trim() };
}

/** 明細列 → 工程描述文字（與 OCR 格式一致） */
function buildDescriptionText(items, title) {
  const rows = (items || []).filter(it => it.description || it.amount);
  if (!rows.length) return (title || '').trim();
  const head = (title || '').trim()
    || (rows.length === 1 ? rows[0].description : `工程/服務項目（共 ${rows.length} 項）`);
  const lines = [head, '', '項次\t項目描述\t數量\t單位\t單價(HK$)\t金額(HK$)'];
  rows.forEach((it, i) => {
    lines.push([
      it.no || String(i + 1), it.description || '', it.qty || '', it.unit || '',
      fmtNumPlain(it.unit_price), fmtNumPlain(it.amount),
    ].join('\t'));
  });
  return lines.join('\n');
}

/** M-/SC-/O- 判項編號類型（對應 Excel 灰色提示） */
function refNoType(scNo) {
  const s = (scNo || '').toUpperCase().trim();
  if (/^M[-.]/.test(s) || s.startsWith('M')) return { label: '物料', badge: 'info' };
  if (/^SC[-.]/.test(s) || s.startsWith('SC')) return { label: '分判', badge: 'success' };
  if (/^O[-.]/.test(s) || s.startsWith('O')) return { label: '其他支出', badge: 'warning' };
  return { label: '', badge: 'muted' };
}

function fmtRefNo(scNo) {
  if (!scNo) return '—';
  const t = refNoType(scNo);
  const typeBadge = t.label
    ? `<span class="badge badge-${t.badge} ref-type-badge">${t.label}</span>`
    : '';
  return `<span class="ref-no-wrap"><span class="sc-no-chip">${scNo}</span>${typeBadge}</span>`;
}

function showLoading(text = '載入中...') {
  document.getElementById('loadingText').textContent = text;
  document.getElementById('loadingOverlay').classList.add('show');
}

function hideLoading() {
  document.getElementById('loadingOverlay').classList.remove('show');
}

const CONTENT_SLOW_LOAD_MS = 12000;
const PROJECT_SWITCH_FULL_OVERLAY_MS = 12000;
let _contentLoadingSlowTimer = null;
let _projectSwitchOverlayTimer = null;
let _contentLoadingSeq = 0;

function _resetContentLoadingSlowUi() {
  clearTimeout(_contentLoadingSlowTimer);
  _contentLoadingSlowTimer = null;
  const content = document.querySelector('.content');
  content?.classList.remove('content-loading-interactive');
  const actions = document.getElementById('contentLoadingSlowActions');
  if (actions) actions.hidden = true;
}

function showContentLoading(text = '載入項目資料…') {
  const seq = ++_contentLoadingSeq;
  const content = document.querySelector('.content');
  const hint = document.getElementById('contentLoadingHint');
  if (hint) hint.textContent = text;
  _resetContentLoadingSlowUi();
  content?.classList.add('content-loading');
  _contentLoadingSlowTimer = setTimeout(() => {
    if (seq !== _contentLoadingSeq) return;
    if (!content?.classList.contains('content-loading')) return;
    content.classList.add('content-loading-interactive');
    const actions = document.getElementById('contentLoadingSlowActions');
    if (actions) actions.hidden = false;
  }, CONTENT_SLOW_LOAD_MS);
  return seq;
}

function hideContentLoading(seq) {
  if (typeof seq === 'number' && seq !== _contentLoadingSeq) return;
  _resetContentLoadingSlowUi();
  document.querySelector('.content')?.classList.remove('content-loading');
}

/** 切頁時收起上一頁的遮罩，並讓那個載入的 finally 不能再關掉新頁面的遮罩。 */
function dismissContentLoading() {
  _contentLoadingSeq += 1;
  hideContentLoading();
}

function showProjectSwitchLoading() {
  hideContentLoading();
  clearTimeout(_projectSwitchOverlayTimer);
  const spinner = document.getElementById('projectSwitchSpinner');
  const badge = document.getElementById('currentProjectBadge');
  const sel = document.getElementById('projectSelect');
  spinner?.removeAttribute('hidden');
  badge?.classList.add('is-switching');
  if (sel) sel.disabled = true;
  _projectSwitchOverlayTimer = setTimeout(() => {
    showContentLoading('載入項目資料…');
  }, PROJECT_SWITCH_FULL_OVERLAY_MS);
}

function hideProjectSwitchLoading() {
  clearTimeout(_projectSwitchOverlayTimer);
  _projectSwitchOverlayTimer = null;
  hideContentLoading();
  document.getElementById('projectSwitchSpinner')?.setAttribute('hidden', '');
  document.getElementById('currentProjectBadge')?.classList.remove('is-switching');
  const sel = document.getElementById('projectSelect');
  if (sel) sel.disabled = false;
}

async function downloadExcelExport(apiPath, filename) {
  const loadSeq = showContentLoading('匯出 Excel…');
  try {
    const r = await fetch(`${API}${apiPath}`, { credentials: 'include' });
    if (!r.ok) throw new Error('匯出失敗');
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('已下載 Excel', 'success');
  } catch (e) {
    toast(e.message || '匯出失敗', 'error');
  } finally {
    hideContentLoading(loadSeq);
  }
}

function toast(msg, type = 'info') {
  if (type === 'warn') type = 'warning';
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  el.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${escHtml(msg)}</span>`;
  container.appendChild(el);
  el.onclick = () => el.remove();
  setTimeout(() => el.remove(), 4000);
}

const VAULT_SKIP_KEY = 'qs_vault_skip';

function vaultAnimationSkipped() {
  return localStorage.getItem(VAULT_SKIP_KEY) === '1';
}

const ModalA11y = {
  _prevFocus: null,

  init() {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const modals = [
        ...document.querySelectorAll('.modal-backdrop.open'),
        ...document.querySelectorAll('#docViewerModal.open'),
      ];
      const top = modals[modals.length - 1];
      if (!top) return;
      e.preventDefault();
      const closeBtn = top.querySelector('.modal-close');
      if (closeBtn) closeBtn.click();
      else if (top.id === 'docViewerModal' && typeof DocViewer !== 'undefined') DocViewer.close?.();
      else top.classList.remove('open');
    });

    const obs = new MutationObserver(() => this._onDomChange());
    obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  },

  _topModalEl() {
    const backdrops = [...document.querySelectorAll('.modal-backdrop.open')];
    if (backdrops.length) {
      return backdrops[backdrops.length - 1].querySelector('.modal') || backdrops[backdrops.length - 1];
    }
    const doc = document.getElementById('docViewerModal');
    return doc?.classList.contains('open') ? doc : null;
  },

  _onDomChange() {
    const modal = this._topModalEl();
    if (modal) {
      if (!this._prevFocus) this._prevFocus = document.activeElement;
      const focusable = modal.querySelector(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable && !modal.contains(document.activeElement)) focusable.focus();
      return;
    }
    if (this._prevFocus) {
      try { this._prevFocus.focus(); } catch (err) { /* ignore */ }
      this._prevFocus = null;
    }
  },
};

function _linkAbort(parentSig, childCtrl) {
  if (!parentSig) return () => {};
  const fn = () => {
    try { childCtrl.abort(); } catch (_) { /* ignore */ }
  };
  if (parentSig.aborted) fn();
  else parentSig.addEventListener('abort', fn, { once: true });
  return () => parentSig.removeEventListener('abort', fn);
}

async function api(method, path, body, opts = {}) {
  const silent = opts.silent === true;
  const timeoutCtrl = new AbortController();
  let timedOut = false;
  let timer = null;
  const unlinks = [];
  try {
    const fetchOpts = {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    };
    const switchSig = opts.useProjectSwitchSignal
      && typeof App !== 'undefined'
      && App._projectSwitchAbort
      ? App._projectSwitchAbort.signal
      : null;
    const pageSig = !opts.signal && !switchSig && method === 'GET' && opts.noPageAbort !== true
      && typeof App !== 'undefined' && App._pageAbort
      ? App._pageAbort.signal
      : null;
    const parentSig = opts.signal || switchSig || pageSig;
    if (method === 'GET' && opts.noTimeout !== true) {
      if (parentSig) unlinks.push(_linkAbort(parentSig, timeoutCtrl));
      const ms = opts.timeoutMs
        || (typeof LoadPerf !== 'undefined' ? LoadPerf.PROJECT_GET_TIMEOUT_MS : 22000);
      timer = setTimeout(() => {
        timedOut = true;
        try { timeoutCtrl.abort(); } catch (_) { /* ignore */ }
      }, ms);
      fetchOpts.signal = timeoutCtrl.signal;
    } else if (parentSig) {
      fetchOpts.signal = parentSig;
    }
    if (body) fetchOpts.body = JSON.stringify(body);
    const r = await fetch(API + path, fetchOpts);
    const text = await r.text();
    if (r.status === 401 && !path.startsWith('/auth/')) {
      let idle = false;
      try {
        const peek = JSON.parse(text);
        idle = (peek.error || '').includes('閒置逾時');
      } catch (e) { /* ignore */ }
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = idle
        ? `/login.html?reason=idle&next=${next}`
        : `/login.html?next=${next}`;
      throw new Error(idle ? '閒置逾時，請重新登入' : '請先登入');
    }
    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      throw new Error(r.ok ? '伺服器回應格式錯誤' : `伺服器錯誤 (${r.status})，請重新啟動系統後再試`);
    }
    if (!json.success) throw new Error(json.error || '操作失敗');
    if (typeof LoadPerf !== 'undefined') {
      LoadPerf.handleApiSuccess(method, path, body, json.data);
    }
    return json.data;
  } catch (e) {
    if (timedOut) {
      const err = new Error('載入逾時，請再點一次此頁');
      err.code = 'LOAD_TIMEOUT';
      if (!silent) toast(err.message, 'warning');
      throw err;
    }
    if (e?.name === 'AbortError') throw e;
    if (!silent) toast(e.message, 'error');
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
    unlinks.forEach((fn) => {
      try { fn(); } catch (_) { /* ignore */ }
    });
  }
}

// ─── 側欄收合 ───────────────────────────────────────────────
const Sidebar = {
  KEY: 'qs_sidebar_collapsed',

  init() {
    const collapsed = localStorage.getItem(this.KEY) === '1';
    this.apply(collapsed, false);
    document.getElementById('sidebarToggle')?.addEventListener('click', () => this.toggle());
    document.getElementById('sidebarToggleFoot')?.addEventListener('click', () => this.toggle());
  },

  toggle() {
    const sidebar = document.getElementById('sidebar');
    if (window.matchMedia('(max-width: 768px)').matches) {
      sidebar?.classList.toggle('open');
      return;
    }
    const collapsed = !document.documentElement.classList.contains('sidebar-collapsed');
    this.apply(collapsed, true);
  },

  closeMobile() {
    document.getElementById('sidebar')?.classList.remove('open');
  },

  apply(collapsed, persist) {
    document.documentElement.classList.toggle('sidebar-collapsed', collapsed);
    if (persist) {
      localStorage.setItem(this.KEY, collapsed ? '1' : '0');
    }
    const label = collapsed ? '展開側欄' : '收合側欄';
    ['sidebarToggle', 'sidebarToggleFoot'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.title = label;
      el.setAttribute('aria-label', label);
      el.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });
    if (typeof NavLayout !== 'undefined') NavLayout.onSidebarCollapse(collapsed);
  },
};

// ─── 登入 ─────────────────────────────────────────────────
const Auth = {
  user: null,
  permissions: null,
  authRequired: false,
  idleTimeoutSec: null,
  _lastActivity: 0,
  _idleTimer: null,
  _touchTimer: null,
  _idleWarnShown: false,
  IDLE_WARN_BEFORE_SEC: 300,

  revealApp() {
    document.documentElement.classList.remove('auth-pending');
    document.documentElement.classList.add('auth-ready');
    if (typeof VaultEntry !== 'undefined') VaultEntry.fadeOutHoldOpen();
    hideLoading();
  },

  async ensure() {
    const timeoutMs = typeof LoadPerf !== 'undefined'
      ? LoadPerf.AUTH_ME_TIMEOUT_MS
      : 18000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(`${API}/auth/me`, {
        credentials: 'include',
        signal: controller.signal,
      });
      const text = await r.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch (e) {
        this.authRequired = false;
        this.user = null;
        this.applyUi();
        this.revealApp();
        return true;
      }
      if (!json.success) throw new Error(json.error || '無法驗證登入狀態');
      const data = json.data || {};
      this.authRequired = !!data.auth_required;
      this.user = data.user || null;
      this.permissions = data.permissions || null;
      if (data.idle_expired) {
        toast('閒置逾時，請重新登入', 'warning');
        window.location.href = '/login.html?reason=idle';
        return false;
      }
      if (this.authRequired && !this.user) {
        const next = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.href = `/login.html?next=${next}`;
        return false;
      }
      this.applyUi();
      this.revealApp();
      if (this.authRequired && this.user) {
        this.startIdleWatch(data.idle_timeout_seconds);
      }
      return true;
    } catch (e) {
      this.authRequired = false;
      this.user = null;
      this.applyUi();
      this.revealApp();
      if (e?.name === 'AbortError') {
        toast('登入驗證逾時，請重新整理；若仍失敗請檢查網路或暫停瀏覽器擴充', 'warning');
        return true;
      }
      toast(e.message || '登入驗證失敗', 'error');
      return true;
    } finally {
      clearTimeout(timer);
    }
  },

  startIdleWatch(idleSec) {
    this.stopIdleWatch();
    const sec = parseInt(idleSec, 10);
    if (!sec || sec < 60) return;
    this.idleTimeoutSec = sec;
    this._lastActivity = Date.now();
    this._idleWarnShown = false;
    this._hideIdleWarn();
    const mark = () => {
      this._lastActivity = Date.now();
      if (this._idleWarnShown) this._hideIdleWarn();
    };
    this._activityMark = mark;
    ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach((ev) => {
      document.addEventListener(ev, mark, { passive: true });
    });
    this._idleTimer = setInterval(() => this._checkIdle(), 30000);
    this._touchTimer = setInterval(() => this._maybeTouch(), 180000);
  },

  stopIdleWatch() {
    if (this._activityMark) {
      ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach((ev) => {
        document.removeEventListener(ev, this._activityMark);
      });
      this._activityMark = null;
    }
    if (this._idleTimer) {
      clearInterval(this._idleTimer);
      this._idleTimer = null;
    }
    if (this._touchTimer) {
      clearInterval(this._touchTimer);
      this._touchTimer = null;
    }
    this._hideIdleWarn();
  },

  _showIdleWarn(minutesLeft) {
    const el = document.getElementById('idleWarnBanner');
    if (!el) return;
    this._idleWarnShown = true;
    const mins = document.getElementById('idleWarnMinutes');
    if (mins) mins.textContent = String(Math.max(1, minutesLeft));
    el.hidden = false;
  },

  _hideIdleWarn() {
    this._idleWarnShown = false;
    const el = document.getElementById('idleWarnBanner');
    if (el) el.hidden = true;
  },

  async extendSession() {
    this._lastActivity = Date.now();
    this._hideIdleWarn();
    try {
      await fetch(`${API}/auth/touch`, { method: 'POST', credentials: 'include' });
      toast('Session 已延長', 'success');
    } catch (e) {
      toast('無法延長 Session', 'warning');
    }
  },

  _checkIdle() {
    if (!this.authRequired || !this.user || !this.idleTimeoutSec) return;
    const elapsed = (Date.now() - this._lastActivity) / 1000;
    const remaining = this.idleTimeoutSec - elapsed;
    if (remaining <= 0) {
      this._hideIdleWarn();
      toast('閒置逾時，請重新登入', 'warning');
      this.logout();
      return;
    }
    if (remaining <= this.IDLE_WARN_BEFORE_SEC && !this._idleWarnShown) {
      this._showIdleWarn(Math.ceil(remaining / 60));
    }
  },

  async _maybeTouch() {
    if (!this.authRequired || !this.user) return;
    const elapsed = (Date.now() - this._lastActivity) / 1000;
    if (elapsed < 120) {
      try {
        await fetch(`${API}/auth/touch`, { method: 'POST', credentials: 'include' });
      } catch (e) { /* ignore */ }
    }
  },

  isAdmin() {
    return !!(this.user?.is_admin || this.user?.role === 'admin');
  },

  canSeeArea(area) {
    if (!this.authRequired || !this.user) return true;
    if (area === 'system') return this.isAdmin();
    const level = this.permissions?.[area];
    return level === 'view' || level === 'edit';
  },

  canEditArea(area) {
    if (!this.authRequired || !this.user) return true;
    if (area === 'system') return this.isAdmin();
    return this.permissions?.[area] === 'edit';
  },

  roleLabel(role) {
    const map = {
      admin: '管理員',
      qs: 'QS',
      user: 'QS',
      eng_dept: '工程部',
      ga: '行政',
      finance: '財務',
      viewer: '唯讀',
    };
    return map[role] || role || '';
  },

  applyUi() {
    const settingsNav = document.querySelector('.nav-item[data-page="settings"]');
    const showAuth = this.authRequired && this.user;
    if (typeof UserMenu !== 'undefined') {
      UserMenu.syncFromAuth();
    }
    if (settingsNav) {
      settingsNav.style.display = this.authRequired && !this.isAdmin() ? 'none' : '';
    }
    const activityNav = document.querySelector('.nav-item[data-page="activity-log"]');
    if (activityNav) {
      activityNav.style.display = this.authRequired && !this.isAdmin() ? 'none' : '';
    }
    const pageArea = {
      dashboard: 'projects',
      'project-lens': 'reports',
      'iso-docs': 'iso',
      payments: 'payments',
      'sc-vo-reg': 'vo',
      'ip-period': 'ip',
      'main-con-fac': 'fac',
      'sc-fac': 'fac',
      reports: 'reports',
      projects: 'projects',
      'project-settlement': 'projects',
      'master-list': 'master',
      'sc-contract-registry': 'sc_contract',
      staff: 'staff',
      'portfolio-fac': 'portfolio',
      'portfolio-progress': 'portfolio',
      'eng-intake': 'eng',
      settings: 'system',
      'activity-log': 'system',
      'access-admin': 'system',
    };
    document.querySelectorAll('.nav-item[data-page]').forEach((el) => {
      const area = pageArea[el.dataset.page];
      if (!area || !this.authRequired || !this.user) return;
      el.style.display = this.canSeeArea(area) ? '' : 'none';
    });
    const engSec = document.querySelector('.nav-eng-section');
    if (engSec && this.authRequired && this.user) {
      engSec.style.display = this.canSeeArea('eng') ? '' : 'none';
    }
    const importBtn = document.getElementById('navImportExcel');
    if (importBtn && this.authRequired && this.user) {
      importBtn.style.display = this.canEditArea('payments') ? '' : 'none';
    }
  },

  async logout() {
    this.stopIdleWatch();
    try {
      await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'include' });
    } catch (e) {}
    window.location.href = '/login.html';
  },
};

// ─── 頂欄使用者選單 ─────────────────────────────────────────
const UserMenu = {
  _bound: false,
  _catalog: null,
  _permsOpen: false,

  init() {
    if (this._bound) return;
    this._bound = true;
    const trigger = document.getElementById('topbarUserTrigger');
    const permsToggle = document.getElementById('topbarUserPermsToggle');
    trigger?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle();
    });
    permsToggle?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePerms();
    });
    document.addEventListener('click', (e) => {
      const root = document.getElementById('topbarUserMenu');
      if (!root?.classList.contains('is-open')) return;
      if (e.target.closest('#topbarUserMenu')) return;
      this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
    });
  },

  toggle() {
    const root = document.getElementById('topbarUserMenu');
    if (!root || root.hidden) return;
    if (root.classList.contains('is-open')) this.close();
    else this.open();
  },

  open() {
    const root = document.getElementById('topbarUserMenu');
    const panel = document.getElementById('topbarUserPanel');
    const trigger = document.getElementById('topbarUserTrigger');
    root?.classList.add('is-open');
    if (panel) panel.hidden = false;
    trigger?.setAttribute('aria-expanded', 'true');
  },

  close() {
    const root = document.getElementById('topbarUserMenu');
    const panel = document.getElementById('topbarUserPanel');
    const trigger = document.getElementById('topbarUserTrigger');
    root?.classList.remove('is-open');
    if (panel) panel.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
    this._permsOpen = false;
    const perms = document.getElementById('topbarUserPerms');
    if (perms) perms.hidden = true;
    const toggle = document.getElementById('topbarUserPermsToggle');
    if (toggle) toggle.textContent = '我的權限';
  },

  navigate(page) {
    this.close();
    if (typeof App !== 'undefined' && App.navigate) App.navigate(page);
  },

  userInitial(user) {
    const src = (user?.display_name || user?.username || '?').trim();
    const ch = src.charAt(0);
    return /[a-z]/i.test(ch) ? ch.toUpperCase() : ch;
  },

  displayTitle(user) {
    const dn = (user?.display_name || '').trim();
    if (dn) return dn;
    return user?.username || '—';
  },

  panelMeta(user) {
    const rl = Auth.roleLabel(user?.role);
    const uname = (user?.username || '').trim();
    const dn = (user?.display_name || '').trim();
    const display = this.displayTitle(user);
    if (dn && dn.toLowerCase() !== uname.toLowerCase() && display.toLowerCase() !== uname.toLowerCase()) {
      return `@${uname} · 角色：${rl}`;
    }
    return `角色：${rl}`;
  },

  levelLabel(level) {
    const map = { none: '不可見', view: '只看', edit: '可編輯' };
    return map[level] || level || '—';
  },

  levelClass(level) {
    const map = { none: 'is-none', view: 'is-view', edit: 'is-edit' };
    return map[level] || 'is-none';
  },

  async togglePerms() {
    const box = document.getElementById('topbarUserPerms');
    const btn = document.getElementById('topbarUserPermsToggle');
    if (!box || !btn) return;
    this._permsOpen = !this._permsOpen;
    if (!this._permsOpen) {
      box.hidden = true;
      btn.textContent = '我的權限';
      return;
    }
    btn.textContent = '收起權限';
    box.hidden = false;
    box.innerHTML = '<div class="topbar-user-perms-summary">載入中…</div>';
    try {
      await this._renderPerms(box);
    } catch (e) {
      box.innerHTML = `<div class="topbar-user-perms-summary">${escHtml(e?.message || '無法載入權限')}</div>`;
    }
  },

  async _renderPerms(box) {
    if (typeof Auth === 'undefined' || !Auth.user) return;
    if (Auth.isAdmin()) {
      box.innerHTML = '<p class="topbar-user-perms-summary">管理員帳號可存取所有範圍（含系統設定與帳號管理）。</p>';
      return;
    }
    if (!this._catalog) {
      this._catalog = await api('GET', '/admin/permission-catalog', null, { silent: true });
    }
    const areas = this._catalog?.areas || [];
    const perms = Auth.permissions || {};
    const rows = areas.map((a) => {
      const lv = perms[a.id] || 'none';
      return `<div class="topbar-user-perms-row">
        <span class="topbar-user-perms-label">${escHtml(a.label)}</span>
        <span class="topbar-user-perms-level ${this.levelClass(lv)}">${escHtml(this.levelLabel(lv))}</span>
      </div>`;
    }).join('');
    box.innerHTML = `<p class="topbar-user-perms-summary">以下為你目前登入帳號在各模組的權限（與側欄可見項目一致）。</p>${rows}`;
  },

  syncFromAuth() {
    const root = document.getElementById('topbarUserMenu');
    if (!root) return;
    const show = Auth.authRequired && Auth.user;
    root.hidden = !show;
    if (!show) {
      this.close();
      this._catalog = null;
      return;
    }
    const user = Auth.user;
    const avatar = document.getElementById('topbarUserAvatar');
    const name = document.getElementById('topbarUserName');
    const title = document.getElementById('topbarUserPanelTitle');
    const sub = document.getElementById('topbarUserPanelSub');
    const note = document.getElementById('topbarUserPanelNote');
    const adminBlock = document.getElementById('topbarUserAdminLinks');
    const adminDiv = document.getElementById('topbarUserAdminDivider');

    const display = this.displayTitle(user);
    if (avatar) avatar.textContent = this.userInitial(user);
    if (name) name.textContent = display;
    if (title) title.textContent = display;
    if (sub) sub.textContent = this.panelMeta(user);
    if (note) {
      if (user.from_env) {
        note.hidden = false;
        note.textContent = '此為伺服器環境變數預設帳號，不會出現在「帳號與權限」列表。';
      } else {
        note.hidden = true;
        note.textContent = '';
      }
    }
    const isAdmin = Auth.isAdmin();
    if (adminBlock) adminBlock.hidden = !isAdmin;
    if (adminDiv) adminDiv.hidden = !isAdmin;
  },

  openAccountSettings() {
    this.close();
    const modal = document.getElementById('accountSettingsModal');
    const envOnly = document.getElementById('accountSettingsEnvOnly');
    const form = document.getElementById('accountSettingsForm');
    const footer = document.getElementById('accountSettingsFooter');
    if (!modal || !Auth.user) return;
    const editable = !!Auth.user.profile_editable;
    if (envOnly) envOnly.hidden = editable;
    if (form) form.hidden = !editable;
    if (footer) footer.hidden = !editable;
    if (editable) {
      const dn = document.getElementById('accountSettingsDisplayName');
      const un = document.getElementById('accountSettingsUsername');
      const cur = document.getElementById('accountSettingsCurrentPwd');
      const n1 = document.getElementById('accountSettingsNewPwd');
      const n2 = document.getElementById('accountSettingsNewPwd2');
      if (dn) dn.value = (Auth.user.display_name || '').trim() || Auth.user.username || '';
      if (un) un.value = Auth.user.username || '';
      if (cur) cur.value = '';
      if (n1) n1.value = '';
      if (n2) n2.value = '';
    }
    modal.classList.add('open');
  },

  closeAccountSettings() {
    document.getElementById('accountSettingsModal')?.classList.remove('open');
  },

  async saveAccountSettings() {
    if (!Auth.user?.profile_editable) return;
    const dn = (document.getElementById('accountSettingsDisplayName')?.value || '').trim();
    const cur = document.getElementById('accountSettingsCurrentPwd')?.value || '';
    const n1 = document.getElementById('accountSettingsNewPwd')?.value || '';
    const n2 = document.getElementById('accountSettingsNewPwd2')?.value || '';
    if (!dn) {
      toast('請填寫顯示名稱', 'warning');
      return;
    }
    if (n1 || n2 || cur) {
      if (!cur) {
        toast('變更密碼請填寫目前密碼', 'warning');
        return;
      }
      if (n1.length < 6) {
        toast('新密碼至少 6 個字元', 'warning');
        return;
      }
      if (n1 !== n2) {
        toast('兩次新密碼不一致', 'warning');
        return;
      }
    }
    try {
      const payload = await api('PATCH', '/auth/profile', { display_name: dn });
      if (payload?.user) {
        Auth.user = payload.user;
        if (payload.permissions) Auth.permissions = payload.permissions;
        this.syncFromAuth();
      } else {
        await Auth.ensure();
      }
      if (n1) {
        await api('POST', '/auth/change-password', {
          current_password: cur,
          new_password: n1,
        });
      }
      this.closeAccountSettings();
      toast('帳戶已更新', 'success');
    } catch (e) {
      /* api 已 toast */
    }
  },
};

// ─── 金庫開門進場（登入後）────────────────────────────────
const VaultEntry = {
  _timer: null,
  _doneTimer: null,
  _holdEl: null,

  totalMs() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return 400;
    const root = getComputedStyle(document.documentElement);
    const ms = parseInt(root.getPropertyValue('--vault-total-ms'), 10);
    return Number.isFinite(ms) ? ms : 12000;
  },

  _finish(el) {
    if (this._timer) clearTimeout(this._timer);
    if (this._doneTimer) clearTimeout(this._doneTimer);
    this._timer = null;
    this._doneTimer = null;
    const skipBtn = document.getElementById('vaultEntrySkip');
    if (skipBtn) skipBtn.hidden = true;
    if (!el) return;
    el.hidden = true;
    el.classList.remove('vault-entry-animate', 'vault-entry-done', 'vault-hold-open', 'vault-fade-out');
    if (this._holdEl === el) this._holdEl = null;
  },

  /** 登入頁開門後跳轉：主頁承接全開光效，避免閃回關門 */
  showHoldOpenFromLogin() {
    if (!sessionStorage.getItem('qs_vault_hold_open')) return false;
    sessionStorage.removeItem('qs_vault_hold_open');
    const el = document.getElementById('vaultEntryOverlay');
    if (!el) return false;
    el.hidden = false;
    el.classList.add('vault-hold-open');
    document.getElementById('loadingOverlay')?.classList.remove('show');
    this._holdEl = el;
    return true;
  },

  fadeOutHoldOpen() {
    const el = this._holdEl;
    if (!el?.classList.contains('vault-hold-open')) return;
    el.classList.add('vault-fade-out');
    setTimeout(() => this._finish(el), 560);
  },

  skip() {
    this._finish(document.getElementById('vaultEntryOverlay'));
  },

  playIfNeeded() {
    if (vaultAnimationSkipped()) return;
    if (!sessionStorage.getItem('qs_vault_enter')) return;
    sessionStorage.removeItem('qs_vault_enter');
    const el = document.getElementById('vaultEntryOverlay');
    if (!el) return;
    el.hidden = false;
    const skipBtn = document.getElementById('vaultEntrySkip');
    if (skipBtn) {
      skipBtn.hidden = false;
      skipBtn.classList.add('show');
    }
    const total = this.totalMs();
    requestAnimationFrame(() => {
      el.classList.add('vault-entry-animate');
      this._doneTimer = setTimeout(() => el.classList.add('vault-entry-done'), total - 200);
      this._timer = setTimeout(() => this._finish(el), total + 300);
    });
  },
};

const ActivityLog = {
  mode: 'business',
  modules: {},
  actions: {},
  expandedId: null,
  expandedAll: false,
  lastRows: [],
  colSpan: 8,

  setMode(mode) {
    this.mode = mode === 'api' ? 'api' : 'business';
    document.querySelectorAll('.audit-log-tab').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.auditMode === this.mode);
    });
    const filters = document.getElementById('auditLogFilters');
    if (filters) filters.style.display = this.mode === 'business' ? '' : 'none';
    this.renderHead();
    this.load();
  },

  renderHead() {
    const head = document.getElementById('activityLogHead');
    if (!head) return;
    if (this.mode === 'api') {
      this.colSpan = 7;
      head.innerHTML = `<tr>
        <th>時間</th><th>帳號</th><th>角色</th><th>動作</th><th>路徑</th><th>結果</th><th></th>
      </tr>`;
    } else {
      this.colSpan = 8;
      head.innerHTML = `<tr>
        <th>時間</th><th>帳號</th><th>模組</th><th>操作</th><th>項目</th><th>對象</th><th>摘要</th><th></th>
      </tr>`;
    }
  },

  detailSummaryText(detail) {
    if (!detail) return '';
    const parts = [];
    (detail.changes || []).forEach((c) => {
      const label = c.label || c.field || '';
      parts.push(`${label}：${c.old ?? '—'} → ${c.new ?? '—'}`);
    });
    if (detail.snapshot && typeof detail.snapshot === 'object') {
      Object.entries(detail.snapshot).forEach(([k, v]) => {
        parts.push(`${k}：${v ?? '—'}`);
      });
    }
    return parts.join('；');
  },

  setMeta(text, show) {
    const el = document.getElementById('auditLogMeta');
    if (!el) return;
    if (show) {
      el.textContent = text;
      el.style.display = '';
    } else {
      el.textContent = '';
      el.style.display = 'none';
    }
  },

  toggleBulkButtons(show) {
    const exp = document.getElementById('auditExpandAllBtn');
    const col = document.getElementById('auditCollapseAllBtn');
    if (exp) exp.style.display = show ? '' : 'none';
    if (col) col.style.display = show ? '' : 'none';
  },

  expandAll() {
    this.expandedAll = true;
    this.expandedId = null;
    document.querySelectorAll('[data-audit-detail]').forEach((el) => {
      el.style.display = '';
    });
  },

  collapseAll() {
    this.expandedAll = false;
    this.expandedId = null;
    document.querySelectorAll('[data-audit-detail]').forEach((el) => {
      el.style.display = 'none';
    });
  },

  renderDetail(detail) {
    if (!detail) return '<div class="form-hint">無進一步明細</div>';
    const changes = detail.changes || [];
    const snap = detail.snapshot || null;
    let html = '';
    if (changes.length) {
      html += '<table class="audit-diff-table"><thead><tr><th>欄位</th><th>舊值</th><th>新值</th></tr></thead><tbody>';
      html += changes.map((c) => `<tr>
        <td>${escHtml(c.label || c.field || '')}</td>
        <td>${escHtml(c.old ?? '—')}</td>
        <td>${escHtml(c.new ?? '—')}</td>
      </tr>`).join('');
      html += '</tbody></table>';
    }
    if (snap && typeof snap === 'object' && Object.keys(snap).length) {
      html += '<div class="audit-snapshot-title">記錄內容</div><dl class="audit-snapshot-dl">';
      html += Object.entries(snap).map(([k, v]) => `<dt>${escHtml(k)}</dt><dd>${escHtml(String(v ?? '—'))}</dd>`).join('');
      html += '</dl>';
    }
    return html || '<div class="form-hint">無進一步明細</div>';
  },

  toggleDetail(id) {
    this.expandedAll = false;
    this.expandedId = this.expandedId === id ? null : id;
    document.querySelectorAll('[data-audit-detail]').forEach((el) => {
      const show = String(el.dataset.auditDetail) === String(this.expandedId);
      el.style.display = show ? '' : 'none';
    });
  },

  async load() {
    const body = document.getElementById('activityLogBody');
    if (!body) return;
    if (typeof Auth !== 'undefined' && Auth.authRequired && !Auth.isAdmin()) {
      body.innerHTML = '<tr><td colspan="8"><div class="empty-state" style="padding:32px">需要管理員帳號</div></td></tr>';
      this.setMeta('', false);
      this.toggleBulkButtons(false);
      return;
    }
    this.renderHead();
    const colSpan = this.colSpan;
    this.setMeta('', false);
    this.toggleBulkButtons(false);
    body.innerHTML = `<tr><td colspan="${colSpan}"><div class="empty-state" style="padding:32px">載入中…</div></td></tr>`;
    try {
      if (this.mode === 'api') {
        const rows = await api('GET', '/admin/activity?limit=200') || [];
        if (!rows.length) {
          body.innerHTML = `<tr><td colspan="${colSpan}"><div class="empty-state" style="padding:32px">尚無 API 紀錄。</div></td></tr>`;
          return;
        }
        body.innerHTML = rows.map((r) => `<tr>
          <td class="td-muted">${escHtml(r.created_at || '')}</td>
          <td>${escHtml(r.username || '')}</td>
          <td>${escHtml(Auth.roleLabel(r.role))}</td>
          <td class="td-mono">${escHtml(r.method || '')}</td>
          <td class="td-mono">${escHtml(r.path || '')}</td>
          <td>${escHtml(String(r.status_code ?? ''))}</td>
          <td></td>
        </tr>`).join('');
        return;
      }
      const user = (document.getElementById('auditFilterUser')?.value || '').trim();
      const mod = (document.getElementById('auditFilterModule')?.value || '').trim();
      const q = (document.getElementById('auditFilterQ')?.value || '').trim();
      const since = (document.getElementById('auditFilterSince')?.value || '').trim();
      const qs = new URLSearchParams({ limit: '500' });
      if (user) qs.set('username', user);
      if (mod) qs.set('module', mod);
      if (q) qs.set('q', q);
      if (since) qs.set('since_days', since);
      const payload = await api('GET', `/admin/audit-events?${qs.toString()}`) || {};
      this.modules = payload.modules || {};
      this.actions = payload.actions || {};
      const rows = payload.items || [];
      this.lastRows = rows;
      if (!rows.length) {
        body.innerHTML = `<tr><td colspan="${colSpan}"><div class="empty-state" style="padding:32px">沒有符合條件的業務紀錄。部署後的新寫入操作才會出現欄位明細。</div></td></tr>`;
        this.setMeta('顯示 0 筆', true);
        return;
      }
      const withDetail = rows.filter((r) => r.detail && ((r.detail.changes && r.detail.changes.length)
        || (r.detail.snapshot && Object.keys(r.detail.snapshot).length)));
      this.toggleBulkButtons(withDetail.length > 0);
      this.setMeta(`顯示 ${rows.length} 筆（最多 500）${withDetail.length ? `· ${withDetail.length} 筆可展開明細` : ''}`, true);
      this.expandedId = null;
      this.expandedAll = false;
      body.innerHTML = rows.map((r) => {
        const who = r.display_name && r.display_name !== r.username
          ? `${r.display_name}（${r.username}）`
          : (r.username || '');
        const modLabel = this.modules[r.module] || r.module || '—';
        const actLabel = this.actions[r.action] || r.action || '—';
        const proj = escHtml(r.project_code || '—');
        const hasDetail = r.detail && ((r.detail.changes && r.detail.changes.length)
          || (r.detail.snapshot && Object.keys(r.detail.snapshot).length));
        const btn = hasDetail
          ? `<button type="button" class="btn btn-secondary btn-sm" onclick="ActivityLog.toggleDetail(${r.id})">明細</button>`
          : '';
        const detailRow = hasDetail
          ? `<tr data-audit-detail="${r.id}" style="display:none"><td colspan="${colSpan}"><div class="audit-detail-panel">${ActivityLog.renderDetail(r.detail)}</div></td></tr>`
          : '';
        return `<tr>
          <td class="td-muted">${escHtml(r.created_at || '')}</td>
          <td>${escHtml(who)}</td>
          <td>${escHtml(modLabel)}</td>
          <td>${escHtml(actLabel)}</td>
          <td class="td-mono">${proj}</td>
          <td>${escHtml(r.object_label || '—')}</td>
          <td>${escHtml(r.summary || '—')}</td>
          <td>${btn}</td>
        </tr>${detailRow}`;
      }).join('');
    } catch (e) {
      body.innerHTML = `<tr><td colspan="${colSpan}"><div class="empty-state" style="padding:32px">${escHtml(e?.message || '載入失敗')}</div></td></tr>`;
    }
  },

  exportCsv() {
    if (this.mode !== 'business' || !this.lastRows?.length) {
      toast('請先搜尋並載入業務紀錄', 'info');
      return;
    }
    const esc = (v) => {
      const s = String(v ?? '').replace(/"/g, '""');
      return /[",\n]/.test(s) ? `"${s}"` : s;
    };
    const lines = [['時間', '帳號', '模組', '操作', '項目', '對象', '摘要', '變更明細'].join(',')];
    this.lastRows.forEach((r) => {
      const who = r.display_name && r.display_name !== r.username
        ? `${r.display_name}（${r.username}）`
        : (r.username || '');
      lines.push([
        r.created_at,
        who,
        this.modules[r.module] || r.module,
        this.actions[r.action] || r.action,
        r.project_code || '',
        r.object_label || '',
        r.summary || '',
        this.detailSummaryText(r.detail),
      ].map(esc).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `audit-events-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  },
};

// ─── App 主控制器 ───────────────────────────────────────────
const App = {
  currentProject: null,
  currentPage: 'dashboard',
  projects: [],
  scList: [],
  _projectSwitchSeq: 0,
  _projectSwitchAbort: null,
  _pageAbort: null,
  PROJECT_ID_STORAGE_KEY: 'qs_project_id',
  AUTO_RESTORE_STORAGE_KEY: 'qs_auto_restore_project',
  APP_BUILD_STORAGE_KEY: 'qs_app_build',
  _suppressNavHistory: false,
  _navDepth: 1,

  _pageIdValid(page) {
    return !!(page && document.getElementById(`page-${page}`));
  },

  _historyOptions(options) {
    if (!options || typeof options !== 'object') return null;
    const o = {};
    if (options.tab) o.tab = options.tab;
    if (options.openPaymentId != null) o.openPaymentId = options.openPaymentId;
    if (options.openScId != null) o.openScId = options.openScId;
    if (options.matrixFocus) o.matrixFocus = options.matrixFocus;
    if (options.scr && typeof options.scr === 'object') o.scr = { ...options.scr };
    if (options.skipLoad) o.skipLoad = true;
    return Object.keys(o).length ? o : null;
  },

  _navUrlHash(page) {
    return `${window.location.pathname}${window.location.search}#${page}`;
  },

  _syncNavBackBtn() {
    const btn = document.getElementById('navBackBtn');
    if (!btn) return;
    const show = this._navDepth > 1;
    btn.hidden = !show;
    btn.disabled = !show;
  },

  navBack() {
    if (this._navDepth > 1) window.history.back();
  },

  _initNavHistory() {
    window.addEventListener('popstate', (ev) => {
      const st = ev.state;
      this._navDepth = Math.max(1, this._navDepth - 1);
      this._syncNavBackBtn();
      let page = st?.ossyscuPage;
      let opts = st?.ossyscuOptions || null;
      if (!page) {
        const h = (window.location.hash || '').replace(/^#/, '').trim();
        if (this._pageIdValid(h)) page = h;
      }
      if (!page || !this._pageIdValid(page)) return;
      this._suppressNavHistory = true;
      try {
        const navOpts = { ...(opts || {}), skipHistory: true };
        this.navigate(page, navOpts);
      } finally {
        this._suppressNavHistory = false;
      }
    });
    document.getElementById('navBackBtn')?.addEventListener('click', () => this.navBack());
  },

  _seedNavHistory(page, options) {
    const histOpts = this._historyOptions(options);
    history.replaceState(
      { ossyscuPage: page, ossyscuOptions: histOpts },
      '',
      this._navUrlHash(page),
    );
    this._navDepth = 1;
    this._syncNavBackBtn();
  },

  shouldAutoRestoreProject() {
    return localStorage.getItem(this.AUTO_RESTORE_STORAGE_KEY) === '1';
  },

  setAutoRestoreProject(enabled) {
    localStorage.setItem(this.AUTO_RESTORE_STORAGE_KEY, enabled ? '1' : '0');
  },

  _migrateAutoRestorePref() {
    const flag = 'qs_auto_restore_migrated_v2_trial';
    if (localStorage.getItem(flag)) return;
    localStorage.setItem(flag, '1');
    if (localStorage.getItem(this.AUTO_RESTORE_STORAGE_KEY) == null) {
      localStorage.setItem(this.AUTO_RESTORE_STORAGE_KEY, '0');
    }
  },

  _initAutoRestorePrefUi() {
    const cb = document.getElementById('prefAutoRestoreProject');
    if (cb) cb.checked = this.shouldAutoRestoreProject();
  },

  onAutoRestorePrefChange(checked) {
    this.setAutoRestoreProject(checked);
    toast(
      checked ? '下次開啟會自動載入上次項目' : '下次開啟不會自動載入；仍可在下拉選單選項目',
      'info',
    );
  },

  cancelContentLoading() {
    this._projectSwitchSeq += 1;
    this._abortProjectSwitch();
    hideProjectSwitchLoading();
    toast('已取消載入', 'info');
  },

  clearProjectMemoryAndRetry() {
    localStorage.removeItem(this.PROJECT_ID_STORAGE_KEY);
    if (typeof LoadPerf !== 'undefined') LoadPerf.invalidateProjectCaches();
    this._projectSwitchSeq += 1;
    this._abortProjectSwitch();
    this.currentProject = null;
    this.scList = [];
    const sel = document.getElementById('projectSelect');
    if (sel) sel.value = '';
    const badgeWrap = document.getElementById('currentProjectBadge');
    if (badgeWrap) badgeWrap.style.display = 'none';
    hideProjectSwitchLoading();
    this._syncQuickAddBtn();
    this._updateProjectSettlementNav();
    toast('已清除本機記住的項目，請在上方重新選擇', 'success');
    void this.navigate('dashboard', { skipLoad: true });
  },

  _applySavedProjectSelectionWithoutLoad() {
    const saved = localStorage.getItem(this.PROJECT_ID_STORAGE_KEY);
    if (saved && this.projects.find((p) => p.id == saved)) {
      document.getElementById('projectSelect').value = saved;
    }
  },

  _abortProjectSwitch() {
    if (this._projectSwitchAbort) {
      try { this._projectSwitchAbort.abort(); } catch (_) { /* ignore */ }
    }
    this._projectSwitchAbort = new AbortController();
    if (typeof LoadPerf !== 'undefined') LoadPerf.abortPdfFetch?.();
  },

  _savedProjectIdForRestore() {
    const saved = localStorage.getItem(this.PROJECT_ID_STORAGE_KEY);
    if (!saved) return null;
    if (this.projects.find((p) => p.id == saved)) return saved;
    localStorage.removeItem(this.PROJECT_ID_STORAGE_KEY);
    return null;
  },

  _noteAppBuildFromStatus(data) {
    if (!data?.app_version) return;
    const ver = String(data.app_version);
    const metaBuild = document.querySelector('meta[name="ossyscu-build"]')?.getAttribute('content');
    const htmlStale = !!(metaBuild && metaBuild !== '__APP_BUILD__' && metaBuild !== ver);
    if (htmlStale) {
      const reloadKey = 'qs_html_reload_for';
      try {
        if (sessionStorage.getItem(reloadKey) !== ver) {
          sessionStorage.setItem(reloadKey, ver);
          const url = new URL(window.location.href);
          url.searchParams.set('_cb', String(Date.now()));
          window.location.replace(url.toString());
          return;
        }
      } catch (_) { /* private mode */ }
      toast(`頁面仍是舊版 ${metaBuild}，請在此分頁按 Ctrl+Shift+R`, 'warning');
    }
    const prev = localStorage.getItem(this.APP_BUILD_STORAGE_KEY);
    if (prev && prev !== ver) {
      localStorage.removeItem(this.PROJECT_ID_STORAGE_KEY);
      localStorage.setItem(this.AUTO_RESTORE_STORAGE_KEY, '0');
      try { sessionStorage.setItem('qs_profile_cleaned', '1'); } catch (_) { /* private mode */ }
      if (typeof LoadPerf !== 'undefined') LoadPerf.invalidateProjectCaches();
    }
    localStorage.setItem(this.APP_BUILD_STORAGE_KEY, ver);
  },

  async _restoreInitialProject(id) {
    const timeoutMs = typeof LoadPerf !== 'undefined'
      ? LoadPerf.AUTO_PROJECT_LOAD_TIMEOUT_MS
      : 45000;
    try {
      const p = typeof LoadPerf !== 'undefined'
        ? LoadPerf.withTimeout(
          this.selectProject(id),
          timeoutMs,
          '上次項目載入逾時',
        )
        : this.selectProject(id);
      await p;
    } catch (e) {
      this._projectSwitchSeq += 1;
      this._abortProjectSwitch();
      hideContentLoading();
      localStorage.removeItem(this.PROJECT_ID_STORAGE_KEY);
      if (typeof LoadPerf !== 'undefined') LoadPerf.invalidateProjectCaches();
      const msg = e?.code === 'LOAD_TIMEOUT' || (e?.message || '').includes('逾時')
        ? '上次記住的項目載入逾時，已清除；請在上方重新選擇項目'
        : (e?.message || '上次項目載入失敗，請重新選擇');
      toast(msg, 'warning');
    }
  },

  async init() {
    if (window.qsProfileSweep) {
      try { await qsProfileSweep.prepare(); } catch (_) { /* 檢查失敗仍進入系統 */ }
    }
    VaultEntry.showHoldOpenFromLogin();
    const ok = await Auth.ensure();
    if (!ok) return;
    UserMenu.init();
    VaultEntry.playIfNeeded();
    Theme.init();
    TextScale.init();
    Sidebar.init();
    if (typeof NavLayout !== 'undefined') NavLayout.init();
    ModalA11y.init();
    AmountInput.init();
    document.addEventListener('focusin', (e) => {
      const el = e.target;
      if (el?.matches?.('input[type=number][step="0.01"], input.iso-amt-input')) {
        AmountInput.enhance(el);
      }
    });
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-view-pdf');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const path = btn.getAttribute('data-pdf-path');
      const title = btn.getAttribute('data-doc-title') || '文件預覽';
      if (path) DocViewer.open(path, title);
    });

    window.addEventListener('pageshow', (ev) => {
      if (ev.persisted) hideProjectSwitchLoading();
    });

    const bootMs = typeof LoadPerf !== 'undefined'
      ? LoadPerf.INIT_BOOT_TIMEOUT_MS
      : 25000;
    const boot = Promise.all([this.syncDeploymentBadge(), this.loadProjects()]);
    try {
      if (typeof LoadPerf !== 'undefined' && LoadPerf.withTimeout) {
        await LoadPerf.withTimeout(boot, bootMs, '項目列表載入逾時');
      } else {
        await boot;
      }
    } catch (e) {
      hideContentLoading();
      if (e?.code === 'LOAD_TIMEOUT') {
        toast('項目列表載入逾時，請重新整理或在上方選擇項目', 'warning');
      }
    }
    this._migrateAutoRestorePref();
    this._initAutoRestorePrefUi();
    document.getElementById('projectSelect').addEventListener('change', (e) => {
      this.selectProject(e.target.value, { force: true });
    });
    this._updateProjectSettlementNav();
    this._initNavHistory();
    const hashPage = (window.location.hash || '').replace(/^#/, '').trim();
    const startPage = this._pageIdValid(hashPage) ? hashPage : 'dashboard';
    this.navigate(startPage, { skipLoad: true, skipHistory: true });
    this._seedNavHistory(startPage, { skipLoad: true });
    if (this.shouldAutoRestoreProject()) {
      const initialId = this._savedProjectIdForRestore();
      if (initialId) void this._restoreInitialProject(initialId);
    } else {
      this._applySavedProjectSelectionWithoutLoad();
    }
    if (window.qsProfileSweep && qsProfileSweep.consumeNote()) {
      toast('已清掉這個瀏覽器的舊快取與記住的項目，請在上方重新選擇', 'info');
    }
  },

  async syncDeploymentBadge() {
    const wrap = document.getElementById('deploymentTierBadge');
    const label = document.getElementById('deploymentTierLabel');
    if (!wrap || !label) return;
    try {
      const data = await api('GET', '/system/status');
      if (!data) {
        wrap.style.display = 'none';
        return;
      }
      const tier = String(data.deployment_tier || '').toLowerCase();
      const ver = String(data.app_version || '');
      if (tier === 'v2' || ver.startsWith('v2-')) {
        wrap.style.display = '';
        label.textContent = data.deployment_label || 'V2 試用環境';
        wrap.title = ver ? `V2 試用 · 版本 ${ver}` : (data.deployment_label || '');
      } else {
        wrap.style.display = 'none';
      }
      this._noteAppBuildFromStatus(data);
    } catch (_) {
      wrap.style.display = 'none';
    }
  },

  async loadProjects() {
    this.projects = await api('GET', '/projects?lite=1') || [];
    this._renderProjectSelectOptions();
    void this._refreshProjectsListFull();
  },

  _renderProjectSelectOptions() {
    const sel = document.getElementById('projectSelect');
    const curId = this.currentProject?.id;
    sel.innerHTML = '<option value="">— 請選擇項目 —</option>';
    this.projects.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = projectSelectLabel(p, 40);
      sel.appendChild(opt);
    });
    if (curId != null && curId !== '') {
      const fresh = this.projects.find(p => p.id == curId);
      if (fresh) {
        sel.value = String(curId);
        if (this.currentProject) Object.assign(this.currentProject, fresh);
        const badge = document.getElementById('currentProjectCode');
        if (badge) badge.textContent = projectBadgeCode(fresh);
        document.getElementById('currentProjectBadge').style.display = '';
      }
    }
    Projects.render(this.projects);
  },

  async _refreshProjectsListFull() {
    try {
      const full = await api('GET', '/projects', null, { silent: true });
      if (!Array.isArray(full) || !full.length) return;
      this.projects = full;
      const sel = document.getElementById('projectSelect');
      const curVal = sel?.value;
      this._renderProjectSelectOptions();
      if (curVal && sel) sel.value = curVal;
    } catch (_) { /* ignore */ }
  },

  _applyProjectUiFromRow(row, id) {
    this.currentProject = row;
    localStorage.setItem(this.PROJECT_ID_STORAGE_KEY, String(id));
    document.getElementById('projectSelect').value = String(id);
    document.getElementById('currentProjectCode').textContent = projectBadgeCode(row);
    document.getElementById('currentProjectBadge').style.display = '';
    this._syncQuickAddBtn();
    this._updateProjectSettlementNav();
    this._closeProjectModals();
    this._resetProjectFilters();
    if (this._getActivePage() === 'project-settlement') {
      Projects._settleProjectId = id;
    }
  },

  async selectProject(id, opts = null) {
    const force = opts?.force === true;
    if (!force && id && String(id) === String(this.currentProject?.id)) {
      return;
    }
    const prevProjectId = this.currentProject?.id;
    const switchSeq = ++this._projectSwitchSeq;
    this._abortProjectSwitch();
    if (typeof LoadPerf !== 'undefined' && String(id || '') !== String(prevProjectId ?? '')) {
      LoadPerf.invalidateProjectCaches();
    }
    showProjectSwitchLoading();

    const run = async () => {
      if (!id) {
        this.currentProject = null;
        this.scList = [];
        localStorage.removeItem(this.PROJECT_ID_STORAGE_KEY);
        document.getElementById('projectSelect').value = '';
        document.getElementById('currentProjectBadge').style.display = 'none';
        if (this._getActivePage() === 'project-settlement') {
          Projects._settleProjectId = null;
        }
        this._syncQuickAddBtn();
        this._updateProjectSettlementNav();
        this._closeProjectModals();
        this._resetProjectFilters();
        void this._refreshProjectViews(switchSeq);
        return;
      }
      const getOne = (path) => (typeof LoadPerf !== 'undefined' && LoadPerf.switchGet
        ? LoadPerf.switchGet(path, { silent: true })
        : api('GET', path, null, { useProjectSwitchSignal: true }));
      const cached = this.projects.find((p) => p.id == id);
      let usedCache = false;
      if (cached) {
        this._applyProjectUiFromRow({ ...cached }, id);
        hideProjectSwitchLoading();
        usedCache = true;
        void this._refreshProjectViews(switchSeq);
      }
      const fresh = await getOne(`/projects/${id}`);
      if (!fresh || switchSeq !== this._projectSwitchSeq) return;
      this.currentProject = fresh;
      const idx = this.projects.findIndex(p => p.id == id);
      if (idx >= 0) this.projects[idx] = fresh;
      else this.projects.push(fresh);
      this._applyProjectUiFromRow(fresh, id);
      if (usedCache) {
        void this._refreshProjectViews(switchSeq);
      }
      if (!usedCache) hideProjectSwitchLoading();

      void (async () => {
        try {
          const scList = typeof LoadPerf !== 'undefined' && LoadPerf.fetchSubcontractors
            ? await LoadPerf.fetchSubcontractors(id, { silent: true })
            : await getOne(`/projects/${id}/subcontractors`).then((r) => r || []);
          if (switchSeq !== this._projectSwitchSeq) return;
          this.scList = scList;
          const scCountEl = document.getElementById('dashScCount');
          if (scCountEl) scCountEl.textContent = scList.length;
          void this._refreshProjectViews(switchSeq, { onlySc: true });
          if (typeof NavLayout !== 'undefined') NavLayout.renderDashboardLauncher();
        } catch (e) {
          if (switchSeq !== this._projectSwitchSeq) return;
          if (e?.name === 'AbortError') return;
          toast(e?.message || '分判清單載入失敗', 'warning');
          void this._refreshProjectViews(switchSeq);
        }
      })();
    };

    const timeoutMs = typeof LoadPerf !== 'undefined'
      ? LoadPerf.PROJECT_SWITCH_TIMEOUT_MS
      : 28000;
    try {
      if (typeof LoadPerf !== 'undefined' && LoadPerf.withTimeout) {
        await LoadPerf.withTimeout(run(), timeoutMs, '切換項目逾時');
      } else {
        await run();
      }
    } catch (e) {
      if (switchSeq !== this._projectSwitchSeq) return;
      if (e?.name === 'AbortError') {
        if (switchSeq === this._projectSwitchSeq) hideProjectSwitchLoading();
        return;
      }
      if (e?.code === 'LOAD_TIMEOUT') {
        hideProjectSwitchLoading();
        this._projectSwitchSeq += 1;
        this._abortProjectSwitch();
        toast('切換項目逾時，請再選一次項目', 'warning');
        return;
      }
      toast(e?.message || '載入項目失敗', 'error');
    } finally {
      if (switchSeq === this._projectSwitchSeq) hideProjectSwitchLoading();
    }
  },

  _syncQuickAddBtn() {
    const btn = document.getElementById('btnQuickAdd');
    if (!btn) return;
    const show = !!this.currentProject?.id && ['dashboard', 'payments'].includes(this._getActivePage());
    btn.style.display = show ? '' : 'none';
  },

  _getActivePage() {
    return this.currentPage || document.querySelector('.nav-item.active')?.dataset.page || 'dashboard';
  },

  _updateProjectSettlementNav() {
    const el = document.getElementById('navProjectSettlement');
    if (!el) return;
    const p = this.currentProject;
    const has = !!p?.id;
    el.classList.toggle('nav-item-disabled', !has);
    el.title = has
      ? `註冊及更新 · ${p.project_code}`
      : '請先選擇項目';
  },

  openCurrentProjectSettlement() {
    const p = this.currentProject;
    if (!p?.id) {
      toast('請先在上方選擇項目', 'warn');
      return;
    }
    Projects.openSettlement(p.id);
  },

  _closeProjectModals() {
    Payments.closeModal?.();
    SC.closeModal?.();
    SC.closePayModal?.();
    IpPeriod.closeModal?.();
    IpPeriod.closeMetaModal?.();
    ScVoReg.closeModal?.();
    ScVoReg.closeTplManager?.();
  },

  _resetProjectFilters() {
    const payFilter = document.getElementById('payFilterSc');
    const paySearch = document.getElementById('paySearch');
    const scSearch = document.getElementById('scSearch');
    const svrSearch = document.getElementById('svrSearch');
    const svrFilterSc = document.getElementById('svrFilterSc');
    const svrFilterType = document.getElementById('svrFilterType');
    if (payFilter) payFilter.value = '';
    if (paySearch) paySearch.value = '';
    if (scSearch) scSearch.value = '';
    if (svrSearch) svrSearch.value = '';
    if (svrFilterSc) svrFilterSc.value = '';
    if (svrFilterType) svrFilterType.value = '';
  },

  async _refreshProjectViews(switchSeq, opts = null) {
    const onlySc = opts?.onlySc === true;
    if (onlySc) {
      if (switchSeq !== this._projectSwitchSeq) return;
      const active = this._getActivePage();
      const runLoader = (fn) => {
        void Promise.resolve(fn()).catch(() => {});
      };
      if (active === 'iso-docs') runLoader(() => IsoDocs.load());
      if (active === 'sc-vo-reg') {
        ScVoReg.populateScFilter();
        runLoader(() => ScVoReg.load());
      }
      if (active === 'sc-fac') runLoader(() => ScFac.load());
      return;
    }
    Payments.populateScFilter();
    OCR.populateScOptions();

    const loaders = {
      dashboard: () => ProjectDashboard.load(switchSeq),
      'project-lens': () => Dashboard.load(switchSeq),
      payments: () => Payments.load(switchSeq),
      'ip-period': () => IpPeriod.load(switchSeq),
      reports: () => Reports.load(switchSeq),
      'project-settlement': () => Projects.loadSettlement(switchSeq),
    };
    const active = this._getActivePage();

    const runLoader = (fn) => {
      void Promise.resolve(fn()).catch(() => {});
    };
    if (loaders[active]) {
      runLoader(() => loaders[active]());
    } else if (active === 'dashboard' || !this.currentProject) {
      runLoader(() => ProjectDashboard.load(switchSeq));
    }
    if (switchSeq !== this._projectSwitchSeq) return;

    LoadPerf.scheduleProjectSwitchPreloads({ switchSeq, activePage: active });

    if (switchSeq !== this._projectSwitchSeq) return;
    if (active === 'iso-docs') runLoader(() => IsoDocs.load());
    if (active === 'sc-vo-reg') {
      ScVoReg.populateScFilter();
      runLoader(() => ScVoReg.load());
    }
    if (active === 'main-con-fac') runLoader(() => MainConFac.load());
    if (active === 'sc-fac') runLoader(() => ScFac.load());
    OCR.reset();
  },

  _beginPageRequests() {
    if (this._pageAbort) {
      try { this._pageAbort.abort(); } catch (_) { /* ignore */ }
    }
    this._pageAbort = new AbortController();
  },

  navigate(page, options = null) {
    const skipHistory = options?.skipHistory === true;
    Sidebar.closeMobile();
    if (page === 'settings' && Auth.authRequired && !Auth.isAdmin()) {
      toast('需要管理員權限', 'warning');
      return;
    }
    if (page === 'subcontractors') {
      options = options && typeof options === 'object' ? options : {};
      options.tab = options.tab || 'sc';
      page = 'payments';
    }
    if (page === 'ocr') {
      options = options && typeof options === 'object' ? options : {};
      options.tab = options.tab || 'ocr';
      page = 'payments';
    }
    if (page === 'sc-vo') page = 'sc-vo-reg';
    if (page === 'eng-intake' && typeof Auth !== 'undefined' && Auth.authRequired && Auth.user
        && !Auth.canSeeArea('eng')) {
      toast('沒有工程會簽權限', 'warning');
      return;
    }
    this._beginPageRequests();
    dismissContentLoading();
    this.currentPage = page;
    // 隱藏所有頁面
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

    // 顯示目標頁面
    document.getElementById(`page-${page}`)?.classList.add('active');
    document.querySelector(`[data-page="${page}"]`)?.classList.add('active');

    // 更新頁面標題
    const titles = {
      dashboard: ['項目概覽', 'QS 項目資料 · 與工程項目表單一致'],
      'project-lens': ['項目視角(臨時)', '財務 KPI · 糧期 · 主要功能'],
      'iso-docs': ['ISO文件登記', 'ISO 文件上傳 · 主合約及分判招標合約附件'],
      payments: ['分判付款登記', '發票／中期糧款計算書登記'],
      'sc-vo-reg': ['變更以及扣款登記', '主合約及分判 · 變更工程及扣款 · 模板快速新增'],
      'ip-period': ['糧期狀況', '地盤中期糧款手動編輯'],
      'main-con-fac': ['主合約最終結算', 'Main Con Final Account · 工程帳目總結算'],
      'sc-fac': ['分判最終結算', 'SC Final Account · 每判項 PDF（3 頁）'],
      reports: ['財務報表', '付款統計分析'],
      projects: ['工程項目', '管理地盤工程項目 · Summary · 註冊及更新'],
      'project-settlement': ['註冊及更新', '項目金額結算（Cover Page 第5頁）'],
      'master-list': ['Master List', '公司報價／標書清單（Phase 1）'],
      'sc-contract-registry': ['分判合約編號', 'MS/C 分判工程合約編號表 · P1 PDF'],
      staff: ['項目負責人管理', 'Master List 項目負責人 · 工程項目選人'],
      settings: ['系統設定', 'OCR與系統配置'],
      'activity-log': ['操作紀錄', '業務修改明細與 API 寫入紀錄（可篩選帳號）'],
      'access-admin': ['帳號與權限', '新增人員並設定可看／可編輯範圍'],
      'portfolio-fac': ['N 項目結算總表', '全公司主合約及分判 FAC 狀態'],
      'portfolio-progress': ['進行中項目', 'On Progress Projects 快照'],
      'eng-intake': ['項目登記·會簽出表', 'NN1 匯入 · Master 比對 · Word/PDF 會簽表'],
    };
    const [title, sub] = titles[page] || ['', ''];
    document.getElementById('pageTitle').textContent = title;
    document.getElementById('pageSubtitle').textContent = sub;

    this._syncQuickAddBtn();

    // 載入頁面數據
    if (page === 'dashboard' && !options?.skipLoad) ProjectDashboard.load();
    else if (page === 'project-lens' && !options?.skipLoad) Dashboard.load();
    else if (page === 'iso-docs') IsoDocs.load();
    else if (page === 'payments') {
      if (options?.tab) Payments._pendingTab = options.tab;
      if (options?.openPaymentId) Payments._pendingOpenPaymentId = options.openPaymentId;
      if (options?.openScId) Payments._pendingOpenScId = options.openScId;
      if (options?.filterScNo) Payments._pendingFilterScNo = options.filterScNo;
      Payments.populateScFilter();
      Payments.load();
    }
    else if (page === 'sc-vo-reg') {
      if (options?.filterScNo) ScVoReg._pendingFilterSc = options.filterScNo;
      ScVoReg.populateScFilter();
      const svrSel = document.getElementById('svrFilterSc');
      if (ScVoReg._pendingFilterSc && svrSel) {
        svrSel.value = ScVoReg._pendingFilterSc;
        ScVoReg._pendingFilterSc = null;
      }
      ScVoReg.load();
    }
    else if (page === 'main-con-fac') MainConFac.load();
    else if (page === 'sc-fac') ScFac.load();
    else if (page === 'ip-period') {
      if (options?.matrixFocus) IpPeriod._pendingMatrixFocus = options.matrixFocus;
      IpPeriod.load();
    }
    else if (page === 'reports') Reports.load();
    else if (page === 'projects') Projects.load();
    else if (page === 'master-list') MasterList.load();
    else if (page === 'sc-contract-registry') {
      if (options?.scr) ScContractRegistry._pendingNav = options.scr;
      ScContractRegistry.load();
    }
    else if (page === 'staff') StaffRoster.refresh();
    else if (page === 'settings') Settings.load();
    else if (page === 'activity-log') ActivityLog.load();
    else if (page === 'access-admin') AccessAdmin.load();
    else if (page === 'project-settlement') Projects.loadSettlement();
    else if (page === 'portfolio-fac') PortfolioFac.load();
    else if (page === 'portfolio-progress') PortfolioProgress.load();
    else if (page === 'eng-intake') EngIntake.load();

    if (!skipHistory && !this._suppressNavHistory && page && this._pageIdValid(page)) {
      const histOpts = this._historyOptions(options);
      try {
        history.pushState(
          { ossyscuPage: page, ossyscuOptions: histOpts },
          '',
          this._navUrlHash(page),
        );
        this._navDepth += 1;
        this._syncNavBackBtn();
      } catch (_) { /* private mode */ }
    }
  },

  quickAddPayment() {
    App.navigate('payments');
    setTimeout(() => Payments.openAdd(), 100);
  },

  importExcel() {
    document.getElementById('importModal').classList.add('open');
  },

  async onImportFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    document.getElementById('importStatus').style.display = '';
    const formData = new FormData();
    formData.append('file', file);

    try {
      const r = await fetch(`${API}/import/excel`, { method: 'POST', body: formData });
      const json = await r.json();
      if (json.success) {
        toast('Excel匯入成功！', 'success');
        document.getElementById('importModal').classList.remove('open');
        await App.loadProjects();
        if (json.data?.project_id) await App.selectProject(json.data.project_id);
      } else {
        toast('匯入失敗: ' + json.error, 'error');
      }
    } catch (e) {
      toast('匯入錯誤: ' + e.message, 'error');
    } finally {
      document.getElementById('importStatus').style.display = 'none';
      event.target.value = '';
    }
  },
};

// ─── Dashboard ─────────────────────────────────────────────
const Dashboard = {
  charts: {},

  openPortfolioFac(kpi) {
    if (typeof PortfolioFac === 'undefined') {
      App.navigate('portfolio-fac');
      return;
    }
    if (kpi === 'on-progress') {
      PortfolioFac.statusFilter = 'On Progress';
      PortfolioFac.quickFilter = '';
    } else if (kpi === 'completed') {
      PortfolioFac.statusFilter = 'Completed';
      PortfolioFac.quickFilter = '';
    } else if (kpi === 'fa-pending' || kpi === 'sc-pending' || kpi === 'dlp-soon') {
      PortfolioFac.statusFilter = 'all';
      PortfolioFac.quickFilter = kpi;
    } else {
      PortfolioFac.statusFilter = 'On Progress';
      PortfolioFac.quickFilter = '';
    }
    App.navigate('portfolio-fac');
  },

  openPortfolioFacForProject() {
    const code = App.currentProject?.project_code;
    if (code && typeof PortfolioFac !== 'undefined') {
      PortfolioFac.statusFilter = 'all';
      PortfolioFac.quickFilter = '';
      PortfolioFac.q = code;
      const el = document.getElementById('pfSearch');
      if (el) el.value = code;
    }
    App.navigate('portfolio-fac');
  },

  async loadCompanyFacStats() {
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v ?? '—';
    };
    try {
      const s = await api('GET', '/portfolio/stats', null, { silent: true });
      set('dashFacOnProgress', s?.on_progress ?? '—');
      set('dashFacCompleted', s?.completed ?? '—');
      set('dashFacFaPending', s?.client_fa_pending ?? '—');
      set('dashFacScPending', s?.sc_fac_pending ?? '—');
      set('dashFacDlpSoon', s?.dlp_soon ?? '—');
    } catch (e) {
      ['dashFacOnProgress', 'dashFacCompleted', 'dashFacFaPending', 'dashFacScPending', 'dashFacDlpSoon']
        .forEach((id) => set(id, '—'));
    }
  },

  async loadProjectFac(projectId, switchSeq) {
    const card = document.getElementById('dashFacProject');
    const body = document.getElementById('dashFacProjectBody');
    if (!card || !body) return;
    try {
      const item = await api('GET', `/portfolio/by-project/${projectId}`, null, { silent: true });
      if (switchSeq != null && switchSeq !== App._projectSwitchSeq) return;
      if (!item) {
        card.hidden = true;
        return;
      }
      card.hidden = false;
      const scPending = (item.subcontractors || []).filter(
        (sc) => PortfolioCommon.slotHasData(sc) && (sc.fac_status || '').trim() !== 'Completed',
      ).length;
      const dlpChip = PortfolioCommon.dlpChipHtml(item.dlp_expiry_date);
      const dlpHint = dlpChip
        ? `${PortfolioCommon.dash(item.dlp_expiry_date)} ${dlpChip}`
        : PortfolioCommon.dash(item.dlp_expiry_date);
      body.innerHTML = `
        <div class="dash-fac-project-grid">
          <div><span class="pf-drawer-label">N Code</span>${PortfolioCommon.dash(item.n_code)}</div>
          <div><span class="pf-drawer-label">項目狀態</span><span class="${PortfolioCommon.statusClass(item.project_progress_status)}">${PortfolioCommon.statusLabel(item.project_progress_status)}</span></div>
          <div><span class="pf-drawer-label">Client FA</span><span class="${PortfolioCommon.statusClass(item.client_fac_status)}">${PortfolioCommon.clientFaLabel(item.client_fac_status)}</span></div>
          <div><span class="pf-drawer-label">PC Cert</span>${item.pc_cert_done ? '<span class="portfolio-check">✔</span>' : '<span class="td-muted">—</span>'}</div>
          <div><span class="pf-drawer-label">DLP 到期</span>${dlpHint}</div>
          <div><span class="pf-drawer-label">分判待完成</span>${scPending ? `<strong>${scPending}</strong> 判` : '<span class="td-muted">—</span>'}</div>
          <div><span class="pf-drawer-label">Retention</span>${item.retention_to_release != null ? fmt(item.retention_to_release) : '<span class="td-muted">—</span>'}</div>
          <div><span class="pf-drawer-label">預計完工</span>${PortfolioCommon.dash(item.expected_completion_date)}</div>
        </div>`;
    } catch (e) {
      card.hidden = true;
    }
  },

  _applySummary(summary, p, switchSeq, projectId) {
    if (!summary || !App.currentProject || App.currentProject.id != projectId) return false;
    if (switchSeq != null && switchSeq !== App._projectSwitchSeq) return false;

    const totalPaid = summary.total_paid || 0;
    const totalRem = summary.total_remainder || 0;
    const contractAmt = summary.project?.contract_amount || p.contract_amount || 0;
    const progress = contractAmt > 0 ? ((totalPaid / contractAmt) * 100).toFixed(FMT_DECIMALS) : '—';

    updateDashProjectHero(summary.project || p, summary.ip_period);
    setAmtEl(document.getElementById('dashTotalPaid'), totalPaid, 'expense');
    setAmtEl(document.getElementById('dashRemainder'), totalRem, 'expense');
    document.getElementById('dashProgress').textContent = progress !== '—' ? `${progress}%` : '—';
    updateDashIpTotals(summary.ip_period);

    const payCount = summary.payment_count ?? (summary.recent_payments || []).length;
    document.getElementById('dashPayCount').textContent = payCount;
    document.getElementById('payBadge').textContent = payCount;
    if (typeof NavLayout !== 'undefined') NavLayout.refreshBadges();
    document.getElementById('dashScCount').textContent = App.scList?.length || 0;

    renderContractCalc(summary.contract_calc, 'dashContractCalc');
    renderSiteIpPeriod(summary.ip_period, 'dashSiteIp', { editable: false, hideProjectMeta: true });

    const recent = summary.recent_payments || [];
    const tbody = document.getElementById('dashRecentPayments');
    if (recent.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state" style="padding:24px">暫無付款登記</div></td></tr>`;
    } else {
      tbody.innerHTML = recent.map(r => `
        <tr class="dash-recent-row" onclick="App.navigate('payments', { openPaymentId: ${r.id} })" title="點擊開啟此筆付款">
          <td class="td-muted">${fmtDate(r.invoice_date)}</td>
          <td>${fmtRefNo(r.sc_no)}</td>
          <td class="td-company-name">${paymentCompanyNameHtml(r)}</td>
          <td class="td-muted" style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r.description || '—'}</td>
          <td class="td-amount ${amtClass(r.paid_amount, 'expense')}">${fmtExpense(r.paid_amount)}</td>
          <td class="td-mono td-muted">${r.invoice_no || '—'}</td>
        </tr>
      `).join('');
    }

    this._lastScStats = summary.sc_stats || [];
    void this.renderCharts(this._lastScStats);
    return true;
  },

  async load(switchSeq) {
    const p = App.currentProject;
    if (!p) {
      document.getElementById('projectLensNoProject').style.display = '';
      document.getElementById('projectLensContent').style.display = 'none';
      document.getElementById('dashFacProject')?.setAttribute('hidden', '');
      if (typeof NavLayout !== 'undefined') NavLayout.renderDashboardLauncher();
      return;
    }
    const projectId = p.id;
    document.getElementById('projectLensNoProject').style.display = 'none';
    document.getElementById('projectLensContent').style.display = '';
    if (typeof NavLayout !== 'undefined') NavLayout.renderDashboardLauncher();
    updateDashProjectHero(p, null);

    const statsP = this.loadCompanyFacStats();
    const summaryP = LoadPerf.fetchProjectSummary(projectId, { silent: true });
    const facP = this.loadProjectFac(projectId, switchSeq);

    const summary = await summaryP;
    if (switchSeq != null && switchSeq !== App._projectSwitchSeq) return;
    if (!this._applySummary(summary, p, switchSeq, projectId)) {
      updateDashProjectHero(App.currentProject || p, null);
      if (!summary && App.currentProject?.id == projectId) {
        toast('項目摘要載入失敗，請再選一次或稍後重試', 'warning');
      }
      return;
    }

    await Promise.all([statsP, facP]);
  },

  async renderCharts(scStats) {
    const ready = await ensureChartLib();
    if (!ready || typeof Chart === 'undefined') return;
    const chartPay = document.getElementById('chartPayment');
    const chartCat = document.getElementById('chartCategory');
    if (!chartPay || !chartCat) return;
    const stats = (scStats || []).filter(s => s.contract_amount > 0).slice(0, 10);
    const labels = stats.map(s => s.sc_no || s.company_name_en?.substring(0, 15));
    const paid = stats.map(s => s.total_paid || 0);
    const remaining = stats.map(s => Math.max(0, (s.contract_amount || 0) - (s.total_paid || 0)));
    const pal = Theme.chartPalette();

    // 銷毀舊圖表
    Object.values(this.charts).forEach(c => c?.destroy());
    this.charts = {};

    // 橫條圖 - 付款狀況
    const ctx1 = chartPay.getContext('2d');
    this.charts.payment = new Chart(ctx1, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: '已付', data: paid, backgroundColor: pal.paid, borderRadius: 4 },
          { label: '未付', data: remaining, backgroundColor: pal.unpaid, borderRadius: 4 },
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: pal.text, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.dataset.label}: HK$${fmtNumPlain(ctx.raw)}`
            }
          }
        },
        scales: {
          x: { stacked: true, ticks: { color: pal.text, font: { size: 10 }, callback: v => 'HK$' + (v / 1000).toFixed(FMT_DECIMALS) + 'K' }, grid: { color: pal.grid } },
          y: { stacked: true, ticks: { color: pal.label, font: { size: 11 } }, grid: { display: false } },
        }
      }
    });

    // 圓餅圖 - 類別分佈
    const categories = {};
    scStats.forEach(s => {
      const key = refNoType(s.sc_no).label || '其他';
      categories[key] = (categories[key] || 0) + (s.total_paid || 0);
    });

    const ctx2 = chartCat.getContext('2d');
    this.charts.category = new Chart(ctx2, {
      type: 'doughnut',
      data: {
        labels: Object.keys(categories),
        datasets: [{
          data: Object.values(categories),
          backgroundColor: pal.segments,
          borderWidth: 0, hoverOffset: 8
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: pal.text, font: { size: 11 }, padding: 12 } },
          tooltip: {
            callbacks: { label: ctx => `${ctx.label}: HK$${fmtNumPlain(ctx.raw)}` }
          }
        }
      }
    });
  }
};

// ─── Settings ──────────────────────────────────────────────
const Settings = {
  _docProjects: [],
  _docProjectFilter: '',

  async load() {
    const data = await api('GET', '/settings');
    if (data) {
      document.getElementById('settingApiKey').value = data.gemini_api_key || '';
      document.getElementById('settingQuarkId').value = data.quark_client_id || '';
      document.getElementById('settingQuarkKey').value = data.quark_client_key || '';
      document.getElementById('settingQuarkApiKey').value = data.quark_api_key || '';
      document.getElementById('settingOcrMode').value = data.ocr_mode || 'auto';
      document.getElementById('settingCompany').value = data.company_name || '';
      const isoCard = document.getElementById('settingIsoCardSlots');
      if (isoCard) isoCard.checked = !!data.iso_card_slots_enabled;
    }
    await this.loadDocLibrary();
    await this.loadDbStatus();
    // 顯示OCR引擎狀態
    try {
      const engRes = await api('GET', '/ocr/engines');
      const engines = engRes?.engines || [];
      const el = document.getElementById('engineStatus');
      if (el) {
        if (engines.length === 0) {
          el.innerHTML = '<span class="badge badge-danger">⚠️ 無可用OCR引擎</span>';
        } else {
          el.innerHTML = engines.map(e => {
            const icon = e.includes('夸克') ? '🔮' :
                         e.includes('RapidOCR') ? '🐉' :
                         e.includes('pdfplumber') || e.includes('PyMuPDF') ? '📝' :
                         e.includes('Gemini') ? '🤖' : '👁️';
            const cls  = e.includes('夸克') && !e.includes('未設定') ? 'success' :
                         e.includes('RapidOCR') ? 'success' :
                         e.includes('Gemini') && e.includes('已設定') ? 'info' :
                         e.includes('未設定') || e.includes('未安裝') ? 'warning' : 'muted';
            return `<span class="badge badge-${cls}" style="margin:2px 4px 2px 0">${icon} ${e}</span>`;
          }).join('');
        }
      }
    } catch (e) {}
  },
  async save() {
    await api('POST', '/settings', {
      gemini_api_key: document.getElementById('settingApiKey').value,
      quark_client_id: document.getElementById('settingQuarkId').value.trim(),
      quark_client_key: document.getElementById('settingQuarkKey').value.trim(),
      quark_api_key: document.getElementById('settingQuarkApiKey').value.trim(),
      ocr_mode: document.getElementById('settingOcrMode').value,
      company_name: document.getElementById('settingCompany').value,
      iso_card_slots_enabled: document.getElementById('settingIsoCardSlots')?.checked ? '1' : '0',
    });
    toast('設定已儲存', 'success');
    if (typeof IsoDocs !== 'undefined' && App.currentPage === 'iso-docs') {
      void IsoDocs.load();
    }
  },

  async loadDocLibrary() {
    const search = document.getElementById('settingDocProjectSearch');
    if (search) search.value = '';
    this._docProjectFilter = '';
    try {
      const data = await api('GET', '/settings/doc-library');
      document.getElementById('settingDocLibraryUrl').value = data?.global_url || '';
      this._docProjects = data?.projects || [];
      this._renderDocProjectTable();
    } catch (e) {
      const tbody = document.getElementById('settingDocProjectBody');
      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="4" class="td-muted" style="padding:20px;text-align:center">載入失敗</td></tr>';
      }
    }
  },

  filterDocProjects(q) {
    this._syncDocProjectInputs();
    this._docProjectFilter = (q || '').trim().toLowerCase();
    this._renderDocProjectTable();
  },

  _syncDocProjectInputs() {
    document.querySelectorAll('.setting-doc-proj-url').forEach(inp => {
      const id = parseInt(inp.dataset.projectId, 10);
      const p = (this._docProjects || []).find(x => x.id === id);
      if (p) p.doc_library_url = inp.value.trim();
    });
  },

  _renderDocProjectTable() {
    const tbody = document.getElementById('settingDocProjectBody');
    if (!tbody) return;
    const q = this._docProjectFilter;
    const rows = (this._docProjects || []).filter(p => {
      if (!q) return true;
      const hay = `${p.project_code || ''} ${p.project_name_zh || ''}`.toLowerCase();
      return hay.includes(q);
    });
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="td-muted" style="padding:20px;text-align:center">沒有符合的項目</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(p => {
      const code = escHtml(p.project_code || '—');
      const name = escHtml(p.project_name_zh || '—');
      const st = projectStatusInfo(p.status);
      const url = escHtml(p.doc_library_url || '');
      return `<tr data-project-id="${p.id}">
        <td class="settings-doc-code">${code}</td>
        <td class="settings-doc-name">${name}</td>
        <td><span class="badge badge-${st.badge}" style="font-size:10px">${st.label}</span></td>
        <td><input type="url" class="form-input setting-doc-proj-url" data-project-id="${p.id}"
          value="${url}" placeholder="https://.../${code}/ISO/"></td>
      </tr>`;
    }).join('');
  },

  _collectDocProjectUrls() {
    return (this._docProjects || []).map(p => ({
      id: p.id,
      doc_library_url: p.doc_library_url || '',
    }));
  },

  async loadDbStatus() {
    const el = document.getElementById('settingDbStatus');
    if (!el) return;
    try {
      const data = await api('GET', '/system/status');
      if (!data) {
        el.textContent = '無法讀取線上狀態';
        return;
      }
      const mb = data.db_size_bytes ? (data.db_size_bytes / (1024 * 1024)).toFixed(2) : '—';
      const tier = data.deployment_tier ? ` · <span class="badge badge-warning">${data.deployment_label || data.deployment_tier}</span>` : '';
      const ver = data.app_version ? ` · v${data.app_version}` : '';
      el.innerHTML = `線上：<strong>${data.project_count ?? '—'}</strong> 個項目 · `
        + `<strong>${data.payment_count ?? '—'}</strong> 筆付款 · DB ${mb} MB`
        + tier + ver
        + (data.restore_token_configured ? '' : ' · <span class="badge badge-warning">未設 RESTORE_TOKEN</span>');
    } catch (e) {
      el.textContent = '無法讀取線上狀態';
    }
  },

  async restoreDatabase() {
    const fileInput = document.getElementById('settingRestoreDbFile');
    const tokenInput = document.getElementById('settingRestoreToken');
    const file = fileInput?.files?.[0];
    const token = (tokenInput?.value || '').trim();
    if (!file) {
      toast('請選擇 qs_system.db', 'warning');
      return;
    }
    if (!token) {
      toast('請輸入 RESTORE_TOKEN', 'warning');
      return;
    }
    if (!confirm('將覆蓋線上全部資料庫，確定繼續？')) return;
    showLoading('上傳還原資料庫…');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('token', token);
      const r = await fetch(`${API}/system/restore-db`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Restore-Token': token },
        body: fd,
      });
      const json = await r.json();
      if (!json.success) throw new Error(json.error || '還原失敗');
      toast(`資料庫已還原（${json.data?.project_count ?? '?'} 個項目）`, 'success');
      if (fileInput) fileInput.value = '';
      await this.loadDbStatus();
      await App.loadProjects();
    } catch (e) {
      toast(e.message || '還原失敗', 'error');
    } finally {
      hideLoading();
    }
  },

  async saveDocLibrary() {
    this._syncDocProjectInputs();
    showLoading('儲存文件管理設定…');
    try {
      await api('POST', '/settings/doc-library', {
        global_url: document.getElementById('settingDocLibraryUrl').value.trim(),
        projects: this._collectDocProjectUrls(),
      });
      if (typeof IsoDocs !== 'undefined') IsoDocs._globalDocUrl = undefined;
      await App.loadProjects();
      const curId = App.currentProject?.id;
      if (curId) {
        const fresh = App.projects.find(p => p.id == curId);
        if (fresh) {
          App.currentProject = fresh;
          if (App._getActivePage?.() === 'iso-docs') IsoDocs.load();
        }
      }
      await this.loadDocLibrary();
      toast('文件管理設定已儲存', 'success');
    } catch (e) {
      toast(e.message || '儲存失敗', 'error');
    } finally {
      hideLoading();
    }
  },
};

// ─── 初始化 ────────────────────────────────────────────────
function ensureChartLib() {
  if (typeof Chart !== 'undefined') return Promise.resolve(true);
  if (window._chartLibPromise) return window._chartLibPromise;
  window._chartLibPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';
    script.async = true;
    const finish = (ok) => {
      clearTimeout(timer);
      if (!ok) window._chartLibPromise = null;
      resolve(!!ok);
    };
    const timer = setTimeout(() => finish(false), 8000);
    script.onload = () => finish(typeof Chart !== 'undefined');
    script.onerror = () => finish(false);
    document.head.appendChild(script);
  });
  return window._chartLibPromise;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => App.init());
} else {
  App.init();
}
