import { useState } from "react";
import Spinner from "../../components/Spinner";

type CollectionImageProps = {
  /** 이미지 주소 */
  src: string;
  /** 이미지를 못 보는 사람이 읽을 설명. 수거 시각과 종을 담는다. */
  alt: string;
};

/**
 * 수거 당시 이미지. 부모가 `relative` 칸 안에 둔다.
 *
 * - 불러오는 동안 스피너를 돌리고, 스크린 리더에는 `status`로 알린다.
 * - 불러오지 못하면 깨진 그림 대신 `alert`로 이유를 글자로 보여 준다.
 *
 * 주소가 바뀌면 상태를 처음으로 돌리도록 부모가 `key`에 주소를 준다.
 */
export default function CollectionImage({ src, alt }: CollectionImageProps) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(
    "loading",
  );

  if (status === "error") {
    return (
      <p role="alert" className="px-4 text-center text-body text-fg-muted">
        이미지를 불러오지 못했습니다.
      </p>
    );
  }

  return (
    <>
      <img
        src={src}
        alt={alt}
        decoding="async"
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("error")}
        className="size-full object-contain"
      />
      {status === "loading" && (
        <div role="status" className="absolute inset-0 grid place-items-center">
          <Spinner className="size-8" />
          <span className="sr-only">이미지를 불러오는 중…</span>
        </div>
      )}
    </>
  );
}
