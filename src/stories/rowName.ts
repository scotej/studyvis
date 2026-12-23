// The name of a row, where the gold cursor hangs. It has no role of its own (the
// control beside it does), so stories find it by its words.
export function rowName(root: ParentNode, name: string): HTMLElement {
  const match = [
    ...root.querySelectorAll<HTMLElement>('[data-cursor-name]'),
  ].find((element) => element.textContent?.trim() === name)
  if (!match) throw new Error(`No row is called "${name}"`)
  return match
}
