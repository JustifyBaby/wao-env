import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
const cli = resolve('dist/cli.js');
function run(cwd, ...args) { return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' }); }
function interactive(cwd, args, answers) {
  return new Promise((resolveResult, reject) => {
    const child = spawn(process.execPath, [cli, ...args], { cwd });
    let out = '', err = '', index = 0;
    const prompts = args[0] === 'init' ? ['> ', '[y|N] '] : ['> '];
    child.stdout.on('data', data => {
      out += data;
      if (index < answers.length && out.includes(prompts[index])) {
        out = '';
        child.stdin.write(`${answers[index++]}\n`);
      }
    });
    child.stderr.on('data', data => { err += data; });
    child.on('error', reject);
    child.on('close', code => resolveResult({ code, out, err }));
  });
}
test('initialize, add, list, and prevent overwrites', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'wao-test-'));
  try {
    const init = await interactive(cwd, ['init'], ['settings', 'n']);
    assert.equal(init.code, 0, init.err);
    const firstAdd = run(cwd, 'add', 'AUTH_EMAIL=abc123@example.com');
    assert.equal(firstAdd.status, 0, firstAdd.stderr);
    assert.match(readFileSync(join(cwd, 'types/env.ts'), 'utf8'), /export const settings[\s\S]*AUTH_EMAIL: process.env.AUTH_EMAIL/);
    assert.match(readFileSync(join(cwd, '.env'), 'utf8'), /AUTH_EMAIL="abc123@example.com"/);
    const listing = run(cwd, 'list');
    assert.match(listing.stdout, /AUTH_EMAIL=\*{6} \(exist\)/);
    assert.doesNotMatch(listing.stdout, /abc123/);
    assert.notEqual(run(cwd, 'add', 'AUTH_EMAIL=other').status, 0);
    assert.notEqual(run(cwd, 'init').status, 0);
    writeFileSync(join(cwd, '.env.example'), '');
    const added = await interactive(cwd, ['add', 'EMPTY='], ['1,2']);
    assert.equal(added.code, 0, added.err);
    assert.match(run(cwd, 'list').stdout, /EMPTY= \(not exist\)/);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('checks ignored, unignored, and already tracked environment files', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'wao-git-test-'));
  const git = (...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  try {
    assert.equal(git('init', '-q').status, 0);
    writeFileSync(join(cwd, '.gitignore'), '.env\n.env.tracked\n');
    writeFileSync(join(cwd, '.env.tracked'), '');
    assert.equal(git('add', '-f', '.env.tracked').status, 0);
    const init = await interactive(cwd, ['init'], ['env', 'n']);
    assert.equal(init.code, 0, init.err);
    assert.match(init.err, /\.env\.tracked is already tracked/);
    assert.doesNotMatch(init.err, /wao: \.env is not ignored/);

    writeFileSync(join(cwd, '.env.example'), '');
    const added = await interactive(cwd, ['add', 'KEY=example_sensitive_value_123'], ['1']);
    assert.equal(added.code, 0, added.err);
    assert.match(added.err, /\.env\.example is not ignored/);
    assert.doesNotMatch(added.err, /example_sensitive_value_123/);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('warns when Git cannot be checked', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'wao-no-git-test-'));
  try {
    const init = await interactive(cwd, ['init'], ['env', 'n']);
    assert.equal(init.code, 0, init.err);
    assert.match(init.err, /Could not check Git ignore rules/);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
