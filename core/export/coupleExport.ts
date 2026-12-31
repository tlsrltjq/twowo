import {
  collection, disableNetwork, doc, DocumentData, documentId, enableNetwork, getDocFromServer, getDocsFromServer, limit,
  orderBy, query, QueryConstraint, QueryDocumentSnapshot, startAfter, where,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { steadily } from '../utils/firestore';
import { ExportError } from './error';

const NAMES = [
  'calendarEvents', 'photos', 'featureSettings', 'dateCandidates', 'moodChecks', 'bingoBoards',
  'voteSessions', 'wishlistItems', 'firstMoments', 'foodLogs', 'compliments', 'nightMessages',
  'gratitudeEntries', 'playlistSongs', 'messages',
] as const;
type Name = typeof NAMES[number];

const PAGE_SIZE = 200;
/** 한꺼번에 읽는 사진 수. 한 장씩 차례로 읽으면 사진이 많을수록 오래 기다린다. */
const PHOTOS_AT_ONCE = 20;
/** 연결 하나로 받을 글자 수. 찍은 사진 백 장쯤이다. */
const PER_CONNECTION = 30_000_000;
/** 한 묶음의 답을 이만큼(ms) 기다린다. 찍은 사진 스무 장을 느린 인터넷(1Mbps)으로 받으면 1분쯤 걸린다. */
const ANSWER_WITHIN = 120_000;
/** 기록과 사진을 합쳐 이만큼까지 읽는다. 하루에 무료로 읽을 수 있는 5만 번의 절반이다. 다 쓰면 그날은 앱이 멈춘다(ADR-032). */
const MAX_READS = 25_000;

/** 원본이 파일에 담기지 않은 사진. 앞의 것은 서버에 없고, 뒤의 것은 예전 저장소나 바깥에 있다. */
export interface LeftOut { missingPhotos: string[]; externalPhotos: string[] }

const one = (path: string, id: string) => steadily(() => getDocFromServer(doc(db, path, id)));

/**
 * 서버와의 연결을 새로 맺는다. Firestore 는 연결 하나로 받은 글자를 그 연결이 끝날 때까지 모두 들고 있다. 이어서 받기만 하면
 * 메모리가 계속 늘고, 2억 6,800만 자를 넘는 순간 앱이 꺼진다. 다른 화면이 보고 있던 것은 Firestore 가 알아서 잇는다.
 */
async function renewConnection(): Promise<void> {
  await disableNetwork(db);
  await enableNetwork(db);
}

/**
 * 묶음 하나를 읽는다. 새로 맺은 연결에서 첫 답이 늦으면 Firestore 는 그 요청을 끊고 다시 묻는데, 가짜 서버는 끊긴 요청에 실어 보낸 답을
 * 다시 보내지 않는다. 그러면 이어져 있는데도 답이 오지 않아 끝없이 기다린다. 오래 답이 없으면 연결을 새로 맺는다. 기다리던 읽기가 unavailable 로
 * 끝나 steadily 가 다시 읽는다. 이미 답을 받은 것은 다시 읽지 않는다.
 */
async function answered<T>(reading: Promise<T>): Promise<T> {
  const watch = setInterval(() => { void renewConnection(); }, ANSWER_WITHIN);
  try { return await reading; } finally { clearInterval(watch); }
}

async function checkMembership(coupleId: string, uid: string): Promise<DocumentData> {
  const user = await one('users', uid);
  const pair = (await one('couples', coupleId)).data();
  if (user.data()?.coupleId !== coupleId || pair?.status !== 'active' || !pair.memberIds?.includes(uid)) {
    throw new ExportError('지금 연결된 두 사람의 기록만 내보낼 수 있어요');
  }
  return pair;
}

function readPage(coupleId: string, name: Name, after?: QueryDocumentSnapshot) {
  const path = name === 'messages' ? `couples/${coupleId}/messages` : name;
  const filters: QueryConstraint[] = name === 'messages' ? [] : [where('coupleId', '==', coupleId)];
  filters.push(orderBy(documentId()), limit(PAGE_SIZE));
  if (after) filters.push(startAfter(after));
  return steadily(() => getDocsFromServer(query(collection(db, path), ...filters)));
}

/** 기록에 붙은 사진의 주소. photos 는 빙고판의 칸별 사진이다. */
const photosOf = ({ originalUrl, imageUrl, photoUrl, photos }: DocumentData): unknown[] =>
  [originalUrl, imageUrl, photoUrl, ...Object.values((photos ?? {}) as Record<string, { ref?: unknown }>).map(p => p.ref)];

/**
 * 서버에서 읽은 현재 공유 기록의 휴대용 사본을 JSON 으로 적는다. 계정·토큰·초대는 포함하지 않는다.
 * 찍은 사진은 한 장이 30만 자를 넘어, 모두 모아 두면 휴대폰의 메모리가 모자란다. 읽은 만큼 write 로 넘기고 놓는다. 넘긴 것을 차례로 이으면 파일 하나가 된다.
 */
export async function writeCoupleExport(coupleId: string, uid: string, write: (json: string) => void, maxReads = MAX_READS): Promise<LeftOut> {
  let reads = 0;
  function count(more: number) {
    reads += more;
    if (reads > maxReads) throw new ExportError('기록이 많아 한 번에 내보내지 못해요');
  }
  let received = PER_CONNECTION; // 화면을 보며 받아 둔 것부터 놓고 시작한다
  function put(json: string) {
    received += json.length;
    write(json);
  }
  /** 다음 것을 읽기 전에 부른다. 많이 받았으면 연결을 새로 맺는다. */
  async function lighten() {
    if (received < PER_CONNECTION) return;
    received = 0;
    await renewConnection();
  }
  const pair = await answered(checkMembership(coupleId, uid));
  const head = {
    format: 'twowo-couple-export', version: 1, exportedAt: new Date().toISOString(), coupleId,
    couple: { memberIds: pair.memberIds, createdAt: pair.createdAt ?? null, anniversaryDate: pair.anniversaryDate ?? null, coverPhoto: pair.coverPhoto ?? null },
  };
  put(`${JSON.stringify(head).slice(0, -1)},"records":{`);

  const photoRefs = new Set<string>();
  const external = new Set<string>();
  if (typeof pair.coverPhoto?.ref === 'string') photoRefs.add(pair.coverPhoto.ref);
  await lighten();
  // 종류마다 첫 쪽은 함께 읽는다. 다음 쪽은 앞의 것을 적은 뒤에 읽는다.
  const first = await answered(Promise.all(NAMES.map(name => readPage(coupleId, name))));
  for (const [i, name] of NAMES.entries()) {
    put(`${i > 0 ? ',' : ''}"${name}":[`);
    let comma = '';
    for (let page = first[i]!; ; page = await answered(readPage(coupleId, name, page.docs.at(-1)))) {
      count(page.size);
      for (const record of page.docs) {
        const data = record.data();
        put(comma + JSON.stringify({ ...data, id: record.id }));
        comma = ',';
        for (const photo of photosOf(data)) {
          if (typeof photo !== 'string') continue;
          if (photo.startsWith('fsphoto:')) photoRefs.add(photo);
          else if (/^https?:\/\//.test(photo)) external.add(photo);
        }
      }
      if (page.size < PAGE_SIZE) break;
      await lighten();
    }
    put(']');
  }

  put('},"photoData":{');
  const readPhoto = async (reference: string) => {
    const [owner, id, ...rest] = reference.slice('fsphoto:'.length).split('/');
    if (owner !== coupleId || !id || rest.length > 0) return null;
    return (await one(`couples/${coupleId}/photoData`, id)).data();
  };
  const references = [...photoRefs];
  const missingPhotos: string[] = [];
  count(references.length);
  let comma = '';
  for (let i = 0; i < references.length; i += PHOTOS_AT_ONCE) {
    await lighten();
    const some = references.slice(i, i + PHOTOS_AT_ONCE);
    const photos = await answered(Promise.all(some.map(readPhoto)));
    some.forEach((reference, k) => {
      const photo = photos[k];
      if (typeof photo?.data !== 'string') { missingPhotos.push(reference); return; }
      put(`${comma}${JSON.stringify(reference)}:${JSON.stringify(photo)}`);
      comma = ',';
    });
  }
  const leftOut: LeftOut = { missingPhotos, externalPhotos: [...external] };
  put(`},${JSON.stringify(leftOut).slice(1)}`);
  await answered(checkMembership(coupleId, uid)); // 내보내는 중 해제/탈퇴된 연결의 파일 생성을 중단한다.
  return leftOut;
}
