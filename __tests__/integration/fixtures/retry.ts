// Firestore 에뮬레이터는 조회 여러 개가 한 연결로 한꺼번에 오갈 때 가끔 어긋난 바이트를 보낸다
// ("Received message larger than max", 뒤이어 CANCELLED 나 이미 지운 문서를 다시 지우려는 거절). 보내는 쪽에서 이미 어긋나 있어
// 우리 코드나 규칙과 상관없이 아무 테스트에서나 난다. 그래서 두 번까지 다시 돌리고, 앞선 실패는 기록에 남긴다. 진짜 실패는 세 번 다 실패한다.
// 테스트가 쓰는 연결은 beforeAll 이 아니라 beforeEach 나 테스트 안에서 연다. 어긋난 답을 받은 연결은 SDK 가 30~90초를 쉰 뒤에야 다시 이어서,
// 그 연결을 이어 쓰면 다시 돌린 것도 30초를 넘겨 실패한다.
jest.retryTimes(2, { logErrorsBeforeRetry: true });
