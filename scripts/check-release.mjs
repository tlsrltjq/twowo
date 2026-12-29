// 배포용 묶음(라이브러리까지)에 Hermes 컴파일러가 틀리게 옮기는 모양이 있는지 본다(ADR-045).
// 개발 빌드와 테스트에서는 드러나지 않으므로, 패키지를 올린 뒤와 배포하기 전에 돌린다: npm run check:release
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { parseSync, types } from '@babel/core';

function check(platform) {
  const dir = mkdtempSync(join(tmpdir(), 'twowo-release-'));
  const file = join(dir, 'main.js');
  try {
    // Xcode 와 Gradle 의 Release 빌드와 같은 조건이다. 코드 줄이기(minify)는 끈다.
    execFileSync(process.execPath, [
      'node_modules/expo/bin/cli', 'export:embed', '--platform', platform, '--dev', 'false', '--minify', 'false', '--reset-cache',
      '--entry-file', 'node_modules/expo-router/entry.js', '--bundle-output', file, '--assets-dest', dir,
    ], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, EXPO_NO_TELEMETRY: '1', NODE_ENV: 'production' } });
    return broken(readFileSync(file, 'utf8'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** 값이 사라지는 모양이 있는 곳들 */
function broken(code) {
  const { program } = parseSync(code, { configFile: false, babelrc: false, sourceType: 'script', parserOpts: { errorRecovery: true } });

  const children = node => types.VISITOR_KEYS[node.type].flatMap(key => node[key] ?? []).filter(Boolean);
  /** 이 식을 만드는 동안 기다리는지. 안에 든 함수의 await 는 나중 일이라 세지 않는다. */
  const waits = node => types.isAwaitExpression(node) || types.isYieldExpression(node) || (!types.isFunction(node) && children(node).some(waits));
  const isLiteral = node => types.isObjectExpression(node) || types.isArrayExpression(node);

  const found = [];
  const rest = [program];
  while (rest.length) {
    const node = rest.pop();
    if (types.isConditionalExpression(node) && [node.consequent, node.alternate].some(branch => isLiteral(branch) && waits(branch))) {
      found.push(code.slice(node.start, node.end).replace(/\s+/g, ' ').slice(0, 200));
    }
    rest.push(...children(node));
  }
  return found;
}

for (const platform of ['ios', 'android']) {
  const found = check(platform);
  if (found.length) {
    console.error(`${platform} 배포용 빌드에서 값이 사라지는 곳이 ${found.length}군데 있습니다(ADR-045).\n\n${found.join('\n\n')}`);
    process.exitCode = 1;
  } else console.log(`${platform} 배포용 묶음에 알려진 문제가 없습니다.`);
}
