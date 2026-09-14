---
sidebar_position: 4
---

# Hook-free register binding

`form.register(name, options?)` is react-hook-form's `register` contract without a hook: spread the returned props onto an uncontrolled element, and the element never re-renders — the store still carries every write, so `getValues`/submit/validation read it and `rules` ride the same gated pipeline `useField` uses.

```tsx
import { Form, ErrorSummary, useError, fieldErrorId, createForm } from 'react-f0rm';

const form = createForm({
  initialValues: { email: '', password: '' }
});

// The input never re-renders — live state lives in this small reader.
// The id completes ErrorSummary's link target (fieldErrorId).
function FieldError({ name }) {
  const error = useError(form, name);
  return error ? <span role='alert' id={fieldErrorId(name)}>{error}</span> : null;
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
        <label htmlFor='email'>Email</label>
        <input
          id='email'
          {...form.register('email', { rules: { required: true } })}
        />
        <FieldError name='email' />
      </div>
      <div>
        <label htmlFor='password'>Password</label>
        <input
          id='password'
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

`register` needs no hook per input, so it binds elements a hook cannot live in — loops, conditionally-rendered sections, non-React adapters. The list itself rides `useFieldArray` for row identity and whole-branch add/remove writes; every input stays a bare spread. The ref attach seeds the element's `defaultValue`/`checked` into the store and wires the `'focusError'` channel; detach tombstones the path unless `shouldUnregister: false`:

```tsx
import { Form, useFieldArray, createForm } from 'react-f0rm';

const form = createForm({
  initialValues: { emails: ['a@example.com'] }
});

function DynamicEmails() {
  const { fields, append, remove } = useFieldArray({ name: 'emails', form });
  return (
    <div>
      {fields.map(field => (
        <div key={field.id}>
          <input
            {...form.register(`emails[${field.index}]`, { rules: { required: true } })}
          />
          <button type='button' onClick={() => remove(field.index)}>
            Remove
          </button>
        </div>
      ))}
      <button type='button' onClick={() => append('')}>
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

- **Every input stays hook-free** — each row is still a bare `{...form.register(...)}` spread with zero subscriptions; `useFieldArray` owns the list (stable row ids, add/remove as whole-branch writes) so no input ever re-renders.
- **Key rows by the stable `field.id`, never the index** — an uncontrolled input owns its DOM value outside React's control, so index keys would leave shifted rows displaying their previous occupant's text after a removal. Stable ids keep each row's element married to its store path (the same recipe react-hook-form's own `useFieldArray` examples use).
- **Rules ride the pipeline** — `rules`/`mode`/`valueAsNumber`/`valueAsDate`/`eventToValue` behave exactly as on `<Field>`; extraction auto-detects file and checkbox inputs.
- **Focus stays wired** — the ref subscribes the `'focusError'` channel, so a failed submit's auto-focus and `ErrorSummary`'s links reach the input even though it never re-renders (`shouldFocusError={false}` lets the box win the failed-submit focus). `aria-invalid`/`aria-describedby` are `<Field>`/`inputProps` territory — a register-bound element has no render to derive them from; the error reader component above carries the `role='alert'` + `fieldErrorId(name)` side of the chain.

The hook-side counterpart is `useField({ uncontrolled: true })` — same store behavior, hook-shaped API. See [Binding without hooks](../api/use-form.md#binding-without-hooks--formregister), the [Hooks Reference](../guides/hooks-reference.md#formregister--the-non-hook-binding) and [Error Summary](../api/error-summary.md).
