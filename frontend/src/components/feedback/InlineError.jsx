import Alert from 'react-bootstrap/Alert';

export default function InlineError({ message }) {
  return <Alert variant="danger" className="inline-error" role="alert">
    {message || 'Có lỗi xảy ra. Hãy thử lại.'}
  </Alert>;
}
