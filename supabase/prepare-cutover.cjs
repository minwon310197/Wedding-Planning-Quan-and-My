// Generate only. Never connects to a database or accepts connection credentials.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
function body(file){
  const sql=fs.readFileSync(path.join(__dirname,'migrations',file),'utf8').trim()
  assert(/^begin;\s/i.test(sql)&&/\scommit;$/i.test(sql))
  const fragment=sql.slice(6,-7)
  assert(!/^\s*(begin|commit|rollback);/im.test(fragment))
  return fragment
}
const combined=[
  "begin;\nset local lock_timeout = '5s';\nset local statement_timeout = '60s';",
  "lock table public.wedding_plans, public.wedding_plan_history in access exclusive mode;",
  ...['wedding_plans','wedding_plan_history'].map(table=>
    "create temporary table before_"+table+" on commit drop as select ctid as row_id from public."+table+";"),
  body('202612190003_access.sql'),body('202612190004_pages.sql'),
  // No rows are copied. Compare transaction-local row identifiers while locks are held.
  ...['wedding_plans','wedding_plan_history'].map(table=>
    "do $guard$ begin if exists ((select row_id from pg_temp.before_"+table+" except select ctid from public."+table+") union all (select ctid from public."+table+" except select row_id from pg_temp.before_"+table+")) then raise exception 'Unexpected row change'; end if; end; $guard$;"),
  "commit;\n"
].join('\n')
const dest=path.join(__dirname,'..','.local-checks')
fs.mkdirSync(dest,{recursive:true})
assert(!fs.lstatSync(dest).isSymbolicLink())
const directory=fs.mkdtempSync(path.join(dest,'cutover-'))
fs.writeFileSync(path.join(directory,'003-004.sql'),combined,{flag:'wx'})
console.log('Prepared only:',directory)
