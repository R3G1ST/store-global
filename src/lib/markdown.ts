import { marked } from 'marked'
import DOMPurify from 'dompurify'

marked.setOptions({ gfm: true, breaks: true })

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
})

export function renderMarkdown(markdown: string): string {
  if (!markdown.trim()) return ''
  const html = marked.parse(markdown, { async: false }) as string
  return DOMPurify.sanitize(html)
}
