import { z } from 'zod';

const FOUND = /https?:\/\/\S+/i;
const VALID = /^https?:\/\/[^\s/.?#]+(\.[^\s/.?#]+)+([/?#]\S*)?$/i;
export const LINK_MAX = 500;

/**
 * 붙여 넣은 글에서 주소를 꺼낸다. 앱의 공유는 "제목 https://…"처럼 글과 섞여 오기도 한다.
 * 비었으면 null, 주소로 쓸 수 없으면 undefined. http(s)만 받는다.
 */
export function tidyLink(text: string): string | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const link = FOUND.exec(trimmed)?.[0] ?? (/\s|:\/\//.test(trimmed) ? '' : `https://${trimmed}`);
  return VALID.test(link) && link.length <= LINK_MAX ? link : undefined;
}

/** 폼의 링크 칸. 비워 둘 수 있고, 적었으면 주소여야 한다. */
export const linkText = z.string().refine(text => tidyLink(text) !== undefined, '주소를 다시 확인해 주세요');
