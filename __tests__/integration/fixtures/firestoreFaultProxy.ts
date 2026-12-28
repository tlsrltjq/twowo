import * as grpc from '@grpc/grpc-js';

/** 실제 SDK의 트랜잭션 RPC에 장애를 주입한다. 운영 서버에는 연결하지 않는다. */
export async function firestoreFaultProxy(target: string) {
  if (!/^(localhost|127\.0\.0\.1):\d+$/.test(target)) throw new Error('로컬 에뮬레이터만 허용');
  const upstream = new grpc.Client(target, grpc.credentials.createInsecure());
  const server = new grpc.Server();
  const state = { fault: 'none' as 'none' | 'offline' | 'dropCommitReply', rejected: 0 };
  const unavailable = { code: grpc.status.UNAVAILABLE, details: 'Injected local transport failure' };
  const pass = (bytes: Buffer) => bytes;
  const batchPath = '/google.firestore.v1.Firestore/BatchGetDocuments';
  const commitPath = '/google.firestore.v1.Firestore/Commit';
  server.addService({
    batchGet: { path: batchPath, requestStream: false, responseStream: true, requestSerialize: pass, requestDeserialize: pass, responseSerialize: pass, responseDeserialize: pass },
    commit: { path: commitPath, requestStream: false, responseStream: false, requestSerialize: pass, requestDeserialize: pass, responseSerialize: pass, responseDeserialize: pass },
  }, {
    batchGet(call: grpc.ServerWritableStream<Buffer, Buffer>) {
      if (state.fault === 'offline') { state.rejected++; call.emit('error', unavailable); return; }
      const response = upstream.makeServerStreamRequest(batchPath, pass, pass, call.request, call.metadata);
      response.on('data', data => call.write(data));
      response.on('end', () => call.end());
      response.on('error', error => call.emit('error', error));
      call.on('cancelled', () => response.cancel());
    },
    commit(call: grpc.ServerUnaryCall<Buffer, Buffer>, callback: grpc.sendUnaryData<Buffer>) {
      if (state.fault === 'offline') { state.rejected++; callback(unavailable); return; }
      upstream.makeUnaryRequest(commitPath, pass, pass, call.request, call.metadata, (error, response) => {
        if (error) { callback(error); return; }
        if (state.fault === 'dropCommitReply') { state.rejected++; callback(unavailable); return; }
        callback(null, response);
      });
    },
  });
  const port = await new Promise<number>((resolve, reject) => server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (error, port) => error ? reject(error) : resolve(port)));
  server.start();
  return { port, state, close: () => { upstream.close(); server.forceShutdown(); } };
}
