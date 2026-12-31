/** The same name always grows the same shape. */
export const grainOf = (name: string): number => {
  let h = 7
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 9973
  return (h % 628) / 100
}
