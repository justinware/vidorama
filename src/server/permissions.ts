import { constants } from 'node:fs';
import { access, stat } from 'node:fs/promises';

// Why Vidorama can't write (or delete) somewhere, put in terms of the Docker setup that fixes it.
// The usual causes are a volume mounted `:ro`, which nothing in the container can write through,
// or the container running as a different numeric user than the folder's owner (it knows no user
// names, only ids: without `--user` it runs as the image's `bun` user, uid 1000).

export const isErrorCode = (error: unknown, ...codes: string[]) =>
  error instanceof Error && 'code' in error && codes.includes(String(error.code));

// The user the server runs as, e.g. "1000:1000", or null where there are no POSIX ids.
export const processUser = (): string | null => {
  const uid = process.getuid?.();
  return uid === undefined ? null : `${uid}:${process.getgid?.()}`;
};

const ownerOf = async (path: string): Promise<string | null> => {
  try {
    const info = await stat(path);
    return `${info.uid}:${info.gid}`;
  } catch {
    return null;
  }
};

// A sentence on why writing in `dir` failed with `error`, or null if it wasn't a permissions error.
// `env` names the setting for the folder, e.g. MEDIA_DIR.
export const describeWriteProblem = async (
  error: unknown,
  dir: string,
  env: string
): Promise<string | null> => {
  if (isErrorCode(error, 'EROFS')) {
    return `The ${env} folder is mounted read-only: remove :ro from its Docker volume.`;
  }
  if (isErrorCode(error, 'EACCES', 'EPERM')) {
    const user = processUser();
    const owner = await ownerOf(dir);
    // Same uid: the right user, but the folder's own permissions don't let even its owner write.
    if (user && owner && user.split(':')[0] === owner.split(':')[0]) {
      return `${dir} isn't writable, even by its owner (${owner}): give the owner write permission on it.`;
    }
    const ownedBy = owner ? `, owned by ${owner}` : '';
    return (
      `Vidorama runs as ${user ?? 'this user'}, which may not write in ${dir}${ownedBy}. ` +
      `In Docker, run it with --user set to the owner's uid:gid.`
    );
  }
  return null;
};

// Null if the server can create and delete files in `dir`, otherwise why not.
export const checkWritable = async (dir: string, env: string): Promise<string | null> => {
  try {
    await access(dir, constants.W_OK | constants.X_OK);
    return null;
  } catch (error) {
    if (isErrorCode(error, 'ENOENT')) {
      return 'Folder not found';
    }
    return (await describeWriteProblem(error, dir, env)) ?? String(error);
  }
};
