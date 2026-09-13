import * as React from 'react';
import type {StoryObj, Meta} from '@storybook/react-vite';

import Form from '../src/components/Form';
import {Field} from '../src/components/Field';
import {useFormContext, useIsSubmitting} from '../src';

const meta = {
  title: 'ReactF0rm/React19',
  component: Form
} as Meta;

export default meta;

/** Fake 'use server' action: resolves after a delay, like a network hop. */
const saveProfile = async (_prev: any, values: any) => {
  await new Promise((r) => setTimeout(r, 800));
  return {ok: true, saved: values.email};
};

/**
 * Pattern 1 — useActionState owns the server state + action pending flag;
 * <Form> (which runs handleSubmit internally) validates first and dispatches
 * the action from onValidSubmit with the values object, never FormData.
 * startTransition wraps the manual dispatch — React tracks isPending only
 * inside transitions (the `action` prop would wrap it for you).
 */
function ProfileForm() {
  const [result, formAction, isActionPending] = React.useActionState(
    saveProfile,
    null
  );

  return (
    <Form
      initialValues={{email: '', plan: 'free'}}
      onValidSubmit={(values) =>
        React.startTransition(() => formAction(values))
      }
    >
      <h3>Edit profile</h3>
      <p>
        <label>
          Email{' '}
          <Field name="email" type="email" placeholder="you@example.com" />
        </label>
      </p>
      <p>
        <label>
          Plan{' '}
          <Field name="plan" as="select">
            <option>free</option>
            <option>pro</option>
          </Field>
        </label>
      </p>
      <button type="submit" disabled={isActionPending}>
        {isActionPending ? 'Saving…' : 'Save'}
      </button>{' '}
      {result?.ok ? <strong>Saved {result.saved}</strong> : null}
    </Form>
  );
}

function SubmitButton() {
  const form = useFormContext();
  const isSubmitting = useIsSubmitting(form);
  return (
    <button type="submit" disabled={isSubmitting}>
      {isSubmitting ? 'Saving…' : 'Save'}
    </button>
  );
}

/**
 * Pattern 2 — await the server action inside onValidSubmit: handleSubmit
 * awaits the callback, so form.isSubmitting covers the whole flight and a
 * single flag drives the button.
 */
function AwaitedProfileForm() {
  const [saved, setSaved] = React.useState<string>();

  return (
    <Form
      initialValues={{email: ''}}
      onValidSubmit={async (values) => {
        const result = await saveProfile(null, values);
        setSaved(result.saved);
      }}
    >
      <h3>Edit profile</h3>
      <p>
        <label>
          Email{' '}
          <Field name="email" type="email" placeholder="you@example.com" />
        </label>
      </p>
      <SubmitButton /> {saved ? <strong>Saved {saved}</strong> : null}
    </Form>
  );
}

export const ActionStateBridge: StoryObj<typeof Form> = {
  name: 'useActionState bridge',
  render: () => <ProfileForm />
};

export const AwaitedServerAction: StoryObj<typeof Form> = {
  name: 'awaited action keeps isSubmitting',
  render: () => <AwaitedProfileForm />
};
