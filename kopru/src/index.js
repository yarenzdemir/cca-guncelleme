// CCA köprüsü: CCA Sunucu ile CCA Asistan'ı işletme koduyla buluşturur. İçerik iki uçta şifrelidir; köprü yalnızca kapalı paketleri taşır, hiçbir şey kaydetmez.
import { DurableObject } from 'cloudflare:workers';
const EN_COK = 300, IP_BASINA = 40, PAKET = 256 << 10, b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export default {
  async fetch(req, env) {
    const m = /^\/(s|k)\/(\d{6})$/.exec(new URL(req.url).pathname); if (!m) return new Response('CCA köprüsü', { status: new URL(req.url).pathname === '/' ? 200 : 404 }); if (req.headers.get('upgrade') !== 'websocket') return new Response('', { status: 426 });
    const h = new Headers(req.headers); h.set('x-tur', m[1]); h.set('x-kod', m[2]); h.set('x-ip', req.headers.get('cf-connecting-ip') || ''); return env.OFIS.get(env.OFIS.idFromName(m[2])).fetch(new Request(req, { headers: h }));
  },
};
export class Ofis extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'P')); }
  sunucu() { return this.ctx.getWebSockets('s').find((w) => w.deserializeAttachment()?.hazir); }
  async fetch(req) {
    const [dis, ic] = Object.values(new WebSocketPair()), tur = req.headers.get('x-tur'), kod = req.headers.get('x-kod'), ip = req.headers.get('x-ip'), don = () => new Response(null, { status: 101, webSocket: dis });
    if (tur === 's') { const nonce = crypto.randomUUID(); this.ctx.acceptWebSocket(ic, ['s']); ic.serializeAttachment({ tur, kod, nonce }); ic.send(JSON.stringify({ t: 'soru', nonce })); return don(); }
    const red = (k, s) => { ic.accept(); ic.close(k, s); return don(); }, s = this.sunucu(), sahip = await this.ctx.storage.get('sahip'); if (!s) return red(sahip ? 4404 : 4405, sahip ? 'KAPALI' : 'YOK');
    const L = this.ctx.getWebSockets('k'); if (L.length >= EN_COK || L.filter((w) => w.deserializeAttachment()?.ip === ip).length >= IP_BASINA) return red(4429, 'COK');
    const id = crypto.getRandomValues(new Uint32Array(1))[0]; this.ctx.acceptWebSocket(ic, ['k', 'k' + id]); ic.serializeAttachment({ tur, id, ip }); s.send(JSON.stringify({ t: 'ac', id, ip })); ic.send(JSON.stringify({ t: 'var', pk: sahip })); return don();
  }
  async webSocketMessage(w, m) {
    const a = w.deserializeAttachment() || {};
    if (a.tur === 'k') { if (typeof m === 'string' || m.byteLength > PAKET) return w.close(4400, 'PAKET'); const s = this.sunucu(); if (!s) return w.close(4404, 'KAPALI'); const o = new Uint8Array(4 + m.byteLength); new DataView(o.buffer).setUint32(0, a.id); o.set(new Uint8Array(m), 4); return s.send(o); }
    if (typeof m !== 'string') { if (!a.hazir || m.byteLength > PAKET + 4) return; const id = new DataView(m).getUint32(0); return this.ctx.getWebSockets('k' + id)[0]?.send(m.slice(4)); }
    let j; try { j = JSON.parse(m); } catch { return; }
    if (j.t === 'kapat' && a.hazir) return this.ctx.getWebSockets('k' + j.id)[0]?.close(4000, 'SUNUCU');
    if (j.t !== 'kimlik' || a.hazir || !a.nonce) return; let dogru = false; try { const k = await crypto.subtle.importKey('raw', b64(j.pk), 'Ed25519', false, ['verify']); dogru = await crypto.subtle.verify('Ed25519', k, b64(j.imza), new TextEncoder().encode(`cca-kopru|${a.kod}|${a.nonce}`)); } catch {}
    if (!dogru) return w.close(4401, 'IMZA'); const sahip = await this.ctx.storage.get('sahip'); if (sahip && sahip !== j.pk) return w.close(4409, 'DOLU'); if (!sahip) await this.ctx.storage.put('sahip', j.pk); // kodu ilk alan sunucu dışında kimse o kodla sunucu olamaz
    for (const x of this.ctx.getWebSockets('s')) if (x !== w) x.close(4001, 'YENI'); for (const x of this.ctx.getWebSockets('k')) x.close(4000, 'SUNUCU'); w.serializeAttachment({ ...a, nonce: null, hazir: true }); w.send(JSON.stringify({ t: 'hazir' }));
  }
  webSocketClose(w) { const a = w.deserializeAttachment() || {}; if (a.tur === 'k') { try { this.sunucu()?.send(JSON.stringify({ t: 'kapat', id: a.id })); } catch {} } else if (a.hazir) for (const x of this.ctx.getWebSockets('k')) try { x.close(4404, 'KAPALI'); } catch {} try { w.close(1000); } catch {} }
  webSocketError(w) { this.webSocketClose(w); }
}
