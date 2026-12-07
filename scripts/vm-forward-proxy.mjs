// VM-ONLY helper: local forward proxy for Chromium inside this sandbox VM.
//
// Why it exists: Chromium in this VM cannot tunnel through the egress proxy
// directly (ERR_TUNNEL_CONNECTION_FAILED), while curl/Node can. This tiny
// proxy listens on 127.0.0.1:18080, forwards CONNECT/HTTP to the egress
// proxy at 198.19.0.1:3128, and lets Chromium reach the internet.
// It stores and sends NO credentials (the egress proxy accepts
// unauthenticated CONNECT from this VM).
//
// Usage (this VM only):
//   node scripts/vm-forward-proxy.mjs &
//   PLAYWRIGHT_PROXY=http://127.0.0.1:18080 npx playwright test
//
// On a normal PC (including Muhammad's) do NOT run this and do NOT set
// PLAYWRIGHT_PROXY — the suite talks to the live site directly.
// Tiny local forward proxy for Chromium in this VM: forwards CONNECT/HTTP to
// the egress proxy (which accepts unauthenticated CONNECT from this VM).
// Listens on 127.0.0.1:18080. No credentials stored or sent.
import net from 'node:net';
const UPSTREAM_HOST = '198.19.0.1', UPSTREAM_PORT = 3128;
const server = net.createServer((client) => {
  let head = Buffer.alloc(0);
  const onData = (chunk) => {
    head = Buffer.concat([head, chunk]);
    const end = head.indexOf('\r\n\r\n');
    if (end === -1) return;
    client.off('data', onData);
    const lines = head.toString('utf8', 0, end).split('\r\n');
    const [method, target] = lines[0].split(' ');
    const rest = lines.slice(1).join('\r\n');
    const up = net.connect(UPSTREAM_PORT, UPSTREAM_HOST, () => {
      if (method === 'CONNECT') {
        up.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\nProxy-Connection: Keep-Alive\r\n\r\n`);
      } else {
        up.write(`${method} ${target} HTTP/1.1\r\n${rest}\r\n\r\n`);
        const extra = head.subarray(end + 4);
        if (extra.length) up.write(extra);
      }
    });
    if (method === 'CONNECT') {
      let resp = Buffer.alloc(0);
      const onUpData = (d) => {
        resp = Buffer.concat([resp, d]);
        const idx = resp.indexOf('\r\n\r\n');
        if (idx === -1) return;
        up.off('data', onUpData);
        const status = resp.toString('utf8', 0, resp.indexOf('\r\n'));
        if (!status.includes(' 200')) { client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); up.destroy(); return; }
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (resp.length > idx + 4) client.write(resp.subarray(idx + 4));
        up.pipe(client); client.pipe(up);
      };
      up.on('data', onUpData);
    } else {
      up.pipe(client); client.pipe(up);
    }
    up.on('error', () => client.destroy());
    client.on('error', () => up.destroy());
  };
  client.on('data', onData);
  client.on('error', () => {});
});
server.listen(18080, '127.0.0.1', () => console.log('fwd proxy on 127.0.0.1:18080'));
