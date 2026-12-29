import { Platform } from 'react-native';

export const colors = {
  bg: {
    base: '#FFFFFF',
    surface: '#FFFFFF',
    subtle: '#F5F5F5',
  },
  text: {
    primary: '#111111',
    secondary: '#5C5C5C',
    muted: '#8A8A8A',
    inverse: '#FFFFFF',
  },
  accent: {
    primary: '#F2603A',
    ink: '#C4421C',
    coral: '#F59A80',
    warm: '#F2B544',
    calm: '#A3B8C2',
  },
  border: {
    subtle: '#EBEBEB',
    strong: '#D6D6D6',
  },
  status: {
    success: '#3F8F5B',
    warning: '#D9902B',
    danger: '#D64545',
  },
  overlay: 'rgba(17,17,17,0.4)',
} as const;

/**
 * 굵기는 글꼴 파일이 이미 가지고 있다(Pretendard-Bold). Android 는 700 부터 '글꼴이름_bold' 라는 다른 글꼴을 찾다가,
 * 없으면 휴대폰의 기본 글꼴로 그린다. 그 아래로 적으면 이 파일 그대로 그린다.
 */
const BOLD = Platform.OS === 'android' ? '600' as const : '700' as const;

/** Android 는 글자 사이를 띄운 글의 폭을 모자라게 잴 때가 있다. 자리가 넉넉해도 마지막 낱말이 다음 줄로 떨어져 띄우지 않는다. */
const SPACED = Platform.OS === 'android' ? {} : { letterSpacing: 0.2 };

/** 크기 기준은 docs/specs/redesign.md 의 "크기" 표. 화면에서는 숫자를 직접 쓰지 않는다. */
export const typography = {
  /** 함께한 일수, 초대 코드 같은 큰 숫자. 화면당 한 번만. */
  display:  { fontSize: 34, lineHeight: 42, fontWeight: BOLD, fontFamily: 'Pretendard-Bold' },
  /** 화면 제목 */
  title1:   { fontSize: 22, lineHeight: 30, fontWeight: BOLD, fontFamily: 'Pretendard-Bold' },
  /** 화면의 주인공 문장, 상세 제목 */
  title2:   { fontSize: 20, lineHeight: 28, fontWeight: '600' as const, fontFamily: 'Pretendard-SemiBold' },
  /** 크게 쓰는 한 줄 입력, 머리말 이름 */
  title3:   { fontSize: 17, lineHeight: 24, fontWeight: '600' as const, fontFamily: 'Pretendard-SemiBold' },
  body:     { fontSize: 15, lineHeight: 22, fontWeight: '400' as const, fontFamily: 'Pretendard-Regular' },
  bodyBold: { fontSize: 15, lineHeight: 22, fontWeight: '600' as const, fontFamily: 'Pretendard-SemiBold' },
  caption:  { fontSize: 13, lineHeight: 18, fontWeight: '400' as const, fontFamily: 'Pretendard-Regular' },
  tiny:     { fontSize: 11, lineHeight: 15, fontWeight: '500' as const, fontFamily: 'Pretendard-Medium' },
  button:   { fontSize: 15, lineHeight: 20, fontWeight: '600' as const, fontFamily: 'Pretendard-SemiBold' },
  /** 섹션 머리말. 카드 대신 이 라벨 + 구분선으로 영역을 나눈다. */
  label:    { fontSize: 12, lineHeight: 17, fontWeight: '600' as const, fontFamily: 'Pretendard-SemiBold', ...SPACED },
} as const;

/** 휴대폰의 글자 크기를 몇 배까지 따라갈지. 자리가 정해진 글자(머리말, 알약, 달력 칸)는 덜 커진다. */
export const textScale = { body: 2, tight: 1.4 } as const;

/** 글자가 아닌 것의 크기 */
export const size = {
  /** 누르는 영역의 최소 크기 */
  touch: 44,
  /** 목록 한 줄 높이 */
  row:   54,
  /** 목록의 사진 썸네일 */
  thumb: 40,
  /** 아래 탭 막대. 시스템 자리(홈 막대나 단추)는 따로 더한다. */
  tabBar: 49,
  /** 오늘 탭 커버 사진 높이 */
  cover: 216,
  /** 채팅 사진의 가로. 세로는 4:3 */
  chatPhoto: 200,
  /** 프로필: 겹친 두 개 · 목록과 머리말 · 커버가 없을 때 · 프로필 고치기 */
  avatar: { sm: 28, md: 32, lg: 56, xl: 96 },
  /** 아이콘: 줄 안 · 탭과 머리말 */
  icon: { sm: 16, md: 20, lg: 24 },
  /** 내 차례이거나 새로 온 것을 알리는 점 */
  dot: 7,
} as const;

export const space = {
  0:  0,
  1:  4,
  2:  8,
  3:  12,
  4:  16,
  5:  20,
  6:  24,
  8:  32,
  10: 40,
  12: 48,
} as const;

export const radius = {
  sm:   4,
  md:   6,
  lg:   10,
  xl:   14,
  pill: 999,
} as const;

/** 구분선 두께. 카드 테두리 대신 목록 사이에 쓴다. */
export const hairline = 0.5 as const;

/** 프로필 사진이 없을 때 이름 첫 글자를 올리는 원. 포인트 색과 겹치지 않는 차분한 두 색. */
export const avatarTones = ['#64798A', '#6B8573'] as const;

/** 사진 위의 흰 글씨가 읽히도록 덧대는 어두운 막. 사진 위에서는 테마와 무관하다. */
export const scrim = { clear: 'rgba(0,0,0,0)', soft: 'rgba(0,0,0,0.28)', strong: 'rgba(0,0,0,0.6)' } as const;

/** 순수 흰색 — 스위치 손잡이처럼 테마와 무관하게 흰색이어야 하는 곳에만. */
export const white = '#FFFFFF' as const;

/** 순수 검정 — shadowColor, 풀스크린 오버레이 배경 등에만 사용. 일반 텍스트/배경은 colors.text.* 사용. */
export const black = '#000000' as const;

export const shadow = {
  sm: {
    shadowColor: '#000000',
    shadowOpacity: 0.03,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  md: {
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  lg: {
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
} as const;
