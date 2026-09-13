---
sidebar_position: 3
---

# useForm Hook

Creates a form instance for use outside the `<Form>` component.

## Usage

```tsx
const form = useForm({
  initialValues: { name: '' },
});
```

## Options

| Option | Type | Description |
|--------|------|-------------|
| `initialValues` | `T` | Initial form values |
| `values` | `T` | Controlled external values — re-synced into the form when they **genuinely change** (reference-first with a structural fallback: an inline literal with equal content never re-syncs, so re-renders don't clobber in-progress edits) |
| `resetOptions` | `ResetOptions` | Reroute a genuinely-changed `values` sync through `reset` — the keep flags (`keepDirtyValues`, `keepTouched`, …) decide what survives instead of the default master-detail replace — see [below](#controlled-values--resetoptions) |
| `validate` | `(values: T) => Record<string, any> \| Promise<Record<string, any>> \| StandardSchemaV1` | Form-level validator; nested results are flattened onto field paths. A Standard Schema can be passed **directly** — `validate: schema` is wrapped automatically and `TValues` infers from the schema output (see [Validation](../guides/validation.md)) |
| `validateDebounce` | `number` | Milliseconds to debounce the form-level `validate` (default: `0`); kicks from `trigger`/submit inside the window merge into one run, and while the timer is pending the form counts as validating — see [Async Validation](../guides/validation.md#async-validation) |
| `validateDeps` | `FieldPath<T>[]` | Fields whose **user changes re-run the form-level `validate`** (the password-confirm dependency list). Re-runs are gated by the mode/`reValidateMode` matrix, and each round clears the errors the previous round wrote — see [Re-running on dependent field changes](../guides/validation.md#re-running-on-dependent-field-changes-validatedeps) |
| `validateMode` | `'onSubmit' \| 'onChange' \| 'onBlur'` | When the form-level `validate` re-runs outside submit/`trigger`/`validateOnMount` — a cadence declaration instead of enumerating `validateDeps`. Rounds own their errors: a passing re-run clears exactly what the previous round wrote — see [Form-level Validation](../guides/validation.md#form-level-validation) |
| `messages` | `FormMessages` | Form-level default messages for declarative `rules` — one table overriding the built-in English defaults for every field (i18n in one place). Entries are strings with a `{bound}` placeholder or `(bound) => string` functions; a field's own message still wins — see [Rules](../guides/validation.md#rules) |
| `mode` | `'onSubmit' \| 'onBlur' \| 'onChange' \| 'onTouched' \| 'all'` | When fields are validated (default: `'onSubmit'`) — see [Validation Timing](../guides/validation.md#validation-timing) |
| `reValidateMode` | `'onChange' \| 'onBlur' \| 'onSubmit'` | When a field is re-validated **after it already has an error** (default: `'onChange'`) |
| `disabled` | `boolean` | Start the form with every bound field disabled (default: `false`) — bound fields OR this flag with their own `disabled` option (a field cannot opt out); toggle at runtime with `setDisabled` |
| `shouldUnregister` | `boolean` | Form-level default for a bound field's unmount behavior: `true` tombstones (drop the value from `getValues()`), `false` keeps it (react-hook-form's `shouldUnregister` default); a field's own option overrides |
| `asyncAlways` | `boolean` | Form-level default for `asyncAlways`: a field whose `required` gate failed still runs its debounced validator, both verdicts landing per-source; a field's own option overrides — see [asyncAlways](../guides/validation.md#asyncalways) |
| `shouldUseNativeValidation` | `boolean` | Whether native constraint validation gates submission and a bound `<Field>` skips its custom validator on a native-failing kick (default: `true`, react-hook-form parity); fixed at create time, per-attempt override via `handleSubmit` options — see [Submission](../guides/submission.md#shouldusenativevalidation) |
| `validateOnMount` | `boolean` | Validate on mount (default: `false`): every mounted field with a validator kicks once after mount and the form-level `validate` runs once — errors show on an untouched form. Deferred while an async `initialValues` source is pending (the kicks run after the resolved baseline lands); a field's own `validateOnMount` overrides the flag |

#### Controlled `values` + `resetOptions`

By default a genuinely-changed `values` object re-syncs with `setInitialValues` semantics: the baseline is swapped and **uncommitted edits are discarded** — master-detail semantics, where selecting another record replaces the draft — while touched flags and errors survive.

Pass `resetOptions` to reroute that sync through [`reset`](#reset-options): a changed-content sync then behaves exactly like `reset(form, values, resetOptions)`, so the keep flags decide what survives — including clearing touched flags and errors unless `keepTouched`/`keepErrors` say otherwise. The genuine-change guard applies to both routes: a `values` object structurally equal to the last-seeded one never re-syncs, whatever `resetOptions` says.

The `keepDirtyValues` master-detail shape — the record switches, but fields the user is mid-edit on don't:

```tsx
function UserForm({user}) {
  const form = useForm({
    values: user,                          // a refetch swaps the record
    resetOptions: {keepDirtyValues: true}, // ...but not mid-edit drafts
  });
}
```

Clean fields adopt the incoming record's values; fields whose live value differs from the baseline (the same rule `getDirtyFields` applies) keep the user's draft.

## Form Instance API

The returned instance (also created by `createForm`) is passed to the plain functions exported from `react-f0rm`:

### Values

| Function | Returns | Description |
|----------|---------|-------------|
| `getValues(form)` | `T` | All values — the written values layered over the parsed baseline (a schema's output, when form-level schema validation succeeded) layered over `initialValues`; unregistered (tombstoned) paths are omitted. Memoized per form — consecutive reads between writes hand back the same reference, so treat it as read-only (the DEV build clone-freezes the snapshot, making consumer mutations throw at the offending site) |
| `getValue(form, name)` | value | Field value at `name` |
| `setValue(form, name, value)` | | Write a field value |
| `setInitialValues(form, values)` | | Replace initialValues **by content**: an equal-content object (the inline literal a re-render recreates) is a no-op — committed edits survive; genuinely changed content re-seeds, clearing written values, tombstones **and** the parsed baseline |

The readers are generic over the values shape: a typed form instance (`useForm<Values>(…)`, `createForm<Values>(…)`) checks every `name` against `FieldPath<Values>` — a typo'd path is a compile error — and resolves the value type at each path. When the form itself is untyped, annotate the call: `getValues<Values>(form)`.

### Binding without hooks — `form.register`

`form.register(name, options?)` returns spreadable DOM props for an uncontrolled element — react-hook-form's `register` contract without a hook, usable in dynamic lists, conditional fields and non-React adapters:

```tsx
<input {...form.register('email', {rules: {required: true}})} />
```

The returned props (`name`, `onChange`, `onBlur`, `ref`) bind an element that **never re-renders**:

- `onChange` writes through the gated user-change pipeline — `rules`/`mode`/`valueAsNumber`/`valueAsDate`/`eventToValue` ride it, and extraction auto-detects file/checkbox inputs.
- The ref attach seeds the element's `defaultValue`/`checked` into the store, wires the `'focusError'` channel (a failed submit's auto-focus and `setFocus` reach it) and bulk-reset DOM sync; detach tombstones the path unless `shouldUnregister: false` (the same StrictMode-safe snapshot/restore a bound field gets).
- The store still carries every write: `getValues`/submit/validation read it, and `useError`/`useValue` stay reactive on a separate reader component.

`useField({uncontrolled: true})` is the hook-side counterpart. See [Hooks Reference](../guides/hooks-reference.md#formregister--the-non-hook-binding) for the full contract.

### Errors

Errors are stored as `FieldError` objects — `{type: string, message: string}` — where `type` identifies the kind (`'custom'` for plain string errors) and `message` is the display text. Every field holds an **ordered array** of them; `getError` reads the first entry, `getFieldErrors` reads them all (see [Multiple Errors](../guides/validation.md#multiple-errors-per-field)).

| Function | Returns | Description |
|----------|---------|-------------|
| `getError(form, name)` | `FieldError \| undefined` | First error object at `name` |
| `getFieldErrors(form, name)` | `FieldError[]` | Every error at `name`, insertion order; empty array when none |
| `getErrors(form)` | `{path, type, message}[]` | All errors flattened, in insertion order — one entry per error |
| `getFirstError(form)` | `string \| undefined` | First error's **message** string |
| `hasErrors(form)` | `boolean` | Any error present |
| `setError(form, name, error)` | | Set errors — accepts a `string` (normalized to `{type: 'custom', message}`), a `FieldError`, an array mixing both (several errors on one field), or `undefined` to clear |
| `setServerErrors(form, errors, options?)` | | Land a server error response (`Record<string, string \| string[]>`, e.g. RealWorld's `422 {errors: {email: ['has already been taken']}}`) — each entry becomes the field's error(s) with `type: 'server'`; clears existing errors first unless `keepExisting: true` |
| `clearErrors(form, name?)` | | Clear errors — omit `name` to wipe every error, or pass one name (or an array of names) to clear only those fields |

### Dirty / touched state

| Function | Returns | Description |
|----------|---------|-------------|
| `isDirty(form)` | `boolean` | Any live value differs from its effective baseline (`initialValues` by default; committed `shouldDirty: false` baselines included) |
| `getDirtyFields(form)` | `Record<string, boolean>` | Each dirty field's user-facing dotted path (`'a.b'`, `'a.0.c'`) mapped to `true` |
| `setTouched(form, name)` | | Mark a field touched |
| `hasTouched(form, name)` | `boolean` | Has the field been touched |
| `isTouched(form)` | `boolean` | Any field touched |
| `getTouchedFields(form)` | `string[]` | Touched fields' dotted paths (`'a.b'`, `'a.0'`) |

### Lifecycle

| Function | Description |
|----------|-------------|
| `trigger(form, name?)` | Run registered field validators — every one, or just `name` (a single name or an array). Returns `Promise<boolean>` that waits for validation to settle (async validators and pending debounce windows included) and resolves `true` when the triggered scope is error-free; it never rejects |
| `validate(form)` | Validate everything; resolves to the first error **message** string or `void` |
| `ensureValidate(form)` | Like `validate`, but rejects (throws) when any error exists |
| `removeField(form, name)` | Unregister a field — the path is tombstoned, so `getValues()` omits it and does not fall back to `initialValues` |
| `resetField(form, name, options?)` | Reset a single field without touching the rest of the form — see below |
| `getFieldState(form, name)` | `FieldState` — one field's aggregated snapshot; see below |
| `setFocus(form, name, options?)` | Focus a bound field's element programmatically — see below |
| `setDisabled(form, value)` | Set the form-level disabled flag and emit a payload-less `'disabled'` event — every subscribed field re-renders with the merged state: the form flag OR-ed with its own `disabled` option |
| `setStatus(form, value)` | Write the form's user-owned metadata slot (session flags, step state, non-field errors) and emit a payload-less `'status'` event — read it directly (`form.status`) or reactively via `useStatus(form)` |
| `reset(form, initialValues?, options?)` | Full reset — see below |

`reset` clears values, errors, touched state, validating state **and** the submission flags: `isSubmitting` → `false`, `submitCount` → `0`, `isSubmitted` → `false`, `isSubmitSuccessful` → `undefined`. Pass `initialValues` to start from a fresh baseline; the omitted-fields tombstones are cleared too.

#### Reset options

The third argument opts into keeping slices of state through the reset. Every flag defaults to `false` — omitting the object keeps the plain full-reset behavior (names mirror react-hook-form's reset options to ease migration):

| Option | Type | Description |
|--------|------|-------------|
| `keepDirtyValues` | `boolean` | Keep the current values of fields that are dirty — differ from their effective baseline (the same rule `getDirtyFields` applies); clean fields fall back to the new baseline |
| `keepValues` | `boolean` | Keep every field's current live value instead of returning to the baseline — a superset of `keepDirtyValues` (clean fields included); dirtiness is recomputed against the post-reset baseline |
| `keepDefaultValues` | `boolean` | Ignore a newly provided `initialValues` argument and keep the current baseline |
| `keepTouched` | `boolean` | Keep the touched set instead of clearing it |
| `keepErrors` | `boolean` | Keep field errors instead of clearing them |
| `keepIsSubmitted` | `boolean` | Keep `isSubmitted` instead of clearing it |
| `keepIsSubmitSuccessful` | `boolean` | Keep the last submit's `isSubmitSuccessful` instead of clearing it |
| `keepSubmitCount` | `boolean` | Keep `submitCount` instead of resetting it to 0 |
| `keepIsSubmitting` | `boolean` | Keep `isSubmitting` instead of resetting it to `false` |

The refetch-preserves-dirty-drafts shape:

```tsx
// data changed (refetch, different user) — replace the draft,
// but never clobber fields the user is mid-edit on
useEffect(() => {
  if (data) reset(form, data, {keepDirtyValues: true});
}, [data]);
```

#### Resetting a single field

`resetField(form, name, options?)` resets one field and leaves the rest of the form alone — other fields and the submission flags are untouched. The field's live value is dropped (reads fall back to `initialValues`; when a schema's parsed baseline exists, its path is removed from it so the coerced output stops shadowing the initial value), and the field's touched flag and errors are cleared. Resetting also revives the path's removal tombstones — the inverse of `removeField`:

```tsx
import {resetField} from 'react-f0rm';

resetField(form, 'email');                      // back to initialValues
resetField(form, 'email', {keepTouched: true}); // keep the touched flag
resetField(form, 'email', {value: ''});         // explicit value, no fallback
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `keepTouched` | `boolean` | `false` | Keep the field's touched flag |
| `keepErrors` | `boolean` | `false` | Keep the field's errors |
| `value` | `any` | — | Explicit post-reset value; never falls back to `initialValues` |

#### `getFieldState`

The read-side sibling of the resetters: `getFieldState(form, name)` returns one field's aggregated state in a single snapshot.

| Property | Type | Description |
|----------|------|-------------|
| `value` | `any` | The layered value (`getValue`) |
| `error` | `FieldError \| undefined` | The first error (`getError`) |
| `errors` | `FieldError[]` | Every error (`getFieldErrors`), insertion order |
| `isDirty` | `boolean` | A live value exists and differs from the field's effective baseline (committed `shouldDirty: false` baselines included) — the same rule `getDirtyFields` applies; parsing never counts |
| `isTouched` | `boolean` | The field's touched flag |
| `isValidating` | `boolean` | A validator (or a pending debounce window) is in flight |

```tsx
const {value, error, isDirty} = getFieldState(form, 'email');
```

`errors` is the stored array shared with `getFieldErrors` — treat it as read-only, like every `getFieldErrors` result.

#### `setFocus`

```tsx
setFocus(form, 'email');                            // focus the bound field's element
setFocus(form, 'user.name', {shouldSelect: true});  // focus and select its text
```

Rides the same `'focusError'` event channel a failed `handleSubmit` uses to focus the first errored field, so it is a silent no-op when the field is unmounted or nothing subscribes — unknown names never throw. `shouldSelect` (default `false`) calls `select()` on the element after focusing; elements without one (custom `as` components) just focus.

## Related Hooks

- `useValue(form, name, options?)` — reactive field value. Options: `defaultValue` (returned while the field reads `undefined` — an untouched, never-seeded field; RHF `useWatch`'s `defaultValue`), `exact: false` (watch descendants too — a write to `a.b` invalidates a `useValue(form, 'a')` read, which then resolves the merged subtree; the default leaf scope only wakes on the exact key and its ancestors)
- `useError(form, name)` — reactive error **message** string
- `useFieldErrors(form, name)` — reactive `FieldError[]` of every error on the field (insertion order; reference-stable when clean)
- `useTouched(form, name)` — reactive touched state
- `useIsDirty(form)` — reactive dirty state
- `useIsFieldDirty(form, name)` — reactive per-field dirty state (leaf-scope subscription; the same rule `getFieldState(form, name).isDirty` applies)
- `useDirtyFields(form)` — reactive `Record<string, boolean>` of dirty fields (dotted paths), recalculated after changes
- `useTouchedFields(form)` — reactive `string[]` of touched fields (dotted paths), recalculated after blur/touch events
- `useHasErrors(form)` — reactive error state
- `useStatus(form)` — reactive read of the form's metadata slot (`setStatus` writes it; the reference stays stable across unrelated events)
- `useIsSubmitting(form)` — reactive submitting state
- `useCanSubmit(form)` — reactive `!isSubmitting && !hasErrors`: the one flag a submit button's `disabled` prop wants
- `useSubmitCount(form)` — reactive submit count

The rest of the hook catalog — `useWatch`/`useStore`/`useValues`/`useTransform`/`useFieldArrayItem`, the error views (`useErrors`/`useErrorsTree`/`useFormError`/`useFormErrors`), and the remaining state flags (`useIsValid`, `useIsValidating`, `useIsLoading`, `useIsSubmitSuccessful`, `useFormState`) — lives in the [Hooks Reference](../guides/hooks-reference.md).
