import { requireOptionalNativeModule } from 'expo';

/**
 * 2026-12-29 전의 앱은 푸시 토큰을 등록했다. 그 표시는 앱을 지워도 키체인에 남고, 남아 있으면 알림 부품이 불리자마자 토큰을 새로 만들어 Expo 서버로 보낸다.
 * 그래서 부품보다 먼저 비운다(./expo.ts). 휴대폰은 부른 차례대로 처리하므로 끝나기를 기다리지 않아도 된다.
 * 부품의 끄는 함수(setAutoServerRegistrationEnabledAsync)는 null 을 넘기는데 iOS 쪽이 받지 않아서 직접 비운다.
 */
requireOptionalNativeModule<{ setRegistrationInfoAsync?: (info: string) => Promise<void> }>('NotificationsServerRegistrationModule')
  ?.setRegistrationInfoAsync?.('{}')?.catch(() => {});
