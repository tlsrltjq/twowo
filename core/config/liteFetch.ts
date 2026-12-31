/** 라이트 판이 읽을 때 부르는 주소. 대화처럼 커플 아래에 있는 목록은 가운데에 그 길이 들어간다(…/documents/couples/ID:runQuery). */
const LITE = /\/documents[^?]*:(batchGet|runQuery)(\?|$)/;
/** 답을 이만큼(ms) 안에 다 받지 못하면 끊긴 것으로 친다. 찍은 사진 스무 장을 느린 인터넷(1Mbps)으로 받으면 1분쯤 걸린다. */
const ANSWER_WITHIN = 120_000;
/** 라이트 판은 status 를 보고 까닭을 정한다. 503 은 unavailable 이 되어 steadily 가 다시 읽는다. */
const lost = () => Object.assign(new Error('서버의 답을 받지 못했어요'), { status: 503 });

const send = (url: string, { method = 'POST', headers, body }: RequestInit) => new Promise<Response>((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  const timer = setTimeout(() => { reject(lost()); xhr.abort(); }, ANSWER_WITHIN);
  xhr.onload = () => {
    clearTimeout(timer);
    if (xhr.status >= 500) reject(lost()); // 서버가 잠깐 답하지 못했다
    else resolve(new Response(xhr.responseText, { status: xhr.status }));
  };
  xhr.onerror = () => { clearTimeout(timer); reject(lost()); };
  xhr.open(method, url);
  new Headers(headers).forEach((value, name) => xhr.setRequestHeader(name, value));
  xhr.send(body as string);
});

/**
 * 라이트 판(firebase/firestore/lite)의 요청만 XMLHttpRequest 로 보내게 한다(ADR-050). 라이트 판은 전역의 fetch 를 부르는데,
 * Expo 의 fetch 는 답을 받는 도중에 끊기면 실패로 끝나지 않고 끝없이 기다린다(expo 56, 두 휴대폰 모두). 그 밖의 요청은 그대로 둔다.
 */
export function sendLiteOverXhr(): void {
  const others = globalThis.fetch;
  globalThis.fetch = (input, init) => (typeof input === 'string' && LITE.test(input) ? send(input, init ?? {}) : others(input, init));
}
