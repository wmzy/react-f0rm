---
sidebar_position: 1
---

# Basic Form

```tsx
import { Form, Field } from 'react-f0rm';

export default function ContactForm() {
  return (
    <Form
      initialValues={{ name: '', email: '', message: '' }}
      onValidSubmit={(values) => {
        alert(JSON.stringify(values, null, 2));
      }}
    >
      <div>
        <label htmlFor='name'>Name</label>
        <Field id='name' name='name' required />
      </div>
      <div>
        <label htmlFor='email'>Email</label>
        <Field id='email' name='email' type='email' required />
      </div>
      <div>
        <label htmlFor='message'>Message</label>
        <Field id='message' name='message' as='textarea' required />
      </div>
      <button type='submit'>Send</button>
    </Form>
  );
}
```

The `required` attributes are enforced by the browser's constraint validation — `<Form>` gates submission on `checkValidity()` and surfaces failures through `reportValidity()` bubbles. Native failures never enter the store, so inline messages need store-side errors: pass `rules` instead of the bare attribute (the same native attrs are derived for a11y/`:invalid` styling) and render the store's verdict with `renderError`. On submit the native gate fires first while the attrs are present — turn it off with `shouldUseNativeValidation={false}` to make the store the only verdict:

```tsx
<Form
  initialValues={{ email: '' }}
  shouldUseNativeValidation={false}
  onValidSubmit={(values) => console.log(values)}
>
  <Field
    name='email'
    type='email'
    rules={{ required: 'Email is required' }}
    renderError={(error) => <em>{error}</em>}
  />
  <button type='submit'>Send</button>
</Form>
```

With the default gate kept on, the store verdict still lands from mode-driven change/blur kicks (`mode: 'onChange'`/`'onBlur'`) — see [Validation Timing](../guides/validation.md#validation-timing).
