---
sidebar_position: 10
---

# Devtools

`<Devtools />` is a live state panel shipped as its own tree-shakeable entry, `react-f0rm/devtools` — importing it never touches the main bundle, and production builds that never import it stay at baseline size.

## Usage

```tsx
import {Form, Field} from 'react-f0rm';
import {Devtools} from 'react-f0rm/devtools';

function App() {
  return (
    <Form initialValues={{email: ''}}>
      <Field name='email' />
      <Devtools />
    </Form>
  );
}
```

Omitted `form` reads the closest `<Form>` / `FormProvider` and throws when there is none. Pass one explicitly for forms created outside a provider:

```tsx
import {createForm} from 'react-f0rm';
import {Devtools} from 'react-f0rm/devtools';

const form = createForm({initialValues: {email: ''}});

<Devtools form={form} position='bottom-right' />;
```

## Props

| Prop | Type | Description |
|------|------|-------------|
| `form` | `Form<T>` | Form to inspect. Omitted, reads the closest `<Form>` / `FormProvider` — throws if none |
| `position` | `'top-right' \| 'bottom-right' \| 'top-left' \| 'bottom-left'` | Corner the panel docks to (default `'top-right'`) |

## Panel

Collapsed, the panel is a corner badge (a red dot marks that errors exist — the class name is `rf0-dt-badge--has-errors`); open it to dock a fixed panel with seven tabs, plus a status strip and actions:

| Tab | Shows |
|-----|-------|
| `values` | The current values tree (every `'change'` event) |
| `errors` | Every error entry — path, type, message |
| `touched` | Touched field paths |
| `dirty` | Dirty field paths |
| `submits` | The 10 most recent completed attempts — outcome, final values, errors (snapshotted on the `isSubmitting` true→false transition) |
| `subs` | Per-event subscription audit — lifetime trigger count plus the dotted path of the latest payload |
| `events` | The emitted-event timeline, newest first, capped at 50, with path payloads and a Clear action |

The status strip carries the live `submitting` / `submits` / `ok` flags, and the **Reset** / **Validate** actions call `reset(form, form.initialValues)` / `trigger(form)`.

No extra dependencies: styles are injected once through an idempotent `<style>` element, and every read rides the same public hooks / `useWatch` aggregates the rest of the library uses.
