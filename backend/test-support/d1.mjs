import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync} from 'node:fs';

// D1-shaped statements backed by real SQLite, including transactional batches.
export function openTestD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const directory = new URL('../migrations/', import.meta.url);
  for (const migration of readdirSync(directory).filter(file => file.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(migration, directory), 'utf8'));
  }

  return {
    sqlite,
    close: () => sqlite.close(),
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind(...values) {
          return {
            async first() { return statement.get(...values) ?? null; },
            async all() { return {results: statement.all(...values), success: true}; },
            execute() {
              const before = sqlite.prepare('SELECT total_changes() AS count').get().count;
              let results = [];
              if (statement.columns().length) results = statement.all(...values);
              else statement.run(...values);
              // D1's metadata counts changes made by triggers and cascades.
              const changes = sqlite.prepare('SELECT total_changes() AS count').get().count - before;
              return {results, meta: {changes}, success: true};
            }
          };
        }
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(statement => statement.execute());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
}
