const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const counts = {1:47,2:72,3:43,4:42,5:29,6:47,7:30,8:28,9:34,10:42,11:55,12:20,13:34,14:27,15:20,16:24,17:28,18:78};
const daily = ['2.47','6.5','2.48','2.50','2.71'];
let failures=[];let all=[];

function fail(s){ failures.push(s); }
function normNFC(s){ return typeof s==='string' ? s.normalize('NFC') : s; }

let chapters;
try{chapters=JSON.parse(fs.readFileSync(path.join(root,'data','chapters.json'),'utf8'));}catch(e){fail('chapters.json unreadable: '+e.message);chapters=[];}
if(chapters.length!==18)fail('chapters.json: expected 18 chapters, got '+chapters.length);

for(let c=1;c<=18;c++){
  const file=path.join(root,'data','shlokas','ch'+String(c).padStart(2,'0')+'.json');
  let rows;
  try{rows=JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){fail(file+' unreadable: '+e.message);continue;}
  if(rows.length!==counts[c])fail('ch'+c+': expected '+counts[c]+' records, got '+rows.length);
  const ch=chapters.find(x=>x.number===c);
  if(!ch)fail('ch'+c+': missing chapter metadata');
  else{
    if(ch.verse_count!==counts[c])fail('ch'+c+': metadata verse_count mismatch');
    for(const k of ['number','sanskrit','iast','english','telugu','verse_count','description']){
      if(ch[k]===undefined||ch[k]===''||ch[k]==null)fail('ch'+c+': chapter missing '+k);
    }
  }
  const seen=new Set();
  rows.forEach((r,i)=>{
    all.push(r);
    const id=c+'.'+(i+1);
    if(r.id!==id)fail('ch'+c+' row '+i+': id expected '+id+', got '+r.id);
    if(seen.has(r.id))fail('duplicate id '+r.id);seen.add(r.id);
    if(r.chapter_number!==c)fail(r.id+': chapter_number mismatch');
    if(r.verse_number!==i+1)fail(r.id+': verse_number mismatch');
    for(const k of ['sanskrit','transliteration_IAST','telugu_meaning','english_meaning','english_translation','life_lesson','source_reference']){
      if(typeof r[k]!=='string'||r[k].trim()==='')fail(r.id+': empty '+k);
    }
    for(const k of ['id','sanskrit','transliteration_IAST','telugu_meaning','english_meaning','english_translation','life_lesson','source_reference']){
      if(typeof r[k]==='string' && r[k]!==normNFC(r[k]))fail(r.id+': '+k+' not NFC-normalized');
    }
    if(typeof r.sanskrit==='string' && !/[\u0900-\u097F]/.test(r.sanskrit))fail(r.id+': Sanskrit field lacks Devanagari');
    if(typeof r.telugu_meaning==='string' && !/[\u0C00-\u0C7F]/.test(r.telugu_meaning))fail(r.id+': Telugu field lacks Telugu script');
  });
}

if(all.length!==700)fail('total: expected 700 records, got '+all.length);
const ids=new Set(all.map(r=>r.id));
if(ids.size!==700)fail('total: duplicate ids across chapters ('+ids.size+' unique)');
for(const id of daily){if(!ids.has(id))fail('Daily Wisdom ref missing: '+id);}

const lessonValues=all.map(r=>r.life_lesson);
if(new Set(lessonValues).size!==700)fail('life_lesson: duplicate lesson text count '+new Set(lessonValues).size);

console.log('Phase 2 validation: '+all.length+' records, '+chapters.length+' chapters');
if(failures.length){console.error('VALIDATION FAILED ('+failures.length+')');failures.slice(0,100).forEach(f=>console.error('- '+f));process.exit(1);}console.log('VALIDATION PASSED');
