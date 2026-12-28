import { AlbumEntry } from '../../core/album';
import { deletePhoto } from '../../core/storage/delete';
import { deleteFood } from '../../features/daily-food';

/** 묶음에서 지우면 그 사진이 붙어 있던 곳에서도 지운다. 지울 줄 모르는 출처는 화면이 지우기를 내지 않는다. */
export const DELETE_BY_SOURCE: Partial<Record<AlbumEntry['source'], (entry: AlbumEntry) => Promise<void>>> = {
  event: entry => deletePhoto(entry.id),
  food:  entry => deleteFood(entry.sourceId),
};
