/* master_list.js — Master List 報價／標書同步與查詢 */
const MasterList = {
  offset: 0,
  limit: 50,
  sortBy: 'quote_date',
  sortDir: 'desc',
  pendingFile: null,
  syncMode: 'preview',
  _pendingPersonFilter: null,
  _rowMap: {},
  _quotNoManual: false,
  _personSuggestTimer: null,
  _fieldSuggestions: null,
  _lastDescSite: '',
  _loadSeq: 0,
  _tableCache: null,

  SORT_COLUMNS: [
    { id: 'quotation_no', key: 'quotation_no', label: '報價編號' },
    { id: 'quote_date', key: 'quote_date', label: '日期' },
    { id: 'person_in_charge', key: 'person_in_charge', label: '項目負責人' },
    { id: 'doc_type', key: 'doc_type', label: '類型' },
    { id: 'awarded', key: 'awarded', label: '中標' },
    { id: 'site_name', key: 'site_name', label: '屋苑/地點' },
    { id: 'description', key: 'description', label: '內容' },
    { id: 'awarded_amount', key: 'awarded_amount', label: '中標金額', align: 'right' },
    { id: 'project_code', key: 'project_code', label: '配對項目' },
    { id: 'act', label: '操作', locked: true },
  ],

  _itemPath(rowId, suffix = '') {
    return `/master/item${suffix}?id=${rowId}`;
  },

  _rowFromCache(rowId) {
    return this._rowMap[String(rowId)] || null;
  },

  async _fetchRow(rowId) {
    const cached = this._rowFromCache(rowId);
    if (cached) return cached;
    return api('GET', this._itemPath(rowId));
  },

  _bumpLoad() {
    this._loadSeq += 1;
    return this._loadSeq;
  },

  _tableCacheKey() {
    return this._filterParams(true).toString();
  },

  _showTableNotice(message, retry) {
    const tbody = document.getElementById('masterTableBody');
    if (!tbody) return;
    const colSpan = this._visibleColCount ? this._visibleColCount() : 11;
    const btn = retry
      ? '<div style="margin-top:12px"><button type="button" class="btn btn-secondary btn-sm" onclick="MasterList.load()">再試</button></div>'
      : '';
    tbody.innerHTML = `<tr><td colspan="${colSpan}"><div class="empty-state" style="padding:40px">${escHtml(message)}${btn}</div></td></tr>`;
  },

  async load() {
    const seq = this._bumpLoad();
    this._initDefaultYear();
    if (this._pendingPersonFilter) {
      const person = this._pendingPersonFilter;
      this._pendingPersonFilter = null;
      const psel = document.getElementById('masterPersonFilter');
      if (psel) {
        psel.value = person;
        psel.dataset.userPicked = '1';
      }
      this.offset = 0;
    }
    const key = this._tableCacheKey();
    if (this._tableCache && this._tableCache.key === key) {
      this._paintTable(this._tableCache.data);
    } else {
      this._showTableNotice('載入中...');
    }
    await Promise.all([
      this.loadStats(seq),
      this.loadTable(seq),
    ]);
  },

  _initDefaultYear() {
    const sel = document.getElementById('masterYearFilter');
    if (!sel || sel.dataset.userPicked === '1') return;
    const saved = localStorage.getItem('qs_master_year');
    if (saved !== null && saved !== '') {
      sel.dataset.pendingYear = saved;
    } else if (saved === null) {
      sel.dataset.pendingYear = String(new Date().getFullYear());
    }
  },

  _getEffectiveYear() {
    const sel = document.getElementById('masterYearFilter');
    if (!sel) return '';
    if (sel.value) return sel.value;
    return sel.dataset.pendingYear || '';
  },

  onYearFilterChange() {
    const sel = document.getElementById('masterYearFilter');
    if (sel) {
      sel.dataset.userPicked = '1';
      delete sel.dataset.pendingYear;
      if (sel.value) localStorage.setItem('qs_master_year', sel.value);
      else localStorage.setItem('qs_master_year', '');
    }
    this.resetAndLoad();
  },

  DOC_TYPE_OPTIONS: ['報價', '標書'],

  _filterParams(includePagination = false) {
    const q = document.getElementById('masterSearch')?.value.trim() || '';
    const year = this._getEffectiveYear();
    const person = document.getElementById('masterPersonFilter')?.value || '';
    const docType = document.getElementById('masterTypeFilter')?.value || '';
    const awarded = document.getElementById('masterAwardedOnly')?.checked ? '1' : '';
    const unlinked = document.getElementById('masterUnlinkedOnly')?.checked ? '1' : '';
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (year) params.set('year', year);
    if (person) params.set('person', person);
    if (docType) params.set('doc_type', docType);
    if (awarded) params.set('awarded', awarded);
    if (unlinked) params.set('unlinked', unlinked);
    if (includePagination) {
      params.set('limit', this.limit);
      params.set('offset', this.offset);
      if (this.sortBy) {
        params.set('sort', this.sortBy);
        params.set('dir', this.sortDir || 'desc');
      }
    }
    return params;
  },

  renderTableHead() {
    if (!this._visibleCols) this._initColPrefs();
    const tr = document.querySelector('#masterTableHead tr');
    if (!tr) return;
    const cols = this.SORT_COLUMNS.filter(c => c.key).map(col => {
      const active = this.sortBy === col.key;
      const icon = active ? (this.sortDir === 'asc' ? '▲' : '▼') : '⇅';
      const align = col.align === 'right' ? ' style="text-align:right"' : '';
      return `<th class="th-sortable${active ? ' th-sort-active' : ''}" data-col="${col.id}"${align} onclick="MasterList.setSort('${col.key}')">${col.label}<span class="th-sort-icon">${icon}</span></th>`;
    }).join('');
    tr.innerHTML = `${cols}<th data-col="act"></th>`;
    this.applyColVisibility();
  },

  setSort(col) {
    if (this.sortBy === col) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = col;
      this.sortDir = (col === 'quote_date' || col === 'awarded_amount') ? 'desc' : 'asc';
    }
    this.offset = 0;
    this.loadTable(this._bumpLoad());
  },

  exportExcel() {
    const params = this._filterParams();
    if (this.sortBy) {
      params.set('sort', this.sortBy);
      params.set('dir', this.sortDir || 'desc');
    }
    const year = this._getEffectiveYear();
    const qs = params.toString();
    const suffix = qs ? `?${qs}` : '';
    const filename = year ? `Master_List_${year}.xlsx` : 'Master_List.xlsx';
    downloadExcelExport(`/master/export${suffix}`, filename);
  },

  _filterScopeLabel() {
    const parts = [];
    const year = this._getEffectiveYear();
    const person = document.getElementById('masterPersonFilter')?.value;
    const docType = document.getElementById('masterTypeFilter')?.value;
    const q = document.getElementById('masterSearch')?.value.trim();
    if (year) parts.push(`${year} 年`);
    if (docType) parts.push(docType);
    if (person) parts.push(person);
    if (q) parts.push(`搜尋「${q}」`);
    if (document.getElementById('masterAwardedOnly')?.checked) parts.push('只顯示中標');
    if (document.getElementById('masterUnlinkedOnly')?.checked) parts.push('未配對項目');
    return parts.length ? parts.join(' · ') : '';
  },

  async loadStats(seq) {
    if (seq == null) seq = this._loadSeq;
    let stats;
    try {
      stats = await api('GET', `/master/stats?${this._filterParams()}`, null, { silent: true });
    } catch (e) {
      if (e?.name === 'AbortError' || seq !== this._loadSeq) return;
      if (App.currentPage !== 'master-list') return;
      const msg = e?.code === 'LOAD_TIMEOUT' ? '統計載入逾時，清單仍可先看' : (e?.message || '統計載入失敗');
      toast(msg, 'warning');
      return;
    }
    if (seq !== this._loadSeq || App.currentPage !== 'master-list') return;
    if (!stats) return;
    document.getElementById('masterStatTotal').textContent = stats.total ?? '0';
    document.getElementById('masterStatAwarded').textContent = stats.awarded_count ?? '0';
    document.getElementById('masterStatUnlinked').textContent = stats.unlinked_count ?? '0';
    const last = stats.last_import;
    document.getElementById('masterStatLastImport').textContent = last
      ? `${last.source_file || '—'} (${fmtDateTime(last.imported_at)})`
      : '尚未匯入';

    const scopeEl = document.getElementById('masterStatScope');
    const scopeText = this._filterScopeLabel();
    if (scopeEl) {
      const textEl = scopeEl.querySelector('.master-scope-text');
      if (textEl) textEl.textContent = scopeText ? `統計範圍：${scopeText}` : '';
      scopeEl.hidden = !scopeText;
    }

    const sel = document.getElementById('masterYearFilter');
    const cur = sel.value || this._getEffectiveYear();
    const years = (stats.by_year || []).map(y => y.source_year);
    sel.innerHTML = '<option value="">全部年份</option>' +
      (stats.by_year || []).map(y =>
        `<option value="${y.source_year}">${y.source_year} · ${y.cnt}</option>`
      ).join('');
    if (cur && years.some(y => String(y) === String(cur))) {
      sel.value = String(cur);
    } else if (sel.dataset.pendingYear && years.some(y => String(y) === String(sel.dataset.pendingYear))) {
      sel.value = String(sel.dataset.pendingYear);
    } else if (years.length && sel.dataset.userPicked !== '1' && !sel.value) {
      sel.value = String(years[0]);
    }
    if (sel.value && sel.dataset.userPicked !== '1') {
      localStorage.setItem('qs_master_year', sel.value);
    }
    delete sel.dataset.pendingYear;

    const psel = document.getElementById('masterPersonFilter');
    if (psel) {
      const pcur = psel.value;
      const persons = stats.by_person || [];
      psel.innerHTML = '<option value="">全部項目負責人</option>' +
        persons.map(p => {
          const label = (p.person_name || '').trim();
          const val = label.replace(/"/g, '&quot;');
          return `<option value="${val}">${label} · ${p.cnt}</option>`;
        }).join('');
      if (pcur && persons.some(p => (p.person_name || '').trim() === pcur)) psel.value = pcur;
    }

    const tsel = document.getElementById('masterTypeFilter');
    if (tsel) {
      const tcur = tsel.value;
      const typeMap = {};
      (stats.by_doc_type || []).forEach(t => { typeMap[t.doc_type] = t.cnt; });
      tsel.innerHTML = '<option value="">全部類型</option>' +
        this.DOC_TYPE_OPTIONS.map(dt => {
          const cnt = typeMap[dt];
          const suffix = cnt != null ? ` · ${cnt}` : '';
          return `<option value="${dt}">${dt}${suffix}</option>`;
        }).join('');
      if (tcur && this.DOC_TYPE_OPTIONS.includes(tcur)) tsel.value = tcur;
    }
  },

  _projectSearchToken(r) {
    const raws = [r?.mp_contract_code, r?.project_code, r?.quotation_no, r?.account_code];
    for (const raw of raws) {
      if (!raw) continue;
      let t = String(raw).trim().toUpperCase().replace(/[/-]/g, '_').replace(/_+/g, '_');
      const m = t.match(/^(MS_Q\d+_\d+)/);
      if (m) return m[1];
      const m2 = t.match(/^Q(\d+_\d+)/);
      if (m2) return `MS_Q${m2[1]}`;
      if (t.startsWith('MS_Q')) return t.split('_kp')[0].split('_jy')[0];
    }
    return (r?.mp_contract_code || r?.project_code || '').trim();
  },

  _scrNavPayload(extra = {}) {
    const q = document.getElementById('masterSearch')?.value?.trim() || extra.q || '';
    const person = document.getElementById('masterPersonFilter')?.value?.trim() || extra.person || '';
    const payload = { clearYear: true, ...extra };
    if (q) payload.q = q;
    if (person) payload.person = person;
    return payload;
  },

  openScRegistry() {
    App.navigate('sc-contract-registry', { scr: this._scrNavPayload() });
  },

  openScRegistryForRow(rowId) {
    const r = this._rowFromCache(rowId);
    if (!r) return;
    const token = this._projectSearchToken(r);
    const scr = this._scrNavPayload(token ? { q: token } : {});
    App.navigate('sc-contract-registry', { scr });
  },

  search() {
    this.offset = 0;
    this.load();
  },

  /** 篩選條件變更時回到第一頁 */
  resetAndLoad() {
    this.offset = 0;
    this.load();
  },

  _linkedProjectBadge(r) {
    if (!r.project_id) {
      return '<span class="badge badge-warning">未配對</span>';
    }
    const acc = (r.account_code || '').trim();
    const mp = (r.mp_contract_code || r.project_code || '').trim();
    const label = acc && mp && acc.toUpperCase() !== mp.toUpperCase()
      ? `${acc} · ${mp}`
      : (acc || mp || '—');
    return `<span class="sc-no-chip" title="${escHtml(label)}">${escHtml(label)}</span>`;
  },

  async loadTable(seq) {
    if (seq == null) seq = this._bumpLoad();
    if (!this._visibleCols) this._initColPrefs();
    this.renderTableHead();
    let data;
    try {
      data = await api('GET', `/master/quotations?${this._filterParams(true)}`);
    } catch (e) {
      if (e?.name === 'AbortError' || seq !== this._loadSeq) return;
      if (App.currentPage !== 'master-list') return;
      const key = this._tableCacheKey();
      if (this._tableCache && this._tableCache.key === key) return;
      const msg = e?.code === 'LOAD_TIMEOUT' ? '載入逾時，請再試一次' : (e?.message || '載入失敗');
      this._showTableNotice(msg, true);
      return;
    }
    if (seq !== this._loadSeq || App.currentPage !== 'master-list') return;
    if (!data) return;

    this._rowMap = {};
    (data.items || []).forEach(r => { this._rowMap[String(r.id)] = r; });

    // 篩選後總筆數變少時，避免停在超出範圍的頁碼（例：9 / 8）
    if (data.total > 0 && !data.items.length && this.offset > 0) {
      this.offset = 0;
      return this.loadTable(seq);
    }
    const maxOffset = Math.max(0, Math.ceil(data.total / this.limit) - 1) * this.limit;
    if (this.offset > maxOffset) {
      this.offset = maxOffset;
      return this.loadTable(seq);
    }

    this._tableCache = { key: this._tableCacheKey(), data };
    this._paintTable(data);
  },

  _paintTable(data) {
    const tbody = document.getElementById('masterTableBody');
    const colSpan = this._visibleColCount();
    document.getElementById('masterListCount').textContent =
      `共 ${data.total} 筆（顯示 ${data.items.length} 筆）`;

    if (!data.items.length) {
      const emptyMsg = data.total > 0
        ? '此頁沒有資料'
        : '尚無報價／標書資料，請上傳 Master List Excel';
      tbody.innerHTML = `<tr><td colspan="${colSpan}"><div class="empty-state" style="padding:40px">${emptyMsg}</div></td></tr>`;
      this.renderPagination(data.total);
      this.applyColVisibility();
      return;
    }

    tbody.innerHTML = data.items.map(r => {
      const awardedBadge = r.awarded === '中'
        ? '<span class="badge badge-success">中</span>'
        : '<span class="badge badge-muted">—</span>';
      const linked = this._linkedProjectBadge(r);
      const desc = (r.description || '—').replace(/</g, '&lt;');
      const shortDesc = desc.length > 48 ? desc.slice(0, 48) + '…' : desc;
      const personCell = fmtMasterPerson(r);
      return `<tr>
        <td class="td-mono" data-col="quotation_no">${r.quotation_no}</td>
        <td class="td-muted" data-col="quote_date">${fmtDate(r.quote_date)}</td>
        <td data-col="person_in_charge">${personCell}</td>
        <td data-col="doc_type">${r.doc_type || '—'}</td>
        <td data-col="awarded">${awardedBadge}</td>
        <td data-col="site_name">${r.site_name || '—'}</td>
        <td class="td-muted" data-col="description" title="${desc}">${shortDesc}</td>
        <td class="td-amount" data-col="awarded_amount">${r.awarded_amount ? fmt(r.awarded_amount) : '—'}</td>
        <td data-col="project_code">${linked}</td>
        <td data-col="act">
          <div class="table-row-actions">
            <button type="button" class="btn btn-icon btn-secondary btn-sm" title="編輯" onclick="MasterList.openEdit(${r.id})">✏️</button>
            ${typeof Auth === 'undefined' || !Auth.authRequired || !Auth.user || Auth.canSeeArea('eng')
              ? `<button type="button" class="btn btn-icon btn-secondary btn-sm" title="加入會簽出表" onclick="MasterList.addToSignoff(${r.id})">📝</button>`
              : ''}
            <button type="button" class="btn btn-icon btn-secondary btn-sm" title="配對項目" onclick="MasterList.openLink(${r.id})">🔗</button>
            ${r.project_id ? `<button type="button" class="btn btn-icon btn-secondary btn-sm" title="查 MS/C 登記表" onclick="MasterList.openScRegistryForRow(${r.id})">📋</button>` : ''}
            ${r.project_id ? `<button type="button" class="btn btn-icon btn-secondary btn-sm" title="解除配對" onclick="MasterList.unlink(${r.id})">🔓</button>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');
    this.renderPagination(data.total);
    this.applyColVisibility();
  },

  renderPagination(total) {
    const el = document.getElementById('masterPagination');
    if (!el) return;
    const pages = Math.ceil(total / this.limit) || 1;
    const page = Math.floor(this.offset / this.limit) + 1;
    if (pages <= 1) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = `
      <button class="btn btn-secondary btn-sm" ${page <= 1 ? 'disabled' : ''} onclick="MasterList.prevPage()">上一頁</button>
      <span class="master-page-info">${page} / ${pages}</span>
      <button class="btn btn-secondary btn-sm" ${page >= pages ? 'disabled' : ''} onclick="MasterList.nextPage()">下一頁</button>`;
  },

  prevPage() {
    this.offset = Math.max(0, this.offset - this.limit);
    this.loadTable();
  },

  nextPage() {
    this.offset += this.limit;
    this.loadTable();
  },

  openPreview() {
    this.syncMode = 'preview';
    this.pendingFile = null;
    document.getElementById('masterSyncModalTitle').textContent = 'Master List 預覽';
    document.getElementById('masterPreviewResult').style.display = 'none';
    document.getElementById('masterPreviewResult').innerHTML = '';
    document.getElementById('masterSyncFooter').style.display = 'none';
    document.getElementById('masterConfirmSyncBtn').style.display = '';
    document.getElementById('masterSyncModal').classList.add('open');
  },

  openSync() {
    this.syncMode = 'sync';
    this.openPreview();
    document.getElementById('masterSyncModalTitle').textContent = 'Master List 同步';
  },

  closeSyncModal() {
    document.getElementById('masterSyncModal').classList.remove('open');
    document.getElementById('masterFileInput').value = '';
    this.pendingFile = null;
  },

  async onFileSelected(event) {
    const file = event.target.files[0];
    if (!file) return;
    this.pendingFile = file;
    const status = document.getElementById('masterSyncStatus');
    const result = document.getElementById('masterPreviewResult');
    const footer = document.getElementById('masterSyncFooter');
    status.style.display = '';
    result.style.display = 'none';
    footer.style.display = 'none';

    const formData = new FormData();
    formData.append('file', file);
    const endpoint = this.syncMode === 'sync' ? '/master/sync' : '/master/preview';

    try {
      const r = await fetch(`${API}${endpoint}`, { method: 'POST', body: formData });
      const json = await r.json();
      if (!json.success) throw new Error(json.error || '處理失敗');
      const d = json.data;
      if (this.syncMode === 'sync') {
        toast(`同步完成：新增 ${d.new}、更新 ${d.updated}、不變 ${d.unchanged}`, 'success');
        this.closeSyncModal();
        await this.load();
        return;
      }
      result.innerHTML = this.renderPreview(d);
      result.style.display = '';
      footer.style.display = '';
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      status.style.display = 'none';
      event.target.value = '';
    }
  },

  renderPreview(d) {
    const errs = (d.parse_errors || []).slice(0, 5).map(e => `<li>${e}</li>`).join('');
    const newRows = (d.new_sample || []).slice(0, 8).map(r =>
      `<tr><td class="td-mono">${r.quotation_no}</td><td>${r.site_name || '—'}</td><td>${r.awarded === '中' ? '中' : '—'}</td></tr>`
    ).join('');
    const updRows = (d.updated_sample || []).slice(0, 8).map(r =>
      `<tr><td class="td-mono">${r.quotation_no}</td><td>${r.changes?.length || 0} 欄變更</td><td>${r.site_name || '—'}</td></tr>`
    ).join('');
    return `
      <div class="master-preview-summary">
        <span class="badge badge-info">讀取 ${d.rows_read} 行</span>
        <span class="badge badge-success">新增 ${d.new_count}</span>
        <span class="badge badge-warning">更新 ${d.updated_count}</span>
        <span class="badge badge-muted">不變 ${d.unchanged_count}</span>
      </div>
      ${errs ? `<div class="form-hint" style="margin-top:8px;color:var(--warning)"><ul>${errs}</ul></div>` : ''}
      ${newRows ? `<div class="section-title" style="margin-top:12px">新增範例</div>
        <table class="master-preview-table"><thead><tr><th>報價編號</th><th>屋苑</th><th>中標</th></tr></thead><tbody>${newRows}</tbody></table>` : ''}
      ${updRows ? `<div class="section-title" style="margin-top:12px">更新範例</div>
        <table class="master-preview-table"><thead><tr><th>報價編號</th><th>變更</th><th>屋苑</th></tr></thead><tbody>${updRows}</tbody></table>` : ''}`;
  },

  async confirmSync() {
    if (!this.pendingFile) {
      toast('請先選擇檔案並預覽', 'warning');
      return;
    }
    this.syncMode = 'sync';
    const input = document.getElementById('masterFileInput');
    const dt = new DataTransfer();
    dt.items.add(this.pendingFile);
    input.files = dt.files;
    await this.onFileSelected({ target: input });
  },

  _autoLinkYearParam() {
    const year = this._getEffectiveYear();
    return year ? Number(year) : null;
  },

  async openAutoLink() {
    document.getElementById('masterAutoLinkModal').classList.add('open');
    document.getElementById('masterAutoLinkLoading').style.display = '';
    document.getElementById('masterAutoLinkResult').style.display = 'none';
    document.getElementById('masterAutoLinkFooter').style.display = 'none';
    this._autoLinkPreview = null;
    try {
      const year = this._autoLinkYearParam();
      const params = year ? `?year=${year}` : '';
      const data = await api('GET', `/master/auto-link/preview${params}`);
      this._autoLinkPreview = data;
      this._renderAutoLinkPreview(data);
    } catch (e) {
      document.getElementById('masterAutoLinkLoading').textContent =
        `無法載入預覽：${e?.message || '未知錯誤'}`;
    }
  },

  _renderAutoLinkPreview(data) {
    document.getElementById('masterAutoLinkLoading').style.display = 'none';
    document.getElementById('masterAutoLinkResult').style.display = '';
    document.getElementById('masterAutoLinkFooter').style.display = '';
    document.getElementById('masterAutoLinkScanned').textContent = data.scanned ?? '—';
    document.getElementById('masterAutoLinkMatched').textContent = data.matched_count ?? '—';
    document.getElementById('masterAutoLinkSkipped').textContent = data.skipped_count ?? '—';
    const scopeEl = document.getElementById('masterAutoLinkScope');
    scopeEl.textContent = data.source_year
      ? `範圍：${data.source_year} 年未配對報價／標書`
      : '範圍：全部年份未配對報價／標書';
    const rows = (data.matched && data.matched.length)
      ? data.matched
      : (data.matched_sample || []);
    const tableEl = document.getElementById('masterAutoLinkTable');
    if (!rows.length) {
      tableEl.innerHTML = '<p class="form-hint" style="padding:12px">找不到可自動配對的項目。</p>';
    } else {
      this._initAutoLinkSelection(rows);
      tableEl.innerHTML = `<div class="form-hint" style="margin-bottom:8px">可配對 ${data.matched_count ?? rows.length} 筆（預覽，尚未寫入）· 取消勾選則<strong>不會</strong>寫入該筆</div>
      <div class="table-wrap" style="max-height:320px;overflow:auto"><table class="master-preview-table"><thead><tr>
        <th style="width:36px"><input type="checkbox" checked title="全選／全不選" onchange="MasterList.toggleAutoLinkAll(this.checked)"></th>
        <th>報價編號</th><th>屋苑</th><th>配對項目</th><th>比對方式</th>
      </tr></thead><tbody>${rows.map(r => `<tr>
        <td><input type="checkbox" class="master-auto-link-chk" checked data-qno="${escHtml(r.quotation_no)}"
          onchange="MasterList.onAutoLinkChkChange(this)"></td>
        <td>${escHtml(r.quotation_no)}</td>
        <td>${escHtml(r.site_name || '—')}</td>
        <td>${escHtml(r.project_code || '—')} — ${escHtml(r.project_name || '—')}</td>
        <td>${escHtml(r.reason_label || r.reason || '—')}</td>
      </tr>`).join('')}</tbody></table></div>`;
    }
    const skipHint = document.getElementById('masterAutoLinkSkippedHint');
    const skipTable = document.getElementById('masterAutoLinkSkippedTable');
    const skipped = (data.skipped && data.skipped.length)
      ? data.skipped
      : (data.skipped_sample || []);
    if (data.skipped_count > 0) {
      skipHint.style.display = '';
      skipHint.textContent = `略過 ${data.skipped_count} 筆（見下表）`;
      if (skipTable && skipped.length) {
        skipTable.style.display = '';
        skipTable.innerHTML = `<div class="section-title" style="margin-top:12px;font-size:13px">略過明細</div>
          <div class="table-wrap" style="max-height:200px;overflow:auto"><table class="master-preview-table"><thead><tr>
            <th>報價編號</th><th>屋苑</th><th>原因</th>
          </tr></thead><tbody>${skipped.map(s => `<tr>
            <td>${escHtml(s.quotation_no)}</td>
            <td>${escHtml(s.site_name || '—')}</td>
            <td>${escHtml(s.reason_label || s.reason || '—')}</td>
          </tr>`).join('')}</tbody></table></div>`;
      } else if (skipTable) skipTable.style.display = 'none';
    } else {
      skipHint.style.display = 'none';
      if (skipTable) {
        skipTable.style.display = 'none';
        skipTable.innerHTML = '';
      }
    }
    const exportBtn = document.getElementById('masterAutoLinkExportBtn');
    if (exportBtn) exportBtn.disabled = !(rows.length || skipped.length);
    this._syncAutoLinkWriteBtn();
  },

  _initAutoLinkSelection(rows) {
    this._autoLinkSelected = new Set((rows || []).map((r) => r.quotation_no));
  },

  onAutoLinkChkChange(el) {
    const qno = el?.dataset?.qno;
    if (!qno || !this._autoLinkSelected) return;
    if (el.checked) this._autoLinkSelected.add(qno);
    else this._autoLinkSelected.delete(qno);
    this._syncAutoLinkWriteBtn();
  },

  toggleAutoLinkAll(checked) {
    const data = this._autoLinkPreview;
    if (!data) return;
    const rows = (data.matched && data.matched.length)
      ? data.matched
      : (data.matched_sample || []);
    this._autoLinkSelected = checked
      ? new Set(rows.map((r) => r.quotation_no))
      : new Set();
    document.querySelectorAll('.master-auto-link-chk').forEach((el) => {
      el.checked = checked;
    });
    this._syncAutoLinkWriteBtn();
  },

  _autoLinkSelectedCount() {
    return this._autoLinkSelected ? this._autoLinkSelected.size : 0;
  },

  _syncAutoLinkWriteBtn() {
    const data = this._autoLinkPreview;
    const total = data?.matched_count ?? 0;
    const n = this._autoLinkSelectedCount();
    const btn = document.getElementById('masterAutoLinkConfirmBtn');
    if (!btn) return;
    if (total <= 0) {
      btn.disabled = true;
      btn.textContent = '無可配對項目';
      return;
    }
    btn.disabled = n <= 0;
    btn.textContent = n > 0 ? `寫入資料庫（${n} 筆）` : '請勾選要寫入的列';
  },

  exportAutoLinkPreview() {
    const data = this._autoLinkPreview;
    if (!data) {
      toast('請先開啟預覽', 'info');
      return;
    }
    const esc = (v) => {
      const s = String(v ?? '').replace(/"/g, '""');
      return /[",\n]/.test(s) ? `"${s}"` : s;
    };
    const lines = [['類型', '報價編號', '屋苑', '項目', '項目名稱', '比對方式'].join(',')];
    (data.matched || []).forEach((r) => {
      lines.push(['可配對', r.quotation_no, r.site_name, r.project_code, r.project_name,
        r.reason_label || r.reason].map(esc).join(','));
    });
    (data.skipped || []).forEach((r) => {
      lines.push(['略過', r.quotation_no, r.site_name, r.hint_project || '',
        '', r.reason_label || r.reason].map(esc).join(','));
    });
    if (lines.length < 2) {
      toast('沒有可匯出的預覽列', 'info');
      return;
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `master-auto-link-preview-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  },

  closeAutoLinkModal() {
    document.getElementById('masterAutoLinkModal').classList.remove('open');
    this._autoLinkPreview = null;
    this._autoLinkSelected = null;
  },

  _autoLinkExcludeList() {
    const preview = this._autoLinkPreview;
    if (!preview) return [];
    const rows = (preview.matched && preview.matched.length)
      ? preview.matched
      : (preview.matched_sample || []);
    const sel = this._autoLinkSelected || new Set();
    return rows.map((r) => r.quotation_no).filter((q) => q && !sel.has(q));
  },

  async confirmAutoLink() {
    const preview = this._autoLinkPreview;
    const writeN = this._autoLinkSelectedCount();
    if (!preview?.matched_count || writeN <= 0) {
      toast('沒有可配對的項目', 'warning');
      return;
    }
    const exclude = this._autoLinkExcludeList();
    const exMsg = exclude.length
      ? `（略過未勾選 ${exclude.length} 筆：${exclude.slice(0, 4).join('、')}${exclude.length > 4 ? '…' : ''}）`
      : '';
    if (!confirm(`確定將 ${writeN} 筆 Master List 寫入配對？${exMsg}`)) return;
    const btn = document.getElementById('masterAutoLinkConfirmBtn');
    btn.disabled = true;
    btn.textContent = '配對中…';
    try {
      const year = this._autoLinkYearParam();
      const result = await api('POST', '/master/auto-link', {
        year,
        exclude_quotation_nos: exclude,
      });
      toast(`已配對 ${result.linked || 0} 筆`, 'success');
      this.closeAutoLinkModal();
      await this.load();
      if (typeof App !== 'undefined' && App.loadProjects) await App.loadProjects();
    } catch (e) {
      toast(e?.message || '配對失敗', 'error');
      btn.disabled = false;
      this._syncAutoLinkWriteBtn();
    }
  },

  async openLink(rowId) {
    const row = await this._fetchRow(rowId);
    if (!row) return;
    document.getElementById('masterLinkRowId').value = rowId;
    document.getElementById('masterLinkQuotationNo').value = row.quotation_no;
    document.getElementById('masterLinkQuotationDisplay').value = row.quotation_no;
    const sel = document.getElementById('masterLinkProjectSelect');
    sel.innerHTML = '<option value="">— 選擇項目 —</option>';
    (App.projects || []).forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.project_code} — ${projectNameOneLine(p, 36)}`;
      sel.appendChild(opt);
    });
    try {
      const suggest = await api('GET', `/master/item/suggest?quotation_no=${encodeURIComponent(row.quotation_no)}`, null, { silent: true });
      if (suggest?.id) {
        sel.value = String(suggest.id);
      }
    } catch { /* ignore */ }
    document.getElementById('masterLinkModal').classList.add('open');
  },

  closeLinkModal() {
    document.getElementById('masterLinkModal').classList.remove('open');
  },

  async saveLink() {
    const rowId = document.getElementById('masterLinkRowId').value;
    const projectId = document.getElementById('masterLinkProjectSelect').value;
    if (!projectId) {
      toast('請選擇工程項目', 'warning');
      return;
    }
    await api('POST', this._itemPath(rowId, '/link'), {
      project_id: Number(projectId),
    });
    toast('已配對項目（同一 N23／MP 項目可配多筆報價）', 'success');
    this.closeLinkModal();
    await this.load();
    if (typeof App !== 'undefined' && App.loadProjects) await App.loadProjects();
  },

  async unlink(rowId) {
    const row = await this._fetchRow(rowId);
    if (!row) return;
    if (!confirm(`解除 ${row.quotation_no} 的項目配對？`)) return;
    await api('POST', this._itemPath(rowId, '/unlink'), {});
    toast('已解除配對', 'success');
    await this.load();
  },

  _isAddMode() {
    return !document.getElementById('masterEditRowId')?.value;
  },

  _personCodeFromName(name) {
    const staff = StaffRoster.findByName(name);
    if (staff?.code) return String(staff.code).trim().toLowerCase();
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toLowerCase();
    }
    if (parts.length === 1 && parts[0].length >= 2) {
      return parts[0].slice(0, 2).toLowerCase();
    }
    return '';
  },

  _quotNoHintText(docType, year, personCode, seq) {
    const yy = String((year || new Date().getFullYear()) % 100).padStart(2, '0');
    if (docType === '合約') return '合約請手動輸入完整編號';
    const letter = docType === '標書' ? 'T' : 'Q';
    const suffix = personCode || '負責人縮寫';
    const seqN = seq != null && Number.isFinite(Number(seq)) ? Number(seq) : null;
    const seqLabel = seqN != null && seqN >= 1000 ? '4 位序號' : '3 位序號';
    const seqSample = seqN != null ? _fmtSeqSample(seqN) : 'XXX';
    const example = seqN != null && personCode
      ? `MS/${letter}${seqSample}/${yy}/${personCode}`
      : `MS/${letter}${seqSample}/${yy}/${suffix}`;
    return `${example} · ${seqLabel}（同類型＋年份自動遞增；手改後可按 ↻ 自動編號）`;

    function _fmtSeqSample(n) {
      return n >= 1000 ? String(n) : String(n).padStart(3, '0');
    }
  },

  _syncQuotNoUi(mode) {
    const quotEl = document.getElementById('masterEditQuotDisplay');
    const refreshBtn = document.getElementById('masterEditQuotRefreshBtn');
    const hint = document.getElementById('masterEditQuotHint');
    if (!quotEl) return;
    const isAdd = mode === 'add';
    quotEl.readOnly = !isAdd;
    if (refreshBtn) refreshBtn.hidden = !isAdd;
    if (!isAdd && hint) hint.textContent = '';
  },

  onQuotNoInput() {
    if (this._isAddMode()) this._quotNoManual = true;
  },

  onEditDateChange() {
    this.refreshQuotNoSuggest();
  },

  onEditPersonChange() {
    this.refreshQuotNoSuggest();
  },

  onEditPersonInput() {
    clearTimeout(this._personSuggestTimer);
    this._personSuggestTimer = setTimeout(() => this.refreshQuotNoSuggest(), 280);
  },

  async refreshQuotNoSuggest(force = false) {
    if (!this._isAddMode()) return;
    if (this._quotNoManual && !force) return;

    const docType = document.getElementById('masterEditDocType')?.value || '報價';
    const date = document.getElementById('masterEditDate')?.value;
    const year = date ? parseInt(date.slice(0, 4), 10) : new Date().getFullYear();
    const person = document.getElementById('masterEditPersonName')?.value?.trim() || '';
    const personCode = this._personCodeFromName(person);
    const hint = document.getElementById('masterEditQuotHint');
    const quotEl = document.getElementById('masterEditQuotDisplay');

    if (docType === '合約') {
      if (hint) hint.textContent = this._quotNoHintText(docType, year, personCode);
      return;
    }

    const params = new URLSearchParams({ doc_type: docType, year: String(year) });
    if (personCode) params.set('person_code', personCode);

    try {
      const data = await api('GET', `/master/quotations/next-no?${params}`);
      if (data?.quotation_no && quotEl) {
        quotEl.value = data.quotation_no;
        if (hint) {
          hint.textContent = this._quotNoHintText(
            docType, year, data.person_code || personCode, data.seq
          );
        }
      }
    } catch (e) {
      if (hint) hint.textContent = this._quotNoHintText(docType, year, personCode);
    }
    if (force) this._quotNoManual = false;
  },

  async ensureFieldSuggestions(force = false) {
    if (!force && this._fieldSuggestions) return this._fieldSuggestions;
    try {
      this._fieldSuggestions = await api('GET', '/master/field-suggestions', null, { silent: true });
    } catch {
      this._fieldSuggestions = { site_names: [], client_names: [] };
    }
    return this._fieldSuggestions;
  },

  _fillFieldDatalist(listId, items) {
    const dl = document.getElementById(listId);
    if (!dl) return;
    dl.innerHTML = (items || []).map((row) => {
      const val = (row?.val || row?.value || '').trim();
      if (!val) return '';
      const display = row?.cnt != null ? `${val} (${row.cnt})` : val;
      // 只用 value 一行顯示；Chrome 若 value≠label 會重複兩行
      return `<option value="${escHtml(display)}"></option>`;
    }).join('');
  },

  _normalizeFieldPick(raw) {
    return (raw || '').trim().replace(/\s\(\d+\)$/, '').trim();
  },

  _normalizeSiteInput() {
    const el = document.getElementById('masterEditSite');
    if (!el) return;
    const cleaned = this._normalizeFieldPick(el.value);
    if (cleaned !== el.value) el.value = cleaned;
  },

  _normalizeClientInput() {
    const el = document.getElementById('masterEditClient');
    if (!el) return;
    const cleaned = this._normalizeFieldPick(el.value);
    if (cleaned !== el.value) el.value = cleaned;
  },

  _normalizeSubconType(val) {
    const v = (val || '').trim();
    if (v === '外判' || v === '是') return '外判';
    return '-';
  },

  async bindFieldSuggestions(force = false) {
    const data = await this.ensureFieldSuggestions(force);
    this._fillFieldDatalist('masterSiteSuggestions', data.site_names);
    this._fillFieldDatalist('masterClientSuggestions', data.client_names);
  },

  _escRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  },

  _stripSiteDescPrefix(desc, site) {
    const d = (desc || '').trim();
    const s = (site || '').trim();
    if (!s || !d) return d;
    const re = new RegExp(`^${this._escRe(s)}\\s*-\\s*`, 'u');
    return d.replace(re, '').trimStart();
  },

  /** 內容欄：依 Excel 慣例加上「屋苑/地點 - 」前綴 */
  _syncDescSitePrefix(force = false) {
    const site = (document.getElementById('masterEditSite')?.value || '').trim();
    const descEl = document.getElementById('masterEditDesc');
    if (!descEl) return;
    const prevSite = this._lastDescSite || '';
    if (!force && site === prevSite) return;

    let body = descEl.value;
    if (prevSite) {
      body = this._stripSiteDescPrefix(body, prevSite);
    } else if (site && body.includes(' - ')) {
      body = body.slice(body.indexOf(' - ') + 3).trimStart();
    } else if (site) {
      body = this._stripSiteDescPrefix(body, site);
    }

    if (!site) {
      descEl.value = body;
    } else {
      descEl.value = body ? `${site} - ${body}` : `${site} - `;
    }
    this._lastDescSite = site;
  },

  onEditSiteChange() {
    this._normalizeSiteInput();
    this._syncDescSitePrefix(true);
  },

  onEditClientChange() {
    this._normalizeClientInput();
  },

  async openAdd() {
    await StaffRoster.load(true);
    await this.bindFieldSuggestions();
    const dl = document.getElementById('masterPersonSuggestions');
    if (dl) {
      dl.innerHTML = StaffRoster.list
        .filter(s => s.is_active)
        .map(s => {
          const name = (s.name_en || s.name_zh || '').trim();
          if (!name) return '';
          const code = (s.code || '').trim();
          const label = code ? `${name} (${code})` : name;
          return `<option value="${name.replace(/"/g, '&quot;')}">${label.replace(/</g, '&lt;')}</option>`;
        })
        .join('');
    }
    document.getElementById('masterEditModalTitle').textContent = '新增報價／標書';
    document.getElementById('masterEditRowId').value = '';
    document.getElementById('masterEditQuotationNo').value = '';
    this._quotNoManual = false;
    this._syncQuotNoUi('add');
    const quotEl = document.getElementById('masterEditQuotDisplay');
    quotEl.value = '';
    quotEl.placeholder = '先選類型與負責人，將自動建議編號';
    document.getElementById('masterEditDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('masterEditDocType').value = '報價';
    document.getElementById('masterEditAwarded').value = '';
    document.getElementById('masterEditPersonName').value = '';
    this._lastDescSite = '';
    document.getElementById('masterEditSite').value = '';
    MasterTradeCats.clearTradeFields();
    await MasterTradeCats.ensureLoaded();
    document.getElementById('masterEditClient').value = '';
    document.getElementById('masterEditDesc').value = '';
    document.getElementById('masterEditQuoted').value = '';
    document.getElementById('masterEditAwardedAmt').value = '';
    document.getElementById('masterEditMargin').value = '';
    document.getElementById('masterEditSubconType').value = '-';
    document.getElementById('masterEditSubconCo').value = '';
    document.getElementById('masterEditSubconCo').readOnly = false;
    document.getElementById('masterEditSubconAmt').value = '';
    document.getElementById('masterEditSubconAmt').readOnly = false;
    document.getElementById('masterEditContractDays').value = '';
    document.getElementById('masterEditStartDate').value = '';
    document.getElementById('masterEditCompletionDate').value = '';
    document.getElementById('masterEditBidSignoff').checked = false;
    document.getElementById('masterEditPartnerForm').checked = false;
    document.getElementById('masterEditContractSignoff').checked = false;
    const hint = document.getElementById('masterEditSubconHint');
    if (hint) hint.style.display = 'none';
    const panel = document.getElementById('masterFinancePanel');
    if (panel) panel.style.display = 'none';
    this._bindChecklistVisibility();
    this.recalcProfit();
    await this.refreshQuotNoSuggest(true);
    document.getElementById('masterEditModal').classList.add('open');
    AmountInput.init(document.getElementById('masterEditModal'));
  },

  async addToSignoff(rowId) {
    if (typeof Auth !== 'undefined' && Auth.authRequired && Auth.user && !Auth.canSeeArea('eng')) {
      toast('沒有工程會簽權限', 'warning');
      return;
    }
    if (typeof EngIntake === 'undefined') {
      toast('會簽模組未載入', 'error');
      return;
    }
    try {
      const loadSeq = showContentLoading('加入會簽清單…');
      try {
        await EngIntake.addFromMaster(rowId, { navigate: true });
      } finally {
        hideContentLoading(loadSeq);
      }
    } catch (e) {
      toast(e.message || '加入失敗', 'error');
    }
  },

  async openEdit(rowId) {
    const row = await this._fetchRow(rowId);
    if (!row) return;
    const qno = row.quotation_no;
    await StaffRoster.load(true);
    await this.bindFieldSuggestions();
    const dl = document.getElementById('masterPersonSuggestions');
    if (dl) {
      dl.innerHTML = StaffRoster.list
        .filter(s => s.is_active)
        .map(s => {
          const name = (s.name_en || s.name_zh || '').trim();
          if (!name) return '';
          const code = (s.code || '').trim();
          const label = code ? `${name} (${code})` : name;
          return `<option value="${name.replace(/"/g, '&quot;')}">${label.replace(/</g, '&lt;')}</option>`;
        })
        .join('');
    }
    document.getElementById('masterEditModalTitle').textContent = '編輯報價／標書';
    this._syncQuotNoUi('edit');
    document.getElementById('masterEditPersonName').value = row.person_in_charge || '';
    document.getElementById('masterEditRowId').value = rowId;
    document.getElementById('masterEditQuotationNo').value = qno;
    const quotEl = document.getElementById('masterEditQuotDisplay');
    quotEl.value = qno;
    quotEl.placeholder = '';
    document.getElementById('masterEditDate').value = row.quote_date || '';
    document.getElementById('masterEditDocType').value = row.doc_type || '報價';
    document.getElementById('masterEditAwarded').value = row.awarded || '';
    document.getElementById('masterEditSite').value = row.site_name || '';
    this._lastDescSite = (row.site_name || '').trim();
    await MasterTradeCats.setTradeFieldsFromRow(row);
    document.getElementById('masterEditClient').value = row.client_name || '';
    document.getElementById('masterEditDesc').value = row.description || '';
    if (this._lastDescSite && !(row.description || '').trim()) {
      this._syncDescSitePrefix(true);
    }
    document.getElementById('masterEditQuoted').value = row.quoted_amount ?? '';
    document.getElementById('masterEditAwardedAmt').value = row.awarded_amount ?? '';
    document.getElementById('masterEditMargin').value = row.margin_pct ?? '';
    document.getElementById('masterEditSubconType').value = this._normalizeSubconType(row.subcon_type);
    document.getElementById('masterEditSubconCo').value = row.subcon_company || '';
    document.getElementById('masterEditSubconCo').readOnly = false;
    document.getElementById('masterEditSubconAmt').value = row.subcon_amount ?? '';
    document.getElementById('masterEditSubconAmt').readOnly = false;
    document.getElementById('masterEditContractDays').value = row.contract_days ?? '';
    document.getElementById('masterEditStartDate').value = row.start_date || '';
    document.getElementById('masterEditCompletionDate').value = row.completion_date || '';
    const cl = this._parseChecklist(row.checklist_json);
    document.getElementById('masterEditBidSignoff').checked = this._isChecklistDone(cl.bid_signoff);
    document.getElementById('masterEditPartnerForm').checked = this._isChecklistDone(cl.partner_form);
    document.getElementById('masterEditContractSignoff').checked = this._isChecklistDone(cl.contract_signoff);
    this._bindChecklistVisibility();
    const hint = document.getElementById('masterEditSubconHint');
    if (hint) hint.style.display = 'none';
    await this.loadFinancePanel(rowId);
    this.recalcProfit();
    document.getElementById('masterEditModal').classList.add('open');
    AmountInput.init(document.getElementById('masterEditModal'));
  },

  _parseChecklist(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw) || {}; } catch { return {}; }
  },

  _isChecklistDone(val) {
    if (!val) return false;
    const s = String(val).trim();
    return s === '已填妥' || s === '✓' || s.toLowerCase() === 'y' || s === '1';
  },

  onEditDocTypeChange() {
    this._bindChecklistVisibility();
    if (this._isAddMode()) {
      this._quotNoManual = false;
      this.refreshQuotNoSuggest(true);
    }
  },

  _bindChecklistVisibility() {
    const docType = document.getElementById('masterEditDocType')?.value;
    const row = document.getElementById('masterEditBidSignoffRow');
    if (row) row.style.display = docType === '標書' ? '' : 'none';
  },

  _buildChecklistPayload() {
    const cl = {};
    const mark = (key, id) => {
      const el = document.getElementById(id);
      if (el?.checked) cl[key] = '已填妥';
    };
    if (document.getElementById('masterEditDocType')?.value === '標書') {
      mark('bid_signoff', 'masterEditBidSignoff');
    }
    mark('partner_form', 'masterEditPartnerForm');
    mark('contract_signoff', 'masterEditContractSignoff');
    return Object.keys(cl).length ? cl : null;
  },

  /** 依 Master List 公式自動計算利潤$ / 利潤% */
  recalcProfit() {
    const profitEl = document.getElementById('masterEditProfitAmt');
    const pctEl = document.getElementById('masterEditProfitPct');
    if (!profitEl || !pctEl) return;

    const num = (id) => {
      const v = document.getElementById(id)?.value;
      if (v === '' || v == null) return null;
      const n = parseAmt(v);
      return Number.isFinite(n) ? n : null;
    };

    const awarded = num('masterEditAwardedAmt');
    const quoted = num('masterEditQuoted');
    const subcon = num('masterEditSubconAmt');

    if (awarded == null || subcon == null) {
      profitEl.value = '';
      pctEl.value = '';
      return;
    }

    const profit = Math.round((awarded - subcon) * 100) / 100;
    profitEl.value = fmtInputNum(profit);
    if (quoted != null && quoted !== 0) {
      pctEl.value = Math.round((profit / quoted) * 10000) / 100;
    } else {
      pctEl.value = '';
    }
  },

  async loadFinancePanel(rowId) {
    const panel = document.getElementById('masterFinancePanel');
    panel.style.display = 'none';
    let fin;
    try {
      fin = await api('GET', this._itemPath(rowId, '/finance'), null, { silent: true });
    } catch {
      return;
    }
    if (!fin || (!fin.stats?.ip_count && !fin.stats?.qs_subcon_count && !fin.stats?.subcon_payment_count && !fin.stats?.cheque_count && !fin.summary)) {
      panel.style.display = '';
      document.getElementById('masterFinanceSummary').textContent =
        '尚無財務明細。請在 Master List 重新「同步」對應年份 Excel（含 Admin 糧期／分判／支票欄）。';
      ['masterFinanceTabIp', 'masterFinanceTabRecon', 'masterFinanceTabQs', 'masterFinanceTabSub', 'masterFinanceTabChq'].forEach(id => {
        document.getElementById(id).innerHTML =
          '<p class="form-hint" style="padding:12px">尚無明細 — 請重新同步 Master List</p>';
      });
      this.switchFinanceTab('ip');
      return;
    }
    panel.style.display = '';
    const st = fin.stats || {};
    const companies = (st.subcon_companies || []).join('、') || '—';
    const qsPart = st.qs_subcon_count
      ? `${st.qs_subcon_count} 家主分判 QS（合計 ${fmt(st.qs_subcon_total || 0)}）· `
      : '';
    document.getElementById('masterFinanceSummary').textContent =
      `${st.ip_count || 0} 期糧 · ${qsPart}${st.subcon_payment_count || 0} 筆分判付款 · ${st.subcon_company_count || 0} 個分判商（${companies}）· ${st.cheque_count || 0} 筆支票`;
    this._renderFinanceTable('masterFinanceTabIp', [
      ['#', '糧期', '出發票日期', '發票編號', '發票/糧期金額', '收票日期'],
      ...(fin.client_invoices || []).map(r => [
        r.line_seq,
        r.ip_no || '—',
        this._finDate(r.invoice_date, r.invoice_date_display),
        r.invoice_no || '—',
        r.amount_display || (r.invoice_amount != null ? fmt(r.invoice_amount) : '—'),
        this._finDate(r.receipt_date, r.receipt_date_display),
      ]),
    ]);
    this._renderFinanceTable('masterFinanceTabQs', [
      ['#', '主要分判商', '分判金額'],
      ...(fin.qs_subcon_lines || []).map(r => [
        r.line_seq,
        r.subcon_company || '—',
        r.amount_display || (r.subcon_amount != null ? fmt(r.subcon_amount) : '—'),
      ]),
    ]);
    this._renderFinanceTable('masterFinanceTabSub', [
      ['#', '分判商', '分判金額', '上憑單日期', '主分判'],
      ...(fin.subcon_payments || []).map(r => [
        r.line_seq,
        r.subcon_company || '—',
        r.amount_display || (r.subcon_amount != null ? fmt(r.subcon_amount) : '—'),
        this._finDate(r.voucher_date, r.voucher_display),
        r.is_main_subcon ? '✓' : '—',
      ]),
    ]);
    this._renderFinanceTable('masterFinanceTabChq', [
      ['#', '支票號碼', '銀行', '日期'],
      ...(fin.cheques || []).map(r => [
        r.line_seq,
        r.cheque_no || '—',
        r.bank || '—',
        this._finDate(r.cheque_date, r.cheque_date_display),
      ]),
    ]);
    this.switchFinanceTab('ip');
    this._applyQsSubconToForm(fin);
    await this.loadIpReconcile(rowId);
  },

  async loadIpReconcile(rowId) {
    const el = document.getElementById('masterFinanceTabRecon');
    if (!el) return;
    try {
      const data = await api('GET', this._itemPath(rowId, '/ip-reconcile'), null, { silent: true });
      IpReconcile.render(el, data);
    } catch (e) {
      const hint = (e?.message || '').includes('404')
        ? '後端尚未更新糧期核對 API，請重啟 python app.py 後 Ctrl+F5 刷新。'
        : '無法載入糧期核對（請確認 Master List 已配對項目）。';
      el.innerHTML = `<p class="form-hint" style="padding:12px">${escHtml(hint)}</p>`;
    }
  },

  _applyQsSubconToForm(fin) {
    const qs = fin?.qs_subcon_lines || [];
    const coEl = document.getElementById('masterEditSubconCo');
    const amtEl = document.getElementById('masterEditSubconAmt');
    const hint = document.getElementById('masterEditSubconHint');
    if (!coEl || !amtEl || !qs.length) return;
    coEl.readOnly = true;
    amtEl.readOnly = true;
    coEl.value = qs.map(r => r.subcon_company).filter(Boolean).join('\n');
    const total = fin.stats?.qs_subcon_total;
    amtEl.value = total != null ? total : (qs[0].subcon_amount ?? '');
    if (hint) hint.style.display = qs.length > 1 ? '' : 'none';
    this.recalcProfit();
  },

  _renderFinanceTable(elId, rows) {
    const el = document.getElementById(elId);
    if (!rows.length || rows.length === 1) {
      el.innerHTML = '<p class="form-hint" style="padding:12px">尚無明細（請重新同步 Master List）</p>';
      return;
    }
    const [head, ...body] = rows;
    el.innerHTML = `<div class="table-wrap" style="max-height:220px;overflow:auto"><table class="master-preview-table"><thead><tr>${
      head.map(h => `<th>${h}</th>`).join('')
    }</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  },

  switchFinanceTab(tab) {
    document.querySelectorAll('.master-fin-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    document.getElementById('masterFinanceTabIp').style.display = tab === 'ip' ? '' : 'none';
    document.getElementById('masterFinanceTabRecon').style.display = tab === 'recon' ? '' : 'none';
    document.getElementById('masterFinanceTabQs').style.display = tab === 'qs' ? '' : 'none';
    document.getElementById('masterFinanceTabSub').style.display = tab === 'sub' ? '' : 'none';
    document.getElementById('masterFinanceTabChq').style.display = tab === 'chq' ? '' : 'none';
    if (tab === 'recon') {
      const rowId = document.getElementById('masterEditRowId')?.value;
      const el = document.getElementById('masterFinanceTabRecon');
      if (rowId && el && !el.querySelector('.ip-reconcile-table')) {
        this.loadIpReconcile(rowId);
      }
    }
  },

  /** 財務日期：優先 Excel 格式 dd/m/yyyy，否則 ISO */
  _finDate(iso, fallback) {
    if (fallback && /\d{1,2}\/\d{1,2}\/\d{2,4}/.test(String(fallback))) {
      const m = String(fallback).match(/(\d{1,2}\/\d{1,2}\/\d{2,4})\s*$/);
      if (m) return m[1];
    }
    return fmtDate(iso);
  },

  closeEditModal() {
    document.getElementById('masterEditModal').classList.remove('open');
  },

  async saveEdit() {
    const rowId = document.getElementById('masterEditRowId').value;
    const num = (id) => {
      const v = document.getElementById(id).value;
      return parseAmtOrNull(v);
    };
    const intOrNull = (id) => {
      const v = document.getElementById(id).value;
      if (v === '') return null;
      const n = parseInt(v, 10);
      return Number.isFinite(n) ? n : null;
    };
    this._normalizeSiteInput();
    this._normalizeClientInput();
    const body = {
      quote_date: document.getElementById('masterEditDate').value || null,
      doc_type: document.getElementById('masterEditDocType').value,
      awarded: document.getElementById('masterEditAwarded').value || null,
      person_in_charge: document.getElementById('masterEditPersonName').value.trim() || null,
      site_name: this._normalizeFieldPick(document.getElementById('masterEditSite').value) || null,
      ...MasterTradeCats.readTradeFields(),
      client_name: this._normalizeFieldPick(document.getElementById('masterEditClient').value) || null,
      description: document.getElementById('masterEditDesc').value.trim() || null,
      quoted_amount: num('masterEditQuoted'),
      awarded_amount: num('masterEditAwardedAmt'),
      margin_pct: num('masterEditMargin'),
      contract_days: intOrNull('masterEditContractDays'),
      start_date: document.getElementById('masterEditStartDate').value || null,
      completion_date: document.getElementById('masterEditCompletionDate').value || null,
      checklist_json: this._buildChecklistPayload(),
      subcon_type: this._normalizeSubconType(document.getElementById('masterEditSubconType').value),
      subcon_company: document.getElementById('masterEditSubconCo').value.trim() || null,
      subcon_amount: num('masterEditSubconAmt'),
      profit_amount: num('masterEditProfitAmt'),
      profit_pct: num('masterEditProfitPct'),
    };
    if (!rowId) {
      const qno = document.getElementById('masterEditQuotDisplay').value.trim();
      if (!qno) {
        toast('請填寫報價編號', 'warning');
        return;
      }
      body.quotation_no = qno;
      await api('POST', '/master/item', body);
      toast('Master List 已新增', 'success');
    } else {
      await api('PUT', this._itemPath(rowId), body);
      toast('Master List 已更新', 'success');
    }
    this._fieldSuggestions = null;
    this.closeEditModal();
    await this.load();
    if (typeof StaffRoster !== 'undefined' && StaffRoster._quotPerson
        && document.getElementById('staffQuotModal')?.classList.contains('open')) {
      await StaffRoster.loadQuotations();
      await StaffRoster.refresh();
    }
  },
};

ColPicker.attach(MasterList, {
  columnsKey: 'SORT_COLUMNS',
  storageKey: 'qs_master_visible_cols',
  tableSelector: '#page-master-list .table-wrap table',
  wrapId: 'masterColPickerWrap',
  panelId: 'masterColPickerPanel',
  hostName: 'MasterList',
});

function fmtDateTime(s) {
  if (!s) return '—';
  return s.replace('T', ' ').slice(0, 16);
}

/** 項目負責人（Master List 全名） */
function fmtMasterPerson(r) {
  const name = (r.person_in_charge || '').trim();
  return name || '—';
}
