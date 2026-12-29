# description

環境変数を追加するライブラリ

# Behavior

```
$ npx wao init
Export name? (default "env")
>
-> Warn if Zod is unavailable. Never install dependencies automatically.
-> insert schema and template to `types/env.ts`

$ npx wao add AUTH_EMAIL="abc123@example.com"

-> # if .env.* is not 1 file.
`
Which files do you select? (Not only one)
- .env
- .env.local
- .env.example
`
-> Append to .env.* which you select
and insert schema to `types/env.ts` using z.string().min(1) and validate with schema.parse(process.env)

npx wao list
AUTH_EMAIL=****** (exist) # 値があるときは*6つでマスク `(exist)`は緑、ない時はAUTH_EMAIL= (not exist)で`(not exist)は赤`
```
