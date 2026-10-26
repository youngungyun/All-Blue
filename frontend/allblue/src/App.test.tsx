import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the server status page', async () => {
    // given
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    // when
    render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    )

    // then
    expect(
      screen.getByRole('heading', { name: 'ALL Blue 서버 상태' }),
    ).toBeDefined()
    expect(await screen.findByText('정상 (ok)')).toBeDefined()
  })
})
