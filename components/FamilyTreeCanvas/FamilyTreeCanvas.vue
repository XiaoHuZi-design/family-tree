<template>
  <view class="tree-canvas-wrap">
    <!-- Top Floating Toolbar -->
    <view class="canvas-toolbar">
      <view class="zoom-controls">
        <view class="tool-btn" @tap="zoomOut">
          <text class="tool-btn-text">－</text>
        </view>
        <text class="zoom-label">{{ Math.round(scale * 100) }}%</text>
        <view class="tool-btn" @tap="zoomIn">
          <text class="tool-btn-text">＋</text>
        </view>
        <view class="tool-btn" @tap="resetZoom">
          <text class="tool-btn-text">重置</text>
        </view>
      </view>

      <view class="action-controls">
        <view v-if="hasSelfNode" class="tool-pill" @tap="focusOnSelf">
          <text class="tool-pill-text">📍 找我</text>
        </view>
        <view v-if="focusedNodeId" class="tool-pill active" @tap="clearFocus">
          <text class="tool-pill-text">清除高亮</text>
        </view>
      </view>
    </view>

    <!-- Scrollable Tree Viewport -->
    <scroll-view
      class="tree-scroll-view"
      scroll-x
      scroll-y
      :scroll-left="scrollLeft"
      :scroll-top="scrollTop"
      scroll-with-animation
    >
      <view
        class="tree-stage-outer"
        :style="{
          width: `${Math.max(360, Math.ceil(layout.width * scale))}px`,
          height: `${Math.max(420, Math.ceil(layout.height * scale))}px`
        }"
      >
        <view
          class="tree-stage-inner"
          :style="{
            width: `${layout.width}px`,
            height: `${layout.height}px`,
            transform: `scale(${scale})`,
            transformOrigin: '0 0'
          }"
        >
          <!-- Generation Row Guides -->
          <view
            v-for="row in layout.genRows"
            :key="row.generation"
            class="gen-guide-row"
            :style="{ top: `${row.y}px`, width: `${layout.width}px` }"
          >
            <view class="gen-badge">
              <text class="gen-badge-text">{{ row.label }}</text>
            </view>
            <view class="gen-guide-line" />
          </view>

          <!-- Orthogonal Lineage Connector Segments -->
          <view
            v-for="seg in layout.segments"
            :key="seg.id"
            class="connector-seg"
            :class="{
              'is-highlighted': seg.highlighted,
              'is-dimmed': !!focusedNodeId && !seg.highlighted
            }"
            :style="{
              left: `${seg.x}px`,
              top: `${seg.y}px`,
              width: `${seg.w}px`,
              height: `${seg.h}px`
            }"
          />

          <!-- Member Nodes -->
          <view
            v-for="item in layout.nodes"
            :key="item.id"
            class="tree-node-card"
            :class="{
              'is-self': item.isSelf,
              'is-selected': selectedNodeId === item.id,
              'is-highlighted': item.highlighted,
              'is-dimmed': !!focusedNodeId && !item.highlighted
            }"
            :style="{
              left: `${item.x}px`,
              top: `${item.y}px`,
              width: `${NODE_W}px`,
              height: `${NODE_H}px`
            }"
            @tap="onTapNode(item.member)"
          >
            <view class="node-avatar-circle" :style="{ background: getGradient(item.generation) }">
              <image
                v-if="item.member.avatar"
                class="node-avatar-img"
                :src="item.member.avatar"
                mode="aspectFill"
              />
              <text v-else class="node-avatar-emoji">{{ getEmoji(item.member.relation, item.member.gender) }}</text>
            </view>

            <view class="node-name-line">
              <text class="node-name">{{ item.member.name }}</text>
              <text v-if="item.isSelf" class="node-self-tag">我</text>
            </view>
            <text class="node-relation">{{ item.member.relation || `第${item.generation}代` }}</text>

            <!-- Collapse / Expand Subtree Toggle -->
            <view
              v-if="item.totalChildren > 0"
              class="collapse-chip"
              @tap.stop="toggleCollapse(item.id)"
            >
              <text class="collapse-chip-text">
                {{ item.collapsed ? `+${item.descendantCount}` : '−' }}
              </text>
            </view>
          </view>
        </view>
      </view>
    </scroll-view>

    <!-- Floating Action Sheet for Selected Node -->
    <view v-if="selectedMember" class="selected-bar">
      <view class="selected-info">
        <text class="selected-name">{{ selectedMember.name }}</text>
        <text class="selected-meta">
          第{{ selectedMember.generation || 1 }}代 · {{ selectedMember.relation || '家族成员' }}
        </text>
      </view>
      <view class="selected-actions">
        <view class="sel-btn ghost" @tap="toggleLineageFocus(selectedMember._id || '')">
          <text class="sel-btn-text">{{ focusedNodeId === selectedMember._id ? '取消血脉' : '✨ 高亮血脉' }}</text>
        </view>
        <view class="sel-btn primary" @tap="emitOpenDetail(selectedMember)">
          <text class="sel-btn-text">查看详情</text>
        </view>
      </view>
    </view>

    <!-- Subtle Legend -->
    <view v-else class="canvas-legend">
      <text class="legend-text">💡 点击成员可高亮直系血脉或查看详情 · 点击节点下方“−/+”可折叠分支</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { FamilyMember } from '@/api/family'
import { getRelativeGenerationLabel } from '@/utils/kinship'

interface Props {
  treeData: FamilyMember[]
  currentUserId?: string
  highlightMemberId?: string
}

const props = withDefaults(defineProps<Props>(), {
  treeData: () => [],
  currentUserId: '',
  highlightMemberId: ''
})

const emit = defineEmits<{
  (e: 'node-detail', member: FamilyMember): void
}>()

// Layout geometry (px)
const NODE_W = 112
const NODE_H = 104
const GAP_X = 24
const ROW_H = 156
const PAD_LEFT = 86
const PAD_RIGHT = 44
const PAD_TOP = 32
const PAD_BOTTOM = 56
const LINE_THICK = 2

const scale = ref(0.95)
const scrollLeft = ref(0)
const scrollTop = ref(0)
const selectedNodeId = ref('')
const focusedNodeId = ref('')
const collapsedIds = ref<Record<string, boolean>>({})

const generationGradients: Record<number, string> = {
  1: 'linear-gradient(135deg, #667eea, #764ba2)',
  2: 'linear-gradient(135deg, #4facfe, #00f2fe)',
  3: 'linear-gradient(135deg, #2D8B4E, #4CAF50)',
  4: 'linear-gradient(135deg, #43e97b, #38f9d7)',
  5: 'linear-gradient(135deg, #f6d365, #fda085)'
}

const getGradient = (gen: number) =>
  generationGradients[((gen - 1) % 5) + 1] || 'linear-gradient(135deg, #2D8B4E, #4CAF50)'

const maleOld = ['爷爷', '祖父', '外公', '伯父']
const maleMiddle = ['父亲', '叔叔', '伯伯', '舅舅', '姑父', '姨父']
const femaleOld = ['奶奶', '祖母', '外婆']
const femaleMiddle = ['母亲', '婶婶', '姑姑', '阿姨', '舅妈', '伯母']

const getEmoji = (relation?: string, gender?: number): string => {
  if (relation) {
    if (maleOld.includes(relation)) return '👴'
    if (maleMiddle.includes(relation)) return '👨'
    if (femaleOld.includes(relation)) return '👵'
    if (femaleMiddle.includes(relation)) return '👩'
  }
  if (gender === 1) return '👨'
  if (gender === 2) return '👩'
  return '🧑'
}

// Flatten index & parent lookup
const memberIndex = computed(() => {
  const map: Record<string, FamilyMember> = {}
  const parentMap: Record<string, string> = {}
  let myGen: number | null = null
  let selfId = ''
  let minGen = Infinity

  const walk = (nodes: FamilyMember[], pid = '') => {
    for (const n of nodes || []) {
      if (!n || !n._id) continue
      map[n._id] = n
      if (pid) parentMap[n._id] = pid
      else if (n.parentId) parentMap[n._id] = n.parentId
      const g = n.generation || 1
      if (g < minGen) minGen = g
      if (props.currentUserId && n.userId && n.userId === props.currentUserId) {
        myGen = g
        selfId = n._id
      }
      if (n.children && n.children.length) {
        walk(n.children, n._id)
      }
    }
  }
  walk(props.treeData)
  return { map, parentMap, myGen, selfId, minGen: Number.isFinite(minGen) ? minGen : 1 }
})

const hasSelfNode = computed(() => !!memberIndex.value.selfId)

const selectedMember = computed(() =>
  selectedNodeId.value ? memberIndex.value.map[selectedNodeId.value] || null : null
)

// Compute direct lineage set (ancestors + self + descendants)
const lineageSet = computed(() => {
  const set = new Set<string>()
  const targetId = focusedNodeId.value
  if (!targetId) return set

  const { map, parentMap } = memberIndex.value
  // Upward ancestors
  let cur: string | undefined = targetId
  let guard = 0
  while (cur && guard < 30) {
    set.add(cur)
    cur = parentMap[cur]
    guard += 1
  }
  // Downward descendants
  const addDesc = (node?: FamilyMember) => {
    if (!node || !node._id) return
    set.add(node._id)
    if (node.children?.length) {
      node.children.forEach(addDesc)
    }
  }
  addDesc(map[targetId])
  return set
})

function countDescendants(node: FamilyMember): number {
  if (!node.children || !node.children.length) return 0
  let total = node.children.length
  for (const ch of node.children) {
    total += countDescendants(ch)
  }
  return total
}

interface LayoutNode {
  id: string
  member: FamilyMember
  generation: number
  x: number
  y: number
  cx: number
  isSelf: boolean
  highlighted: boolean
  totalChildren: number
  descendantCount: number
  collapsed: boolean
}

interface ConnectorSeg {
  id: string
  x: number
  y: number
  w: number
  h: number
  highlighted: boolean
}

const layout = computed(() => {
  const roots = props.treeData || []
  const { myGen, minGen, selfId } = memberIndex.value
  const hlSet = lineageSet.value

  const widthCache = new Map<string, number>()

  const calcSubtreeWidth = (node: FamilyMember): number => {
    const id = node._id || node.name
    const isCollapsed = !!collapsedIds.value[id]
    const visibleChildren = !isCollapsed && node.children ? node.children : []
    if (!visibleChildren.length) {
      widthCache.set(id, NODE_W)
      return NODE_W
    }
    let sum = 0
    visibleChildren.forEach((ch, idx) => {
      sum += calcSubtreeWidth(ch)
      if (idx > 0) sum += GAP_X
    })
    const w = Math.max(NODE_W, sum)
    widthCache.set(id, w)
    return w
  }

  roots.forEach(calcSubtreeWidth)

  const nodes: LayoutNode[] = []
  const segments: ConnectorSeg[] = []
  const genSet = new Set<number>()
  let maxRight = 0
  let maxBottom = 0

  const placeNode = (node: FamilyMember, leftX: number, fallbackDepth: number): LayoutNode => {
    const id = node._id || `${node.name}-${fallbackDepth}`
    const gen = node.generation || fallbackDepth
    genSet.add(gen)
    const subW = widthCache.get(id) || NODE_W
    const x = leftX + (subW - NODE_W) / 2
    const y = PAD_TOP + (gen - minGen) * ROW_H
    const cx = x + NODE_W / 2

    const isCollapsed = !!collapsedIds.value[id]
    const totalChildren = node.children?.length || 0
    const visibleChildren = !isCollapsed && node.children ? node.children : []

    const ln: LayoutNode = {
      id,
      member: node,
      generation: gen,
      x,
      y,
      cx,
      isSelf: !!selfId && id === selfId,
      highlighted: hlSet.has(id),
      totalChildren,
      descendantCount: countDescendants(node),
      collapsed: isCollapsed
    }
    nodes.push(ln)
    if (x + NODE_W > maxRight) maxRight = x + NODE_W
    if (y + NODE_H > maxBottom) maxBottom = y + NODE_H

    if (visibleChildren.length > 0) {
      let childrenTotalW = 0
      visibleChildren.forEach((ch, idx) => {
        childrenTotalW += widthCache.get(ch._id || ch.name) || NODE_W
        if (idx > 0) childrenTotalW += GAP_X
      })
      let childCursorX = leftX + (subW - childrenTotalW) / 2
      const placedChildren: LayoutNode[] = []

      visibleChildren.forEach((ch) => {
        const chW = widthCache.get(ch._id || ch.name) || NODE_W
        const placed = placeNode(ch, childCursorX, gen + 1)
        placedChildren.push(placed)
        childCursorX += chW + GAP_X
      })

      // Orthogonal connector geometry: parent stem -> horizontal bus -> child stems
      const parentBottomY = y + NODE_H
      const minChildY = Math.min(...placedChildren.map((c) => c.y))
      const busY = Math.round(parentBottomY + Math.max(18, (minChildY - parentBottomY) / 2))
      const anyChildHL = placedChildren.some((c) => c.highlighted)
      const parentHL = ln.highlighted && anyChildHL

      // 1. Vertical stem down from parent
      segments.push({
        id: `p-${id}`,
        x: Math.round(cx - LINE_THICK / 2),
        y: parentBottomY,
        w: LINE_THICK,
        h: Math.max(2, busY - parentBottomY),
        highlighted: parentHL
      })

      // 2. Horizontal bus connecting all children (and parent cx)
      const xs = placedChildren.map((c) => c.cx).concat([cx])
      const minX = Math.min(...xs)
      const maxX = Math.max(...xs)
      if (maxX - minX > 1) {
        segments.push({
          id: `bus-${id}`,
          x: Math.round(minX),
          y: busY,
          w: Math.round(maxX - minX + LINE_THICK),
          h: LINE_THICK,
          highlighted: parentHL
        })
      }

      // 3. Individual child vertical drop stems
      placedChildren.forEach((c) => {
        const segHL = ln.highlighted && c.highlighted
        segments.push({
          id: `c-${id}-${c.id}`,
          x: Math.round(c.cx - LINE_THICK / 2),
          y: busY,
          w: LINE_THICK,
          h: Math.max(2, c.y - busY),
          highlighted: segHL
        })
      })
    }

    return ln
  }

  let rootCursorX = PAD_LEFT
  roots.forEach((root) => {
    const rw = widthCache.get(root._id || root.name) || NODE_W
    placeNode(root, rootCursorX, minGen)
    rootCursorX += rw + GAP_X * 1.5
  })

  const genRows = Array.from(genSet)
    .sort((a, b) => a - b)
    .map((g) => ({
      generation: g,
      label: getRelativeGenerationLabel(g, myGen).replace(/（.*）/, ''),
      y: PAD_TOP + (g - minGen) * ROW_H + NODE_H / 2
    }))

  return {
    nodes,
    segments,
    genRows,
    width: Math.max(360, Math.round(maxRight + PAD_RIGHT)),
    height: Math.max(420, Math.round(maxBottom + PAD_BOTTOM))
  }
})

const zoomIn = () => {
  scale.value = Math.min(1.35, Number((scale.value + 0.15).toFixed(2)))
}

const zoomOut = () => {
  scale.value = Math.max(0.55, Number((scale.value - 0.15).toFixed(2)))
}

const resetZoom = () => {
  scale.value = 0.95
  scrollLeft.value = 0
  scrollTop.value = 0
}

const scrollToNode = (memberId: string) => {
  const target = layout.value.nodes.find((n) => n.id === memberId)
  if (!target) return
  scrollLeft.value = Math.max(0, Math.round(target.cx * scale.value - 170))
  scrollTop.value = Math.max(0, Math.round(target.y * scale.value - 120))
}

const focusOnSelf = () => {
  const selfId = memberIndex.value.selfId
  if (!selfId) return
  selectedNodeId.value = selfId
  focusedNodeId.value = selfId
  scrollToNode(selfId)
}

const clearFocus = () => {
  focusedNodeId.value = ''
  selectedNodeId.value = ''
}

const onTapNode = (member: FamilyMember) => {
  if (!member._id) return
  if (selectedNodeId.value === member._id) {
    emit('node-detail', member)
  } else {
    selectedNodeId.value = member._id
  }
}

const toggleLineageFocus = (memberId: string) => {
  if (!memberId) return
  focusedNodeId.value = focusedNodeId.value === memberId ? '' : memberId
}

const toggleCollapse = (memberId: string) => {
  collapsedIds.value = {
    ...collapsedIds.value,
    [memberId]: !collapsedIds.value[memberId]
  }
}

const emitOpenDetail = (member: FamilyMember) => {
  emit('node-detail', member)
}

watch(
  () => props.highlightMemberId,
  (val) => {
    if (val) {
      selectedNodeId.value = val
      focusedNodeId.value = val
      setTimeout(() => scrollToNode(val), 80)
    }
  },
  { immediate: true }
)
</script>

<style scoped lang="scss">
.tree-canvas-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  background: #F4F0E8;
  border-radius: 24rpx;
  overflow: hidden;
  border: 2rpx solid #E7E0D4;
  margin: 0 24rpx 24rpx;
}

.canvas-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 20rpx;
  background: #FFFFFF;
  border-bottom: 1rpx solid #EFEAE2;
  gap: 12rpx;
}

.zoom-controls,
.action-controls {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.tool-btn {
  min-width: 56rpx;
  height: 52rpx;
  padding: 0 14rpx;
  border-radius: 12rpx;
  background: #F4F1EC;
  display: flex;
  align-items: center;
  justify-content: center;

  &:active {
    background: #E5E0D7;
  }
}

.tool-btn-text {
  font-size: 24rpx;
  font-weight: 600;
  color: #333;
}

.zoom-label {
  font-size: 23rpx;
  color: #666;
  min-width: 72rpx;
  text-align: center;
  font-weight: 600;
}

.tool-pill {
  height: 52rpx;
  padding: 0 18rpx;
  border-radius: 26rpx;
  background: #E8F5ED;
  display: flex;
  align-items: center;
  justify-content: center;

  &.active {
    background: #2D8B4E;
    .tool-pill-text { color: #FFFFFF; }
  }
}

.tool-pill-text {
  font-size: 23rpx;
  font-weight: 600;
  color: #2D8B4E;
}

.tree-scroll-view {
  width: 100%;
  height: 760rpx;
  background-image: radial-gradient(rgba(45, 139, 78, 0.1) 1px, transparent 1px);
  background-size: 20px 20px;
}

.tree-stage-outer {
  position: relative;
}

.tree-stage-inner {
  position: relative;
}

.gen-guide-row {
  position: absolute;
  left: 0;
  display: flex;
  align-items: center;
  pointer-events: none;
  transform: translateY(-50%);
}

.gen-badge {
  margin-left: 8px;
  padding: 4px 8px;
  border-radius: 10px;
  background: rgba(45, 139, 78, 0.12);
  border: 1px solid rgba(45, 139, 78, 0.25);
}

.gen-badge-text {
  font-size: 11px;
  font-weight: 600;
  color: #2D8B4E;
  white-space: nowrap;
}

.gen-guide-line {
  flex: 1;
  height: 1px;
  margin-left: 8px;
  border-top: 1px dashed rgba(45, 139, 78, 0.12);
}

.connector-seg {
  position: absolute;
  background: #B9C8BE;
  pointer-events: none;
  transition: background-color 0.2s, opacity 0.2s;

  &.is-highlighted {
    background: #2D8B4E;
    z-index: 2;
  }

  &.is-dimmed {
    opacity: 0.25;
  }
}

.tree-node-card {
  position: absolute;
  background: #FFFFFF;
  border-radius: 14px;
  border: 2px solid #E5DFD5;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 8px 6px;
  z-index: 3;
  transition: transform 0.16s ease, opacity 0.2s ease, border-color 0.2s ease;

  &:active {
    transform: scale(0.96);
  }

  &.is-self {
    border-color: #2D8B4E;
    background: #F6FBF8;
  }

  &.is-selected {
    border-color: #D98A2B;
    box-shadow: 0 6px 18px rgba(217, 138, 43, 0.25);
    z-index: 5;
  }

  &.is-highlighted {
    border-color: #2D8B4E;
    box-shadow: 0 6px 18px rgba(45, 139, 78, 0.24);
    z-index: 4;
  }

  &.is-dimmed {
    opacity: 0.32;
  }
}

.node-avatar-circle {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  margin-bottom: 5px;
  flex-shrink: 0;
}

.node-avatar-img {
  width: 100%;
  height: 100%;
}

.node-avatar-emoji {
  font-size: 20px;
}

.node-name-line {
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  gap: 3px;
}

.node-name {
  font-size: 13px;
  font-weight: 700;
  color: #222;
  max-width: 78px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-self-tag {
  font-size: 10px;
  padding: 1px 4px;
  border-radius: 4px;
  background: #2D8B4E;
  color: #FFFFFF;
  flex-shrink: 0;
}

.node-relation {
  font-size: 11px;
  color: #777;
  margin-top: 2px;
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.collapse-chip {
  position: absolute;
  bottom: -11px;
  left: 50%;
  transform: translateX(-50%);
  min-width: 24px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: #2D8B4E;
  border: 2px solid #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 6;
}

.collapse-chip-text {
  font-size: 11px;
  font-weight: 700;
  color: #FFFFFF;
  line-height: 1;
}

.selected-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18rpx 20rpx;
  background: #FFFFFF;
  border-top: 1rpx solid #EFEAE2;
  gap: 12rpx;
}

.selected-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.selected-name {
  font-size: 30rpx;
  font-weight: 700;
  color: #222;
}

.selected-meta {
  font-size: 22rpx;
  color: #777;
  margin-top: 2rpx;
}

.selected-actions {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex-shrink: 0;
}

.sel-btn {
  padding: 12rpx 22rpx;
  border-radius: 28rpx;

  &.ghost {
    background: #FFF6E8;
    border: 1rpx solid #E8C58E;
    .sel-btn-text { color: #A6600E; }
  }

  &.primary {
    background: #2D8B4E;
    .sel-btn-text { color: #FFFFFF; }
  }
}

.sel-btn-text {
  font-size: 24rpx;
  font-weight: 600;
}

.canvas-legend {
  padding: 14rpx 20rpx;
  background: #FAF8F4;
  border-top: 1rpx solid #EFEAE2;
  text-align: center;
}

.legend-text {
  font-size: 22rpx;
  color: #888;
}
</style>
