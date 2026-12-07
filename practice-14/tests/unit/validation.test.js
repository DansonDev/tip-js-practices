import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../../src/errors.js';
import { validateTaskInput } from '../../src/task-validation.js';
import { parseFilters, parsePositiveId } from '../../src/validation.js';

const categories = new Set([1, 2, 3]);

test('parsePositiveId принимает диапазон integer PostgreSQL', () => {
  assert.equal(parsePositiveId('1'), 1);
  assert.equal(parsePositiveId('2147483647'), 2147483647);
});

test('parsePositiveId отклоняет неоднозначные и недопустимые значения', () => {
  for (const value of ['0', '-1', '+1', '01', '1.0', ' 1', '2147483648', 'abc']) {
    assert.equal(parsePositiveId(value), null, value);
  }
});

test('parseFilters разбирает полный набор фильтров', () => {
  const params = new URLSearchParams({
    completed: 'false',
    priority: 'high',
    categoryId: '2',
    q: '  ПРОВЕР  ',
  });
  assert.deepEqual(parseFilters(params), {
    completed: false,
    priority: 'high',
    categoryId: 2,
    q: 'ПРОВЕР',
  });
});

test('parseFilters возвращает нейтральные значения без query', () => {
  assert.deepEqual(parseFilters(new URLSearchParams()), {
    completed: null,
    priority: null,
    categoryId: null,
    q: '',
  });
});

test('parseFilters отклоняет неизвестный и повторённый параметр', () => {
  assert.throws(
    () => parseFilters(new URLSearchParams('page=1')),
    (error) => error instanceof ApiError && error.code === 'INVALID_QUERY',
  );
  assert.throws(
    () => parseFilters(new URLSearchParams('q=a&q=b')),
    (error) => error instanceof ApiError && error.code === 'INVALID_QUERY',
  );
});

test('validateTaskInput нормализует POST без изменения исходного объекта', () => {
  const source = { title: '  Новая задача  ', priority: 'medium', categoryId: 2 };
  const result = validateTaskInput(source, { categoryIds: categories });
  assert.deepEqual(result, { title: 'Новая задача', priority: 'medium', categoryId: 2 });
  assert.equal(source.title, '  Новая задача  ');
  assert.notEqual(result, source);
});

test('validateTaskInput сохраняет false при частичном обновлении', () => {
  assert.deepEqual(
    validateTaskInput({ completed: false }, { partial: true, categoryIds: categories }),
    { completed: false },
  );
});

test('validateTaskInput отклоняет не-объект, массив и null', () => {
  for (const value of [null, [], 'задача', 7]) {
    assert.throws(() => validateTaskInput(value, { categoryIds: categories }), invalidFields());
  }
});
test('validateTaskInput сообщает обязательные и неизвестные поля POST', () => {
  assert.throws(
    () => validateTaskInput({ extra: 1, completed: false }, { categoryIds: categories }),
    invalidFields('title', 'priority', 'categoryId', 'extra', 'completed'),
  );
});
test('validateTaskInput отклоняет пустой PATCH и несуществующую категорию', () => {
  const options = { partial: true, categoryIds: categories };
  assert.throws(() => validateTaskInput({}, options), invalidFields('body'));
  assert.throws(() => validateTaskInput({ categoryId: 99 }, options), invalidFields('categoryId'));
});
test('validateTaskInput проверяет границы title, priority и тип completed', () => {
  const options = { partial: true, categoryIds: new Set([1, 2147483647]) };
  const cases = {
    title: [' ', 'x'.repeat(101), 7],
    priority: ['HIGH', 'urgent', 7],
    completed: ['false', 0, null],
    categoryId: ['1', 0, 1.5, 2147483648],
  };
  for (const [field, values] of Object.entries(cases)) {
    for (const value of values) {
      assert.throws(
        () => validateTaskInput({ [field]: value }, options),
        invalidFields(field),
        JSON.stringify(value),
      );
    }
  }
  for (const title of ['x', 'x'.repeat(100)]) {
    const value = { title, priority: 'low', completed: true, categoryId: 2147483647 };
    assert.deepEqual(validateTaskInput(value, options), value);
  }
});

function invalidFields(...fields) {
  return (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 400);
    assert.equal(error.code, 'VALIDATION_ERROR');
    assert.deepEqual(Object.keys(error.details ?? {}).sort(), fields.sort());
    return true;
  };
}
