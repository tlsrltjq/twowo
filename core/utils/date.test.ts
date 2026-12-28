import {
  addDaysYMD, eventDateFromYMD, formatYMD, getAnniversaryMarkers, getDaysSince, getTodayKST, kstDayEnd, kstDayStart,
  monthRangeYMD, msUntilNextKSTMidnight, nowKST, startOfWeekYMD, toKSTYMD,
} from './date';

describe('getTodayKST', () => {
  const RealDate = global.Date;

  afterEach(() => {
    global.Date = RealDate;
  });

  function mockUTC(isoString: string) {
    const fixed = new RealDate(isoString).getTime();
    const MockDate = class extends RealDate {
      static now() { return fixed; }
    } as unknown as typeof Date;
    global.Date = MockDate;
  }

  it('[BR-1] 한국(KST UTC+9) 기준 날짜를 YYYY-MM-DD 형식으로 반환한다', () => {
    mockUTC('2026-05-21T10:00:00Z'); // UTC 10시 = KST 19시 → 같은 날
    expect(getTodayKST()).toBe('2026-05-21');
  });

  it('[BR-1] UTC 23:30 → KST 다음날 08:30 → 다음날 날짜 반환', () => {
    mockUTC('2026-05-20T23:30:00Z'); // UTC 5/20 23:30 = KST 5/21 08:30
    expect(getTodayKST()).toBe('2026-05-21');
  });

  it('[BR-1] UTC 자정 직전(23:59) → KST는 익일 08:59', () => {
    mockUTC('2026-05-21T23:59:00Z');
    expect(getTodayKST()).toBe('2026-05-22');
  });

  it('[BR-1] UTC 00:01 → KST 09:01 → 같은 날', () => {
    mockUTC('2026-05-21T00:01:00Z');
    expect(getTodayKST()).toBe('2026-05-21');
  });

  it('[BR-2] nowKST()는 KST 기준 Date 객체를 반환한다', () => {
    mockUTC('2026-05-21T15:00:00Z'); // KST 2026-05-22 00:00
    const kst = nowKST();
    expect(kst.getUTCDate()).toBe(22);
  });
});

describe('getDaysSince', () => {
  const RealDate2 = global.Date;
  afterEach(() => { global.Date = RealDate2; });

  function mockUTC2(isoString: string) {
    const fixed = new RealDate2(isoString).getTime();
    const MockDate = class extends RealDate2 {
      static now() { return fixed; }
    } as unknown as typeof Date;
    global.Date = MockDate;
  }

  it('[BR-2] 기준일부터 오늘까지 경과 일수를 반환한다', () => {
    mockUTC2('2026-06-09T01:00:00Z'); // KST 2026-06-09 10:00
    expect(getDaysSince('2026-06-09')).toBe(0);
    expect(getDaysSince('2026-06-08')).toBe(1);
    expect(getDaysSince('2026-01-01')).toBe(159);
  });
});

describe('[regression] 하루의 기준은 KST — 결함 2·10·29', () => {
  it('저장된 순간을 KST 날짜로 바꾼다', () => {
    expect(toKSTYMD(new Date('2026-12-30T00:00:00Z'))).toBe('2026-12-30'); // 종일 일정
    expect(toKSTYMD(new Date('2026-12-30T14:59:59Z'))).toBe('2026-12-30'); // KST 23:59
    expect(toKSTYMD(new Date('2026-12-30T15:00:00Z'))).toBe('2026-12-31'); // KST 0시
  });

  it('화면에 적는 날짜는 앞자리 0 을 뺀다', () => {
    expect(formatYMD('2026-01-05')).toBe('2026년 1월 5일');
  });

  it('하루의 처음과 끝은 KST 0시와 다음 0시 직전이다', () => {
    expect(kstDayStart('2026-12-31').toISOString()).toBe('2026-12-30T15:00:00.000Z');
    expect(kstDayEnd('2026-12-31').toISOString()).toBe('2026-12-31T14:59:59.999Z');
  });

  it('종일 일정은 저장했다가 읽어도 같은 날이다', () => {
    for (const ymd of ['2026-01-01', '2026-02-28', '2026-12-31', '2028-02-29']) {
      const saved = eventDateFromYMD(ymd);
      expect(toKSTYMD(saved)).toBe(ymd);
      expect(saved >= kstDayStart(ymd) && saved <= kstDayEnd(ymd)).toBe(true);
    }
  });

  it('날짜 더하기는 월·연도·윤년을 넘는다', () => {
    expect(addDaysYMD('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysYMD('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDaysYMD('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('주의 시작은 일요일, 월 범위는 1일부터 말일까지다', () => {
    expect(startOfWeekYMD('2026-12-28')).toBe('2026-12-27'); // 월 → 일
    expect(startOfWeekYMD('2026-12-27')).toBe('2026-12-27'); // 일 → 그대로
    expect(startOfWeekYMD('2027-01-02')).toBe('2026-12-27'); // 토 → 지난해
    expect(monthRangeYMD(2026, 12)).toEqual({ first: '2026-12-01', last: '2026-12-31' });
    expect(monthRangeYMD(2028, 2)).toEqual({ first: '2028-02-01', last: '2028-02-29' });
  });

  it('다음 자정까지 남은 시간은 KST 로 센다', () => {
    expect(msUntilNextKSTMidnight(Date.parse('2026-12-28T14:59:00Z'))).toBe(60_000);
    expect(msUntilNextKSTMidnight(Date.parse('2026-12-28T15:00:00Z'))).toBe(24 * 60 * 60 * 1000);
  });
});

describe('getAnniversaryMarkers', () => {
  it('범위의 마지막 날에 걸린 100일도 돌려준다', () => {
    // 2026-09-23 을 1일째로 세면 100일째는 12-31
    expect(getAnniversaryMarkers('2026-09-23', '2026-12-01', '2026-12-31'))
      .toEqual([{ dateString: '2026-12-31', label: '100일', isYearly: false }]);
  });

  it('만난날과 주년을 돌려준다', () => {
    expect(getAnniversaryMarkers('2025-12-05', '2025-12-01', '2025-12-31').map(m => m.label)).toEqual(['만난 날']);
    expect(getAnniversaryMarkers('2025-12-05', '2026-12-01', '2026-12-31').map(m => m.label)).toEqual(['1주년']);
  });

  it('범위 밖이면 비어 있다', () => {
    expect(getAnniversaryMarkers('2027-01-10', '2026-12-01', '2026-12-31')).toEqual([]);
  });
});
