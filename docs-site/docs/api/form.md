---
sidebar_position: 1
---

# Form Component

The root component that provides form context.

## Props

| Prop | Type | Description |
|------|------|-------------|
| `initialValues` | `T` | Initial form values |
| `form` | `Form<T>` | External form instance (from `useForm`) — the component then only provides context and submit handling |
| `context` | `React.Context<Form<any> \| null>` | Provide into an isolated context from [`createFormContext()`](./create-form-context.md) instead of the module-level one — `<Form context={ProfileForm.context}>` keeps the component's full submit machinery while the factory's bound hooks (`ProfileForm.useField`, `ProfileForm.useFormContext`, …) resolve this form from their private context. The module-level `useFormContext()` / `useField` do not see it; that is the point of the isolation. Omitted, the form lands in the module-level context as before |
| `onSubmit` | `(values: T, e: FormEvent) => void` | Called after validation passes, before `onValidSubmit` |
| `onValidSubmit` | `(values: T, e: FormEvent) => void` | Called after `onSubmit` when validation passes |
| `onInvalidSubmit` | `(errors: {path: string; type: string; message: string}[], values: T) => void` | Called when validation fails; `errors` is an array in insertion order — `path` is the dotted field path (`'a.b'`, `'list.0'`), `type` the error kind (`'custom'` for plain string errors, the rule name for `rules` failures, `'standard'`/`'server'` for schema/server verdicts, `'native'` when the native gate stopped the attempt — browser-localized message), `message` the display text |
| `action` | `string \| ((formData: FormData) => void \| Promise<void \| ActionErrorResult>)` | Server Action target: after validation passes, the schema-coerced values become `FormData` and dispatch here; the function's return may carry `{errors: {field: msg}}` — landed as per-field `type: 'server'` errors, submit counts unsuccessful. A **URL string** instead renders the native `action` attribute for progressive enhancement (no-JS posts raw `FormData`, JS runs the validated pipeline) |
| `values` | `T` | Controlled external values: a genuinely changed object re-syncs via `setInitialValues` (uncommitted edits discarded, touched/errors kept); structurally equal content never re-syncs, so inline literals per render don't clobber typing |
| `shouldUnregister` | `boolean` | Form-level default for a bound field's unmount behavior: `true` tombstones (drop the value from `getValues()`), `false` keeps it (RHF semantics) — a field's own option overrides |
| `validateOnMount` | `boolean` | Validate on mount: every mounted field with a validator kicks once after mount and the form-level `validate` runs once; a field's own prop overrides in either direction |
| `disabled` | `boolean` | Disable every bound field (fields OR this flag with their own option); `undefined` leaves the form-level flag untouched |
| `asyncAlways` | `boolean` | Form-level default for a field's `asyncAlways`; a field's own prop overrides in either direction |
| `shouldFocusError` | `boolean` | Focus the first errored field after a failed submit (default `true`) |
| `shouldUseNativeValidation` | `boolean` | Whether native constraint validation gates submission (default `true`); seeds the created form's flag and this form's submit wiring — see [below](#native-validation-gate) |

Also accepts all native `<form>` HTML attributes.

## Native Validation Gate

The rendered `<form>` always sets `noValidate` — the browser's built-in blocked-submit UI is suppressed. Native constraint validation still gates submission:

1. On submit, the form element's `checkValidity()` runs **before** custom validators.
2. If a native constraint fails (`required`, `type=email`, `minLength`, …), `reportValidity()` surfaces the offending constraint as a native bubble, `onInvalidSubmit` fires with the current errors, and submission stops.
3. `onSubmit` / `onValidSubmit` only run once every native constraint passes *and* custom validation succeeds.

With `shouldUseNativeValidation={false}` (or `createForm({shouldUseNativeValidation: false})`) the gate is skipped entirely — `checkValidity()`/`reportValidity()` stop gating submits and your validators become the only verdict (custom-validator-only forms; targets without `checkValidity` are always exempt).

## Example

```tsx
<Form
  initialValues={{ name: '' }}
  onValidSubmit={(values) => saveUser(values)}
  onInvalidSubmit={(errors) => {
    // Bare `required` fails the native gate first — no store error is
    // written: [{path: 'name', type: 'native', message: '<browser-localized>'}].
    // For your own messages, use `rules`/`validate` (the store verdict
    // lands with the gate off, or from mode-driven change/blur kicks).
    showError(errors);
  }}
>
  <Field name='name' required />
  <button type='submit'>Save</button>
</Form>
```
