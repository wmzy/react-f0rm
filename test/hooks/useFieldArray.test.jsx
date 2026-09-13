import {describe, it, expect, beforeEach} from 'vitest';
import {
  render,
  renderHook,
  act,
  fireEvent,
  screen,
  waitFor
} from '@testing-library/react';
import {FormProvider} from '../../src/context';
import useFieldArray from '../../src/hooks/fieldArray';
import useField from '../../src/hooks/field';
import useForm from '../../src/hooks/form';
import createForm, {
  getFieldErrors,
  getValueByPath,
  getValues,
  setValue,
  reset,
  trigger
} from '../../src/form';
import createPath from '../../src/path';
import React from 'react';

function createWrapper(initialValues) {
  return function Wrapper({children}) {
    const form = useForm({initialValues});
    return <FormProvider value={form}>{children}</FormProvider>;
  };
}

describe('useFieldArray', () => {
  it('returns fields array', () => {
    const wrapper = createWrapper({items: ['a', 'b']});
    const {result} = renderHook(() => useFieldArray({name: 'items'}), {
      wrapper
    });
    expect(result.current.fields).toHaveLength(2);
    expect(result.current.fields[0].index).toBe(0);
    expect(result.current.fields[1].index).toBe(1);
    // Each field should have a stable id
    expect(typeof result.current.fields[0].id).toBe('string');
  });

  it('append adds item', () => {
    const wrapper = createWrapper({items: ['a']});
    const {result} = renderHook(() => useFieldArray({name: 'items'}), {
      wrapper
    });
    act(() => result.current.append('b'));
    expect(result.current.fields).toHaveLength(2);
  });

  it('generates row ids from a per-form counter, not a module global', () => {
    // The module-level counter made ids grow across every form on the
    // page — and across SSR requests. Each form instance starts at _1.
    const formA = createForm({initialValues: {items: []}});
    const a = renderHook(() => useFieldArray({name: 'items', form: formA}));
    act(() => a.result.current.append('x'));
    expect(a.result.current.fields[0].id).toBe('_1');

    const formB = createForm({initialValues: {items: []}});
    const b = renderHook(() => useFieldArray({name: 'items', form: formB}));
    act(() => b.result.current.append('y'));
    expect(b.result.current.fields[0].id).toBe('_1');
    act(() => b.result.current.append('z'));
    expect(b.result.current.fields[1].id).toBe('_2');
  });

  it('keeps ids unique under StrictMode double render', () => {
    const wrapper = createWrapper({items: ['a', 'b']});
    const {result} = renderHook(() => useFieldArray({name: 'items'}), {
      wrapper: ({children}) => (
        <React.StrictMode>{wrapper({children})}</React.StrictMode>
      )
    });
    const ids = result.current.fields.map(f => f.id);
    expect(new Set(ids).size).toBe(2);
    act(() => result.current.append('c'));
    expect(result.current.fields).toHaveLength(3);
    expect(new Set(result.current.fields.map(f => f.id)).size).toBe(3);
    expect(result.current.fields.slice(0, 2).map(f => f.id)).toEqual(ids);
  });

  it('prepend adds item at start', () => {
    const wrapper = createWrapper({items: ['a']});
    const {result} = renderHook(() => useFieldArray({name: 'items'}), {
      wrapper
    });
    act(() => result.current.prepend('z'));
    expect(result.current.fields).toHaveLength(2);
  });

  it('insert adds item at index', () => {
    const wrapper = createWrapper({items: ['a', 'c']});
    const {result} = renderHook(() => useFieldArray({name: 'items'}), {
      wrapper
    });
    act(() => result.current.insert(1, 'b'));
    expect(result.current.fields).toHaveLength(3);
  });

  it('works with an explicitly passed form and no FormProvider', () => {
    const form = createForm();
    const {result} = renderHook(() => useFieldArray({name: 'items', form}));
    expect(result.current.fields).toHaveLength(0);
    act(() => result.current.append('a'));
    expect(result.current.fields).toHaveLength(1);
    expect(getValues(form).items).toEqual(['a']);
  });

  it('remove deletes item at index', () => {
    const wrapper = createWrapper({items: ['a', 'b', 'c']});
    const {result} = renderHook(() => useFieldArray({name: 'items'}), {
      wrapper
    });
    act(() => result.current.remove(1));
    expect(result.current.fields).toHaveLength(2);
  });

  it('swap exchanges two items', () => {
    const wrapper = createWrapper({items: ['a', 'b']});
    const {result} = renderHook(() => useFieldArray({name: 'items'}), {
      wrapper
    });
    act(() => result.current.swap(0, 1));
    expect(result.current.fields).toHaveLength(2);
  });

  it('move repositions item', () => {
    const wrapper = createWrapper({items: ['a', 'b', 'c']});
    const {result} = renderHook(() => useFieldArray({name: 'items'}), {
      wrapper
    });
    act(() => result.current.move(0, 2));
    expect(result.current.fields).toHaveLength(3);
  });

  it('does not re-render the array when an unrelated field changes', () => {
    const form = createForm({initialValues: {tags: ['a'], other: 'x'}});
    let renders = 0;
    function TagsArray() {
      renders += 1;
      const {fields} = useFieldArray({name: 'tags', form});
      return (
        <div>
          {fields.map(f => (
            <span key={f.id}>{f.index}</span>
          ))}
        </div>
      );
    }
    render(<TagsArray />);
    const initialRenders = renders;
    act(() => setValue(form, 'other', 'y'));
    expect(renders).toBe(initialRenders);
    // Sanity: a change inside this array's branch still re-renders.
    act(() => setValue(form, 'tags[0]', 'b'));
    expect(renders).toBe(initialRenders + 1);
    expect(getValueByPath(form, createPath('tags[0]'))).toBe('b');
  });

  it('keeps the fields array reference stable across descendant leaf edits', () => {
    // The owner re-renders on branch wakes (the sanity check above), but
    // a leaf edit changes nothing `fields` carries (ids + indices): the
    // snapshot must be the same array reference, or every React.memo row
    // component re-renders on each keystroke and N field objects get
    // allocated per edit.
    const form = createForm({initialValues: {tags: [{name: 'a'}]}});
    let api;
    function TagsArray() {
      api = useFieldArray({name: 'tags', form});
      return <div>{api.fields.length}</div>;
    }
    render(<TagsArray />);
    const before = api.fields;
    act(() => setValue(form, 'tags[0].name', 'b'));
    expect(api.fields).toBe(before);

    // A whole-array update keeps the snapshot too — ids and indices
    // are unchanged.
    act(() => api.update(0, {name: 'c'}));
    expect(api.fields).toBe(before);

    // The movers rebuild: append grows the list, swap reshuffles the ids,
    // replace swaps the ids array entirely.
    act(() => api.append({name: 'd'}));
    expect(api.fields).not.toBe(before);
    expect(api.fields).toHaveLength(2);
    const afterAppend = api.fields;
    act(() => api.swap(0, 1));
    expect(api.fields).not.toBe(afterAppend);
    const [id0, id1] = api.fields.map(f => f.id);
    act(() => api.replace([{name: 'x'}, {name: 'y'}]));
    expect(api.fields.map(f => f.id)).not.toEqual([id0, id1]);
  });

  it('a single-row edit re-renders only the edited memoized row', () => {
    // Observable end of the stable fields snapshot: fresh field objects
    // per keystroke would break React.memo on row components and drag
    // every row into the render.
    let rowRenders = 0;
    const Row = React.memo(function Row({form, field}) {
      rowRenders++;
      const f = useField({form, name: ['tags', field.index, 'name']});
      return <input value={f.value ?? ''} readOnly />;
    });
    function Tags({form}) {
      const {fields} = useFieldArray({name: 'tags', form});
      return (
        <div>
          {fields.map(f => (
            <Row key={f.id} form={form} field={f} />
          ))}
        </div>
      );
    }
    const form = createForm({
      initialValues: {tags: [{name: 'a'}, {name: 'b'}, {name: 'c'}]}
    });
    render(<Tags form={form} />);
    expect(rowRenders).toBe(3);
    act(() => setValue(form, 'tags[1].name', 'x'));
    // The owner re-renders (branch wake), but sibling memo rows stay
    // asleep; only row 1's own value subscription re-renders it.
    expect(rowRenders).toBe(4);
  });

  it('still re-renders and syncs on its own append/remove/swap', () => {
    const form = createForm({initialValues: {tags: ['a', 'b']}});
    let renders = 0;
    let api;
    function TagsArray() {
      renders += 1;
      api = useFieldArray({name: 'tags', form});
      return <div>{api.fields.length}</div>;
    }
    render(<TagsArray />);
    const initialRenders = renders;

    act(() => api.append('c'));
    expect(renders).toBeGreaterThan(initialRenders);
    expect(api.fields).toHaveLength(3);

    const beforeRemove = renders;
    act(() => api.remove(0));
    expect(renders).toBeGreaterThan(beforeRemove);
    expect(api.fields).toHaveLength(2);

    const [id0, id1] = api.fields.map(f => f.id);
    const beforeSwap = renders;
    act(() => api.swap(0, 1));
    expect(renders).toBeGreaterThan(beforeSwap);
    expect(api.fields.map(f => f.id)).toEqual([id1, id0]);
  });

  it('does not re-render when a sibling name is a string prefix of the array name', () => {
    // '["tagsX"]' must not be treated as a descendant of '["tags"]'
    const form = createForm({initialValues: {tags: ['a'], tagsX: 'x'}});
    let renders = 0;
    function TagsArray() {
      renders += 1;
      const {fields} = useFieldArray({name: 'tags', form});
      return (
        <div>
          {fields.map(f => (
            <span key={f.id}>{f.index}</span>
          ))}
        </div>
      );
    }
    render(<TagsArray />);
    const initialRenders = renders;
    act(() => setValue(form, 'tagsX', 'y'));
    expect(renders).toBe(initialRenders);
    expect(getValues(form).tagsX).toBe('y');
  });

  it('re-syncs fields when the form is reset (payload-less change event)', () => {
    const form = createForm({initialValues: {tags: ['a', 'b']}});
    let api;
    function TagsArray() {
      api = useFieldArray({name: 'tags', form});
      return <div>{api.fields.length}</div>;
    }
    render(<TagsArray />);
    expect(api.fields).toHaveLength(2);
    act(() => reset(form, {tags: ['x']}));
    expect(api.fields).toHaveLength(1);
  });

  it('re-syncs when a deep descendant of an item changes', () => {
    // Branch scope: writes arbitrarily far below the array key re-aggregate
    // the subtree, not just direct children.
    const form = createForm({initialValues: {tags: [{name: 'a'}]}});
    let renders = 0;
    function TagsArray() {
      renders += 1;
      const {fields} = useFieldArray({name: 'tags', form});
      return (
        <div>
          {fields.map(f => (
            <span key={f.id}>{f.index}</span>
          ))}
        </div>
      );
    }
    render(<TagsArray />);
    const initialRenders = renders;
    act(() => setValue(form, 'tags[0].name', 'b'));
    expect(renders).toBe(initialRenders + 1);
    expect(getValueByPath(form, createPath('tags[0].name'))).toBe('b');
  });

  it('scopes a nested array by its full multi-segment key', () => {
    const form = createForm({
      initialValues: {a: {tags: ['x'], other: 'y'}}
    });
    let renders = 0;
    let api;
    function NestedArray() {
      renders += 1;
      api = useFieldArray({name: 'a.tags', form});
      return <div>{api.fields.length}</div>;
    }
    render(<NestedArray />);
    const initialRenders = renders;
    // Sibling inside the same parent object: silent.
    act(() => setValue(form, 'a.other', 'z'));
    expect(renders).toBe(initialRenders);
    // Prefix lookalike at depth: 'a.tagsX' must not match 'a.tags'.
    act(() => setValue(form, 'a.tagsX', 'q'));
    expect(renders).toBe(initialRenders);
    // A descendant write re-syncs.
    act(() => setValue(form, 'a.tags[0]', 'b'));
    expect(renders).toBe(initialRenders + 1);
    expect(getValueByPath(form, createPath('a.tags[0]'))).toBe('b');
    // Own writes (append) still re-sync.
    act(() => api.append('c'));
    expect(api.fields).toHaveLength(2);
  });

  it('replace swaps the whole array and regenerates ids', () => {
    const form = createForm({initialValues: {items: ['a', 'b', 'c']}});
    const {result} = renderHook(() => useFieldArray({name: 'items', form}));
    const idsBefore = result.current.fields.map(f => f.id);
    act(() => result.current.replace(['x', 'y']));
    expect(result.current.fields).toHaveLength(2);
    expect(result.current.fields.map(f => f.index)).toEqual([0, 1]);
    expect(getValues(form).items).toEqual(['x', 'y']);
    // Full replacement remounts every row: all ids are new.
    result.current.fields.forEach(f => {
      expect(idsBefore).not.toContain(f.id);
    });
  });

  it('replace re-renders rows for the new values without errors', () => {
    const form = createForm({initialValues: {tags: ['a', 'b']}});
    let api;
    function TagsArray() {
      api = useFieldArray({name: 'tags', form});
      const values = getValues(form).tags;
      return (
        <div>
          {api.fields.map(f => (
            <span key={f.id}>{values[f.index]}</span>
          ))}
        </div>
      );
    }
    const {container} = render(<TagsArray />);
    expect(container.textContent).toBe('ab');
    act(() => api.replace(['x', 'y', 'z']));
    expect(container.textContent).toBe('xyz');
  });

  it('update replaces a value while keeping the item id', () => {
    const form = createForm({initialValues: {items: ['a', 'b']}});
    const {result} = renderHook(() => useFieldArray({name: 'items', form}));
    const idsBefore = result.current.fields.map(f => f.id);
    act(() => result.current.update(1, 'B'));
    expect(getValues(form).items).toEqual(['a', 'B']);
    expect(result.current.fields).toHaveLength(2);
    // Same id at the same index: the row is not remounted.
    expect(result.current.fields.map(f => f.id)).toEqual(idsBefore);
  });

  it('update ignores out-of-bounds indices', () => {
    const form = createForm({initialValues: {items: ['a']}});
    const {result} = renderHook(() => useFieldArray({name: 'items', form}));
    act(() => result.current.update(3, 'x'));
    act(() => result.current.update(-1, 'x'));
    expect(getValues(form).items).toEqual(['a']);
    expect(result.current.fields).toHaveLength(1);
  });

  // Every array operation rewrites the parent path as a whole value, so
  // leaf fields under the array read through the live ancestor key — the
  // regression suite for the layering bug where a leaf useField fell back
  // to the initialValues snapshot after update/replace and kept showing
  // the pre-edit value.
  describe('leaf useField stays on the array generation', () => {
    function setup(initialValues) {
      const form = createForm({initialValues});
      const {result} = renderHook(() => {
        const array = useFieldArray({name: 'items', form});
        const firstName = useField({form, name: 'items[0].name'});
        const secondName = useField({form, name: 'items[1].name'});
        return {array, firstName, secondName};
      });
      return {form, result};
    }

    it('update moves a leaf field onto the new value', () => {
      const {form, result} = setup({items: [{name: 'old'}]});
      expect(result.current.firstName.value).toBe('old');
      act(() => result.current.array.update(0, {name: 'new'}));
      expect(result.current.firstName.value).toBe('new');
      expect(getValues(form)).toEqual({items: [{name: 'new'}]});
    });

    it('update supersedes an earlier leaf edit (typed-then-update)', () => {
      const {result} = setup({items: [{name: 'old'}]});
      act(() => result.current.firstName.onChange('typed'));
      expect(result.current.firstName.value).toBe('typed');
      act(() => result.current.array.update(0, {name: 'new'}));
      expect(result.current.firstName.value).toBe('new');
    });

    it('replace moves leaf fields onto the new array', () => {
      const {form, result} = setup({items: [{name: 'old'}]});
      act(() => result.current.array.replace([{name: 'x'}, {name: 'y'}]));
      expect(result.current.firstName.value).toBe('x');
      expect(result.current.secondName.value).toBe('y');
      expect(getValues(form)).toEqual({items: [{name: 'x'}, {name: 'y'}]});
    });

    it('append/remove/swap after update stay consistent', () => {
      const {form, result} = setup({items: [{name: 'a'}, {name: 'b'}]});
      act(() => result.current.array.update(0, {name: 'A'}));
      // swap: the leaf paths are index-addressed, so they read the
      // post-swap rows — not the replaced generation's rows.
      act(() => result.current.array.swap(0, 1));
      expect(result.current.firstName.value).toBe('b');
      expect(result.current.secondName.value).toBe('A');
      // remove shifts rows up under the same leaf paths.
      act(() => result.current.array.remove(1));
      expect(result.current.firstName.value).toBe('b');
      expect(getValues(form)).toEqual({items: [{name: 'b'}]});
      // append re-grows the array; the untouched row does not fall back.
      act(() => result.current.array.append({name: 'c'}));
      expect(result.current.firstName.value).toBe('b');
      expect(result.current.secondName.value).toBe('c');
      expect(getValues(form)).toEqual({
        items: [{name: 'b'}, {name: 'c'}]
      });
    });

    it('leaf edits after an update layer over the array value', () => {
      const {form, result} = setup({items: [{name: 'old'}]});
      act(() => result.current.array.update(0, {name: 'new', qty: 2}));
      act(() => result.current.firstName.onChange('edited'));
      expect(result.current.firstName.value).toBe('edited');
      expect(getValues(form)).toEqual({
        items: [{name: 'edited', qty: 2}]
      });
    });

    it('update keeps leaf fields on the new value under StrictMode', () => {
      const form = createForm({initialValues: {items: [{name: 'old'}]}});
      const {result} = renderHook(
        () => {
          const array = useFieldArray({name: 'items', form});
          const firstName = useField({form, name: 'items[0].name'});
          return {array, firstName};
        },
        {
          wrapper: ({children}) => (
            <React.StrictMode>{children}</React.StrictMode>
          )
        }
      );
      act(() => result.current.array.update(0, {name: 'new'}));
      expect(result.current.firstName.value).toBe('new');
      expect(getValues(form)).toEqual({items: [{name: 'new'}]});
    });
  });

  describe('unmount isolation (path-scoped removeField events)', () => {
    // useFieldArray re-renders through a reducer dispatch (no equal-state
    // bailout), so a payload-less 'change' wake costs a real render. A
    // field unmounting OUTSIDE the branch must leave the array component
    // alone; a field unmounting INSIDE it must re-sync it.
    let renders;

    // memo + a stable form prop: the toggle's own state change re-renders
    // the harness, but only the array's reducer dispatch (a form-event
    // wake) may re-render CountingArray.
    const CountingArray = React.memo(function CountingArray({form}) {
      renders++;
      const {fields} = useFieldArray({name: 'items', form});
      return <div data-testid="count">{fields.length}</div>;
    });

    function renderHarness(form, innerName) {
      function Harness() {
        const [show, setShow] = React.useState(true);
        return (
          <>
            <CountingArray form={form} />
            {show ? <InnerField form={form} /> : null}
            <button data-testid="toggle" onClick={() => setShow(v => !v)} />
          </>
        );
      }
      function InnerField() {
        useField({form, name: innerName, shouldUnregister: true});
        return null;
      }
      render(<Harness />);
      const baseline = renders;
      act(() => {
        fireEvent.click(screen.getByTestId('toggle'));
      });
      return baseline;
    }

    beforeEach(() => {
      renders = 0;
    });

    it('a field unmounting outside the branch does not re-render the array', () => {
      const form = createForm({initialValues: {items: ['a'], other: 'x'}});
      const baseline = renderHarness(form, 'other');
      expect(renders).toBe(baseline);
    });

    it('a field unmounting inside the branch re-renders the array', () => {
      const form = createForm({initialValues: {items: [{name: 'a'}]}});
      const baseline = renderHarness(form, 'items[0].name');
      // One wake: the removed path is a descendant of the array branch.
      expect(renders).toBe(baseline + 1);
    });
  });

  describe('keyName', () => {
    it('exposes the stable row id under a custom property name', () => {
      const wrapper = createWrapper({items: ['a', 'b']});
      const {result} = renderHook(
        () => useFieldArray({name: 'items', keyName: 'key'}),
        {wrapper}
      );
      const [first] = result.current.fields;
      expect(first.key).toBe(first.id);
      expect(typeof first.key).toBe('string');
      // The default `id` stays alongside the custom key.
      expect(first.id).toBeDefined();
    });

    it('defaults the property name to id', () => {
      const wrapper = createWrapper({items: ['a']});
      const {result} = renderHook(() => useFieldArray({name: 'items'}), {
        wrapper
      });
      expect(result.current.fields[0].id).toBeDefined();
    });
  });

  describe('rules', () => {
    it('required fails on an empty array', async () => {
      const form = createForm({initialValues: {tags: []}});
      renderHook(() =>
        useFieldArray({name: 'tags', form, rules: {required: true}})
      );
      await act(async () => {
        expect(await trigger(form, 'tags')).toBe(false);
      });
      expect(getFieldErrors(form, 'tags').map(e => e.type)).toEqual([
        'required'
      ]);
    });

    it('a form-level messages table overrides the default rule copy', async () => {
      const form = createForm({
        initialValues: {tags: []},
        messages: {required: '至少一项', minLength: '至少 {bound} 项'}
      });
      renderHook(() =>
        useFieldArray({
          name: 'tags',
          form,
          rules: {required: true, minLength: 2}
        })
      );
      await act(async () => {
        expect(await trigger(form, 'tags')).toBe(false);
      });
      expect(getFieldErrors(form, 'tags')).toEqual([
        {type: 'required', message: '至少一项'}
      ]);
    });

    it('length rules read the array length', async () => {
      const form = createForm({initialValues: {tags: ['a']}});
      const {result} = renderHook(() =>
        useFieldArray({
          name: 'tags',
          form,
          rules: {minLength: 2, maxLength: 3}
        })
      );
      await act(async () => {
        expect(await trigger(form, 'tags')).toBe(false);
      });
      expect(getFieldErrors(form, 'tags').map(e => e.type)).toEqual([
        'minLength'
      ]);
      act(() => {
        result.current.append('b');
        result.current.append('c');
        result.current.append('d');
      });
      await act(async () => {
        expect(await trigger(form, 'tags')).toBe(false);
      });
      expect(getFieldErrors(form, 'tags').map(e => e.type)).toEqual([
        'maxLength'
      ]);
    });
  });

  describe('shouldUnregister', () => {
    it('tombstones the branch on unmount by default', () => {
      const form = createForm({initialValues: {items: ['a']}});
      const {unmount} = renderHook(() => useFieldArray({name: 'items', form}));
      expect(getValues(form)).toEqual({items: ['a']});
      unmount();
      expect(getValueByPath(form, createPath('items'))).toBeUndefined();
      expect(getValues(form)).toEqual({});
    });

    it('keeps values on unmount with shouldUnregister: false', () => {
      const form = createForm({initialValues: {items: ['a']}});
      const {unmount} = renderHook(() =>
        useFieldArray({name: 'items', form, shouldUnregister: false})
      );
      unmount();
      expect(getValues(form)).toEqual({items: ['a']});
    });

    it('keeps the branch through StrictMode mount effect cycle', () => {
      // StrictMode's dev setup→cleanup→setup cycle runs the unmount removal
      // on mount: a plain removal would wipe the branch. The snapshot
      // restore keeps the rows readable and editable after the cycle.
      const form = createForm({initialValues: {items: ['a']}});
      function List() {
        const {fields, append} = useFieldArray({name: 'items', form});
        return (
          <div>
            <span data-testid="len">{fields.length}</span>
            <button data-testid="add" onClick={() => append('b')} />
          </div>
        );
      }
      render(
        <React.StrictMode>
          <List />
        </React.StrictMode>
      );
      expect(screen.getByTestId('len').textContent).toBe('1');
      act(() => fireEvent.click(screen.getByTestId('add')));
      expect(getValues(form)).toEqual({items: ['a', 'b']});
    });

    it('follows the form-level shouldUnregister: false default', () => {
      const form = createForm({
        initialValues: {items: ['a']},
        shouldUnregister: false
      });
      const {unmount} = renderHook(() => useFieldArray({name: 'items', form}));
      unmount();
      expect(getValues(form)).toEqual({items: ['a']});
    });
  });

  describe('bulk remove and guarded movers', () => {
    it('remove([...]) drops several rows in one write, ids staying aligned with values', () => {
      const form = createForm({initialValues: {items: ['a', 'b', 'c', 'd']}});
      const {result} = renderHook(() => useFieldArray({name: 'items', form}));
      const idsBefore = result.current.fields.map(f => f.id);
      act(() => result.current.remove([3, 1]));
      expect(getValues(form).items).toEqual(['a', 'c']);
      // The surviving rows keep their original ids — the [0, 2] rows.
      expect(result.current.fields.map(f => f.id)).toEqual([
        idsBefore[0],
        idsBefore[2]
      ]);
      // And the ids table stayed aligned: appending assigns a fresh id
      // from the per-form counter (4 seeds + 1 append = _5), never
      // recycling a removed row's id.
      act(() => result.current.append('e'));
      expect(getValues(form).items).toEqual(['a', 'c', 'e']);
      expect(result.current.fields[2].id).toBe('_5');
    });

    it('remove tolerates duplicates and out-of-range indices', () => {
      const form = createForm({initialValues: {items: ['a', 'b', 'c']}});
      const {result} = renderHook(() => useFieldArray({name: 'items', form}));
      act(() => result.current.remove([1, 1, 9, -1]));
      expect(getValues(form).items).toEqual(['a', 'c']);
      expect(result.current.fields).toHaveLength(2);
    });

    it('guarded movers no-op out of range: values and ids untouched, no re-render', () => {
      const form = createForm({initialValues: {items: ['a', 'b']}});
      const {result} = renderHook(() => useFieldArray({name: 'items', form}));
      const idsBefore = result.current.fields.map(f => f.id);
      const fieldsBefore = result.current.fields;
      act(() => {
        result.current.insert(-1, 'x');
        result.current.insert(9, 'x');
        result.current.swap(0, 5);
        result.current.swap(0, 0);
        result.current.move(0, 9);
        result.current.move(1, 1);
        result.current.remove(9);
      });
      expect(getValues(form).items).toEqual(['a', 'b']);
      expect(result.current.fields).toBe(fieldsBefore);
      expect(result.current.fields.map(f => f.id)).toEqual(idsBefore);
    });
  });

  describe('row-add focus option', () => {
    // Focus rides the 'focusError' channel and the target key resolves
    // only after the commit (one task later), so rows need real mounted
    // fields (useField + focusRef) for focus to land on their inputs.
    function setup(initialValues) {
      const form = createForm({initialValues});
      let api;
      function Row({index}) {
        const name = useField({form, name: ['items', index, 'name']});
        const email = useField({form, name: ['items', index, 'email']});
        return (
          <div>
            <input aria-label={`name-${index}`} ref={name.focusRef} />
            <input aria-label={`email-${index}`} ref={email.focusRef} />
          </div>
        );
      }
      function Items() {
        api = useFieldArray({name: 'items', form});
        return (
          <div>
            {api.fields.map(f => (
              <Row key={f.id} index={f.index} />
            ))}
          </div>
        );
      }
      render(<Items />);
      return api;
    }

    // Give a wrongly scheduled focus timer time to fire before asserting
    // that focus was not taken.
    const settle = () =>
      act(() => new Promise(resolve => setTimeout(resolve, 10)));

    it('append with {focus: true} focuses the first field of the new row', async () => {
      const api = setup({items: [{name: 'a', email: 'a@x'}]});
      act(() => api.append({name: 'b', email: 'b@x'}, {focus: true}));
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByLabelText('name-1'))
      );
    });

    it('append with {focus: "email"} focuses that child of the new row', async () => {
      const api = setup({items: [{name: 'a', email: 'a@x'}]});
      act(() => api.append({name: 'b', email: 'b@x'}, {focus: 'email'}));
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByLabelText('email-1'))
      );
    });

    it('prepend with {focus: true} focuses the new row at index 0', async () => {
      const api = setup({items: [{name: 'a', email: 'a@x'}]});
      act(() => api.prepend({name: 'b', email: 'b@x'}, {focus: true}));
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByLabelText('name-0'))
      );
    });

    it('insert with {focus: "name"} focuses the inserted row at its index', async () => {
      const api = setup({items: [{name: 'a', email: 'a@x'}]});
      act(() => api.insert(1, {name: 'b', email: 'b@x'}, {focus: 'name'}));
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByLabelText('name-1'))
      );
    });

    it('append without options does not focus', async () => {
      const api = setup({items: []});
      act(() => api.append({name: 'a', email: 'a@x'}));
      await settle();
      expect(document.activeElement).toBe(document.body);
    });

    it('out-of-bounds insert with focus is a no-op and does not focus', async () => {
      const api = setup({items: [{name: 'a', email: 'a@x'}]});
      act(() => api.insert(9, {name: 'z', email: 'z@x'}, {focus: true}));
      expect(api.fields).toHaveLength(1);
      await settle();
      expect(document.activeElement).toBe(document.body);
    });
  });
});
