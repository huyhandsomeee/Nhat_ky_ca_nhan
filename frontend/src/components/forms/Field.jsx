import { cloneElement, isValidElement } from 'react';
import Form from 'react-bootstrap/Form';

export default function Field({ id, label, hint, error, children }) {
  return <Form.Group className="field" controlId={id}>
    <Form.Label>{label}</Form.Label>
    {withBootstrapControls(children)}
    {hint && <Form.Text className="field-hint">{hint}</Form.Text>}
    {error && <Form.Text className="field-error" role="alert">{error}</Form.Text>}
  </Form.Group>;
}

function withBootstrapControls(children) {
  return Array.isArray(children)
    ? children.map((child) => withBootstrapControls(child))
    : isValidElement(children)
      ? replaceControl(children)
      : children;
}

function replaceControl(element) {
  if (element.type === 'input') {
    if (['checkbox', 'radio', 'file', 'hidden'].includes(element.props.type)) return element;
    return <Form.Control {...element.props} />;
  }
  if (element.type === 'textarea') return <Form.Control as="textarea" {...element.props} />;
  if (element.type === 'select') return <Form.Select {...element.props} />;
  if (!element.props.children) return element;

  return cloneElement(element, {}, withBootstrapControls(element.props.children));
}
