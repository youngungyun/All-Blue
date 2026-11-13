import { NuqsAdapter } from "nuqs/adapters/react-router/v8";
import { createBrowserRouter, RouterProvider } from "react-router";
import StreamProvider from "./realtime/StreamProvider";
import { routes } from "./router";

const router = createBrowserRouter(routes);

/**
 * 앱 진입점. nuqs(URL 검색 파라미터 상태)가 React Router로 URL을 읽고 쓰도록 감싸고,
 * 앱 전체가 쓰는 SSE 연결 하나를 연다.
 */
function App() {
  return (
    <NuqsAdapter>
      <StreamProvider>
        <RouterProvider router={router} />
      </StreamProvider>
    </NuqsAdapter>
  );
}

export default App;
