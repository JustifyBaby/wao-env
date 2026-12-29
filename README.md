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

インストールせずに使う場合は、パッケージ名を指定します。

```sh
npx wao-env init
npx wao-env add 'AUTH_EMAIL=abc123@example.com'
npx wao-env list
```

インストール前の `npx wao` は別の npm パッケージを取得します。このツールはまだ npm に公開されていません。

初期化時にエクスポート名（既定は `env`）と、必要に応じて `@t3-oss/env-core` または `@t3-oss/env-nextjs` を選びます。T3 Env を選択すると、そのパッケージと `zod` を npm でインストールします。

```ts
import { env } from './types/env';

console.log(env.AUTH_EMAIL); // 名前が補完されます
```

通常モードでは値の型は `string | undefined` です。T3 Env モードでは `z.string()` で必須の文字列として実行時に検証します。Next.js のスキーマはサーバー用です。ブラウザーに公開する変数には別途 T3 Env の client 設定が必要です。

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
