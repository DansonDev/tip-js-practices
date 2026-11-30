-- Вариант 3. Высокий приоритет, выполненные задачи первыми.
SELECT id, title, completed, priority, category_id
FROM public.tasks
WHERE priority = 'high'
ORDER BY completed DESC, id;
