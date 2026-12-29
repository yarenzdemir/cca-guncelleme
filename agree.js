// Belirsizlik denetimi: aynı ses iki ayrı modelle çözülür. Sayılar veya metin belirgin biçimde ayrışıyorsa satır "teyit edin" diye işaretlenir.
// Hiçbir şey tahmin edilip değiştirilmez; yalnızca işaret konur.
const N = { sifir: 0, bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90, yuz: 100, bin: 1000 };
const F = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }; const fold = (s) => String(s).toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => F[c]);
const W = new RegExp(`^(?:${Object.keys(N).sort((a, b) => b.length - a.length).join('|')}){2,}$`), W1 = new RegExp(Object.keys(N).sort((a, b) => b.length - a.length).join('|'), 'g'); // "yüzdört" gibi bitişik sayılar
/** Metindeki sayıların rakam dizisi: "yüz dört" ve "104" aynı sonucu verir */
export function digits(s) {
  let out = '', acc = 0, cur = 0, open = false; const end = () => { if (open) out += String(acc + cur); acc = cur = 0; open = false; };
  for (const w of (fold(s).match(/\d+|[a-z]+/g) || []).flatMap((x) => (W.test(x) ? x.match(W1) : [x]))) { if (/^\d/.test(w)) { end(); out += String(+w); continue; } const v = N[w]; if (v === undefined || (w === 'bir' && !open)) { if (w === 'bir') { cur = 1; open = true; continue; } end(); continue; } if (v === 100) cur = (cur || 1) * 100; else if (v === 1000) { acc += (cur || 1) * 1000; cur = 0; } else if (v < 10 && cur % 10 !== 0) { end(); cur = v; } else if (v >= 10 && cur % 100 !== 0) { end(); cur = v; } else cur += v; open = true; }
  end(); return out;
}
const grams = (s) => { const x = fold(s).replace(/[^a-z0-9]/g, ''), m = new Map(); for (let i = 0; i < x.length - 1; i++) { const g = x.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
export function similarity(a, b) { const A = grams(a), B = grams(b); let n = 0, t = 0; for (const [g, c] of A) { n += Math.min(c, B.get(g) || 0); t += c; } for (const c of B.values()) t += c; return t ? (2 * n) / t : 1; }
export function doubts(finalText, streamText) {
  if (!streamText || !finalText || finalText === streamText) return []; const out = []; if (/\d/.test(finalText)) { const a = digits(finalText).replace(/^1$/, ''), b = digits(streamText); if (a && a !== b && !b.includes(a)) out.push('number'); }
  if (similarity(finalText, streamText) < 0.38) out.push('text'); return out;
}
// Whisper'ın sessizlikte veya gürültüde ürettiği, kimsenin söylemediği bilinen kalıplar (eğitim verisindeki video altyazıları)
const KALIP = [/^altyaz[ıi](\s.{0,24})?$/u, /^(çok )?(teşekkür\p{L}*( ederi[mz])? )?(bizi |beni )?izledi[ğg]iniz i[çc]in( çok)?( teşekkür\p{L}*( ederi[mz])?)?$/u, /^(videoyu |kanala |kanalıma )?(beğenmeyi|abone olmayı).{0,60}unutmayın$/u, /^(abone ol\p{L}*|bir sonraki videoda görüşmek üzere|sesli betimleme.{0,40}|thanks for watching|thank you for watching|subtitles by.{0,40})$/u];
/** Yalnızca eksiltir: canlı metnin desteklemediği kalıp cümleyi ve takılıp yinelenen sözcük dizilerini ayıklar. Metne hiçbir zaman sözcük eklemez. */
export function temizle(text, akis = '', sn = 0) {
  let t = String(text || '').trim(); if (!t) return ''; const d = t.toLocaleLowerCase('tr').replace(/[.,!?…:;"“”\-]+/g, ' ').replace(/\s+/g, ' ').trim(); if (KALIP.some((k) => k.test(d)) && similarity(d, akis) < 0.5) return '';
  const w = t.split(/\s+/), k = w.map((x) => fold(x).replace(/[^a-z0-9]/g, '')); for (let n = 1; n <= 8; n++) for (let i = 0; i + n * 4 <= w.length; i++) { let c = 1; while (i + n * (c + 1) <= w.length && k.slice(i, i + n).every((x, j) => x === k[i + n * c + j])) c++; if (c < 4 || k.slice(i, i + n).every((x) => /^\d*$/.test(x) || x in N)) continue; const parca = k.slice(i, i + n).join(''), a = fold(akis).replace(/[^a-z0-9]/g, ''); if (a.split(parca).length - 1 >= c - 1) continue; w.splice(i + n, n * (c - 1)); k.splice(i + n, n * (c - 1)); } // rakam yinelemesine dokunulmaz: "sıfır sıfır sıfır sıfır" gerçek bir numara olabilir
  // Cümlenin tamamı arka arkaya yinelenmişse tek kopya kalır: canlı metin yinelemeyi göstermiyorsa veya ses bu kadar sözü taşıyamayacak kadar kısaysa (insan konuşması saniyede 20 harfi geçmez)
  const duz = (x) => fold(x).replace(/[^a-z0-9]/g, ''), hizli = sn > 0 && w.join(' ').length / sn > 21; for (let n = 2; n * 2 <= w.length; n++) { if (!k.every((x, i) => x === k[i % n] || (i === k.length - 1 && i >= n && k[i % n].startsWith(x))) || k.slice(0, n).every((x) => /^\d*$/.test(x) || x in N)) continue; if ((n >= 3 && duz(akis).split(k.slice(0, n).join('')).length - 1 < 2) || hizli) w.splice(n); break; }
  return w.join(' ');
}
