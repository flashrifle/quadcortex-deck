import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DeviceProfile } from '../devices/types.ts';
import { cueProblem, describeCue, type Cue, type Show, type Song } from '../setlist/show.ts';
import { newSongId } from '../setlist/useShow';
import { SongEditor } from './SongEditor';
import { BarButton, Label, colors } from './controls';

const CONFIRM_MS = 3000;

type Props = {
  show: Show;
  current: number;
  profiles: readonly DeviceProfile[];
  defaultCue: Cue;
  onGo: (index: number) => void;
  onSave: (song: Song) => void;
  onDelete: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onRename: (name: string) => void;
  onClose: () => void;
};

/** 공연 곡 목록 편집: 순서, 추가, 수정, 삭제. 곡을 누르면 그 곡으로 간다 */
export function SongList({ show, current, profiles, defaultCue, onGo, onSave, onDelete, onMove, onRename, onClose }: Props) {
  const [editing, setEditing] = useState<Song | null>(null);
  // 삭제는 두 번 눌러야 한다. 무대에서 alert 창은 쓰지 않는다
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  // "정말?" 은 잠깐만 유지한다. 나중에 실수로 한 번 눌러 지워지지 않게
  useEffect(() => {
    if (confirmDelete == null) return;
    const timer = setTimeout(() => setConfirmDelete(null), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  // 다른 버튼을 누르면 기다리던 삭제 확인을 푼다
  const cancelDeleteThen = (action: () => void) => () => {
    setConfirmDelete(null);
    action();
  };
  const startNew = () => setEditing({ id: newSongId(), title: '', cues: [defaultCue] });
  const save = (song: Song) => {
    onSave(song);
    setEditing(null);
  };
  const remove = (id: string) => {
    if (confirmDelete !== id) {
      setConfirmDelete(id);
      return;
    }
    onDelete(id);
    setConfirmDelete(null);
  };

  return (
    <Modal visible animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <BarButton text="닫기" label="곡 목록 닫기" onPress={onClose} />
          <TextInput
            value={show.name}
            onChangeText={onRename}
            style={styles.name}
            accessibilityLabel="공연 이름"
            placeholder="공연 이름"
            placeholderTextColor={colors.muted}
          />
          <BarButton text="+ 곡" label="곡 추가" onPress={startNew} />
        </View>

        <FlatList
          data={show.songs}
          keyExtractor={(s) => s.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>곡이 없습니다. 오른쪽 위 “+ 곡” 으로 추가하세요.</Text>}
          renderItem={({ item, index }) => {
            const broken = item.cues.some((c) => cueProblem(profiles, c) != null);
            const isCurrent = index === current;
            return (
              <View style={[styles.row, isCurrent && styles.rowCurrent, broken && styles.rowBroken]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${index + 1}번 ${item.title}, 눌러서 이 곡 불러오기`}
                  accessibilityState={{ selected: isCurrent }}
                  onPress={cancelDeleteThen(() => onGo(index))}
                  style={({ pressed }) => [styles.song, pressed && styles.pressed]}
                >
                  <Label size={13} color={colors.muted} bold>{String(index + 1).padStart(2, '0')}</Label>
                  <View style={styles.songText}>
                    <Label size={18} bold>{item.title}</Label>
                    <Text style={styles.cues} numberOfLines={2}>
                      {item.cues.map((c) => describeCue(profiles, c)).join('   ') || '장비 없음'}
                    </Text>
                  </View>
                </Pressable>
                <View style={styles.actions}>
                  <BarButton text="↑" label={`${item.title} 위로`} onPress={cancelDeleteThen(() => onMove(index, index - 1))} />
                  <BarButton text="↓" label={`${item.title} 아래로`} onPress={cancelDeleteThen(() => onMove(index, index + 1))} />
                  <BarButton text="편집" label={`${item.title} 편집`} onPress={cancelDeleteThen(() => setEditing(item))} />
                  <BarButton
                    text={confirmDelete === item.id ? '정말?' : '삭제'}
                    label={confirmDelete === item.id ? `${item.title} 삭제 확인, 한 번 더 누르면 지워집니다` : `${item.title} 삭제`}
                    active={confirmDelete === item.id}
                    onPress={() => remove(item.id)}
                  />
                </View>
              </View>
            );
          }}
        />
      </SafeAreaView>

      {editing != null && <SongEditor song={editing} profiles={profiles} defaultCue={defaultCue} onSave={save} onCancel={() => setEditing(null)} />}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  name: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center', paddingVertical: 8 },
  list: { padding: 12, gap: 8 },
  empty: { color: colors.muted, fontSize: 16, textAlign: 'center', marginTop: 48 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', backgroundColor: colors.panel, borderRadius: 12, borderWidth: 2, borderColor: 'transparent', paddingHorizontal: 12, paddingVertical: 6 },
  rowCurrent: { borderColor: colors.selected },
  rowBroken: { borderColor: colors.offline },
  song: { flex: 1, minWidth: 200, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  songText: { flex: 1, gap: 2 },
  cues: { color: colors.muted, fontSize: 13 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  pressed: { opacity: 0.55 },
});
