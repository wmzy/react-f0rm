---
sidebar_position: 5
---

# Custom Components

The `as` prop lets you use any component as a form field — not just native `<input>`. All extra props are forwarded automatically.

## How It Works

`Field` consumes a fixed set of props — everything the hook uses (`name`, `validate`, `rules`, the timing/extraction options, `renderError`, …). The canonical consumed list lives on the [Field API page](../api/field.md#prop-forwarding). Everything else passes through to your component. If a prop name conflicts with Field's own props, use `asProps` (see [Prop Name Conflicts](#prop-name-conflicts)).

```tsx
<Field
  name='description'
  as={RichTextEditor}
  theme='dark'        // → forwarded
  maxLength={1000}    // → forwarded
  placeholder='...'   // → forwarded
/>
```

Your component receives `value`, `onChange`, and all forwarded props:

```tsx
function RichTextEditor({ value, onChange, theme, maxLength, placeholder }) {
  return (
    <div className={`editor ${theme}`}>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
      />
    </div>
  );
}
```

## Native Elements

Use a string for native elements:

```tsx
<Field name='bio' as='textarea' rows={4} className='bio-input' />
<Field name='color' as='select' eventToValue={(e) => e.target.value}>
  <option value='red'>Red</option>
  <option value='blue'>Blue</option>
</Field>
```

## Third-Party Components

Most third-party input components work out of the box if they accept `value` and `onChange`:

```tsx
import ReactSelect from 'react-select';

<Field
  name='country'
  as={ReactSelect}
  options={[
    { value: 'us', label: 'United States' },
    { value: 'uk', label: 'United Kingdom' },
  ]}
  isClearable
  placeholder='Select...'
/>
```

## Transforming Events

If your component's `onChange` doesn't call `onChange(value)` directly, use `eventToValue`:

```tsx
// react-select calls onChange(option) — extract the value
<Field
  name='country'
  as={ReactSelect}
  eventToValue={(option) => option?.value}
  options={countries}
/>
```

## Transforming Value Display

If your component expects props instead of a `value` prop, use `valueToProps`:

```tsx
// A toggle component that uses `checked` instead of `value`
<Field
  name='notifications'
  as={ToggleSwitch}
  valueToProps={(value) => ({ checked: value })}
  eventToValue={(e) => e.target.checked}
/>
```

## Validation with Custom Components

`validate` works the same way — it receives the current value and may return a message string or a `FieldError`:

```tsx
<Field
  name='tags'
  as={TagInput}
  validate={(tags) => {
    if (tags.length === 0) return 'At least one tag required';
    if (tags.length > 5) return 'Max 5 tags';
  }}
/>
```

## Rendering Errors

On error `Field` sets `aria-invalid` and appends `fieldErrorId(name)` to `aria-describedby` on the rendered component — the native props pass through to any `as` component with no adapter changes. Pass `renderError` to render the message inline — Field wraps it in `<span id={id} role='alert'>` with that same id (see [Field API](../api/field.md#error-rendering--accessibility)):

```tsx
<Field
  name='country'
  as={ReactSelect}
  renderError={(error) => <em className='select-error'>{error}</em>}
/>
```

## Prop Name Conflicts

If your custom component has a prop with the same name as one of Field's consumed props (e.g., `validate`, `name`, `initialValue`), use `asProps` to pass it explicitly. `asProps` values are merged after `...rest`, so they take priority:

```tsx
function MyComponent({ validate, ...props }) {
  // validate here is MyComponent's own prop, not Field's validator
  return <div>{validate ? 'Enabled' : 'Disabled'}</div>;
}

// Without asProps — `validate` is consumed by Field, never reaches MyComponent
<Field name='feature' as={MyComponent} validate={someValue} />  // wrong!

// With asProps — `validate` is forwarded directly to MyComponent
<Field
  name='feature'
  as={MyComponent}
  validate={(v) => !v && 'Required'}  // Field's validator
  asProps={{ validate: someValue }}    // forwarded to MyComponent
/>
```

Merge order onto the rendered component: rules-derived constraint attributes first (so a user-passed `required`/`pattern` always wins), then `{...rest}`, `name`, `onBlur`, `{...asProps}` (overrides `rest` and the handlers), then `value` (or the `valueToProps` spread), the `aria-invalid`/`aria-describedby` wiring, and finally the hook's merged `disabled`/`aria-busy`, `onChange` and the ref — later spreads win.

## forwardRef Support

`Field` forwards refs to the rendered component. If you're building a custom component, use `forwardRef` to expose the DOM node:

```tsx
const MyInput = React.forwardRef(function MyInput({ value, onChange, ...props }, ref) {
  return <input ref={ref} value={value} onChange={(e) => onChange(e.target.value)} {...props} />;
});

// Now refs work
const ref = useRef();
<Field name='email' as={MyInput} ref={ref} />
```

## The Built-in `Select`

`Select` is a controlled `<select>` with the options as children. A single select stores the selected option's value as a string; `multiple` stores the selected options' values as a string array:

```tsx
import {Select} from 'react-f0rm';

<Select name='country'>
  <option value='cn'>China</option>
  <option value='jp'>Japan</option>
</Select>

<Select name='tags' multiple>
  <option value='a'>Tag A</option>
  <option value='b'>Tag B</option>
</Select>
```

## File Inputs

The DOM keeps `<input type='file'>`'s `value` read-only — it holds a fake path string and throws if you assign to it, so the control cannot be driven like other inputs. The controlled model adapts by storing the selection itself: leave the input uncontrolled and commit the chosen `File` on change:

```tsx
function AvatarPicker() {
  const {onChange} = useField({name: 'avatar'});
  return <input type='file' accept='image/*' onChange={e => onChange(e.target.files?.[0])} />;
}
// getValues(form).avatar is now the File itself — ready for the request
// body (FormData/multipart), no DOM read needed. `<Field type='file'>`
// wires the same behavior internally (no `value` prop ever).
```

