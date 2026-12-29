import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { database } from '../server/ledger.mjs'
import { inspect,audit } from '../server/audit.mjs'

if(!existsSync(database)) {
  console.log('尚无账本，请先启动本机服务。')
  process.exit(0)
}
const db=new DatabaseSync(database,{readOnly:true})
const [command,id]=process.argv.slice(2)
db.exec('BEGIN')
const fields='SELECT game,status,started,ended FROM games'
const games=id?db.prepare(fields+' WHERE game=?').all(id):
  db.prepare(fields+' ORDER BY started DESC'+(command==='check'?'':' LIMIT 20')).all()
if(id && !games.length) throw Error('未找到该局')
if(!command) console.table(games.map(g=>({...g,started:new Date(g.started).toISOString(),
  ended:g.ended && new Date(g.ended).toISOString()})))
else if(command==='show' || command==='check') {
  for(const g of games) {
    const rows=inspect(db,g.game)
    if(command==='show') console.log(JSON.stringify({game:g,rows},null,2))
    try {console.log(g.game,g.status,'已核对结算场数',audit(rows,g.status))}
    catch {console.error(g.game,'账目不一致');process.exitCode=1}
  }
} else throw Error('npm run ledger -- [show|check] [game]')
db.close()
