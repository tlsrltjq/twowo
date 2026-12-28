/** 그대로 화면에 보여 줘도 되는 까닭. 그 밖의 오류는 화면이 정한 말로 바꾼다. */
export class ExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExportError';
  }
}
