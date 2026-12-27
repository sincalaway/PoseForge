import { queryOptions } from '@tanstack/react-query'
import type { CharacterCardItem, CostumeItem, PortraitItem, PoseGroup, PoseItem } from '@/types/gallery'

export const ANGLES = ['正面', '俯视', '仰视', '侧面', '斜侧'] as const

export const PREFERRED_POSE_LINE_ORDER = [
  '全身单人・标准系',
  '上半身单人',
  '全身单人・性感系',
  '双人缠绵',
] as const

export const NSFW_POSE_SYSTEMS = new Set(['全身单人・性感系', '双人缠绵'])
export const NSFW_COSTUME_CATEGORIES = new Set(['内衣・睡衣', '性感穿搭'])

export interface GalleryImageStats {
  originalFiles: number
  thumbnailFiles: number
  localImageFiles: number
}

export function countBy<T>(items: readonly T[], getCategory: (item: T) => string): [string, number][] {
  const counts = new Map<string, number>()
  for (const item of items) {
    const category = getCategory(item) || '未分类'
    counts.set(category, (counts.get(category) ?? 0) + 1)
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'zh-CN'))
}

/** T8 · AI Pose Workbench 素材来源标识，在各图库中作为独立分类展示 */
export const T8_SOURCE = 't8'

export function isT8Item(item: { source?: string }): boolean {
  return item.source === T8_SOURCE
}

/** goohai/Goohaitools-comfyui 证件照服装与发型 */
export const GOOHAI_SOURCE = 'goohai'

export function isGoohaiItem(item: { source?: string }): boolean {
  return item.source === GOOHAI_SOURCE
}

/** ban-ge/hanfu-pose 形与衣：汉服服装、内搭、发型、头饰与姿势（CC BY 4.0） */
export const HANFU_SOURCE = 'hanfu'

export function isHanfuItem(item: { source?: string }): boolean {
  return item.source === HANFU_SOURCE
}

export function isT8PoseGroup(group: PoseGroup): boolean {
  return group.items.some(isT8Item)
}

export function isNsfwPoseSystem(system: string): boolean {
  return NSFW_POSE_SYSTEMS.has(system)
}

export function isNsfwPose(item: PoseItem | PoseGroup): boolean {
  const sys = '体系' in item ? item.体系 : item.system
  return NSFW_POSE_SYSTEMS.has(sys)
}

export function isNsfwCostumeCategory(category: string): boolean {
  return NSFW_COSTUME_CATEGORIES.has(category)
}

export function isNsfwCostume(item: CostumeItem): boolean {
  return Boolean(item.敏感) || NSFW_COSTUME_CATEGORIES.has(item.分类)
}

export function buildPoseGroups(items: PoseItem[]): { items: PoseItem[]; groups: PoseGroup[]; lines: string[] } {
  const rawLines = [...new Set(items.map((x) => x.体系))]
  const lines = rawLines.sort((a, b) => {
    const ia = PREFERRED_POSE_LINE_ORDER.indexOf(a as (typeof PREFERRED_POSE_LINE_ORDER)[number])
    const ib = PREFERRED_POSE_LINE_ORDER.indexOf(b as (typeof PREFERRED_POSE_LINE_ORDER)[number])
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
  })
  const groupMap = new Map<string, PoseGroup>()
  const groups: PoseGroup[] = []

  for (const item of items) {
    const key = `${item.体系}|${item.姿势编号 || item.id}`
    let group = groupMap.get(key)
    if (!group) {
      group = {
        key,
        system: item.体系,
        number: item.姿势编号,
        name: item.姿势名称,
        category: item.分类,
        items: [],
        angles: {},
        order: [],
      }
      groupMap.set(key, group)
      groups.push(group)
    }
    group.items.push(item)
    if (item.角度 && !group.angles[item.角度]) {
      group.angles[item.角度] = item
    }
  }

  groups.sort((a, b) => lines.indexOf(a.system) - lines.indexOf(b.system) || String(a.number).localeCompare(String(b.number)))
  for (const group of groups) {
    group.order = ANGLES.map((a) => group.angles[a]).filter(Boolean)
    for (const item of group.items) {
      if (!group.order.includes(item)) group.order.push(item)
    }
  }

  return { items, groups, lines }
}

export const posesQuery = queryOptions({
  queryKey: ['gallery', 'poses'],
  staleTime: Infinity,
  queryFn: async () => {
    const lists = await Promise.all(['/data/pose-zh.json', '/data/pose-t8-zh.json', '/data/pose-hanfu-zh.json'].map(async (url) => {
      const res = await fetch(url, { cache: 'no-cache' })
      if (!res.ok) throw new Error(`加载姿势数据失败: HTTP ${res.status}`)
      return (await res.json()) as PoseItem[]
    }))
    return buildPoseGroups(lists.flat())
  },
})

export const costumesQuery = queryOptions({
  queryKey: ['gallery', 'costumes'],
  staleTime: Infinity,
  queryFn: async () => {
    const lists = await Promise.all(['/data/costume-zh.json', '/data/costume-anime-zh.json', '/data/costume-gia-anime-zh.json', '/data/costume-shisei-zh.json', '/data/costume-poseforge-zh.json?v=ad21f91', '/data/costume-t8-zh.json', '/data/costume-goohai-zh.json', '/data/costume-hanfu-zh.json'].map(async (url) => {
      const res = await fetch(url, { cache: 'no-cache' })
      if (!res.ok) throw new Error(`加载服装数据失败: HTTP ${res.status}`)
      return (await res.json()) as CostumeItem[]
    }))
    return lists.flat()
  },
})

export const portraitsQuery = queryOptions({
  queryKey: ['gallery', 'portraits'],
  staleTime: Infinity,
  queryFn: async () => {
    const lists = await Promise.all(['/data/portrait-zh.json', '/data/portrait-t8-zh.json', '/data/portrait-goohai-zh.json', '/data/portrait-hanfu-zh.json'].map(async (url) => {
      const res = await fetch(url, { cache: 'no-cache' })
      if (!res.ok) throw new Error(`加载人像数据失败: HTTP ${res.status}`)
      return (await res.json()) as PortraitItem[]
    }))
    return lists.flat()
  },
})

export const charactersQuery = queryOptions({
  queryKey: ['gallery', 'characters'],
  staleTime: Infinity,
  queryFn: async () => {
    const res = await fetch('/data/character-zh.json', { cache: 'no-cache' })
    if (!res.ok) throw new Error(`加载角色卡数据失败: HTTP ${res.status}`)
    return (await res.json()) as CharacterCardItem[]
  },
})

export const galleryImageStatsQuery = queryOptions({
  queryKey: ['gallery', 'image-stats'],
  staleTime: Infinity,
  queryFn: async () => {
    const res = await fetch('/data/gallery-stats.json', { cache: 'no-cache' })
    if (!res.ok) throw new Error(`加载图片统计失败: HTTP ${res.status}`)
    return (await res.json()) as GalleryImageStats
  },
})
