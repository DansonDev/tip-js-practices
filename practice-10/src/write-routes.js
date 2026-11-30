import { ApiError } from './errors.js';
import { jsonBody } from './json-body.js';
import { requireTask } from './task-resource.js';
import { validateTaskInput } from './task-validation.js';

export function registerWriteRoutes(router, store) {
  const categoryIds = () => new Set(store.listCategories().map(category => category.id));

  router.post('/tasks', ...jsonBody, (req, res) => {
    const input = validateTaskInput(req.body, { categoryIds: categoryIds() });
    const task = store.createTask(input);
    res.location(`/api/tasks/${task.id}`).status(201).json({ data: task });
  });

  router.patch('/tasks/:id', requireTask(store), ...jsonBody, (req, res) => {
    const { id } = req.task;
    const changes = validateTaskInput(req.body, { partial: true, categoryIds: categoryIds() });
    const task = store.updateTask(id, changes);
    if (task === null) throw new ApiError(404, 'TASK_NOT_FOUND', 'Задача не найдена.', { id });

    res.json({ data: task });
  });

  router.delete('/tasks/:id', requireTask(store), (req, res) => {
    const { id } = req.task;
    if (!store.deleteTask(id)) {
      throw new ApiError(404, 'TASK_NOT_FOUND', 'Задача не найдена.', { id });
    }

    res.status(204).end();
  });
}
