---
sidebar_position: 11
---

# persistForm

Local persistence ships as `react-f0rm/persist` — React-free (it imports only the headless core), so apps that never persist pay nothing.

## Usage

```tsx
import {useForm} from 'react-f0rm';
import {persistForm} from 'react-f0rm/persist';

function Survey() {
  const form = useForm({initialValues: {email: ''}});

  useEffect(
    () => persistForm(form, {key: 'survey:draft'}),
    [form]
  );

  return null; // …the form UI
}
```

`persistForm` hydrates the stored snapshot once, then re-writes `getValues()` on every `'change'` event. The restored values are applied via `setInitialValues`, so the form starts **clean** — the restored snapshot is the dirty baseline, not a pile of edits. The return value is the unsubscribe function.

## Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `key` | `string` | required | Storage key the snapshot lives under |
| `storage` | `{getItem, setItem}` | `window.localStorage` | Where to read/write — localStorage/sessionStorage satisfy the interface, pass a custom object for tests or SSR |
| `serialize` | `(values) => Record<string, any>` | identity | Transform values before they are stringified (e.g. strip `File` entries instead of letting them serialize to `{}`) |
| `deserialize` | `(raw: string) => Record<string, any>` | `JSON.parse` | Parse the stored string back |

## Failure behavior

Persistence is deliberately best-effort — a draft must never take the form down:

- **No storage** (SSR, disabled localStorage): the call returns a no-op unsubscribe; hydration and writes are skipped.
- **Corrupted / foreign payload** under the key: the parse throws, the error is swallowed, and the form starts from its own `initialValues`.
- **Quota exceeded / write failures**: writes are swallowed; the form keeps working with the last successfully persisted snapshot.

Call it once before interaction: hydration must apply the restored baseline before the first `'change'` write, so the persisted snapshot is always the snapshot the user actually saw.
