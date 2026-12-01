// Frozen Engine Frame-Exact Capture CLI
// Usage: node engine/tools/capture.mjs <episode-dir> <mode: check|cues|sheet|frames|video> [args...]
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [epArg, mode, ...rest] = process.argv.slice(2);
if (!epArg || !mode) {
  console.error('usage: node engine/tools/capture.mjs <episode-dir> <check|cues|sheet|frames|video> [args]');
  process.exit(1);
}
const EP_ROOT = path.resolve(epArg);
const FPS = +(process.env.FPS || 30);
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const CHROME = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => p && fs.existsSync(p));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.otf': 'font/otf', '.ttf': 'font/ttf',
  '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg',
};

function serve() {
  return new Promise((res) => {
    const srv = http.createServer((req, r) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const isEp = u.startsWith('/ep/');
      const base = isEp ? EP_ROOT : ENGINE_ROOT;
      const rel = isEp ? u.slice(4) : (u === '/' ? 'index.html' : u.slice(1));
      const f = path.resolve(base, rel);
      if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.writeHead(404); r.end(); return;
      }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(r);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

async function openPage(port) {
  if (!CHROME) throw new Error('Chrome not found');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-eng-'));
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    '--window-size=1080,1920', '--disable-background-timer-throttling', 'about:blank',
  ], { stdio: 'ignore' });
  let dbg;
  for (let i = 0; i < 200 && !dbg; i++) {
    try { dbg = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); }
    catch { await sleep(100); }
  }
  if (!dbg) throw new Error('Chrome did not start');
  const r = await fetch(`http://127.0.0.1:${dbg}/json/new?${encodeURIComponent(`http://127.0.0.1:${port}/index.html?ep=/ep/`)}`, { method: 'PUT' });
  const target = await r.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map(), logs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push('ERROR ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const x = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception?.description || x.exceptionDetails.text);
    return x.result.value;
  };
  await send('Runtime.enable');
  for (let i = 0; ; i++) {
    const st = await ev('window.OP ? (OP.bootError ? "ERR:" + OP.bootError : OP.ready) : false').catch(() => false);
    if (st === true) break;
    if (typeof st === 'string') throw new Error('boot failed: ' + st + '\n' + logs.join('\n'));
    if (i > 600) throw new Error('boot timeout\n' + logs.join('\n'));
    await sleep(100);
  }
  const close = () => { try { ws.close(); } catch {} chrome.kill('SIGKILL'); setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} }, 300); };
  return { ev, logs, close };
}

const jpg = (d) => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64');
const FRAME = (t, q, label) => `(() => { const d = OP.frame(${t}, ${q}); ${label ? `const cv = document.getElementById('cv'), c = cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); const txt = ${typeof label === 'string' ? JSON.stringify(label) : `'${(+t).toFixed(2)}s'`}; c.fillStyle = '#000'; c.fillRect(0, 0, Math.max(260, txt.length * 34 + 30), 84); c.fillStyle = '#E6C86E'; c.font = '800 50px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(txt, 14, 62); return cv.toDataURL('image/jpeg', ${q});` : 'return d;'} })()`;

const srv = await serve(), port = srv.address().port;
const P = await openPage(port);
try {
  const dur = await P.ev('OP.duration()');
  if (mode === 'check') {
    console.log(`duration ${dur.toFixed(2)} s`);
    for (const s of await P.ev('OP.shots()')) console.log(`${s.id.padEnd(5)} ${s.at.toFixed(2).padStart(6)} -> ${s.end.toFixed(2).padStart(6)} (${(s.end - s.at).toFixed(2)}s) ${s.note}`);
    let bad = 0;
    for (let t = 0; t < dur; t += 0.25) {
      try { await P.ev(`OP.draw(${t})`); } catch (e) { bad++; console.log(`ERROR at ${t.toFixed(2)}: ${e.message}`); }
    }
    if (P.logs.length) console.log(P.logs.join('\n'));
    console.log(bad || P.logs.length ? 'CHECK FAILED' : 'CHECK OK');
    if (bad || P.logs.length) process.exitCode = 1;
  } else if (mode === 'cues') {
    const cues = await P.ev('OP.cues()');
    fs.mkdirSync(path.join(EP_ROOT, 'data'), { recursive: true });
    fs.writeFileSync(path.join(EP_ROOT, 'data/cues.json'), JSON.stringify({ duration: dur, cues }, null, 1));
    console.log(`data/cues.json: ${cues.length} cues, ${dur.toFixed(2)} s`);
  } else if (mode === 'sheet') {
    const out = path.resolve(EP_ROOT, rest[0] || 'review/all.jpg'), step = +(rest[1] || 1.0), cols = +(rest[2] || 6);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-sh-'));
    let n = 0;
    for (let t = step / 2; t < dur; t += step) fs.writeFileSync(path.join(tmp, `f${String(n++).padStart(4, '0')}.jpg`), jpg(await P.ev(FRAME(t, 0.85, true))));
    const rows = Math.ceil(n / cols);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(tmp, 'f%04d.jpg'), '-vf', `scale=270:480,tile=${cols}x${rows}:padding=6:color=#050608`, '-frames:v', '1', '-q:v', '2', out]);
    fs.rmSync(tmp, { recursive: true, force: true });
    if (r.status) throw new Error('ffmpeg: ' + r.stderr);
    console.log(`${out} (${n} frames, every ${step}s)`);
  } else if (mode === 'keyframes') {
    const kfDir = path.join(EP_ROOT, 'review', 'keyframes');
    const outSheet = path.resolve(EP_ROOT, rest[0] || 'review/keyframes.jpg');
    const cols = +(rest[1] || 6);
    fs.mkdirSync(kfDir, { recursive: true });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-kf-'));
    const shots = await P.ev('OP.shots()');
    let n = 0;
    for (const s of shots) {
      const mid = (s.at + s.end) / 2;
      const buf = jpg(await P.ev(FRAME(mid, 0.88, `${s.id} ${mid.toFixed(1)}s`)));
      fs.writeFileSync(path.join(kfDir, `${s.id}.jpg`), buf);
      fs.writeFileSync(path.join(tmp, `f${String(n++).padStart(4, '0')}.jpg`), buf);
    }
    const rows = Math.ceil(n / cols);
    const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(tmp, 'f%04d.jpg'), '-vf', `scale=270:480,tile=${cols}x${rows}:padding=6:color=#050608`, '-frames:v', '1', '-q:v', '2', outSheet]);
    fs.rmSync(tmp, { recursive: true, force: true });
    if (r.status) throw new Error('ffmpeg: ' + r.stderr);
    console.log(`${outSheet} (${n} shot keyframes -> review/keyframes/)`);
  } else if (mode === 'video') {
    const out = path.resolve(EP_ROOT, rest[0] || 'renders/video.mp4');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const mix = path.join(EP_ROOT, 'data/mix.wav'), hasMix = fs.existsSync(mix), n = Math.round(dur * FPS);
    const ff = spawn(FFMPEG, [
      '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
      ...(hasMix ? ['-i', mix] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']),
      '-map', '0:v', '-map', '1:a', '-threads', '2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      const b = jpg(await P.ev(FRAME(i / FPS, 0.93)));
      if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % 120 === 0) process.stdout.write(`\r${i}/${n} frames (${FPS}fps)`);
    }
    ff.stdin.end();
    await new Promise((r) => ff.on('close', r));
    console.log(`\r${out} (${n} frames @ ${FPS}fps, ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }
} finally { P.close(); srv.close(); }
