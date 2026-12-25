<script setup lang="ts">
import { computed } from 'vue'
import katex from 'katex'

interface Segment {
  kind: 'text' | 'inline-code' | 'code-block' | 'inline-math' | 'block-math'
  content: string
  html?: string
}

const props = defineProps<{ text: string }>()

function renderMath(expression: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expression, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false
    })
  } catch {
    return ''
  }
}

const segments = computed<Segment[]>(() => {
  const source = props.text ?? ''
  const pattern = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```|`([^`\n]+)`|\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g
  const result: Segment[] = []
  let cursor = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(source)) !== null) {
    if (match.index > cursor) result.push({ kind: 'text', content: source.slice(cursor, match.index) })
    if (match[2] !== undefined) {
      result.push({ kind: 'code-block', content: match[2] })
    } else if (match[3] !== undefined) {
      result.push({ kind: 'inline-code', content: match[3] })
    } else if (match[4] !== undefined) {
      result.push({ kind: 'block-math', content: match[4], html: renderMath(match[4], true) })
    } else if (match[5] !== undefined) {
      result.push({ kind: 'inline-math', content: match[5], html: renderMath(match[5], false) })
    }
    cursor = match.index + match[0].length
  }
  if (cursor < source.length) result.push({ kind: 'text', content: source.slice(cursor) })
  return result
})
</script>

<template>
  <div class="math-content">
    <template v-for="(segment, index) in segments" :key="index">
      <span v-if="segment.kind === 'text'" class="mc-text">{{ segment.content }}</span>
      <code v-else-if="segment.kind === 'inline-code'" class="mc-inline-code">{{ segment.content }}</code>
      <pre v-else-if="segment.kind === 'code-block'" class="mc-code-block"><code>{{ segment.content }}</code></pre>
      <span
        v-else-if="segment.kind === 'inline-math'"
        class="mc-math"
        v-html="segment.html"
      />
      <div v-else class="mc-math mc-math-block" v-html="segment.html" />
    </template>
  </div>
</template>

<style scoped>
.math-content {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  line-height: 1.95;
}

.mc-text {
  white-space: pre-wrap;
}

.mc-inline-code {
  display: inline;
  padding: 2px 6px;
  border: 1px solid #e5decf;
  border-radius: 5px;
  background: #f7f3ea;
  color: #7e3d2e;
  font-family: var(--mono);
  font-size: 0.9em;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.mc-code-block {
  margin: 12px 0;
  padding: 14px 16px;
  overflow-x: auto;
  border: 1px solid #304946;
  border-radius: 11px;
  background: #173431;
  color: #edf4ef;
  font-family: var(--mono);
  font-size: 13px;
  line-height: 1.75;
  white-space: pre;
}

.mc-math {
  display: inline;
  white-space: normal;
}

.mc-math-block {
  display: block;
  margin: 8px 0;
  overflow-x: auto;
  white-space: normal;
}

.mc-math :deep(.katex) {
  white-space: nowrap;
}

.mc-math-block :deep(.katex) {
  white-space: normal;
}
</style>
