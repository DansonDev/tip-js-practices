import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildListTasksQuery,
  buildUpdateTaskQuery,
  escapeLikePattern,
} from '../../src/query-builders.js';

const compact = (value) => value.replace(/\s+/g, ' ').trim();
const empty = { completed: null, priority: null, categoryId: null, q: '' };

test('escapeLikePattern не изменяет обычный текст', () => {
  assert.equal(escapeLikePattern('обычный текст'), 'обычный текст');
});

test('SELECT без фильтров не содержит WHERE и имеет порядок', () => {
  const query = buildListTasksQuery(empty);
  assert.deepEqual(query.values, []);
  assert.doesNotMatch(query.text, /\bWHERE\b/i);
  assert.match(compact(query.text), /FROM public\.tasks ORDER BY id$/i);
});

test('SELECT нумерует все параметры в фиксированном порядке', () => {
  const query = buildListTasksQuery({
    completed: false,
    priority: 'high',
    categoryId: 2,
    q: 'api',
  });
  assert.deepEqual(query.values, [false, 'high', 2, '%api%']);
  assert.match(compact(query.text), /completed = \$1.*priority = \$2.*category_id = \$3/i);
  assert.match(compact(query.text), /title ILIKE \$4 ESCAPE '\\'/i);
});

test('UPDATE использует фиксированный порядок независимо от JSON', () => {
  const query = buildUpdateTaskQuery(34, {
    categoryId: 3,
    priority: 'low',
    title: 'Готово',
  });
  assert.deepEqual(query.values, ['Готово', 'low', 3, 34]);
  assert.match(
    compact(query.text),
    /SET title = \$1, priority = \$2, category_id = \$3 WHERE id = \$4/i,
  );
});

test('escapeLikePattern экранирует %, _ и обратную косую черту', () => {
  assert.equal(escapeLikePattern(String.raw`50%_готово\да`), String.raw`50\%\_готово\\да`);
});
test('SELECT не помещает пользовательский q в SQL-текст', () => {
  const q = 'План «Декабрь»';
  const { text, values } = buildListTasksQuery({ ...empty, q });
  assert.equal(text.includes(q), false);
  assert.match(compact(text), /title ILIKE \$1 ESCAPE '\\' ORDER BY id$/);
  assert.deepEqual(values, [`%${q}%`]);
});
test('UPDATE одного completed сохраняет значение false', () => {
  const { text, values } = buildUpdateTaskQuery(4, { completed: false });
  assert.deepEqual(values, [false, 4]);
  assert.match(
    compact(text),
    /SET completed = \$1 WHERE id = \$2 RETURNING .*category_id AS "categoryId"$/,
  );
});
test('UPDATE отклоняет пустой и неизвестный набор изменений', () => {
  assert.throws(() => buildUpdateTaskQuery(4, {}), { name: 'TypeError', message: /хотя бы одно/ });
  assert.throws(() => buildUpdateTaskQuery(4, { completed: false, extra: true }), {
    name: 'TypeError',
    message: /extra/,
  });
});

test('Вариант 3: ILIKE получает буквальный шаблон отдельным параметром', () => {
  const q = String.raw`Блок\50%_готово`;
  const { text, values } = buildListTasksQuery({ ...empty, completed: false, q });
  assert.match(compact(text), /WHERE completed = \$1 AND title ILIKE \$2 ESCAPE '\\'/);
  assert.equal(text.includes(q), false);
  assert.deepEqual(values, [false, String.raw`%Блок\\50\%\_готово%`]);
});
