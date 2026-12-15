import { Link } from 'react-router-dom';
import { apiUrl } from '../api';
import LoadingState from './feedback/LoadingState';
import InlineError from './feedback/InlineError';
import Field from './forms/Field';

export function UserAvatar({ src, name, className = '' }) {
  return <span className={`user-avatar ${className}`} aria-hidden="true">
    {src ? <img src={src.startsWith('/api/') ? apiUrl(src) : src} alt="" /> : <span>{(name || 'N').trim().slice(0, 1).toLocaleUpperCase('vi-VN')}</span>}
  </span>;
}

export { Field, InlineError };

export const Loading = LoadingState;

export function EmptyState({ title, body, action }) {
  return <div className="empty-state"><span className="empty-mark" aria-hidden="true">✳</span><h3>{title}</h3><p>{body}</p>{action}</div>;
}

export function NotFound() {
  return <div className="empty-state"><span className="eyebrow">404</span><h1>Không tìm thấy trang này.</h1><p>Có thể đường dẫn đã đổi hoặc bài viết không còn công khai.</p><Link className="text-link" to="/explore">Về góc chia sẻ</Link></div>;
}
