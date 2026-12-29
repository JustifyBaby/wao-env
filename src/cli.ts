#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { emitKeypressEvents, type Key } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { spawnSync } from 'node:child_process';

import { getKeys, parseValue, render } from './env.js';
import { checkGitignore } from './gitignore.js';

type Config = { name: string };

const cwd = process.cwd();
const configPath = join(cwd, '.wao.json');
const target = join(cwd, 'types', 'env.ts');
const help = `Usage: wao <command>\n\nCommands:\n  init                 Set up types/env.ts\n  add KEY=VALUE        Add an environment variable\n  add -s KEY           Prompt for a masked value\n  list                 Show variables without revealing their values\n  completion           Print Bash completion setup\n  help                 Show this help\n`;
function askInterface() { return createInterface({ input: stdin, output: stdout }); }
function getConfig(): Config {
  if (!existsSync(configPath)) throw new Error('Run "wao init" first.');
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  if ('mode' in config) throw new Error('Legacy project detected. Migrate types/env.ts to Zod before removing mode from .wao.json.');
  return config;
}
function files() { return readdirSync(cwd).filter(f => /^\.env(?:\..+)?$/.test(f) && !f.endsWith('.d.ts')).sort(); }
async function init() {
  if (existsSync(configPath) || existsSync(target)) throw new Error('.wao.json or types/env.ts already exists; initialization would overwrite it.');
  const rl = askInterface();
  let name: string;
  try {
    name = (await rl.question('Export name? (default "env")\n> ')).trim() || 'env';
    if (!/^[A-Za-z_$][\w$]*$/.test(name) || new Set(['z','schema','process','arguments','eval','default','class','const','let','var','function','export','import','new','return','delete','await','yield','enum','interface','package','private','protected','public','static','implements','extends','super','this','throw','try','catch','finally','if','else','for','while','do','switch','case','break','continue','in','instanceof','typeof','void','with','debugger','null','true','false']).has(name)) throw new Error('The name must be a valid TypeScript variable name.');
  } finally { rl.close(); }
  const result = spawnSync('npm', ['install', 'zod'], { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.error || result.status !== 0) throw new Error('Zod installation failed; initialization was not completed.');
  mkdirSync(join(cwd, 'types'), { recursive: true });
  writeFileSync(target, render(name), { flag: 'wx' });
  writeFileSync(configPath, JSON.stringify({ name }, null, 2) + '\n', { flag: 'wx' });
  checkGitignore(cwd, [...files(), '.env']);
  console.log('Created .wao.json and types/env.ts.');
}
async function askSecret(name: string): Promise<string> {
  const raw = stdin.isRaw;
  const chars: string[] = [];
  emitKeypressEvents(stdin);
  if (stdin.isTTY) stdin.setRawMode(true);
  try {
    return await new Promise<string>((resolve, reject) => {
      function finish(value?: string) {
        stdin.off('keypress', onKey);
        stdin.off('end', cancel);
        stdin.off('error', cancel);
        if (value === undefined) reject(new Error('Input cancelled.'));
        else resolve(value);
      }
      function cancel() { finish(); }
      function onKey(text: string | undefined, key: Key) {
        if (key.name === 'return' || key.name === 'enter') return finish(chars.join(''));
        if (key.ctrl && (key.name === 'c' || key.name === 'd')) return cancel();
        if (key.name === 'backspace') {
          if (chars.pop()) stdout.write('\b \b');
        } else if (text && !key.ctrl && !key.meta && !/[\x00-\x1f\x7f]/.test(text)) {
          chars.push(text);
          stdout.write('*');
        }
      }
      stdin.on('keypress', onKey);
      stdin.once('end', cancel);
      stdin.once('error', cancel);
      stdin.resume();
      stdout.write('Value for ' + name + '\n> ');
    });
  } finally {
    stdin.pause();
    if (stdin.isTTY) stdin.setRawMode(raw);
    stdout.write('\n');
  }
}

async function add(arg: string, secret = false) {
  getConfig();
  const match = secret ? arg.match(/^([A-Za-z_][A-Za-z0-9_]*)$/) : arg.match(/^([A-Za-z_][A-Za-z0-9_]*)=([\s\S]*)$/);
  if (!match || match[1] === '__proto__') throw new Error('Usage: wao add KEY=VALUE or wao add -s KEY (KEY must be a valid environment variable name).');
  const key = match[1]!;
  const source = readFileSync(target, 'utf8');
  const keys = getKeys(source);
  if (keys.includes(key)) throw new Error(`${key} is already registered.`);
  const value = secret ? await askSecret(key) : match[2]!;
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
  const updatedSource = source.replace('  // wao:end', `  ${key}: z.string().min(1),\n  // wao:end`);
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
  else if (command === 'add' && args.length === 1) await add(args[0]!);
  else if (command === 'add' && args.length === 2 && args[0] === '-s') await add(args[1]!, true);
  else if (command === 'list' && !args.length) list();
  else if (command === 'completion' && !args.length) console.log(`_wao_completion() {\n  if [ "\${COMP_CWORD}" -eq 1 ]; then\n    COMPREPLY=( $(compgen -W "init add list completion help --help --version" -- "\${COMP_WORDS[COMP_CWORD]}") )\n  fi\n}\ncomplete -F _wao_completion wao`);
  else if (['help', '--help', '-h'].includes(command) && !args.length) console.log(help);
  else if (['--version', '-v'].includes(command) && !args.length) console.log('0.1.0');
  else throw new Error(`Unknown command or arguments.\n${help}`);
}
main().catch(error => { console.error(`wao: ${(error instanceof Error ? error.message : String(error))}`); process.exitCode = 1; });
