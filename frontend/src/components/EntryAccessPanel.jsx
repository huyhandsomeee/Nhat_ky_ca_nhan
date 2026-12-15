import { useEffect, useState } from 'react';
import { api, jsonBody } from '../api';
import { InlineError, UserAvatar } from './ui';

const ROLES = [
  ['VIEWER', 'Chỉ xem'],
  ['COMMENTER', 'Xem và bình luận'],
  ['EDITOR', 'Xem và sửa'],
  ['BLOCKED', 'Chặn bài này']
];

export default function EntryAccessPanel({ entryId, onClose, onRestrictedChange }) {
  const [grants, setGrants] = useState([]);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [role, setRole] = useState('VIEWER');
  const [restricted, setRestricted] = useState(false);
  const [visibility, setVisibility] = useState('private');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function loadGrants() {
    try {
      const data = await api(`/api/entries/${entryId}/access`);
      setGrants(data.grants || []);
      setRestricted(Boolean(data.restricted));
      onRestrictedChange?.(Boolean(data.restricted));
      setVisibility(data.visibility);
      setError('');
    } catch (reason) { setError(reason.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadGrants(); }, [entryId]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) { setUsers([]); return undefined; }
    let active = true;
    const timer = setTimeout(() => api(`/api/entries/share-users?q=${encodeURIComponent(term)}`)
      .then((data) => { if (active) setUsers(data.users || []); })
      .catch((reason) => { if (active) setError(reason.message); }), 180);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  async function saveGrant(user, nextRole) {
    setSaving(true);
    setError('');
    try {
      await api(`/api/entries/${entryId}/access/${user.id}`, { method: 'PUT', body: jsonBody({ role: nextRole }) });
      setSelected(null);
      setQuery('');
      setUsers([]);
      await loadGrants();
    } catch (reason) { setError(reason.message); }
    finally { setSaving(false); }
  }

  async function removeGrant(user) {
    setSaving(true);
    setError('');
    try {
      await api(`/api/entries/${entryId}/access/${user.id}`, { method: 'DELETE' });
      await loadGrants();
    } catch (reason) { setError(reason.message); }
    finally { setSaving(false); }
  }

  async function updateRestriction(nextValue) {
    setSaving(true);
    setError('');
    try {
      const data = await api(`/api/entries/${entryId}/access`, { method: 'PATCH', body: jsonBody({ restricted: nextValue }) });
      setRestricted(data.restricted);
      onRestrictedChange?.(Boolean(data.restricted));
    } catch (reason) { setError(reason.message); }
    finally { setSaving(false); }
  }

  return <div className="access-panel-backdrop">
    <section className="access-panel" role="dialog" aria-modal="true" aria-labelledby="access-panel-title">
      <header className="access-panel-header"><div><p className="eyebrow">Quyền truy cập bài viết</p><h2 id="access-panel-title">Quản lý quyền</h2></div><button type="button" className="text-button" onClick={onClose} aria-label="Đóng">Đóng</button></header>
      <p className="access-panel-note">Người được chia sẻ chỉ có quyền trực tiếp. Bài ở chế độ riêng tư vẫn chỉ chủ bài xem được.</p>
      {error && <InlineError message={error} />}
      <label className="access-restriction-toggle"><input type="checkbox" checked={restricted} disabled={saving || visibility === 'private'} onChange={(event) => updateRestriction(event.target.checked)} /><span><strong>Chỉ người được chọn mới xem được</strong><small>{visibility === 'private' ? 'Bài riêng tư chỉ chủ bài xem được.' : restricted ? 'Người khác không xem được nếu nhận liên kết từ người được chia sẻ.' : 'Hiện bài công khai cho mọi người xem.'}</small></span></label>
      <label className="access-search-label" htmlFor="access-user-search">Tìm theo tên hoặc tên đăng nhập</label>
      <input id="access-user-search" className="access-search" value={query} onChange={(event) => { setQuery(event.target.value); setSelected(null); }} placeholder="Nhập ít nhất 2 ký tự" autoComplete="off" />
      {users.length > 0 && <div className="access-user-results">{users.map((user) => <button type="button" key={user.id} onClick={() => { setSelected(user); setUsers([]); }}><UserAvatar src={user.avatarPath} name={user.displayName} /><span><strong>{user.displayName}</strong><small>@{user.username}</small></span><span aria-hidden="true">Chọn</span></button>)}</div>}
      {selected && <form className="access-grant-form" onSubmit={(event) => { event.preventDefault(); saveGrant(selected, role); }}>
        <div className="access-person"><UserAvatar src={selected.avatarPath} name={selected.displayName} /><span><strong>{selected.displayName}</strong><small>@{selected.username}</small></span></div>
        <label htmlFor="access-new-role">Quyền</label><select id="access-new-role" value={role} onChange={(event) => setRole(event.target.value)}>{ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button className="button button-small" type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Cấp quyền'}</button>
      </form>}
      <div className="access-grants-heading"><h3>Đang được cấp quyền</h3><span>{grants.length}</span></div>
      {loading ? <p className="access-empty">Đang tải…</p> : grants.length ? <ul className="access-grant-list">{grants.map((grant) => <li key={grant.user.id}>
        <div className="access-person"><UserAvatar src={grant.user.avatarPath} name={grant.user.displayName} /><span><strong>{grant.user.displayName}</strong><small>@{grant.user.username}</small></span></div>
        <select aria-label={`Quyền của ${grant.user.displayName}`} value={grant.role} disabled={saving} onChange={(event) => saveGrant(grant.user, event.target.value)}>{ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button type="button" className="text-button danger-text" disabled={saving} onClick={() => removeGrant(grant.user)}>Thu hồi</button>
      </li>)}</ul> : <p className="access-empty">Chưa có ai được cấp quyền riêng.</p>}
    </section>
  </div>;
}
