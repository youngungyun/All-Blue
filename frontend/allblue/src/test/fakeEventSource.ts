import type { StreamSource } from "../realtime/stream";

/** 테스트에서 이벤트를 직접 보낼 수 있는 가짜 `EventSource`. jsdom에는 `EventSource`가 없다. */
export class FakeEventSource implements StreamSource {
  readyState = 0;
  closed = false;
  private readonly target = new EventTarget();

  readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  addEventListener(type: string, listener: (event: Event) => void) {
    this.target.addEventListener(type, listener);
  }

  close() {
    this.closed = true;
    this.readyState = 2;
  }

  /** 연결이 열린 것처럼 `open`을 보낸다. */
  open() {
    this.readyState = 1;
    this.target.dispatchEvent(new Event("open"));
  }

  /** 연결 오류를 보낸다. `closed`면 브라우저가 더 재연결하지 않는 상태다. */
  fail({ closed }: { closed: boolean }) {
    this.readyState = closed ? 2 : 0;
    this.target.dispatchEvent(new Event("error"));
  }

  /** 이름 있는 이벤트를 보낸다. 문자열이 아니면 JSON으로 바꿔 보낸다. */
  emit(name: string, data: unknown) {
    const raw = typeof data === "string" ? data : JSON.stringify(data);
    this.target.dispatchEvent(new MessageEvent(name, { data: raw }));
  }
}

/** 만든 가짜 연결을 모두 기억하는 생성 함수를 만든다. */
export function createFakeSources() {
  const sources: FakeEventSource[] = [];
  return {
    sources,
    createSource: (url: string) => {
      const source = new FakeEventSource(url);
      sources.push(source);
      return source;
    },
    latest: () => {
      const source = sources.at(-1);
      if (source === undefined) {
        throw new Error("아직 만든 연결이 없습니다.");
      }
      return source;
    },
  };
}
