# Validation

Everything in this guide answers one question — *where does this check live?* The fastest route to each answer:

| You want | Mechanism | Section |
|---|---|---|
| One field's own checks (sync or async logic) | `validate` on `Field` / `useField` | [Field-level Validation](#field-level-validation) |
| Declarative constraints with your own messages | `rules` (`required`/`min`/`max`/`minLength`/`maxLength`/`pattern`) | [Rules](#rules) |
| Cross-field or whole-form checks | `validate` on `createForm`/`useForm`, plus `validateDeps`/`validateMode` to re-run it | [Form-level Validation](#form-level-validation) |
| Any Standard Schema library (zod, valibot, arktype, …) | the schema straight into `validate` | [Schema Validation](#schema-validation) |
| Debounce, cancellation, "run even when `required` fails" | `validateDebounce`, `meta.signal`, `asyncAlways` | [Async Validation](#async-validation) |
| Validate on demand (wizard step, before navigating) | `trigger` | [Manual Trigger](#manual-trigger) |
| Control when errors appear and clear | `mode` / `reValidateMode` | [Validation Timing](#validation-timing) |
| Land server/API verdicts after submit | `setServerErrors` / `{errors}` from a server action | [Server-side Errors](#server-side-errors) |

## Field-level Validation

Pass a `validate` function to `<Field>`. It may return a plain message string (normalized to `{type: 'custom', message}`) or a full `FieldError`:

```tsx
<Field
  name='email'
  validate={(value) => {
    if (!value) return 'Required';
    if (!value.includes('@')) return {type: 'format', message: 'Invalid email'};
  }}
/>
```

The validator receives `(value, meta)` where `meta` is `{form, path, signal}`. Async validators (returning a Promise) are supported; `meta.signal` aborts as soon as the round is superseded (see [Async Validation](#async-validation)).

## Rules

For declarative constraints, pass `rules` to `Field` (or any bound component — `Checkbox`, `Select` — or `useField`) instead of hand-writing a `validate` function. Rule failures land in the form's error state as `FieldError`s (`type` is the rule name) carrying your message, so any design system can render them uniformly instead of the browser's validity bubble:

```tsx
<Field
  name='age'
  rules={{
    required: 'Age is required',
    min: 18,
    messages: {min: 'Must be an adult'}
  }}
/>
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

`validate` is react-hook-form's `register({validate})` shape: one function, or a record of named functions. Each runs after the declarative checks — and only when they passed (`required` failing short-circuits the rest). A returned error keeps its message; its `type` becomes the record key (`'validate'` for the single-function form), so consumers can switch on `error.type` like with every declarative rule:

```tsx
<Field
  name='username'
  rules={{
    required: true,
    validate: {
      notReserved: v => (v === 'admin' ? 'That name is taken' : undefined),
      noSpaces: v => (/\s/.test(v) ? 'No spaces allowed' : undefined)
    }
  }}
/>
```

The optional top-level `messages` record overrides messages per rule type (`min`, `max`, `minLength`, `maxLength`, `pattern`) — useful for centralizing or localizing them.

To localize the **defaults** for every field at once, pass a `messages` table to `createForm`/`useForm` — i18n in one place instead of repeating overrides per field. Each entry is a string with a `{bound}` placeholder (replaced with the rule's bound) or a function receiving the bound:

```tsx
const form = useForm({
  messages: {
    required: '此字段为必填项',
    minLength: '至少输入 {bound} 个字符',
    maxLength: n => `最多输入 ${n} 个字符`
  }
});
```

Resolution order per rule: the field's own message (the `required` string, `rules.messages`, `pattern.message`) → the form-level table → the built-in English default.

Semantics:

- A failing `required` short-circuits the rest — an empty value reports only its `required` error, not a full panel.
- Every other failing rule collects into one ordered `FieldError[]` (see [Multiple Errors per Field](#multiple-errors-per-field)).
- `rules` composes with `validate`: rules run first, then `validate` (awaited when async), merging both sources' errors with rules ahead.
- Rules ride the exact same pipeline as `validate` — `mode`, `reValidateMode`, `validateDebounce` and `meta.signal` all apply unchanged.

Rules render as **native constraint attributes** too: the declarative subset (`required`, `min`, `max`, `minLength`, `maxLength`, `pattern`) lands on the element for browser and assistive-tech hints — `:invalid`/`:user-invalid` styling, screen-reader announcements, mobile input modes. The store pipeline stays the source of truth for messages: rule failures still land in the form's error state and render through `renderError`/`aria-invalid`, never through a browser bubble you don't control. A user-passed `required`/`pattern`/… prop always wins over the derived attribute. `validate` callbacks have no native counterpart and are skipped.

Native constraints vs `rules`: HTML attributes keep running through the browser's `checkValidity`, whose bubble remains the pre-submit fallback. `rules` is the state-side alternative — failures are queryable (`getErrors`, `error`, `errors`), renderable by any UI, and carry your own messages — with the native attributes layered on top for a11y and styling. Prefer `rules` whenever the error text must be controlled.

One interplay to know on submit: the derived attributes make the native gate fire **first**, so on a submit-gated form (`mode: 'onSubmit'`) an empty `rules={{required: true}}` field surfaces the browser bubble and never writes its store error from that attempt — `renderError` stays empty and `onInvalidSubmit` receives `type: 'native'`. The store verdict (and the inline message) lands from mode-driven change/blur kicks, or from submit when `shouldUseNativeValidation={false}` moves the verdict off the gate — the derived attributes stay on the element either way.

## Form-level Validation

Pass a `validate` function to `createForm`/`useForm` — the headless creators. `<Form>` takes no validator props; it consumes the instance through `form`. The result may be **nested** — nested objects are flattened onto field paths, so `{user: {name: 'Required'}}` sets the error on `'user.name'`. Array values contribute their first non-empty string (zod `flatten()` formErrors style). Falsy leaves are skipped:

```tsx
const form = useForm({
  initialValues: { password: '', confirm: '' },
  validate: (values) => {
    if (values.password !== values.confirm) {
      return { confirm: 'Passwords must match' };
    }
    return {};
  },
});
```

### Re-running on dependent field changes (`validateDeps`)

By default the form-level `validate` runs on `trigger` and submit only — a cross-field error stays on screen even after the user edits the field that would fix it. `validateDeps` declares the fields whose **user changes re-run the form-level `validate`**:

```tsx
const form = useForm({
  initialValues: {password: '', confirm: ''},
  validate: values =>
    values.password !== values.confirm
      ? {confirm: 'Passwords do not match'}
      : {},
  validateDeps: ['password']
});
```

The submit-then-fix flow now works: submit lands the mismatch on `confirm`, editing `password` re-runs the validate, and the passing round makes the error disappear.

The re-run timing rides the same mode matrix as any field validator, evaluated against the changed field's effective `mode` (per-field override included) and the form's `reValidateMode`:

| Situation | Dep change re-runs the form validate? |
|---|---|
| `mode: 'onChange'` / `'all'` (form or the dep field) | yes, error state or not |
| `mode: 'onTouched'`, dep field touched | yes |
| otherwise, the last round's error is live **and** `reValidateMode: 'onChange'` (default) | yes — the submit-then-fix flow |
| `reValidateMode: 'onBlur'` / `'onSubmit'` | no — a change is not a blur; re-runs wait for their own trigger |

Details that fall out of the plumbing:

- **User changes only.** The kick rides the mounted field's own change pipeline, so typing and `changeValue` (component-library bridges) both fire it, while programmatic `setValue` does not — exactly like field validators. A dep path with no mounted field never re-runs the validate.
- **Round-scoped error ownership.** Opting in changes what a re-run may clear: each round first drops the errors the *previous round* wrote, then lands its own result — so a passing re-run clears the stale mismatch. Errors the round never wrote (field validators', `setServerErrors`, manual `setError`) survive it, and a foreign write onto a round-owned path takes the key out of the round's ownership.
- **`validateDebounce` applies.** Dep-change kicks are ordinary kicks: they merge inside the debounce window like `trigger`/submit kicks do.
- Forms that don't set `validateDeps` keep the historical behavior untouched — the form validate runs on `trigger`/submit only, and re-runs never clear earlier errors.

TanStack Form's counterpart is `onChangeListenTo` (v1) / validator `triggers` (v2 alpha); both re-run a validator when listed fields change. react-f0rm keeps the declaration at the form level (the validate belongs to the form) and gates the re-run by the library's own `mode`/`reValidateMode` semantics instead of adding an always-on listener.

### Re-running on every change or blur (`validateMode`)

Enumerating deps gets brittle when most fields feed the cross-field rule (order forms, calculators). `validateMode` declares a cadence instead — TanStack's `validators.onChange`/`validators.onBlur`:

```tsx
const form = useForm({
  initialValues: {quantity: 1, price: 10},
  validate: values =>
    values.quantity > 0 && values.price > 0
      ? {}
      : {quantity: 'Quantity and price must be positive'},
  validateMode: 'onChange' // every user change re-runs the form validate
});
```

- `'onChange'` re-runs on every user change to a bound field, `'onBlur'` on every blur, `'onSubmit'` (the default) keeps the historical submit/trigger-only behavior.
- The same plumbing as `validateDeps` applies: user changes only (never programmatic `setValue`), `validateDebounce` merges kicks, and rounds own their errors — a passing re-run clears exactly what the previous round wrote while field validators' and manual errors survive.
- With a live cadence the round-scoped error ownership is always armed (no opt-in needed), so the submit-then-fix flow works everywhere.

## Schema Validation

Use the Zod or Yup resolvers at field level:

```tsx
import { zodResolver } from 'react-f0rm/resolvers/zod';
import { z } from 'zod';

const emailSchema = z.string().email('Invalid email');

<Field name='email' validate={zodResolver(emailSchema)} />
```

### Standard Schema

One adapter covers every library implementing the [Standard Schema](https://standardschema.dev) spec — zod v3.24+/v4, valibot v1, arktype, and more. Import from `react-f0rm/resolvers/standard-schema`:

```tsx
import {Form, useForm} from 'react-f0rm';
import {
  standardSchemaResolver,
  standardSchemaFormValidator
} from 'react-f0rm/resolvers/standard-schema';
import { z } from 'zod';

// Field-level: validate one value with any ~standard schema
<Field name='email' validate={standardSchemaResolver(z.string().email('Invalid email'))} />

// Form-level: validate the whole values object with one object schema
const schema = z.object({
  name: z.string().min(1, 'Required'),
  email: z.string().email('Invalid email'),
});

function Example() {
  const form = useForm({
    initialValues: { name: '', email: '' },
    validate: standardSchemaFormValidator(schema),
  });
  return <Form form={form}>{/* ... */}</Form>;
}
```

`standardSchemaFormValidator` maps issue paths onto field names automatically (nested paths become nested errors that the form-level flattening resolves per field); issues without a path are form-level errors on the `_form` key. Errors carry `type: 'standard'`.

See [Schema Resolvers](../api/resolvers.md) for details.

## Parsed Values

When a form-level schema validation succeeds, `standardSchemaFormValidator` returns the schema's parsed output, and the form stores it as its **parsed baseline** — the layer `getValues()` reads above `initialValues`:

```tsx
import {useForm, getValues, trigger} from 'react-f0rm';
import {standardSchemaFormValidator} from 'react-f0rm/resolvers/standard-schema';
import {z} from 'zod';

const schema = z.object({age: z.coerce.number().min(18)});

const form = useForm({
  initialValues: {age: ''},
  validate: standardSchemaFormValidator(schema)
});

await trigger(form);
getValues(form); // {age: 42} — a real number, not the raw string
```

- **When it is written back:** each successful form-level validation replaces the baseline with the schema's complete output tree — `getValues()` and the submit callbacks (`onSubmit` / `onValidSubmit`) read coerced/transformed values from then on (`z.coerce.number()` hands back a real `number`; fields the schema dropped disappear from reads).
- **Live edits win:** the baseline sits between `initialValues` and live edits — a field the user changes afterwards still reads its edited value.
- **Parsing is not an edit:** dirty state keeps comparing live edits against the field's effective baseline — `initialValues` unless a committed `shouldDirty: false` write superseded it — never the parsed output, so a successful parse never marks a field dirty.
- **Reset clears it:** `reset()` and `setInitialValues()` drop the whole baseline; `resetField(form, name)` removes the field's path from it so the initial value is pinned back.

## Async Validation

Async validators are first-class. Two knobs keep them cheap and race-free:

### `validateDebounce`

Pass `validateDebounce` (milliseconds) to `Field`, `useField` or any bound component. Validation kicks are delayed by that window; only the last kick inside it runs the validator. While the timer is pending the field counts as **validating**, so `trigger` and submit wait the window out instead of racing it.

### `meta.signal`

Every validator's second argument carries `{form, path, signal}`. The `AbortSignal` fires as soon as the round is superseded — a newer round started, or the field unregistered — so async validators can cancel their underlying work instead of racing a stale result home:

```tsx
<Field
  name='email'
  validateDebounce={300}
  validate={async (value, {signal}) => {
    const res = await fetch(`/api/check-email?email=${encodeURIComponent(value)}`, {signal});
    const {taken} = await res.json();
    if (taken) return {type: 'taken', message: 'Email already registered'};
  }}
/>
```

Stale results are dropped independently of the signal — validators that ignore it stay correct — but passing it to `fetch` (or `AbortSignal.timeout`, timers, …) also cancels the network work itself.

### `asyncAlways`

By default a failing `required` gate short-circuits the field's debounced validator — the expensive check never sees a value the cheap gate already rejects. `asyncAlways` (a `useField`/`Field` option, with a form-level `createForm({asyncAlways})` default) keeps the validator running anyway — TanStack Form's `asyncAlways`: the gate's errors land immediately, then the validator's own result lands **alongside** them, per-source. A passing round clears only its own errors; the gate's verdict stays until the gate itself passes:

```tsx
<Field
  name='email'
  rules={{required: true, pattern: {value: /^\S+@\S+$/, message: 'Invalid email'}}}
  asyncAlways
  validate={async value => {
    // Runs even when the email is empty or malformed — the backend's
    // verdict ("already registered") lands next to the format errors.
    const res = await fetch(`/api/check-email?email=${encodeURIComponent(value)}`);
    const {taken} = await res.json();
    if (taken) return {type: 'taken', message: 'Email already registered'};
  }}
/>
```

The use case: the cheap check fails, and the expensive check should still run — both verdicts belong on screen. Without `asyncAlways` the gate failure owns the kick's outcome.

## Manual Trigger

`trigger(form, name?)` runs field validators on demand — every registered one, or just the fields named by `name` (a single name or an array):

```tsx
import {trigger} from 'react-f0rm';

trigger(form);                               // every registered field validator
trigger(form, 'email');                      // one field
trigger(form, ['user.name', 'user.email']);  // several
```

It returns `Promise<boolean>` that waits for the triggered validation to settle — async validators and pending debounce windows included — and resolves `true` when the triggered scope is error-free, `false` otherwise. It never rejects: landing errors is the expected outcome, not a failure.

```tsx
if (await trigger(form, 'email')) {
  proceed(); // 'email' is now guaranteed error-free
}
```

Without `name` the scope is all fields plus the form-level `validate` result; with `name` only those fields' own errors count and form-level `validate` is skipped (RHF semantics). Fire-and-forget callers may ignore the promise — the validator kicks still happen synchronously.

## Multiple Errors per Field

Every field stores an ordered `FieldError[]`, not a single error. The first entry is what `error`/`errorObject`/`getError` expose; readers wanting all of them use `getFieldErrors(form, name)` or `useFieldErrors(form, name)`:

```tsx
import {getFieldErrors, useFieldErrors, setError} from 'react-f0rm';

const all = getFieldErrors(form, 'password');
// [{type: 'min', message: 'Too short'}, {type: 'pattern', message: 'Needs a digit'}]

setError(form, 'password', [
  {type: 'min', message: 'Too short'},
  {type: 'pattern', message: 'Needs a digit'}
]);
```

`setError` accepts a string, a `FieldError`, an array mixing both, or `undefined` to clear. Schema resolvers pass every issue through — a value breaking several rules collects all of them (Standard Schema/zod by design, yup via `abortEarly: false`) — and `getErrors()` contributes one entry per error.

## Validation Timing

`mode` controls when fields are validated (default: `'onSubmit'`):

- `'onSubmit'` — only on submit
- `'onBlur'` — when the field loses focus
- `'onChange'` — on every change
- `'onTouched'` — on first blur, then on every change
- `'all'` — on both change and blur

```tsx
useForm({ mode: 'onBlur' });
```

`reValidateMode` supplements `mode` in any mode, but only takes effect while **the changed field** already has an error (default: `'onChange'`): `'onChange'` re-validates on every change, `'onBlur'` when the field loses focus, `'onSubmit'` only on submit (no live re-validation).

```tsx
useForm({ mode: 'onSubmit', reValidateMode: 'onChange' });
// validate on submit; after the first error, re-validate live on every keystroke
```

## Delaying Error Display

`delayError` (milliseconds) holds a **newly appearing** error back from the render for a short window — users typing through a field are not interrupted by an error the next keystroke may already fix:

```tsx
<Field name='username' rules={{minLength: 3}} delayError={300} />
```

Pass it to `Field`, `useField` or any bound component (`Checkbox`, `Select`), like `validateDebounce`.

The delay is render-layer only: `error`/`errorObject`/`errors` from `useField` (and everything `Field` derives from them — `aria-invalid`, `renderError`) stay `undefined`/empty until the window passes. The form's error state is never delayed — `trigger`, submit and `getError(form, name)` read the error immediately, unlike react-hook-form's formState-level delay. An error that clears inside the window never shows at all; once an error is visible, later changes (a new message, entries added or removed) apply immediately — only the none → some transition waits.

## Reading Errors

Errors are stored as `FieldError` objects (`{type, message}`) — every field holds an ordered array of them:

- `getError(form, 'email')` → `FieldError | undefined` (the first entry)
- `getFieldErrors(form, 'email')` → `FieldError[]` — every error on the field, insertion order
- `useField(...).error` → the message **string**; `.errorObject` → the full `FieldError`; `.errors` → all of them
- `getErrors(form)` → flattened `{path, type, message}[]` (insertion order, one entry per error)
- `getFirstError(form)` → the first error's message string
- `useFieldErrors(form, 'email')` → reactive `FieldError[]`, reference-stable while clean

See [Multiple Errors per Field](#multiple-errors-per-field).

## Server-side Errors

Client-side validation cannot know what the server rejects — an email already registered, a username taken. `setServerErrors(form, errors)` lands such a response on the same error channel, field by field, with `type: 'server'`:

```tsx
import {setServerErrors} from 'react-f0rm';

async function onSubmit(values) {
  try {
    await api.post('/users', {user: values});
  } catch (e) {
    // e.data.errors: {email: ['has already been taken']} (RealWorld 422)
    setServerErrors(form, e.data.errors);
  }
}
```

- Takes the flat `Record<string, string | string[]>` APIs commonly return — no hand-rolled `Object.entries` + `setError` loop. A string lands as one error, a string array as several (first is what `getError`/`error` expose); an empty array clears that field.
- Existing errors are cleared first — a fresh response describes the current state, not a patch onto stale client errors. Pass `{keepExisting: true}` to layer instead.
- The message renders through the normal machinery (`renderError`, `useError`, `aria-invalid`/`aria-describedby` — see [Field API](../api/field.md#error-rendering--accessibility)), so client and server errors are indistinguishable downstream except by `type`.

The requirement on the API layer is just to keep the structured errors around instead of joining them into one sentence — map the non-2xx body (`{errors: {...}}`) to an error object carrying it (`e.data.errors` above).

## Programmatic Writes (`setValue` options)

The fourth argument to `setValue` opts into side effects. `shouldValidate`/`shouldTouch` default to `false`:

```tsx
setValue(form, 'email', 'a@b.com', {
  shouldValidate: true, // run the field's registered validator after the value lands
  shouldTouch: true,    // mark the field as touched
  shouldDirty: false    // commit: the value becomes the field's dirty baseline
});
```

Dirty state is derived, not marked — a field is dirty while its live value differs from its effective baseline: `initialValues` by default, or the last committed write once `shouldDirty: false` installed one. `shouldDirty: false` declares the write a **commit instead of an edit**: `getDirtyFields`/`isDirty`/`getFieldState().isDirty` read the field as clean immediately, and a later write dirties it only by differing from the new baseline. Use it for programmatic writes that are not user input — normalized values, autofill, defaults applied after mount. Committed baselines follow the lifecycle: `reset`, `setInitialValues`, `resetField`/`removeField` drop them, and a wholesale ancestor write (a `useFieldArray` rewrite) drops baselines beneath it.

The value may also be an updater receiving the current value (TanStack `setFieldValue` contract): `setValue(form, 'count', c => c + 1)`. The tradeoff: a function can never itself be stored as a value through `setValue`.

## Writing as a User Change (`changeValue`)

`setValue`'s `shouldValidate` kicks the validator unconditionally, ignoring any mode. `changeValue` is the user-change channel: the write rides the same pipeline typing fires (`userChangeByPath` + the field-mode registry), so exactly the validation a user would trigger runs — the field's effective `mode` (per-field override included) and the form's `reValidateMode`:

```tsx
changeValue(form, 'email', 'a@b.com'); // quiet on an 'onSubmit' form, re-validates
                                       // once errored (default reValidateMode)
```

This is the channel component libraries need for a controlled bridge over `useField`'s value (a `Control` component): mode gating lives in the core's pipeline, so the write must route through it rather than a raw `setValue`. It takes the same options object; with a mounted field `shouldDirty: false` still commits, `shouldValidate`/`shouldTouch` have no meaning there (forcing them would defeat the gating). With no mounted field it degrades to a plain `setValue` and forwards the options wholesale.

## The Form-level Error Slot (`FORM_ERROR`)

Errors that belong to no single field land under the reserved `_form` key — a form-level `validate` may return a `_form` entry, and the Standard Schema adapter drops every path-less issue there. The magic string is exported:

```tsx
import {FORM_ERROR, useFormError, useFormErrors} from 'react-f0rm';

function FormErrorBanner({form}: {form: Form}) {
  const error = useFormError(form); // first form-level error's message
  return error ? <p role='alert'>{error}</p> : null;
}
```

`useFormError(form)` reads the slot's first message; `useFormErrors(form)` reads every error stored under the key. The imperative twins are `getError(form, FORM_ERROR)` / `getFieldErrors(form, FORM_ERROR)`, writes go through the same `setError(form, FORM_ERROR, …)` every field uses, and `FieldErrors<T>` types the slot on `useErrors`/`useFormState().errors`.

## Field-to-field Linkage (`validateDeps` on `useField`)

The form-level `validateDeps` shape exists per field: list the **other** fields whose user changes re-run **this field's validator** — for cross-field rules you want as field errors (queryable via `getError`, renderable by `renderError`) without a form-level validate:

```tsx
const form = useForm({
  initialValues: {password: '', passwordConfirm: ''}
});

function PasswordConfirmField() {
  const {value, onChange, error} = useField({
    form,
    name: 'passwordConfirm',
    validate: v => (v === getValue(form, 'password') ? undefined : 'Passwords do not match'),
    validateDeps: ['password']
  });
  // ...
}
```

The re-run semantics mirror the form-level option (same channel, same mode matrix — see the table above): user changes only (`setValue` never fires it), a passing re-run clears the error (a field validator owns its whole key), `validateDebounce` applies, and listing the field's own path is a no-op.

## `trigger` and Touched Marking

The third argument opts into touched marking: `trigger(form, name, {shouldTouch: true})` marks every path in the triggered scope — the given names, or all registered fields when `name` is omitted — as touched once the round settles, whether validation passed or failed (react-hook-form's `trigger` semantics). Omitted, `trigger` stays validate-only.

## Schema Defaults

Standard Schema v1 carries no default-value metadata — whether a field declares a default, and how to read it, is vendor territory (zod's `getDefault()`, valibot's `getDefault` util), and react-f0rm reads schemas only through `~standard.validate`. So `initialValues` derived from a schema is deliberately not a library feature: pass `initialValues` explicitly.

What you get for free: defaults flow through `validate`. After the first successful validation the `parsedValues` baseline already serves them — `getValues()` reads `z.string().default('anon')` fields as `'anon'` without seeding. The gap is only the render before the first validation round; a vendor-neutral one-shot recipe closes it:

```tsx
// One parse of an empty object materializes every declared default.
const result = schema['~standard'].validate({});
const initialValues = result.issues ? {} : result.value;

const form = useForm({initialValues, validate: standardSchemaFormValidator(schema)});
```

