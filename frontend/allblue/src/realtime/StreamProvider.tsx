import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { apiUrl } from "../api/client";
import { StreamContext } from "./StreamContext";
import { openStream } from "./stream";
import type { CreateSource, StreamHandle } from "./stream";

type StreamProviderProps = {
  children: ReactNode;
  /** SSE 연결을 만드는 함수. 테스트에서 가짜 구현을 넘긴다. 바뀌면 다시 연결하므로 고정된 값을 넘긴다. */
  createSource?: CreateSource;
};

/**
 * 앱의 SSE 연결 하나를 연다. 명세상 브라우저당 1개라서 `App`에서만 쓴다.
 * StrictMode가 effect를 두 번 실행해도 cleanup에서 닫으므로 연결은 1개만 남는다.
 */
export default function StreamProvider({
  children,
  createSource,
}: StreamProviderProps) {
  const queryClient = useQueryClient();
  const handleRef = useRef<StreamHandle | null>(null);

  useEffect(() => {
    const handle = openStream({
      url: apiUrl("/api/stream"),
      queryClient,
      createSource,
    });
    handleRef.current = handle;
    return () => {
      handle.close();
      handleRef.current = null;
    };
  }, [queryClient, createSource]);

  const controls = useMemo(
    () => ({ reconnect: () => handleRef.current?.reconnect() }),
    [],
  );

  return <StreamContext value={controls}>{children}</StreamContext>;
}
