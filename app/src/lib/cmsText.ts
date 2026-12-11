/** A content page's blocks, as the CMS keeps them: headings, sections, items, paragraphs — or FAQ entries. */
export type CmsBlock = { type: string; text: string; id?: string } | { q: string; a: string }

const SECTION_ID = /\s*\{#([A-Za-z0-9_-]+)\}\s*$/
const MARKER = /^(#{1,3} |- |\? )/

/**
 * A page as plain text the admin edits on the phone (the client's images §7: about, FAQ, terms):
 * "# " a heading, "## " a section (with "{#id}" for its anchor), "### " a subheading, "- " an item,
 * "? " a question (the lines after it, its answer), anything else a paragraph. A marked line starts
 * its own block; an empty line ends a paragraph or an answer.
 */
export function blocksToText(body: unknown): string {
  const blocks = (body as { blocks?: CmsBlock[] } | null)?.blocks ?? []
  return blocks
    .map((block) => {
      if ('q' in block) return `? ${block.q}\n${block.a}`
      switch (block.type) {
        case 'heading':
          return `# ${block.text}`
        case 'section':
          return `## ${block.text}${block.id ? ` {#${block.id}}` : ''}`
        case 'subheading':
          return `### ${block.text}`
        case 'item':
          return `- ${block.text}`
        default:
          return block.text
      }
    })
    .join('\n\n')
}

export function textToBlocks(text: string): { blocks: CmsBlock[] } {
  const blocks: CmsBlock[] = []
  // The block being written: a paragraph, or a question waiting for its answer lines.
  let paragraph: string[] = []
  let question: { q: string; a: string[] } | null = null
  const close = () => {
    if (question) {
      blocks.push({ q: question.q, a: question.a.join('\n').trim() })
      question = null
    }
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', text: paragraph.join('\n').trim() })
      paragraph = []
    }
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) {
      close()
      continue
    }
    if (!MARKER.test(line)) {
      if (question) question.a.push(line)
      else paragraph.push(line)
      continue
    }
    close()
    if (line.startsWith('? ')) question = { q: line.slice(2).trim(), a: [] }
    else if (line.startsWith('### ')) blocks.push({ type: 'subheading', text: line.slice(4).trim() })
    else if (line.startsWith('## ')) {
      const id = SECTION_ID.exec(line)?.[1]
      blocks.push({ type: 'section', text: line.slice(3).replace(SECTION_ID, '').trim(), ...(id ? { id } : {}) })
    } else if (line.startsWith('# ')) blocks.push({ type: 'heading', text: line.slice(2).trim() })
    else blocks.push({ type: 'item', text: line.slice(2).trim() })
  }
  close()
  return { blocks }
}
