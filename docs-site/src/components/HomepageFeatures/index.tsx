import type {ReactNode} from 'react';
import clsx from 'clsx';
import Heading from '@theme/Heading';
import styles from './styles.module.css';

type FeatureItem = {
  title: string;
  description: ReactNode;
  icon: string;
};

const FeatureList: FeatureItem[] = [
  {
    title: 'Event-Driven',
    icon: '⚡',
    description: (
      <>
        Updates are driven by an event emitter, not React state. Only fields
        that change re-render — not the entire form.
      </>
    ),
  },
  {
    title: 'Tree-Shakeable',
    icon: '🌲',
    description: (
      <>
        Every function is independently exported. If you don't use field arrays
        or schema resolvers, they're eliminated from your bundle automatically.
      </>
    ),
  },
  {
    title: 'TypeScript Native',
    icon: '🔷',
    description: (
      <>
        Written in TypeScript with full type inference. Generic form types flow
        through hooks and components — no manual type annotations needed.
      </>
    ),
  },
  {
    title: 'Schema Validation',
    icon: '✅',
    description: (
      <>
        One Standard Schema resolver covers zod, valibot, arktype and more —
        or pass the schema straight into <code>validate</code>. Legacy
        zod/yup resolvers included.
      </>
    ),
  },
  {
    title: 'Field Arrays',
    icon: '📋',
    description: (
      <>
        Built-in <code>useFieldArray</code> hook with stable IDs, plus
        append, prepend, insert, remove, swap, and move operations.
      </>
    ),
  },
  {
    title: 'Submission State',
    icon: '🚀',
    description: (
      <>
        Track <code>isSubmitting</code>, <code>submitCount</code>, and{' '}
        <code>isSubmitSuccessful</code> out of the box. Built-in double-submit
        protection.
      </>
    ),
  },
  {
    title: 'Hook-free register',
    icon: '🔌',
    description: (
      <>
        <code>{'<input {...form.register(\'email\')} />'}</code> binds an
        uncontrolled element that never re-renders — react-hook-form's{' '}
        <code>register</code> contract, plus <code>uncontrolled: true</code>{' '}
        on the hook side. The store still carries every write.
      </>
    ),
  },
  {
    title: 'React 19 Server Actions',
    icon: '🌐',
    description: (
      <>
        <code>{'<Form action>'}</code> dispatches validated, schema-coerced
        values as <code>FormData</code>; an action returning{' '}
        <code>{'{errors}'}</code> hydrates the fields as server errors.{' '}
        <code>react-f0rm/server</code> re-validates payloads without React.
      </>
    ),
  },
  {
    title: 'Accessible Errors',
    icon: '♿',
    description: (
      <>
        <code>aria-invalid</code> + <code>aria-describedby</code> wiring on
        every bound field, and <code>{'<ErrorSummary />'}</code> — a
        GOV.UK-style summary box that links every error to its field and
        focuses it on click.
      </>
    ),
  },
];

function Feature({title, description, icon}: FeatureItem) {
  return (
    <div className={clsx('col col--4')}>
      <div className={styles.featureCard}>
        <div className={styles.featureIcon}>{icon}</div>
        <Heading as="h3">{title}</Heading>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function HomepageFeatures(): ReactNode {
  return (
    <section className={styles.features}>
      <div className="container">
        <div className="row">
          {FeatureList.map((props, idx) => (
            <Feature key={idx} {...props} />
          ))}
        </div>
      </div>
    </section>
  );
}
