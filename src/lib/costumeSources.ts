import type { CostumeItem } from '@/types/gallery'

const SHISEI_REPOSITORY = 'https://github.com/wquguru/shisei'
const SHISEI_REVISION = '8f61ceab10e45f8d3afd254900903733a0ba76ee'
export const SHISEI_SOURCE_URLS = {
  repository: SHISEI_REPOSITORY,
  catalog: `${SHISEI_REPOSITORY}/blob/${SHISEI_REVISION}/data/costumes.json`,
  license: `${SHISEI_REPOSITORY}/blob/${SHISEI_REVISION}/LICENSE-images`,
}

export const COSTUME_SOURCES = [
  { id: 'gia', label: 'ギア · 写实', url: 'https://ai-costume-gallery.pages.dev/', notice: 'ギア（@giaaibusi）AI 服装参考。' },
  { id: 'gia-anime', label: 'ギア · 动漫', url: 'https://ai-costume-anime-gallery.pages.dev/', notice: '仅收录元数据，图片由ギア原站提供；使用请遵守原站说明。' },
  { id: 'charadb', label: 'たき AI · CharaDB', url: 'https://github.com/taki-ttt/charadb/blob/main/LICENSE', notice: '仅供参考，须遵守原作者限制；请阅读来源条款。' },
  { id: 'shisei', label: 'Shisei · 中国历代', url: 'https://github.com/wquguru/shisei', notice: 'wquguru 的 AI 生成服装参考，CC0；标注来源。并非专业历史服饰复原。' },
  { id: 'poseforge', label: 'PoseForge · sincalaway', url: 'https://github.com/sincalaway/PoseForge', notice: '用户确认此批图片仅可在 PoseForge 公开仓库展示与分发，不构成通用开放许可；原图来源 URL 未提供。' },
  { id: 'goohai', label: 'Goohai · 证件照', url: 'https://github.com/goohai/Goohaitools-comfyui', notice: 'goohai/Goohaitools-comfyui 的证件照服装参考（GPL-3.0），原图仅 128×180，生成时会附带文字描述。' },
  { id: 'hanfu', label: '形与衣 · 汉服', url: 'https://github.com/ban-ge/hanfu-pose', notice: 'ban-ge《形与衣》汉服人物参考图库，CC BY 4.0，可商用，使用时请注明作者与来源；AI 辅助创作，形制与礼制请结合史料核对。' },
  { id: 't8', label: 'T8 · AI Pose Workbench', url: 'https://github.com/T8mars/AI-Pose-Workbench-T8', notice: 'T8 系统原创素材，经去重后收录；著作权归原作者，未声明开放许可，请勿商用或再分发。' },
] as const

export function costumeSourceId(item: CostumeItem): string {
  return item.source || 'gia'
}

export function selectCostumeView(item: CostumeItem, id = item.selectedView || 'front'): CostumeItem {
  const view = item.views?.find((view) => view.id === id) || item.views?.find((view) => view.id === 'front') || item.views?.[0]
  return view ? { ...item, selectedView: view.id, 缩略图: view.缩略图, 预览图: view.预览图, 原图: view.原图 } : item
}
