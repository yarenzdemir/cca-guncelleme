import fs from 'node:fs'; import {puanla} from './puan.js';
const r=JSON.parse(fs.readFileSync(process.argv[2])),L=[...JSON.parse(fs.readFileSync('t/liste.json')),...JSON.parse(fs.readFileSync('fleurs.json'))];
const D=puanla(L.filter(x=>x.kos!=='fleurs'),r.metin),F=puanla(L.filter(x=>x.kos==='fleurs'),r.metin);
console.log('PUAN',r.ad,'destek',JSON.stringify(D.hepsi),'telefon',D['kos:telefon'].wer,'gurultu',D['kos:gurultu'].wer,'fleurs',F.hepsi.wer);
