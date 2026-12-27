// Mock 开关 — 已切换为真实云端（uniCloud 支付宝云）
export const USE_MOCK = false

// 模拟网络延迟
export function mockDelay(ms = 200): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms + Math.random() * 100))
}
