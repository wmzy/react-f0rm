// Doc-example verification: the exact compositions documented across
// docs-site/docs (guides/hooks-reference.md, guides/validation.md,
// guides/submission.md, guides/headless-react-native.md,
// guides/react19-server-actions.md, guides/ui-integration.md,
// guides/testing.md, api/create-form-context.md, examples/basic.md,
// examples/dynamic.md, examples/register-binding.md,
// examples/real-world-form.md) — proving the snippets behave as
// written. These recipes moved out of README.md when it was slimmed
// into a hub; the tests keep pinning the behavior.
import {describe, it, expect, vi} from 'vitest';
import {
  render,
  screen,
  fireEvent,
  act,
  within,
  waitFor
} from '@testing-library/react';
import React from 'react';
import {
  createFormContext,
  trigger,
  getFieldErrors,
  getError,
  useForm,
  useCanSubmit,
  useField,
  useFieldArray,
  handleSubmit
} from '../src/index';
import createForm, {
  setServerErrors,
  getValue,
  getValues,
  hasTouched
} from '../src/form';
import {validateValues} from '../src/server';
import {Field, fieldErrorId} from '../src/components/Field';
import Form from '../src/components/Form';
import {useError} from '../src/hooks/form';
import {FormProvider} from '../src/context';

// ---- guides/hooks-reference.md + api/create-form-context.md snippet -------------------------------------

interface ValuesDoc {
  name: string;
  email: string;
}

const ProfileForm = createFormContext<ValuesDoc>();

function NameField() {
  const {value, onChange, error} = ProfileForm.useField({name: 'name'});
  return (
    <div>
      <input
        data-testid="name"
        value={value}
        onChange={e => onChange(e.target.value)}
      />
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

describe('doc example: createFormContext', () => {
  it('scopes a typed provider: value flows, edits update, errors render', async () => {
    const form = createForm({initialValues: {name: 'ada', email: ''}});
    render(
      <ProfileForm.FormProvider form={form}>
        <NameField />
      </ProfileForm.FormProvider>
    );

    const input = screen.getByTestId('name');
    expect(input.value).toBe('ada');

    await act(async () => {
      fireEvent.change(input, {target: {value: 'grace'}});
    });
    expect(input.value).toBe('grace');
  });

  it('a scoped hook ignores the module-level FormProvider (isolation)', () => {
    // The module-level provider holds a different form — the scoped hook
    // must still throw for lack of its own provider.
    expect(() =>
      render(
        <FormProvider
          value={createForm({initialValues: {name: 'x', email: ''}})}
        >
          <ProfileForm.FormProvider form={undefined}>
            <NameField />
          </ProfileForm.FormProvider>
        </FormProvider>
      )
    ).toThrow('no form provided');
  });
});

// ---- guides/validation.md "Async validation" snippet --------------------------------------

function makeFakeFetch() {
  const signals = [];
  const fakeFetch = (_url, {signal}) =>
    new Promise((resolve, reject) => {
      signals.push(signal);
      if (signal.aborted) return reject(new Error('AbortError'));
      const onAbort = () => reject(new Error('AbortError'));
      signal.addEventListener('abort', onAbort, {once: true});
      setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve({taken: _url.includes('taken')});
      }, 10);
    });
  return {fakeFetch, signals};
}

function CheckEmail({form, debounce, validate}) {
  return (
    <Field
      form={form}
      name="email"
      data-testid="email"
      validateDebounce={debounce}
      validate={validate}
    />
  );
}

describe('doc example: async validation (debounce + signal)', () => {
  it('debounces rapid kicks — only the last kick runs the validator', async () => {
    const form = createForm({initialValues: {email: ''}, mode: 'onChange'});
    const calls = [];
    const {fakeFetch} = makeFakeFetch();
    render(
      <CheckEmail
        form={form}
        debounce={30}
        validate={async (value, {signal}) => {
          calls.push(value);
          const res = await fakeFetch(
            `/api/check-email?email=${encodeURIComponent(value)}`,
            {signal}
          );
          if (res.taken) {
            return {type: 'taken', message: 'Email already registered'};
          }
        }}
      />
    );

    const input = screen.getByTestId('email');
    await act(async () => {
      fireEvent.change(input, {target: {value: 'a@b.c'}});
      fireEvent.change(input, {target: {value: 'taken@x.io'}});
      await new Promise(r => setTimeout(r, 80));
    });

    expect(calls).toEqual(['taken@x.io']); // only the last kick ran
    expect(getFieldErrors(form, 'email')).toEqual([
      {type: 'taken', message: 'Email already registered'}
    ]);
  });

  it('a superseded round aborts its in-flight fetch via meta.signal', async () => {
    const form = createForm({
      initialValues: {email: ''},
      mode: 'onChange'
    });
    const {fakeFetch, signals} = makeFakeFetch();
    const failures = [];
    render(
      <CheckEmail
        form={form}
        validate={async (value, {signal}) => {
          try {
            const res = await fakeFetch(`/api/check-email?email=${value}`, {
              signal
            });
            if (res.taken) return 'Email already registered';
          } catch (e) {
            failures.push(e.message); // stale round's fetch rejected on abort
          }
        }}
      />
    );

    const input = screen.getByTestId('email');
    await act(async () => {
      fireEvent.change(input, {target: {value: 'a@b.c'}});
      fireEvent.change(input, {target: {value: 'taken@x.io'}}); // supersedes round 1
      await new Promise(r => setTimeout(r, 40));
    });

    expect(signals).toHaveLength(2);
    expect(signals[0].aborted).toBe(true); // round 1 cancelled…
    expect(signals[1].aborted).toBe(false); // …round 2 ran to completion
    expect(failures).toEqual(['AbortError']);
    expect(getFieldErrors(form, 'email')).toEqual([
      {type: 'custom', message: 'Email already registered'}
    ]);
  });

  it('await trigger(form) waits out the debounce window and settles true/false', async () => {
    const form = createForm({initialValues: {email: ''}});
    render(
      <CheckEmail
        form={form}
        debounce={30}
        validate={value => (value.includes('@') ? undefined : 'Invalid email')}
      />
    );

    const input = screen.getByTestId('email');
    await act(async () => {
      fireEvent.change(input, {target: {value: 'nope'}});
    });
    // Resolves only after the debounced validator ran and its error landed.
    await act(async () => {
      expect(await trigger(form)).toBe(false);
    });
    expect(getFieldErrors(form, 'email')).toEqual([
      {type: 'custom', message: 'Invalid email'}
    ]);

    await act(async () => {
      fireEvent.change(input, {target: {value: 'ok@x.io'}});
      expect(await trigger(form)).toBe(true);
    });
    expect(getFieldErrors(form, 'email')).toEqual([]);
  });
});

// ---- guides/validation.md "Server-side Errors" recipe -------------------------------------

describe('doc example: server-side error mapping (RealWorld 422)', () => {
  // The recipe shape: an API client that keeps the structured errors
  // around (fetch-fun maps a non-2xx body to e.data) and the form layer
  // landing them field by field.
  class ApiError extends Error {
    constructor(status, data) {
      const [field, messages] = Object.entries(data.errors)[0];
      super(`${field} ${messages.join(' ')}`);
      this.status = status;
      this.data = data;
    }
  }

  function Register({register}) {
    const form = React.useMemo(
      () =>
        createForm({initialValues: {username: '', email: '', password: ''}}),
      []
    );
    const emailError = useError(form, 'email');
    return (
      <form
        noValidate
        onSubmit={async () => {
          try {
            await register();
          } catch (e) {
            setServerErrors(form, e.data.errors);
          }
        }}
      >
        <Field form={form} name="email" data-testid="email" />
        <span id={fieldErrorId('email')} role="alert" data-testid="email-error">
          {emailError ?? ''}
        </span>
        <button type="submit">Register</button>
      </form>
    );
  }

  it('lands a 422 response under the named field with type:server', async () => {
    const register = vi
      .fn()
      .mockRejectedValue(
        new ApiError(422, {errors: {email: ['has already been taken']}})
      );
    render(<Register register={register} />);

    fireEvent.click(screen.getByRole('button', {name: 'Register'}));
    await vi.waitFor(() => {
      // The message renders under the field, not as one joined sentence
      expect(screen.getByTestId('email-error').textContent).toBe(
        'has already been taken'
      );
    });
    const input = screen.getByTestId('email');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(fieldErrorId('email'));
  });
});

// ---- guides/submission.md "Submission State" snippet -----------------------------------

describe('doc example: useCanSubmit drives the submit button', () => {
  function Profile({onSave}) {
    const form = useForm({initialValues: {email: ''}});
    const canSubmit = useCanSubmit(form);
    return (
      <button
        data-testid="save"
        disabled={!canSubmit}
        onClick={handleSubmit(form, {onSubmit: onSave})}
      >
        Save
      </button>
    );
  }

  it('disabled spans the whole async onSubmit flight', async () => {
    let release;
    let enteredResolve;
    const entered = new Promise(resolve => {
      enteredResolve = resolve;
    });
    const onSave = () => {
      enteredResolve();
      return new Promise(resolve => {
        release = resolve;
      });
    };
    render(<Profile onSave={onSave} />);
    const button = screen.getByTestId('save');
    expect(button.disabled).toBe(false);

    fireEvent.click(button);
    // Drive until onSave is actually in flight: disabled for the whole
    // async span.
    await act(async () => {
      await entered;
    });
    expect(button.disabled).toBe(true);
    await act(async () => {
      release();
    });
    expect(button.disabled).toBe(false);
  });

  it('a landed error disables the button until revalidation clears it', async () => {
    const onSave = vi.fn();
    function ValidatedProfile() {
      const form = useForm({initialValues: {email: ''}});
      const canSubmit = useCanSubmit(form);
      return (
        <>
          <Field
            form={form}
            name="email"
            data-testid="email"
            validate={value => (value ? undefined : 'required')}
          />
          <button
            data-testid="save"
            disabled={!canSubmit}
            onClick={handleSubmit(form, {onSubmit: onSave})}
          >
            Save
          </button>
        </>
      );
    }
    render(<ValidatedProfile />);
    const button = screen.getByTestId('save');
    expect(button.disabled).toBe(false);

    // Failed submit: the field error lands and the button disables —
    // onSave never runs.
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button.disabled).toBe(true);
    expect(onSave).not.toHaveBeenCalled();

    // Fixing the field revalidates (reValidateMode 'onChange' once the
    // field holds an error), the error clears, the button re-enables.
    await act(async () => {
      fireEvent.change(screen.getByTestId('email'), {
        target: {value: 'ada@lovelace.dev'}
      });
    });
    expect(button.disabled).toBe(false);
    await act(async () => {
      fireEvent.click(button);
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toEqual({email: 'ada@lovelace.dev'});
  });
});

// ---- guides/react19-server-actions.md "validateValues" snippet ---------------------------------

describe('doc example: validateValues (react-f0rm/server)', () => {
  // The guide example.s shape: a Server Action (or any payload handler)
  // that bounces invalid payloads back as {errors} and persists valid ones.
  async function saveProfile(values, save) {
    const {
      valid,
      values: parsed,
      errors
    } = await validateValues(values, {
      validate: values =>
        values.email.includes('@') ? undefined : {email: 'Invalid email'}
    });
    if (!valid) return {errors};
    save(parsed);
    return {ok: true};
  }

  it('settles the round: valid flag, flat error entries, values flow through', async () => {
    const save = vi.fn();
    const bad = await saveProfile({email: 'nope'}, save);
    expect(bad).toEqual({
      errors: [{path: 'email', type: 'custom', message: 'Invalid email'}]
    });
    expect(save).not.toHaveBeenCalled();

    const good = await saveProfile({email: 'ada@lovelace.dev'}, save);
    expect(good).toEqual({ok: true});
    expect(save).toHaveBeenCalledWith({email: 'ada@lovelace.dev'});
  });

  it('a failed round lands on the client form through setServerErrors', async () => {
    const {errors} = await validateValues(
      {email: 'nope'},
      {
        validate: values =>
          values.email.includes('@') ? undefined : {email: 'Invalid email'}
      }
    );
    const form = createForm({initialValues: {email: 'nope'}});
    setServerErrors(
      form,
      Object.fromEntries(errors.map(e => [e.path, e.message]))
    );
    expect(getError(form, 'email')).toEqual({
      type: 'server',
      message: 'Invalid email'
    });
  });
});

// ---- guides/headless-react-native.md "focusRef" snippet ------------------------------------------------

describe('doc example: headless useField focusRef', () => {
  // The guide recipe: a headless useField consumer wires its input via
  // focusRef; a failed submit's first-error auto-focus then reaches the
  // element. withoutRef exercises the documented no-op contrast.
  function HeadlessEmail({form, withoutRef = false}) {
    const {value, onChange, focusRef} = useField({
      form,
      name: 'email',
      validate: v => (v.includes('@') ? undefined : 'Invalid email')
    });
    return (
      <input
        {...(withoutRef ? {} : {ref: focusRef})}
        data-testid="email"
        value={value}
        onChange={e => onChange(e.target.value)}
      />
    );
  }

  it('a failed submit focuses the headless input wired through focusRef', async () => {
    const form = createForm({initialValues: {email: ''}});
    render(<HeadlessEmail form={form} />);
    const input = screen.getByTestId('email');
    expect(document.activeElement).not.toBe(input);

    await act(async () => {
      await handleSubmit(form, {})();
    });
    expect(getFieldErrors(form, 'email')).toEqual([
      {type: 'custom', message: 'Invalid email'}
    ]);
    expect(document.activeElement).toBe(input);
  });

  it('without focusRef the focus request is a silent no-op', async () => {
    const form = createForm({initialValues: {email: ''}});
    render(<HeadlessEmail form={form} withoutRef />);
    const input = screen.getByTestId('email');

    await act(async () => {
      await handleSubmit(form, {})();
    });
    expect(getFieldErrors(form, 'email')).toEqual([
      {type: 'custom', message: 'Invalid email'}
    ]);
    expect(document.activeElement).not.toBe(input);
  });
});

// ---- guides/ui-integration.md "Control Adapter Pattern" snippet -------------

function TextField({form, name, label, validate, ...rest}) {
  const {value, onChange, onBlur, disabled, error} = useField({
    form,
    name,
    validate
  });
  const inputId = `${name}-input`;
  const errorId = `${name}-error`;
  return (
    <div>
      <label htmlFor={inputId}>{label}</label>
      <input
        {...rest}
        id={inputId}
        value={value ?? ''}
        onChange={e => onChange(e.target.value)}
        onBlur={onBlur}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <span id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

describe('doc example: ui-integration generic TextField adapter', () => {
  it('renders labeled, accepts input, shows/clears the error with aria wiring', async () => {
    const form = createForm({initialValues: {email: ''}, mode: 'onChange'});
    render(
      <TextField
        form={form}
        name="email"
        label="Email"
        data-testid="email"
        validate={v => (v.includes('@') ? undefined : 'Invalid email')}
      />
    );

    const input = screen.getByTestId('email');
    expect(input).toBe(screen.getByLabelText('Email'));
    expect(input.value).toBe('');

    await act(async () => {
      fireEvent.change(input, {target: {value: 'nope'}});
    });
    expect(input.value).toBe('nope');
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('Invalid email');
    expect(alert.id).toBe('email-error');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('email-error');

    await act(async () => {
      fireEvent.change(input, {target: {value: 'ada@lovelace.dev'}});
    });
    expect(input.value).toBe('ada@lovelace.dev');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBeNull();

    // The same adapter forwards the merged disabled flag (form-level here).
    const disabledForm = createForm({
      initialValues: {nickname: ''},
      disabled: true
    });
    render(
      <TextField
        form={disabledForm}
        name="nickname"
        label="Nickname"
        data-testid="nickname"
      />
    );
    expect(screen.getByTestId('nickname').disabled).toBe(true);
  });
});

// ---- guides/testing.md "Validating on Demand" snippet ------------------------

function EmailField({form, debounce}) {
  const {value, onChange, error} = useField({
    form,
    name: 'email',
    validateDebounce: debounce,
    validate: v => (v.includes('@') ? undefined : 'Invalid email')
  });
  return (
    <div>
      <input
        data-testid="email"
        value={value}
        onChange={e => onChange(e.target.value)}
      />
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

describe('doc example: testing guide trigger + getError pattern', () => {
  it('trigger settles the round, getters expose the error, a fix re-runs clean', async () => {
    const form = createForm({initialValues: {email: 'nope'}});
    render(<EmailField form={form} />);

    expect(await trigger(form, 'email')).toBe(false);
    expect(getFieldErrors(form, 'email')).toEqual([
      {type: 'custom', message: 'Invalid email'}
    ]);

    await act(async () => {
      fireEvent.change(screen.getByTestId('email'), {
        target: {value: 'ada@lovelace.dev'}
      });
    });
    expect(await trigger(form, 'email')).toBe(true);
    expect(getError(form, 'email')).toBeUndefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

// ---- examples/register-binding.md "Dynamic and conditional fields" snippet ------------------

function DynamicEmails({form}: {form: ReturnType<typeof createForm>}) {
  const {fields, append, remove} = useFieldArray({name: 'emails', form});
  return (
    <div>
      {fields.map(field => (
        <div key={field.id} data-testid={`row-${field.index}`}>
          <input
            {...form.register(`emails[${field.index}]`, {
              rules: {required: true}
            })}
          />
          <button type="button" onClick={() => remove(field.index)}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" onClick={() => append('')}>
        Add email
      </button>
    </div>
  );
}

describe('doc example: register-binding dynamic list (register + useFieldArray)', () => {
  it("append writes the branch the list follows, removal keeps the survivor's DOM text", async () => {
    const form = createForm({initialValues: {emails: ['a@example.com']}});
    render(<DynamicEmails form={form} />);

    await act(async () => {
      fireEvent.click(screen.getByText('Add email'));
    });
    const rows = screen.getAllByTestId(/^row-/);
    expect(rows).toHaveLength(2);

    fireEvent.change(rows[1].querySelector('input')!, {
      target: {value: 'b@example.com'}
    });
    expect(getValue(form, 'emails[1]')).toBe('b@example.com');

    // Remove the FIRST row: the survivor is keyed by its stable id, so the
    // reused element keeps its DOM text (an index key would recycle the
    // removed row's element and show the stale value).
    await act(async () => {
      fireEvent.click(within(rows[0]).getByText('Remove'));
    });
    const survivor = screen.getByTestId(/^row-/).querySelector('input')!;
    expect(survivor.value).toBe('b@example.com');
    expect(getValues(form)).toEqual({emails: ['b@example.com']});
  });
});

// ---- examples/basic.md "Basic Form" snippet ------------------

function ContactForm({onValidSubmit}) {
  return (
    <Form
      initialValues={{name: '', email: '', message: ''}}
      onValidSubmit={onValidSubmit}
    >
      <div>
        <label htmlFor="name">Name</label>
        <Field id="name" name="name" required />
      </div>
      <div>
        <label htmlFor="email">Email</label>
        <Field id="email" name="email" type="email" required />
      </div>
      <div>
        <label htmlFor="message">Message</label>
        <Field id="message" name="message" as="textarea" required />
      </div>
      <button type="submit">Send</button>
    </Form>
  );
}

describe('doc example: basic Form + Field composition', () => {
  it('renders the as element and lands every filled value on valid submit', async () => {
    const onValidSubmit = vi.fn();
    render(<ContactForm onValidSubmit={onValidSubmit} />);

    // `as='textarea'` renders a textarea; `required` is a native
    // constraint attribute.
    const message = screen.getByLabelText('Message');
    expect(message.tagName).toBe('TEXTAREA');
    expect(message.required).toBe(true);

    fireEvent.change(screen.getByLabelText('Name'), {
      target: {value: 'Ada'}
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: {value: 'ada@lovelace.dev'}
    });
    fireEvent.change(message, {target: {value: 'Hello'}});

    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    await waitFor(() =>
      expect(onValidSubmit).toHaveBeenCalledWith(
        {name: 'Ada', email: 'ada@lovelace.dev', message: 'Hello'},
        expect.anything()
      )
    );
  });
});

// ---- examples/dynamic.md "Dynamic Fields" snippet ------------------

function TodoList() {
  const {fields, append, remove} = useFieldArray({name: 'todos'});
  return (
    <div>
      {fields.map((field, i) => (
        <div key={field.id} data-testid={`todo-${field.id}`}>
          <Field name={`todos[${i}]`} placeholder={`Todo #${i + 1}`} />
          <button type="button" onClick={() => remove(i)}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" onClick={() => append('')}>
        Add Todo
      </button>
    </div>
  );
}

function DynamicForm({onSubmit}) {
  return (
    <Form initialValues={{todos: ['Learn react-f0rm']}} onSubmit={onSubmit}>
      <TodoList />
      <button type="submit">Save</button>
    </Form>
  );
}

describe('doc example: dynamic fields (useFieldArray + Field rows)', () => {
  it('append/remove ride the branch and the surviving row keeps its element', async () => {
    const onSubmit = vi.fn();
    render(<DynamicForm onSubmit={onSubmit} />);

    const first = screen.getByPlaceholderText('Todo #1');
    expect(first.value).toBe('Learn react-f0rm');

    // Append: one new row, the array branch carries the added slot.
    fireEvent.click(screen.getByText('Add Todo'));
    const second = screen.getByPlaceholderText('Todo #2');
    fireEvent.change(second, {target: {value: 'Ship it'}});

    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        {todos: ['Learn react-f0rm', 'Ship it']},
        expect.anything()
      )
    );

    // Remove the first row: the survivor is keyed by its stable id, so
    // its element survives the index migration and keeps its text.
    const survivorBefore = second;
    fireEvent.click(
      screen
        .getByPlaceholderText('Todo #1')
        .parentElement!.querySelector('button')!
    );
    expect(screen.getByPlaceholderText('Todo #1')).toBe(survivorBefore);
    expect(screen.getByPlaceholderText('Todo #1').value).toBe('Ship it');

    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    await waitFor(() =>
      expect(onSubmit).toHaveBeenLastCalledWith(
        {todos: ['Ship it']},
        expect.anything()
      )
    );
  });
});

// ---- examples/real-world-form.md "schema + validateDeps submit-then-fix" recipe ------------------

// Hand-rolled Standard Schema standing in for the example's zod schema
// (the repo installs no schema library): per-field issues plus the
// `.refine` cross-field issue on ['confirm'] — the example's shape.
function mockSignupSchema() {
  return {
    '~standard': {
      version: 1,
      vendor: 'mock',
      validate: values => {
        const issues = [];
        if (!values.email.includes('@')) {
          issues.push({message: 'Invalid email', path: ['email']});
        }
        if (values.password.length < 8) {
          issues.push({message: 'At least 8 characters', path: ['password']});
        }
        if (values.password !== values.confirm) {
          issues.push({message: 'Passwords do not match', path: ['confirm']});
        }
        return Promise.resolve(issues.length ? {issues} : {value: values});
      }
    }
  };
}

function SignupWizard({form, onValidSubmit}) {
  return (
    <Form form={form} onValidSubmit={onValidSubmit}>
      <label htmlFor="email">Email</label>
      <Field id="email" name="email" rules={{required: true}} />
      <label htmlFor="password">Password</label>
      <Field id="password" name="password" rules={{minLength: 8}} />
      <label htmlFor="confirm">Confirm password</label>
      <Field id="confirm" name="confirm" />
      <button type="submit">Create account</button>
    </Form>
  );
}

describe('doc example: real-world schema + validateDeps submit-then-fix', () => {
  it('the cross-field issue lands on confirm and a matching dep edit clears it', async () => {
    const onValidSubmit = vi.fn();
    const form = createForm({
      initialValues: {email: '', password: '', confirm: ''},
      validate: mockSignupSchema(),
      validateDeps: ['password', 'confirm']
    });
    render(<SignupWizard form={form} onValidSubmit={onValidSubmit} />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: {value: 'ada@lovelace.dev'}
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: {value: 'password123'}
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: {value: 'different'}
    });

    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    await waitFor(() =>
      expect(getError(form, 'confirm')).toEqual({
        type: 'standard',
        message: 'Passwords do not match'
      })
    );
    expect(onValidSubmit).not.toHaveBeenCalled();

    // Editing a listed dep re-runs the form-level validate: a now-matching
    // password clears the round's error without another submit.
    fireEvent.change(screen.getByLabelText('Password'), {
      target: {value: 'different'}
    });
    await waitFor(() => expect(getError(form, 'confirm')).toBeUndefined());

    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    await waitFor(() =>
      expect(onValidSubmit).toHaveBeenCalledWith(
        {
          email: 'ada@lovelace.dev',
          password: 'different',
          confirm: 'different'
        },
        expect.anything()
      )
    );
  });

  it('trigger(shouldTouch) marks the wizard step scope touched', async () => {
    const form = createForm({
      initialValues: {email: '', password: '', confirm: ''},
      validate: mockSignupSchema(),
      validateDeps: ['password', 'confirm']
    });
    render(<SignupWizard form={form} onValidSubmit={vi.fn()} />);

    // The example's Next button: the empty step's required/minLength rules
    // fail the trigger round, and shouldTouch still marks every path in
    // the triggered scope.
    await act(async () => {
      expect(
        await trigger(form, ['email', 'password', 'confirm'], {
          shouldTouch: true
        })
      ).toBe(false);
    });
    expect(hasTouched(form, 'email')).toBe(true);
    expect(hasTouched(form, 'password')).toBe(true);
    expect(hasTouched(form, 'confirm')).toBe(true);
  });
});
