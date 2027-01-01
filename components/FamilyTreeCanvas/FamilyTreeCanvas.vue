<template>
  <view class="tree-canvas-wrap">
    <!-- Top Refined Floating Toolbar -->
    <view class="canvas-toolbar">
      <view class="zoom-capsule">
        <view class="cap-btn" @tap="zoomOut">
          <text class="cap-btn-text">−</text>
        </view>
        <view class="cap-divider" />
        <text class="zoom-label" @tap="resetZoom">{{ Math.round(scale * 100) }}%</text>
        <view class="cap-divider" />
        <view class="cap-btn" @tap="zoomIn">
          <text class="cap-btn-text">＋</text>
        </view>
      </view>

      <view class="action-controls">
        <view v-if="hasSelfNode" class="tool-pill jade" @tap="focusOnSelf">
          <text class="tool-pill-text">📍 定位我</text>
        </view>
        <view class="tool-pill neutral" @tap="resetZoom">
          <text class="tool-pill-text dark">复位</text>
        </view>
        <view v-if="focusedNodeId" class="tool-pill active" @tap="clearFocus">
          <text class="tool-pill-text white">取消高亮</text>
        </view>
      </view>
    </view>

    <!-- Scrollable Heirloom Paper Viewport -->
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
          height: `${Math.max(460, Math.ceil(layout.height * scale))}px`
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
          <!-- Soft Alternating Generation Bands & Bamboo Labels -->
          <view
            v-for="(row, rIdx) in layout.genRows"
            :key="row.generation"
            class="gen-band"
            :class="{ 'is-alt': rIdx % 2 === 1 }"
            :style="{
              top: `${row.bandTop}px`,
              height: `${ROW_H}px`,
              width: `${layout.width}px`
            }"
          >
            <view class="gen-tag-pill">
              <text class="gen-tag-num">第{{ row.generation }}代</text>
              <text v-if="row.subLabel" class="gen-tag-sub">{{ row.subLabel }}</text>
            </view>
          </view>

          <!-- Warm Bamboo-Gold Orthogonal Lineage Connectors -->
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

          <!-- Refined Junction Dots on Branch Splits -->
          <view
            v-for="dot in layout.junctions"
            :key="dot.id"
            class="junction-dot"
            :class="{
              'is-highlighted': dot.highlighted,
              'is-dimmed': !!focusedNodeId && !dot.highlighted
            }"
            :style="{
              left: `${dot.x - 4}px`,
              top: `${dot.y - 4}px`
            }"
          />

          <!-- Heirloom Member Cards -->
          <view
            v-for="item in layout.nodes"
            :key="item.id"
            class="tree-node-card"
            :class="{
              'gender-male': item.member.gender === 1,
              'gender-female': item.member.gender === 2,
              'is-deceased': item.isDeceased,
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
            <!-- Top Accent Bar -->
            <view class="card-top-bar" />

            <!-- Self Crown Ribbon -->
            <view v-if="item.isSelf" class="self-ribbon">
              <text class="self-ribbon-text">✦ 我</text>
            </view>

            <!-- Avatar with Soft Ring -->
            <view class="node-avatar-ring">
              <view class="node-avatar-circle" :style="{ background: getAvatarBg(item.member.gender, item.isDeceased) }">
                <image
                  v-if="item.member.avatar"
                  class="node-avatar-img"
                  :src="item.member.avatar"
                  mode="aspectFill"
                />
                <text v-else class="node-avatar-surname">{{ getInitial(item.member.name) }}</text>
              </view>
            </view>

            <!-- Name + Memorial Icon -->
            <view class="node-name-line">
              <text class="node-name">{{ item.member.name }}</text>
              <text v-if="item.isDeceased" class="memorial-dot">🕯️</text>
            </view>

            <!-- Soft Tinted Relation Pill -->
            <view class="node-rel-pill">
              <text class="node-rel-text">{{ formatShortRelation(item.member.relation, item.generation) }}</text>
            </view>

            <!-- Collapse / Expand Subtree Toggle -->
            <view
              v-if="item.totalChildren > 0"
              class="collapse-chip"
              :class="{ 'is-collapsed': item.collapsed }"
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

    <!-- Sleek Bottom Selected Member Card -->
    <view v-if="selectedMember" class="selected-bar">
      <view class="selected-left">
        <view class="sel-avatar" :style="{ background: getAvatarBg(selectedMember.gender, isMemberDeceased(selectedMember)) }">
          <text class="sel-avatar-text">{{ getInitial(selectedMember.name) }}</text>
        </view>
        <view class="selected-info">
          <text class="selected-name">{{ selectedMember.name }}</text>
          <text class="selected-meta">
            第{{ selectedMember.generation || 1 }}代 · {{ selectedMember.relation || '家族成员' }}
          </text>
        </view>
      </view>
      <view class="selected-actions">
        <view class="sel-btn ghost" @tap="toggleLineageFocus(selectedMember._id || '')">
          <text class="sel-btn-text">{{ focusedNodeId === selectedMember._id ? '取消高亮' : '✨ 血脉' }}</text>
        </view>
        <view class="sel-btn primary" @tap="emitOpenDetail(selectedMember)">
          <text class="sel-btn-text">详情 ›</text>
        </view>
      </view>
    </view>

    <!-- Minimal Footer Hint -->
    <view v-else class="canvas-legend">
      <view class="legend-dots">
        <view class="ld-item"><view class="ld-swatch male" /><text class="ld-text">男</text></view>
        <view class="ld-item"><view class="ld-swatch female" /><text class="ld-text">女</text></view>
        <view class="ld-item"><view class="ld-swatch self" /><text class="ld-text">本人</text></view>
      </view>
      <text class="legend-tip">单击选人高亮血脉 · 再次点击看详情</text>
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

// Refined Heirloom Card Geometry (px)
const NODE_W = 118
const NODE_H = 122
const GAP_X = 28
const ROW_H = 178
const PAD_LEFT = 104
const PAD_RIGHT = 48
const PAD_TOP = 30
const PAD_BOTTOM = 56
const LINE_THICK = 2

const scale = ref(0.92)
const scrollLeft = ref(0)
const scrollTop = ref(0)
const selectedNodeId = ref('')
const focusedNodeId = ref('')
const collapsedIds = ref<Record<string, boolean>>({})

const isMemberDeceased = (m?: FamilyMember | null) =>
  !!(m && (m.deathDate || m.graveAddress || m.graveLocation))

const getAvatarBg = (gender?: number, deceased?: boolean) => {
  if (deceased) return 'linear-gradient(135deg, #7C8782, #5F6B66)'
  if (gender === 2) return 'linear-gradient(135deg, #E3849F, #C95B7B)'
  if (gender === 1) return 'linear-gradient(135deg, #3A9E62, #237444)'
  return 'linear-gradient(135deg, #C79A54, #9E7333)'
}

const getInitial = (name?: string) => {
  const s = (name || '').trim()
  if (!s) return '亲'
  return s.length >= 2 ? s.slice(-1) : s.charAt(0)
}

const formatShortRelation = (relation?: string, gen = 1) => {
  if (!relation) return `第${gen}代`
  // 如果有多个关系用 "/" 拼接，树图卡片只展示最简洁的主称谓
  const first = relation.split('/')[0].trim()
  return first.length > 7 ? first.slice(0, 7) + '…' : first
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

// Direct lineage set (ancestors + self + descendants)
const lineageSet = computed(() => {
  const set = new Set<string>()
  const targetId = focusedNodeId.value
  if (!targetId) return set

  const { map, parentMap } = memberIndex.value
  let cur: string | undefined = targetId
  let guard = 0
  while (cur && guard < 30) {
    set.add(cur)
    cur = parentMap[cur]
    guard += 1
  }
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
  isDeceased: boolean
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

interface JunctionDot {
  id: string
  x: number
  y: number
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
  const junctions: JunctionDot[] = []
  const genSet = new Set<number>()
  let maxRight = 0
  let maxBottom = 0

  const placeNode = (node: FamilyMember, leftX: number, fallbackDepth: number): LayoutNode => {
    const id = node._id || `${node.name}-${fallbackDepth}`
    const gen = node.generation || fallbackDepth
    genSet.add(gen)
    const subW = widthCache.get(id) || NODE_W
    const x = leftX + (subW - NODE_W) / 2
    const y = PAD_TOP + (gen - minGen) * ROW_H + 14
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
      isDeceased: isMemberDeceased(node),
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

      const parentBottomY = y + NODE_H
      const minChildY = Math.min(...placedChildren.map((c) => c.y))
      const busY = Math.round(parentBottomY + Math.max(22, (minChildY - parentBottomY) / 2))
      const anyChildHL = placedChildren.some((c) => c.highlighted)
      const parentHL = ln.highlighted && anyChildHL
      const thick = parentHL ? 3 : LINE_THICK

      // 1. Vertical stem from parent
      segments.push({
        id: `p-${id}`,
        x: Math.round(cx - thick / 2),
        y: parentBottomY,
        w: thick,
        h: Math.max(2, busY - parentBottomY),
        highlighted: parentHL
      })

      // Junction dot at branch split
      if (placedChildren.length > 1) {
        junctions.push({
          id: `j-${id}`,
          x: Math.round(cx),
          y: busY,
          highlighted: parentHL
        })
      }

      // 2. Horizontal bus bar
      const xs = placedChildren.map((c) => c.cx).concat([cx])
      const minX = Math.min(...xs)
      const maxX = Math.max(...xs)
      if (maxX - minX > 1) {
        segments.push({
          id: `bus-${id}`,
          x: Math.round(minX),
          y: Math.round(busY - thick / 2),
          w: Math.round(maxX - minX + thick),
          h: thick,
          highlighted: parentHL
        })
      }

      // 3. Drop stems into each child
      placedChildren.forEach((c) => {
        const segHL = ln.highlighted && c.highlighted
        const cThick = segHL ? 3 : LINE_THICK
        segments.push({
          id: `c-${id}-${c.id}`,
          x: Math.round(c.cx - cThick / 2),
          y: busY,
          w: cThick,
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
    rootCursorX += rw + GAP_X * 1.4
  })

  const genRows = Array.from(genSet)
    .sort((a, b) => a - b)
    .map((g) => {
      const fullLabel = getRelativeGenerationLabel(g, myGen)
      const parts = fullLabel.split(' · ')
      return {
        generation: g,
        subLabel: parts[1] ? parts[1].replace(/（.*）/, '') : '',
        bandTop: PAD_TOP + (g - minGen) * ROW_H - 12
      }
    })

  return {
    nodes,
    segments,
    junctions,
    genRows,
    width: Math.max(360, Math.round(maxRight + PAD_RIGHT)),
    height: Math.max(460, Math.round(maxBottom + PAD_BOTTOM))
  }
})

const zoomIn = () => {
  scale.value = Math.min(1.3, Number((scale.value + 0.14).toFixed(2)))
}

const zoomOut = () => {
  scale.value = Math.max(0.54, Number((scale.value - 0.14).toFixed(2)))
}

const resetZoom = () => {
  scale.value = 0.92
  scrollLeft.value = 0
  scrollTop.value = 0
}

const scrollToNode = (memberId: string) => {
  const target = layout.value.nodes.find((n) => n.id === memberId)
  if (!target) return
  scrollLeft.value = Math.max(0, Math.round(target.cx * scale.value - 175))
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
  background: #FBF8F1;
  border-radius: 28rpx;
  overflow: hidden;
  border: 2rpx solid #E4DAC8;
  box-shadow: 0 10rpx 32rpx rgba(64, 52, 34, 0.08);
  margin: 0 24rpx 28rpx;
}

.canvas-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 20rpx;
  background: linear-gradient(180deg, #FFFFFF 0%, #FAF7F0 100%);
  border-bottom: 1rpx solid #ECE4D6;
  gap: 12rpx;
}

.zoom-capsule {
  display: flex;
  align-items: center;
  background: #F2EDE3;
  border: 1rpx solid #E3D9C7;
  border-radius: 999rpx;
  padding: 4rpx 6rpx;
}

.cap-btn {
  width: 48rpx;
  height: 44rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;

  &:active { background: #E3DACB; }
}

.cap-btn-text {
  font-size: 26rpx;
  font-weight: 700;
  color: #3C352B;
}

.cap-divider {
  width: 1rpx;
  height: 22rpx;
  background: #DCD2C0;
}

.zoom-label {
  font-size: 22rpx;
  color: #5E5345;
  min-width: 74rpx;
  text-align: center;
  font-weight: 700;
}

.action-controls {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.tool-pill {
  height: 50rpx;
  padding: 0 18rpx;
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  justify-content: center;

  &.jade {
    background: #E8F5EC;
    border: 1rpx solid #C4E3CE;
  }

  &.neutral {
    background: #F2EDE3;
    border: 1rpx solid #E2D9C9;
  }

  &.active {
    background: #2D8B4E;
  }

  &:active { opacity: 0.8; }
}

.tool-pill-text {
  font-size: 22rpx;
  font-weight: 700;
  color: #237444;

  &.dark { color: #5C5245; }
  &.white { color: #FFFFFF; }
}

.tree-scroll-view {
  width: 100%;
  height: 820rpx;
  background: linear-gradient(180deg, #FBF8F1 0%, #F5EFE3 100%);
}

.tree-stage-outer,
.tree-stage-inner {
  position: relative;
}

.gen-band {
  position: absolute;
  left: 0;
  display: flex;
  align-items: center;
  pointer-events: none;
  border-bottom: 1px dashed rgba(178, 162, 134, 0.28);

  &.is-alt {
    background: rgba(236, 227, 210, 0.28);
  }
}

.gen-tag-pill {
  margin-left: 12px;
  padding: 6px 10px;
  border-radius: 12px;
  background: rgba(255, 253, 248, 0.92);
  border: 1px solid #DFD3BE;
  box-shadow: 0 2px 8px rgba(72, 58, 36, 0.06);
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 66px;
}

.gen-tag-num {
  font-size: 12px;
  font-weight: 700;
  color: #2D6B44;
  line-height: 1.25;
}

.gen-tag-sub {
  font-size: 10px;
  color: #8E7F69;
  margin-top: 2px;
}

.connector-seg {
  position: absolute;
  background: #C6B79D;
  border-radius: 2px;
  pointer-events: none;
  transition: background-color 0.2s, opacity 0.2s;

  &.is-highlighted {
    background: #2D8B4E;
    box-shadow: 0 0 6px rgba(45, 139, 78, 0.35);
    z-index: 2;
  }

  &.is-dimmed {
    opacity: 0.22;
  }
}

.junction-dot {
  position: absolute;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #FBF8F1;
  border: 2px solid #B6A487;
  pointer-events: none;
  z-index: 2;

  &.is-highlighted {
    background: #2D8B4E;
    border-color: #2D8B4E;
    z-index: 3;
  }

  &.is-dimmed {
    opacity: 0.22;
  }
}

.tree-node-card {
  position: absolute;
  background: #FFFFFF;
  border-radius: 16px;
  border: 1.5px solid #E5DAC7;
  box-shadow: 0 6px 16px rgba(68, 54, 34, 0.08);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 12px 8px 10px;
  overflow: visible;
  z-index: 3;
  transition: transform 0.16s ease, opacity 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;

  &:active {
    transform: scale(0.96);
  }

  .card-top-bar {
    position: absolute;
    top: 0;
    left: 16px;
    right: 16px;
    height: 3.5px;
    border-radius: 0 0 4px 4px;
    background: #C7B28E;
  }

  &.gender-male {
    border-color: #CBE2D3;
    .card-top-bar { background: linear-gradient(90deg, #3A9E62, #2D8B4E); }
  }

  &.gender-female {
    border-color: #F0CED9;
    .card-top-bar { background: linear-gradient(90deg, #E68AA4, #D96B8A); }
  }

  &.is-deceased {
    background: #F7F6F3;
    border-color: #D2D5D2;
    .card-top-bar { background: #8B9690; }
  }

  &.is-self {
    background: linear-gradient(180deg, #F6FCF8 0%, #FFFFFF 100%);
    border: 2px solid #2D8B4E;
    box-shadow: 0 8px 22px rgba(45, 139, 78, 0.18);
  }

  &.is-selected {
    border: 2px solid #D98A2B;
    box-shadow: 0 10px 24px rgba(217, 138, 43, 0.26);
    z-index: 6;
  }

  &.is-highlighted {
    border: 2px solid #2D8B4E;
    box-shadow: 0 8px 22px rgba(45, 139, 78, 0.24);
    z-index: 5;
  }

  &.is-dimmed {
    opacity: 0.28;
  }
}

.self-ribbon {
  position: absolute;
  top: -10px;
  right: 8px;
  padding: 2px 7px;
  border-radius: 999px;
  background: linear-gradient(135deg, #2D8B4E, #45A868);
  box-shadow: 0 2px 6px rgba(45, 139, 78, 0.3);
}

.self-ribbon-text {
  font-size: 10px;
  font-weight: 700;
  color: #FFFFFF;
}

.node-avatar-ring {
  padding: 2.5px;
  border-radius: 50%;
  background: #F5F0E6;
  margin-bottom: 6px;
}

.node-avatar-circle {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.12);
}

.node-avatar-img {
  width: 100%;
  height: 100%;
}

.node-avatar-surname {
  font-size: 19px;
  font-weight: 700;
  color: #FFFFFF;
}

.node-name-line {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  max-width: 100%;
}

.node-name {
  font-size: 14px;
  font-weight: 700;
  color: #1F2421;
  max-width: 88px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.memorial-dot {
  font-size: 11px;
}

.node-rel-pill {
  margin-top: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #F4EFE5;
  max-width: 102px;
}

.node-rel-text {
  font-size: 10.5px;
  color: #746755;
  font-weight: 600;
  display: block;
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
  padding: 0 7px;
  border-radius: 999px;
  background: #FFFFFF;
  border: 1.5px solid #2D8B4E;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 7;

  &.is-collapsed {
    background: #2D8B4E;
    .collapse-chip-text { color: #FFFFFF; }
  }
}

.collapse-chip-text {
  font-size: 11px;
  font-weight: 700;
  color: #2D8B4E;
  line-height: 1;
}

.selected-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18rpx 22rpx;
  background: #FFFFFF;
  border-top: 1rpx solid #ECE4D6;
  gap: 12rpx;
}

.selected-left {
  display: flex;
  align-items: center;
  gap: 14rpx;
  min-width: 0;
  flex: 1;
}

.sel-avatar {
  width: 68rpx;
  height: 68rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.sel-avatar-text {
  font-size: 30rpx;
  font-weight: 700;
  color: #FFFFFF;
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
  color: #7A7064;
  margin-top: 2rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.selected-actions {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex-shrink: 0;
}

.sel-btn {
  padding: 12rpx 22rpx;
  border-radius: 999rpx;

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
  font-weight: 700;
}

.canvas-legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14rpx 22rpx;
  background: #FAF7F0;
  border-top: 1rpx solid #ECE4D6;
  gap: 12rpx;
}

.legend-dots {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.ld-item {
  display: flex;
  align-items: center;
  gap: 6rpx;
}

.ld-swatch {
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;

  &.male { background: #2D8B4E; }
  &.female { background: #D96B8A; }
  &.self { background: #D98A2B; }
}

.ld-text {
  font-size: 21rpx;
  color: #746755;
}

.legend-tip {
  font-size: 21rpx;
  color: #8C8070;
}
</style>
