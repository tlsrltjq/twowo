// 이 Mac의 시뮬레이터에서 앱을 눌러 본다. 가짜 서버, 지어낸 기록, 개발 서버, 시뮬레이터를 한 번에 켠다.
//   npm run demo                     iPhone 17e 한 대
//   npm run demo -- --two            두 사람의 휴대폰 (iPhone 17e 와 iPhone 16)
//   npm run demo -- --on "iPhone Air" 다른 시뮬레이터
// Ctrl+C 로 서버를 모두 끈다. 다시 켜면 기록을 비우고 새로 채운다. 운영 Firebase 에는 붙지 않는다.
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';

const APP = 'com.shingiseop.twowo';
const args = process.argv.slice(2);
const named = args.includes('--on') ? args[args.indexOf('--on') + 1] : 'iPhone 17e';
const names = args.includes('--two') ? [named, 'iPhone 16'] : [named];

const { emulators } = JSON.parse(readFileSync(new URL('../firebase.emulator.json', import.meta.url), 'utf8'));
const servers = [emulators.auth.port, emulators.firestore.port, emulators.storage.port];
const METRO = 8081;

const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const wait = ms => new Promise(done => setTimeout(done, ms));
const listening = port => new Promise(done => {
  const s = connect(port, '127.0.0.1', () => { s.destroy(); done(true); }).on('error', () => done(false));
});
async function until(ready, what, seconds) {
  for (let i = 0; i < seconds * 2; i++) { if (await ready()) return; await wait(500); }
  throw new Error(`${what}이(가) ${seconds}초 안에 켜지지 않았습니다.`);
}

const started = [];
function start(script, extra, stdio) {
  const child = spawn('npm', ['run', script, ...extra], { stdio, detached: true });
  started.push(child);
  child.on('exit', () => { if (!stopping) stop(1, `${script} 이(가) 꺼졌습니다.`); });
  return child;
}
let stopping = false;
function stop(code, message) {
  if (stopping) return;
  stopping = true;
  if (message) console.error(`\n${message}`);
  // 에뮬레이터는 자식 프로세스(Java)를 거느리므로 묶음째로 끈다
  for (const { pid } of started) try { process.kill(-pid, 'SIGINT'); } catch { /* 이미 꺼졌다 */ }
  setTimeout(() => process.exit(code), 1500);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

/** 시뮬레이터 창을 띄운다. Xcode 27 부터는 Simulator 앱 대신 Device Hub 가 보여 준다. */
function showWindow(udid) {
  for (const target of [['-a', 'Simulator'], [`devices://device/open?id=${udid}`]]) {
    try { execFileSync('open', target, { stdio: 'ignore' }); return; } catch { /* 이 Xcode 에는 없다 */ }
  }
  console.log('시뮬레이터 창을 띄우지 못했습니다. Xcode 의 Device Hub(예전 Xcode 는 Simulator)를 직접 열어 주세요.');
}

/** 꺼진 시뮬레이터에 앱이 있는지는 simctl 이 알려 주지 않아 파일로 본다. */
function hasApp({ dataPath }) {
  const apps = join(dataPath, 'Containers/Bundle/Application');
  try { return readdirSync(apps).some(id => readFileSync(join(apps, id, '.com.apple.mobile_container_manager.metadata.plist'), 'latin1').includes(APP)); }
  catch { return false; }
}

function findDevices() {
  const all = Object.values(JSON.parse(simctl('list', 'devices', 'available', '-j')).devices).flat();
  return names.map(name => {
    const same = all.filter(d => d.name === name);
    if (!same.length) throw new Error(`"${name}" 시뮬레이터가 없습니다. --on 으로 다른 이름을 주세요.`);
    // iOS 판마다 같은 이름이 하나씩 있을 수 있다. 앱이 깔린 것을, 그중에서도 켜져 있는 것을 고른다.
    const ready = same.filter(hasApp);
    const pool = ready.length > 0 ? ready : same;
    return pool.find(d => d.state === 'Booted') ?? pool[0];
  });
}

try {
  if (await listening(METRO)) throw new Error(`${METRO} 포트를 다른 개발 서버가 쓰고 있습니다. 그것을 끄고 다시 실행해 주세요.`);
  const devices = findDevices();
  for (const d of devices) {
    if (d.state !== 'Booted') simctl('boot', d.udid);
    simctl('bootstatus', d.udid);
    try { simctl('get_app_container', d.udid, APP); }
    catch { throw new Error(`${d.name} 에 앱이 없습니다. 먼저 한 번 빌드해 주세요: npx expo run:ios --device ${d.udid} --no-bundler`); }
  }

  if ((await Promise.all(servers.map(listening))).every(Boolean)) console.log('켜져 있는 가짜 서버를 그대로 씁니다.');
  else {
    console.log('가짜 서버를 켭니다.');
    start('emulator', [], 'ignore');
    await until(async () => (await Promise.all(servers.map(listening))).every(Boolean), '가짜 서버', 60);
  }
  const seeded = execFileSync('npm', ['run', '--silent', 'emulator:seed'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

  start('start:emulator', ['--', '--localhost', '--port', String(METRO)], ['ignore', 'inherit', 'inherit']);
  await until(() => listening(METRO), '개발 서버', 60);
  for (const d of devices) {
    showWindow(d.udid);
    try { simctl('terminate', d.udid, APP); } catch { /* 떠 있지 않았다 */ }
    simctl('launch', d.udid, APP, '-quietLogs', 'yes'); // 개발 빌드의 경고 띠가 첫 화면의 버튼을 덮지 않게 한다(app/_layout.tsx)
  }
  console.log(`\n앱을 켰습니다. 처음 켤 때는 화면이 나올 때까지 1분쯤 걸립니다.\n${seeded}
끝낼 때는 여기서 Ctrl+C 를 누릅니다.\n`);
} catch (e) { stop(1, e.message); }
