// 로컬 에뮬레이터(firebase.emulator.json)에 가짜 계정 둘과 지어낸 기록을 넣는다. 운영 Firebase 에는 붙지 않는다.
//   npm run emulator            에뮬레이터 켜기
//   npm run emulator:seed       지금 있는 데이터를 비우고 다시 채우기
//   npm run emulator:seed -- --photos <폴더>   그린 그림 대신 폴더의 JPG 사용(폴더의 사진은 저장소에 넣지 않는다)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setLogLevel, Timestamp, writeBatch } from 'firebase/firestore';

const PROJECT = 'demo-coupleapp';
const { emulators } = JSON.parse(readFileSync(new URL('../firebase.emulator.json', import.meta.url), 'utf8'));
const AUTH = `http://127.0.0.1:${emulators.auth.port}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`;

// 에뮬레이터에서만 쓰는 계정. 운영에는 없고 만들지 않는다.
const A = { uid: 'seed-haneul', email: 'haneul@example.com', password: 'twowolocal', name: '하늘' };
const B = { uid: 'seed-bada',   email: 'bada@example.com',   password: 'twowolocal', name: '바다' };
const COUPLE = 'seed-couple';

// ─── 날짜 (하루는 한국 시각 기준) ─────────────────────────────────────────────
const DAY = 86_400_000;
const KST = 9 * 3_600_000;
const kstDate = (offset = 0) => new Date(Date.now() + KST + offset * DAY).toISOString().slice(0, 10);
/** 앱이 종일 일정을 저장하는 방식: 고른 날의 UTC 0시 */
const allDay = (offset) => Timestamp.fromDate(new Date(`${kstDate(offset)}T00:00:00Z`));
/** 한국 시각으로 offset 일의 HH:mm */
const at = (offset, time) => Timestamp.fromDate(new Date(`${kstDate(offset)}T${time}:00+09:00`));
const pick = (list, i) => list[i % list.length];
/** 한 해 전 오늘까지의 날수 */
const lastYear = (() => {
  const today = kstDate();
  return Math.round((Date.parse(`${Number(today.slice(0, 4)) - 1}${today.slice(4)}`) - Date.parse(today)) / DAY);
})();

// ─── 사진 ────────────────────────────────────────────────────────────────────
const dir = mkdtempSync(join(tmpdir(), 'twowo-seed-'));

/** 하늘과 언덕을 그린 BMP. 실제 사진을 저장소에 두지 않으려고 그때그때 만든다. */
function drawBmp(path, index) {
  const [w, h] = index % 3 === 1 ? [600, 800] : [800, 600];
  const [top, bottom, hill] = pick([
    [[90, 150, 220], [250, 214, 180], [60, 110, 90]],
    [[250, 160, 120], [255, 225, 170], [120, 80, 100]],
    [[60, 80, 140], [190, 150, 200], [40, 50, 80]],
    [[130, 200, 210], [240, 245, 225], [90, 150, 100]],
  ], index);
  const pixels = Buffer.alloc(w * h * 3);
  const sun = { x: w * (0.25 + 0.15 * (index % 4)), y: h * 0.32, r: h * 0.09 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ridge = h * (0.68 + 0.08 * Math.sin(x / (60 + 10 * (index % 5)) + index));
    const isSun = (x - sun.x) ** 2 + (y - sun.y) ** 2 < sun.r ** 2;
    const color = y > ridge ? hill : isSun ? [255, 244, 214] : top.map((c, i) => c + (bottom[i] - c) * (y / h));
    const o = ((h - 1 - y) * w + x) * 3; // BMP 는 아래 줄부터, 색은 파랑·초록·빨강 순
    pixels[o] = color[2]; pixels[o + 1] = color[1]; pixels[o + 2] = color[0];
  }
  const header = Buffer.alloc(54);
  header.write('BM'); header.writeUInt32LE(54 + pixels.length, 2); header.writeUInt32LE(54, 10);
  header.writeUInt32LE(40, 14); header.writeInt32LE(w, 18); header.writeInt32LE(h, 22);
  header.writeUInt16LE(1, 26); header.writeUInt16LE(24, 28);
  writeFileSync(path, Buffer.concat([header, pixels]));
}

function loadSources() {
  const at = process.argv.indexOf('--photos');
  if (at > 0) {
    const folder = process.argv[at + 1];
    return readdirSync(folder).filter(f => /\.jpe?g$/i.test(f)).map(f => join(folder, f));
  }
  return Array.from({ length: 6 }, (_, i) => { const p = join(dir, `draw-${i}.bmp`); drawBmp(p, i); return p; });
}

/** 긴 변을 side 로 줄여 JPEG 로 저장하고 크기를 돌려준다. */
function shrink({ source, side, out }) {
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '60', '-Z', String(side), source, '--out', out], { stdio: 'pipe' });
  const size = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', out]).toString();
  return [/pixelWidth: (\d+)/, /pixelHeight: (\d+)/].map(r => Number(r.exec(size)[1]));
}

/** Windows 에는 sips 가 없어 PowerShell 의 그림 도구를 쓴다. 켜는 데 오래 걸려 모두 한 번에 맡긴다. */
function shrinkOnWindows(jobs) {
  const list = join(dir, 'jobs.json');
  writeFileSync(list, JSON.stringify(jobs));
  const sizes = execFileSync('powershell.exe', ['-NoProfile', '-Command', `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Drawing
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
    $quality = New-Object System.Drawing.Imaging.EncoderParameters 1
    $quality.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality, [long]60)
    foreach ($job in (Get-Content -Raw -Encoding UTF8 $env:JOBS | ConvertFrom-Json)) {
      $source = [System.Drawing.Image]::FromFile($job.source)
      $scale = $job.side / [Math]::Max($source.Width, $source.Height)
      $out = New-Object System.Drawing.Bitmap ([int]($source.Width * $scale)), ([int]($source.Height * $scale))
      $canvas = [System.Drawing.Graphics]::FromImage($out)
      $canvas.InterpolationMode = 'HighQualityBicubic'
      $canvas.DrawImage($source, 0, 0, $out.Width, $out.Height)
      $out.Save($job.out, $codec, $quality)
      "$($out.Width) $($out.Height)"
      $canvas.Dispose(); $out.Dispose(); $source.Dispose()
    }`], { env: { ...process.env, JOBS: list } }).toString();
  return sizes.trim().split(/\r?\n/).map(line => line.split(' ').map(Number));
}

const jobs = loadSources().flatMap((source, i) => [1000, 400].map(side => ({ source, side, out: join(dir, `${i}-${side}.jpg`) })));
const sizes = process.platform === 'win32' ? shrinkOnWindows(jobs) : jobs.map(shrink);
const made = jobs.map(({ out }, i) => ({ base64: readFileSync(out).toString('base64'), width: sizes[i][0], height: sizes[i][1] }));
/** 큰 사진과 작은 사진이 번갈아 있다 */
const photos = made.filter((_, i) => i % 2 === 0).map((large, i) => ({ ...large, thumb: `data:image/jpeg;base64,${made[i * 2 + 1].base64}` }));

// ─── 쓰기 ────────────────────────────────────────────────────────────────────
const writes = [];
const put = (path, data) => { writes.push([path, data]); };
let photoCount = 0;
/** 원본을 photoData 에 넣고 참조와 썸네일을 돌려준다. */
function photo(createdBy, createdAt) {
  const source = pick(photos, photoCount);
  const id = `seed-photo-${++photoCount}`;
  put(`couples/${COUPLE}/photoData/${id}`, {
    data: source.base64, width: source.width, height: source.height, createdBy, createdAt,
  });
  return { id, ref: `fsphoto:${COUPLE}/${id}`, thumb: source.thumb, width: source.width, height: source.height };
}
/** 우리 탭의 사진 묶음과 "작년 오늘"이 쓰는 목록 한 줄 */
function albumRow(id, { date, source, sourceId, image, by, createdAt }) {
  put(`couples/${COUPLE}/album/${id}`, { date, source, sourceId, ref: image.ref, thumb: image.thumb, by, createdAt });
}

function seedCouple() {
  // 바다는 프로필 사진이 있고 하늘은 없다(이름 첫 글자로 보인다).
  put(`users/${A.uid}`, { id: A.uid, displayName: A.name, coupleId: COUPLE });
  put(`users/${B.uid}`, { id: B.uid, displayName: B.name, coupleId: COUPLE, photo: pick(photos, 1).thumb });
  const cover = photo(B.uid, at(-30, '12:00'));
  put(`couples/${COUPLE}`, {
    id: COUPLE, memberIds: [A.uid, B.uid], createdAt: at(-420, '20:00'), anniversaryDate: allDay(-412), status: 'active',
    coverPhoto: { ref: cover.ref, thumb: cover.thumb, by: B.uid, at: at(-30, '12:00') }, pinnedMessageId: `seed-${String(PINNED).padStart(4, '0')}`,
  });
  for (const featureId of ['couple-bingo', 'date-decision', 'night-message', 'compliment-jar', 'daily-food',
    'first-moments', 'gift-wishlist', 'daily-gratitude', 'our-playlist']) {
    put(`featureSettings/${COUPLE}_${featureId}`, { coupleId: COUPLE, featureId, enabled: true, updatedAt: at(-60, '12:00') });
  }
}

function seedEvents() {
  const today = new Date(`${kstDate()}T00:00:00Z`);
  const untilSaturday = (6 - today.getUTCDay() + 7) % 7;
  const monthEnd = Math.round((Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0) - today.getTime()) / DAY);
  // [며칠 뒤, 유형, 제목, 장소, 사진 수, 시각]. 시각이 없는 것은 하루 종일이거나 예전 앱이 만든 일정이다.
  const events = [
    [0, 'date', '저녁에 칼국수 먹기', '망원동', 0, '19:00'], [untilSaturday || 7, 'date', '토요일 전시 보기', '국립현대미술관', 0, '14:00'],
    [monthEnd, 'general', '월말 정산하기', undefined, 0], [12, 'date', '부산 여행', '부산역', 0, '08:30'], [20, 'general', '엄마 생신', undefined, 0],
    [-3, 'date', '비 오는 날 서점', '연남동', 3, '16:00'], [-9, 'exercise', '한강 달리기', '뚝섬', 1, '07:30'], [-16, 'date', '새로 생긴 빵집', '성수동', 4],
    [-31, 'date', '강릉 당일치기', '안목해변', 6], [-45, 'date', '영화 보고 산책', undefined, 2], [-64, 'exercise', '배드민턴', '올림픽공원', 0],
    [-98, 'date', '수목원 소풍', '포천', 5], [-190, 'date', '첫 캠핑', '가평', 4], [lastYear, 'date', '눈 오는 날 온천', '수안보', 3],
    [-1, 'exercise', '저녁 러닝', '한강공원', 0, '20:30'], [-2, 'exercise', '저녁 러닝', '한강공원', 1, '20:30'], [-20, 'date', '동네 만화방', undefined, 2, '13:00'],
  ];
  events.forEach(([offset, type, title, placeName, count, time = null], i) => {
    const id = `seed-event-${i}`;
    const createdBy = i % 2 ? B.uid : A.uid;
    const createdAt = at(Math.min(offset, 0) - 1, '21:10');
    const photoIds = [];
    for (let n = 0; n < count; n++) {
      const by = n % 2 ? B.uid : A.uid;
      const image = photo(by, createdAt);
      const photoId = `${id}-p${n}`;
      const known = offset > -90; // 석 달보다 오래된 사진에는 올린 사람 기록이 없다(예전 앱이 올린 것처럼)
      photoIds.push(photoId);
      albumRow(photoId, { date: kstDate(offset), source: 'event', sourceId: id, image, by: known ? by : null, createdAt });
      put(`photos/${photoId}`, {
        id: photoId, eventId: id, coupleId: COUPLE, originalUrl: image.ref, thumbUrl: image.thumb,
        width: image.width, height: image.height, createdAt, ...(known ? { uploadedBy: by } : {}),
      });
    }
    put(`calendarEvents/${id}`, {
      coupleId: COUPLE, createdBy, type, title, date: allDay(offset), endDate: offset === 12 ? allDay(13) : null, photoIds,
      createdAt, updatedAt: createdAt, time, reminders: offset > 1 && time ? ['dayBefore', 'hourBefore'] : [],
      ...(offset === -16 ? { coverPhotoId: photoIds[1] } : {}), // 고른 대표 사진. 나머지는 마지막 사진이 대표다.
      ...(placeName ? { placeName } : {}),
      ...(i % 3 === 0 ? { memo: '늦지 않게 만나기. 우산 챙기기.' } : {}),
    });
  });
}

/** 고정한 말. 첫 화면(최신 50개)보다 앞에 두어, 눌렀을 때 거기까지 이어 읽는 것을 볼 수 있다. */
const PINNED = 40;

function seedChat() {
  const lines = ['오늘 뭐 먹을까?', '칼국수 어때', '좋아 거기 만두도 있지', '여섯 시쯤 끝날 것 같아', '천천히 와 기다릴게',
    '사진 봤어?', '너무 잘 나왔다', '주말에 비 온대', '그럼 전시 보러 갈까', '예매해 둘게', 'ㅋㅋㅋㅋ', '집에 잘 들어갔어?',
    '응 방금 씻었어', '내일 회의가 아침이라 일찍 자야 해. 끝나고 점심에 전화할게, 괜찮지?', '잘 자'];
  const total = 130; // 한 쪽(50개)을 넘겨 이전 대화를 이어서 읽게 한다
  for (let i = 0; i < total; i++) {
    const day = -Math.floor((total - 1 - i) / 13);
    const minute = (i % 13) * 3;
    const time = `${String(9 + Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
    const createdAt = day === 0 ? Timestamp.fromMillis(Date.now() - (total - i) * 90_000) : at(day, time);
    const senderId = Math.floor(i / 2) % 2 ? B.uid : A.uid;
    const image = [20, 61, 102, 123].includes(i) ? photo(senderId, createdAt) : null;
    put(`couples/${COUPLE}/messages/seed-${String(i).padStart(4, '0')}`, {
      senderId, text: image ? '' : i === PINNED ? '토요일 두 시, 미술관 정문 앞에서 봐. 비 오면 안쪽 카페로' : pick(lines, i), createdAt,
      // 맨 앞의 사진은 예전 앱이 보낸 것처럼 작은 사진 없이 둔다
      ...(image ? { imageUrl: image.ref, ...(i > 20 ? { thumb: image.thumb } : {}) } : {}),
      ...(i === 118 || i === 123 ? { reactions: { [senderId === A.uid ? B.uid : A.uid]: '❤️' } } : {}),
    });
  }
  put(`couples/${COUPLE}/readStates/${A.uid}`, { chatReadAt: Timestamp.fromMillis(Date.now() - 4 * 90_000) });
  put(`couples/${COUPLE}/readStates/${B.uid}`, { chatReadAt: Timestamp.now() });
}

function seedDaily() {
  const moods = ['great', 'good', 'okay', 'good', 'bad'];
  for (let d = 0; d > -7; d--) {
    for (const [n, user] of [A, B].entries()) {
      if (d === 0 && user === A) continue; // 오늘 내 컨디션은 비워 두어 입력 화면을 볼 수 있게 한다
      put(`moodChecks/${COUPLE}_${user.uid}_${kstDate(d)}`, {
        coupleId: COUPLE, userId: user.uid, date: kstDate(d), mood: pick(moods, n - d),
        ...(d < -3 ? { energy: 2 + ((n - d) % 4) } : {}), // 예전 앱이 쓴 기록에는 에너지가 있다
        canMeet: (n - d) % 3 !== 2, memo: (n - d) % 2 ? '저녁엔 괜찮아질 것 같아' : null,
        createdAt: at(d, '08:20'), updatedAt: at(d, '08:20'),
      });
    }
  }
  const night = ['오늘도 고생했어. 푹 자', '꿈에서 만나', '내일은 일찍 볼 수 있겠다', '따뜻하게 하고 자'];
  const morning = ['잘 잤어?', '비 온대, 우산 챙겨', '오늘 회의 잘하고 와'];
  const thanks = ['데리러 와 줘서 고마웠어', '늦게까지 얘기 들어 줘서 고마워', '설거지까지 해 줘서 고마워', '따뜻한 커피 챙겨 줘서 고마워', '먼저 연락해 줘서 고마워'];
  const meals = [['breakfast', '08:10', '아침'], ['lunch', '12:30', '점심'], ['dinner', '19:10', '저녁']];
  for (let d = -1; d > -42; d--) {
    for (const [n, user] of [A, B].entries()) {
      if ((n - d) % 5 === 0) continue; // 빠진 날도 있어야 한다
      const base = { coupleId: COUPLE, userId: user.uid, date: kstDate(d) };
      put(`nightMessages/${COUPLE}_${user.uid}_${kstDate(d)}_night`, { ...base, type: 'night', text: pick(night, n - d), sentAt: at(d, '23:40') });
      if (d % 2) put(`nightMessages/${COUPLE}_${user.uid}_${kstDate(d)}_morning`, { ...base, type: 'morning', text: pick(morning, n - d), sentAt: at(d, '07:30') });
      const [mealType, time, name] = pick(meals, n - d);
      const image = photo(user.uid, at(d, time));
      const foodId = `${COUPLE}_${user.uid}_${kstDate(d)}_${mealType}`;
      put(`foodLogs/${foodId}`, { ...base, mealType, name, photoUrl: image.ref, thumb: image.thumb, loggedAt: at(d, time), heartAt: d % 3 ? null : at(d, '20:30') });
      albumRow(image.id, { date: kstDate(d), source: 'food', sourceId: foodId, image, by: user.uid, createdAt: at(d, time) });
      if (d > -10) put(`gratitudeEntries/${COUPLE}_${user.uid}_${kstDate(d)}`, { ...base, message: pick(thanks, n * 2 - d), createdAt: at(d, '22:00'), updatedAt: at(d, '22:00') });
    }
  }
  // 오늘은 바다가 먼저 남긴 것만 둔다. 하늘로 들어가면 할 것이 보인다.
  for (const [mealType, name] of [['lunch', '점심'], ['dinner', '저녁']]) {
    const image = photo(B.uid, at(0, '00:30'));
    const foodId = `${COUPLE}_${B.uid}_${kstDate()}_${mealType}`;
    put(`foodLogs/${foodId}`, { coupleId: COUPLE, userId: B.uid, date: kstDate(), mealType, name, photoUrl: image.ref, thumb: image.thumb, loggedAt: at(0, '00:30'), heartAt: null });
    albumRow(image.id, { date: kstDate(), source: 'food', sourceId: foodId, image, by: B.uid, createdAt: at(0, '00:30') });
  }
  put(`nightMessages/${COUPLE}_${B.uid}_${kstDate()}_morning`, { coupleId: COUPLE, userId: B.uid, date: kstDate(), type: 'morning', text: '잘 잤어? 오늘 많이 춥대', sentAt: at(0, '07:40') });
}

function seedCollections() {
  // [제목, 며칠 전, 메모, 사진]. 첫 캠핑은 그날 일정에서 남긴 것이다.
  [['첫 데이트', -412, '을지로에서 만나 청계천을 걸었다'], ['첫 여행', -350, '속초', true], ['처음 같이 본 영화', -300], ['첫 캠핑', -190, '비가 와서 라면만 먹었다', true], ['처음 같이 만든 김밥', -20, undefined, true], ['첫 연락', -421]]
    .forEach(([title, day, memo, withPhoto], i) => {
      const addedBy = i % 2 ? B.uid : A.uid;
      const image = withPhoto ? photo(addedBy, at(day, '21:00')) : null;
      put(`firstMoments/seed-first-${i}`, {
        coupleId: COUPLE, addedBy, title, date: kstDate(day), createdAt: at(day, '21:00'), memo: memo ?? null, photoUrl: image?.ref ?? null, thumb: image?.thumb ?? null,
        ...(title === '첫 캠핑' ? { eventId: 'seed-event-12' } : {}),
      });
      if (image) albumRow(image.id, { date: kstDate(day), source: 'first', sourceId: `seed-first-${i}`, image, by: addedBy, createdAt: at(day, '21:00') });
    });
  ['발표 준비하는 모습이 멋졌어', '늘 먼저 물어봐 줘서 고마워', '운전 정말 잘한다', '오늘 옷 잘 어울렸어', '부모님께 다정하게 대해 줘서 든든했어', '웃는 소리가 좋아',
    '약속 시간을 늘 지켜 줘', '맛있는 걸 먼저 덜어 줘서 고마워', '내 얘기를 끝까지 들어 줘서 좋아']
    .forEach((text, i) => put(`compliments/seed-compliment-${i}`, {
      coupleId: COUPLE, fromUid: i % 2 ? A.uid : B.uid, toUid: i % 2 ? B.uid : A.uid, text, createdAt: at(-i * 6, '21:30'),
      readAt: i < 2 ? null : at(-i * 6 + 1, '08:00'), // 가장 새것 하나씩은 아직 읽지 않았다
    }));
  // [이름, 가격대, 메모, 링크, 사진, 받은 날]
  [['무선 이어폰', '10만 원대', '귀에 거는 것 말고 넣는 것', 'https://example.com/earphone', true], ['겨울 장갑', '3만 원쯤', undefined, undefined, true], ['동네 서점 상품권'],
    ['커피 그라인더', '5만 원대', '손으로 돌리는 것', 'https://example.com/grinder'], ['파란색 머플러', undefined, '고마워!', undefined, true, -50], ['텀블러', '2만 원대', undefined, undefined, false, -400]]
    .forEach(([name, priceRange, memo, link, withPhoto, got], i) => {
      const addedBy = i % 2 ? A.uid : B.uid;
      const image = withPhoto ? photo(addedBy, at(-40, '20:00')) : null;
      put(`wishlistItems/seed-wish-${i}`, {
        coupleId: COUPLE, addedBy, name, received: got !== undefined, receivedAt: got === undefined ? null : at(got, '19:00'), createdAt: at(Math.min(-40 + i, (got ?? 0) - 10), '20:00'),
        priceRange: priceRange ?? null, memo: memo ?? null, link: link ?? null, photoUrl: image?.ref ?? null, thumb: image?.thumb ?? null,
      });
    });
  put(`couples/${COUPLE}/wishHolds/${A.uid}`, { ids: ['seed-wish-0'] });
  [['밤 산책', '새벽 라디오', '처음 만난 겨울', '걸으면서 같이 들었던 노래'], ['여름 버스', '초록 창문', '강릉 가던 길'], ['빗소리', '작은 방'], ['주말 아침', '느린 커피', undefined, '빵 굽는 날에 틀기'], ['집으로 가는 길', '먼 동네']]
    .forEach(([title, artist, period, memo], i) => put(`playlistSongs/seed-song-${i}`, {
      coupleId: COUPLE, addedBy: i % 2 ? B.uid : A.uid, title, artist, period: period ?? null, memo: memo ?? null, link: i === 1 ? 'https://example.com/song' : null, createdAt: at(-i * 11, '19:00'),
    }));
}

function seedBingoAndVote() {
  const items = ['한강 자전거', '새벽 시장', '도자기 만들기', '심야 영화', '바다 보기', '김밥 싸기', '서점 데이트', '야구장', '찜질방', '방 탈출', '별 보기', '전시 보기',
    '손 편지', '케이크 굽기', '등산', '벚꽃 산책', '노래방', '보드게임', '캠핑', '수족관', '고궁 산책', '빙수 먹기', '같은 책 읽기', '사진 찍기', '기차 여행'];
  const board = (checked, by) => ({
    items, checkedItems: Object.fromEntries(checked.map(i => [i, true])),
    checkedBy: Object.fromEntries(checked.map((i, n) => [i, { uid: by(n), at: at(-n * 4, '18:00') }])),
  });
  const alternate = n => (n % 2 ? B.uid : A.uid);
  const shared = board([0, 1, 2, 3, 4, 6, 12, 19], alternate);
  const cellPhotos = Object.fromEntries([1, 6, 19].map(cell => {
    const { uid, at: when } = shared.checkedBy[cell];
    const image = photo(uid, when);
    albumRow(image.id, { date: new Date(when.toMillis() + KST).toISOString().slice(0, 10), source: 'bingo', sourceId: 'seed-bingo-shared', image, by: uid, createdAt: when });
    return [cell, { ref: image.ref, by: uid }];
  }));
  put('bingoBoards/seed-bingo-shared', { coupleId: COUPLE, boardType: 'couple', ownerUid: null, status: 'active', ...shared, photos: cellPhotos, completedLines: [0], startedAt: at(-60, '20:00') });
  put('bingoBoards/seed-bingo-mine', { coupleId: COUPLE, boardType: 'personal', ownerUid: A.uid, status: 'active', ...board([5, 7, 13], () => A.uid), completedLines: [], startedAt: at(-20, '20:00') });
  put('bingoBoards/seed-bingo-done', { coupleId: COUPLE, boardType: 'couple', ownerUid: null, status: 'completed', ...board([...Array(25).keys()], alternate), completedLines: [...Array(12).keys()], startedAt: at(-200, '20:00'), completedAt: at(-90, '21:00') });
  ['을지로 골목 식당', '쌀국수', '클라이밍', '전주', '만화 카페', '수제버거']
    .forEach((title, i) => put(`dateCandidates/seed-candidate-${i}`, { coupleId: COUPLE, title, createdBy: alternate(i), createdAt: at(-10 + i, '20:00') }));
  // 바다가 먼저 고른 라운드. 하늘에게는 내 차례로 보인다. 지난 결과는 같은 것·뽑은 것·정하지 못한 것 하나씩.
  const round = (id, days, mine, theirs, patch) => put(`voteSessions/${id}`, {
    coupleId: COUPLE, status: 'revealed', choices: { [A.uid]: mine, [B.uid]: theirs }, titles: { gone: '새벽 수산시장', 'seed-candidate-1': '쌀국수', 'seed-candidate-3': '전주' },
    startedAt: at(days, '20:00'), revealedAt: at(days, '20:20'), ...patch,
  });
  round('seed-result-same', -12, 'gone', 'gone');
  round('seed-result-drawn', -26, 'seed-candidate-1', 'seed-candidate-3', { drawnId: 'seed-candidate-1' });
  round('seed-result-split', -50, 'seed-candidate-1', 'gone');
  // 휴대폰이 본 결과를 id 로 기억한다. 다시 채울 때마다 새 id 라야 결과 화면이 또 나온다.
  put(`voteSessions/seed-round-${Date.now()}`, { coupleId: COUPLE, status: 'in_progress', choices: { [B.uid]: 'seed-candidate-3' }, titles: { 'seed-candidate-3': '전주' }, startedAt: at(-1, '21:00') });
}

async function createAccounts() {
  const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  for (const user of [A, B]) {
    const body = JSON.stringify({ localId: user.uid, email: user.email, password: user.password, displayName: user.name });
    const response = await fetch(AUTH, { method: 'POST', headers, body });
    // 이미 있는 계정은 그대로 둔다. 다시 만들면 앱의 로그인이 풀린다.
    const problem = response.ok ? '' : await response.text();
    if (problem && !/DUPLICATE_LOCAL_ID|EMAIL_EXISTS/.test(problem)) throw new Error(`계정을 만들지 못했습니다: ${problem}`);
  }
}

setLogLevel('error');
try {
  const environment = await initializeTestEnvironment({
    projectId: PROJECT, firestore: { host: '127.0.0.1', port: emulators.firestore.port },
  });
  await environment.clearFirestore();
  await createAccounts();
  seedCouple(); seedEvents(); seedChat(); seedDaily(); seedCollections(); seedBingoAndVote();
  await environment.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    // 사진이 든 문서가 있어 한 번에 너무 크게 보내지 않는다.
    for (let i = 0; i < writes.length; i += 20) {
      const batch = writeBatch(db);
      for (const [path, data] of writes.slice(i, i + 20)) batch.set(doc(db, path), data);
      await batch.commit();
    }
  });
  await environment.cleanup();
  console.log(`계정 2개, 문서 ${writes.length}개(사진 ${photoCount}장)를 넣었습니다.\n로그인: ${[A, B].map(u => `${u.name} ${u.email} / ${u.password}`).join(', ')}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
