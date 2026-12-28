/** One appearance of the penguin; a new id is a new entrance. */
export type Show = { id: number }

declare module 'claude-code' {
  interface PluginState {
    'penguin-pal': { show: Show | null }
  }
}
