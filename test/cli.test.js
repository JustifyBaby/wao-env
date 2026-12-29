import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
const cli = resolve('dist/cli.js');
function run(cwd, ...args) { return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' }); }
function interactive(cwd, args, answers) {
  return new Promise((resolveResult, reject) => {
    const child = spawn('node', [cli, ...args], { cwd });
    let out = '', err = '', index = 0;
    child.stdout.on('data', data => {
      out += data;
      if (index < answers.length && out.includes('> ')) {
        out = '';
        child.stdin.write(`${answers[index++]}\n`);
      }
    });
    child.stderr.on('data', data => { err += data; });
    child.on('error', reject);
    child.on('close', code => resolveResult({ code, out, err }));
  });
}
test('initialize, add, list, and prevent overwrites', { timeout: 30000 }, async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'wao-test-'));
  try {
    // Prepare the runtime dependency explicitly for the generated schema test.
    writeFileSync(join(cwd, 'package.json'), '{"private":true,"type":"module"}');
    const setup = spawnSync('npm install zod --ignore-scripts --no-audit --no-fund', { cwd, shell: true, encoding: 'utf8' });
    assert.equal(setup.status, 0, setup.stderr);
    const init = await interactive(cwd, ['init'], ['settings']);
    assert.doesNotMatch(init.err, /Zod was not found/);
    assert.equal(init.code, 0, init.err);
    const masked = await interactive(cwd, ['add', '-s', 'VAR_NAME'], ['abcX\x7f=12']);
    assert.equal(masked.code, 0, masked.err);
    assert.match(masked.out, /\*{4}\x08 \x08\*{3}/);
    assert.doesNotMatch(masked.out + masked.err, /abc/);
    assert.match(readFileSync(join(cwd, '.env'), 'utf8'), /VAR_NAME="abc=12"/);
    assert.match(readFileSync(join(cwd, 'types/env.ts'), 'utf8'), /VAR_NAME: z.string\(\).min\(1\)/);
    assert.notEqual(run(cwd, 'add', '-s', 'BAD=value').status, 0);
    const firstAdd = run(cwd, 'add', 'AUTH_EMAIL=abc123@example.com');
    assert.equal(firstAdd.status, 0, firstAdd.stderr);
    const source = readFileSync(join(cwd, 'types/env.ts'), 'utf8');
    assert.match(source, /AUTH_EMAIL: z\.string\(\)\.min\(1\)/);
    writeFileSync(join(cwd, 'env.mjs'), source);
    const validate = value => {
      const env = { ...process.env };
      env.VAR_NAME = 'sample';
      delete env.AUTH_EMAIL;
      if (value !== undefined) env.AUTH_EMAIL = value;
      return spawnSync('node', ['--input-type=module', '-e',
        "import { settings } from './env.mjs'; console.log(settings.AUTH_EMAIL)"], { cwd, env, encoding: 'utf8' });
    };
    const valid = validate('test@example.com');
    assert.equal(valid.status, 0, valid.stderr);
    assert.equal(valid.stdout.trim(), 'test@example.com');
    for (const value of [undefined, '']) {
      const invalid = validate(value);
      assert.notEqual(invalid.status, 0);
      assert.match(invalid.stderr, /ZodError/);
    }
    assert.match(readFileSync(join(cwd, '.env'), 'utf8'), /AUTH_EMAIL="abc123@example.com"/);
    const listing = run(cwd, 'list');
    assert.match(listing.stdout, /AUTH_EMAIL=\*{6} \(exist\)/);
    assert.doesNotMatch(listing.stdout, /abc123/);
    assert.notEqual(run(cwd, 'add', 'AUTH_EMAIL=other').status, 0);
    assert.notEqual(run(cwd, 'init').status, 0);
    writeFileSync(join(cwd, '.env.example'), '');
    const cancelled = await interactive(cwd, ['add', '-s', 'CANCELLED'], ['secret\x03']);
    assert.notEqual(cancelled.code, 0);
    assert.doesNotMatch(cancelled.out + cancelled.err, /secret/);
    assert.doesNotMatch(readFileSync(join(cwd, 'types/env.ts'), 'utf8'), /CANCELLED/);
    const selected = await interactive(cwd, ['add', '-s', 'TOKEN'], ['sample', '1']);
    assert.equal(selected.code, 0, selected.err);
    assert.match(readFileSync(join(cwd, '.env'), 'utf8'), /TOKEN="sample"/);
    assert.equal(readFileSync(join(cwd, '.env.example'), 'utf8'), '');
    const added = await interactive(cwd, ['add', 'EMPTY='], ['1,2']);
    assert.equal(added.code, 0, added.err);
    assert.match(run(cwd, 'list').stdout, /EMPTY= \(not exist\)/);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('checks ignored, unignored, and already tracked environment files', { timeout: 30000 }, async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'wao-git-test-'));
  const git = (...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  try {
    assert.equal(git('init', '-q').status, 0);
    writeFileSync(join(cwd, '.gitignore'), '.env\n.env.tracked\n');
    writeFileSync(join(cwd, '.env.tracked'), '');
    assert.equal(git('add', '-f', '.env.tracked').status, 0);
    const init = await interactive(cwd, ['init'], ['env']);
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

test('initializes a linked project without installing Zod and warns when Git is unavailable', { timeout: 30000 }, async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'wao-no-git-test-'));
  try {
    const manifest = JSON.stringify({ devDependencies: { 'wao-env': 'link:../wao-env' } });
    writeFileSync(join(cwd, 'package.json'), manifest);
    writeFileSync(join(cwd, 'pnpm-lock.yaml'), 'lockfileVersion: 9');
    const init = await interactive(cwd, ['init'], ['env']);
    assert.equal(init.code, 0, init.err);
    assert.match(init.err, /Could not check Git ignore rules/);
    assert.match(init.err, /Zod was not found/);
    assert.deepEqual(readdirSync(cwd).sort(), ['.wao.json', 'types', 'package.json', 'pnpm-lock.yaml'].sort());
    assert.equal(readFileSync(join(cwd, 'package.json'), 'utf8'), manifest);
    assert.equal(readFileSync(join(cwd, 'pnpm-lock.yaml'), 'utf8'), 'lockfileVersion: 9');
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
