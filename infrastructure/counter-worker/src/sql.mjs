// The Worker's SQL, kept out of src/index.mjs: workerd treats every named export of the main module
// as an entrypoint and refuses to start on a non-function export.
export const READ_SQL = 'SELECT value FROM counters WHERE id = ?';
// One statement, so concurrent increments can't lose a count
export const INCREMENT_SQL =
  'INSERT INTO counters (id, value, updated_at) VALUES (?, 1, ?) ON CONFLICT(id) DO UPDATE SET value = value + 1, updated_at = excluded.updated_at RETURNING value';
