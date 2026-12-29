import { Alert, AlertButton, Platform } from 'react-native';

/**
 * 시스템 알림창. 앱은 Alert 를 직접 부르지 않고 이것을 쓴다(ESLint 가 막는다).
 * Android 는 그대로 부르면 뒤로 가기를 눌러도 닫히지 않고, 단추를 주지 않은 창에 영어로 'OK' 라고 적는다.
 * 그래서 뒤로 가기와 창 밖 누르기를 그만두기(style: 'cancel')로 치고, 알리기만 하는 창에는 '확인'을 둔다.
 */
export function showAlert(...args: [title: string, message?: string | undefined, buttons?: AlertButton[]]): void {
  if (Platform.OS !== 'android') { Alert.alert(...args); return; }
  const [title, message, buttons = [{ text: '확인' }]] = args;
  const cancel = buttons.find(button => button.style === 'cancel');
  Alert.alert(title, message, buttons, { cancelable: true, onDismiss: () => { cancel?.onPress?.(); } });
}
