import { collection, doc, query, serverTimestamp, setDoc, where } from 'firebase/firestore';

import registry from '../../feature-registry/registry';
import type { AppFeature } from '../../feature-registry/types';
import { db } from '../config/firebase';
import { listenQuery } from '../firestore-hooks/listen';

export function getRegistry(): AppFeature[] {
  return registry;
}

// BR-L2: 켜고 끈 값을 저장한다. 한 번도 고르지 않은 기능은 켜진 것으로 본다(ADR-037).
export async function setFeatureEnabled(
  coupleId: string,
  featureId: string,
  enabled: boolean,
): Promise<void> {
  const ref = doc(db, 'featureSettings', `${coupleId}_${featureId}`);
  await setDoc(ref, { coupleId, featureId, enabled, updatedAt: serverTimestamp() });
}

// BR-L3: 커플이 고른 값을 실시간으로. 고르지 않은 기능은 결과에 없다.
export function subscribeFeatureSettings(coupleId: string, next: (settings: Record<string, boolean>) => void, fail?: (e: Error) => void): () => void {
  const q = query(collection(db, 'featureSettings'), where('coupleId', '==', coupleId));
  return listenQuery(q, d => d.data() as { featureId: string; enabled: boolean }, rows => next(Object.fromEntries(rows.map(r => [r.featureId, r.enabled]))), fail);
}

export type { AppFeature };
