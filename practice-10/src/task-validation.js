import { ApiError } from './errors.js';

const createFields = ['title', 'priority', 'categoryId'];
const updateFields = [...createFields, 'completed'];
const priorities = ['low', 'medium', 'high'];

function validationError(details) {
  return new ApiError(400, 'VALIDATION_ERROR', 'Данные не прошли проверку.', details);
}

export function validateTaskInput(value, { partial = false, categoryIds } = {}) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw validationError({ body: 'Ожидается JSON-объект.' });
  }

  const fields = Object.keys(value);
  if (partial && fields.length === 0) {
    throw validationError({ body: 'Укажите хотя бы одно поле для изменения.' });
  }

  const allowedFields = partial ? updateFields : createFields;
  const includesField = field => !partial || Object.hasOwn(value, field);
  const details = Object.create(null);
  const result = {};

  for (const field of fields) {
    if (!allowedFields.includes(field)) details[field] = 'Это поле недоступно для записи.';
  }

  if (includesField('title')) {
    const title = typeof value.title === 'string' ? value.title.trim() : '';
    if (title.length >= 1 && title.length <= 100) result.title = title;
    else details.title = 'Укажите название длиной от 1 до 100 символов.';
  }

  if (includesField('priority')) {
    if (priorities.includes(value.priority)) result.priority = value.priority;
    else details.priority = 'Приоритет должен быть low, medium или high.';
  }

  if (includesField('categoryId')) {
    const { categoryId } = value;
    if (Number.isSafeInteger(categoryId) && categoryId > 0 && categoryIds.has(categoryId)) {
      result.categoryId = categoryId;
    } else {
      details.categoryId = 'Укажите числовой id существующей категории.';
    }
  }

  if (partial && Object.hasOwn(value, 'completed')) {
    if (typeof value.completed === 'boolean') result.completed = value.completed;
    else details.completed = 'Статус должен быть логическим значением.';
  }

  if (Object.keys(details).length > 0) throw validationError(details);
  return result;
}
