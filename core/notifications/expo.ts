// 알림 부품은 이 파일로만 쓴다(린트가 막는다). 부품은 불리는 순간 남은 푸시 토큰 등록을 읽으므로 그 앞에 비운다.
import './forgetPushToken';

export * from 'expo-notifications';
