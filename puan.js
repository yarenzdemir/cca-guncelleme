// Test seti 2 puanlama: kelime hata oranı, terim doğruluğu, sayı doğruluğu. Sayılar yazıyla da rakamla da aynı kabul edilir.
import { digits } from './agree.js';
const dist = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return p[b.length]; };
const N = 'sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz|bin'; const RUN = new RegExp(`^(?:${N}|\\d+)$`);
/** Sözcük listesi: ardışık sayı sözcükleri tek rakam dizisine çevrilir */
export function sozler(s) {
  let x = s.toLocaleLowerCase('tr').replace(/[âîû]/g, (c) => ({ â: 'a', î: 'i', û: 'u' })[c]).replace(/wi-?fi/g, 'wi fi').replace(/(\d)[.,](?=\d)/g, '$1 nokta ').replace(/['’`]/g, '').replace(/[^a-z0-9çğıöşüqwx ]/g, ' ').replace(/(\d)([a-zçğıöşü])/g, '$1 $2').replace(/([a-zçğıöşü])(\d)/g, '$1 $2');
  const w = x.split(/\s+/).filter(Boolean).map((k) => k.replace(/^(\p{L}{2,}?[ıiuü])yo$/u, '$1yor')), out = []; let run = []; const end = () => { if (!run.length) return; if (run.length === 1 && run[0] === 'bir') out.push('bir'); else out.push(...digits(run.join(' ')).match(/\d+/g) || []); run = []; };
  for (let i = 0; i < w.length; i++) { if (RUN.test(w[i])) run.push(w[i]); else if (w[i] === 'nokta' && run.length && RUN.test(w[i + 1] || '')) { end(); } else { end(); out.push(w[i]); } } end(); return out;
}
const duz = (s) => sozler(s).join(' ');
export function puanla(liste, sonuc) { // sonuc: {dosya: metin}
  const G = {}; const add = (k, o) => { const g = (G[k] ||= { e: 0, n: 0, t: 0, tn: 0, s: 0, sn: 0, c: 0 }); for (const x in o) g[x] += o[x]; };
  for (const l of liste) { if (!(l.dosya in sonuc)) continue; const a = sozler(l.ref), b = sozler(sonuc[l.dosya]), h = ' ' + b.join(' ') + ' '; const hi = h.replaceAll('ı', 'i'); const o = { e: dist(a, b), n: a.length, tn: l.terim.length, t: l.terim.filter((t) => hi.includes(' ' + duz(t).replaceAll('ı', 'i'))).length, sn: l.sayi.length, s: l.sayi.filter((x) => new RegExp(`(^| )${x}( |$)`).test(h) || (x.length > 2 && digits(sonuc[l.dosya]).includes(x))).length, c: 1 }; add('hepsi', o); add('kos:' + l.kos, o); add('kat:' + l.kat, o); }
  return Object.fromEntries(Object.entries(G).map(([k, g]) => [k, { wer: +((100 * g.e) / g.n).toFixed(1), terim: g.tn ? +((100 * g.t) / g.tn).toFixed(1) : null, sayi: g.sn ? +((100 * g.s) / g.sn).toFixed(1) : null, kayit: g.c }]));
}
