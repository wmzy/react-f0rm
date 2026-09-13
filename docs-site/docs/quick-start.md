---
sidebar_position: 2
---

# Quick Start

## Installation

```bash
npm install react-f0rm
```

## Basic Usage

```tsx
import { Form, Field } from 'react-f0rm';

function Signup() {
  return (
    <Form
      initialValues={{ email: '', password: '' }}
      onSubmit={(values) => console.log(values)}
    >
      <Field name='email' type='email' placeholder='Email' />
      <Field name='password' type='password' placeholder='Password' />
      <button type='submit'>Sign Up</button>
    </Form>
  );
}
```

## With Validation

Form-level validation lives on the headless creator (`createForm`/`useForm`) — `<Form>` takes no validator props, it consumes the instance:

```tsx
import { createForm, Form, Field } from 'react-f0rm';

const form = createForm({
  initialValues: { email: '' },
  validate: (values) => {
    const errors: Record<string, string> = {};
    if (!values.email) errors.email = 'Required';
    return errors;
  },
});

function Signup() {
  return (
    <Form
      form={form}
      onValidSubmit={(values) => console.log('Valid:', values)}
      onInvalidSubmit={(errors) => console.log('Errors:', errors)}
    >
      <Field name='email' required renderError={(error) => <em>{error}</em>} />
      <button type='submit'>Submit</button>
    </Form>
  );
}
```

`renderError` renders the error message in a `role='alert'` span and links it to the input via `aria-describedby` automatically — and even without it, an errored field still sets `aria-invalid` and describes the element carrying `fieldErrorId(name)`, so a custom error component wiring that id is announced too.

## With Schema Validation

A Standard Schema goes **straight into `validate`** — no resolver import. The form-level variant infers the values type from the schema's output and lands its parsed (coerced) values as the submitted payload; issues without a path become form-level errors on `_form`:

```tsx
import { createForm, Form, Field } from 'react-f0rm';
import { z } from 'zod';

const schema = z
  .object({
    email: z.string().email('Invalid email'),
    password: z.string().min(8, 'Min 8 characters'),
  })
  .refine(v => v.password !== v.email, {
    message: 'Password must differ from the email',
    path: ['password'],
  });

const form = createForm({
  initialValues: { email: '', password: '' },
  validate: schema, // cross-field refinements run too
});

function Signup() {
  return (
    <Form form={form} onValidSubmit={(values) => console.log(values)}>
      <Field name='email' renderError={(error) => <em>{error}</em>} />
      <Field name='password' type='password' renderError={(error) => <em>{error}</em>} />
      <button type='submit'>Sign Up</button>
    </Form>
  );
}
```

Any library implementing the [Standard Schema](https://standardschema.dev) spec (zod v3.24+/v4, valibot v1, arktype, …) works the same way. For field-level binding, pass a field schema directly (`<Field name='email' validate={z.string().email()} />`) or use one adapter — see [Schema Resolvers](./api/resolvers.md).

## Try It Live

Every bound component, the field-array movers, the hook-free `register` binding, the devtools and the uncontrolled mode run in the deployed [Storybook gallery](https://wmzy.github.io/react-f0rm/storybook). From this repo, `npm run storybook` serves the same gallery locally with live code editing.
