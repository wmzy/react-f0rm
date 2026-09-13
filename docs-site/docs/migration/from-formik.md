---
sidebar_position: 1
---

# Migrating from Formik

## Key Differences

| Feature | Formik | react-f0rm |
|---------|--------|------------|
| State management | React state | Event emitter |
| Re-renders | Form-level | Field-level |
| Bundle size | ~12.8 KB gzip | 15.2 KB gzip core |
| Validation | Built-in + Yup (`validationSchema`) | Per-field validators + Standard Schema (zod/valibot/arktype/… straight into `validate`); zod/yup resolvers shipped too |

## Migration Steps

### 1. Replace imports
```diff
- import { Formik, Form, Field } from 'formik';
+ import { Form, Field } from 'react-f0rm';
```

### 2. Update Form props
```diff
- <Formik initialValues={...} onSubmit={...} validate={...}>
-   <Form>
+ const form = useForm({initialValues: {...}, validate: {...}});
+ <Form form={form} onSubmit={...}>
```

`validate` — and every form-level validation option (`validateDeps`, `validateMode`, `validateDebounce`) — lives on the headless creator (`useForm`/`createForm`), not on `<Form>`. Pass the instance through `form`.

### 3. Update Field usage

Field binding maps 1:1 — `name`, `type`, per-field `validate` and `rules` all land on the same props. The real change is error display: Formik's `<ErrorMessage name="x" />` has no standalone counterpart — error rendering attaches to the field through `renderError` (a `role='alert'` span wired to the input via `aria-describedby`), or to any element carrying `fieldErrorId(name)`:

```diff
- <Field name="email" type="email" />
- <ErrorMessage name="email" component="div" />
+ <Field
+   name="email"
+   type="email"
+   renderError={(error) => <div className="error">{error}</div>}
+ />
```

`renderError` receives the message string; `useError(form, name)` / `useFieldErrors(form, name)` expose the same errors headlessly when the message must live outside the field (see [Error Rendering & Accessibility](../api/field.md#error-rendering--accessibility)).

### 4. Replace useFormik with useForm
```diff
- const formik = useFormik({...});
+ const form = useForm({...});
+ const value = useValue(form, 'fieldName');
```
