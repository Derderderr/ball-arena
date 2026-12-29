import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'
import { matchVersion } from '../src/match/battle.ts'

export const database=fileURLToPath(new URL('../.ball-arena/ledger.sqlite',import.meta.url))
const day=86400000

// One local server owns the file. Open only after acquiring the listening port.
export class Ledger {
  constructor(path,clock=Date.now) {
    this.path=path
    this.clock=clock
  }
  start() {
    if(this.path!==':memory:') mkdirSync(dirname(this.path),{recursive:true,mode:0o700})
    const db=this.db=new DatabaseSync(this.path)
    // The CLI holds a consistent read snapshot while matches keep committing.
    const mode=db.prepare('PRAGMA journal_mode=WAL').get().journal_mode
    if(this.path!==':memory:' && mode!=='wal') throw Error('Ledger requires SQLite WAL')
    db.exec(`
      PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS games(
        game TEXT PRIMARY KEY, started INTEGER, ended INTEGER, status TEXT,
        seed INTEGER, botSeed INTEGER, versions TEXT);
      CREATE TABLE IF NOT EXISTS entries(
        game TEXT REFERENCES games ON DELETE CASCADE, round INTEGER, phase TEXT,
        seat INTEGER, data TEXT, PRIMARY KEY(game,round,phase,seat));
      CREATE INDEX IF NOT EXISTS expiry ON games(ended);
    `)
    this.insert=db.prepare('INSERT INTO entries VALUES(?,?,?,?,?)')
    this.lookup=db.prepare('SELECT data FROM entries WHERE game=? AND round=? AND phase=? ORDER BY seat')
    this.transaction(()=>{
      db.prepare("UPDATE games SET status='interrupted',ended=? WHERE ended IS NULL").run(this.clock())
      this.prune()
    })
  }
  prune() {
    this.db.prepare('DELETE FROM games WHERE ended<=?').run(this.clock()-30*day)
    this.nextCleanup=this.clock()+day
  }
  transaction(fn) {
    try {
      this.db.exec('BEGIN IMMEDIATE')
      fn()
      this.db.exec('COMMIT')
    } catch(error) {
      this.broken=true
      if(this.db.isTransaction) this.db.exec('ROLLBACK')
      throw error
    }
  }
  writer(game,seed,botSeed) {
    return (round,phase,seats)=>this.transaction(()=>{
      const rows=seats.map(s=>JSON.stringify(s))
      if(rows.length!==8 || seats.some((s,i)=>s.id!==i)) throw Error('Incomplete seats')
      const prior=this.lookup.all(game,round,phase)
      if(prior.length) {
        if(prior.length!==8 || prior.some((r,i)=>r.data!==rows[i])) throw Error('Conflicting ledger entry')
        return
      }
      if(round===1 && phase==='public') {
        this.db.prepare("INSERT INTO games VALUES(?,?,NULL,'active',?,?,?)")
          .run(game,this.clock(),seed,botSeed,JSON.stringify(matchVersion))
      }
      rows.forEach((row,i)=>this.insert.run(game,round,phase,i,row))
      if(phase==='final' || phase==='failed') {
        const status=phase==='failed'?'failed':round===8?'complete':'early'
        this.db.prepare('UPDATE games SET ended=?,status=? WHERE game=?').run(this.clock(),status,game)
      }
    })
  }
  cleanDue() {
    if(this.clock()>=this.nextCleanup) this.transaction(()=>this.prune())
  }
}
