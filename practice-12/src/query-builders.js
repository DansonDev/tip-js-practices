export const taskColumns = `
  id,
  title,
  completed,
  priority,
  category_id AS "categoryId"`;

// В LIKE/ILIKE символы %, _ и \ имеют специальный смысл. API ПР10 выполнял
// буквальный поиск подстроки, поэтому перед добавлением % их нужно экранировать.
export function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function buildListTasksQuery(filters) {
  const { completed = null, priority = null, categoryId = null, q = '' } = filters;
  const conditions = [];
  const values = [];

  if (completed !== null) {
    values.push(completed);
    conditions.push(`completed = $${values.length}`);
  }
  if (priority !== null) {
    values.push(priority);
    conditions.push(`priority = $${values.length}`);
  }
  if (categoryId !== null) {
    values.push(categoryId);
    conditions.push(`category_id = $${values.length}`);
  }
  if (q) {
    values.push(`%${escapeLikePattern(q)}%`);
    conditions.push(`title ILIKE $${values.length} ESCAPE '\\'`);
  }

  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  return { text: `SELECT ${taskColumns} FROM public.tasks${where} ORDER BY id`, values };
}

const updateColumns = { title: 'title', completed: 'completed', priority: 'priority', categoryId: 'category_id' };

export function buildUpdateTaskQuery(id, changes) {
  const keys = Object.keys(changes);
  if (keys.length === 0) throw new TypeError('Укажите хотя бы одно поле для изменения.');
  if (keys.some(key => !Object.hasOwn(updateColumns, key))) {
    throw new TypeError('Набор изменений содержит неизвестное поле.');
  }

  const assignments = [];
  const values = [];
  for (const [field, column] of Object.entries(updateColumns)) {
    if (!Object.hasOwn(changes, field)) continue;
    values.push(changes[field]);
    assignments.push(`${column} = $${values.length}`);
  }
  values.push(id);
  const text = `UPDATE public.tasks SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING ${taskColumns}`;
  return { text, values };
}
