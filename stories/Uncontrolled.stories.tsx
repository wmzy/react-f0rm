import * as React from 'react';
import type {StoryObj, Meta} from '@storybook/react-vite';

import {
  Form,
  Field,
  ErrorSummary,
  useForm,
  useField,
  useFieldArray,
  useFieldArrayItem,
  useError,
  useValue,
  useTransform,
  type FormInstance
} from '../src';

const meta = {
  title: 'ReactF0rm/Uncontrolled'
} as Meta;

export default meta;

/** The element never re-renders: live state lives in this small reader
 * component instead (the README's register split). */
function LiveError({form, name}: {form: FormInstance; name: string}) {
  const error = useError(form, name);
  return error ? (
    <span role="alert" style={{color: '#c00'}}>
      {error}
    </span>
  ) : null;
}

/**
 * `form.register(name)` — RHF's register contract without a hook. The
 * spread props bind the element; every write lands in the store
 * (`getValues`/submit/validation read it) and rules ride the same gated
 * pipeline `useField` uses.
 */
export const RegisterBinding: StoryObj = {
  render: () => {
    const form = useForm({initialValues: {email: '', password: ''}});
    return (
      <Form form={form} onValidSubmit={values => console.log(values)}>
        <div>
          <label>
            email:{' '}
            <input {...form.register('email', {rules: {required: true}})} />
          </label>{' '}
          <LiveError form={form} name="email" />
        </div>
        <div>
          <label>
            password:{' '}
            <input
              type="password"
              {...form.register('password', {rules: {minLength: 8}})}
            />
          </label>{' '}
          <LiveError form={form} name="password" />
        </div>
        <button type="submit">SUBMIT</button>
      </Form>
    );
  }
};

/** The hook-side counterpart: uncontrolled input, live value reader. */
function UncontrolledInput({form}: {form: FormInstance}) {
  const {inputProps} = useField({form, name: 'email', uncontrolled: true});
  return <input {...inputProps} placeholder="typing re-renders nothing" />;
}

function LiveValue({form}: {form: FormInstance}) {
  const value = useValue(form, 'email');
  return <p>store value: {String(value ?? '')}</p>;
}

export const UncontrolledField: StoryObj = {
  render: () => {
    const form = useForm({initialValues: {email: ''}});
    return (
      <Form form={form} onValidSubmit={values => console.log(values)}>
        <label>
          email: <UncontrolledInput form={form} />
        </label>
        <LiveValue form={form} />
        <button type="submit">SUBMIT</button>
      </Form>
    );
  }
};

/** Memoized row + useFieldArrayItem: editing row K re-renders only row K. */
const TagRow = React.memo(function TagRow({
  form,
  id
}: {
  form: FormInstance;
  id: string;
}) {
  const item = useFieldArrayItem({name: 'tags', id, form});
  return (
    <input
      value={item.value ?? ''}
      onChange={e => item.setValue(e.target.value)}
      placeholder="tag"
    />
  );
});

function TagList({form}: {form: FormInstance}) {
  const {fields, append, remove} = useFieldArray({name: 'tags', form});
  return (
    <div>
      {fields.map(field => (
        <div key={field.id}>
          <TagRow form={form} id={field.id} />{' '}
          <button type="button" onClick={() => remove(field.index)}>
            ×
          </button>
        </div>
      ))}
      <button type="button" onClick={() => append('')}>
        Add tag
      </button>
    </div>
  );
}

export const FieldArray: StoryObj = {
  render: () => {
    const form = useForm({
      initialValues: {tags: ['a', 'b']},
      mode: 'onSubmit'
    });
    return (
      <Form form={form} onValidSubmit={values => console.log(values)}>
        <TagList form={form} />
        <button type="submit">SUBMIT</button>
      </Form>
    );
  }
};

/**
 * The GOV.UK-style summary box: submit the empty form to see every rule
 * error listed and linked to its field. `shouldUseNativeValidation={false}`
 * lets the rules pipeline own the verdict (native bubbles would otherwise
 * stop the submit before store errors land), and `shouldFocusError={false}`
 * lets the box take focus instead of the first field.
 */
export const AccessibleSummary: StoryObj = {
  render: () => (
    <Form
      initialValues={{name: '', email: ''}}
      shouldFocusError={false}
      shouldUseNativeValidation={false}
      onValidSubmit={values => console.log(values)}
    >
      <ErrorSummary />
      <div>
        <label>
          name: <Field name="name" rules={{required: true}} />
        </label>
      </div>
      <div>
        <label>
          email: <Field name="email" type="email" rules={{required: true}} />
        </label>
      </div>
      <button type="submit">SUBMIT</button>
    </Form>
  )
};

/** The store carries the raw number; the input renders the display string. */
function AgeInput({form}: {form: FormInstance<{age: number}>}) {
  const age = useTransform(form, 'age', {
    toDisplay: raw => String(raw),
    fromDisplay: display => Number(display)
  });
  return (
    <input
      value={age.value}
      onChange={e => age.onChange(e.target.value)}
      type="number"
    />
  );
}

export const Transform: StoryObj = {
  render: () => {
    const form = useForm<{age: number}>({initialValues: {age: 0}});
    return (
      <Form form={form} onValidSubmit={values => console.log(values)}>
        <label>
          age: <AgeInput form={form} />
        </label>
        <button type="submit">SUBMIT</button>
      </Form>
    );
  }
};
