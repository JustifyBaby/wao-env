#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { spawnSync } from 'node:child_process';

import { getKeys, parseValue, render, type Mode } from './env.js';
import { checkGitignore } from './gitignore.js';

type Config = { name: string; mode: Mode };

const cwd = process.cwd();
const configPath = join(cwd, '.wao.json');
const target = join(cwd, 'types', 'env.ts');
const help = `Usage: wao <command>\n\nCommands:\n  init                 Set up types/env.ts\n  add KEY=VALUE        Add an environment variable\n  list                 Show variables without revealing their values\n  completion           Print Bash completion setup\n  help                 Show this help\n`;
function askInterface() { return createInterface({ input: stdin, output: stdout }); }
function getConfig(): Config {
  if (!existsSync(configPath)) throw new Error('Run "wao init" first.');
  return JSON.parse(readFileSync(configPath, 'utf8'));
}
function files() { return readdirSync(cwd).filter(f => /^\.env(?:\..+)?$/.test(f) && !f.endsWith('.d.ts')).sort(); }
async function init() {
  if (existsSync(configPath) || existsSync(target)) throw new Error('.wao.json or types/env.ts already exists; initialization would overwrite it.');
  const rl = askInterface();
  let name: string, mode: Mode = 'plain';
  try {
    name = (await rl.question('What is the name which value as env variable? (default "env")\n> ')).trim() || 'env';
    if (!/^[A-Za-z_$][\w$]*$/.test(name) || new Set(['default','class','const','let','var','function','export','import','new','return','delete','await','yield','enum','interface','package','private','protected','public','static','implements','extends','super','this','throw','try','catch','finally','if','else','for','while','do','switch','case','break','continue','in','instanceof','typeof','void','with','debugger','null','true','false']).has(name)) throw new Error('The name must be a valid TypeScript variable name.');
    if (/^y(?:es)?$/i.test((await rl.question('Would you like to use @t3-oss/env-*? [y|N] ')).trim())) {
      const choice = (await rl.question('Which module do you select? [nextjs/core] ')).trim().toLowerCase();
      if (!['nextjs', 'core'].includes(choice)) throw new Error('Choose nextjs or core.');
      mode = choice as Mode;
    }
  } finally { rl.close(); }
  if (mode !== 'plain') {
    const result = spawnSync('npm', ['install', `@t3-oss/env-${mode}`, 'zod'], { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
    if (result.error || result.status !== 0) throw new Error('Dependency installation failed; initialization was not completed.');
  }
  mkdirSync(join(cwd, 'types'), { recursive: true });
  writeFileSync(target, render(name, mode, []), { flag: 'wx' });
  writeFileSync(configPath, JSON.stringify({ name, mode }, null, 2) + '\n', { flag: 'wx' });
  checkGitignore(cwd, [...files(), '.env']);
  console.log('Created .wao.json and types/env.ts.');
}
async function add(arg?: string) {
  const config = getConfig();
  const match = arg?.match(/^([A-Za-z_][A-Za-z0-9_]*)=([\s\S]*)$/);
  if (!match || match[1] === '__proto__') throw new Error('Usage: wao add KEY=VALUE (KEY must be a valid environment variable name).');
  const key = match[1]!;
  const value = match[2]!;
  const source = readFileSync(target, 'utf8');
  const keys = getKeys(source);
  if (keys.includes(key)) throw new Error(`${key} is already registered.`);
  let selected: string[] = files();
  if (!selected.length) selected = ['.env'];
  else if (selected.length > 1) {
    console.log('Which files do you select? Enter numbers separated by commas:');
    selected.forEach((file, i) => console.log(`  ${i + 1}. ${file}`));
    const rl = askInterface();
    let answer;
    try { answer = await rl.question('> '); } finally { rl.close(); }
    const numbers = answer.split(',').map(s => s.trim());
    if (!numbers.length || numbers.some(n => !/^\d+$/.test(n) || +n < 1 || +n > selected.length)) throw new Error('Select at least one valid file number.');
    selected = [...new Set(numbers.map(n => selected[+n - 1]!))];
  }
  let updatedSource = source.replace('  // wao:end', `  ${key}: ${config.mode === 'plain' ? `process.env.${key}` : 'z.string()'},\n  // wao:end`);
  if (config.mode === 'nextjs') {
    if (!updatedSource.includes('    // wao:runtime-end')) throw new Error('Could not find wao runtime markers in types/env.ts.');
    updatedSource = updatedSource.replace('    // wao:runtime-end', `    ${key}: process.env.${key},\n    // wao:runtime-end`);
  }
  const updates = selected.map(file => {
    const path = join(cwd, file);
    const old = existsSync(path) ? readFileSync(path, 'utf8') : '';
    if (new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`, 'm').test(old)) throw new Error(`${key} already exists in ${file}; no files were changed.`);
    return { path, text: old + (old && !old.endsWith('\n') ? '\n' : '') + `${key}=${JSON.stringify(value)}\n` };
  });
  checkGitignore(cwd, selected);
  for (const update of updates) writeFileSync(update.path, update.text);
  writeFileSync(target, updatedSource);
  console.log(`Added ${key} to ${selected.join(', ')} and types/env.ts.`);
}
function list() {
  getConfig();
  const keys = getKeys(readFileSync(target, 'utf8'));
  const values: Record<string, boolean> = {};
  for (const file of files()) {
    for (const line of readFileSync(join(cwd, file), 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (match && parseValue(match[2]!)) values[match[1]!] = true;
    }
  }
  const color = (code: number, s: string) => stdout.isTTY && !process.env.NO_COLOR ? `\x1b[${code}m${s}\x1b[0m` : s;
  for (const key of keys) {
    const present = Boolean(values[key] || process.env[key]);
    console.log(`${key}=${present ? '******' : ''} ${color(present ? 32 : 31, present ? '(exist)' : '(not exist)')}`);
  }
}
async function main() {
  const [command = 'help', ...args] = process.argv.slice(2);
  if (command === 'init' && !args.length) await init();
  else if (command === 'add' && args.length === 1) await add(args[0]);
  else if (command === 'list' && !args.length) list();
  else if (command === 'completion' && !args.length) console.log(`_wao_completion() {\n  if [ "\${COMP_CWORD}" -eq 1 ]; then\n    COMPREPLY=( $(compgen -W "init add list completion help --help --version" -- "\${COMP_WORDS[COMP_CWORD]}") )\n  fi\n}\ncomplete -F _wao_completion wao`);
  else if (['help', '--help', '-h'].includes(command) && !args.length) console.log(help);
  else if (['--version', '-v'].includes(command) && !args.length) console.log('0.1.0');
  else throw new Error(`Unknown command or arguments.\n${help}`);
}
main().catch(error => { console.error(`wao: ${(error instanceof Error ? error.message : String(error))}`); process.exitCode = 1; });
