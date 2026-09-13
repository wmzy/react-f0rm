---
sidebar_position: 4
---

# Hook-free register binding

`form.register(name, options?)` is react-hook-form's `register` contract without a hook: spread the returned props onto an uncontrolled element, and the element never re-renders — the store still carries every write, so `getValues`/submit/validation read it and `rules` ride the same gated pipeline `useField` uses.

```tsx
import { Form, ErrorSummary, useError, createForm } from 'react-f0rm';

const form = createForm({
  initialValues: { email: '', password: '' }
});

// The input never re-renders — live state lives in this small reader.
function FieldError({ name }) {
  const error = useError(form, name);
  return error ? <span role='alert'>{error}</span> : null;
}

export default function RegisterForm() {
  return (
    <Form
      form={form}
      shouldFocusError={false} // the summary box takes focus instead
      onValidSubmit={values => console.log(values)}
    >
      <ErrorSummary />
      <div>
        <label>Email</label>
        <input {...form.register('email', { rules: { required: true } })} />
        <FieldError name='email' />
      </div>
      <div>
        <label>Password</label>
        <input
          type='password'
          {...form.register('password', { rules: { minLength: 8 } })}
        />
        <FieldError name='password' />
      </div>
      <button type='submit'>Sign up</button>
    </Form>
  );
}
```

Submit the empty form: `ErrorSummary` lists both rule errors and links each to its input; `FieldError` re-renders while the inputs stay asleep.

## Dynamic and conditional fields

`register` needs no hooks, so it works in loops and conditionally-rendered sections that hooks cannot enter. The ref attach seeds the element's `defaultValue`/`checked` into the store and wires the `'focusError'` channel; detach tombstones the path unless `shouldUnregister: false`:

```tsx
import { Form, removeField, setValue, useValue, createForm } from 'react-f0rm';

const form = createForm({
  initialValues: { emails: ['a@example.com'] }
});

function DynamicEmails() {
  const emails = useValue(form, 'emails'); // live read, separate component
  return (
    <div>
      {(emails ?? []).map((email, index) => (
        <div key={index}>
          <input
            {...form.register(`emails[${index}]`, { rules: { required: true } })}
          />
          <button
            type='button'
            onClick={() => removeField(form, `emails[${index}]`)}
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type='button'
        onClick={() => setValue(form, `emails[${(emails ?? []).length}]`, '')}
      >
        Add email
      </button>
    </div>
  );
}

export default function EmailsForm() {
  return (
    <Form form={form} onValidSubmit={values => console.log(values)}>
      <DynamicEmails />
      <button type='submit'>Save</button>
    </Form>
  );
}
```

What each piece demonstrates:

- **No re-render on the bound element** — the spread props bind DOM directly; readers (`useError`/`useValue`) are the components that subscribe, so a keystroke re-renders the error span, not the input.
- **Rules ride the pipeline** — `rules`/`mode`/`valueAsNumber`/`valueAsDate`/`eventToValue` behave exactly as on `<Field>`; extraction auto-detects file and checkbox inputs.
- **A11y stays wired** — errored bindings set `aria-invalid`/`aria-describedby`, and `ErrorSummary` completes the `role='alert'` chain with focus links (`shouldFocusError={false}` lets the box win the failed-submit focus).

The hook-side counterpart is `useField({ uncontrolled: true })` — same store behavior, hook-shaped API. See [Binding without hooks](../api/use-form.md#binding-without-hooks--formregister), the [Hooks Reference](../guides/hooks-reference.md#formregister--the-non-hook-binding) and [Error Summary](../api/error-summary.md).
