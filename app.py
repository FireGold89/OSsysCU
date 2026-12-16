"""
app.py — QS管理系統 Flask API主程式
啟動: python app.py
訪問: http://localhost:5000
"""
import os
import json
import time
import re
from io import BytesIO
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, send_from_directory, send_file, session, redirect, make_response
from flask_cors import CORS
from werkzeug.utils import secure_filename

from config import BASE_DIR, FRONTEND_DIR, UPLOAD_DIR
from upload_naming import (
    GENERATED_EXPORTS,
    UPLOAD_CATEGORIES,
    to_upload_relpath,
    upload_rel_path,
    upload_slug,
    upload_storage_summary,
)
import auth
import access_control
import database as db
import portfolio
import portfolio_importer
import audit_events
from ocr_processor import process_pdf

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path='')
app.config['SECRET_KEY'] = auth.secret_key()
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=auth.session_lifetime_days())
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
_secure = os.environ.get('SESSION_COOKIE_SECURE', '').strip().lower()
if _secure in ('0', 'false', 'no'):
    app.config['SESSION_COOKIE_SECURE'] = False
elif _secure in ('1', 'true', 'yes'):
    app.config['SESSION_COOKIE_SECURE'] = True
elif os.path.exists('/.dockerenv'):
    app.config['SESSION_COOKIE_SECURE'] = True
else:
    app.config['SESSION_COOKIE_SECURE'] = False
CORS(app, supports_credentials=True)

ALLOWED_EXTENSIONS = {'pdf', 'png', 'jpg', 'jpeg'}
_PROCESS_STARTED = time.time()


def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def resp(data=None, error=None, status=200):
    if error:
        return jsonify({'success': False, 'error': error}), status
    return jsonify({'success': True, 'data': data}), status


@app.before_request
def _require_login():
    return auth.check_request()


@app.after_request
def _log_write_activity(response):
    """記錄已登入帳號的寫入（不含閒置 touch、不含密碼內容）"""
    try:
        if not auth.is_enabled():
            return response
        method = request.method or ''
        if method not in ('POST', 'PUT', 'PATCH', 'DELETE'):
            return response
        path = request.path or ''
        if not path.startswith('/api/') or path == '/api/auth/touch':
            return response
        user = auth.current_user()
        if not user:
            return response
        db.insert_activity_log(
            user.get('username'),
            user.get('role'),
            method,
            path,
            response.status_code,
        )
    except Exception:
        pass
    return response


def _upload_usage(upload_dir):
    count = 0
    total = 0
    if not os.path.isdir(upload_dir):
        return count, total
    for root, _dirs, files in os.walk(upload_dir):
        for name in files:
            path = os.path.join(root, name)
            if not os.path.isfile(path):
                continue
            count += 1
            try:
                total += os.path.getsize(path)
            except OSError:
                pass
    return count, total


def _ocr_ops_summary():
    """只回引擎是否就緒，不含任何金鑰。"""
    mode = 'auto'
    engines = []
    try:
        mode = db.get_setting('ocr_mode', 'auto') or 'auto'
        from ocr_processor import get_available_engines
        names = get_available_engines(
            quark_client_id=db.get_setting('quark_client_id'),
            quark_client_key=db.get_setting('quark_client_key'),
            quark_api_key=db.get_setting('quark_api_key'),
            gemini_api_key=db.get_setting('gemini_api_key'),
        )
        for name in names:
            ready = ('未設定' not in name) and ('未安裝' not in name)
            engines.append({'name': name, 'ready': ready})
    except Exception:
        engines = []
    return mode, engines


def _worker_rss_mb():
    """目前處理請求的 Gunicorn worker 常駐記憶體（Linux 為 KB）。"""
    try:
        import resource
        rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        if os.name == 'nt':
            return round(rss / (1024 * 1024), 1)
        return round(rss / 1024, 1)
    except Exception:
        return None


@app.route('/admin')
def admin_monitor_page():
    return _serve_frontend_html('admin.html')


@app.route('/api/admin/ops-status', methods=['GET'])
def admin_ops_status():
    from config import DATA_DIR, DB_PATH, UPLOAD_DIR
    projects = db.get_all_projects()
    upload_count, upload_bytes = _upload_usage(UPLOAD_DIR)
    db_mtime = None
    db_age_sec = None
    if os.path.exists(DB_PATH):
        mtime = os.path.getmtime(DB_PATH)
        db_mtime = datetime.fromtimestamp(mtime).strftime('%Y-%m-%d %H:%M')
        db_age_sec = max(0, int(time.time() - mtime))
    conn = db.get_conn()
    payment_count = conn.execute('SELECT COUNT(*) FROM payment_records').fetchone()[0]
    journal_mode = conn.execute('PRAGMA journal_mode').fetchone()[0]
    busy_timeout_ms = conn.execute('PRAGMA busy_timeout').fetchone()[0]
    conn.close()
    activity = db.activity_log_snapshot(recent_limit=15, hours=1)
    ocr_mode, ocr_engines = _ocr_ops_summary()
    return resp({
        'app_version': _app_version(),
        'deployment_tier': _deployment_tier(),
        'deployment_label': _deployment_label(),
        'auth_enabled': auth.is_enabled(),
        'idle_minutes_admin': auth.idle_timeout_minutes('admin'),
        'idle_minutes_user': auth.idle_timeout_minutes('user'),
        'session_days': auth.session_lifetime_days(),
        'restore_token_configured': bool(os.environ.get('RESTORE_TOKEN', '').strip()),
        'data_dir': DATA_DIR,
        'db_path': DB_PATH,
        'db_exists': os.path.exists(DB_PATH),
        'db_size_bytes': os.path.getsize(DB_PATH) if os.path.exists(DB_PATH) else 0,
        'db_mtime': db_mtime,
        'db_age_sec': db_age_sec,
        'project_count': len(projects),
        'payment_count': payment_count,
        'upload_count': upload_count,
        'upload_bytes': upload_bytes,
        'volume_mounted': DATA_DIR == '/data',
        'journal_mode': journal_mode,
        'busy_timeout_ms': busy_timeout_ms,
        'worker_rss_mb': _worker_rss_mb(),
        'process_uptime_sec': int(time.time() - _PROCESS_STARTED),
        'writes_last_hour': activity['writes_last_hour'],
        'failed_writes_last_hour': activity['failed_writes_last_hour'],
        'recent_writes': activity['recent'],
        'ocr_mode': ocr_mode,
        'ocr_engines': ocr_engines,
        'upload_storage': upload_storage_summary(UPLOAD_DIR),
        'upload_catalog': UPLOAD_CATEGORIES,
        'generated_exports': GENERATED_EXPORTS,
    })


@app.route('/api/admin/activity', methods=['GET'])
def admin_activity():
    try:
        limit = int(request.args.get('limit') or 200)
    except ValueError:
        limit = 200
    return resp(db.list_activity_log(limit))


@app.route('/api/admin/audit-events', methods=['GET'])
def admin_audit_events():
    try:
        limit = int(request.args.get('limit') or 200)
    except ValueError:
        limit = 200
    username = (request.args.get('username') or '').strip() or None
    module = (request.args.get('module') or '').strip() or None
    q = (request.args.get('q') or '').strip() or None
    since_days = request.args.get('since_days', type=int)
    rows = db.list_audit_events(
        limit=limit, username=username, module=module, q=q, since_days=since_days,
    )
    return resp({
        'modules': audit_events.MODULE_LABELS,
        'actions': audit_events.ACTION_LABELS,
        'items': rows,
    })


def _access_user_payload(body, creating, existing=None):
    username = (body.get('username') or (existing or {}).get('username') or '').strip()
    if creating:
        if not re.fullmatch(r'[A-Za-z0-9._-]{2,40}', username):
            return None, '帳號須為 2–40 位英數、點、底線或連字號'
        if db.get_app_user_by_username(username):
            return None, '帳號已存在'
    templates = {item['id']: item for item in db.list_role_templates()}
    role = (body.get('role') or 'qs').strip().lower()
    if role not in templates and role != 'custom':
        role = 'custom'
    base = (templates.get(role) or {}).get('matrix')
    perms = access_control.normalize_matrix(body.get('permissions'), role, base=base)
    if role == 'admin':
        perms = access_control.preset_matrix('admin')
    elif role != 'custom' and perms != templates[role]['matrix']:
        role = 'custom'
    password = body.get('password') or ''
    password_hash = None
    if creating or str(password).strip():
        if len(str(password)) < 6:
            return None, '密碼至少 6 個字元'
        password_hash = auth.hash_password(str(password))
    elif creating:
        return None, '請設定密碼'
    display = (body.get('display_name') or '').strip() or username
    active = body.get('is_active', True)
    if isinstance(active, str):
        active = active.strip().lower() not in ('0', 'false', 'no')
    return {
        'username': username,
        'display_name': display,
        'role': role,
        'permissions': perms,
        'is_active': bool(active),
        'password_hash': password_hash,
    }, None


def _role_template_payload(body):
    label = (body.get('label') or '').strip()
    if not label or len(label) > 40:
        return None, '請填寫範本名稱（40 字以內）'
    hint = (body.get('hint') or '').strip()
    if len(hint) > 120:
        return None, '說明請在 120 字以內'
    matrix = access_control.normalize_matrix(body.get('permissions'), 'custom', base=access_control.preset_matrix('custom'))
    return {'label': label, 'hint': hint, 'matrix': matrix}, None


@app.route('/api/admin/permission-catalog', methods=['GET'])
def admin_permission_catalog():
    return resp(access_control.catalog_payload(db.list_role_templates()))


@app.route('/api/admin/role-templates', methods=['GET'])
def admin_role_templates_list():
    return resp(db.list_role_templates())


@app.route('/api/admin/role-templates', methods=['POST'])
def admin_role_templates_create():
    data, err = _role_template_payload(request.json or {})
    if err:
        return resp(error=err, status=400)
    try:
        row, _updated = db.save_role_template(data)
    except ValueError as exc:
        return resp(error=str(exc), status=400)
    try:
        audit_events.audit_access_template_create(row)
    except Exception:
        pass
    return resp(row)


@app.route('/api/admin/role-templates/<template_id>', methods=['PUT'])
def admin_role_templates_update(template_id):
    data, err = _role_template_payload(request.json or {})
    if err:
        return resp(error=err, status=400)
    before = db.get_role_template(template_id)
    try:
        row, updated = db.save_role_template(data, template_id=template_id)
    except ValueError as exc:
        return resp(error=str(exc), status=400)
    if not row:
        return resp(error='找不到範本', status=404)
    row['updated_users'] = updated
    try:
        audit_events.audit_access_template_update(before, row, followers=updated)
    except Exception:
        pass
    return resp(row)


@app.route('/api/admin/role-templates/<template_id>/restore', methods=['POST'])
def admin_role_templates_restore(template_id):
    try:
        row, updated = db.restore_role_template(template_id)
    except ValueError as exc:
        return resp(error=str(exc), status=400)
    if not row:
        return resp(error='找不到可還原的內建範本', status=404)
    row['updated_users'] = updated
    try:
        audit_events.audit_access_template_restore(row, followers=updated)
    except Exception:
        pass
    return resp(row)


@app.route('/api/admin/role-templates/<template_id>', methods=['DELETE'])
def admin_role_templates_delete(template_id):
    detach = (request.args.get('detach') or '').strip().lower() in ('1', 'true', 'yes')
    before = db.get_role_template(template_id)
    try:
        row = db.delete_role_template(template_id, detach=detach)
    except ValueError as exc:
        return resp(error=str(exc), status=400)
    if not row:
        return resp(error='找不到範本', status=404)
    try:
        audit_events.audit_access_template_delete(before, detach=detach)
    except Exception:
        pass
    return resp({'deleted': template_id})


@app.route('/api/admin/users', methods=['GET'])
def admin_users_list():
    return resp(db.list_app_users())


@app.route('/api/admin/users', methods=['POST'])
def admin_users_create():
    body = request.json or {}
    data, err = _access_user_payload(body, creating=True)
    if err:
        return resp(error=err, status=400)
    row = db.save_app_user(data)
    try:
        audit_events.audit_access_user_create(row, bool((body.get('password') or '').strip()))
    except Exception:
        pass
    return resp(row)


@app.route('/api/admin/users/<int:user_id>', methods=['PUT'])
def admin_users_update(user_id):
    existing = db.get_app_user(user_id)
    if not existing:
        return resp(error='找不到帳號', status=404)
    body = request.json or {}
    data, err = _access_user_payload(body, creating=False, existing=existing)
    if err:
        return resp(error=err, status=400)
    actor = auth.actor_for_session() or {}
    demote = existing.get('role') == 'admin' and existing.get('is_active') and (
        data['role'] != 'admin' or not data['is_active']
    )
    if demote and db.count_active_admins() <= 1:
        return resp(error='請先建立另一位啟用中的管理員，再調整這位管理員', status=400)
    pwd_changed = bool((body.get('password') or '').strip())
    row = db.save_app_user(data, user_id=user_id)
    try:
        audit_events.audit_access_user_update(existing, row, pwd_changed)
    except Exception:
        pass
    return resp(row)


@app.route('/api/admin/users/<int:user_id>', methods=['DELETE'])
def admin_users_delete(user_id):
    existing = db.get_app_user(user_id)
    if not existing:
        return resp(error='找不到帳號', status=404)
    actor = auth.actor_for_session() or {}
    if actor.get('id') == user_id:
        return resp(error='不能刪除目前登入的帳號', status=400)
    if existing.get('role') == 'admin' and existing.get('is_active') and db.count_active_admins() <= 1:
        return resp(error='請先建立另一位啟用中的管理員', status=400)
    db.delete_app_user(user_id)
    try:
        audit_events.audit_access_user_delete(existing)
    except Exception:
        pass
    return resp({'deleted': user_id})


# ─── 登入 ────────────────────────────────────────────────────────────────
@app.route('/login.html')
def login_page():
    return _serve_frontend_html('login.html')


@app.route('/api/auth/login', methods=['POST'])
def auth_login():
    if not auth.is_enabled():
        return resp({'message': '登入未啟用', 'auth_required': False})
    data = request.json or {}
    user = auth.authenticate(data.get('username'), data.get('password'))
    if not user:
        return resp(error='帳號或密碼錯誤', status=401)
    auth.login_user(user)
    return resp({
        'username': user['username'],
        'role': user['role'],
        'auth_required': True,
    })


@app.route('/api/auth/logout', methods=['POST'])
def auth_logout():
    auth.logout_user()
    return resp({'message': '已登出'})


@app.route('/api/auth/me', methods=['GET'])
def auth_me():
    if not auth.is_enabled():
        return resp({'auth_required': False, 'user': None})
    if auth.session_idle_expired():
        auth.logout_user()
        payload = auth.auth_status_payload()
        payload['idle_expired'] = True
        return resp(payload)
    return resp(auth.auth_status_payload())


@app.route('/api/auth/touch', methods=['POST'])
def auth_touch():
    """前端有操作時延長 Session（由 check_request 驗證 idle + touch）"""
    return resp({'message': 'ok'})


@app.route('/api/auth/profile', methods=['PATCH'])
def auth_profile_patch():
    if not auth.is_enabled() or not auth.current_user():
        return resp(error='請先登入', status=401)
    body = request.json or {}
    err = auth.update_self_profile(body.get('display_name'))
    if err:
        return resp(error=err, status=400)
    return resp(auth.auth_status_payload())


@app.route('/api/auth/change-password', methods=['POST'])
def auth_change_password():
    if not auth.is_enabled() or not auth.current_user():
        return resp(error='請先登入', status=401)
    body = request.json or {}
    err = auth.change_self_password(body.get('current_password'), body.get('new_password'))
    if err:
        return resp(error=err, status=400)
    return resp({'message': '密碼已更新'})


# ─── 前端路由 ───────────────────────────────────────────────────────────
_FRONTEND_BUILD_TOKEN = '__APP_BUILD__'


def _app_build_for_html():
    return _app_version()


def _inject_frontend_build(html: str) -> str:
    return html.replace(_FRONTEND_BUILD_TOKEN, _app_build_for_html())


def _apply_no_store_headers(resp):
    resp.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate'
    resp.headers['Pragma'] = 'no-cache'
    resp.headers['Expires'] = '0'
    return resp


def _serve_frontend_html(filename):
    path = os.path.join(FRONTEND_DIR, filename)
    with open(path, encoding='utf-8') as f:
        body = _inject_frontend_build(f.read())
    resp = make_response(body)
    resp.headers['Content-Type'] = 'text/html; charset=utf-8'
    return _apply_no_store_headers(resp)


def _serve_index():
    """未登入且啟用 auth 時直接導向登入頁，避免先渲染主介面"""
    if auth.is_enabled() and not auth.current_user():
        return redirect('/login.html')
    return _serve_frontend_html('index.html')


@app.route('/')
def index():
    return _serve_index()


@app.route('/index.html')
def index_html():
    return _serve_index()


def _static_asset_cache(resp):
    """帶 ?v= 可快取，但勿 immutable 一年：舊 Chrome Profile 會把過期 JS 釘死。"""
    if request.args.get('v'):
        resp.headers['Cache-Control'] = 'public, max-age=86400, must-revalidate'
    else:
        resp.headers['Cache-Control'] = 'no-cache, must-revalidate'
    return resp


@app.route('/css/<path:filename>')
def static_css(filename):
    resp = make_response(send_from_directory(os.path.join(FRONTEND_DIR, 'css'), filename))
    return _static_asset_cache(resp)


@app.route('/js/<path:filename>')
def static_js(filename):
    resp = make_response(send_from_directory(os.path.join(FRONTEND_DIR, 'js'), filename))
    return _static_asset_cache(resp)


@app.route('/assets/<path:filename>')
def static_assets(filename):
    fe = os.path.join(FRONTEND_DIR, 'assets')
    if os.path.isfile(os.path.join(fe, filename)):
        return send_from_directory(fe, filename)
    return send_from_directory(os.path.join(BASE_DIR, 'assets'), filename)


# ─── Settings API ───────────────────────────────────────────────────────
def _setting_flag(key, default=False):
    raw = (db.get_setting(key, '') or '').strip().lower()
    if not raw:
        return default
    return raw in ('1', 'true', 'yes', 'on')


@app.route('/api/settings', methods=['GET'])
def get_settings():
    return resp({
        'gemini_api_key': db.get_setting('gemini_api_key', ''),
        'quark_client_id': db.get_setting('quark_client_id', ''),
        'quark_client_key': db.get_setting('quark_client_key', ''),
        'quark_api_key': db.get_setting('quark_api_key', ''),
        'ocr_mode': db.get_setting('ocr_mode', 'auto'),
        'company_name': db.get_setting('company_name', 'Mepork Engineering Services Limited'),
        'doc_library_url': db.get_setting('doc_library_url', ''),
        'iso_card_slots_enabled': _setting_flag('iso_card_slots_enabled'),
    })


@app.route('/api/settings', methods=['POST'])
def save_settings():
    data = request.json or {}
    for key, value in data.items():
        db.set_setting(key, str(value))
    try:
        audit_events.audit_settings_save(data)
    except Exception:
        pass
    return resp({'message': '設定已儲存'})


@app.route('/api/settings/doc-library', methods=['GET'])
def get_doc_library_settings():
    """文件管理設定 — 全局 + 各項目文件庫連結"""
    projects = db.get_all_projects()
    return resp({
        'global_url': db.get_setting('doc_library_url', ''),
        'projects': [
            {
                'id': p['id'],
                'project_code': p.get('project_code'),
                'project_name_zh': p.get('project_name_zh') or p.get('project_name_en') or '',
                'status': p.get('status'),
                'doc_library_url': p.get('doc_library_url') or '',
            }
            for p in projects
        ],
    })


@app.route('/api/settings/doc-library', methods=['POST'])
def save_doc_library_settings():
    """儲存文件管理設定（全局 URL + 各項目 URL）"""
    data = request.json or {}
    if 'global_url' in data:
        db.set_setting('doc_library_url', (data.get('global_url') or '').strip())
    for row in data.get('projects') or []:
        pid = row.get('id')
        if not pid:
            continue
        db.update_project_doc_library_url(pid, row.get('doc_library_url'))
    return resp({'message': '文件管理設定已儲存'})


# ─── Projects API ───────────────────────────────────────────────────────
@app.route('/api/projects', methods=['GET'])
def get_projects():
    lite = request.args.get('lite') in ('1', 'true', 'yes')
    return resp(db.get_all_projects(lite=lite))


@app.route('/api/app-config', methods=['GET'])
def get_app_config():
    """已登入用戶可讀的公開設定（不含 OCR 密鑰）；避免 ISO 頁誤打 admin-only /settings"""
    return resp({
        'doc_library_url': db.get_setting('doc_library_url', ''),
        'company_name': db.get_setting('company_name', 'Mepork Engineering Services Limited'),
        'iso_card_slots_enabled': _setting_flag('iso_card_slots_enabled'),
        'interim_cert_prepared_by': db.interim_cert_prepared_by_for_api(),
    })


@app.route('/api/projects/<int:project_id>', methods=['GET'])
def get_project(project_id):
    project = db.get_project(project_id)
    if not project:
        return resp(error='項目不存在', status=404)
    return resp(project)


@app.route('/api/projects', methods=['POST'])
def create_project():
    data = request.json or {}
    required = ['project_code']
    for field in required:
        if not data.get(field):
            return resp(error=f'缺少必填欄位: {field}', status=400)
    data.setdefault('project_name', data['project_code'])
    data.setdefault('project_name_en', '')
    data.setdefault('project_name_zh', '')
    data.setdefault('client', '')
    data.setdefault('main_contractor', '')
    data.setdefault('contract_amount', 0)
    data.setdefault('start_date', None)
    data.setdefault('status', 'Active')
    data.setdefault('notes', '')
    data.setdefault('labour_allocation', 0)
    data.setdefault('quotation_no', None)
    data.setdefault('person_code', None)
    data.setdefault('person_in_charge', None)
    try:
        new_id = db.create_project(data)
        portfolio.stamp_project_audit(new_id, auth.actor_display_name())
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_project_create(new_id)
    except Exception:
        pass
    return resp({'id': new_id}, status=201)


@app.route('/api/projects/<int:project_id>', methods=['PUT'])
def update_project(project_id):
    data = request.json or {}
    data.setdefault('project_code', '')
    data.setdefault('project_name', '')
    data.setdefault('project_name_en', '')
    data.setdefault('project_name_zh', '')
    data.setdefault('client', '')
    data.setdefault('main_contractor', '')
    data.setdefault('contract_amount', 0)
    data.setdefault('start_date', None)
    data.setdefault('status', 'Active')
    data.setdefault('notes', '')
    data.setdefault('labour_allocation', 0)
    data.setdefault('quotation_no', None)
    data.setdefault('person_code', None)
    data.setdefault('person_in_charge', None)
    before = db.get_project(project_id)
    if not before:
        return resp(error='項目不存在', status=404)
    try:
        db.update_project(project_id, data)
        portfolio.stamp_project_audit(project_id, auth.actor_display_name())
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_project_update(project_id, before, data)
    except Exception:
        pass
    return resp({'message': '已更新'})


@app.route('/api/projects/<int:project_id>', methods=['DELETE'])
def delete_project(project_id):
    before = db.get_project(project_id)
    if not before:
        return resp(error='項目不存在', status=404)
    db.delete_project(project_id)
    try:
        audit_events.audit_project_delete(before)
    except Exception:
        pass
    return resp({'message': '已刪除'})


@app.route('/api/company-summary', methods=['GET'])
def company_summary():
    """第2頁 Summary — 全公司項目總表"""
    return resp(db.get_company_summary())


@app.route('/api/company-summary/export', methods=['GET'])
def company_summary_export_api():
    from summary_importer import export_summary_bytes
    raw = export_summary_bytes()
    return send_file(
        BytesIO(raw),
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name='工程項目_Summary.xlsx',
    )


@app.route('/api/portfolio/progress', methods=['GET'])
def portfolio_progress_api():
    """進行中項目 11 欄 view"""
    data = portfolio.list_portfolio(
        status=request.args.get('status'),
        pm=request.args.get('pm'),
        q=request.args.get('q'),
        include_subcons=False,
    )
    return resp(data)


@app.route('/api/portfolio/fac', methods=['GET'])
def portfolio_fac_api():
    """N 項目結算總表（含分判矩陣 P3）"""
    data = portfolio.list_portfolio(
        status=request.args.get('status'),
        pm=request.args.get('pm'),
        q=request.args.get('q'),
        include_subcons=True,
    )
    return resp(data)


@app.route('/api/portfolio/stats', methods=['GET'])
def portfolio_stats_api():
    """全公司 FAC KPI（Dashboard）"""
    return resp(portfolio.get_portfolio_stats())


@app.route('/api/portfolio/by-project/<int:project_id>', methods=['GET'])
def portfolio_by_project_api(project_id):
    """單一項目的 portfolio 列（Dashboard 本項目 FAC）"""
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    item = portfolio.get_portfolio_by_project_id(project_id, include_subcons=True)
    if not item:
        return resp(None)
    return resp(item)


@app.route('/api/portfolio/sync-from-projects', methods=['POST'])
def portfolio_sync_from_projects_api():
    """P4：從 Cover / Main FAC / 分判回填衍生欄；保留 QS 手填狀態"""
    try:
        result = portfolio.sync_from_system(actor=auth.actor_display_name())
    except Exception as e:
        return resp(error=f'同步失敗: {e}', status=500)
    try:
        audit_events.audit_portfolio_sync(result)
    except Exception:
        pass
    return resp(result)


@app.route('/api/portfolio/projects/<int:portfolio_id>', methods=['PUT'])
def portfolio_update_project_api(portfolio_id):
    payload = request.json or {}
    before = portfolio.get_portfolio_item(portfolio_id)
    try:
        item = portfolio.update_portfolio(
            portfolio_id, payload, actor=auth.actor_display_name(),
        )
    except ValueError as e:
        msg = str(e)
        status = 404 if msg == '記錄不存在' else 400
        return resp(error=msg, status=status)
    try:
        audit_events.audit_portfolio_update(portfolio_id, before, payload, item)
    except Exception:
        pass
    return resp(item)


@app.route('/api/portfolio/projects/<int:portfolio_id>/sc-status', methods=['PUT'])
def portfolio_update_sc_status_api(portfolio_id):
    try:
        body = request.json or {}
        slots = body.get('slots') or []
        item = portfolio.update_sc_status(
            portfolio_id, slots, actor=auth.actor_display_name(),
        )
    except ValueError as e:
        msg = str(e)
        status = 404 if msg == '記錄不存在' else 400
        return resp(error=msg, status=status)
    try:
        audit_events.audit_portfolio_sc_status(portfolio_id, len(slots) if isinstance(slots, list) else 0)
    except Exception:
        pass
    return resp(item)


def _save_uploaded_file(category, file, project_code=None, detail_slug=None):
    """回傳 (磁碟絕對路徑, uploads 相對路徑)。"""
    code = db.iso_safe_project_code(project_code) if project_code else None
    rel = upload_rel_path(
        category,
        file.filename,
        UPLOAD_DIR,
        project_code=code,
        detail_slug=detail_slug,
    )
    path = os.path.join(UPLOAD_DIR, rel.replace('/', os.sep))
    file.save(path)
    return path, rel


def _save_portfolio_excel():
    if 'file' not in request.files:
        return None, None, resp(error='請上傳 Excel', status=400)
    file = request.files['file']
    if not file.filename or not file.filename.lower().endswith(('.xlsx', '.xls')):
        return None, None, resp(error='請上傳 .xlsx', status=400)
    path, _rel = _save_uploaded_file('imports', file, detail_slug='portfolio')
    return path, file.filename, None


@app.route('/api/portfolio/import/fa-list', methods=['POST'])
def portfolio_import_fa_api():
    path, _orig, err = _save_portfolio_excel()
    if err:
        return err
    preview = (request.args.get('preview') or request.form.get('preview') or '').strip() in ('1', 'true', 'yes')
    try:
        if preview:
            return resp(portfolio_importer.preview_fa_list(path))
        stats = portfolio_importer.sync_fa_list(
            path, create_placeholders=True, actor=auth.actor_display_name(),
        )
    except ValueError as e:
        return resp(error=str(e), status=400)
    except Exception as e:
        return resp(error=f'匯入失敗: {e}', status=500)
    try:
        audit_events.audit_import('portfolio_fa', _orig, stats)
    except Exception:
        pass
    return resp(stats)


@app.route('/api/portfolio/import/progress-list', methods=['POST'])
def portfolio_import_progress_api():
    path, _orig, err = _save_portfolio_excel()
    if err:
        return err
    preview = (request.args.get('preview') or request.form.get('preview') or '').strip() in ('1', 'true', 'yes')
    try:
        if preview:
            return resp(portfolio_importer.preview_progress_list(path))
        stats = portfolio_importer.sync_progress_list(
            path, create_placeholders=True, actor=auth.actor_display_name(),
        )
    except ValueError as e:
        return resp(error=str(e), status=400)
    except Exception as e:
        return resp(error=f'匯入失敗: {e}', status=500)
    try:
        audit_events.audit_import('portfolio_progress', _orig, stats)
    except Exception:
        pass
    return resp(stats)


@app.route('/api/portfolio/export/fa-list', methods=['GET'])
def portfolio_export_fa_api():
    raw = portfolio_importer.export_fa_list_bytes()
    return send_file(
        BytesIO(raw),
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name='N項目結算總表.xlsx',
    )


@app.route('/api/portfolio/export/progress-list', methods=['GET'])
def portfolio_export_progress_api():
    raw = portfolio_importer.export_progress_list_bytes()
    return send_file(
        BytesIO(raw),
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name='進行中項目.xlsx',
    )


# ─── 工程部 · 項目登記 / 會簽出表 ─────────────────────────────────────
def _save_eng_excel():
    if 'file' not in request.files:
        return None, None, resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename.lower().endswith(('.xlsx', '.xls')):
        return None, None, resp(error='請上傳 Excel（.xlsx）', status=400)
    path, _rel = _save_uploaded_file('imports', file, detail_slug='nn1')
    return path, file.filename, None


@app.route('/api/eng/intake/preview', methods=['POST'])
def eng_intake_preview_api():
    path, _orig, err = _save_eng_excel()
    if err:
        return err
    from nn1_importer import preview_nn1_import
    person_code = (request.form.get('person_code') or request.args.get('person_code') or '').strip()
    try:
        return resp(preview_nn1_import(path, person_code=person_code or None))
    except ValueError as e:
        return resp(error=str(e), status=400)
    except Exception as e:
        return resp(error=f'預覽失敗: {e}', status=500)


@app.route('/api/eng/intake/from-master', methods=['POST'])
def eng_intake_from_master_api():
    """Master List 單筆 → 會簽出表項目"""
    from nn1_importer import build_eng_item_from_master
    body = request.json or {}
    master_id = body.get('master_id')
    if not master_id:
        return resp(error='缺少 master_id', status=400)
    person_code = (body.get('person_code') or '').strip() or None
    try:
        item = build_eng_item_from_master(int(master_id), person_code=person_code)
        return resp({'item': item})
    except ValueError as e:
        return resp(error=str(e), status=400)
    except Exception as e:
        return resp(error=f'建立失敗: {e}', status=500)


@app.route('/api/eng/intake/rematch', methods=['POST'])
def eng_intake_rematch_api():
    """NN1 編號修改後重新比對 Master"""
    from nn1_importer import rematch_eng_item
    body = request.json or {}
    item = body.get('item') or {}
    person_code = (body.get('person_code') or item.get('person_code') or '').strip() or None
    try:
        updated = rematch_eng_item(item, person_code=person_code)
        return resp({'item': updated})
    except Exception as e:
        return resp(error=f'重新比對失敗: {e}', status=500)


def _eng_signoff_docx_and_pdf(payload, template_path=None):
    """Word 與 PDF 共用同一份填好的 Template.docx（對齊 Ref/投標合約會簽表Template）。"""
    from signoff_generator import (
        _signoff_pdf_engine,
        convert_signoff_docx_to_pdf,
        generate_signoff_docx,
        generate_signoff_pdf,
    )
    if _signoff_pdf_engine() == 'reportlab':
        docx_bytes = generate_signoff_docx(payload, template_path=template_path)
        pdf_bytes = generate_signoff_pdf(payload, template_path=template_path, docx_bytes=docx_bytes)
        return docx_bytes, pdf_bytes, 'reportlab'
    docx_bytes = generate_signoff_docx(payload, template_path=template_path)
    pdf_bytes, source = convert_signoff_docx_to_pdf(docx_bytes)
    if pdf_bytes:
        return docx_bytes, pdf_bytes, source or 'docx'
    pdf_bytes = generate_signoff_pdf(payload, template_path=template_path, docx_bytes=docx_bytes)
    return docx_bytes, pdf_bytes, 'reportlab-fallback'


@app.route('/api/eng/signoff/preview', methods=['POST'])
def eng_signoff_preview_api():
    """產生 PDF 供預覽（inline，非下載）"""
    from nn1_importer import build_signoff_payload
    import startup
    body = request.json or {}
    item = body.get('item') or body
    pm = body.get('pm') or {}
    content = body.get('content') or {}
    try:
        payload = build_signoff_payload(item, pm_overrides=pm, content_overrides=content)
        _docx, raw, pdf_source = _eng_signoff_docx_and_pdf(payload)
    except Exception as e:
        return resp(error=f'預覽失敗: {e}', status=500)
    qno = (payload.get('quotation_no') or 'signoff').replace('/', '_')
    safe = re.sub(r'[^\w\-]+', '_', qno)
    response = send_file(
        BytesIO(raw),
        mimetype='application/pdf',
        as_attachment=False,
        download_name=f'會簽表_{safe}.pdf',
    )
    response.headers['X-Signoff-Pdf-Source'] = pdf_source
    response.headers['X-App-Version'] = startup.APP_VERSION
    return response


@app.route('/api/eng/signoff/generate', methods=['POST'])
def eng_signoff_generate_api():
    from nn1_importer import build_signoff_payload
    import startup
    body = request.json or {}
    item = body.get('item') or body
    pm = body.get('pm') or {}
    content = body.get('content') or {}
    fmt = (body.get('format') or 'docx').strip().lower()
    try:
        payload = build_signoff_payload(item, pm_overrides=pm, content_overrides=content)
    except Exception as e:
        return resp(error=f'資料組裝失敗: {e}', status=400)
    qno = (payload.get('quotation_no') or 'signoff').replace('/', '_')
    safe = re.sub(r'[^\w\-]+', '_', qno)
    tpl = body.get('template_path')
    try:
        docx_bytes, pdf_bytes, pdf_source = _eng_signoff_docx_and_pdf(payload, template_path=tpl)
        try:
            audit_events.audit_eng_signoff(payload, fmt)
        except Exception:
            pass
        if fmt == 'pdf':
            response = send_file(
                BytesIO(pdf_bytes),
                mimetype='application/pdf',
                as_attachment=True,
                download_name=f'會簽表_{safe}.pdf',
            )
            response.headers['X-Signoff-Pdf-Source'] = pdf_source
            response.headers['X-App-Version'] = startup.APP_VERSION
            return response
        response = send_file(
            BytesIO(docx_bytes),
            mimetype='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            as_attachment=True,
            download_name=f'會簽表_{safe}.docx',
        )
        response.headers['X-App-Version'] = startup.APP_VERSION
        return response
    except Exception as e:
        return resp(error=f'出表失敗: {e}', status=500)


@app.route('/api/eng/signoff/template', methods=['GET'])
def eng_signoff_template_info_api():
    from signoff_generator import get_signoff_template_path
    path = get_signoff_template_path()
    return resp({
        'template_path': path,
        'template_found': bool(path and os.path.isfile(path)),
        'template_name': os.path.basename(path) if path else None,
    })


@app.route('/api/projects/<int:project_id>/cover-page', methods=['GET'])
def project_cover_page(project_id):
    """Cover Page 主檔（第4–6頁）"""
    cover = db.get_cover_page(project_id)
    if not cover:
        return resp(error='項目不存在', status=404)
    return resp(cover)


@app.route('/api/projects/<int:project_id>/main-con-fac', methods=['GET'])
def get_main_con_fac_api(project_id):
    fac = db.get_main_con_fac(project_id)
    if not fac:
        return resp(error='項目不存在', status=404)
    return resp(fac)


@app.route('/api/projects/<int:project_id>/main-con-fac', methods=['POST'])
def update_main_con_fac_api(project_id):
    data = request.json or {}
    before = db.get_project(project_id)
    if not before:
        return resp(error='項目不存在', status=404)
    ok = db.update_main_con_fac(project_id, data)
    if not ok:
        return resp(error='更新失敗', status=400)
    try:
        audit_events.audit_main_fac_update(project_id, before, data)
    except Exception:
        pass
    return resp(db.get_main_con_fac(project_id))


@app.route('/api/projects/<int:project_id>/main-con-fac/upload', methods=['POST'])
def upload_main_con_fac_attachment(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    att_type = (request.form.get('type') or '').strip().lower()
    if att_type not in ('statement', 'pc_cert', 'mg_cert'):
        return resp(error='type 須為 statement、pc_cert 或 mg_cert', status=400)
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳 PDF/PNG/JPG）', status=400)
    project = db.get_project(project_id)
    code = db.iso_safe_project_code(project.get('project_code') if project else None)
    save_path, rel = _save_uploaded_file(
        'main-fac', file, project_code=code, detail_slug=att_type,
    )
    db.update_main_fac_attachment(project_id, att_type, rel, file.filename)
    try:
        audit_events.audit_main_fac_upload(project_id, att_type, file.filename)
    except Exception:
        pass
    return resp({
        'path': rel,
        'filename': file.filename,
        'type': att_type,
        'message': '已上傳',
    })
def main_con_fac_pdf_api(project_id):
    fac = db.get_main_con_fac(project_id)
    if not fac:
        return resp(error='項目不存在', status=404)
    try:
        from main_con_fac_pdf import generate_main_con_fac_pdf
        from sc_fac_pdf import normalize_sc_fac_theme
        from flask import Response, request
        import startup
        theme = normalize_sc_fac_theme(request.args.get('theme'))
        pdf_bytes = generate_main_con_fac_pdf(fac, theme=theme)
    except Exception as e:
        return resp(error=f'PDF 生成失敗: {e}', status=500)
    h = fac.get('header') or {}
    code = h.get('contract_no') or h.get('project_code') or str(project_id)
    import re
    safe = re.sub(r'[^\w\-]+', '_', code)
    inline = request.args.get('inline') == '1' or request.args.get('preview') == '1'
    disp = 'inline' if inline else 'attachment'
    return Response(
        pdf_bytes,
        mimetype='application/pdf',
        headers={
            'Content-Disposition': f'{disp}; filename="MainCon_FAC_{safe}.pdf"',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Pragma': 'no-cache',
            'X-App-Version': startup.APP_VERSION,
            'X-Main-Con-FAC-Theme': theme,
        },
    )


@app.route('/api/sc-contract-registry/status', methods=['GET'])
def sc_contract_registry_status_api():
    from sc_contract_ref import ref_status
    return resp(ref_status())


@app.route('/api/sc-contract-registry/export', methods=['GET'])
def sc_contract_registry_export_api():
    from sc_contract_ref import export_registry_bytes
    q = request.args.get('q')
    project_core = request.args.get('project_core')
    sheet = request.args.get('year') or request.args.get('sheet')
    person = request.args.get('person')
    company = request.args.get('company')
    raw = export_registry_bytes(
        q=q,
        project_core=project_core,
        sheet=sheet,
        person=person,
        company=company,
    )
    year_tag = f'_{sheet}' if sheet else ''
    return send_file(
        BytesIO(raw),
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name=f'分判合約編號{year_tag}.xlsx',
    )


@app.route('/api/sc-contract-registry', methods=['GET'])
def list_sc_contract_registry_api():
    q = request.args.get('q')
    project_core = request.args.get('project_core')
    sheet = request.args.get('year') or request.args.get('sheet')
    person = request.args.get('person')
    company = request.args.get('company')
    limit = request.args.get('limit')
    try:
        row_limit = min(5000, max(1, int(limit))) if limit else 2000
    except (TypeError, ValueError):
        row_limit = 2000
    rows = db.search_sc_contract_registry(
        q=q,
        project_core=project_core,
        sheet=sheet,
        person=person,
        company=company,
        limit=row_limit,
    )
    usage = db.get_sc_contract_registry_usage_map()
    for row in rows:
        u = usage.get((row.get('sub_contract_no') or '').strip()) or {}
        row['usage_sc_count'] = int(u.get('sc_count') or 0)
        row['usage_project_count'] = int(u.get('project_count') or 0)
    status = db.get_sc_contract_registry_status()
    filters = db.get_sc_contract_registry_filters()
    from sc_contract_ref import ref_status
    return resp({'rows': rows, 'status': status, 'filters': filters, 'ref': ref_status()})


@app.route('/api/sc-contract-registry/reconcile', methods=['GET'])
def sc_contract_registry_reconcile_api():
    only_diff = request.args.get('only_diff', '1').strip().lower() not in ('0', 'false', 'no')
    q = request.args.get('q')
    project_core = request.args.get('project_core')
    sheet = request.args.get('year') or request.args.get('sheet')
    person = request.args.get('person')
    company = request.args.get('company')
    return resp(db.sc_contract_amount_reconcile(
        q=q,
        project_core=project_core,
        sheet=sheet,
        person=person,
        company=company,
        only_diff=only_diff,
    ))


@app.route('/api/sc-contract-registry/<path:sub_contract_no>/usage', methods=['GET'])
def sc_contract_registry_usage_api(sub_contract_no):
    items = db.list_sc_contract_registry_usage_detail(sub_contract_no)
    return resp({
        'sub_contract_no': sub_contract_no,
        'sc_count': len(items),
        'project_count': len({r['project_id'] for r in items}),
        'items': items,
    })


@app.route('/api/sc-contract-registry/options', methods=['GET'])
def sc_contract_registry_options_api():
    """工程項目判項表單用：依 project_core／關鍵字取少量候選 MS/C。"""
    q = request.args.get('q')
    project_core = request.args.get('project_core')
    try:
        limit = min(200, max(1, int(request.args.get('limit', 80))))
    except (TypeError, ValueError):
        limit = 80
    rows = db.search_sc_contract_registry(
        q=q, project_core=project_core, limit=limit,
    )
    return resp({'rows': rows})


@app.route('/api/sc-contract-registry', methods=['POST'])
def create_sc_contract_registry_api():
    from sc_contract_ref import invalidate_cache
    data = request.json or {}
    sub_no = (data.get('sub_contract_no') or '').strip()
    before = db.get_sc_contract_registry_row(sub_no) if sub_no else None
    try:
        row = db.save_sc_contract_registry_row(data)
    except ValueError as e:
        return resp(error=str(e), status=400)
    except Exception as e:
        return resp(error=f'儲存失敗: {e}', status=500)
    invalidate_cache()
    try:
        audit_events.audit_scr_save(before, row, created=not before)
    except Exception:
        pass
    return resp(row, status=201)


@app.route('/api/sc-contract-registry/<path:sub_contract_no>', methods=['PUT'])
def update_sc_contract_registry_api(sub_contract_no):
    data = request.json or {}
    data['sub_contract_no'] = sub_contract_no
    before = db.get_sc_contract_registry_row(sub_contract_no)
    try:
        row = db.save_sc_contract_registry_row(data)
    except ValueError as e:
        return resp(error=str(e), status=400)
    except Exception as e:
        return resp(error=f'更新失敗: {e}', status=500)
    try:
        audit_events.audit_scr_save(before, row, created=not before)
    except Exception:
        pass
    return resp(row)


@app.route('/api/sc-contract-registry/<path:sub_contract_no>', methods=['DELETE'])
def delete_sc_contract_registry_api(sub_contract_no):
    before = db.get_sc_contract_registry_row(sub_contract_no)
    if not db.delete_sc_contract_registry_row(sub_contract_no):
        return resp(error='記錄不存在', status=404)
    try:
        audit_events.audit_scr_delete(before)
    except Exception:
        pass
    return resp({'deleted': sub_contract_no})


@app.route('/api/projects/<int:project_id>/subcontractors/ms-c-auto-link', methods=['POST'])
def auto_link_project_ms_c_api(project_id):
    from sc_contract_ref import auto_link_project_ms_c
    body = request.json or {}
    dry_run = bool(body.get('dry_run'))
    result = auto_link_project_ms_c(project_id, dry_run=dry_run)
    if not result.get('ok'):
        return resp(error=result.get('error') or '自動配對失敗', status=400)
    try:
        audit_events.audit_msc_auto_link(project_id, result)
    except Exception:
        pass
    return resp(result)


@app.route('/api/projects/<int:project_id>/subcontractors/ms-c-resolve', methods=['POST'])
def resolve_ms_c_preview_api(project_id):
    from sc_contract_ref import display_p1_sub_contract_no, resolve_sub_contract_no

    project = db.get_project(project_id)
    if not project:
        return resp(error='項目不存在', status=404)
    data = request.json or {}
    sc = {
        'sc_no': data.get('sc_no'),
        'company_name_en': data.get('company_name_en'),
        'company_name_zh': data.get('company_name_zh'),
        'description': data.get('description'),
        'contract_amount': data.get('contract_amount'),
        'contract_sum': data.get('contract_sum'),
        'quotation_no': data.get('quotation_no'),
        'sub_contract_no': data.get('sub_contract_no'),
    }
    all_scs = db.get_subcontractors(project_id)
    resolved = display_p1_sub_contract_no(
        resolve_sub_contract_no(project, sc, all_scs),
    )
    manual = (sc.get('sub_contract_no') or '').strip()
    if manual and display_p1_sub_contract_no(manual) != '—':
        source = 'manual'
    elif (sc.get('quotation_no') or '').strip().upper().startswith('MS/C'):
        source = 'quotation'
    elif resolved != '—':
        source = 'registry'
    else:
        source = 'none'
    return resp({'resolved': resolved, 'source': source})


@app.route('/api/sc-contract-registry/sync', methods=['POST'])
def sc_contract_registry_sync_api():
    from sc_contract_importer import sync_from_ref
    try:
        result = sync_from_ref()
    except Exception as e:
        return resp(error=f'同步失敗: {e}', status=500)
    if not result.get('ok'):
        return resp(error=result.get('error', '同步失敗'), status=400)
    try:
        audit_events.audit_import('scr_sync', 'Ref MS/C', result)
    except Exception:
        pass
    return resp(result)


@app.route('/api/engineering-categories/status', methods=['GET'])
def engineering_categories_status_api():
    from engineering_category_ref import ref_status
    status = ref_status()
    status['db_count'] = db.engineering_category_count()
    return resp(status)


@app.route('/api/engineering-categories', methods=['GET'])
def list_engineering_categories_api():
    return resp({
        'tree': db.list_engineering_categories_tree(),
        'rows': db.list_engineering_categories(),
    })


@app.route('/api/engineering-categories/sync', methods=['POST'])
def engineering_categories_sync_api():
    try:
        result = db.sync_engineering_categories()
    except FileNotFoundError as e:
        return resp(error=str(e), status=404)
    except Exception as e:
        return resp(error=f'同步失敗: {e}', status=500)
    return resp(result)


@app.route('/api/engineering-categories/auto-classify', methods=['POST'])
def engineering_categories_auto_classify_api():
    body = request.json or {}
    only_empty = body.get('only_empty', True)
    dry_run = body.get('dry_run', False)
    try:
        result = db.auto_classify_projects(only_empty=only_empty, dry_run=dry_run)
    except Exception as e:
        return resp(error=f'分類失敗: {e}', status=500)
    return resp(result)


@app.route('/api/projects/<int:project_id>/category-suggest', methods=['GET'])
def project_category_suggest_api(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    return resp(db.suggest_project_category(project_id) or {'l2_code': None})


@app.route('/api/projects/<int:project_id>/sc-fac', methods=['GET'])
def list_sc_fac_api(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    return resp(db.list_sc_fac_items(project_id))


@app.route('/api/projects/<int:project_id>/subcontractors/<int:sc_id>/sc-fac', methods=['GET'])
def get_sc_fac_api(project_id, sc_id):
    fac = db.get_sc_fac(project_id, sc_id)
    if not fac:
        return resp(error='判項不存在或不可結算', status=404)
    return resp(fac)


@app.route('/api/projects/<int:project_id>/subcontractors/<int:sc_id>/sc-fac/pdf', methods=['GET'])
def sc_fac_pdf_api(project_id, sc_id):
    fac = db.get_sc_fac(project_id, sc_id)
    if not fac:
        return resp(error='判項不存在或不可結算', status=404)
    try:
        from sc_fac_pdf import (
            generate_sc_fac_pdf,
            normalize_sc_fac_theme,
            resolve_appendix_pages,
        )
        from flask import Response, request
        import startup
        theme = normalize_sc_fac_theme(request.args.get('theme'))
        print_vo_empty = request.args.get('appendix_vo') == '1'
        print_contra_empty = request.args.get('appendix_contra') == '1'
        include_vo, include_contra = resolve_appendix_pages(
            fac,
            print_vo_empty=print_vo_empty,
            print_contra_empty=print_contra_empty,
        )
        pdf_bytes = generate_sc_fac_pdf(
            fac,
            theme=theme,
            print_appendix_vo_empty=print_vo_empty,
            print_appendix_contra_empty=print_contra_empty,
        )
    except Exception as e:
        return resp(error=f'PDF 生成失敗: {e}', status=500)
    sc_no = (fac.get('header') or {}).get('sc_no') or str(sc_id)
    import re
    safe = re.sub(r'[^\w\-]+', '_', sc_no)
    inline = request.args.get('inline') == '1' or request.args.get('preview') == '1'
    disp = 'inline' if inline else 'attachment'
    return Response(
        pdf_bytes,
        mimetype='application/pdf',
        headers={
            'Content-Disposition': f'{disp}; filename="SC_FAC_{safe}.pdf"',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Pragma': 'no-cache',
            'X-App-Version': startup.APP_VERSION,
            'X-SC-FAC-Theme': theme,
            'X-SC-FAC-Appendix-Vo': '1' if include_vo else '0',
            'X-SC-FAC-Appendix-Contra': '1' if include_contra else '0',
        },
    )


@app.route('/api/projects/<int:project_id>/subcontractors/<int:sc_id>/sc-fac/docx', methods=['GET'])
def sc_fac_docx_api(project_id, sc_id):
    fac = db.get_sc_fac(project_id, sc_id)
    if not fac:
        return resp(error='判項不存在或不可結算', status=404)
    try:
        from sc_fac_docx import generate_sc_fac_docx
        from sc_fac_pdf import normalize_sc_fac_theme
        from flask import Response, request
        theme = normalize_sc_fac_theme(request.args.get('theme'))
        docx_bytes = generate_sc_fac_docx(fac, theme=theme)
    except Exception as e:
        return resp(error=f'Word 生成失敗: {e}', status=500)
    sc_no = (fac.get('header') or {}).get('sc_no') or str(sc_id)
    import re
    safe = re.sub(r'[^\w\-]+', '_', sc_no)
    suffix = '_classic' if theme == 'classic' else ''
    return Response(
        docx_bytes,
        mimetype='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        headers={
            'Content-Disposition': f'attachment; filename="SC_FAC_{safe}{suffix}.docx"',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Pragma': 'no-cache',
        },
    )


@app.route('/api/projects/<int:project_id>/documents', methods=['GET'])
def get_project_documents(project_id):
    category = (request.args.get('doc_category') or '').strip() or None
    return resp(db.get_project_documents(project_id, category))


@app.route('/api/projects/<int:project_id>/documents', methods=['POST'])
def add_project_document(project_id):
    data = request.json or {}
    category = (data.get('doc_category') or '').strip()
    file_path = (data.get('file_path') or '').strip()
    if not category or not file_path:
        return resp(error='缺少 doc_category 或 file_path', status=400)
    from project_cover import PROJECT_DOC_CATEGORIES
    if category not in PROJECT_DOC_CATEGORIES:
        return resp(error='無效的 doc_category', status=400)
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    doc_id = db.add_project_document(
        project_id,
        category,
        file_path,
        data.get('original_filename'),
        data.get('notes'),
    )
    from project_cover import project_doc_iso_mapping
    iso_map = project_doc_iso_mapping(category)
    if iso_map:
        scope, doc_slot = iso_map
        try:
            db.insert_iso_document(
                project_id,
                scope,
                doc_slot,
                file_path,
                data.get('original_filename'),
            )
        except ValueError:
            pass
    try:
        audit_events.audit_docs_add(
            {'doc_category': category, 'original_filename': data.get('original_filename'), 'file_path': file_path},
            project_id,
        )
    except Exception:
        pass
    return resp({'id': doc_id}, status=201)


@app.route('/api/project-documents/<int:doc_id>', methods=['DELETE'])
def delete_project_document(doc_id):
    row = db.get_project_document(doc_id)
    if row:
        from project_cover import project_doc_iso_mapping
        iso_map = project_doc_iso_mapping(row.get('doc_category'))
        if iso_map:
            scope, doc_slot = iso_map
            path = (row.get('file_path') or '').strip()
            conn = db.get_conn()
            try:
                iso_row = conn.execute(
                    """SELECT id FROM iso_document_files
                       WHERE project_id=? AND scope=? AND doc_slot=?
                         AND IFNULL(subcontractor_id, 0)=0 AND file_path=?""",
                    (row['project_id'], scope, doc_slot, path),
                ).fetchone()
                if iso_row:
                    iso_full = db.get_iso_document(iso_row['id'])
                    db.delete_iso_document(iso_row['id'], archive=False)
                    if iso_full:
                        _remove_iso_upload_file(iso_full.get('file_path'))
            finally:
                conn.close()
    db.delete_project_document(doc_id)
    try:
        if row:
            audit_events.audit_docs_delete(row)
    except Exception:
        pass
    return resp({'message': '已刪除'})


# ─── ISO Documents API ──────────────────────────────────────────────────

def _iso_project_upload_dir(project_id):
    """ISO 附件目錄：uploads/iso/{project_code}/"""
    p = db.get_project(project_id)
    code = db.iso_safe_project_code(p.get('project_code') if p else None)
    subdir = os.path.join(UPLOAD_DIR, 'iso', code)
    os.makedirs(subdir, exist_ok=True)
    return subdir, f'iso/{code}'


def _remove_iso_upload_file(rel_path):
    """刪除 uploads 實體檔（無其他 ISO 紀錄引用時）。"""
    rel_path = (rel_path or '').strip()
    if not rel_path or db.iso_upload_path_referenced(rel_path):
        return False
    disk = _resolve_upload_disk_path(rel_path)
    if not disk:
        return False
    try:
        os.remove(disk)
        return True
    except OSError:
        return False


@app.route('/api/projects/<int:project_id>/contract-calc', methods=['GET'])
def project_contract_calc(project_id):
    """合約金額結算。不組糧期、不等 ISO。"""
    calc = db.get_contract_calc(project_id)
    if calc is None:
        return resp(error='項目不存在', status=404)
    return resp(calc)


@app.route('/api/projects/<int:project_id>/dashboard-overview', methods=['GET'])
def project_dashboard_overview(project_id):
    """項目概覽：lite 只取主合約／LOA 與 SOT／SOR、FAC。結算表另走 contract-calc。"""
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    lite = request.args.get('lite') in ('1', 'true', 'yes')
    if lite:
        overview = db.get_iso_overview_bundle(project_id)
        if not overview:
            return resp(error='項目不存在', status=404)
        return resp({
            'iso_board': {
                'main_files': overview['main_files'],
                'subcontractors': [],
            },
            'documents': overview['documents'],
            'main_con_fac': db.get_main_con_fac(project_id),
            'report_summary': None,
        })
    board = db.get_iso_documents_board(project_id)
    if not board:
        return resp(error='項目不存在', status=404)
    payload = {
        'iso_board': board,
        'documents': db.get_project_documents(project_id),
        'main_con_fac': db.get_main_con_fac(project_id),
    }
    summary = db.get_project_summary(project_id)
    if not summary:
        return resp(error='項目不存在', status=404)
    payload['report_summary'] = summary
    return resp(payload)


@app.route('/api/projects/<int:project_id>/iso-documents', methods=['GET'])
def get_iso_documents(project_id):
    part = (request.args.get('part') or 'full').strip()
    if part == 'main':
        board = db.get_iso_documents_main(project_id)
    elif part == 'sc':
        offset = max(request.args.get('offset', 0, type=int) or 0, 0)
        limit = request.args.get('limit', 8, type=int) or 8
        board = db.get_iso_documents_sc_batch(project_id, offset, limit)
    else:
        board = db.get_iso_documents_board(project_id)
    if not board:
        return resp(error='項目不存在', status=404)
    return resp(board)


@app.route('/api/projects/<int:project_id>/iso-documents', methods=['POST'])
def upsert_iso_document(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    data = request.json or {}
    scope = (data.get('scope') or '').strip()
    doc_slot = (data.get('doc_slot') or '').strip()
    file_path = (data.get('file_path') or '').strip()
    if not scope or not doc_slot or not file_path:
        return resp(error='缺少 scope、doc_slot 或 file_path', status=400)
    try:
        row = db.upsert_iso_document(
            project_id,
            scope,
            doc_slot,
            file_path,
            data.get('original_filename'),
            data.get('subcontractor_id'),
        )
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_iso_upload(
            row, project_id, data.get('original_filename') or file_path,
        )
    except Exception:
        pass
    return resp(row, status=201)


@app.route('/api/projects/<int:project_id>/iso-documents/upload', methods=['POST'])
def upload_iso_document(project_id):
    """上傳 ISO 附件（PDF/圖片）並寫入槽位"""
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳 PDF/PNG/JPG）', status=400)

    scope = (request.form.get('scope') or '').strip()
    doc_slot = (request.form.get('doc_slot') or '').strip()
    sc_id_raw = request.form.get('subcontractor_id')
    subcontractor_id = int(sc_id_raw) if sc_id_raw else None

    subdir, rel_prefix = _iso_project_upload_dir(project_id)
    unique_name = db.iso_disk_filename(file.filename, dest_dir=subdir)
    rel_path = f"{rel_prefix}/{unique_name}"
    save_path = os.path.join(UPLOAD_DIR, rel_path.replace('/', os.sep))
    file.save(save_path)

    try:
        row = db.insert_iso_document(
            project_id, scope, doc_slot, rel_path, file.filename, subcontractor_id,
            storage_type='file',
        )
    except ValueError as e:
        try:
            os.remove(save_path)
        except OSError:
            pass
        return resp(error=str(e), status=400)

    try:
        audit_events.audit_iso_upload(row, project_id, file.filename)
    except Exception:
        pass
    return resp(row)


@app.route('/api/projects/<int:project_id>/iso-documents/link', methods=['POST'])
def iso_document_link(project_id):
    """只填 SharePoint / 內網連結（不上傳本地副本）"""
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    data = request.json or {}
    scope = (data.get('scope') or '').strip()
    doc_slot = (data.get('doc_slot') or '').strip()
    external_url = (data.get('external_url') or '').strip()
    sc_id_raw = data.get('subcontractor_id')
    subcontractor_id = int(sc_id_raw) if sc_id_raw else None
    if not scope or not doc_slot or not external_url:
        return resp(error='缺少 scope、doc_slot 或 external_url', status=400)
    try:
        row = db.insert_iso_document(
            project_id, scope, doc_slot, '',
            data.get('link_label') or data.get('original_filename'),
            subcontractor_id,
            external_url=external_url,
            storage_type='link',
            link_label=data.get('link_label'),
        )
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_iso_link(row, project_id, external_url)
    except Exception:
        pass
    return resp(row, status=201)


@app.route('/api/projects/<int:project_id>/iso-documents/versions', methods=['GET'])
def iso_document_versions(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    scope = (request.args.get('scope') or '').strip()
    doc_slot = (request.args.get('doc_slot') or '').strip()
    sc_id_raw = request.args.get('subcontractor_id')
    subcontractor_id = int(sc_id_raw) if sc_id_raw else None
    if not scope or not doc_slot:
        return resp(error='缺少 scope 或 doc_slot', status=400)
    versions = db.list_iso_document_versions(project_id, scope, doc_slot, subcontractor_id)
    return resp({'versions': versions})


@app.route('/api/iso-documents/<int:doc_id>', methods=['DELETE'])
def delete_iso_document(doc_id):
    existing = db.get_iso_document(doc_id)
    if not existing:
        return resp(error='附件不存在', status=404)
    storage = (existing.get('storage_type') or 'file').strip().lower()
    file_path = (existing.get('file_path') or '').strip()
    db.delete_iso_document(doc_id, archive=False)
    file_removed = (
        storage == 'file'
        and file_path
        and _remove_iso_upload_file(file_path)
    )
    try:
        audit_events.audit_iso_delete(existing, existing.get('project_id'))
    except Exception:
        pass
    return resp({'message': '已刪除', 'file_removed': file_removed})


@app.route('/api/projects/<int:project_id>/iso-meta', methods=['PATCH'])
def patch_iso_meta(project_id):
    proj = db.get_project(project_id)
    if not proj:
        return resp(error='項目不存在', status=404)
    data = request.json or {}
    if 'supplemental_contract_amount' in data:
        old_amt = proj.get('supplemental_contract_amount')
        new_amt = data.get('supplemental_contract_amount')
        db.update_iso_supplemental_amount(project_id, new_amt)
        try:
            audit_events.audit_iso_meta_amount(project_id, old_amt, new_amt)
        except Exception:
            pass
    board = db.get_iso_documents_board(project_id)
    return resp(board)


# ─── Subcontractors API ─────────────────────────────────────────────────
@app.route('/api/projects/<int:project_id>/subcontractors', methods=['GET'])
def get_subcontractors(project_id):
    return resp(db.get_subcontractors(project_id))


@app.route('/api/subcontractors', methods=['POST'])
def create_subcontractor():
    data = request.json or {}
    if not data.get('project_id') or not data.get('sc_no'):
        return resp(error='缺少必填欄位', status=400)
    data.setdefault('quotation_no', None)
    data.setdefault('company_name_en', None)
    data.setdefault('company_name_zh', None)
    data.setdefault('description', None)
    data.setdefault('contract_amount', 0)
    data.setdefault('payment_note', None)
    data.setdefault('oa_status', None)
    data.setdefault('oa_ref', None)
    data.setdefault('oa_no', None)
    data.setdefault('quotation_saved', None)
    data.setdefault('quotation_date', None)
    data.setdefault('oa_date', None)
    data.setdefault('is_excluded', 0)
    data.setdefault('contract_sum', data.get('contract_amount') or 0)
    data.setdefault('vo_amount', 0)
    data.setdefault('sc_entry_type', 'quotation')
    data.setdefault('retention_sum', None)
    data.setdefault('sub_contract_no', None)
    from sc_contract_ref import (
        apply_resolved_ms_c_to_payload,
        normalize_ms_c_input,
        validate_ms_c_input,
    )
    ok, msg = validate_ms_c_input(data.get('sub_contract_no'))
    if not ok:
        return resp(error=msg, status=400)
    data['sub_contract_no'] = normalize_ms_c_input(data.get('sub_contract_no'))
    ms_c_suggestion = None
    if not data.get('sub_contract_no'):
        project = db.get_project(data['project_id'])
        all_scs = db.get_subcontractors(data['project_id']) if project else []
        if project:
            ms_c_suggestion = apply_resolved_ms_c_to_payload(project, data, all_scs)
    if data.get('contract_sum') is not None or data.get('vo_amount') is not None:
        data['contract_amount'] = float(data.get('contract_sum') or 0) + float(data.get('vo_amount') or 0)
    from sc_ref import derive_parent_sc_no
    data.setdefault('parent_sc_no', derive_parent_sc_no(data.get('sc_no')))
    ocr_id = data.pop('ocr_id', None)
    data['ocr_id'] = ocr_id
    sc_before = db.get_subcontractor_by_sc_no(data['project_id'], data['sc_no'])
    sc_id = db.upsert_subcontractor(data)
    db.merge_registry_from_subcontractor(data['project_id'], data)
    if ocr_id:
        db.link_ocr_extraction(ocr_id, project_id=data['project_id'], sc_id=sc_id, doc_type='quotation')
    try:
        sc_after = db.get_subcontractor(sc_id)
        audit_events.audit_sc_upsert(sc_id, sc_before, sc_after, created=not sc_before)
    except Exception:
        pass
    return resp({
        'id': sc_id,
        'sub_contract_no': data.get('sub_contract_no'),
        'ms_c_suggestion': ms_c_suggestion,
    }, status=201)


@app.route('/api/subcontractors/<int:sc_id>', methods=['GET'])
def get_subcontractor(sc_id):
    sc = db.get_subcontractor(sc_id)
    if not sc:
        return resp(error='合同項目不存在', status=404)
    sc['documents'] = db.get_sc_documents(sc_id)
    return resp(sc)


@app.route('/api/files/upload', methods=['POST'])
def upload_file():
    """上傳 PDF/圖片至伺服器（不跑 OCR）"""
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳 PDF/PNG/JPG）', status=400)

    _save_path, rel = _save_uploaded_file('misc', file, detail_slug='generic')
    return resp({'pdf_path': rel, 'filename': file.filename})


@app.route('/api/subcontractors/<int:sc_id>/quotation-pdf', methods=['POST'])
def upload_sc_quotation_pdf(sc_id):
    """編輯合同時直接上傳報價 PDF（不跑 OCR）"""
    sc = db.get_subcontractor(sc_id)
    if not sc:
        return resp(error='合同項目不存在', status=404)
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳 PDF/PNG/JPG）', status=400)

    project = db.get_project(sc.get('project_id'))
    code = db.iso_safe_project_code(project.get('project_code') if project else None)
    sc_tag = upload_slug(sc.get('sc_no') or sc_id)
    _save_path, rel = _save_uploaded_file(
        'quotations', file, project_code=code, detail_slug=sc_tag,
    )
    db.attach_quotation_pdf(sc_id, rel, original_filename=file.filename)
    return resp({
        'pdf_path': rel,
        'filename': file.filename,
        'message': '報價 PDF 已上傳',
    })


@app.route('/api/subcontractors/<int:sc_id>', methods=['DELETE'])
def delete_subcontractor(sc_id):
    before = db.get_subcontractor(sc_id)
    if not before:
        return resp(error='合同項目不存在', status=404)
    db.delete_subcontractor(sc_id)
    try:
        audit_events.audit_sc_delete(before)
    except Exception:
        pass
    return resp({'message': '已刪除'})


# ─── Payment Records API ────────────────────────────────────────────────
@app.route('/api/projects/<int:project_id>/payments', methods=['GET'])
def get_payments(project_id):
    filters = {
        'sc_no': request.args.get('sc_no'),
        'sc_group': request.args.get('sc_group'),
        'search': request.args.get('search'),
    }
    return resp(db.get_payments(project_id, filters))


@app.route('/api/payments', methods=['POST'])
def create_payment():
    data = request.json or {}
    if not data.get('project_id'):
        return resp(error='缺少project_id', status=400)
    # 填充預設值
    for f in ['sc_id', 'seq_no', 'invoice_date', 'invoice_no', 'quotation_no',
              'sc_no', 'company_name_en', 'company_name_zh', 'description',
              'oa_ref', 'oa_no', 'mc_ip_no', 'bc_to_sub', 'sub_ip_no',
              'remark', 'pdf_path', 'ocr_status', 'payment_type',
              'deduction_ids_json', 'vo_ids_json', 'interim_cert_json']:
        data.setdefault(f, None)
    for f in ['contract_amount', 'paid_amount', 'remainder_amount', 'backcharge_amount', 'deduction_total']:
        data.setdefault(f, 0)
    if not data.get('payment_type'):
        data['payment_type'] = 'normal'
    ocr_id = data.pop('ocr_id', None)
    data['ocr_id'] = ocr_id
    try:
        new_id = db.create_payment(data)
    except ValueError as e:
        return resp(error=str(e), status=409)
    if ocr_id:
        db.link_ocr_extraction(
            ocr_id, project_id=data['project_id'], sc_id=data.get('sc_id'),
            payment_id=new_id, doc_type='invoice',
        )
    try:
        audit_events.audit_payment_create(new_id)
    except Exception:
        pass
    return resp({'id': new_id}, status=201)


@app.route('/api/payments/<int:payment_id>', methods=['GET'])
def get_payment(payment_id):
    payment = db.get_payment(payment_id)
    if not payment:
        return resp(error='記錄不存在', status=404)
    return resp(payment)


@app.route('/api/payments/<int:payment_id>', methods=['PUT'])
def update_payment(payment_id):
    data = request.json or {}
    for f in ['invoice_date', 'invoice_no', 'quotation_no', 'sc_no',
              'company_name_en', 'company_name_zh', 'description',
              'oa_ref', 'oa_no', 'mc_ip_no', 'bc_to_sub', 'sub_ip_no', 'remark', 'payment_type',
              'deduction_ids_json', 'vo_ids_json', 'interim_cert_json']:
        data.setdefault(f, None)
    for f in ['contract_amount', 'paid_amount', 'remainder_amount', 'backcharge_amount', 'deduction_total']:
        data.setdefault(f, 0)
    if not data.get('payment_type'):
        data['payment_type'] = 'normal'
    before = db.get_payment(payment_id)
    if not before:
        return resp(error='記錄不存在', status=404)
    try:
        db.update_payment(payment_id, data)
    except ValueError as e:
        msg = str(e)
        status = 409 if '發票號' in msg and '已存在' in msg else 400
        return resp(error=msg, status=status)
    try:
        audit_events.audit_payment_update(payment_id, before, data)
    except Exception:
        pass
    return resp({'message': '已更新'})


@app.route('/api/payments/<int:payment_id>/withdraw', methods=['POST'])
def withdraw_interim_cert(payment_id):
    try:
        db.revoke_interim_cert(payment_id)
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_payment_message(payment_id, 'withdraw')
    except Exception:
        pass
    return resp({'message': '已還原至提交前'})


@app.route('/api/payments/<int:payment_id>/restore', methods=['POST'])
def restore_interim_cert(payment_id):
    try:
        db.restore_interim_cert(payment_id)
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_payment_message(payment_id, 'restore')
    except Exception:
        pass
    return resp({'message': '已還原計算書'})


@app.route('/api/payments/<int:payment_id>', methods=['DELETE'])
def delete_payment(payment_id):
    before = db.get_payment(payment_id)
    if not before:
        return resp(error='記錄不存在', status=404)
    try:
        db.delete_payment(payment_id)
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_payment_delete(before)
    except Exception:
        pass
    return resp({'message': '已刪除'})


@app.route('/api/sc-vo-templates', methods=['GET'])
def sc_vo_templates_api():
    from sc_vo_templates import all_templates, list_all_templates
    if request.args.get('manage') in ('1', 'true', 'yes'):
        return resp(list_all_templates(include_inactive=True))
    return resp(all_templates())


@app.route('/api/sc-vo-templates', methods=['POST'])
def create_sc_vo_template_api():
    data = request.get_json(silent=True) or {}
    try:
        row = db.upsert_sc_vo_template_catalog(data)
        from sc_vo_templates import invalidate_template_cache
        invalidate_template_cache()
        return resp(row, status=201)
    except ValueError as e:
        return resp(error=str(e), status=400)


@app.route('/api/sc-vo-templates/<code>', methods=['PUT'])
def update_sc_vo_template_api(code):
    data = request.get_json(silent=True) or {}
    data['code'] = code
    try:
        row = db.upsert_sc_vo_template_catalog(data)
        return resp(row)
    except ValueError as e:
        return resp(error=str(e), status=400)


@app.route('/api/sc-vo-templates/<code>', methods=['DELETE'])
def delete_sc_vo_template_api(code):
    try:
        db.delete_sc_vo_template_catalog(code)
        return resp({'message': '已刪除'})
    except ValueError as e:
        return resp(error=str(e), status=400)


@app.route('/api/projects/<int:project_id>/sc-vo-records', methods=['GET'])
def get_sc_vo_records_api(project_id):
    sc_no = request.args.get('sc_no')
    unapplied = request.args.get('unapplied') in ('1', 'true', 'yes')
    record_type = request.args.get('record_type')
    scope = (request.args.get('scope') or '').strip().lower()
    if scope and scope not in (db.SVR_SCOPE_MAIN, db.SVR_SCOPE_SUBCONTRACTOR):
        return resp(error='scope 須為 main 或 subcontractor', status=400)
    rows = db.get_sc_vo_records(
        project_id, sc_no=sc_no, unapplied_only=unapplied,
        scope=scope or None,
    )
    if record_type:
        rows = [r for r in rows if r.get('record_type') == record_type]
    return resp(rows)


@app.route('/api/projects/<int:project_id>/sc-vo-records/next-ref', methods=['GET'])
def suggest_sc_vo_ref_api(project_id):
    sc_no = (request.args.get('sc_no') or '').strip()
    record_type = request.args.get('record_type') or 'vo'
    if not sc_no:
        return resp(error='缺少判項編號', status=400)
    if record_type not in ('vo', 'deduction'):
        return resp(error='record_type 須為 vo 或 deduction', status=400)
    exclude_id = request.args.get('exclude_id', type=int)
    ref_no = db.suggest_next_svr_ref_no(project_id, sc_no, record_type, exclude_id=exclude_id)
    return resp({'ref_no': ref_no, 'sc_no': sc_no, 'record_type': record_type})


@app.route('/api/projects/<int:project_id>/sc-vo-records', methods=['POST'])
def create_sc_vo_record_api(project_id):
    data = request.json or {}
    scope = (data.get('scope') or db.SVR_SCOPE_SUBCONTRACTOR).strip().lower()
    if scope == db.SVR_SCOPE_MAIN:
        data['scope'] = db.SVR_SCOPE_MAIN
        data['sc_no'] = db.SVR_MAIN_SC_NO
        proj = db.get_project(project_id)
        if proj and not data.get('company_name_en') and not data.get('company_name_zh'):
            data['company_name_en'] = proj.get('client') or proj.get('main_contractor')
            data['company_name_zh'] = proj.get('client') or proj.get('main_contractor')
    elif not data.get('sc_no'):
        return resp(error='缺少判項編號', status=400)
    data['project_id'] = project_id
    sc = db.get_subcontractor_by_sc_no(project_id, data.get('sc_no')) if data.get('sc_no') != db.SVR_MAIN_SC_NO else None
    if sc:
        data['sc_id'] = sc['id']
    try:
        new_id = db.create_sc_vo_record(data)
    except Exception as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_vo_create(new_id)
    except Exception:
        pass
    return resp({'id': new_id}, status=201)


@app.route('/api/sc-vo-records/<int:record_id>', methods=['GET'])
def get_sc_vo_record_api(record_id):
    row = db.get_sc_vo_record(record_id)
    if not row:
        return resp(error='記錄不存在', status=404)
    return resp(row)


@app.route('/api/sc-vo-records/<int:record_id>', methods=['PUT'])
def update_sc_vo_record_api(record_id):
    data = request.json or {}
    before = db.get_sc_vo_record(record_id)
    if not before:
        return resp(error='記錄不存在', status=404)
    ok = db.update_sc_vo_record(record_id, data)
    if not ok:
        return resp(error='記錄不存在', status=404)
    try:
        audit_events.audit_vo_update(record_id, before, data)
    except Exception:
        pass
    return resp({'message': '已更新'})


@app.route('/api/sc-vo-records/<int:record_id>', methods=['DELETE'])
def delete_sc_vo_record_api(record_id):
    before = db.get_sc_vo_record(record_id)
    try:
        ok = db.delete_sc_vo_record(record_id)
    except ValueError as e:
        return resp(error=str(e), status=400)
    if not ok:
        return resp(error='記錄不存在', status=404)
    try:
        audit_events.audit_vo_delete(before)
    except Exception:
        pass
    return resp({'message': '已刪除'})


@app.route('/api/sc-vo-records/<int:record_id>/upload', methods=['POST'])
def upload_sc_vo_attachment(record_id):
    row = db.get_sc_vo_record(record_id)
    if not row:
        return resp(error='記錄不存在', status=404)
    att_type = (request.form.get('type') or '').strip().lower()
    if att_type not in ('approval', 'quotation', 'deduction', 'engineering_order'):
        return resp(error='type 須為 approval、quotation、deduction 或 engineering_order', status=400)
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳 PDF/PNG/JPG）', status=400)
    project = db.get_project(row.get('project_id'))
    code = db.iso_safe_project_code(project.get('project_code') if project else None)
    save_path, rel = _save_uploaded_file(
        'sc-vo',
        file,
        project_code=code,
        detail_slug=f'VO{record_id}_{att_type}',
    )
    old_path = {
        'approval': row.get('approval_attachment'),
        'quotation': row.get('quotation_attachment'),
        'deduction': row.get('deduction_attachment'),
        'engineering_order': row.get('engineering_order_attachment'),
    }.get(att_type)
    if old_path:
        old_full = os.path.join(UPLOAD_DIR, old_path.replace('/', os.sep))
        if os.path.isfile(old_full):
            try:
                os.remove(old_full)
            except OSError:
                pass
    db.update_sc_vo_attachment(record_id, att_type, rel, file.filename)
    try:
        audit_events.audit_vo_upload(record_id, att_type, file.filename)
    except Exception:
        pass
    return resp({
        'path': rel,
        'filename': file.filename,
        'type': att_type,
        'message': '已上傳',
    })


@app.route('/api/payments/interim-cert/model', methods=['POST'])
def interim_cert_model_api():
    from interim_cert_report import enrich_interim_cert_payload, build_interim_cert_model
    enriched = enrich_interim_cert_payload(request.json or {})
    return resp(enriched.get('model') or build_interim_cert_model(enriched))


@app.route('/api/payments/interim-cert/pdf', methods=['POST'])
def interim_cert_pdf_preview():
    """計算書 PDF（預覽／下載，可不帶 payment id）"""
    data = request.json or {}
    try:
        from interim_cert_report import generate_interim_cert_pdf
        pdf_bytes = generate_interim_cert_pdf(data)
    except Exception as e:
        return resp(error=f'PDF 生成失敗: {e}', status=500)
    buf = BytesIO(pdf_bytes)
    buf.seek(0)
    code = (data.get('project') or {}).get('project_code') or 'cert'
    fname = f'InterimCert_{code}_{datetime.now().strftime("%Y%m%d")}.pdf'
    return send_file(buf, mimetype='application/pdf', as_attachment=True, download_name=fname)


@app.route('/api/payments/interim-cert/xlsx', methods=['POST'])
def interim_cert_xlsx_preview():
    """計算書 Excel（對齊 QS 範本）"""
    data = request.json or {}
    try:
        from interim_cert_report import generate_interim_cert_xlsx
        xlsx_bytes = generate_interim_cert_xlsx(data)
    except Exception as e:
        return resp(error=f'Excel 生成失敗: {e}', status=500)
    buf = BytesIO(xlsx_bytes)
    buf.seek(0)
    code = (data.get('project') or {}).get('project_code') or 'cert'
    fname = f'InterimCert_{code}_{datetime.now().strftime("%Y%m%d")}.xlsx'
    return send_file(
        buf,
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name=fname,
    )


@app.route('/api/payments/interim-cert/docx', methods=['POST'])
def interim_cert_docx_preview():
    """計算書 Word（對齊 PDF 版面，供改完交回調格式）"""
    data = request.json or {}
    try:
        from interim_cert_report import generate_interim_cert_docx
        docx_bytes = generate_interim_cert_docx(data)
    except Exception as e:
        return resp(error=f'Word 生成失敗: {e}', status=500)
    buf = BytesIO(docx_bytes)
    buf.seek(0)
    code = (data.get('project') or {}).get('project_code') or 'cert'
    fname = f'InterimCert_{code}_{datetime.now().strftime("%Y%m%d")}.docx'
    return send_file(
        buf,
        mimetype='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        as_attachment=True,
        download_name=fname,
    )


@app.route('/api/payments/<int:payment_id>/interim-cert/pdf', methods=['GET'])
def interim_cert_pdf_saved(payment_id):
    payment = db.get_payment(payment_id)
    if not payment:
        return resp(error='記錄不存在', status=404)
    cert = payment.get('interim_cert')
    if not cert and payment.get('interim_cert_json'):
        import json
        try:
            cert = json.loads(payment['interim_cert_json'])
        except json.JSONDecodeError:
            cert = None
    if not cert:
        project = db.get_project(payment['project_id'])
        cert = {
            'project': dict(project) if project else {},
            'sc_no': payment.get('sc_no'),
            'company_en': payment.get('company_name_en'),
            'company_zh': payment.get('company_name_zh'),
            'invoice_no': payment.get('invoice_no'),
            'invoice_date': payment.get('invoice_date'),
            'description': payment.get('description'),
            'contract_amount': payment.get('contract_amount'),
            'paid_amount': payment.get('paid_amount'),
            'remainder_amount': payment.get('remainder_amount'),
            'deduction_total': payment.get('deduction_total'),
            'deductions': [],
        }
    try:
        from interim_cert_report import generate_interim_cert_pdf
        pdf_bytes = generate_interim_cert_pdf(cert)
    except Exception as e:
        return resp(error=f'PDF 生成失敗: {e}', status=500)
    buf = BytesIO(pdf_bytes)
    buf.seek(0)
    code = (cert.get('project') or {}).get('project_code') or 'cert'
    fname = f'InterimCert_{code}_{payment_id}.pdf'
    return send_file(buf, mimetype='application/pdf', as_attachment=True, download_name=fname)


# ─── OCR API ────────────────────────────────────────────────
@app.route('/api/ocr/engines', methods=['GET'])
def ocr_engines():
    """返回可用OCR引擎列表"""
    from ocr_processor import get_available_engines
    return resp({'engines': get_available_engines(
        quark_client_id=db.get_setting('quark_client_id'),
        quark_client_key=db.get_setting('quark_client_key'),
        quark_api_key=db.get_setting('quark_api_key'),
        gemini_api_key=db.get_setting('gemini_api_key'),
    )})


@app.route('/api/ocr/upload', methods=['POST'])
def ocr_upload():
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)

    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳PDF/PNG/JPG）', status=400)

    project_id = request.form.get('project_id', type=int)
    ocr_project_code = None
    if project_id:
        project = db.get_project(project_id)
        if project:
            ocr_project_code = project.get('project_code')
    save_path, rel = _save_uploaded_file('ocr', file, project_code=ocr_project_code)

    api_key = db.get_setting('gemini_api_key') or None
    quark_id = db.get_setting('quark_client_id') or None
    quark_key = db.get_setting('quark_client_key') or None
    quark_scene_key = db.get_setting('quark_api_key') or None
    ocr_mode = db.get_setting('ocr_mode', 'auto') or 'auto'

    # 執行OCR
    try:
        extracted, raw_text, method, error = process_pdf(
            save_path, api_key,
            quark_client_id=quark_id,
            quark_client_key=quark_key,
            quark_api_key=quark_scene_key,
            ocr_mode=ocr_mode,
            original_filename=file.filename,
        )
    except Exception as e:
        return resp(error=f'OCR處理錯誤: {str(e)}', status=500)

    ocr_failed = method == 'failed'

    # 儲存OCR記錄（每次上傳均保留 PDF 路徑）
    ocr_id = db.save_ocr_extraction(
        payment_id=None,
        filename=rel,
        raw_text=raw_text or '',
        extracted_json=extracted or {},
        confidence='high' if method in (
            'gemini', 'quark_handwritten', 'quark_general', 'quark_invoice') else 'medium',
        status='failed' if ocr_failed else 'success',
        project_id=project_id,
        doc_type='scan',
    )

    if ocr_failed:
        return resp(
            error=error or '無法識別文件，請手動輸入或更換檔案',
            status=422,
        )

    from ocr_processor import enrich_extracted_result
    extracted = enrich_extracted_result(extracted or {}, raw_text or '')

    return resp({
        'ocr_id': ocr_id,
        'method': method,
        'filename': file.filename,
        'pdf_path': rel,
        'extracted': extracted,
        'raw_text': (raw_text or '')[:2000],  # 限制回傳長度
        'error': error,
    })


@app.route('/api/projects/<int:project_id>/ocr/suggest-sc', methods=['POST'])
def ocr_suggest_sc(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    hints = request.json or {}
    return resp(db.suggest_sc_matches(project_id, hints))


@app.route('/api/projects/<int:project_id>/ocr/next-sc', methods=['POST'])
def ocr_next_sc(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    body = request.json or {}
    prefix = (body.get('prefix') or 'SC').strip().upper()
    company = (body.get('company') or '').strip()
    return resp(db.suggest_next_sc_number(project_id, prefix, company))


@app.route('/api/projects/<int:project_id>/payments/check-invoice', methods=['GET'])
def check_invoice_duplicate(project_id):
    invoice_no = request.args.get('invoice_no', '').strip()
    if not invoice_no:
        return resp({'exists': False})
    existing = db.payment_invoice_exists(project_id, invoice_no)
    return resp({'exists': bool(existing), 'payment': existing})


def _resolve_upload_disk_path(filepath):
    """DB 路徑 → 磁碟檔；備份遷移時中文前綴可能缺失，以 _YYYYMMDD_<uid> 尾碼對齊。"""
    filepath = to_upload_relpath(filepath, UPLOAD_DIR) or ''
    filepath = filepath.replace('\\', '/')
    if not filepath or '..' in filepath.split('/') or filepath.startswith('/'):
        return None
    safe_parts = [os.path.basename(p) for p in filepath.split('/') if p]
    if not safe_parts:
        return None
    path = os.path.join(UPLOAD_DIR, *safe_parts)
    if os.path.isfile(path):
        return path
    fname = safe_parts[-1]
    uid_m = re.search(r'_([a-f0-9]{8})\.([A-Za-z0-9]+)$', fname)
    if not uid_m or len(safe_parts) < 2:
        return None
    uid, ext = uid_m.group(1).lower(), uid_m.group(2).lower()
    dir_path = os.path.join(UPLOAD_DIR, *safe_parts[:-1])
    if not os.path.isdir(dir_path):
        return None
    needle = f'_{uid}.{ext}'

    def _scan(folder):
        try:
            names = os.listdir(folder)
        except OSError:
            return None
        for alt in names:
            if needle not in alt.lower():
                continue
            candidate = os.path.join(folder, alt)
            if os.path.isfile(candidate):
                return candidate
        return None

    found = _scan(dir_path)
    if found:
        return found
    pax = os.path.join(dir_path, 'PaxHeaders.0')
    if os.path.isdir(pax):
        return _scan(pax)
    return None


@app.route('/api/uploads/<path:filepath>')
def serve_upload(filepath):
    """提供上傳文件（PDF/圖片），供瀏覽器內嵌預覽；支援子目錄如 iso/{project_code}/"""
    path = _resolve_upload_disk_path(filepath)
    if not path:
        return jsonify({'success': False, 'error': '文件不存在'}), 404
    safe_parts = [os.path.basename(p) for p in filepath.replace('\\', '/').split('/') if p]
    safe = safe_parts[-1]
    ext = safe.rsplit('.', 1)[-1].lower() if '.' in safe else ''
    mime = {
        'pdf': 'application/pdf',
        'png': 'image/png',
        'jpg': 'image/jpeg',
        'jpeg': 'image/jpeg',
        'gif': 'image/gif',
        'webp': 'image/webp',
    }.get(ext, 'application/octet-stream')
    return send_file(path, mimetype=mime, as_attachment=False, download_name=safe)


@app.route('/api/projects/<int:project_id>/interim-payments', methods=['GET'])
def get_interim_payments_api(project_id):
    part = (request.args.get('part') or 'full').strip().lower()
    summary = db.get_ip_period_summary(project_id, part=part)
    if summary is None:
        return resp(error='項目不存在', status=404)
    return resp(summary)


@app.route('/api/projects/<int:project_id>/ip-reconciliation', methods=['GET'])
def project_ip_reconciliation(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    return resp(db.get_ip_reconciliation(project_id=project_id))


@app.route('/api/projects/<int:project_id>/ip-sc-drilldown', methods=['GET'])
def ip_sc_drilldown(project_id):
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    ip_no = request.args.get('ip_no', '').strip()
    sc_no = request.args.get('sc_no', '').strip()
    if not ip_no or not sc_no:
        return resp(error='缺少 ip_no 或 sc_no', status=400)
    return resp(db.get_ip_sc_drilldown(project_id, ip_no, sc_no))


@app.route('/api/projects/<int:project_id>/interim-payments/meta', methods=['PUT'])
def update_ip_meta(project_id):
    data = request.json or {}
    proj = db.get_project(project_id)
    if not proj:
        return resp(error='項目不存在', status=404)
    db.update_ip_period_meta(project_id, data)
    try:
        audit_events.audit_ip_meta_update(project_id, proj, data)
    except Exception:
        pass
    return resp(db.get_ip_period_summary(project_id))


@app.route('/api/interim-payments', methods=['POST'])
def create_interim_payment():
    data = request.json or {}
    if not data.get('project_id') or not data.get('ip_no'):
        return resp(error='缺少 project_id 或 ip_no', status=400)
    for f in ['applied_date', 'certificate_date', 'subcon_cert_date', 'receipt_date']:
        data.setdefault(f, None)
    for f in ['application_amount', 'certified_income', 'subcon_paid']:
        data.setdefault(f, 0)
    for f in ['receipt_method', 'receipt_cheque_no', 'receipt_bank', 'receipt_note']:
        data.setdefault(f, None)
    if 'receipt_records' not in data:
        data['receipt_records'] = None
    data.setdefault('seq_no', 0)
    ip_id = db.upsert_interim_payment(data)
    try:
        audit_events.audit_ip_create(ip_id)
    except Exception:
        pass
    return resp({'id': ip_id, 'summary': db.get_ip_period_summary(data['project_id'])}, status=201)


@app.route('/api/interim-payments/<int:ip_id>', methods=['GET'])
def get_interim_payment_api(ip_id):
    row = db.get_interim_payment(ip_id)
    if not row:
        return resp(error='糧期記錄不存在', status=404)
    return resp(row)


@app.route('/api/interim-payments/<int:ip_id>', methods=['PUT'])
def update_interim_payment(ip_id):
    data = request.json or {}
    existing = db.get_interim_payment(ip_id)
    if not existing:
        return resp(error='糧期記錄不存在', status=404)
    data['id'] = ip_id
    data['project_id'] = existing['project_id']
    if not data.get('ip_no'):
        data['ip_no'] = existing['ip_no']
    for f in ['applied_date', 'certificate_date', 'subcon_cert_date', 'receipt_date']:
        data.setdefault(f, None)
    for f in ['application_amount', 'certified_income', 'subcon_paid', 'seq_no']:
        data.setdefault(f, existing.get(f) or 0)
    for f in ['receipt_method', 'receipt_cheque_no', 'receipt_bank', 'receipt_note']:
        if f not in data:
            data[f] = existing.get(f)
    if 'receipt_records' not in data:
        data['receipt_records'] = existing.get('receipt_records')
    before = dict(existing)
    db.upsert_interim_payment(data)
    try:
        audit_events.audit_ip_update(ip_id, before, data)
    except Exception:
        pass
    return resp({'summary': db.get_ip_period_summary(existing['project_id'])})


@app.route('/api/interim-payments/<int:ip_id>/receipt-attachment', methods=['POST'])
def upload_ip_receipt_attachment(ip_id):
    """上傳糧期收款支票／過數附件（PDF/圖片）"""
    existing = db.get_interim_payment(ip_id)
    if not existing:
        return resp(error='糧期記錄不存在', status=404)
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳 PDF/PNG/JPG）', status=400)

    project = db.get_project(existing.get('project_id'))
    code = db.iso_safe_project_code(project.get('project_code') if project else None)
    ip_no = existing.get('ip_no') or ip_id
    _save_path, rel = _save_uploaded_file(
        'ip', file, project_code=code, detail_slug=f'IP{ip_no}_receipt',
    )
    record_index = request.form.get('record_index', request.args.get('record_index', 0))
    try:
        record_index = int(record_index or 0)
    except (TypeError, ValueError):
        record_index = 0
    db.set_ip_receipt_attachment(ip_id, rel, file.filename, record_index=record_index)
    try:
        audit_events.audit_ip_attachment(ip_id, 'receipt', file.filename)
    except Exception:
        pass
    row = db.get_interim_payment(ip_id)
    rec = (row.get('receipt_records') or [{}])[record_index] if row else {}
    return resp({
        'receipt_attachment': rec.get('attachment'),
        'receipt_attachment_name': rec.get('attachment_name'),
        'receipt_records': row.get('receipt_records') if row else [],
        'summary': db.get_ip_period_summary(existing['project_id']),
    })


@app.route('/api/interim-payments/<int:ip_id>/receipt-attachment', methods=['DELETE'])
def delete_ip_receipt_attachment(ip_id):
    existing = db.get_interim_payment(ip_id)
    if not existing:
        return resp(error='糧期記錄不存在', status=404)
    record_index = request.args.get('record_index', 0)
    try:
        record_index = int(record_index or 0)
    except (TypeError, ValueError):
        record_index = 0
    old_path = db.clear_ip_receipt_attachment(ip_id, record_index=record_index)
    if old_path:
        full = os.path.join(UPLOAD_DIR, old_path.replace('/', os.sep))
        if os.path.isfile(full):
            try:
                os.remove(full)
            except OSError:
                pass
    try:
        audit_events.audit_ip_attachment_removed(ip_id, '收款')
    except Exception:
        pass
    return resp({'summary': db.get_ip_period_summary(existing['project_id'])})


@app.route('/api/interim-payments/<int:ip_id>/ip-application-attachment', methods=['POST'])
def upload_ip_application_attachment(ip_id):
    """上傳糧期 IP Application 附件（PDF/圖片）"""
    existing = db.get_interim_payment(ip_id)
    if not existing:
        return resp(error='糧期記錄不存在', status=404)
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳 PDF/PNG/JPG）', status=400)

    project = db.get_project(existing.get('project_id'))
    code = db.iso_safe_project_code(project.get('project_code') if project else None)
    ip_no = existing.get('ip_no') or ip_id
    _save_path, rel = _save_uploaded_file(
        'ip', file, project_code=code, detail_slug=f'IP{ip_no}_application',
    )
    old_path = existing.get('ip_application_attachment')
    if old_path:
        old_full = os.path.join(UPLOAD_DIR, old_path.replace('/', os.sep))
        if os.path.isfile(old_full):
            try:
                os.remove(old_full)
            except OSError:
                pass
    db.set_ip_application_attachment(ip_id, rel, file.filename)
    try:
        audit_events.audit_ip_attachment(ip_id, 'application', file.filename)
    except Exception:
        pass
    return resp({
        'ip_application_attachment': rel,
        'ip_application_attachment_name': file.filename,
        'summary': db.get_ip_period_summary(existing['project_id']),
    })


@app.route('/api/interim-payments/<int:ip_id>/ip-application-attachment', methods=['DELETE'])
def delete_ip_application_attachment(ip_id):
    existing = db.get_interim_payment(ip_id)
    if not existing:
        return resp(error='糧期記錄不存在', status=404)
    old_path = db.clear_ip_application_attachment(ip_id)
    if old_path:
        full = os.path.join(UPLOAD_DIR, old_path.replace('/', os.sep))
        if os.path.isfile(full):
            try:
                os.remove(full)
            except OSError:
                pass
    try:
        audit_events.audit_ip_attachment_removed(ip_id, 'IP Application')
    except Exception:
        pass
    return resp({'summary': db.get_ip_period_summary(existing['project_id'])})


@app.route('/api/interim-payments/<int:ip_id>/ip-cert-attachment', methods=['POST'])
def upload_ip_cert_attachment(ip_id):
    """上傳糧期 IP Cert. 附件（PDF/圖片）"""
    existing = db.get_interim_payment(ip_id)
    if not existing:
        return resp(error='糧期記錄不存在', status=404)
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename or not allowed_file(file.filename):
        return resp(error='不支援的文件格式（請上傳 PDF/PNG/JPG）', status=400)

    project = db.get_project(existing.get('project_id'))
    code = db.iso_safe_project_code(project.get('project_code') if project else None)
    ip_no = existing.get('ip_no') or ip_id
    _save_path, rel = _save_uploaded_file(
        'ip', file, project_code=code, detail_slug=f'IP{ip_no}_cert',
    )
    db.set_ip_cert_attachment(ip_id, rel, file.filename)
    try:
        audit_events.audit_ip_attachment(ip_id, 'cert', file.filename)
    except Exception:
        pass
    return resp({
        'ip_cert_attachment': rel,
        'ip_cert_attachment_name': file.filename,
        'summary': db.get_ip_period_summary(existing['project_id']),
    })


@app.route('/api/interim-payments/<int:ip_id>/ip-cert-attachment', methods=['DELETE'])
def delete_ip_cert_attachment(ip_id):
    existing = db.get_interim_payment(ip_id)
    if not existing:
        return resp(error='糧期記錄不存在', status=404)
    old_path = db.clear_ip_cert_attachment(ip_id)
    if old_path:
        full = os.path.join(UPLOAD_DIR, old_path.replace('/', os.sep))
        if os.path.isfile(full):
            try:
                os.remove(full)
            except OSError:
                pass
    try:
        audit_events.audit_ip_attachment_removed(ip_id, 'IP Cert.')
    except Exception:
        pass
    return resp({'summary': db.get_ip_period_summary(existing['project_id'])})


@app.route('/api/interim-payments/<int:ip_id>', methods=['DELETE'])
def delete_interim_payment_api(ip_id):
    before = db.get_interim_payment(ip_id)
    project_id = db.delete_interim_payment(ip_id)
    if not project_id:
        return resp(error='糧期記錄不存在', status=404)
    try:
        audit_events.audit_ip_delete(before)
    except Exception:
        pass
    return resp({'summary': db.get_ip_period_summary(project_id)})


# ─── Reports API ────────────────────────────────────────────────────────
@app.route('/api/reports/summary/<int:project_id>', methods=['GET'])
def project_summary(project_id):
    summary = db.get_project_summary(project_id)
    if not summary:
        return resp(error='項目不存在', status=404)
    return resp(summary)


@app.route('/api/reports/boss-pdf/<int:project_id>', methods=['GET'])
def boss_report_pdf(project_id):
    """一鍵生成老細 QS 匯報 PDF（A4）"""
    summary = db.get_project_summary(project_id)
    if not summary:
        return resp(error='項目不存在', status=404)
    sc_list = db.get_subcontractors(project_id)
    company = db.get_setting('company_name') or 'Mepork Engineering Services Limited'
    conn = db.get_conn()
    payment_count = conn.execute(
        'SELECT COUNT(*) FROM payment_records WHERE project_id=?', (project_id,)
    ).fetchone()[0]
    conn.close()
    try:
        from qs_report_pdf import generate_boss_qs_report
        pdf_bytes = generate_boss_qs_report(
            summary, sc_list, company_name=company, payment_count=payment_count,
        )
    except Exception as e:
        return resp(error=f'PDF 生成失敗: {e}', status=500)
    code = summary['project'].get('project_code') or str(project_id)
    date_str = datetime.now().strftime('%Y%m%d')
    filename = f'QS匯報_{code}_{date_str}.pdf'
    response = send_file(
        BytesIO(pdf_bytes),
        mimetype='application/pdf',
        as_attachment=True,
        download_name=filename,
    )
    try:
        from startup import APP_VERSION
        response.headers['X-App-Version'] = APP_VERSION
    except Exception:
        pass
    return response


@app.route('/api/reports/boss-docx/<int:project_id>', methods=['GET'])
def boss_report_docx(project_id):
    """QS 地盤財務匯報 Word（供版面微調後交回對照 PDF）"""
    summary = db.get_project_summary(project_id)
    if not summary:
        return resp(error='項目不存在', status=404)
    sc_list = db.get_subcontractors(project_id)
    company = db.get_setting('company_name') or 'Mepork Engineering Services Limited'
    conn = db.get_conn()
    payment_count = conn.execute(
        'SELECT COUNT(*) FROM payment_records WHERE project_id=?', (project_id,)
    ).fetchone()[0]
    conn.close()
    try:
        from qs_report_docx import generate_boss_qs_report_docx
        docx_bytes = generate_boss_qs_report_docx(
            summary, sc_list, company_name=company, payment_count=payment_count,
        )
    except Exception as e:
        return resp(error=f'Word 生成失敗: {e}', status=500)
    code = summary['project'].get('project_code') or str(project_id)
    date_str = datetime.now().strftime('%Y%m%d')
    filename = f'QS匯報_{code}_{date_str}.docx'
    return send_file(
        BytesIO(docx_bytes),
        mimetype='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        as_attachment=True,
        download_name=filename,
    )


# ─── Staff roster API（負責人名單 → 未來權限）────────────────────────────
@app.route('/api/staff', methods=['GET'])
def list_staff():
    active_only = request.args.get('active') == '1'
    role = (request.args.get('role') or '').strip().lower() or None
    if role:
        try:
            return resp(db.list_staff_by_access_role(active_only=active_only, access_role=role))
        except ValueError as e:
            return resp(error=str(e), status=400)
    return resp(db.list_staff_members(active_only=active_only))


@app.route('/api/staff/quotations', methods=['GET'])
def staff_person_quotations():
    person = request.args.get('person', '').strip()
    person_id = request.args.get('person_id', type=int)
    if person_id and not person:
        staff = db.get_staff_member(person_id)
        if staff:
            person = (staff.get('name_en') or staff.get('name_zh') or '').strip()
    if not person:
        return resp(error='缺少 person 或 person_id', status=400)
    limit = min(request.args.get('limit', 100, type=int), 500)
    offset = max(request.args.get('offset', 0, type=int), 0)
    return resp(db.list_quotations_for_roster_person(person, limit=limit, offset=offset))


@app.route('/api/staff/roles', methods=['GET'])
def staff_roles():
    return resp({
        'roles': db.staff_roles_for_api(),
        'departments': db.staff_departments_for_api(),
    })


@app.route('/api/staff/<int:staff_id>', methods=['GET'])
def get_staff(staff_id):
    row = db.get_staff_member(staff_id)
    if not row:
        return resp(error='找不到人員', status=404)
    return resp(row)


@app.route('/api/staff', methods=['POST'])
def create_staff():
    data = request.json or {}
    try:
        new_id = db.create_staff_member(data)
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_staff_create(new_id)
    except Exception:
        pass
    return resp({'id': new_id}, status=201)


@app.route('/api/staff/<int:staff_id>', methods=['PUT'])
def update_staff(staff_id):
    data = request.json or {}
    before = db.get_staff_member(staff_id)
    if not before:
        return resp(error='找不到人員', status=404)
    try:
        db.update_staff_member(staff_id, data)
    except ValueError as e:
        return resp(error=str(e), status=400)
    after = db.get_staff_member(staff_id)
    try:
        audit_events.audit_staff_update(staff_id, before, after)
    except Exception:
        pass
    return resp(after)


@app.route('/api/staff/<int:staff_id>', methods=['DELETE'])
def deactivate_staff(staff_id):
    before = db.get_staff_member(staff_id)
    if not before:
        return resp(error='找不到人員', status=404)
    try:
        if not db.deactivate_staff_member(staff_id):
            return resp(error='找不到人員', status=404)
    except ValueError as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_staff_deactivate(before)
    except Exception:
        pass
    return resp({'message': '已停用'})


# ─── Master List API ─────────────────────────────────────────────────────
@app.route('/api/master/trade-categories/status', methods=['GET'])
def master_trade_categories_status_api():
    from master_trade_ref import ref_status
    status = ref_status()
    status['db_count'] = db.master_trade_category_count()
    grouped = db.list_master_trade_options_grouped()
    status['eng_category_count'] = len(grouped.get('override_options') or [])
    return resp(status)


@app.route('/api/master/trade-categories', methods=['GET'])
def list_master_trade_categories_api():
    return resp(db.list_master_trade_options_grouped())


@app.route('/api/master/trade-categories/sync', methods=['POST'])
def master_trade_categories_sync_api():
    try:
        result = db.sync_master_trade_categories()
    except FileNotFoundError as e:
        return resp(error=str(e), status=404)
    except ValueError as e:
        return resp(error=str(e), status=400)
    except Exception as e:
        return resp(error=f'同步失敗: {e}', status=500)
    return resp(result)


@app.route('/api/master/trade-categories', methods=['POST'])
def create_master_trade_category_api():
    data = request.get_json(silent=True) or {}
    try:
        row = db.create_master_trade_category(data)
    except ValueError as e:
        return resp(error=str(e), status=400)
    return resp(row, status=201)


@app.route('/api/master/trade-categories/<int:row_id>', methods=['PUT'])
def update_master_trade_category_api(row_id):
    data = request.get_json(silent=True) or {}
    try:
        row = db.update_master_trade_category(row_id, data)
    except ValueError as e:
        return resp(error=str(e), status=400)
    if not row:
        return resp(error='找不到分類', status=404)
    return resp(row)


@app.route('/api/master/trade-categories/<int:row_id>', methods=['DELETE'])
def delete_master_trade_category_api(row_id):
    if not db.deactivate_master_trade_category(row_id):
        return resp(error='找不到分類', status=404)
    return resp({'message': '已停用'})


@app.route('/api/master/years', methods=['GET'])
def master_list_years():
    return resp(db.list_master_registry_years())


@app.route('/api/master/stats', methods=['GET'])
def master_list_stats():
    q = request.args.get('q', '').strip()
    awarded_only = request.args.get('awarded') == '1'
    unlinked_only = request.args.get('unlinked') == '1'
    source_year = request.args.get('year', type=int)
    person_in_charge = request.args.get('person', '').strip() or None
    doc_type = request.args.get('doc_type', '').strip() or None
    if doc_type not in (None, '報價', '標書'):
        doc_type = None
    return resp(db.get_quotation_registry_stats(
        q=q or None, awarded_only=awarded_only, unlinked_only=unlinked_only,
        source_year=source_year, person_in_charge=person_in_charge, doc_type=doc_type,
    ))


@app.route('/api/master/field-suggestions', methods=['GET'])
def master_field_suggestions():
    limit = request.args.get('limit', 300, type=int)
    return resp(db.list_master_field_suggestions(limit=limit))


@app.route('/api/master/imports', methods=['GET'])
def master_list_import_history():
    return resp(db.list_master_import_history())


@app.route('/api/master/auto-link/preview', methods=['GET'])
def master_auto_link_preview():
    source_year = request.args.get('year', type=int)
    return resp(db.preview_auto_link_quotations(source_year=source_year))


@app.route('/api/master/auto-link', methods=['POST'])
def master_auto_link_run():
    data = request.get_json(silent=True) or {}
    year = data.get('year')
    if year is not None and year != '':
        try:
            year = int(year)
        except (TypeError, ValueError):
            return resp(error='year 格式不正確', status=400)
    else:
        year = None
    exclude = data.get('exclude_quotation_nos') or data.get('exclude') or []
    if not isinstance(exclude, list):
        exclude = []
    result = db.run_auto_link_quotations(
        source_year=year,
        exclude_quotation_nos=exclude,
    )
    try:
        audit_events.audit_master_auto_link(result)
    except Exception:
        pass
    return resp(result)


@app.route('/api/master/item/suggest', methods=['GET'])
def master_item_suggest():
    qno = request.args.get('quotation_no', '').strip()
    if not qno:
        return resp(error='缺少 quotation_no', status=400)
    result = db.suggest_project_for_quotation(qno)
    return resp(result or {})


@app.route('/api/master/export', methods=['GET'])
def master_list_export_api():
    from master_list_importer import export_master_list_bytes
    q = request.args.get('q', '').strip()
    awarded_only = request.args.get('awarded') == '1'
    unlinked_only = request.args.get('unlinked') == '1'
    source_year = request.args.get('year', type=int)
    person_in_charge = request.args.get('person', '').strip() or None
    sort_by = request.args.get('sort', '').strip() or None
    sort_dir = request.args.get('dir', 'desc').strip().lower()
    if sort_dir not in ('asc', 'desc'):
        sort_dir = 'desc'
    doc_type = request.args.get('doc_type', '').strip() or None
    if doc_type not in (None, '報價', '標書'):
        doc_type = None
    raw = export_master_list_bytes(
        q=q or None,
        awarded_only=awarded_only,
        unlinked_only=unlinked_only,
        source_year=source_year,
        person_in_charge=person_in_charge,
        doc_type=doc_type,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    year_tag = f'_{source_year}' if source_year else ''
    return send_file(
        BytesIO(raw),
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name=f'Master_List{year_tag}.xlsx',
    )


@app.route('/api/master/quotations', methods=['GET'])
def master_list_quotations():
    q = request.args.get('q', '').strip()
    awarded_only = request.args.get('awarded') == '1'
    unlinked_only = request.args.get('unlinked') == '1'
    source_year = request.args.get('year', type=int)
    person_id = request.args.get('person_id', type=int)
    person_in_charge = request.args.get('person', '').strip() or None
    if person_id:
        staff = db.get_staff_member(person_id)
        if staff:
            person_in_charge = (staff.get('name_en') or staff.get('name_zh') or '').strip() or person_in_charge
    limit = min(request.args.get('limit', 100, type=int), 500)
    offset = max(request.args.get('offset', 0, type=int), 0)
    sort_by = request.args.get('sort', '').strip() or None
    sort_dir = request.args.get('dir', 'desc').strip().lower()
    if sort_dir not in ('asc', 'desc'):
        sort_dir = 'desc'
    doc_type = request.args.get('doc_type', '').strip() or None
    if doc_type not in (None, '報價', '標書'):
        doc_type = None
    return resp(db.list_quotation_registry(
        q=q or None, awarded_only=awarded_only, unlinked_only=unlinked_only,
        source_year=source_year, person_in_charge=person_in_charge, doc_type=doc_type,
        limit=limit, offset=offset,
        sort_by=sort_by, sort_dir=sort_dir,
    ))


@app.route('/api/master/quotations/next-no', methods=['GET'])
def master_quotation_next_no():
    doc_type = request.args.get('doc_type', '').strip() or '報價'
    if doc_type not in ('報價', '標書'):
        return resp(error='僅支援報價或標書自動編號', status=400)
    year = request.args.get('year', type=int)
    person_code = request.args.get('person_code', '').strip() or None
    result = db.suggest_next_quotation_no(doc_type, source_year=year, person_code=person_code)
    if not result:
        return resp(error='無法產生編號', status=400)
    return resp(result)


def _master_item_by_id(row_id):
    if not row_id:
        return None, resp(error='缺少 id', status=400)
    row = db.get_quotation_by_id(row_id)
    if not row:
        return None, resp(error='找不到報價記錄', status=404)
    return row, None


@app.route('/api/master/item', methods=['GET'])
def master_item_get():
    row_id = request.args.get('id', type=int)
    row, err = _master_item_by_id(row_id)
    if err:
        return err
    return resp(_master_quotation_row(row))


@app.route('/api/master/item', methods=['POST'])
def master_item_create():
    data = request.json or {}
    qno = (data.get('quotation_no') or '').strip()
    if not qno:
        return resp(error='請填寫報價編號', status=400)
    try:
        row = db.create_quotation_registry(qno, data)
    except ValueError as e:
        return resp(error=str(e), status=400)
    except Exception as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_master_create(row)
    except Exception:
        pass
    return resp(_master_quotation_row(row))


@app.route('/api/master/item/finance', methods=['GET'])
def master_item_finance():
    row_id = request.args.get('id', type=int)
    row, err = _master_item_by_id(row_id)
    if err:
        return err
    return resp(db.get_quotation_finance(row['quotation_no']))


@app.route('/api/master/item/ip-reconcile', methods=['GET'])
def master_item_ip_reconcile():
    row_id = request.args.get('id', type=int)
    row, err = _master_item_by_id(row_id)
    if err:
        return err
    return resp(db.get_ip_reconciliation(
        project_id=row.get('project_id'),
        quotation_no=row['quotation_no'],
    ))


@app.route('/api/master/item/link', methods=['POST'])
def master_item_link():
    row_id = request.args.get('id', type=int)
    data = request.json or {}
    project_id = data.get('project_id')
    if not project_id:
        return resp(error='缺少 project_id', status=400)
    row, err = _master_item_by_id(row_id)
    if err:
        return err
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    qno = row['quotation_no']
    db.link_quotation_to_project(qno, project_id, sync_project_code=True)
    try:
        audit_events.audit_master_link(row, project_id)
    except Exception:
        pass
    return resp({'message': '已配對項目', 'quotation_no': qno, 'project_id': project_id})


@app.route('/api/master/item/unlink', methods=['POST'])
def master_item_unlink():
    row_id = request.args.get('id', type=int)
    row, err = _master_item_by_id(row_id)
    if err:
        return err
    db.unlink_quotation_from_project(row['quotation_no'])
    try:
        audit_events.audit_master_unlink(row)
    except Exception:
        pass
    return resp({'message': '已解除項目配對'})


@app.route('/api/master/item', methods=['PUT'])
def master_item_update():
    row_id = request.args.get('id', type=int)
    data = request.json or {}
    row, err = _master_item_by_id(row_id)
    if err:
        return err
    qno = row['quotation_no']
    before = dict(row)
    try:
        db.update_quotation_registry(qno, data)
    except Exception as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_master_update(qno, before, data)
    except Exception:
        pass
    return resp(db.get_quotation_by_no(qno))


def _master_quotation_row(row):
    if row.get('project_id'):
        row['project'] = db.get_project(row['project_id'])
    return row


@app.route('/api/master/quotations/id/<int:row_id>', methods=['GET'])
def master_list_quotation_by_id(row_id):
    row = db.get_quotation_by_id(row_id)
    if not row:
        return resp(error='找不到報價記錄', status=404)
    return resp(_master_quotation_row(row))


@app.route('/api/master/quotations/id/<int:row_id>/finance', methods=['GET'])
def master_list_quotation_finance_by_id(row_id):
    row = db.get_quotation_by_id(row_id)
    if not row:
        return resp(error='找不到報價記錄', status=404)
    return resp(db.get_quotation_finance(row['quotation_no']))


@app.route('/api/master/quotations/id/<int:row_id>/link', methods=['POST'])
def master_list_link_project_by_id(row_id):
    data = request.json or {}
    project_id = data.get('project_id')
    if not project_id:
        return resp(error='缺少 project_id', status=400)
    row = db.get_quotation_by_id(row_id)
    if not row:
        return resp(error='找不到報價記錄', status=404)
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    qno = row['quotation_no']
    db.link_quotation_to_project(qno, project_id, sync_project_code=True)
    try:
        audit_events.audit_master_link(row, project_id)
    except Exception:
        pass
    return resp({'message': '已配對項目', 'quotation_no': qno, 'project_id': project_id})


@app.route('/api/master/quotations/id/<int:row_id>/unlink', methods=['POST'])
def master_list_unlink_project_by_id(row_id):
    row = db.get_quotation_by_id(row_id)
    if not row:
        return resp(error='找不到報價記錄', status=404)
    db.unlink_quotation_from_project(row['quotation_no'])
    try:
        audit_events.audit_master_unlink(row)
    except Exception:
        pass
    return resp({'message': '已解除項目配對'})


@app.route('/api/master/quotations/id/<int:row_id>', methods=['PUT'])
def master_list_update_quotation_by_id(row_id):
    data = request.json or {}
    row = db.get_quotation_by_id(row_id)
    if not row:
        return resp(error='找不到報價記錄', status=404)
    qno = row['quotation_no']
    before = dict(row)
    try:
        db.update_quotation_registry(qno, data)
    except Exception as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_master_update(qno, before, data)
    except Exception:
        pass
    return resp(db.get_quotation_by_no(qno))


@app.route('/api/master/quotations/<path:quotation_no>', methods=['GET'])
def master_list_quotation_detail(quotation_no):
    row = db.get_quotation_by_no(quotation_no)
    if not row:
        return resp(error='找不到報價記錄', status=404)
    return resp(_master_quotation_row(row))


@app.route('/api/master/quotations/<path:quotation_no>/finance', methods=['GET'])
def master_list_quotation_finance(quotation_no):
    if not db.get_quotation_by_no(quotation_no):
        return resp(error='找不到報價記錄', status=404)
    return resp(db.get_quotation_finance(quotation_no))


@app.route('/api/master/quotations/<path:quotation_no>/link', methods=['POST'])
def master_list_link_project(quotation_no):
    data = request.json or {}
    project_id = data.get('project_id')
    if not project_id:
        return resp(error='缺少 project_id', status=400)
    if not db.get_quotation_by_no(quotation_no):
        return resp(error='找不到報價記錄', status=404)
    if not db.get_project(project_id):
        return resp(error='項目不存在', status=404)
    row = db.get_quotation_by_no(quotation_no)
    db.link_quotation_to_project(quotation_no, project_id, sync_project_code=True)
    try:
        audit_events.audit_master_link(row, project_id)
    except Exception:
        pass
    return resp({'message': '已配對項目', 'quotation_no': quotation_no, 'project_id': project_id})


@app.route('/api/master/quotations/<path:quotation_no>/unlink', methods=['POST'])
def master_list_unlink_project(quotation_no):
    row = db.get_quotation_by_no(quotation_no)
    if not row:
        return resp(error='找不到報價記錄', status=404)
    db.unlink_quotation_from_project(quotation_no)
    try:
        audit_events.audit_master_unlink(row)
    except Exception:
        pass
    return resp({'message': '已解除項目配對'})


@app.route('/api/master/quotations/<path:quotation_no>', methods=['PUT'])
def master_list_update_quotation(quotation_no):
    data = request.json or {}
    before = db.get_quotation_by_no(quotation_no)
    if not before:
        return resp(error='找不到報價記錄', status=404)
    try:
        db.update_quotation_registry(quotation_no, data)
    except Exception as e:
        return resp(error=str(e), status=400)
    try:
        audit_events.audit_master_update(quotation_no, before, data)
    except Exception:
        pass
    return resp(db.get_quotation_by_no(quotation_no))


@app.route('/api/master/preview', methods=['POST'])
def master_list_preview():
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename.lower().endswith(('.xlsx', '.xls')):
        return resp(error='請上傳 Master List Excel', status=400)
    save_path, _rel = _save_uploaded_file('imports', file, detail_slug='master-list')
    try:
        from master_list_importer import preview_master_import
        return resp(preview_master_import(save_path))
    except Exception as e:
        return resp(error=f'預覽失敗: {str(e)}', status=500)


@app.route('/api/master/sync', methods=['POST'])
def master_list_sync():
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename.lower().endswith(('.xlsx', '.xls')):
        return resp(error='請上傳 Master List Excel', status=400)
    save_path, _rel = _save_uploaded_file('imports', file, detail_slug='master-list')
    try:
        from master_list_importer import sync_master_import
        stats = sync_master_import(save_path)
        stats['stats'] = db.get_quotation_registry_stats()
    except Exception as e:
        return resp(error=f'同步失敗: {str(e)}', status=500)
    try:
        audit_events.audit_import('master', file.filename, stats)
    except Exception:
        pass
    return resp(stats)


# ─── System API ───────────────────────────────────────────────────────────
@app.route('/api/system/status', methods=['GET'])
def system_status():
    from config import DATA_DIR, DB_PATH, UPLOAD_DIR
    projects = db.get_all_projects()
    upload_count = 0
    if os.path.isdir(UPLOAD_DIR):
        upload_count = len([f for f in os.listdir(UPLOAD_DIR) if os.path.isfile(os.path.join(UPLOAD_DIR, f))])
    conn = db.get_conn()
    payment_count = conn.execute('SELECT COUNT(*) FROM payment_records').fetchone()[0]
    conn.close()
    return resp({
        'data_dir': DATA_DIR,
        'db_path': DB_PATH,
        'db_exists': os.path.exists(DB_PATH),
        'db_size_bytes': os.path.getsize(DB_PATH) if os.path.exists(DB_PATH) else 0,
        'project_count': len(projects),
        'payment_count': payment_count,
        'upload_count': upload_count,
        'volume_mounted': DATA_DIR == '/data',
        'restore_token_configured': bool(os.environ.get('RESTORE_TOKEN', '').strip()),
        'auth_enabled': auth.is_enabled(),
        'auth_usernames': auth.configured_usernames(),
        'app_version': _app_version(),
        'deployment_tier': _deployment_tier(),
        'deployment_label': _deployment_label(),
    })


def _deployment_tier():
    try:
        import startup
        return getattr(startup, 'DEPLOYMENT_TIER', '') or os.environ.get('DEPLOYMENT_TIER', '')
    except Exception:
        return os.environ.get('DEPLOYMENT_TIER', '')


def _deployment_label():
    try:
        import startup
        return getattr(startup, 'DEPLOYMENT_LABEL', '') or ''
    except Exception:
        return ''


def _app_version():
    try:
        import startup
        return startup.APP_VERSION
    except Exception:
        return os.environ.get('APP_VERSION', 'unknown')


@app.route('/api/system/restore-db', methods=['POST'])
def restore_database():
    """上傳本機 qs_system.db 還原（空庫可免 token；有資料時需 RESTORE_TOKEN）"""
    expected = os.environ.get('RESTORE_TOKEN', '').strip()
    token = (request.headers.get('X-Restore-Token') or request.form.get('token') or '').strip()
    conn = db.get_conn()
    empty_db = conn.execute('SELECT COUNT(*) FROM payment_records').fetchone()[0] == 0
    empty_db = empty_db and conn.execute('SELECT COUNT(*) FROM projects').fetchone()[0] == 0
    conn.close()

    if expected:
        if token != expected:
            return resp(error='未授權', status=403)
    elif not empty_db:
        return resp(error='請在伺服器環境變數設定 RESTORE_TOKEN', status=403)

    if 'file' not in request.files:
        return resp(error='請上傳 qs_system.db 文件', status=400)
    file = request.files['file']
    if not file.filename:
        return resp(error='沒有文件', status=400)

    from config import DB_PATH
    tmp_path = DB_PATH + '.restore_tmp'
    file.save(tmp_path)
    try:
        import sqlite3
        conn = sqlite3.connect(tmp_path)
        conn.execute('SELECT 1 FROM projects LIMIT 1')
        conn.close()
        if os.path.exists(DB_PATH):
            os.replace(DB_PATH, DB_PATH + '.bak')
        os.replace(tmp_path, DB_PATH)
    except Exception as e:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        return resp(error=f'無效的資料庫文件: {e}', status=400)

    projects = db.get_all_projects()
    try:
        audit_events.audit_system_restore('db', f'項目數 {len(projects)}')
    except Exception:
        pass
    return resp({
        'message': '資料庫已還原',
        'project_count': len(projects),
    })


@app.route('/api/system/restore-uploads', methods=['POST'])
def restore_uploads():
    """上傳 uploads.zip 還原附件（保留檔名；需 RESTORE_TOKEN）"""
    import shutil
    import zipfile

    expected = os.environ.get('RESTORE_TOKEN', '').strip()
    token = (request.headers.get('X-Restore-Token') or request.form.get('token') or '').strip()
    if not expected or token != expected:
        return resp(error='未授權', status=403)

    if 'file' not in request.files:
        return resp(error='請上傳 uploads.zip', status=400)
    file = request.files['file']
    if not file.filename:
        return resp(error='沒有文件', status=400)

    from config import UPLOAD_DIR
    tmp_zip = os.path.join(UPLOAD_DIR, '_restore_uploads.zip')
    file.save(tmp_zip)
    synced = skipped = 0
    try:
        with zipfile.ZipFile(tmp_zip, 'r') as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                rel = info.filename.replace('\\', '/').lstrip('/')
                if rel.startswith('uploads/'):
                    rel = rel[len('uploads/'):]
                parts = [p for p in rel.split('/') if p]
                if not parts or any(p in ('.', '..') for p in parts):
                    continue
                if parts[-1].startswith('.'):
                    continue
                dest = os.path.join(UPLOAD_DIR, *parts)
                if os.path.isfile(dest):
                    skipped += 1
                    continue
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with zf.open(info) as src, open(dest, 'wb') as dst:
                    shutil.copyfileobj(src, dst)
                synced += 1
    except zipfile.BadZipFile as e:
        return resp(error=f'無效的 zip: {e}', status=400)
    finally:
        if os.path.exists(tmp_zip):
            os.remove(tmp_zip)

    upload_count = 0
    for _root, _dirs, files in os.walk(UPLOAD_DIR):
        upload_count += len(files)
    stats = {'synced': synced, 'skipped': skipped, 'upload_count': upload_count}
    try:
        audit_events.audit_system_restore('uploads', f'新增 {synced}、略過 {skipped}')
    except Exception:
        pass
    return resp({
        'message': 'uploads 已同步',
        **stats,
    })


@app.route('/api/system/sync-excel', methods=['POST'])
def sync_excel_api():
    """從內建 Excel 同步合同、付款、糧期（需 SYNC_TOKEN 或空庫）"""
    expected = os.environ.get('SYNC_TOKEN', os.environ.get('RESTORE_TOKEN', '')).strip()
    token = (request.headers.get('X-Sync-Token') or request.form.get('token') or '').strip()
    if expected:
        if token != expected:
            return resp(error='未授權', status=403)

    excel_name = 'MS_Q1241_24 - Main contract Works Payment Status Table - R4.xlsx'
    excel_path = os.path.join(BASE_DIR, excel_name)
    if not os.path.exists(excel_path):
        return resp(error=f'找不到 Excel: {excel_name}', status=404)

    project_id = request.json.get('project_id') if request.is_json else None
    if project_id is None:
        project_id = request.form.get('project_id', type=int)

    try:
        from excel_importer import sync_excel_data
        pid = sync_excel_data(excel_path, project_id)
        ip = db.get_ip_period_summary(pid)
        result = {
            'project_id': pid,
            'message': 'Excel 同步完成',
            'ip_periods': len((ip or {}).get('items') or []),
        }
    except Exception as e:
        return resp(error=f'同步失敗: {str(e)}', status=500)
    try:
        pcode = audit_events.project_code_for_id(pid) if pid else None
        audit_events.audit_import('sync_excel', excel_name, result, project_code=pcode)
    except Exception:
        pass
    return resp(result)


# ─── Summary Import API ───────────────────────────────────────────────
@app.route('/api/import/summary', methods=['POST'])
def import_summary_api():
    """上傳 Summary.xlsx 匯入工程項目"""
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename.lower().endswith(('.xlsx', '.xls')):
        return resp(error='請上傳 Excel 文件', status=400)

    save_path, _rel = _save_uploaded_file('imports', file, detail_slug='summary')
    try:
        from summary_importer import sync_summary_import
        stats = sync_summary_import(save_path, update_existing=True)
    except Exception as e:
        return resp(error=f'匯入失敗: {str(e)}', status=500)
    try:
        audit_events.audit_import('summary', file.filename, stats)
    except Exception:
        pass
    return resp(stats)


@app.route('/api/import/summary/sync', methods=['POST'])
def sync_summary_ref():
    """從 Ref/Summary.xlsx 同步工程項目"""
    from summary_importer import DEFAULT_SUMMARY_PATH, sync_summary_import
    if not os.path.exists(DEFAULT_SUMMARY_PATH):
        return resp(error=f'找不到 {DEFAULT_SUMMARY_PATH}', status=404)
    try:
        stats = sync_summary_import(DEFAULT_SUMMARY_PATH, update_existing=True)
    except Exception as e:
        return resp(error=f'同步失敗: {str(e)}', status=500)
    try:
        audit_events.audit_import('summary', os.path.basename(DEFAULT_SUMMARY_PATH), stats)
    except Exception:
        pass
    return resp(stats)


# ─── Excel Import API ───────────────────────────────────────────────────
@app.route('/api/import/excel', methods=['POST'])
def import_excel_api():
    if 'file' not in request.files:
        return resp(error='沒有文件', status=400)
    file = request.files['file']
    if not file.filename.endswith(('.xlsx', '.xls')):
        return resp(error='請上傳Excel文件', status=400)

    save_path, _rel = _save_uploaded_file('imports', file, detail_slug='payment-excel')

    try:
        from excel_importer import import_excel
        project_id = import_excel(save_path)
    except Exception as e:
        return resp(error=f'匯入失敗: {str(e)}', status=500)
    try:
        audit_events.audit_import(
            'payment_excel', file.filename,
            {'project_id': project_id},
            project_code=audit_events.project_code_for_id(project_id),
        )
    except Exception:
        pass
    return resp({'project_id': project_id, 'message': 'Excel匯入成功'})


# ─── 啟動 ────────────────────────────────────────────────────────────────
if __name__ == '__main__':
    import startup

    port = int(os.environ.get('PORT', 5000))
    tier = _deployment_tier()
    label = 'V2 試用' if tier == 'v2' else 'V1'
    print('=' * 60)
    print(f'  QS管理系統 ({label})')
    print(f'  版本: {_app_version()}')
    print(f'  訪問地址: http://localhost:{port}')
    print('=' * 60)

    startup.run()
    app.run(host='0.0.0.0', port=port, debug=False)
