import { Container } from 'react-bootstrap';
import SiteHeader from '../SiteHeader';

export default function SiteLayout({ children }) {
  return <div className="site-frame">
    <SiteHeader />
    <Container as="main" fluid className="page-main p-0">{children}</Container>
    <footer className="site-footer"><span>Viết cho riêng mình. Chia sẻ khi bạn muốn.</span><span>Nhật ký cá nhân</span></footer>
  </div>;
}
