// 통합 테스트에는 휴대폰이 없다. core/photos 가 사진을 휴대폰에 남길 때 쓰는 부품을 빈 것으로 바꾼다.
// react-native 는 files.ts 가 어느 휴대폰인지 물을 때 쓴다. Node 는 이 패키지를 읽지 못해, 바꾸지 않으면 core/photos 를 부르는 시험이 모두 멈춘다.
// 남길 사람을 정하지 않으면(settlePhotoFiles) 파일을 만지지 않으므로 속은 없어도 된다. 파일을 남기고 지우는 것은 단위 테스트가 본다.
jest.mock('expo-file-system', () => ({}));
jest.mock('react-native', () => ({}));
