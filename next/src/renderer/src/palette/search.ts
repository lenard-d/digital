import type { LibNode } from '../protocol'

/** All visible components in the library tree, in tree order. */
export function flattenLeaves(n: LibNode, out: LibNode[] = []): LibNode[] {
  if (n.leaf) {
    if (!n.hidden) out.push(n)
  } else for (const c of n.children ?? []) flattenLeaves(c, out)
  return out
}

const norm = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/**
 * Ranks components for a query. A match at the start of the visible name ranks first,
 * then a match at a word start, then anywhere in the name, the internal name or the description.
 * Components without a match are left out.
 */
export function searchLibrary(leaves: LibNode[], query: string): LibNode[] {
  const q = norm(query.trim())
  if (!q) return leaves
  const scored: { n: LibNode; s: number; i: number }[] = []
  leaves.forEach((n, i) => {
    const label = norm(n.label)
    const name = norm(n.name)
    let s = 0
    if (label === q || name === q) s = 100
    else if (label.startsWith(q)) s = 80
    else if (new RegExp(`(^|[\\s\\-_(])${escape(q)}`).test(label)) s = 60
    else if (label.includes(q)) s = 40
    else if (name.includes(q)) s = 30
    else if (n.description && norm(n.description).includes(q)) s = 10
    if (s > 0) scored.push({ n, s, i })
  })
  scored.sort((a, b) => b.s - a.s || a.i - b.i)
  return scored.map((x) => x.n)
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
