import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { server } from '../../mocks/server'
import { StatusPage } from './StatusPage'

const PING_URL = `${import.meta.env.VITE_API_BASE_URL}/api/ping`

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <StatusPage />
    </QueryClientProvider>,
  )
}

describe('StatusPage', () => {
  it('shows a loading message before the response arrives', () => {
    // given
    renderPage()

    // when
    const region = screen.getByRole('region', { name: '서버 응답' })

    // then
    expect(within(region).getByText('확인 중…')).toBeDefined()
    expect(
      screen.getByRole('button', { name: '확인 중…' }).hasAttribute('disabled'),
    ).toBe(true)
  })

  it('shows the status and the server time in KST', async () => {
    // given
    server.use(
      http.get(PING_URL, () =>
        HttpResponse.json({
          status: 'ok',
          server_time: '2026-10-19T00:00:00.000+09:00',
        }),
      ),
    )

    // when
    renderPage()

    // then
    expect(await screen.findByText('정상 (ok)')).toBeDefined()
    expect(screen.getByText('2026-10-19 00:00:00 (KST)')).toBeDefined()
  })

  it('shows the ProblemDetails title and detail when the server fails', async () => {
    // given
    server.use(
      http.get(PING_URL, () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Service Unavailable',
            status: 503,
            detail: '잠시 후 다시 시도하세요.',
            instance: '/api/ping',
          },
          { status: 503 },
        ),
      ),
    )

    // when
    renderPage()

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(
      'HTTP 503 · Service Unavailable · 잠시 후 다시 시도하세요.',
    )
  })

  it('keeps the status code when the error body is not JSON', async () => {
    // given
    server.use(
      http.get(
        PING_URL,
        () => new HttpResponse('<html>Bad Gateway</html>', { status: 502 }),
      ),
    )

    // when
    renderPage()

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('HTTP 502')
  })

  it('requests the ping again when the retry button is clicked', async () => {
    // given
    let calls = 0
    server.use(
      http.get(PING_URL, () => {
        calls += 1
        return HttpResponse.json({
          status: 'ok',
          server_time: '2026-10-19T09:35:00.000+09:00',
        })
      }),
    )
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('정상 (ok)')

    // when
    await user.click(screen.getByRole('button', { name: '다시 확인' }))

    // then
    await screen.findByRole('button', { name: '다시 확인' })
    expect(calls).toBe(2)
  })
})
