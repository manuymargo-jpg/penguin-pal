/** One appearance of the penguin; a new id is a new entrance. */
export type Show = {
  id: number
  /** The floating drawing reported that it runs. */
  isFloating?: boolean
  /** The row above the message box has had its five seconds. */
  isRowOver?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'penguin-pal': { show: Show | null; isRowOnly: boolean }
  }
}
