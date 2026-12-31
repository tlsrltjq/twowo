/** 라이트 판(firebase/firestore/lite)의 가짜. 같은 저장소를 본다. 라이트 판의 읽기는 늘 서버에 묻고, 끊기면 실패한다. */
import * as full from './firebase';

module.exports = { ...full, getDoc: full.getDocFromServer, getDocs: full.getDocsFromServer };
