<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { CircleAlert, Copy, Link2, LoaderCircle, LogOut, Radio, Users } from 'lucide-vue-next'
import { emptyBoard } from '@shared/board'
import type { BoardDocument, CollabRoomState } from '@shared/types'
import WhiteboardCanvas from './WhiteboardCanvas.vue'
import { friendlyError } from '@/lib/format'

type Role = 'host' | 'guest'

const role = ref<Role | null>(null)
const board = ref<BoardDocument>(emptyBoard())
const revision = ref(0)
const canvasKey = ref(0)
const roomUrl = ref('')
const roomCode = ref('')
const inputUrl = ref('')
const inputCode = ref('')
const busy = ref(false)
const error = ref('')
const statusText = ref('')
const savingLocal = ref(false)
let pollTimer: number | null = null
let polling = false

function stopPolling(): void {
  if (pollTimer !== null) window.clearInterval(pollTimer)
  pollTimer = null
}

async function applyRoomState(state: CollabRoomState): Promise<void> {
  if (state.revision <= revision.value) return
  board.value = state.board
  revision.value = state.revision
  canvasKey.value += 1
  statusText.value = `已同步同伴的画板修改（版本 ${state.revision}）`
}

async function pollOnce(): Promise<void> {
  if (!role.value || polling) return
  polling = true
  try {
    const state = await window.studyApi.collabPoll()
    if (state) await applyRoomState(state)
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    polling = false
  }
}

function beginPolling(): void {
  stopPolling()
  pollTimer = window.setInterval(() => void pollOnce(), 1400)
}

async function startHost(): Promise<void> {
  if (busy.value) return
  busy.value = true
  error.value = ''
  statusText.value = ''
  try {
    const initial = emptyBoard()
    const info = await window.studyApi.collabStartHost(initial, '协作白板')
    board.value = initial
    revision.value = info.revision
    role.value = 'host'
    roomUrl.value = info.url
    roomCode.value = info.code
    canvasKey.value += 1
    beginPolling()
    statusText.value = '房间已开启，正在等待同伴加入。'
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = false
  }
}

async function joinRoom(): Promise<void> {
  if (busy.value) return
  busy.value = true
  error.value = ''
  statusText.value = ''
  try {
    const state = await window.studyApi.collabJoin(inputUrl.value, inputCode.value.trim())
    board.value = state.board
    revision.value = state.revision
    role.value = 'guest'
    roomUrl.value = state.url
    roomCode.value = inputCode.value.trim()
    canvasKey.value += 1
    beginPolling()
    statusText.value = '已加入房间，正在同步。'
  } catch (caught) {
    error.value = friendlyError(caught)
  } finally {
    busy.value = false
  }
}

async function saveCollabBoard(nextBoard: BoardDocument): Promise<{ revision: number; updatedAt: string }> {
  if (role.value === 'host') {
    savingLocal.value = true
    try {
      const result = await window.studyApi.collabHostPublish(nextBoard)
      revision.value = result.revision
      return result
    } finally {
      savingLocal.value = false
    }
  }
  if (role.value === 'guest') {
    savingLocal.value = true
    try {
      const result = await window.studyApi.collabSend(nextBoard)
      revision.value = result.revision
      return { revision: result.revision, updatedAt: new Date().toISOString() }
    } finally {
      savingLocal.value = false
    }
  }
  throw new Error('尚未加入协作房间')
}

async function leave(): Promise<void> {
  stopPolling()
  try {
    if (role.value === 'host') await window.studyApi.collabStopHost()
    else if (role.value === 'guest') await window.studyApi.collabLeave()
  } catch {
    // Leaving must always reset the panel.
  }
  role.value = null
  board.value = emptyBoard()
  revision.value = 0
  roomUrl.value = ''
  roomCode.value = ''
  inputUrl.value = ''
  inputCode.value = ''
  statusText.value = ''
  error.value = ''
}

async function copy(value: string, label: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value)
    statusText.value = `已复制${label}`
  } catch {
    error.value = '剪贴板不可用，请手动选中并复制输入框中的内容。'
  }
}

onBeforeUnmount(() => {
  stopPolling()
  void (async () => {
    if (role.value === 'host') await window.studyApi.collabStopHost().catch(() => undefined)
    if (role.value === 'guest') await window.studyApi.collabLeave().catch(() => undefined)
  })()
})
</script>

<template>
  <div class="collab-panel">
    <div>
      <h2>局域网协作白板</h2>
      <p>同一局域网内，两台运行本应用的电脑可以共享一块白板：每次笔画/图形保存后同步整份画板（last-write-wins，后保存覆盖先保存），不是逐笔无冲突 CRDT。适合互相讲题、一起列步骤；需要主机保持应用与页面打开。</p>
    </div>

    <div v-if="!role" class="collab-entry">
      <section class="collab-card">
        <Users :size="22" /><h3>我是主机</h3>
        <p>创建房间并得到地址和 6 位房间码，把两者发给同伴。协作画板独立于你的个人练习数据，不会改写章节练习的已存画板。</p>
        <button class="btn btn-primary" type="button" :disabled="busy" @click="startHost"><LoaderCircle v-if="busy" :size="15" class="spin" /><Radio v-else :size="15" /> 开启协作房间</button>
      </section>
      <section class="collab-card">
        <Link2 :size="22" /><h3>加入同伴的房间</h3>
        <label><span>主机分享的地址</span><input v-model="inputUrl" type="url" placeholder="http://192.168.x.x:端口/zhisheng-collab" spellcheck="false" aria-label="协作房间地址" /></label>
        <label><span>6 位房间码</span><input v-model="inputCode" type="text" maxlength="6" inputmode="numeric" placeholder="例如 123456" aria-label="协作房间码" /></label>
        <button class="btn btn-primary" type="button" :disabled="busy || !inputUrl.trim() || inputCode.trim().length !== 6" @click="joinRoom"><LoaderCircle v-if="busy" :size="15" class="spin" /><Link2 v-else :size="15" /> 加入协作</button>
      </section>
    </div>
    <div v-if="error" class="collab-error"><CircleAlert :size="15" /> {{ error }}</div>

    <template v-if="role">
      <section class="collab-session">
        <header class="collab-session-head">
          <div><span class="role-chip">{{ role === 'host' ? '主机' : '访客' }}</span><strong>协作房间在线</strong><small>同步状态：{{ statusText || '等待修改…' }}</small></div>
          <button class="btn btn-sm" type="button" @click="leave"><LogOut :size="14" /> 结束并离开</button>
        </header>
        <div class="collab-share">
          <label><span>房间地址</span><input :value="roomUrl" readonly aria-label="当前协作房间地址" /><button type="button" @click="copy(roomUrl, '房间地址')"><Copy :size="13" /></button></label>
          <label><span>6 位房间码</span><input :value="roomCode" readonly aria-label="当前协作房间码" /><button type="button" @click="copy(roomCode, '房间码')"><Copy :size="13" /></button></label>
          <span>版本 {{ revision }} · 每次本地保存后自动同步</span>
        </div>
        <div class="collab-canvas">
          <WhiteboardCanvas
            :key="canvasKey"
            item-id="collab-board"
            :initial-board="board"
            :locked="false"
            file-base="知升-协作白板"
            :palm-rejection="true"
            :save-handler="saveCollabBoard"
          />
        </div>
      </section>
    </template>

    <section class="collab-warning">
      <strong>安全与边界</strong>
      <ul>
        <li>仅在可信的同一局域网使用；使用明文 HTTP，6 位房间码只是简单门槛，不是账号认证，不要开放到公网。</li>
        <li>如果双方几乎同时修改，后保存的整份画板会覆盖先保存的；它不是逐笔合并或专业协同编辑。主机关闭页面或应用后房间结束。</li>
        <li>协作白板的数据不写入你的练习画板；需要保留时请用画板工具栏导出 PNG/PDF。切到其他标签页会结束房间。</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.collab-panel { display: flex; flex-direction: column; gap: 11px; }
.collab-panel h2 { margin: 0 0 4px; font-family: var(--serif); font-size: 21px; }
.collab-panel p { margin: 0; color: #7f7668; font-size: 10.5px; line-height: 1.8; }
.collab-entry { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.collab-card { display: flex; flex-direction: column; align-items: flex-start; gap: 7px; padding: 14px 15px; border: 1px solid var(--line); border-radius: 11px; background: #fffdf9; }
.collab-card > svg { color: #8e7650; }
.collab-card h3 { margin: 0; font-family: var(--serif); font-size: 16px; }
.collab-card p { min-height: 54px; }
.collab-card label { display: flex; width: 100%; flex-direction: column; gap: 3px; color: #746957; font-size: 10px; }
.collab-card input { height: 32px; padding: 0 8px; border: 1px solid #d9cebc; border-radius: 8px; background: #fffefa; color: #3f4b43; font-family: var(--mono); font-size: 10px; }
.collab-error { display: flex; align-items: flex-start; gap: 5px; padding: 9px 11px; border: 1px solid #e4bcb2; border-radius: 8px; background: #fbede7; color: #89372b; font-size: 10.5px; line-height: 1.7; overflow-wrap: anywhere; }
.collab-session { overflow: hidden; border: 1px solid var(--line); border-radius: 12px; background: #fffdf9; }
.collab-session-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; background: #f8f2e7; }
.collab-session-head > div { display: flex; align-items: center; gap: 6px; min-width: 0; }
.role-chip { padding: 2px 6px; border-radius: 5px; background: #d9e8e1; color: #285b4e; font-size: 9px; font-weight: 700; }
.collab-session-head strong { font-family: var(--serif); font-size: 13px; }
.collab-session-head small { overflow: hidden; color: #93846d; font-size: 9.5px; text-overflow: ellipsis; white-space: nowrap; }
.collab-share { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 9px 12px; padding: 8px 12px; border-bottom: 1px solid #ece3d5; }
.collab-share label { display: flex; align-items: center; gap: 4px; }
.collab-share label > span { color: #887a65; font-size: 9px; }
.collab-share input { width: 230px; height: 26px; padding: 0 5px; border: 1px solid #ded3c1; border-radius: 5px; background: #faf5ea; color: #5d4f3b; font-family: var(--mono); font-size: 9px; }
.collab-share button { padding: 4px; border: 1px solid #ded3c1; border-radius: 5px; color: #837257; }
.collab-share > span { margin-left: auto; color: #a08f79; font-size: 9px; }
.collab-canvas { height: 560px; min-height: 420px; background: #f7f3ea; }
.collab-canvas :deep(.whiteboard) { height: 100%; }
.collab-warning { padding: 10px 12px; border: 1px solid #dfcfb4; border-radius: 10px; background: #fbf5e9; color: #7c6d58; font-size: 9.5px; line-height: 1.75; }
.collab-warning strong { font-size: 10.5px; }
.collab-warning ul { margin: 4px 0 0; padding-left: 17px; }
@media (max-width: 900px) { .collab-entry { grid-template-columns: 1fr; } }
</style>
