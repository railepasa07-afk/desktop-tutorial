// Yerel SQLite sürümünde D1'in kullanılan küçük arayüzünü uygular.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
export function openDb(filename=':memory:'){
  const db=new DatabaseSync(filename)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;')
  const dir=new URL('../drizzle/',import.meta.url)
  const version=db.prepare('PRAGMA user_version').get().user_version
  const files=readdirSync(dir).filter(f=>f.endsWith('.sql')).sort()
  files.slice(version).forEach((file,i)=>{
    db.exec('BEGIN IMMEDIATE;'+readFileSync(new URL(file,dir),'utf8')+
      '; PRAGMA user_version='+(version+i+1)+'; COMMIT;')
  })
  return {
    prepare(sql){
      const stmt=db.prepare(sql)
      function bound(...args){
        return {
          bind:bound,
          first:()=>stmt.get(...args)??null,
          all:()=>({results:stmt.all(...args)}),
          run:()=>({meta:stmt.run(...args)})
        }
      }
      return bound()
    },
    batch(statements){
      db.exec('BEGIN IMMEDIATE')
      try{
        const rows=statements.map(x=>x.all())
        db.exec('COMMIT')
        return rows
      }catch(e){db.exec('ROLLBACK');throw e}
    },
    close:()=>db.close()
  }
}
