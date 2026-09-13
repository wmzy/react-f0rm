---
sidebar_position: 4
---

# useField Hook

Low-level hook for custom field components.

## Usage

```tsx
function CustomInput({ name }) {
  const { value, error, errorObject, onChange, onBlur } = useField({ name });
  return (
    <div>
      <input value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
      {error && <span role='alert'>{error}</span>}
    </div>
  );
}
```

## Options

| Option | Type | Description |
|--------|------|-------------|
| `name` | `string \| (string\|number)[]` | Field name |
| `form` | `Form` | Explicit form instance — wins over the context and makes the hook work outside a `<Form>` provider |
| `initialValue` | `any` | Override initial value |
| `validate` | `(value, meta) => string \| FieldError \| (string\|FieldError)[] \| undefined \| Promise<…>` | Validator (strings are normalized to `{type: 'custom', message}`); `meta` is `{form, path, signal}` — `meta.signal` aborts as soon as the round is superseded |
| `rules` | `FieldRules` | Declarative constraints (`required` / `min` / `max` / `minLength` / `maxLength` / `pattern` / `validate`) compiled into a validator that runs before `validate` — see [Rules](#rules) |
| `validateDebounce` | `number` | Milliseconds to debounce this field's validation kicks (default `0` — validate immediately); while the timer is pending the field counts as validating, so `trigger`/submit wait out the window. Only the last kick inside the window runs |
| `validateDeps` | `FieldPath<T>[]` | Fields whose **user changes re-run this field's validator** — the per-field shape of the form-level `validateDeps` (cross-field rules reported as field errors, queryable via `getError`/`renderError`). User changes only; a passing re-run clears the error, `validateDebounce` applies, and listing the field's own path is a no-op — see [Field-to-field Linkage](../guides/validation.md#field-to-field-linkage-validatedeps-on-usefield) |
| `mode` | `ValidationMode` | Per-field validation timing override — this field validates on its own schedule instead of the form-level `createForm({mode})` (e.g. one `'onBlur'` field on an `'onSubmit'` form). `reValidateMode` stays form-level: once any field has an error, re-validation follows the form's flag for every field — see [Validation Timing](../guides/validation.md#validation-timing) |
| `asyncAlways` | `boolean` | Run this field's debounced validator even when its `required` gate failed — the gate's errors land immediately, the validator's own result lands alongside them per-source. Falls back to the form-level `createForm({asyncAlways})` flag; `false` opts a field out of an asyncAlways form — see [asyncAlways](../guides/validation.md#asyncalways) |
| `validateOnMount` | `boolean` | Validate this field once on mount instead of waiting for the first submit/change — overrides the form-level `createForm({validateOnMount})` flag in either direction. Deferred behind an async `initialValues` source; validator-less fields never kick (a pre-mounted server error survives) |
| `delayError` | `number` | Milliseconds to hold a **newly appearing** error back from the render — render layer only, the form's error state stays immediate; only the none → some transition waits, an error cleared inside the window never shows — see [Delaying Error Display](../guides/validation.md#delaying-error-display) |
| `disabled` | `boolean` | Disable this field — OR-ed with the form-level flag (`createForm({disabled})` / `setDisabled`) into the result's `disabled`; a field cannot opt out of a disabled form |
| `uncontrolled` | `boolean` | Pin the value at mount and skip the value subscription — typing re-renders nothing (the store still carries every write; errors/touched/disabled/validating still re-render). Bind with `defaultValue` + `ref={focusRef}`; bulk operations (reset/setInitialValues) sync the DOM element directly, RHF-`register`-style |
| `eventToValue` | `(event) => any` | Custom extractor for `inputProps`' event-based `onChange`; the default follows the element's own protocol — `target.files` for file inputs, `target.checked` for checkboxes, `target.valueAsNumber`/`target.valueAsDate` under their flags, `target.value` otherwise. The headless `onChange(value)` stays raw-value either way — extraction lives in `inputProps` only |
| `valueAsNumber` | `boolean` | Store `e.target.valueAsNumber` instead of the string value (RHF `register` option for `<input type="number">`); `NaN` passes through when the input cannot be parsed. `eventToValue` wins |
| `valueAsDate` | `boolean` | Store `e.target.valueAsDate` instead of the string value (RHF `register` option for date/time inputs); `null` passes through when the input cannot be parsed. `eventToValue` wins |
| `type` | `string` | The input's type for `inputProps` — `'checkbox'` spreads `checked` instead of `value`, `'file'` spreads neither |
| `shouldUnregister` | `boolean` | Remove the field on unmount (default: `true`) |

## Rules

For declarative constraints, pass `rules` instead of hand-writing a `validate` function. Rule failures land in the form's error state as `FieldError`s (`type` is the rule name) carrying your message, so any design system can render them uniformly instead of the browser's validity bubble:

```tsx
const {value, onChange, error} = useField({
  name: 'age',
  rules: {
    required: 'Age is required',
    min: 18,
    messages: {min: 'Must be an adult'}
  }
});
```

| Rule | Value | Fails when | Default message |
|------|-------|------------|-----------------|
| `required` | `string \| true` | value is `''`, `undefined` or `null` (`0` and `false` count as filled) | `'This field is required'` |
| `min` | `number` | `Number(value) < min` — values converting to `NaN` skip the rule | `` `Must be at least ${min}` `` |
| `max` | `number` | `Number(value) > max` — `NaN` skips | `` `Must be at most ${max}` `` |
| `minLength` | `number` | a string value is shorter — non-strings skip | `` `Must be at least ${n} characters` `` |
| `maxLength` | `number` | a string value is longer — non-strings skip | `` `Must be at most ${n} characters` `` |
| `pattern` | `{value: RegExp, message: string}` | `pattern.value.test(value)` is false | the given `message` |
| `validate` | `fn \| Record<string, fn>` | the callback returns an error (string or `FieldError`) | the returned message |

`validate` is react-hook-form's `register({validate})` shape: one function, or a record of named functions. Each runs after the declarative checks — and only when they passed. A returned error keeps its message; its `type` becomes the record key (`'validate'` for the single-function form).

The optional top-level `messages` record overrides messages per rule type (`min`, `max`, `minLength`, `maxLength`, `pattern`) — useful for centralizing or localizing them.

Semantics:

- A failing `required` short-circuits the rest — an empty value reports only its `required` error, not a full panel.
- Every other failing rule collects into one ordered `FieldError[]` (see [Multiple Errors per Field](../guides/validation.md#multiple-errors-per-field)).
- `rules` composes with `validate`: rules run first, then `validate` (awaited when async), merging both sources' errors with rules ahead.
- Rules ride the exact same pipeline as `validate` — `mode`, `reValidateMode`, `validateDebounce` and `meta.signal` all apply unchanged.

HTML attributes (`required`, `type='email'`, `min`, …) keep running through the browser's `checkValidity` bubble; `rules` is the state-side alternative — failures are queryable (`getErrors`, `error`, `errors`), renderable by any UI, and carry your own messages. Prefer `rules` whenever the error text must be controlled. On bound components (`Field`/`Checkbox`/`Select`) the declarative subset also renders as native constraint attributes for a11y/`:invalid` styling — headless `useField` consumers attach them manually.

## Returns

| Property | Type | Description |
|----------|------|-------------|
| `form` | `Form` | The form instance this field is bound to (explicit prop or context) |
| `value` | `any` | Current field value |
| `error` | `string \| undefined` | Current error's message string (for display) |
| `errorObject` | `FieldError \| undefined` | Full error object (`{type, message}`) |
| `errors` | `FieldError[]` | Every error registered for the field, insertion order — `error`/`errorObject` are its first entry; empty and reference-stable when clean |
| `isDirty` | `boolean` | Whether the field is dirty — a live value exists and differs from the field's effective baseline (committed `shouldDirty: false` baselines included). Live in controlled mode; **pinned at mount in uncontrolled mode** (like `value`) so typing never re-renders the field — `useIsFieldDirty(form, name)` is the live scoped channel for either mode |
| `validating` | `boolean` | Whether a validator round for this field is in flight — a pending debounce window or an unresolved async validator (the reactive `getFieldState(form, name).isValidating`) |
| `onChange` | `(value: any) => void` | Update value — the headless channel: it takes the **raw value** (design-system controls hand values, not events). See `inputProps` for the event-based DOM binding |
| `onBlur` | `() => void` | Mark as touched |
| `name` | `string` | Serialized field name (path key) |
| `disabled` | `boolean` | Merged disabled flag — `form.disabled || own option === true || (not opted out with false && an ancestor declared disabled)`. A parent field's `disabled: true` disables its descendants (RHF subtree semantics); `disabled: false` on a descendant opts back out. The form-level flag cannot be opted out of |
| `focusRef` | `(el: any) => void` | Callback ref carrying the focus channel — attach it for `setFocus` / failed-submit auto-focus |
| `inputProps` | `UseFieldInputProps` | DOM-ready props for `<input {...field.inputProps} />`: `name`, `value`/`defaultValue`/`checked` (per `type` and `uncontrolled`), event-based `onChange` (extraction via `eventToValue`/`valueAsNumber`/`valueAsDate`, file/checkbox auto-detected), `onBlur`, `ref` (the focus channel), `disabled`, and `aria-invalid`/`aria-describedby` while an error is live — render the message element with `fieldErrorId(name)` to complete the chain. Spread it first so your own props win |

The `inputProps` binding is the same contract `<Field>` renders — one spread instead of hand-wiring:

```tsx
const {inputProps, error} = useField({name: 'email'});
return (
  <>
    <input {...inputProps} placeholder="you@example.com" />
    {error && <span role="alert" id={fieldErrorId('email')}>{error}</span>}
  </>
);
```

## Unregister Semantics

On unmount the field is removed and leaves a **tombstone**: `getValues()` omits the field instead of falling back to `initialValues`. Writing the path again (e.g. a remounted field or a rewritten parent array) revives the branch and clears the tombstone. Pass `shouldUnregister: false` to keep the value after unmount.
