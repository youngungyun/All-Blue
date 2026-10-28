import { NuqsAdapter } from "nuqs/adapters/react-router/v8";
import { createBrowserRouter, RouterProvider } from "react-router";
import { routes } from "./router";

const router = createBrowserRouter(routes);

/** 앱 진입점. nuqs(URL 검색 파라미터 상태)가 React Router로 URL을 읽고 쓰도록 감싼다. */
function App() {
  return (
    <NuqsAdapter>
      <RouterProvider router={router} />
    </NuqsAdapter>
  );
}

export default App;
