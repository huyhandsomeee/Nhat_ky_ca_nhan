import { Spinner } from 'react-bootstrap';

export default function LoadingState() {
  return <div className="loading-state" role="status">
    <Spinner animation="border" size="sm" aria-hidden="true" />
    <span>Đang mở trang viết…</span>
  </div>;
}
