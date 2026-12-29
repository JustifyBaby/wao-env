import { spawnSync } from 'node:child_process';

/** Report whether Git will track environment files without changing the user's rules. */
export function checkGitignore(cwd: string, files: string[]): void {
  const git = (...args: string[]) => spawnSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
  const repository = git('rev-parse', '--is-inside-work-tree');
  if (repository.error || repository.status !== 0 || repository.stdout.trim() !== 'true') {
    console.warn('wao: Could not check Git ignore rules (Git is unavailable or this is not a Git working tree). Review your .gitignore before committing environment files.');
    return;
  }

  for (const file of [...new Set(files)]) {
    const tracked = git('ls-files', '--error-unmatch', '--', file);
    if (tracked.status === 0) {
      console.warn(`wao: ${file} is already tracked by Git. Adding it to .gitignore will not stop tracking it.`);
      continue;
    }
    if (tracked.error || tracked.status !== 1) {
      console.warn(`wao: Could not check whether Git tracks ${file}. Review it before committing.`);
      continue;
    }
    const ignored = git('check-ignore', '--quiet', '--no-index', '--', file);
    if (ignored.error || (ignored.status !== 0 && ignored.status !== 1)) {
      console.warn(`wao: Could not check Git ignore rules for ${file}. Review it before committing.`);
    } else if (ignored.status === 1) {
      console.warn(`wao: ${file} is not ignored by Git. Add it to .gitignore if it contains secrets.`);
    }
  }
}
