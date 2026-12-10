import fs from 'node:fs';
import test from 'node:test';

/** Route one real atomic rename to an existing directory to provoke an OS write failure. */
export function blockConfigRename(path: string): () => void {
  const target = path + '.blocked-for-test';
  fs.mkdirSync(target);
  const rename = fs.renameSync;
  const mock = test.mock.method(fs, 'renameSync', (from: fs.PathLike, to: fs.PathLike) => {
    rename(from, to === path ? target : to);
  });
  return () => { mock.mock.restore(); fs.rmdirSync(target); };
}
