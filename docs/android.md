# 안드로이드로 만들고, 시험하고, 출시하기

> 2026-12-29에 Windows PC에서 처음부터 해 보고 적었다. 확인한 곳은 Android 16과 10의 가상 휴대폰이고, 실제 휴대폰은 아직 보지 않았다.
> 이렇게 한 까닭은 [ADR-048](decisions.md), 화면을 만들 때 지킬 것은 [프론트엔드 룰북](../FRONTEND_RULES.md)의 "Android"에 있다.

- [준비물](#준비물)
- [가짜 서버로 화면 보기](#가짜-서버로-화면-보기)
- [출시용 파일 만들기](#출시용-파일-만들기)
- [출시용 파일 확인하기](#출시용-파일-확인하기)
- [속도](#속도)
- [사용자가 할 일](#사용자가-할-일)
- [막힐 때](#막힐-때)

## 준비물

| 무엇 | 확인한 버전 |
| --- | --- |
| JDK | 21 (17도 된다) |
| Android SDK | 플랫폼 36, build-tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1. 더 필요한 것(NDK 27.0.12077973, build-tools 35.0.0)은 첫 빌드 때 Gradle이 받는다 |
| 가상 휴대폰 | 시스템 이미지 `android-36`, `google_apis`, `x86_64`. 메모리 2GB로 켰다. 옛 휴대폰은 같은 종류의 `android-29`로 봤다 |
| 빈 메모리 | 빌드할 때 5GB 이상. 모자라면 가상 휴대폰을 끄고 빌드한다. 속도를 잴 때는 켜 둔 채로 4GB 이상. 가상 휴대폰은 2GB로 켜도 PC의 메모리를 4GB 가까이 쓴다 |

Windows에서는 Git Bash를 쓴다. `package.json`의 명령 몇 개가 `이름=값 명령` 꼴이라 다른 창에서는 되지 않는다.

`android/` 폴더는 저장소에 없다. `app.json`과 `plugins/`에서 만들어지므로 그 안을 직접 고치지 않는다. 처음이거나 `app.json`, `plugins/`, 패키지를 고쳤으면 다시 만든다.

```bash
npm ci
npx expo prebuild -p android --clean --no-install
```

## 가짜 서버로 화면 보기

운영 서버 대신 이 PC의 에뮬레이터와 가짜 계정으로 본다. 창 세 개를 쓴다.

```bash
# 1) 가짜 서버. firebase-tools 16부터는 Java 25가 필요해 15를 쓴다
npx firebase-tools@15 --config firebase.emulator.json emulators:start --only auth,firestore,storage --project demo-coupleapp

# 2) 지어낸 기록을 채우고 개발 서버를 켠다
node scripts/seed-emulator.mjs
EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1 npx expo start

# 3) 휴대폰을 켜 둔 채 이 PC의 서버들과 잇고 개발용 앱을 넣는다. 처음 만들 때는 오래 걸린다
for p in 8081 9098 8085 9198; do adb reverse tcp:$p tcp:$p; done
cd android && ./gradlew :app:installDebug -PreactNativeArchitectures=x86_64 --max-workers=4
```

- `adb reverse`는 휴대폰의 `127.0.0.1`을 이 PC로 이어 준다. 휴대폰을 껐다 켜면 다시 한다. 주소에 `10.0.2.2`를 적어도 되지만, Windows에서는 새로 이을 때마다 0.5초가 더 걸려 앱이 느려 보인다.
- USB로 이은 실제 휴대폰도 같은 방법으로 될 것이다. 아직 해 보지 않았다. 요즘 휴대폰은 `x86_64` 대신 `arm64-v8a`를 적는다.
- 가짜 계정의 이메일과 비밀번호는 `scripts/seed-emulator.mjs` 위쪽에 있다.
- 화면마다 볼 것은 [앱 직접 보기](../tasks/look-around.md)의 표와 같다.
- 개발용 앱은 켤 때마다 코드를 새로 받아 40초쯤 걸린다. 속도는 출시용 앱으로만 본다.

## 출시용 파일 만들기

1. **업로드 키를 만든다.** 사용자가 한 번만 한다. 비밀번호는 다른 사람이나 AI에게 알리지 않는다. 저장소 밖에 두고 따로 복사해 둔다.

   ```bash
   keytool -genkeypair -storetype PKCS12 -keystore twowo-upload.jks -alias twowo -keyalg RSA -keysize 2048 -validity 10000
   ```

2. **키의 자리를 Gradle에 알린다.** 사용자 폴더의 `.gradle/gradle.properties`(이 PC에서는 `C:\dev\android-sdk\gradle-home\gradle.properties`)에 네 줄을 적는다. 저장소에는 적지 않는다. 폴더는 `/`로 나눈다.

   ```properties
   TWOWO_UPLOAD_STORE_FILE=C:/Users/이름/keys/twowo-upload.jks
   TWOWO_UPLOAD_STORE_PASSWORD=비밀번호
   TWOWO_UPLOAD_KEY_ALIAS=twowo
   TWOWO_UPLOAD_KEY_PASSWORD=비밀번호
   ```

   적지 않으면 시험용 키로 서명하고 `[twowo] TWOWO_UPLOAD_* 가 없어 …`라고 알린다. 그 파일은 휴대폰에 깔아 볼 수는 있지만 Play 스토어가 받지 않는다.

3. **`.env`에 운영 값을 둔다.** Mac의 것과 같은 파일이다. `EXPO_PUBLIC_APP_ENV`는 `production`으로 한다. 이 값은 앱 안에 그대로 들어간다.

4. **만든다.** 배포용 묶음에 알려진 문제가 없는지 먼저 본다(ADR-045).

   ```bash
   npm run check:release
   cd android
   export SENTRY_DISABLE_AUTO_UPLOAD=true   # Sentry에 소스맵을 올리지 않을 때
   ./gradlew :app:bundleRelease -PreactNativeArchitectures=arm64-v8a,x86_64 --max-workers=4   # 스토어에 올릴 AAB
   ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=4        # 휴대폰에 바로 깔 APK
   ```

   - AAB: `android/app/build/outputs/bundle/release/app-release.aab`
   - APK: `android/app/build/outputs/apk/release/app-release.apk`
   - 요즘 휴대폰의 칩은 `arm64-v8a`다. 아주 오래된 32비트 휴대폰까지 받으려면 `-PreactNativeArchitectures`를 빼고 만든다. 더 오래 걸리고 커진다. 이렇게는 아직 만들어 보지 않았다.

스토어에 새로 올릴 때마다 `app.json`의 `android.versionCode`를 1씩 올리고 `prebuild`를 다시 한다. 같은 번호는 다시 올릴 수 없다.

줄이는 일은 두 가지이고 서로 다르다.

- **자바·코틀린 코드와 그림**: 저절로 줄어든다(R8, `plugins/withAndroidShrinking.js`). 앱이 작아진다. 이 때문에 Gradle이 메모리를 4GB까지 쓴다.
- **자바스크립트(`minify`)**: 켜지 않는다. 켜면 받은 사람이 모두 로그인하지 못한다(ADR-045).

줄이기는 이름으로 찾아 쓰는 코드를 잘못 뺄 수 있고, 개발용 앱에서는 드러나지 않는다. 패키지를 올리거나 네이티브 설정을 고쳤으면 출시용 앱으로 카메라, 사진 고르기, 알림, 내보내기를 다시 눌러 본다. 네이티브 오류의 `code`도 이름이 바뀌어 나오므로(`ERR_PICKER_CANCELLED`가 `ERR_R`로) 코드에서 그 값으로 가르지 않는다.

## 출시용 파일 확인하기

```bash
B=$ANDROID_HOME/build-tools/36.0.0
APK=android/app/build/outputs/apk/release/app-release.apk
java -jar $B/lib/apksigner.jar verify --print-certs $APK    # 누구의 키로 서명했는지
$B/zipalign -c -P 16 -v 4 $APK | tail -1                    # 16KB 페이지
$B/aapt2 dump badging $APK | grep -E "targetSdk|versionCode|uses-permission"
adb install -r $APK                                         # 깔아서 켜 본다
```

AAB는 [bundletool](https://developer.android.com/tools/bundletool)의 `validate`와 `dump config`로 본다.

2026-12-29에 시험용 키로 만든 두 파일은 이랬다. 30일에 사진 보관까지 넣은 코드(`dc453f3`)로 다시 만든 것도 같았다. 켜기는 Android 16에서만, 받는 크기는 다시 보지 않았다.

| 무엇 | 결과 |
| --- | --- |
| 서명 | 시험용 키의 이름이 나온다. 업로드 키로 만들었으면 그 키의 이름이 나와야 한다 |
| 크기 | APK 77MB(`arm64-v8a`와 `x86_64`를 함께 넣음), AAB 57MB. 스토어에서 받으면 26MB쯤 |
| 버전 | `versionCode` 1, 1.0.0. Android 7.0(API 24)부터 깔리고 대상 API는 36 |
| 묻는 권한 | 카메라와 알림. 사진첩·마이크·위치 권한은 없다. 저장 공간 권한은 Android 12까지만 |
| 16KB 페이지 | 라이브러리 58개 모두 맞는다 |
| 켜기 | 새로 깐 Android 16과 Android 10 가상 휴대폰에서 첫 화면까지 켜진다 |

- 두 파일을 처음부터 만들면 이 PC에서 29분, 코드만 고친 뒤에는 8분 걸렸다.
- `arm64-v8a`만 넣은 APK는 49MB였다. 가상 휴대폰은 `x86_64`라 이 파일은 만들어지는 것까지만 봤다.
- 출시용 앱은 이 PC의 가짜 서버에 붙지 않는다. 화면은 개발용 앱으로 보고, 속도와 출시용에서만 생기는 문제는 아래의 시험용 앱으로 본다.

### 시험용 앱

출시용과 똑같이 만들되 가짜 서버에 붙는 앱이다. 출시용은 `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST`를 무시하고 암호화하지 않은 주소(`http`)도 막으므로, 그 둘을 잠시 푼다. **나눠 주지 않고 커밋하지 않는다.** 가짜 서버를 켜고 기록을 채우는 것은 [위](#가짜-서버로-화면-보기)와 같다.

```bash
# 1) 두 가지를 잠시 푼다
sed -i 's/= __DEV__ ? process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST : undefined;/= process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;/' core/config/firebase.ts
sed -i 's/<application /<application android:usesCleartextTraffic="true" /' android/app/src/main/AndroidManifest.xml
git diff --stat core/config/firebase.ts        # 한 줄이 바뀌었다고 나와야 한다

# 2) 만들어 깐다
export SENTRY_DISABLE_AUTO_UPLOAD=true EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1
(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64 --max-workers=4)
for p in 9098 8085 9198; do adb reverse tcp:$p tcp:$p; done
adb install -r android/app/build/outputs/apk/release/app-release.apk

# 3) 다 보면 되돌린다
adb uninstall com.shingiseop.twowo
git checkout -- core/config/firebase.ts
sed -i 's/ android:usesCleartextTraffic="true"//' android/app/src/main/AndroidManifest.xml
unset EXPO_PUBLIC_APP_ENV EXPO_PUBLIC_FIREBASE_EMULATOR_HOST
```

- 지어낸 계정으로 로그인되면 가짜 서버에 붙은 것이다. 이때는 `firebase.ts`가 접속 정보를 통째로 가짜(`demo-coupleapp`)로 바꾸므로, 붙지 못해도 운영 서버로 가지 않는다.
- `EXPO_PUBLIC_APP_ENV=development`는 시험하다 난 오류가 실제 Sentry로 가지 않게 한다.
- `prebuild` 뒤 처음 만들 때는 이 PC에서 16분 걸렸다. 빌드 명령에 `-x lintVitalAnalyzeRelease -x lintVitalRelease`를 더하면 출시용 검사를 건너뛰어 줄어든다. 시험용에만 쓴다.
- 되돌린 뒤 다시 만든 출시용 앱의 묶음에는 `127.0.0.1`이 한 번도 없어야 한다: `unzip -p <APK> assets/index.android.bundle | grep -a -c 127.0.0.1`이 `0`.

## 속도

**가상 휴대폰의 값이고 실제 휴대폰의 값이 아니다.** 서버도 이 PC의 가짜 서버다. [시험용 앱](#시험용-앱)을 화면 녹화로 쟀고, PC의 남은 메모리가 4GB 이상일 때의 값만 썼다. 고치기 전(`1904b97`)과 지금의 앱을 번갈아 깔며 네 번씩(탭은 세 번씩) 재서 가운데 값을 적었다.

**느린 길**은 서버까지 가고 오는 데 0.04초씩 더 걸리고 1초에 20메가비트만 받게 한 것이다. 이동통신에 가깝다.

| 무엇 | 고치기 전 | 지금 | 느린 길: 고치기 전 | 느린 길: 지금 |
| --- | --- | --- | --- | --- |
| 켜서 오늘 탭의 글이 보일 때까지 | 3.1초 | 2.8초 | 3.7초 | 3.5초 |
| 켜서 사진과 기록까지 다 찰 때까지 | 5.6초 | 4.7초 | 6.5초 | 5.7초 |
| 켜서 첫 화면까지(로그인 전) | | 2.4초 | | |
| 깔고 처음 켜서 첫 화면까지 | | 3.2초 | | |
| 탭을 처음 열어 화면이 바뀔 때까지 | 0.4초 | 0.3초 | | |
| 채팅을 처음 열어 다 찰 때까지 | 1.4초 | 1.0초 | | |
| 캘린더를 처음 열어 다 찰 때까지 | 1.6초 | 0.9초 | | |
| 우리를 처음 열어 다 찰 때까지 | 3.2초 | 1.9초(1.0~2.8) | | |
| 열어 본 탭으로 돌아갈 때 | 0.2초 | 0.2초 | | |
| 채팅 넘기기: 제때 그리지 못한 장면 | | 1~5% | | |
| 사진 목록 넘기기: 제때 그리지 못한 장면 | | 2~3% | | |
| 기록 내보내기(작은 사진 120장쯤) | 20초 | 9초 | | |

빈칸은 재지 않은 것이다.

**사진이 많은 기록 내보내기**(2026-12-30, 느린 길이 아니다). 찍은 사진과 크기가 비슷한 지어낸 사진으로 쟀고, 저장한 파일은 기록과 사진이 서버와 모두 같았다. 고치기 전에는 사진이 스물몇 장만 넘어도 되지 않았다. 작은 사진의 9초는 그대로다.

| 사진 | 파일의 크기 | 모으기 | 고른 폴더로 옮기기 | 앱이 쓴 메모리: 누르기 전 | 가장 많을 때 |
| --- | --- | --- | --- | --- | --- |
| 113장 | 30MB | 21초 | 4초 | 398MB | 476MB |
| 513장 | 198MB | 1분 57초 | 23초 | 398MB | 870MB |

메모리는 파일을 따라 계속 늘지 않는다. 100MB쯤 적은 뒤로는 660~870MB를 오르내리고, 휴대폰이 달라고 하면 510MB까지 내려간다. 모으는 시간은 거의 다 사진을 받는 시간이다. 2026-12-31에 읽는 방법을 바꾼 뒤로는([ADR-050](decisions.md)) [다시 재지 않았다](../tasks/screens-checked.md#안드로이드에서-다시-볼-것). iPhone에서는 시간과 메모리가 모두 줄었다.

**한 번 본 사진을 휴대폰에 남기기 전과 뒤** ([ADR-049](decisions.md)). 큰 사진 한 장이 글자로 39만 자쯤인 지어낸 기록에서, 같은 사진들을 한 번 보고 앱을 껐다 켠 뒤 오늘 → 캘린더 → 우리 → 사진 크게 보기 → 다음 사진으로 넘기기를 했다. 앞뒤로 아홉 번씩, 느린 길은 다섯 번씩이고 가운데 값이다.

| 무엇 | 남기기 전 | 남긴 뒤 | 느린 길: 남기기 전 | 느린 길: 남긴 뒤 |
| --- | --- | --- | --- | --- |
| 서버에서 다시 읽은 큰 사진 | 8장 | 0장 | 7장 | 0장 |
| 서버에서 다시 읽은 달력 칸의 작은 사진 | 7장 | 0장 | 7장 | 0장 |
| 받은 크기 | 5.2MB | 1.8MB | 4.8MB | 1.8MB |
| 켜서 커버의 큰 사진이 선명해질 때까지 | 4.5초 | 3.4초 | 5.6초 | 3.9초 |
| 그 가운데 오늘 탭이 열린 뒤에 기다린 몫 | 1.7초 | 0.4초 | 2.1초 | 0.4초 |
| 캘린더를 열어 칸의 사진이 다 나올 때까지 | 0.9초 | 0.6초 | 1.4초 | 0.7초 |
| 사진을 눌러 선명해질 때까지 | 0.7초 | 0.4초 | 0.9초 | 0.4초 |
| 다음 사진으로 넘겼을 때 가장 오래 기다린 것 | 0.7초 | 바로 | 0.9초 | 바로 |

- 남은 1.8MB는 글, 그리고 대화와 앨범 목록에 든 작은 사진이다. 문서 안에 들어 있어 문서와 함께 온다.
- 빨라진 까닭: 켤 때 서로 기다리며 읽던 것을 함께 읽게 했고, 사진이 천천히 나타나던 것을 없앴고, 한 번 본 사진을 다시 받지 않는다. 자바·코틀린 코드를 줄인 것(R8)은 앱을 작게 할 뿐 켜는 시간은 그대로였다.
- **켤 때 서버에 연결을 확인하는 데** 0.3초, 느린 길에서 0.8초가 든다. 그동안 시작 그림이 보인다. 인터넷이 없으면 기다리지 않고 마지막으로 확인한 연결로 바로 들어가고, 서버의 답이 늦으면 3초까지만 기다린다(`core/auth/session.ts`의 `SLOW_CHECK_MS`). 재기만 하고 고치지 않았다.
- **채팅을 처음 열면** 최근 50개를 한꺼번에 받는다. 그 안에 사진이 두 장이면 0.14MB에 0.6초(느린 길 0.7초), 스무 장이면 1.2MB에 1.1초(느린 길 1.2초)다. 작은 사진이 대화 문서에 들어 있어서다([ADR-043](decisions.md)). 재기만 하고 고치지 않았다.
- 우리 탭은 사진 묶음과 여러 기록을 서버에서 읽느라 가장 늦게 찬다. 화면이 먼저 나오고 뒤이어 채워지므로 두었다. 실제 휴대폰에서도 답답하면 여기부터 고친다.
- **사진 보내기는 가상 휴대폰에서만 크게 느리다.** 채팅에 한 장을 보내면 줄이는 데 0.3~0.7초, 서버에 저장하는 데 3.6초(글자로 10만 자)에서 11초(33만 자)가 걸렸다. React Native 0.85.3이 보낼 내용을 한 바이트씩 쓰며 그때마다 시각을 읽는데(`ProgressRequestBody.kt`), 이 가상 휴대폰은 시각을 한 번 읽는 데 0.023밀리초가 든다. 시각만 읽지 않게 하고 같은 일을 시키면 10만 바이트에 0.004초였다. 실제 휴대폰은 시각을 훨씬 빨리 읽으므로 이렇게 느리지 않을 것으로 보지만 재 보지는 않았다. 켤 때 보내는 13KB에도 많게는 0.4초쯤이 들고, 위의 켜는 시간에 섞여 있다.

## 사용자가 할 일

### 먼저 정할 것: 어떻게 나눠 쓸까

| 길 | 드는 것 | 이런 때 |
| --- | --- | --- |
| **APK를 바로 깔기** | 없음 | 둘만 쓴다. 고칠 때마다 파일을 다시 받아 깐다 |
| **Play 내부 테스트** | [25달러 한 번, 신분 확인](https://support.google.com/googleplay/android-developer/answer/6112435) | 둘만 쓰되 업데이트는 저절로 되게 하고 싶다 |
| **Play 공개 출시** | 위에 더해 [테스터 12명이 14일 이어서](https://support.google.com/googleplay/android-developer/answer/14151465) 써야 한다(2023-11-13 뒤에 만든 개인 계정) | 다른 사람도 받게 한다 |

**추천: APK를 바로 깔아 며칠 써 보고, 불편하면 내부 테스트로 옮긴다.** 둘이 쓰는 앱이라 공개 출시까지는 필요 없다.

- 아이폰과 달리 바로 깐 앱도 7일 뒤에 막히지 않는다.
- 바로 깐 앱과 스토어의 앱은 서명이 달라, 옮길 때 한 번 지우고 다시 깐다. 스토어의 앱은 [구글이 맡은 키](https://support.google.com/googleplay/android-developer/answer/9842756)로 서명하기 때문이다. 기록은 서버에 있어 다시 로그인하면 된다.
- 스토어를 거치지 않은 앱은 구글이 [개발자 확인](https://developer.android.com/developer-verification/guides/faq)을 거치게 바꾸는 중이다. 2026년 9월 30일부터 브라질·인도네시아·싱가포르·태국에서 시작했고 그 밖의 나라는 2027년 이후다. 한국의 날짜는 아직 나오지 않았다.

### 어느 길이든

- [ ] **운영 서버에 규칙과 인덱스를 올린다.** 하지 않으면 새 앱의 주요 기능이 거절된다. 아이폰과 같은 일이고 한 번만 하면 된다([배포 전 확인](../tasks/deploy-check.md)).
- [ ] **업로드 키를 만들고 따로 복사해 둔다.** [위 1~2번](#출시용-파일-만들기)
- [ ] **`.env`를 빌드할 컴퓨터에 둔다.** 이 PC에는 아직 없다.
- [ ] **실제 휴대폰에서 본다.** [가상 휴대폰으로는 알 수 없는 것](#실제-휴대폰에서만-알-수-있는-것)

### Play 내부 테스트까지

1. [ ] [Play Console](https://play.google.com/console)에 가입한다. 25달러를 한 번 내고, 신분증과 안드로이드 휴대폰으로 [본인 확인](https://support.google.com/googleplay/android-developer/answer/6112435)을 한다.
2. [ ] 앱을 만든다. 이름은 [30자까지](https://support.google.com/googleplay/android-developer/answer/9859152)이고, 연락받을 이메일이 필요하다. 패키지 이름 `com.shingiseop.twowo`는 한 번 올리면 바꾸거나 다시 쓸 수 없다.
3. [ ] 테스트 → 내부 테스트에서 AAB를 올리고, 두 사람의 구글 계정을 테스터로 넣은 뒤 링크를 받아 휴대폰에서 연다. [심사 없이 100명까지](https://support.google.com/googleplay/android-developer/answer/9845334) 되고, 처음 링크는 몇 시간 걸릴 수 있다.

내부 테스트만 할 때는 [데이터 보안 양식](https://support.google.com/googleplay/android-developer/answer/10787469)을 내지 않아도 된다.

### 공개 출시까지 가려면 더 필요한 것

| 무엇 | 지금 |
| --- | --- |
| [비공개 테스트 12명, 14일](https://support.google.com/googleplay/android-developer/answer/14151465) | 사람을 모아야 한다. 내부 테스트는 여기에 들어가지 않는다 |
| [개인정보 처리방침 웹 주소](https://support.google.com/googleplay/android-developer/answer/9859455) | 앱 안에만 있다. 누구나 여는 웹 페이지가 필요하다 |
| [계정 삭제를 부탁할 웹 주소](https://support.google.com/googleplay/android-developer/answer/13327111) | 앱 안의 계정 삭제는 있다. 앱 없이 부탁할 웹 페이지가 더 필요하다 |
| [심사용 로그인 계정](https://support.google.com/googleplay/android-developer/answer/9859455) | 운영 서버에 두 사람이 이어진 계정을 만들어야 한다 |
| [데이터 보안 양식](https://support.google.com/googleplay/android-developer/answer/10787469) | 이메일, 이름, 사진, 메시지, 오류 기록을 모은다고 적는다. Firebase가 저절로 모으는 것은 [Firebase의 표](https://firebase.google.com/docs/android/play-data-disclosure)를 본다. Sentry는 아직 확인하지 않았다 |
| [스토어 그림과 글](https://support.google.com/googleplay/android-developer/answer/9866151) | 아이콘 512×512 PNG, 대표 그림 1024×500, 화면 사진 2장 이상, 짧은 설명 80자, 자세한 설명 4,000자 |
| 콘텐츠 등급, 대상 연령, 광고 여부 | 앱 콘텐츠에서 답한다. 광고는 없다 |

기술 기준은 지금 빌드로 맞는다.

| 기준 | 지금 앱 |
| --- | --- |
| [대상 API 36 이상](https://support.google.com/googleplay/android-developer/answer/11926878) (2026년 8월 31일부터) | 36 |
| [16KB 페이지](https://developer.android.com/guide/practices/page-sizes) ([2027년 2월 1일부터는 없으면 올릴 수 없다](https://support.google.com/googleplay/android-developer/answer/17492799)) | 맞는다. 라이브러리 58개(`arm64-v8a`, `x86_64`)와 AAB의 설정(`PAGE_ALIGNMENT_16K`)을 확인했다 |
| [자바·코틀린 코드가 10MB를 넘으면 줄이기·이름 바꾸기·다듬기를 저마다 25% 이상](https://support.google.com/googleplay/android-developer/answer/18852573) (2027년 2월 15일부터) | 셋 다 켰다. 몇 퍼센트인지는 AAB를 올린 뒤 Play Console의 App Bundle 탐색기에서 본다 |
| [사진첩 권한은 고르기 창으로 부족할 때만](https://support.google.com/googleplay/android-developer/answer/14115180) | 쓰지 않는다 |

### 실제 휴대폰에서만 알 수 있는 것

- [ ] 카메라로 밥 사진을 찍어 올리기. 세로로 찍은 사진이 바로 서 있는지. 가상 휴대폰에서는 카메라 패키지가 진짜로 찍지 않아 확인하지 못했다
- [ ] 진동의 느낌: 하트, 고르기, 저장, 지우기
- [ ] 알림이 오는 때. 안드로이드는 정한 시각에서 한 시간까지 늦을 수 있다([알림 명세](specs/notifications.md))
- [ ] 쓰는 자판(삼성 키보드 등)에서 글 칸이 가려지지 않는지
- [ ] 화면 아래에 단추 세 개가 있는 설정에서 시트와 채팅 입력
- [ ] 속도: 켜기, 탭 바꾸기, 채팅과 사진 넘기기
- [ ] 사진 한 장을 보내는 데 걸리는 시간. 가상 휴대폰의 4~11초는 [가상 휴대폰의 탓](#속도)이다. 와이파이에서 3초가 넘으면 고칠 것이다
- [ ] 화면 읽기(TalkBack)로 오늘 탭과 채팅
- [ ] 갤럭시의 어두운 화면에서 달력과 확인 창의 색

## 막힐 때

| 이런 때 | 이렇게 |
| --- | --- |
| 빌드가 메모리 부족으로 죽거나 `minifyReleaseWithR8`에서 끝나지 않음 | 가상 휴대폰과 개발 서버를 끄고 다시 한다. 그래도 모자라면 `-Dorg.gradle.jvmargs="-Xmx3g -XX:MaxMetaspaceSize=768m -XX:+UseSerialGC" -Pkotlin.compiler.execution.strategy=in-process`를 더한다. 2GB로는 줄이기가 10분이 넘어도 끝나지 않았다 |
| `firebase-tools`가 Java 버전을 탓하며 켜지지 않음 | `npx firebase-tools@15` |
| 앱이 `INSTALL_FAILED_UPDATE_INCOMPATIBLE`이라며 깔리지 않음 | 다른 키로 서명한 이 앱이 이미 깔려 있다. `adb uninstall com.shingiseop.twowo`로 지우고 다시 깐다. 로그인부터 다시 한다 |
| 코드를 고쳤는데 가상 휴대폰은 예전 화면 | 개발 서버와 끊기면 옛 코드로 남는다. 앱을 완전히 껐다 켠다 |
| 화면 아래에 검은 띠 | 개발용 앱에만 나오는 경고다. 오른쪽 X를 누른다 |
| 화면을 녹화하는 동안 누름이 가끔 사라지거나 길게 누름이 됨 | 가상 휴대폰은 녹화하면 그리기가 0.5~2초씩 멈출 때가 있다. 224번에 2번이었고, 녹화를 끄고는 260번에 한 번도 없었다 |
| `adb shell input swipe`로는 사진이 다음 장으로 넘어가지 않을 때가 있음 | 도구의 문제다. 움직임을 하나 보낼 때마다 앱이 끝내기를 기다려 손가락보다 느려진다. 400ms로 하거나, 가상 휴대폰의 콘솔로 손가락처럼 보낸다. 그렇게 하면 120~250ms에서 24번 모두 넘어갔다 |
| 찍은 사진이 까맣게 올라감 | 가상 휴대폰에서만 그렇다. 카메라 패키지(`expo-camera`)가 가상 휴대폰에서는 시각만 적힌 검은 그림을 준다. 사진은 앨범에서 고른다 |
| `prebuild`가 `build.gradle 에서 … 찾지 못했습니다`라고 함 | Expo를 올리면서 틀이 바뀐 것이다. 말머리에 적힌 `plugins/`의 파일을 새 틀에 맞춘다 |
| 글자로 화면을 찾는 도구가 한국어를 못 찾음 | `Text`가 낱말 안에 보이지 않는 이음표를 넣는다. 이름(content-desc)으로 찾는다 |
| 자판을 띄운 화면을 찍어 나누려 함 | 가상 휴대폰은 PC와 클립보드를 나눠 쓴다. 추천 줄에 PC에서 복사한 글이 보일 수 있으니 확인하고 나눈다 |
