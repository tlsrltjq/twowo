import { AlbumEntry } from '../../core/album';
import { deletePhoto } from '../../core/storage/delete';
import { deleteCellPhoto } from '../../features/couple-bingo';
import { deleteFood } from '../../features/daily-food';
import { deleteMomentPhoto } from '../../features/first-moments';

/** 묶음에서 지우면 그 사진이 붙어 있던 곳에서도 지운다. 처음 한 것들과 빙고의 기록은 남고 사진만 빠진다. */
export const DELETE_BY_SOURCE: Record<AlbumEntry['source'], (entry: AlbumEntry) => Promise<void>> = {
  event: entry => deletePhoto(entry.id),
  food:  entry => deleteFood(entry.sourceId),
  first: entry => deleteMomentPhoto(entry.sourceId, entry.ref),
  bingo: entry => deleteCellPhoto(entry.sourceId, entry.ref),
};
