# wao-env

環境変数を CLI で追加し、TypeScript から補完付きで参照するツールです。Node.js 18 以上が必要です。

## 使い方

npm 公開後は、プロジェクト内でパッケージをインストールして使えます。

```sh
bun add -d wao-env
npx wao init
npx wao add 'AUTH_EMAIL=abc123@example.com'
npx wao list
```

値をシェル履歴に残したくない場合は `npx wao add -s VAR_NAME` を使います。次の行で入力した値は1文字ずつ `*` で表示されます。Enter で確定、Ctrl+C で中止します。選択したファイルには通常の `add` と同様に値が平文で保存されます。

インストールせずに使う場合は、パッケージ名を指定します。

```sh
npx wao-env init
npx wao-env add 'AUTH_EMAIL=abc123@example.com'
npx wao-env list
```

インストール前の `npx wao` は別の npm パッケージを取得します。このツールはまだ npm に公開されていません。

初期化時にエクスポート名（既定は `env`）を選びます。`types/env.ts` を生成します。Zod が見つからない場合も初期化は完了し、警告を表示します。自動インストールは行いません。生成したコードを使う前に、利用先のプロジェクトで `pnpm add zod`、`bun add zod` などを実行してください。

```ts
import { env } from './types/env';

console.log(env.AUTH_EMAIL); // 名前が補完されます
```

追加したキーは `z.string().min(1)` で検証します。アプリで `types/env.ts` を読み込む前に環境変数を設定してください。未設定または空文字の場合は `schema.parse(process.env)` がエラーを投げます。

`add` は `.env` 系ファイルが複数ある場合、追加先を番号で複数選択します。ファイルがない場合は `.env` を作ります。同じ変数が選択先に存在するときは上書きしません。値は JSON 文字列として保存します。シェルで展開されないよう、引数全体を引用してください。`list` は登録したキーについて、いずれかの `.env` 系ファイルまたは現在のプロセスに空でない値があれば `****** (exist)` と表示します。ファイルを読み込む処理自体は利用するアプリ側で設定してください。

`types/env.ts` の `wao` マーカーは残してください。`add` はマーカー内に項目を追加します。`init` と `add` は環境変数ファイルが Git に追跡されていないか、または ignore 対象かを確認し、問題や確認できない場合に警告します。`.gitignore` は自動変更しません。追跡済みファイルは `.gitignore` に追加しても追跡が続くため、追跡を解除してください。`.env.example` も実際の値を追加する場合は確認対象です。

Bash では次をシェル設定ファイルに追加するとコマンド名が補完されます。

```sh
eval "$(wao completion)"
```

## npm 公開

パッケージ名は `wao-env`、インストール後のコマンド名は `wao` です。公開前にパッケージ名の利用可能性を確認し、`bun run test` と `npm pack --dry-run` で内容を確認します。その後、npm にログインして `npm publish` を実行します。

## 開発

```sh
bun install
bun run typecheck
bun run test
bun run build
```

CLI の TypeScript ソースは `src/`、公開する JavaScript は `dist/` にあります。
