import { readFileSync } from 'node:fs';
import { buildListTasksQuery, buildUpdateTaskQuery, taskColumns } from './query-builders.js';

const noFilters = { completed: null, priority: null, categoryId: null, q: '' };
const seedSql = readFileSync(new URL('../sql/02_seed.sql', import.meta.url), 'utf8');

export function createPostgresStore(pool) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('Требуется пул PostgreSQL.');

  return {
    async ping() {
      const result = await pool.query('SELECT 1 AS ok');
      return result.rows[0]?.ok === 1;
    },

    async listCategories() {
      const result = await pool.query('SELECT id, name FROM public.categories ORDER BY id');
      return result.rows;
    },

    async listTasks(filters = noFilters) {
      const query = buildListTasksQuery(filters);
      const result = await pool.query(query);
      return result.rows;
    },

    async getTask(id) {
      const result = await pool.query(`SELECT ${taskColumns} FROM public.tasks WHERE id = $1`, [id]);
      return result.rows[0] ?? null;
    },

    async createTask({ title, priority, categoryId }) {
      const result = await pool.query(
        `INSERT INTO public.tasks (title, priority, category_id)
         VALUES ($1, $2, $3) RETURNING ${taskColumns}`,
        [title, priority, categoryId],
      );
      return result.rows[0];
    },

    async updateTask(id, changes) {
      const result = await pool.query(buildUpdateTaskQuery(id, changes));
      return result.rows[0] ?? null;
    },

    async deleteTask(id) {
      const result = await pool.query('DELETE FROM public.tasks WHERE id = $1', [id]);
      return result.rowCount === 1;
    },

    async reset() {
      const client = await pool.connect();
      let rollbackError;
      try {
        await client.query('BEGIN');
        await client.query('LOCK TABLE public.tasks, public.categories IN ACCESS EXCLUSIVE MODE');
        await client.query('DELETE FROM public.tasks');
        await client.query('DELETE FROM public.categories');
        await client.query(seedSql);
        await client.query('COMMIT');
        return { reset: true, total: 12 };
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch (failure) {
          rollbackError = failure;
        }
        throw error;
      } finally {
        client.release(rollbackError);
      }
    },
  };
}
