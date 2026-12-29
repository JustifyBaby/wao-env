# description

環境変数を追加するライブラリ

# Behavior

```
$ npx wao init
What is the name which value as env variable? (default "env")
>
Would you like to use @t3-oss/env-\*?
[y|N]

# if you select y
`
Which module do you select?
- nextjs
- core
`
-> install package which user selected.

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
and insert schema to `types/env.ts` as string in default

npx wao list
AUTH_EMAIL=****** (exist) # 値があるときは*6つでマスク `(exist)`は緑、ない時はAUTH_EMAIL= (not exist)で`(not exist)は赤`
```
