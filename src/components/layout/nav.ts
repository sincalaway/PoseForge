import type { LinkProps } from '@tanstack/react-router'
import {
  BookOpenIcon,
  GlobeIcon,
  IdCardIcon,
  WandSparklesIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  PersonStandingIcon,
  ShirtIcon,
  SparklesIcon,
  UserRoundIcon,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  title: string
  to: NonNullable<LinkProps['to']>
  icon: LucideIcon
  badge?: string
  countKey?: 'poses' | 'costumes' | 'portraits' | 'characters'
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    label: '工作台',
    items: [
      { title: '图库总览', to: '/', icon: LayoutDashboardIcon },
      { title: 'PoseForge · 灵姿图鉴', to: '/studio', icon: SparklesIcon, badge: 'PRO' },
      { title: '360 全景台', to: '/panorama', icon: GlobeIcon },
    ],
  },
  {
    label: '三大参考图库',
    items: [
      { title: '动作姿势库', to: '/poses', icon: PersonStandingIcon, countKey: 'poses' },
      { title: '服装穿搭库', to: '/costumes', icon: ShirtIcon, countKey: 'costumes' },
      { title: '人像颜值库', to: '/portraits', icon: UserRoundIcon, countKey: 'portraits' },
    ],
  },
  {
    label: '原创角色卡',
    items: [
      { title: '原创角色卡库', to: '/characters', icon: IdCardIcon, countKey: 'characters' },
      { title: '角色卡创作台', to: '/character-studio', icon: WandSparklesIcon },
    ],
  },
  {
    label: '配置与说明',
    items: [
      { title: 'API 接口配置', to: '/settings', icon: KeyRoundIcon },
      { title: '使用说明与免责声明', to: '/guide', icon: BookOpenIcon },
    ],
  },
]

const allItems = navGroups.flatMap((g) => g.items)

export function activeNavTo(pathname: string): string | undefined {
  let best: string | undefined
  for (const { to } of allItems) {
    const hit = to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`)
    if (hit && (!best || to.length > best.length)) best = to
  }
  return best
}

/** 侧边栏底部 GitHub 仓库链接 */
export const REPO_URL = 'https://github.com/sincalaway/PoseForge'
export const REPO_LABEL = 'GitHub · sincalaway/PoseForge'
