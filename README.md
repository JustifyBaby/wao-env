# wao-env

環境変数を CLI で追加し、TypeScript から補完付きで参照するツールです。Node.js 18 以上が必要です。

## 使い方

プロジェクト内で実行します。

```sh
npx wao-env init
npx wao-env add 'AUTH_EMAIL=abc123@example.com'
npx wao-env list
```

または `npm install -D wao-env` の後、`npx wao init` を使えます。初期化時にエクスポート名（既定は `env`）と、必要に応じて `@t3-oss/env-core` または `@t3-oss/env-nextjs` を選びます。T3 Env を選択すると、そのパッケージと `zod` を npm でインストールします。

```ts
import { env } from './types/env';

console.log(env.AUTH_EMAIL); // 名前が補完されます
```

通常モードでは値の型は `string | undefined` です。T3 Env モードでは `z.string()` で必須の文字列として実行時に検証します。Next.js のスキーマはサーバー用です。ブラウザーに公開する変数には別途 T3 Env の client 設定が必要です。

`add` は `.env` 系ファイルが複数ある場合、追加先を番号で複数選択します。ファイルがない場合は `.env` を作ります。同じ変数が選択先に存在するときは上書きしません。値は JSON 文字列として保存します。シェルで展開されないよう、引数全体を引用してください。`list` は登録したキーについて、いずれかの `.env` 系ファイルまたは現在のプロセスに空でない値があれば `****** (exist)` と表示します。ファイルを読み込む処理自体は利用するアプリ側で設定してください。

`types/env.ts` の `wao` マーカーは残してください。`add` はマーカー内に項目を追加します。秘密情報を含む `.env` ファイルを Git にコミットしないようにしてください。

Bash では次をシェル設定ファイルに追加するとコマンド名が補完されます。

```sh
eval "$(wao completion)"
```

## npm 公開

`package.json` の名前 `wao-env` が npm で利用できるか確認し、必要に応じて変更してください。`bin` によりインストール後のコマンド名は `wao` になります。公開前に `bun test`（先に `bun run build`）または `bun run test` と `npm pack --dry-run` で内容を確認し、npm にログインして `npm publish` を実行します。`npx wao` は別の npm パッケージ `wao` を取得するため、このパッケージをインストールせずに使う場合は `npx wao-env` を指定します。

## 開発

```sh
bun install
bun run typecheck
bun run test
bun run build
```

CLI の TypeScript ソースは `src/`、公開する JavaScript は `dist/` にあります。
