import { tidyLink } from './link';

describe('tidyLink', () => {
  it.each([
    ['https://youtu.be/abc', 'https://youtu.be/abc'],
    ['  youtu.be/abc?t=10 ', 'https://youtu.be/abc?t=10'],
    ['같이 듣자 https://youtu.be/abc', 'https://youtu.be/abc'],
    ['HTTP://shop.example.com', 'HTTP://shop.example.com'],
  ])('%s → %s', (text, link) => { expect(tidyLink(text)).toBe(link); });

  it('비었으면 null 이다', () => { expect(tidyLink('   ')).toBeNull(); });

  it.each(['노래', '좋은 노래', 'javascript:alert(1)', 'ftp://a.com/b', 'https://localhost', `https://a.com/${'x'.repeat(500)}`])('%s 는 주소로 받지 않는다', text => {
    expect(tidyLink(text)).toBeUndefined();
  });
});
