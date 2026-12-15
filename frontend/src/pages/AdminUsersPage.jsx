import { useEffect, useState } from 'react';
import { api, jsonBody } from '../api';
import { useAuth } from '../auth/AuthContext';
import { EmptyState, Field, InlineError, Loading, UserAvatar } from '../components/ui';
import { formatTimestamp } from '../shared/entryUtils';

const STATUS_TABS = [
  ['active', 'Đang hoạt động'],
  ['blocked', 'Đã chặn'],
  ['all', 'Tất cả']
];

export default function AdminUsersPage() {
  const { user, loading, login, logout } = useAuth();

  return <div className="admin-standalone-frame">
    <header className="admin-standalone-header">
      <div className="admin-standalone-brand">
        <span className="brand-mark" aria-hidden="true"><span /></span>
        <div>
          <strong>Nhật ký · Quản trị</strong>
          <small>Trang quản lý tài khoản</small>
        </div>
      </div>

      {!loading && user && (
        <div className="admin-standalone-session">
          <span className="admin-session-identity">
            <UserAvatar src={user.avatarUrl} name={user.displayName} />
            <span>
              <strong>{user.displayName}</strong>
              <small>@{user.username}</small>
            </span>
          </span>
          <button type="button" className="button button-outline button-small" onClick={logout}>
            Đăng xuất
          </button>
        </div>
      )}
    </header>

    <main className="admin-standalone-main">
      {loading && <Loading />}
      {!loading && !user && <AdminLoginCard login={login} logout={logout} />}
      {!loading && user && user.role !== 'admin' && (
        <section className="admin-access-denied">
          <span className="eyebrow">403 · Không có quyền truy cập</span>
          <h1>Chỉ dành cho tài khoản Admin.</h1>
          <p>
            Bạn đang đăng nhập bằng tài khoản <strong>@{user.username}</strong>. Hãy đăng xuất để đăng nhập bằng tài khoản quản trị viên.
          </p>
          <button type="button" className="button button-small" onClick={logout}>
            Đăng xuất để đổi tài khoản
          </button>
        </section>
      )}
      {!loading && user && user.role === 'admin' && <AdminAccountManager currentUser={user} />}
    </main>
  </div>;
}

function AdminLoginCard({ login, logout }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await login(username, password);
      if (res.user?.role !== 'admin') {
        await logout();
        setError('Tài khoản này không có quyền quản trị viên.');
      }
    } catch (reason) {
      setError(reason.message || 'Không thể đăng nhập.');
    } finally {
      setSubmitting(false);
    }
  }

  return <section className="admin-login-shell">
    <div className="admin-login-card">
      <p className="eyebrow">Cổng quản trị</p>
      <h1>Đăng nhập Admin</h1>
      <p className="auth-desc">Đăng nhập bằng tài khoản quản trị viên để xem, chặn hoặc xóa tài khoản người dùng.</p>
      {error && <InlineError message={error} />}
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field id="admin-login-username" label="Tên đăng nhập Admin">
          <input
            id="admin-login-username"
            type="text"
            required
            autoFocus
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="admin"
          />
        </Field>
        <Field id="admin-login-password" label="Mật khẩu">
          <div className="password-input-wrap">
            <input
              id="admin-login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
            />
            <button
              className="password-visibility-toggle"
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              aria-pressed={showPassword}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {showPassword && <path d="m4 4 16 16" />}
              </svg>
            </button>
          </div>
        </Field>
        <button className="button auth-submit-btn" type="submit" disabled={submitting}>
          {submitting ? 'Đang đăng nhập…' : 'Đăng nhập quản trị'}
        </button>
      </form>
    </div>
  </section>;
}

function AdminAccountManager({ currentUser }) {
  const [statusFilter, setStatusFilter] = useState('active');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({ totalCount: 0, activeCount: 0, blockedCount: 0, adminCount: 0 });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0, hasMore: false });
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busyId, setBusyId] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      status: statusFilter,
      page: String(page),
      limit: '20'
    });
    if (searchQuery) params.set('q', searchQuery);

    setStatus((current) => (current === 'ready' ? 'refreshing' : 'loading'));
    api(`/api/admin/users?${params}`)
      .then((data) => {
        if (!active) return;
        setUsers(data.users || []);
        setSummary(data.summary || { totalCount: 0, activeCount: 0, blockedCount: 0, adminCount: 0 });
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0, hasMore: false });
        setError('');
        setStatus('ready');
      })
      .catch((reason) => {
        if (!active) return;
        setError(reason.message || 'Không thể tải danh sách tài khoản.');
        setStatus('error');
      });

    return () => { active = false; };
  }, [statusFilter, searchQuery, page, reloadKey]);

  function changeStatusFilter(nextStatus) {
    setStatusFilter(nextStatus);
    setPage(1);
    setFeedback('');
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    const { target, type } = confirmAction;
    setBusyId(target.id);
    setError('');
    setFeedback('');

    try {
      const targetLabel = target.username ? `@${target.username}` : target.displayName;
      if (type === 'block' || type === 'unblock') {
        const blocked = type === 'block';
        await api(`/api/admin/users/${target.id}/block`, {
          method: 'PATCH',
          body: jsonBody({ blocked })
        });
        setFeedback(blocked ? `Đã chặn tài khoản ${targetLabel}.` : `Đã bỏ chặn tài khoản ${targetLabel}.`);
      } else if (type === 'delete') {
        await api(`/api/admin/users/${target.id}`, { method: 'DELETE' });
        setFeedback(`Đã xóa vĩnh viễn tài khoản ${targetLabel}.`);
      }
      setConfirmAction(null);
      setReloadKey((current) => current + 1);
    } catch (reason) {
      setError(reason.message || 'Không thể thực hiện thao tác.');
      setConfirmAction(null);
    } finally {
      setBusyId('');
    }
  }

  function tabCount(key) {
    if (key === 'active') return summary.activeCount;
    if (key === 'blocked') return summary.blockedCount;
    return summary.totalCount;
  }

  return <section className="admin-users-page">
    <header className="admin-hero-card">
      <div>
        <p className="eyebrow">Quản trị hệ thống</p>
        <h1>Quản lý tài khoản</h1>
        <p className="intro-description">Theo dõi toàn bộ tài khoản đang hoạt động, tạm chặn quyền truy cập hoặc xóa tài khoản khỏi hệ thống.</p>
      </div>
      <div className="admin-summary-stats" aria-label="Thống kê tài khoản">
        <span><strong>{summary.activeCount}</strong><small>đang hoạt động</small></span>
        <span><strong>{summary.blockedCount}</strong><small>đã chặn</small></span>
        <span><strong>{summary.totalCount}</strong><small>tổng tài khoản</small></span>
      </div>
    </header>

    <div className="admin-toolbar">
      <div className="admin-status-tabs" role="tablist" aria-label="Lọc theo trạng thái tài khoản">
        {STATUS_TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={statusFilter === key}
            className={statusFilter === key ? 'selected' : ''}
            onClick={() => changeStatusFilter(key)}
          >
            {label} <span>({tabCount(key)})</span>
          </button>
        ))}
      </div>

      <label className="admin-search-box">
        <span aria-hidden="true">⌕</span>
        <span className="sr-only">Tìm kiếm tài khoản</span>
        <input
          type="search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Tìm theo tên hoặc @username…"
        />
      </label>
    </div>

    {feedback && <div className="inline-success" role="status">{feedback}</div>}
    {error && status !== 'error' && <InlineError message={error} />}

    {status === 'loading' && <Loading />}
    {status === 'error' && <InlineError message={error} />}

    {(status === 'ready' || status === 'refreshing') && (
      users.length ? <>
        <div className="admin-results-meta">
          <span>Hiển thị <strong>{users.length}</strong> / {pagination.total} tài khoản</span>
          {status === 'refreshing' && <small>Đang cập nhật…</small>}
        </div>

        <ul className="admin-users-list">
          {users.map((account) => {
            const isSelf = String(account.id) === String(currentUser?.id);
            const isAdmin = account.role === 'admin';
            const isBusy = busyId === account.id;

            return <li className={`admin-user-card ${account.isBlocked ? 'is-blocked' : ''}`} key={account.id}>
              <div className="admin-user-main">
                <UserAvatar src={account.avatarUrl} name={account.displayName} className="admin-user-avatar" />
                <div className="admin-user-info">
                  <div className="admin-user-heading">
                    <strong>{account.displayName}</strong>
                    {account.username && <span className="admin-user-handle">@{account.username}</span>}
                    <span className={`admin-badge ${isAdmin ? 'badge-admin' : 'badge-member'}`}>
                      {isAdmin ? 'Quản trị viên' : 'Thành viên'}
                    </span>
                    <span className={`admin-badge ${account.isBlocked ? 'badge-blocked' : 'badge-active'}`}>
                      {account.isBlocked ? 'Đã chặn' : 'Đang hoạt động'}
                    </span>
                  </div>
                  {account.bio && <p className="admin-user-bio">{account.bio}</p>}
                  <div className="admin-user-meta">
                    <span>Tham gia: {formatTimestamp(account.createdAt) || 'Không rõ'}</span>
                    <span>{account.entryCount} bài viết ({account.publicEntryCount} công khai)</span>
                    {account.isBlocked && account.blockedAt && (
                      <span>Đã chặn: {formatTimestamp(account.blockedAt)}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="admin-user-actions">
                {isSelf ? (
                  <span className="admin-protected-label">Tài khoản của bạn</span>
                ) : isAdmin ? (
                  <span className="admin-protected-label">Được bảo vệ</span>
                ) : <>
                  <button
                    type="button"
                    className={`button button-small ${account.isBlocked ? 'button-outline' : 'admin-block-button'}`}
                    disabled={isBusy}
                    onClick={() => setConfirmAction({ target: account, type: account.isBlocked ? 'unblock' : 'block' })}
                  >
                    {account.isBlocked ? 'Bỏ chặn' : 'Chặn tài khoản'}
                  </button>
                  <button
                    type="button"
                    className="button button-outline button-small admin-delete-button"
                    disabled={isBusy}
                    onClick={() => setConfirmAction({ target: account, type: 'delete' })}
                  >
                    Xóa tài khoản
                  </button>
                </>}
              </div>
            </li>;
          })}
        </ul>

        {pagination.totalPages > 1 && (
          <nav className="admin-pagination" aria-label="Phân trang tài khoản">
            <button
              type="button"
              className="button button-outline button-small"
              disabled={page <= 1 || status === 'refreshing'}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              ← Trang trước
            </button>
            <span>Trang {pagination.page} / {pagination.totalPages}</span>
            <button
              type="button"
              className="button button-outline button-small"
              disabled={!pagination.hasMore || status === 'refreshing'}
              onClick={() => setPage((current) => current + 1)}
            >
              Trang sau →
            </button>
          </nav>
        )}
      </> : (
        <EmptyState
          title={searchQuery ? 'Không tìm thấy tài khoản phù hợp.' : statusFilter === 'blocked' ? 'Chưa có tài khoản nào bị chặn.' : 'Chưa có tài khoản nào.'}
          body={searchQuery ? 'Hãy thử tìm bằng tên hiển thị hoặc tên đăng nhập khác.' : statusFilter === 'blocked' ? 'Các tài khoản bị quản trị viên chặn sẽ xuất hiện tại đây.' : 'Danh sách tài khoản sẽ hiển thị tại đây.'}
        />
      )
    )}

    {confirmAction && (
      <div className="access-panel-backdrop">
        <section className="access-panel admin-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title">
          <header className="access-panel-header">
            <div>
              <p className="eyebrow">Xác nhận thao tác</p>
              <h2 id="admin-confirm-title">
                {confirmAction.type === 'delete'
                  ? `Xóa tài khoản ${confirmAction.target.username ? `@${confirmAction.target.username}` : confirmAction.target.displayName}?`
                  : confirmAction.type === 'block'
                    ? `Chặn tài khoản ${confirmAction.target.username ? `@${confirmAction.target.username}` : confirmAction.target.displayName}?`
                    : `Bỏ chặn tài khoản ${confirmAction.target.username ? `@${confirmAction.target.username}` : confirmAction.target.displayName}?`}
              </h2>
            </div>
            <button type="button" className="text-button" onClick={() => setConfirmAction(null)} disabled={Boolean(busyId)}>Đóng</button>
          </header>

          <p className="admin-confirm-message">
            {confirmAction.type === 'delete'
              ? `Tài khoản ${confirmAction.target.displayName}${confirmAction.target.username ? ` (@${confirmAction.target.username})` : ''} cùng toàn bộ ${confirmAction.target.entryCount} bài viết, bản nháp, bình luận và dữ liệu liên quan sẽ bị xóa vĩnh viễn. Hành động này không thể hoàn tác.`
              : confirmAction.type === 'block'
                ? `Tài khoản ${confirmAction.target.displayName}${confirmAction.target.username ? ` (@${confirmAction.target.username})` : ''} sẽ bị đăng xuất ngay lập tức, không thể đăng nhập hay đặt lại mật khẩu và các bài viết công khai sẽ được ẩn cho đến khi được bỏ chặn.`
                : `Tài khoản ${confirmAction.target.displayName}${confirmAction.target.username ? ` (@${confirmAction.target.username})` : ''} sẽ được khôi phục quyền đăng nhập và các bài viết công khai sẽ hiển thị trở lại.`}
          </p>

          <div className="admin-confirm-actions">
            <button type="button" className="button button-outline button-small" onClick={() => setConfirmAction(null)} disabled={Boolean(busyId)}>
              Hủy
            </button>
            <button
              type="button"
              className={`button button-small ${confirmAction.type === 'unblock' ? '' : 'admin-confirm-danger'}`}
              onClick={executeConfirmedAction}
              disabled={Boolean(busyId)}
            >
              {busyId
                ? 'Đang xử lý…'
                : confirmAction.type === 'delete'
                  ? 'Xóa vĩnh viễn'
                  : confirmAction.type === 'block'
                    ? 'Xác nhận chặn'
                    : 'Xác nhận bỏ chặn'}
            </button>
          </div>
        </section>
      </div>
    )}
  </section>;
}
