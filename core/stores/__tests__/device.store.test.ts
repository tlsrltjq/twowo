import { migrateDevice } from '../device.store';

describe('이 휴대폰 설정 옮기기', () => {
  it('v0 → v1: 예전 기본 색(rose)만 새 기본 색으로 옮기고, 고른 색은 둔다', () => {
    expect(migrateDevice({ accentId: 'rose' }, 0)).toEqual({ accentId: 'orange' });
    expect(migrateDevice({ accentId: 'blue' }, 0)).toEqual({ accentId: 'blue' });
    expect(migrateDevice({ accentId: 'rose' }, 1)).toEqual({ accentId: 'rose' });
  });

  it('[BR-ST2] v1 → v2: 쓰던 밝기를 화면 모드로 옮긴다', () => {
    expect(migrateDevice({ accentId: 'blue', isDark: true }, 1)).toEqual({ accentId: 'blue', mode: 'dark' });
    expect(migrateDevice({ accentId: 'blue', isDark: false }, 1)).toEqual({ accentId: 'blue', mode: 'light' });
  });

  it('저장한 것이 없으면 기본값(기기 설정 따라가기)을 그대로 쓴다', () => {
    expect(migrateDevice(undefined, 0)).toEqual({});
    expect(migrateDevice({ accentId: 'blue', mode: 'system' }, 2)).toEqual({ accentId: 'blue', mode: 'system' });
  });
});
