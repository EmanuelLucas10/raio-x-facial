// Servidor local do app (só aceita conexões deste computador).
import http from 'node:http'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist'), port = +process.env.PORT || 5180;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const url = 'http://localhost:' + port;
function abrir() { // janela própria no Chrome; sem Chrome, usa o navegador padrão
  if (!process.argv.includes('--abrir')) return;
  const chrome = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].map(d => d && path.join(d, 'Google/Chrome/Application/chrome.exe')).find(p => p && fs.existsSync(p));
  const p = chrome ? spawn(chrome, ['--app=' + url, '--start-maximized'], { detached: true, stdio: 'ignore' }) : spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }); p.on('error', () => console.log('Abra ' + url + ' no navegador.')); p.unref();
}
http.createServer((q, r) => {
  let f; try { f = path.normalize(path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname))); } catch { r.writeHead(400).end(); return; }
  if (f !== root && !f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  if (f.endsWith(path.sep) || f === root) f = path.join(root, 'index.html');
  fs.stat(f, (e, s) => { if (e || !s.isFile()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Content-Length': s.size, 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
}).on('error', e => { console.log(e.code === 'EADDRINUSE' ? 'O app já está aberto em http://localhost:' + port : e.message); if (e.code === 'EADDRINUSE') abrir(); }).listen(port, 'localhost', () => { console.log('Raio-X Facial em http://localhost:' + port + '\nDeixe esta janela aberta enquanto usa o app.'); abrir(); });
