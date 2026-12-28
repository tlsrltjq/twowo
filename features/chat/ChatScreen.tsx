import * as ImagePicker from 'expo-image-picker';
import { ImageIcon, RefreshCw, Send } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePartnerProfile } from '../../core/couple';
import { PhotoImage } from '../../core/photos/PhotoImage';
import { useAuthStore } from '../../core/stores/auth.store';
import { useTodayKST } from '../../core/utils/useToday';
import { Spinner } from '../../design-system/Spinner';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, space, typography } from '../../design-system/tokens';
import { formatDateLabel, getDateKey } from './helpers';
import { FailedText, Message, PendingImage, sendImageMessage, sendMessage } from './index';
import { useChatMessages } from './useChatMessages';

function formatTime(date: Date | null): string {
  if (!date) return '';
  return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
}

// ─── list items ───────────────────────────────────────────────────────────────

type MsgItem  = { type: 'msg';     key: string; data: Message };
type SepItem  = { type: 'sep';     key: string; label: string };
type PendItem = { type: 'pending'; key: string; data: PendingImage };
type FailItem = { type: 'failed';  key: string; data: FailedText };
type ListItem = MsgItem | SepItem | PendItem | FailItem;

function buildItems(messages: Message[]): (MsgItem | SepItem)[] {
  const items: (MsgItem | SepItem)[] = [];
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]!;
    items.push({ type: 'msg', key: msg.id, data: msg });

    // After the last message in a date group, add a separator above that group
    const isLastInGroup =
      i === messages.length - 1 ||
      getDateKey(msg.createdAt) !== getDateKey(messages[i + 1]!.createdAt);

    if (isLastInGroup && msg.createdAt) {
      items.push({
        type: 'sep',
        key: `sep-${getDateKey(msg.createdAt)}`,
        label: formatDateLabel(msg.createdAt),
      });
    }
  }
  return items;
}

// ─── component ────────────────────────────────────────────────────────────────

export default function ChatScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const { user, coupleId } = useAuthStore();
  const { partnerName } = usePartnerProfile(coupleId, user?.uid ?? null);
  const today = useTodayKST(); // 자정이 지나면 '오늘' 구분선을 다시 그린다
  const { messages, status, older, loadOlder, retry } = useChatMessages(coupleId);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [failedTexts, setFailedTexts] = useState<FailedText[]>([]);
  const [inputText, setInputText]     = useState('');
  const draft = useRef('');

  const changeDraft = useCallback((text: string) => {
    draft.current = text;
    setInputText(text);
  }, []);

  // 텍스트 전송. 오프라인이면 서버 응답이 오지 않으므로 기다리지 않는다.
  const submitText = useCallback((text: string) => {
    if (!coupleId || !user) return;
    sendMessage(coupleId, user.uid, text).catch(() => {
      const tempId = `failed-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setFailedTexts(prev => [{ tempId, coupleId, senderId: user.uid, text }, ...prev]);
    });
  }, [coupleId, user]);

  const handleSend = useCallback(() => {
    const text = draft.current.trim();
    if (!text) return;
    changeDraft('');
    submitText(text);
  }, [changeDraft, submitText]);

  const handleResend = useCallback((failed: FailedText) => {
    setFailedTexts(prev => prev.filter(f => f.tempId !== failed.tempId));
    submitText(failed.text);
  }, [submitText]);

  // 이미지 선택 + 업로드
  const handlePickImage = useCallback(async () => {
    if (!coupleId || !user) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('권한 필요', '사진 접근 권한이 필요해요');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 1,
    });
    if (result.canceled || !result.assets[0]) return;

    const localUri = result.assets[0].uri;
    const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const addPending = (status: PendingImage['status']) =>
      setPendingImages(prev => {
        const next = prev.filter(p => p.tempId !== tempId);
        return status === 'uploading'
          ? [{ tempId, coupleId, senderId: user.uid, localUri, status }, ...next]
          : [...next, { tempId, coupleId, senderId: user.uid, localUri, status }];
      });

    addPending('uploading');
    try {
      await sendImageMessage(coupleId, user.uid, localUri, tempId);
      setPendingImages(prev => prev.filter(p => p.tempId !== tempId));
    } catch {
      addPending('failed');
    }
  }, [coupleId, user]);

  // 실패 이미지 재시도
  const handleRetry = useCallback(async (pending: PendingImage) => {
    if (!coupleId || !user || pending.coupleId !== coupleId || pending.senderId !== user.uid) return;
    setPendingImages(prev =>
      prev.map(p => p.tempId === pending.tempId ? { ...p, status: 'uploading' } : p)
    );
    try {
      await sendImageMessage(coupleId, user.uid, pending.localUri, pending.tempId);
      setPendingImages(prev => prev.filter(p => p.tempId !== pending.tempId));
    } catch {
      setPendingImages(prev =>
        prev.map(p => p.tempId === pending.tempId ? { ...p, status: 'failed' } : p)
      );
    }
  }, [coupleId, user]);

  // FlatList data: 실패·전송 중인 것이 앞(= inverted 라 맨 아래), 그 뒤로 메시지와 구분선
  const isMyDraft = (p: { coupleId: string; senderId: string }) => p.coupleId === coupleId && p.senderId === user?.uid;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const messageItems = useMemo(() => buildItems(messages), [messages, today]);
  const listData: ListItem[] = [
    ...failedTexts.filter(isMyDraft).map<FailItem>(f => ({ type: 'failed', key: f.tempId, data: f })),
    ...pendingImages.filter(isMyDraft).map<PendItem>(p => ({ type: 'pending', key: p.tempId, data: p })),
    ...messageItems,
  ];

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'sep') {
      return (
        <View style={styles.separator}>
          <View style={styles.separatorLine} />
          <Text style={styles.separatorLabel}>{item.label}</Text>
          <View style={styles.separatorLine} />
        </View>
      );
    }

    if (item.type === 'failed') {
      return (
        <View style={[styles.bubbleRow, styles.bubbleRowRight]}>
          <View style={[styles.bubble, styles.bubbleMine, styles.dimmed]}>
            <Text style={[styles.bubbleText, styles.bubbleTextMine]}>{item.data.text}</Text>
          </View>
          <TouchableOpacity style={styles.resendBtn} onPress={() => handleResend(item.data)} accessibilityRole="button">
            <Text style={styles.resendText}>보내지 못했어요 · 다시 보내기</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (item.type === 'pending') {
      const p = item.data;
      const isMine = p.senderId === user?.uid;
      return (
        <View style={[styles.bubbleRow, isMine ? styles.bubbleRowRight : styles.bubbleRowLeft]}>
          <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubblePartner, styles.imageBubble]}>
            <Image source={{ uri: p.localUri }} style={styles.chatImage} resizeMode="cover" />
            <View style={styles.imageOverlay}>
              {p.status === 'uploading' ? (
                <ActivityIndicator color={colors.text.inverse} size="small" />
              ) : (
                <TouchableOpacity onPress={() => handleRetry(p)} style={styles.retryBtn}>
                  <RefreshCw size={20} color={colors.text.inverse} />
                  <Text style={styles.retryText}>재시도</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      );
    }

    const msg = item.data;
    const isMine = msg.senderId === user?.uid;
    return (
      <View style={[styles.bubbleRow, isMine ? styles.bubbleRowRight : styles.bubbleRowLeft]}>
        {!isMine && <Text style={styles.senderName}>{partnerName}</Text>}
        {msg.imageUrl ? (
          <View testID="chat-image-bubble" style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubblePartner, styles.imageBubble]}>
            <PhotoImage source={msg.imageUrl} style={styles.chatImage} placeholderStyle={styles.chatImagePlaceholder} />
          </View>
        ) : (
          <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubblePartner, msg.pending && styles.dimmed]}>
            <Text style={[styles.bubbleText, isMine ? styles.bubbleTextMine : styles.bubbleTextPartner]}>
              {msg.text}
            </Text>
          </View>
        )}
        <Text style={styles.timestamp}>{formatTime(msg.createdAt)}</Text>
      </View>
    );
  };


  return (
    <SafeAreaView testID="screen-chat" style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{partnerName || '채팅'}</Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {listData.length === 0 ? (
          <View style={styles.empty}>
            {status === 'loading' && <View testID="chat-loading"><Spinner /></View>}
            {status === 'ready' && <Text testID="chat-empty" style={styles.emptyText}>아직 주고받은 메시지가 없어요</Text>}
            {status === 'offline' && <Text style={styles.emptyText}>인터넷에 연결되면 대화를 불러올게요</Text>}
            {status === 'error' && (
              <>
                <Text style={styles.emptyText}>대화를 불러오지 못했어요</Text>
                <TouchableOpacity style={styles.resendBtn} onPress={retry} accessibilityRole="button">
                  <Text style={styles.resendText}>다시 시도</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        ) : (
          <FlatList
            testID="chat-list"
            data={listData}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.5}
            ListFooterComponent={older === 'idle' ? null : (
              <View style={styles.older}>
                {older === 'loading' ? <Spinner /> : (
                  <TouchableOpacity style={styles.resendBtn} onPress={loadOlder} accessibilityRole="button">
                    <Text style={styles.resendText}>이전 대화 다시 불러오기</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
            keyExtractor={item => item.key}
            renderItem={renderItem}
            inverted
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}

        <View style={styles.inputBar}>
          <TouchableOpacity style={styles.imageBtn} onPress={handlePickImage} accessibilityRole="button" accessibilityLabel="사진 보내기">
            <ImageIcon size={22} color={colors.text.muted} />
          </TouchableOpacity>
          <TextInput
            testID="input-chat"
            style={styles.input}
            value={inputText}
            onChangeText={changeDraft}
            placeholder="메시지"
            placeholderTextColor={colors.text.muted}
            multiline
            maxLength={1000}
          />
          <TouchableOpacity
            testID="btn-chat-send"
            style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!inputText.trim()}
            accessibilityRole="button"
            accessibilityLabel="보내기"
          >
            <Send size={20} color={inputText.trim() ? colors.text.inverse : colors.text.muted} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  safeArea:          { flex: 1, backgroundColor: colors.bg.base },
  flex:              { flex: 1 },

  header:            {
    paddingHorizontal: space[5],
    paddingVertical: space[4],
    borderBottomWidth: hairline,
    borderBottomColor: colors.border.strong,
  },
  headerTitle:       { ...typography.title2, color: colors.text.primary },

  listContent:       { padding: space[4], gap: space[3], paddingBottom: space[2] },

  separator:         { flexDirection: 'row', alignItems: 'center', gap: space[3], marginVertical: space[2] },
  separatorLine:     { flex: 1, height: hairline, backgroundColor: colors.border.subtle },
  separatorLabel:    { ...typography.tiny, color: colors.text.muted },

  bubbleRow:         { gap: 4 },
  bubbleRowRight:    { alignItems: 'flex-end' },
  bubbleRowLeft:     { alignItems: 'flex-start' },
  senderName:        { ...typography.tiny, color: colors.text.muted, marginLeft: space[2] },

  bubble:            { maxWidth: '75%', borderRadius: radius.lg, paddingHorizontal: space[4], paddingVertical: space[3] },
  bubbleMine:        { backgroundColor: colors.text.primary, borderBottomRightRadius: radius.sm },
  bubblePartner:     { backgroundColor: colors.bg.surface, borderBottomLeftRadius: radius.sm, borderWidth: hairline * 2, borderColor: colors.border.subtle },
  bubbleText:        { ...typography.body, lineHeight: 22 },
  bubbleTextMine:    { color: colors.text.inverse },
  bubbleTextPartner: { color: colors.text.primary },
  timestamp:         { ...typography.tiny, color: colors.text.muted, marginHorizontal: space[2] },

  // bubble 의 paddingHorizontal/Vertical 을 직접 0 으로 덮는다 (padding 만 쓰면 더 구체적인 속성이 이긴다)
  imageBubble:       { paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden' },
  chatImage:         { width: 200, height: 200 },
  chatImagePlaceholder: { backgroundColor: colors.bg.subtle },
  imageOverlay:      { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  retryBtn:          { alignItems: 'center', gap: space[1] },
  retryText:         { ...typography.tiny, color: colors.text.inverse },

  dimmed:            { opacity: 0.5 },
  resendBtn:         { minHeight: 44, justifyContent: 'center', paddingHorizontal: space[2] },
  resendText:        { ...typography.caption, color: colors.accent.ink },
  older:             { alignItems: 'center', paddingVertical: space[2] },

  empty:             { flex: 1, justifyContent: 'flex-end', padding: space[5] },
  emptyText:         { ...typography.caption, color: colors.text.muted },

  inputBar:          {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderTopWidth: hairline,
    borderTopColor: colors.border.strong,
    backgroundColor: colors.bg.base,
    gap: space[2],
  },
  imageBtn:          { padding: space[2], alignSelf: 'flex-end', marginBottom: 2 },
  input:             {
    flex: 1,
    ...typography.body,
    color: colors.text.primary,
    backgroundColor: colors.bg.surface,
    borderWidth: hairline * 2,
    borderColor: colors.border.strong,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    maxHeight: 120,
  },
  sendBtn:           { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.text.primary, alignItems: 'center', justifyContent: 'center' },
  sendBtnDisabled:   { backgroundColor: colors.bg.subtle },
});
