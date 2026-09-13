---
sidebar_position: 1
---

# Introduction

react-f0rm is a lightweight, event-driven React form library with per-field subscriptions and granular tree-shaking.

## Features

- **Field-level subscriptions** — each field subscribes to exactly its own state. Typing into one of 100 controlled fields triggers precisely **1 re-render**; a single-field change measures **192µs vs 174µs** for React Hook Form's Controller — within noise of parity, the row lands on either side run to run
- **Uncontrolled escape hatch** — `useField({uncontrolled})` / `<Field uncontrolled />` drop the per-keystroke re-render entirely (RHF `register`-style; the store still carries every write, errors/touched still re-render the field)
- **`useFormState` aggregate** — one subscription, one snapshot: `isDirty`/`dirtyFields`/`isTouched`/`touchedFields`/`hasErrors`/`isValid`/`isSubmitting`/`isValidating`/`isSubmitSuccessful`/`submitCount`/`disabled`, reference-stable while nothing changed
- **Event-driven** — efficient updates via an event emitter, powered by `useSyncExternalStore` (no tearing under concurrent rendering)
- **Type-safe paths** — `FieldPath<T>` / `PathValue<T, P>` turn a typo'd field path into a compile error, with the value type resolved at each path
- **Standard Schema support** — one adapter (`react-f0rm/resolvers/standard-schema`) covers zod v3.24+/v4, valibot v1, arktype and every other spec implementer, at field or form level; Zod and Yup resolvers included
- **Accessible by default** — `aria-invalid` on errored inputs plus `aria-describedby` → `fieldErrorId(name)` wiring on every bound field (`Field`/`Checkbox`/`Select`), optional `renderError` with `role='alert'`, native constraint bubbles via `checkValidity`/`reportValidity`, and `setServerErrors(form, apiErrors)` for landing 422 responses field by field
- **Multiple errors per field** — every field holds an ordered `FieldError[]`; schema resolvers forward every issue instead of stopping at the first
- **Async validation with cancellation** — `validateDebounce` per field plus an `AbortSignal` in the validator meta; `trigger` resolves `Promise<boolean>` once validation settles
- **Headless everywhere** — `<FormField>` render prop for non-hook consumers (class components, library bridges), `createFormContext<Values>()` for typed per-app contexts, file inputs bind one-way without a `value` prop
- **React 19 Server Actions** — `<Form action>` dispatches the validated, schema-coerced values as `FormData` (`formDataFromValues` from `react-f0rm/server` builds it, files and arrays included); `react-f0rm/server` validates payloads without React
- **Persistence plugin** — `react-f0rm/persist` hydrates and re-writes a form snapshot to localStorage (or any storage adapter) through `subscribe`
- **Precise lifecycle control** — `reset(form, values, {keepDirtyValues, keepValues, keepDefaultValues, …})`, `removeField` keep-flags, `trigger(…, {shouldFocus})`, `setFocus(form, name)`
- **Schemas straight into `validate`** — `createForm({validate: schema})` / `useField({validate: schema})` accept a Standard Schema v1 object directly, and the form-level variant infers `TValues` from the schema's output (`InferSchemaValues` exported for separate declarations)
- **Server errors land themselves** — a `<Form action>` / `handleSubmit({onAction})` callback returning `{errors: {field: msg}}` hydrates the fields as `type: 'server'` errors; retries are judged fresh, never vetoed by a stale verdict
- **Progressive enhancement** — a URL string in `<Form action>` renders as the native `action` attribute: no-JS browsers post raw FormData, the JS path runs the validated pipeline
- **Headless `watch(form, …)`** — the framework-free counterpart of `useWatch`: a tree-shakeable named export returning a subscribe/getSnapshot handle for Solid/Vue/Svelte adapters and imperative code
- **Async transforms** — `useTransform`'s `fromDisplay` may return a Promise, `asyncDebounceMs` debounces the commit (latest write wins, stale resolutions dropped)
- **SSR out of the box** — `renderToString` renders initial values; hydration matches the server markup
- **Tree-shakeable** — only pay for features you use
- **Tiny** — 15.2 KB gzipped (13.9 KB brotli), shipped minified; `devtools`/`server`/`persist`/resolvers are separate entries

## Benchmarks

Reproduce with `npx vitest bench --run test/bench/render.bench.ts test/bench/getValues.bench.ts test/bench/scale.bench.ts` (vitest 5's bench fixture; same machine, same run for every pair, rme < 5%):

- Single-field change across 100 controlled fields: **192µs** vs RHF Controller 174µs (within noise of parity — the row lands on either side run to run), with exactly **1 re-render** for 100 fields; the uncontrolled pair floors at 15µs vs RHF `register`'s 14µs (the uncontrolled rendering model's edge)
- `getValues` copy-on-write ownership merge: **2.8×** faster than chained per-key sets (37µs vs 103µs, memoized between writes)
- Single-field change across 1000 controlled fields: **0.87ms** vs RHF Controller 1.71ms (**2.0×**), still exactly **1 re-render** for 1000 fields (asserted inline by the bench)
- Async validation storm — burst of 3 changes × 50 debounced async validators, coalesced to exactly 1 run per field (asserted inline), burst + settle: **30.8ms**
- `await trigger(form)` — 100 mixed validators (50 sync + 50 async) settle: **6.6ms**

## Comparison

A digest of the full matrix — the [Comparison page](./comparison.md) carries every row, the measurement details and the "which one should you use" verdict.

| | react-f0rm | React Hook Form | TanStack Form | Formik |
|---|---|---|---|---|
| Rendering model | Controlled fields with field-level subscriptions (`useSyncExternalStore`): editing one of 100 fields re-renders exactly 1 component; `uncontrolled: true` and `form.register(name)` drop the value subscription entirely (register parity) | Uncontrolled `register` by default (no React re-render while typing); `Controller` opts into per-field re-renders | Field-level subscriptions (`form.Field` / `useField`), each field re-renders itself | Form-wide context: any state change re-renders all subscribed components |
| Schema adapters | One Standard Schema entry point (`react-f0rm/resolvers/standard-schema`) covers zod, valibot, arktype, …; legacy zod/yup resolvers also shipped | `@hookform/resolvers` — one adapter module per validation library | Built-in `standardSchemaValidators` (Standard Schema v1), plus per-library adapter packages | Yup built in via `validationSchema`; other libraries hand-wired in `validate` |
| Bundle size | 15.2 KB gzip core (13.9 KB brotli, emitter-external measurement), one shared runtime dependency (`@for-fun/event-emitter`, deduped when your app already depends on it) | 14.06 KB gzip (bundlephobia, v7.87.0, 2026-09) | 19.02 KB gzip (v1.33.5, local measurement with runtime deps bundled) | ~12.8 KB gzip (bundlephobia observation, undated — maintenance-mode release line) |
| Ecosystem maturity | Young 1.x — small audience, few integrations so far | Most mature: massive adoption, resolvers, UI-kit integrations, abundant examples and answers | Backed by the TanStack family, actively growing | Maintenance mode; the author recommends considering RHF or Final Form for new projects |

Bundle-size basis: every column is gzip — react-f0rm is the local size-limit measurement, competitor figures are Bundlephobia observations. Measurement details live on the [Comparison page](./comparison.md).
