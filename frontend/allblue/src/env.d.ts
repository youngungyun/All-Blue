interface ImportMetaEnv {
  // 서버(develop, main)에서는 빈 문자열이다. 같은 주소의 /api를 nginx가 백엔드로 넘긴다.
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_MEDIA_BASE_URL?: string;
  readonly VITE_MEDIA_FRONT_STREAM_PATH?: string;
  readonly VITE_MEDIA_BOTTOM_STREAM_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
