import { stopRetrying, transact } from './transact';

jest.mock('firebase/firestore', () => ({ runTransaction: jest.fn() }));
jest.mock('../config/firebase', () => ({ db: {} }));

const { runTransaction } = require('firebase/firestore') as { runTransaction: jest.Mock };
const refused = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
const work = async () => '했음';

beforeEach(() => { runTransaction.mockReset(); runTransaction.mockImplementation(async (_db, run) => run({})); });

it('[regression] 같은 순간에 고쳐 거절되면 새로 읽고 한 번 더 한다', async () => {
  runTransaction.mockRejectedValueOnce(refused());
  await expect(transact(work)).resolves.toBe('했음');
  expect(runTransaction).toHaveBeenCalledTimes(2);
});

it('정말로 안 되는 일이면 두 번째 거절을 그대로 알린다', async () => {
  runTransaction.mockRejectedValue(refused());
  await expect(transact(work)).rejects.toMatchObject({ code: 'permission-denied' });
  expect(runTransaction).toHaveBeenCalledTimes(2);
});

it('[regression] 화면이 그만둔 저장은 SDK 가 다시 불러도 쓰지 않는다. 그 뒤에 시작한 것은 그대로 한다', async () => {
  const write = jest.fn(work);
  runTransaction.mockImplementationOnce(async (_db, run) => { await run({}); stopRetrying(); return run({}); }); // SDK 는 끊겨서 실패하면 다시 부른다
  await expect(transact(write)).rejects.toThrow('그만둔 저장');
  expect(write).toHaveBeenCalledTimes(1);
  await expect(transact(write)).resolves.toBe('했음');
});

it('다른 까닭으로 실패한 것은 다시 하지 않는다', async () => {
  runTransaction.mockRejectedValueOnce(Object.assign(new Error('끊김'), { code: 'unavailable' }));
  await expect(transact(work)).rejects.toMatchObject({ code: 'unavailable' });
  expect(runTransaction).toHaveBeenCalledTimes(1);
});
