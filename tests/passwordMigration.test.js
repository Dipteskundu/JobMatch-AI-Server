import assert from "node:assert/strict";
import test from "node:test";

test("retries migration after a database operation fails", async () => {
  const { migrateDemoPasswords } = await import(
    "../services/passwordMigration.js?retry-test"
  );
  let queries = 0;
  const db = {
    collection(name) {
      assert.equal(name, "users");
      return {
        async findOne() {
          queries += 1;
          if (queries === 1) throw new Error("temporary database failure");
          return null;
        },
      };
    },
  };

  await assert.rejects(
    migrateDemoPasswords(db),
    /temporary database failure/,
  );
  await migrateDemoPasswords(db);
  assert.equal(queries, 4);

  await migrateDemoPasswords(db);
  assert.equal(queries, 4);
});

test("shares the in-flight migration across concurrent requests", async () => {
  const { migrateDemoPasswords } = await import(
    "../services/passwordMigration.js?concurrency-test"
  );
  let queries = 0;
  let releaseFirstQuery;
  const firstQuery = new Promise((resolve) => {
    releaseFirstQuery = resolve;
  });
  const db = {
    collection(name) {
      assert.equal(name, "users");
      return {
        async findOne() {
          queries += 1;
          if (queries === 1) await firstQuery;
          return null;
        },
      };
    },
  };

  const first = migrateDemoPasswords(db);
  const second = migrateDemoPasswords(db);
  assert.strictEqual(first, second);
  releaseFirstQuery();

  await Promise.all([first, second]);
  assert.equal(queries, 3);
});
