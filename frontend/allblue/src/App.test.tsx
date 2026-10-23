import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'

// 테스트 환경(Vitest, jsdom, Testing Library, MSW) 동작 확인용. App을 대시보드로 바꿀 때 함께 교체한다.
describe('App', () => {
  it('increments the counter when the button is clicked', async () => {
    // given
    const user = userEvent.setup()
    render(<App />)

    // when
    await user.click(screen.getByRole('button', { name: /count is 0/i }))

    // then
    expect(screen.getByRole('button', { name: /count is 1/i })).toBeDefined()
  })
})
