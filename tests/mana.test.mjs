import test,{afterEach} from 'node:test'
import assert from 'node:assert/strict'
import { defaults,unitControls,applySettings } from '../src/debug/balance.ts'
import { cells } from '../src/simulation/hex.ts'
import { begin } from '../src/simulation/model.ts'
import { openSample } from './packed.mjs'
import { step } from '../src/simulation/battle.ts'
import { settingsFile,readFile } from '../src/debug/files.ts'

afterEach(()=>applySettings(defaults))
function edit(c,key,n) {
  unitControls(c).find(f=>f.label===key).set(n)
}
test('Six releases • exact full mana, normal recovery, no rounding drift on repeat',()=>{
  const s=structuredClone(defaults)
  const a=s.units.archer
  a.health=10000
  edit(a,'manaMax',90)
  edit(a,'manaAttack',15)
  applySettings(s)
  const b=begin({seed:7,roster:[104,108].map((id,i)=>({role:'archer',side:i?'right':'left',x:cells[id].x,y:cells[id].y}))})
  const values=[],steps=[]
  for(let i=0;i<700 && values.length<14;i++) {
    step(b)
    for(const e of b.events) if(e.source===1 && ['attack','power_arrow'].includes(e.kind)) {
      steps.push(b.step)
      values.push(b.units[0].mana)
    }
  }
  const cycle=[15,30,45,60,75,90,0]
  assert.deepEqual(values,[...cycle,...cycle])
  assert.deepEqual(steps.slice(0,7),[15,63,111,159,207,255,289])
})

test('Integer mana • initial, time and attack gains stack, cap without overflow',()=>{
  const s=structuredClone(defaults)
  const a=s.units.archer
  edit(a,'manaInitial',50)
  edit(a,'manaSecond',17)
  edit(a,'manaMax',100)
  assert.equal(a.mana.perAttack,30)
  applySettings(s)
  const b=begin({seed:7,roster:[104,108].map((id,i)=>({role:'archer',side:i?'right':'left',x:cells[id].x,y:cells[id].y}))})
  const u=b.units[0]
  assert.equal(u.mana,50)
  for(let i=1;i<=63;i++) {
    step(b)
    assert.equal(u.mana,Math.min(100,50+Math.floor(17*i/60)+(i<15?0:i<63?30:60)))
  }
  assert.equal(u.manaCarry,0)
  while(b.step<97) step(b)
  assert.ok(b.events.some(e=>e.source===1 && e.kind==='power_arrow'))
  assert.equal(u.mana,0)
  for(let i=0;i<3;i++) step(b)
  assert.equal(u.mana,0)
  step(b)
  assert.equal(u.mana,1)
})

test('JSON • independent integer mana fields, no passive mana, reject invalid drafts',()=>{
  const s=structuredClone(defaults)
  const a=s.units.mage
  edit(a,'manaMax',80)
  edit(a,'manaInitial',35)
  edit(a,'manaAttack',2)
  edit(a,'manaSecond',0)
  const file=settingsFile(s,'characters')
  assert.ok(!Object.hasOwn(file.characters.assassin,'manaMax'))
  const current=readFile(JSON.stringify(file),defaults)
  assert.deepEqual(current.units.mage.mana,a.mana)
  for(const [key,n] of [['manaMax',0],['manaInitial',81],['manaAttack',16.67],['manaSecond',-1]]) {
    const bad=structuredClone(file)
    bad.characters.mage[key]=n
    assert.throws(()=>readFile(JSON.stringify(bad),defaults))
  }
})
test('Packed card • changing cap leaves attack gain alone; whole points only',async()=>{
  const {get}=await openSample('dist/ball-arena.html')
  const open=()=>{
    get('tune').onclick()
    get('unitTabs').children[Object.keys(defaults.units).indexOf('archer')+1].onclick()
  }
  open()
  const set=(field,n)=>{
    const input=get('edit-'+field)
    input.valueAsNumber=n
    input.oninput()
  }
  assert.equal(get('edit-manaMax').value,'90')
  assert.equal(get('edit-manaAttack').value,'30')
  set('manaAttack',16.67)
  assert.ok(get('applyTune').disabled)
  set('manaAttack',30)
  set('manaInitial',91)
  assert.ok(get('applyTune').disabled)
  set('manaMax',120)
  assert.equal(get('applyTune').disabled,false)
  assert.match(get('facts').children[0].textContent,/4 attacks/)
  get('applyTune').onclick()
  open()
  assert.equal(get('edit-manaAttack').value,'30')
  assert.equal(get('edit-manaInitial').value,'91')
  assert.equal(get('edit-manaMax').value,'120')
})
