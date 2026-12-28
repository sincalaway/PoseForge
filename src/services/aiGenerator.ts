import type { ApiConfig, ExtraReferenceImage, ImageProviderId, PoseItem, PortraitItem, RecipeState } from '@/types/gallery'
import { getGptInputFidelity } from '@/lib/gptImageCapabilities'
import { applyWorkflowOverrides, getWorkflowImages, validateReferenceCombinations, workflowIdentity, type ComfyObjectInfo } from '@/lib/comfyWorkflowParameters'
import { poseImagePath, referenceImageUrl } from '@/lib/recipeImages'
import qwen21MultiReferenceWorkflow from '@/workflows/qwen_image_2_1_multiref.api.json'
import { IMAGE_PROVIDER_ADAPTERS } from '@/services/providers/registry'
import type { ProviderGenerationContext } from '@/services/providers/context'

export interface ProviderModelOption {
  value: string
  label: string
}

export interface PreparedComfyGeneration {
  workflow: Record<string, unknown>
}

export const PROVIDER_META: Record<
  ImageProviderId,
  {
    id: ImageProviderId
    name: string
    shortName: string
    defaultBaseUrl: string
    docUrl: string
    models: ProviderModelOption[]
  }
> = {
  gpt: {
    id: 'gpt',
    name: 'OpenAI 兼容接口',
    shortName: 'OpenAI',
    defaultBaseUrl: 'https://api.openai.com/v1',
    docUrl: 'https://platform.openai.com/docs/guides/image-generation',
    models: [
      { value: 'gpt-image-2.6-sunburst', label: 'gpt-image-2.6-sunburst' },
      { value: 'gpt-image-2.6-flare', label: 'gpt-image-2.6-flare' },
      { value: 'gpt-image-2.5', label: 'gpt-image-2.5' },
      { value: 'gpt-image-2.5-sunburst', label: 'gpt-image-2.5-sunburst' },
      { value: 'gpt-image-2.5-flare', label: 'gpt-image-2.5-flare' },
      { value: 'gpt-image-2', label: 'gpt-image-2' },
      { value: 'gpt-image-1.5', label: 'gpt-image-1.5' },
      { value: 'gpt-image-1', label: 'gpt-image-1' },
      { value: 'custom', label: '自定义模型 ID' },
    ],
  },
  modelscope: {
    id: 'modelscope',
    name: 'ModelScope（魔搭）',
    shortName: 'ModelScope',
    defaultBaseUrl: 'https://api-inference.modelscope.cn',
    docUrl: 'https://www.modelscope.cn/docs/model-service/API-Inference/intro',
    models: [
      { value: 'Qwen/Qwen-Image-Edit-2511', label: 'Qwen/Qwen-Image-Edit-2511（图像编辑）' },
      { value: 'Qwen/Qwen-Image', label: 'Qwen/Qwen-Image（文生图）' },
      { value: 'Tongyi-MAI/Z-Image-Turbo', label: 'Tongyi-MAI/Z-Image-Turbo' },
      { value: 'custom', label: '自定义模型 ID' },
    ],
  },
  comfyui: {
    id: 'comfyui',
    name: '本地 ComfyUI',
    shortName: 'ComfyUI',
    // 本地开发时走 /comfy 同源代理；线上站点默认直连 127.0.0.1:8188
    defaultBaseUrl: defaultComfyBaseUrl(),
    docUrl: 'https://docs.comfy.org/essentials/comfyui_server',
    models: [
      { value: 'qwen_image_2.1', label: 'qwen_image_2.1（由工作流决定）' },
      { value: 'custom', label: '自定义名称（仅用于记录显示）' },
    ],
  },
}

export const STYLE_PRESETS: Record<string, { label: string; prompt: string }> = {
  none: {
    label: '无预设（跟随参考图）',
    prompt: '',
  },
  realistic: {
    label: '写实人像写真',
    prompt: '高品质写实商业人像摄影，85mm 人像镜头质感，柔和自然的光线与真实肤质、服装材质。\n\n人物整体身形高挑挺拔，体态优雅舒展，肩颈线条自然舒展，腰线清晰，腿部线条修长流畅，身体各部位比例协调，具有自然优雅的模特气质。视觉上呈现高挑、轻盈、匀称的身材效果，符合真实人体解剖结构，不刻意夸张头身比例，不进行不自然的肢体拉伸。\n\n构图根据景别自适应调整：\n- 全身构图：采用纵向人像构图，人物完整呈现，从头顶到脚部全部入画。人物作为画面绝对主体，占据画面约85%—92%的纵向高度。适当减少头顶和脚下的空白空间。采用自然略低机位或腰部附近的拍摄视角，保持相机水平，避免俯拍。合理呈现腰线、胯部与腿部比例，突出腿部纵向线条，使人物视觉上显得高挑修长。避免人物在画面中占比过小、腿部被压缩、头重脚轻或身体比例失调。\n- 半身及近景构图：严格遵循参考图的景别、人物姿态和构图，不强行拉长身体，不改变人物头肩比例，保持自然优雅的肩颈线条与身体比例。\n镜头透视自然，避免广角畸变和不合理透视。主体清晰对焦，按照实际景别保留适当景深。肌肤纹理、发丝与织物细节清楚自然，画面通透，避免模糊、过度磨皮与过度锐化，8K 高清质感。',
  },
  fashion: {
    label: '日韩杂志画报',
    prompt: '日韩时尚穿搭杂志画报风格，干净极简摄影棚背景，高级色调，突出人物颜值与服装剪裁。',
  },
  film: {
    label: '复古胶片写真',
    prompt: '35mm 富士胶片摄影质感，轻微胶片颗粒，柔和复古暖调，自然街拍光影与电影呼吸感。',
  },
  semi_real: {
    label: '2.5D 游戏原画立绘',
    prompt: '2.5D 半写实高精度游戏角色原画，唯美厚涂光影，精致五官与华丽布料金属质感。',
  },
  anime: {
    label: '日系二次元插画',
    prompt: '日系精致二次元插画风格，细腻赛璐璐与厚涂光影过渡，动漫角色立绘质感，色彩通透干净。',
  },
  cel_anime: {
    label: '新海诚感动画电影',
    prompt: '动画电影级画面质感，清澈高饱和光影，细腻体积光与发丝高光，干净唯美的动漫色彩。',
  },
  manga: {
    label: '日式黑白漫画网点',
    prompt: '日本黑白漫画原稿风格，利落精准的G笔线稿，细腻漫画网点纸阴影与层次对比。',
  },
  render3d: {
    label: '3D 次世代角色渲染',
    prompt: 'Unreal Engine 5 / Octane Render 次世代 3D 角色渲染，细腻次表面散射肌肤材质，电影级布光。',
  },
  chibi_box: {
    label: '3D 潮玩手办质感',
    prompt: '高品质 PVC 涂装完成品手办质感，柔和摄影棚柔光箱布光，精致材质高光与微距景深。',
  },
  cyberpunk: {
    label: '赛博朋克霓虹',
    prompt: '赛博朋克科幻视觉风格，雨夜霓虹冷暖双色轮廓光，未来感材质反光与电影级氛围。',
  },
  concept_sheet: {
    label: '角色设定集立绘（纯白底）',
    prompt: '标准角色设定集全身立绘，纯白干净无杂物背景，均匀漫反射布光，清晰展示全身服装结构与配饰细节。',
  },
}

// 按实际传入模型的图片顺序动态生成「图1 / 图2 / 图3...」明确指代，支持附加上传图片
// 用自然语言逐项描述（人物 / 服装 / 姿势），实测比堆砌要点更能让多图编辑模型还原服装、避免照搬人体模型线条
const PHOTO_STYLES = new Set(['realistic', 'fashion', 'film'])

/** T8 姿势的「检索」字段内含逐句动作说明：id 名称 分类 说明 角度 T8 */
function poseDetail(pose: PoseItem): string {
  if (pose.描述) return pose.描述.replace(/[。.]$/, '')
  if (pose.source !== 't8') return ''
  const parts = (pose.检索 || '').split(' ')
  return parts.length > 5 ? parts.slice(3, -2).join(' ').trim() : ''
}

// 服装名称里的配饰单品 → 佩戴位置（T8 等服装图带耳饰、手镯、包袋时，明确戴在哪里、怎么拿）
const ACCESSORY_PLACEMENTS: Array<[RegExp, string]> = [
  [/(耳扣|耳骨夹)(一只)?$/, '戴在一侧耳廓上'],
  [/(耳环|耳饰|耳夹|耳钉|耳坠|耳圈)(一对|一副)?$/, '戴在双耳耳垂上'],
  [/(手镯|镯|手链|手环|护腕|手表)(一组|一对)?$/, '戴在手腕上'],
  [/(戒指|指环)$/, '戴在手指上'],
  [/(项链|颈链|锁骨链|颈饰)$/, '戴在颈部'],
  [/(发夹|发卡|发饰|发箍|发带)$/, '戴在头发上'],
  [/(墨镜|眼镜)$/, '戴在脸上'],
  [/(帽|贝雷帽|礼帽)$/, '戴在头上'],
  [/围巾$/, '围在颈部'],
  [/手套$/, '戴在双手上'],
  [/(腰带|腰扣)$/, '系在腰间'],
  [/胸针$/, '别在胸前'],
  [/腰包$/, '系在腰间'],
  [/斜挎包$/, '斜挎在身上'],
  [/(双肩包|背包)$/, '背在背上'],
  [/(肩包|单肩包|腋下包)$/, '挎在肩上'],
  [/(折扇|团扇|扇子|羽扇)$/, '拿在一只手中，手握扇柄，扇面展开'],
  [/(阳伞|雨伞|伞)$/, '拿在一只手中，手握伞柄'],
  [/(手杖|权杖)$/, '拿在一只手中，手握杖柄'],
  [/(手拿包|手拿短袋|手拿袋|夹包|手包)$/, '握在一只手中，手指自然弯曲握住包身'],
  [/(手提包|手提袋|手袋)$/, '提在一只手中，手握提手'],
  [/(包|袋|盒|匣|提篮|篮)$/, '拿在一只手中，手握提手或包身'],
]

export function costumeAccessoryPlacements(name: string): string[] {
  const title = name.includes('｜') ? name.slice(name.indexOf('｜') + 1) : name
  const out: string[] = []
  for (const raw of title.split(/[・、，,+＋()（）配及和]/)) {
    const item = raw.trim()
    if (!item || /(鞋|口袋|衣袋|裤袋)$/.test(item)) continue
    const hit = ACCESSORY_PLACEMENTS.find(([re]) => re.test(item))
    if (hit) out.push(`${item}${hit[1]}`)
  }
  return out
}

export interface RecipePromptOptions {
  /** 姿势图走深度 ControlNet，不作为编号参考图 */
  poseDepthControl?: boolean
}

/** 汉服发型/头饰图没有人脸：单独锚定一位真人，避免模型沿用姿势图白模的 3D 材质 */
function hanfuPersonClause(portrait: PortraitItem, isPhoto: boolean, faceRef = 0): string {
  const g = portrait.性别 || (/男/.test(portrait.发型名称) ? '男' : /女/.test(portrait.发型名称) ? '女' : '')
  const gender = g === '男' ? '男性' : g === '女' ? '女性' : '人物（性别与气质与该发型相符）'
  if (faceRef) return isPhoto
    ? `• 人物：画面主体是一位真实的成年${gender}，真人摄影效果，脸型、五官与肤色以图${faceRef}的人脸为准，脸、颈、手臂等所有裸露皮肤是同一种真实自然的肤色与皮肤纹理；不要沿用姿势图人体模型的灰白或米白材质、3D 渲染、CG、塑料或蜡像质感，也不要沿用姿势图的背景。`
    : `• 人物：画面主体是一位成年${gender}，脸型与五官以图${faceRef}的人脸为准，所有裸露皮肤肤色统一；不要沿用姿势图人体模型的灰白材质与背景。`
  return isPhoto
    ? `• 人物：画面主体是一位真实的成年东方${gender}，真人摄影效果，脸型与五官自然生成、端正清秀，脸、颈、手臂等所有裸露皮肤是同一种真实自然的肤色与皮肤纹理；不要沿用姿势图人体模型的灰白或米白材质、3D 渲染、CG、塑料或蜡像质感，也不要沿用姿势图的背景。`
    : `• 人物：画面主体是一位成年东方${gender}，脸型与五官自然生成，所有裸露皮肤肤色统一；不要沿用姿势图人体模型的灰白材质与背景。`
}

export function buildRecipePrompt(recipe: RecipeState, stylePreset = 'realistic', workflowImages: ExtraReferenceImage[] = [], options: RecipePromptOptions = {}): string {
  const styleInfo = STYLE_PRESETS[stylePreset] ?? STYLE_PRESETS.realistic
  const isPhoto = PHOTO_STYLES.has(stylePreset)
  const faceRefs = workflowImages.filter((image) => image.role === 'face')
  const faceless = !recipe.portrait && !faceRefs.length && !workflowImages.some((image) => image.role === 'character_sheet') && Boolean(recipe.costume && recipe.pose)
  // 人脸参考排在人像、服装、姿势之后（四图预设的图4），先算出它的编号供人像条款引用
  const faceIdx = faceRefs.length
    ? workflowImages.filter((image) => image.role === 'character_sheet').length + [recipe.portrait, recipe.costume, recipe.pose && !(options.poseDepthControl && recipe.pose.source !== 'upload')].filter(Boolean).length + 1
    : 0
  const clauses: string[] = []
  let idx = 1
  let costumeIdx = 0
  let poseRef = ''

  workflowImages.filter((image) => image.role === 'character_sheet').forEach(() => {
    clauses.push('• 角色设定参考：提供的设定集展示同一角色的多个视角与细节，不是多个不同人物。保持角色的脸型、五官、发型、发色、肤色及服装配饰一致；只把它作为角色参考，成品布局遵循当前工作流的输出设置。')
    idx++
  })

  if (recipe.portrait) {
    const hairDesc = recipe.portrait.描述
      ? recipe.portrait.描述.replace(/[。.]$/, '')
      : recipe.portrait.发型名称 && recipe.portrait.发型名称 !== '标准基础款'
        ? recipe.portrait.标题
        : recipe.portrait.发长
    const skin = '人物的肤色必须与图一人物一致，所有裸露皮肤（包括服装镂空处露出的皮肤）必须与脸部肤色统一，统一后的肤色与质感按风格要求呈现。'
    const outfit = recipe.costume ? '' : '保留图1人物原有可见服装与配饰，不复制姿势参考图的服装或白模外观。'
    clauses.push(
      recipe.portrait.无脸 || recipe.portrait.source === 'hanfu'
        ? `• ${recipe.portrait.分区 === '汉服配饰' ? `头饰：人物佩戴图${idx}中的头饰（${hairDesc}），位置、颜色、材质与造型以图${idx}为准；头饰下的头发按它的佩戴方式自然梳理（帽、冠、盔、巾类罩住或压住整齐的发髻，完整保留其形状与高度，不额外添加簪花等饰物；簪、钗、步摇、花钿类插戴在发髻相应位置），发色为自然黑发` : `发型：人物梳图${idx}中的发型及发饰（${hairDesc}），发髻轮廓、发量、发色与饰物位置以图${idx}为准`}；图${idx}是一件悬空的${recipe.portrait.分区 === '汉服配饰' ? '头饰' : '发型'}示意，没有人脸和身体，把它真实地${recipe.portrait.分区 === '汉服配饰' ? '戴在' : '梳在'}人物头上，与头部大小、角度和姿势一致，不要画成悬空的假发或贴图。\n${hanfuPersonClause(recipe.portrait, isPhoto, faceIdx)}`
        : faceIdx
        ? `• 人物：脸型、五官与肤色以图${faceIdx}的人脸为准；发型（${hairDesc}）和发色以图${idx}为准，不沿用图${idx}人物的脸。${skin.replace('图一', `图${faceIdx}`)}${outfit}`
        : recipe.portrait.source === 'upload'
        ? `• 人物：图${idx}中的人物，保持其脸型、五官、发型和发色一致。${skin}${outfit}`
        : `• 人物：图${idx}中的人物，保持其脸型、五官、发型（${hairDesc}）和发色一致。${skin}${outfit}`
    )
    idx++
  }
  if (recipe.costume) {
    costumeIdx = idx
    clauses.push(
      recipe.costume.source === 'upload'
        ? `• 服装：让人物穿上图${idx}中展示的整套服装和配饰，每件单品的颜色、款式、面料与配饰都以图${idx}为准。`
        : recipe.costume.描述
          ? `• 服装：让人物穿上图${idx}中展示的服装和配饰，服装细节：${recipe.costume.描述}颜色与款式以图${idx}为准，图${idx}分辨率较低时按文字细节补全面料与纹理；只换服装，不复制图${idx}人物的脸、发型和背景。`
          : `• 服装：让人物穿上图${idx}中展示的整套服装和配饰（参考名称：${recipe.costume.服装名称}），每件单品的颜色、款式、面料与配饰都以图${idx}为准，名称仅作辅助说明。`
    )
    const accessories = recipe.costume.source === 't8' ? costumeAccessoryPlacements(recipe.costume.服装名称) : []
    if (accessories.length) {
      const bag = accessories.some((item) => /(包身|提手)$/.test(item))
      const prop = accessories.some((item) => /(扇柄，扇面展开|伞柄|杖柄)$/.test(item))
      const hold = bag || prop ? '；手持的配饰要被那只手真实地握住，手臂的位置与朝向仍按姿势' : ''
      const fallback = bag && prop ? '；若姿势里双手都在扶物、撑地或托脸等无法手持，包改为挎在小臂或肩上，其他手持物放在身旁' : bag ? '；若姿势里双手都在扶物、撑地或托脸等无法持包，改为把包挎在小臂或肩上' : prop ? '；若姿势里双手都在扶物、撑地或托脸等无法手持，改为放在身旁' : ''
      clauses.push(`• 配饰：${accessories.join('；')}，颜色、材质和造型与图${idx}一致${hold}${fallback}。`)
    }
    idx++
  }
  if (recipe.pose) {
    const wear = costumeIdx ? `，穿着图${costumeIdx}的服装` : ''
    const body = isPhoto
      ? `最终画面中的人物是真人，皮肤真实自然${wear}`
      : `人物的肤色与质感按风格要求呈现${wear}`
    const detail = poseDetail(recipe.pose)
    if (options.poseDepthControl && recipe.pose.source !== 'upload') {
      clauses.push(`• 姿势：人物的身体姿态、朝向与镜头构图由姿势深度图控制（${recipe.pose.姿势名称}，${recipe.pose.角度}），完整复现深度图中的站、坐、蹲、跪或躺的状态，躯干朝向与重心，头部角度，双臂双手和双腿双脚的位置；深度图里的椅子、凳子、台阶等支撑物转成真实场景中的对应物件，${body}。${detail ? `动作说明：${detail}。` : ''}`)
      poseRef = '深度图'
    }
    const strict = `必须完整复现图${idx}的身体姿态：站、坐、蹲、跪或躺的状态，躯干朝向与重心，头部角度，双臂双手和双腿双脚的位置都与图${idx}一致；图${idx}中的椅子、凳子、台阶等支撑道具一并保留，转成真实场景中的对应物件。${detail ? `动作说明：${detail}。` : ''}`
    if (!poseRef) clauses.push(
      recipe.pose.source === 'upload'
        ? `• 姿势：按照图${idx}中的人物动作和镜头角度摆姿势；仅参考姿势与构图，不复制图${idx}人物的外观与服装，${body}。${strict}`
        : `• 姿势：按照图${idx}中人体模型的动作和镜头角度摆姿势（${recipe.pose.姿势名称}，${recipe.pose.角度}）；图${idx}只是动作示意，${body}。${strict}`
    )
    if (!poseRef) {
      poseRef = `图${idx}`
      idx++
    }
  }
  if (faceless) {
    clauses.push('• 无脸展示：生成一位穿着参考服装的成年展示人物，脸部保持无五官的自然肤色表面，不添加眼睛、鼻子、嘴巴或具体人物身份；全身裸露皮肤的颜色统一，不照搬服装图或姿势图的灰白人台材质。')
  }
  for (const _face of faceRefs) {
    clauses.push(`• 人脸：图${idx}是人脸参考，人物的脸型、五官、眉眼、肤色与年龄感与图${idx}一致，保持同一个人；只参考脸，不复制图${idx}的发型、服装、姿势和背景${recipe.portrait ? '' : '；发型自然得体，与服装风格相配'}。`)
    idx++
  }
  for (const reference of workflowImages.filter((image) => image.role !== 'character_sheet' && image.role !== 'face')) {
    clauses.push(`• 工作流参考：参考图${idx}（${reference.name || '补充参考'}）中的相关元素，具体用途以工作流要求为准。`)
    idx++
  }
  for (const extra of recipe.extraImages || []) {
    clauses.push(
      extra.kind === 'character'
        ? `• 角色卡：图${idx}（${extra.name || '角色设定卡'}）是角色设定卡（左侧正/侧/背三视图，右侧服装拆解与色卡），人物的脸、发型、身材、服装与配色与图${idx}一致，保持同一个角色${recipe.portrait || recipe.costume ? '（其他参考图明确指定的部分以对应参考图为准）' : ''}；只生成一个完整的人物，不复制设定卡的多视图排版、分格、文字、色卡或人台拆解。`
        : `• 附加参考：融合图${idx}（${extra.name || '补充元素'}）中的元素、配饰、背景或光影细节。`
    )
    idx++
  }

  if (clauses.length === 0) {
    return '请先选择人像/服装/姿势或上传附加参考图。'
  }

  const lines = [
    `请根据${workflowImages.some((image) => image.role === 'character_sheet') ? '提供的角色设定参考' : `提供的 ${idx - 1} 张参考图`}，生成一张完整的${faceless ? '人物穿搭展示图' : isPhoto ? '真实人物照片' : '人物图像'}：`,
    ...clauses,
  ]
  if (styleInfo.prompt) {
    lines.push(`• 风格：${styleInfo.prompt}${styleInfo.prompt.includes('\n') ? '\n\n' : ' '}${faceless ? '人物比例协调，手部自然，脸部无五官，光影统一。' : '人物比例协调，手部与五官自然，光影统一。'}`)
  }
  if (poseRef && styleInfo.prompt) {
    lines.push(`• 姿势优先：风格中的身材、体态与构图描述只用于调整画质、光影和身材气质，不得改变${poseRef}的姿势；参考是坐姿或其他非站立动作时，照原样呈现，不要改成站姿。`)
  }
  lines.push('画面中没有任何文字、标志或水印。')
  return lines.join('\n')
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const maxSide = 1024
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * scale)
        c.height = Math.round(img.height * scale)
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        resolve(c.toDataURL('image/png'))
      }
      img.onerror = () => reject(new Error('解析图片失败'))
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`加载图片失败: ${src}`))
    img.src = referenceImageUrl(src)
  })
}

export async function stitchRecipeCanvas(recipe: RecipeState): Promise<string> {
  const list: Array<{ tag: string; sub: string; src: string }> = []
  let idx = 1

  if (recipe.portrait) {
    list.push({
      tag: `图${idx++} · 人像`,
      sub: recipe.portrait.标题,
      src: recipe.portrait.原图 || recipe.portrait.缩略图,
    })
  }
  if (recipe.costume) {
    list.push({
      tag: `图${idx++} · 服装`,
      sub: `${recipe.costume.分类} · ${recipe.costume.服装名称}`,
      src: recipe.costume.预览图 || recipe.costume.原图 || recipe.costume.缩略图,
    })
  }
  if (recipe.pose) {
    list.push({
      tag: `图${idx++} · 姿势`,
      sub: `${recipe.pose.姿势名称}（${recipe.pose.角度}${recipe.pose.useDepth ? ' · 深度图' : ''}）`,
      src: poseImagePath(recipe.pose),
    })
  }
  for (const extra of recipe.extraImages || []) {
    list.push({
      tag: `图${idx++} · ${extra.kind === 'character' ? '角色卡' : '附加'}`,
      sub: extra.name || '自定义参考图',
      src: extra.url,
    })
  }

  if (!list.length) {
    throw new Error('请至少选择或上传 1 张参考图')
  }

  const imgs = await Promise.all(list.map((x) => loadImage(x.src)))
  const cardW = 480
  const cardH = 640
  const pad = 20
  const headH = 62
  const canvas = document.createElement('canvas')
  canvas.width = list.length * cardW + (list.length + 1) * pad
  canvas.height = cardH + headH + pad * 2
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#111318'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  imgs.forEach((img, i) => {
    const x = pad + i * (cardW + pad)
    const y = pad
    ctx.fillStyle = '#1e222b'
    ctx.fillRect(x, y, cardW, cardH + headH)
    ctx.fillStyle = '#f4f5f7'
    ctx.fillRect(x, y + headH, cardW, cardH)

    const scale = Math.min(cardW / img.width, cardH / img.height)
    const dw = img.width * scale
    const dh = img.height * scale
    ctx.drawImage(img, x + (cardW - dw) / 2, y + headH + (cardH - dh) / 2, dw, dh)

    ctx.fillStyle = '#a1a1aa'
    ctx.font = '600 12px Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
    ctx.fillText(list[i].tag, x + 14, y + 23)

    ctx.fillStyle = '#ffffff'
    ctx.font = '700 15px Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
    ctx.fillText(list[i].sub.slice(0, 26), x + 14, y + 46)
  })

  return canvas.toDataURL('image/jpeg', 0.92)
}

// 将本地相对路径自动解析为公网可访问的 HTTPS URL
// - 若当前站点已部署在公网 HTTPS 域名，优先使用当前站点 URL
// - 若在 localhost 本地开发，自动映射为三大图库对应的 Cloudflare Pages 公网源站 CDN URL
export function toPublicHttpsUrl(src: string): string {
  if (/^https?:\/\//i.test(src) || src.startsWith('data:')) return src
  const clean = src.replace(/^\/+/, '')

  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    !['localhost', '127.0.0.1'].includes(window.location.hostname)
  ) {
    return `${window.location.origin}/${clean}`
  }

  // 本地开发态自动映射为源站 Cloudflare Pages 公网 HTTPS 地址，方便云端生图接口直接拉取
  if (clean.startsWith('img/portrait/')) {
    const filename = clean.slice('img/portrait/'.length).replace(/\.webp$/i, '.png')
    return `https://ai-portrait-gallery.pages.dev/img/${filename}`
  }
  if (clean.startsWith('thumbs/portrait/')) {
    return `https://ai-portrait-gallery.pages.dev/thumbs/${clean.slice('thumbs/portrait/'.length)}`
  }
  if (clean.startsWith('img/costume/') || clean.startsWith('thumbs/costume/')) {
    return `https://ai-costume-gallery.pages.dev/${clean}`
  }
  if (clean.startsWith('img/depth/')) {
    const filename = clean.slice('img/depth/'.length).replace(/\.webp$/i, '.png')
    return `https://ai-pose-depth-gallery.pages.dev/img/${filename}`
  }
  if (clean.startsWith('thumbs/depth/')) {
    const filename = clean.slice('thumbs/depth/'.length).replace(/\.webp$/i, '.jpg')
    return `https://ai-pose-depth-gallery.pages.dev/thumbs/${filename}`
  }
  return `https://ai-pose-gallery.pages.dev/${clean}`
}

async function srcToPngDataUrl(src: string): Promise<string> {
  if (src.startsWith('data:image/')) return src
  const img = await loadImage(src)
  const maxSide = 1024
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}

/** 转成 JPEG data URL（最长边 1024），用于不接受境外图片 URL 的接口（ModelScope） */
async function srcToJpegDataUrl(src: string): Promise<string> {
  const img = await loadImage(src)
  const maxSide = 1024
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.9)
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64] = dataUrl.split(',')
  const mime = head.match(/:(.*?);/)?.[1] || 'image/png'
  const bin = atob(b64)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: mime })
}

async function smartFetch(
  targetUrl: string,
  init: RequestInit,
  useProxy: boolean
): Promise<Response> {
  if (!useProxy) {
    return fetch(targetUrl, init)
  }
  const headers = new Headers(init.headers)
  headers.set('x-target-url', targetUrl)
  return fetch('/api/proxy', {
    method: init.method || 'POST',
    headers,
    body: init.body,
  })
}

function extractUniversalImage(json: any): string | null {
  // 1. OpenAI / Doubao Seedream standard: data[0].b64_json or data[0].url
  if (json?.data?.[0]?.b64_json) return `data:image/png;base64,${json.data[0].b64_json}`
  if (json?.data?.[0]?.url) return json.data[0].url

  // 2. OpenAI Responses API output[].result
  if (Array.isArray(json?.output)) {
    for (const item of json.output) {
      if (item?.type === 'image_generation_call' && item?.result) {
        return `data:image/png;base64,${item.result}`
      }
    }
  }

  // 3. Alibaba DashScope Qwen-Image: output.choices[0].message.content[].image or output.results[0].url
  const dashContent = json?.output?.choices?.[0]?.message?.content
  if (Array.isArray(dashContent)) {
    for (const part of dashContent) {
      if (part?.image) return part.image
    }
  }
  if (json?.output?.results?.[0]?.url) return json.output.results[0].url

  // 4. Google Gemini generateContent: candidates[0].content.parts[].inlineData
  const parts = json?.candidates?.[0]?.content?.parts || []
  for (const p of parts) {
    if (p.inlineData?.data) return `data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}`
    if (p.inline_data?.data) return `data:${p.inline_data.mime_type || 'image/png'};base64,${p.inline_data.data}`
  }

  // 5. OpenAI Chat Completions multimodal / markdown image
  const msg = json?.choices?.[0]?.message
  if (Array.isArray(msg?.images) && msg.images[0]?.image_url?.url) return msg.images[0].image_url.url
  if (Array.isArray(msg?.content)) {
    for (const part of msg.content) {
      if (part.type === 'image_url' && part.image_url?.url) return part.image_url.url
      if (part.inlineData?.data) return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`
    }
  }
  const text = typeof msg?.content === 'string' ? msg.content : ''
  const mdMatch = text.match(/!\[.*?\]\((data:image\/[^)]+|https?:\/\/[^\s)]+)\)/)
  if (mdMatch) return mdMatch[1]
  const urlMatch = text.match(/(https?:\/\/[^\s"'<>]+\.(?:png|jpg|jpeg|webp)[^\s"'<>]*)/i)
  if (urlMatch) return urlMatch[1]

  return null
}

// ============================================================================
// 本地 ComfyUI API 工作流模板与节点解析工具
// ============================================================================

type ComfyNode = { class_type: string; inputs: Record<string, any>; _meta?: { title?: string; studio?: { imageRole?: string; optional?: boolean } } }
type ComfyWorkflow = Record<string, ComfyNode>

export type ComfyPresetId = 'qwen21_multiref' | 'qwen21_multiref_w4a8' | 'qwen21_multiref_4img' | 'qwen21_int8_3img' | 'qwen21_int8_2img' | 'qwen21_depth'

/** 已移除或改名的旧预设 id（迁移时统一切回默认的 qwen21_multiref） */
export const LEGACY_COMFY_PRESET_IDS = ['qwen2509_3img', 'qwen2509_2img', 'qwen21_3img', 'qwen21_2img'] as const

export interface ComfyNodeMappings {
  promptNodeId: string
  portraitNodeId: string
  costumeNodeId: string
  poseNodeId: string
  stitchedNodeId: string
}

/** 本地开发 / 本地预览时使用的同源代理前缀（见 vite.config.ts），可绕开 ComfyUI 的 CORS 白名单限制 */
export const COMFY_DEV_PROXY = '/comfy'

export function isLocalDevHost(): boolean {
  return (
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  )
}

/** ComfyUI Desktop 默认端口 8000；便携版 / 源码版默认 8188 */
// 注意：PROVIDER_META 在模块初始化时就会调用本函数，这里不能引用后面定义的 const
export function defaultComfyBaseUrl(): string {
  return isLocalDevHost() ? '/comfy' : 'http://127.0.0.1:8188'
}

export function comfyCandidateUrls(current = ''): string[] {
  const list = [
    current.trim(),
    isLocalDevHost() ? defaultComfyBaseUrl() : '',
    'http://127.0.0.1:8188',
    'http://127.0.0.1:8000',
  ]
    .map((x) => x.replace(/\/+$/, ''))
    .filter(Boolean)
  return Array.from(new Set(list))
}

// Qwen Image 2.1 本机 int8 预设：模型文件与已实测的 qwen21_multiref 相同，
// 另串联 VNCCS PoseStudioV3 姿态 LoRA → viggle Turbo 4 步加速 LoRA（尚未实测）
function buildQwen21Workflow(threeImages: boolean): ComfyWorkflow {
  const wf: ComfyWorkflow = {
    '1': {
      inputs: { image: 'portrait_ref.png' },
      class_type: 'LoadImage',
      _meta: { title: threeImages ? '图1：人像参考 (Portrait)' : '图2：人物/服装参考图 (Person)' },
    },
    '4': {
      inputs: { unet_name: 'qwen_image_2.1_int8_convrot.safetensors', weight_dtype: 'default' },
      class_type: 'UNETLoader',
      _meta: { title: '加载 Qwen Image 2.1 扩散模型 (int8)' },
    },
    '5': {
      inputs: {
        model: ['4', 0],
        lora_name: 'VNCCS_QI2_PoseStudioV3.safetensors',
        strength_model: 1.0,
      },
      class_type: 'LoraLoaderModelOnly',
      _meta: { title: '加载姿态编辑 LoRA (VNCCS PoseStudioV3)' },
    },
    '13': {
      inputs: {
        model: ['5', 0],
        lora_name: 'Qwen\\Qwen-Image-2.1-viggle-turbo-4step-lora-r64.safetensors',
        strength_model: 1.0,
      },
      class_type: 'LoraLoaderModelOnly',
      _meta: { title: '加载 Turbo 4 步加速 LoRA (viggle r64)' },
    },
    '6': {
      inputs: { device: 'auto', dtype: 'default', model: ['13', 0] },
      class_type: 'QwenImage21Cache',
      _meta: { title: 'Qwen Image 2.1 条件缓存' },
    },
    '7': {
      inputs: { clip_name: 'qwen3vl_8b_int8_convrot.safetensors', type: 'qwen_image', device: 'default' },
      class_type: 'CLIPLoader',
      _meta: { title: '加载 Qwen3-VL 8B 编码器 (int8)' },
    },
    '8': {
      inputs: { vae_name: 'qwen_image_2.1_vae_bf16.safetensors' },
      class_type: 'VAELoader',
      _meta: { title: '加载 Qwen Image 2.1 VAE' },
    },
    '9': {
      inputs: {
        prompt: '',
        negative_prompt: '',
        resolution: 1024,
        clip: ['7', 0],
        vae: ['8', 0],
      },
      class_type: 'TextEncodeQwenImage21',
      _meta: { title: '正向提示词与多图编码 (Qwen 2.1)' },
    },
    '10': {
      inputs: {
        seed: 20261031,
        steps: 4,
        cfg: 1.0,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1.0,
        model: ['6', 0],
        positive: ['9', 0],
        negative: ['9', 1],
        latent_image: ['9', 2],
      },
      class_type: 'KSampler',
      _meta: { title: 'KSampler 采样器' },
    },
    '11': {
      inputs: { samples: ['10', 0], vae: ['8', 0] },
      class_type: 'VAEDecode',
      _meta: { title: 'VAE 解码' },
    },
    '12': {
      inputs: { filename_prefix: 'pose_studio/result', images: ['11', 0] },
      class_type: 'SaveImage',
      _meta: { title: '保存生成结果' },
    },
  }
  if (threeImages) {
    wf['2'] = { inputs: { image: 'costume_ref.png' }, class_type: 'LoadImage', _meta: { title: '图2：服装参考 (Costume)' } }
    wf['3'] = { inputs: { image: 'pose_ref.png' }, class_type: 'LoadImage', _meta: { title: '图3：姿势参考 (Pose)' } }
    Object.assign(wf['9'].inputs, { 'images.image_1': ['1', 0], 'images.image_2': ['2', 0], 'images.image_3': ['3', 0] })
  } else {
    wf['2'] = { inputs: { image: 'pose_reference.png' }, class_type: 'LoadImage', _meta: { title: '图1：姿势参考图 (Pose)' } }
    Object.assign(wf['9'].inputs, { 'images.image_1': ['2', 0], 'images.image_2': ['1', 0] })
  }
  return wf
}

/** 姿势槽标为深度控制图的 LoadImage：图片只喂 ControlNet，不作为提示词里的参考图 */
export const POSE_DEPTH_IMAGE_ROLE = 'pose_depth'

// Qwen Image 2.1 深度图控制预设：沿用已实测 qwen21_multiref 的模型与编码节点，人像、服装仍作 <image1>/<image2> 参考，
// 姿势槽改上传深度图，经官方 Fun ControlNet Union（核心 ModelPatchLoader + QwenImageDiffsynthControlnet）控制姿态与构图，
// 画布尺寸跟随深度图（约 1MP，32 对齐）。尚未实测。
function buildQwen21DepthWorkflow(): ComfyWorkflow {
  const wf: ComfyWorkflow = JSON.parse(JSON.stringify(qwen21MultiReferenceWorkflow))
  for (const id of ['12', '13', '14']) delete wf[id]
  wf['3'] = {
    inputs: { image: 'pose_depth.png' },
    class_type: 'LoadImage',
    _meta: { title: '姿势深度图 (Depth Control)', studio: { imageRole: POSE_DEPTH_IMAGE_ROLE } },
  }
  delete wf['8'].inputs['images.image_3']
  wf['15'] = {
    inputs: { image: ['3', 0], upscale_method: 'lanczos', megapixels: 1, resolution_steps: 32 },
    class_type: 'ImageScaleToTotalPixels',
    _meta: { title: '深度图缩放到约 1MP' },
  }
  wf['16'] = { inputs: { image: ['15', 0] }, class_type: 'GetImageSize', _meta: { title: '读取深度图尺寸' } }
  wf['17'] = {
    inputs: { width: ['16', 0], height: ['16', 1], batch_size: 1 },
    class_type: 'EmptyLatentImage',
    _meta: { title: '画布尺寸（跟随深度图）' },
  }
  wf['18'] = {
    inputs: { name: 'qwen_image_2.1_fun_controlnet_union_int8_convrot.safetensors' },
    class_type: 'ModelPatchLoader',
    _meta: { title: '加载 Fun ControlNet Union (int8)' },
  }
  wf['19'] = {
    inputs: { model: ['4', 0], model_patch: ['18', 0], vae: ['7', 0], image: ['15', 0], strength: 0.8, start_percent: 0, end_percent: 1 },
    class_type: 'QwenImageDiffsynthControlnet',
    _meta: { title: '深度图控制姿势 (ControlNet)' },
  }
  wf['5'].inputs.model = ['19', 0]
  wf['9'].inputs.latent_image = ['17', 0]
  wf['11'].inputs.filename_prefix = 'Qwen_image_2.1_depth'
  return wf
}

// Qwen Image 2.1 四图编辑：与已实测的 qwen21_multiref 完全相同，只多一个可选的图4 人脸参考（#15 → images.image_4）。
// 不上传人脸时 #15 会在提交前自动移除，等同三图。尚未实测。
function buildQwen21FourImageWorkflow(): ComfyWorkflow {
  const wf: ComfyWorkflow = JSON.parse(JSON.stringify(qwen21MultiReferenceWorkflow))
  wf['15'] = {
    inputs: { image: 'face_ref.png' },
    class_type: 'LoadImage',
    _meta: { title: '图4：人脸参考 (Face，可选)', studio: { imageRole: 'face', optional: true } },
  }
  wf['8'].inputs['images.image_4'] = ['15', 0]
  wf['8']._meta = { ...wf['8']._meta, title: 'Qwen Image 2.1 四图提示词编码' }
  wf['11'].inputs.filename_prefix = 'Qwen_image_2.1_4img'
  return wf
}

/** Comfy-Org 官方 Qwen-Image-2.1 仓库 text_encoders 目录里的 W4A8 编码器（约 6.31 GB，比 int8 版少约 2.9 GB） */
export const QWEN3VL_W4A8_CLIP = 'qwen3vl_8b_w4a8.safetensors'

// Qwen Image 2.1 多图编辑 · W4A8 编码器：与已实测的 qwen21_multiref 完全相同，只把 CLIPLoader #6 换成 W4A8 版，
// 显存/内存占用更低。可选预设，默认仍是 qwen21_multiref。
function buildQwen21W4a8Workflow(): ComfyWorkflow {
  const wf: ComfyWorkflow = JSON.parse(JSON.stringify(qwen21MultiReferenceWorkflow))
  wf['6'].inputs.clip_name = QWEN3VL_W4A8_CLIP
  wf['6']._meta = { ...wf['6']._meta, title: '加载 Qwen3-VL 8B 编码器 (W4A8)' }
  wf['11'].inputs.filename_prefix = 'Qwen_image_2.1_w4a8'
  return wf
}

/** 移除未上传图片的可选 LoadImage（_meta.studio.optional）以及引用它的连线 */
export function pruneOptionalImageNodes(workflowJson: string, keepNodeIds: string[]): string {
  const wf: ComfyWorkflow = JSON.parse(workflowJson)
  const removed = Object.entries(wf).filter(([id, node]) => node?._meta?.studio?.optional === true && node.class_type === 'LoadImage' && !keepNodeIds.includes(id)).map(([id]) => id)
  if (!removed.length) return workflowJson
  for (const id of removed) delete wf[id]
  for (const node of Object.values(wf)) {
    for (const [name, value] of Object.entries(node?.inputs || {})) {
      if (Array.isArray(value) && removed.includes(String(value[0]))) delete node.inputs[name]
    }
  }
  return JSON.stringify(wf, null, 2)
}

export const DEFAULT_COMFY_PRESET: ComfyPresetId = 'qwen21_multiref'

export const COMFYUI_WORKFLOW_TEMPLATES: Record<
  ComfyPresetId,
  { label: string; workflow: ComfyWorkflow; defaults: ComfyNodeMappings }
> = {
  qwen21_multiref: {
    label: 'Qwen Image 2.1 多图编辑（人像+服装+姿势）',
    workflow: qwen21MultiReferenceWorkflow as ComfyWorkflow,
    defaults: { promptNodeId: '8', portraitNodeId: '1', costumeNodeId: '2', poseNodeId: '3', stitchedNodeId: 'none' },
  },
  qwen21_multiref_w4a8: {
    label: 'Qwen Image 2.1 多图编辑（人像+服装+姿势）· W4A8 编码器 · 省约 2.9 GB',
    workflow: buildQwen21W4a8Workflow(),
    defaults: { promptNodeId: '8', portraitNodeId: '1', costumeNodeId: '2', poseNodeId: '3', stitchedNodeId: 'none' },
  },
  qwen21_multiref_4img: {
    label: 'Qwen Image 2.1 四图编辑（人像/发型+服装+姿势+人脸）',
    workflow: buildQwen21FourImageWorkflow(),
    defaults: { promptNodeId: '8', portraitNodeId: '1', costumeNodeId: '2', poseNodeId: '3', stitchedNodeId: 'none' },
  },
  qwen21_int8_3img: {
    label: 'Qwen Image 2.1 三图合成（人像+服装+姿势）· 本机 int8 · Turbo 4步',
    workflow: buildQwen21Workflow(true),
    defaults: { promptNodeId: '9', portraitNodeId: '1', costumeNodeId: '2', poseNodeId: '3', stitchedNodeId: 'none' },
  },
  qwen21_int8_2img: {
    label: 'Qwen Image 2.1 双图姿态迁移（人像+姿势）· 本机 int8 · Turbo 4步',
    workflow: buildQwen21Workflow(false),
    defaults: { promptNodeId: '9', portraitNodeId: '1', costumeNodeId: 'none', poseNodeId: '2', stitchedNodeId: 'none' },
  },
  qwen21_depth: {
    label: 'Qwen Image 2.1 深度图控制姿势（人像+服装+T8 深度图）· Fun ControlNet',
    workflow: buildQwen21DepthWorkflow(),
    defaults: { promptNodeId: '8', portraitNodeId: '1', costumeNodeId: '2', poseNodeId: '3', stitchedNodeId: 'none' },
  },
}

/** 当前工作流的姿势槽是否为深度控制图（不计入参考图编号，上传深度图） */
export function isPoseDepthControlWorkflow(workflowJson: string, poseNodeId: string): boolean {
  if (!poseNodeId || poseNodeId === 'none') return false
  try {
    return JSON.parse(workflowJson)?.[poseNodeId]?._meta?.studio?.imageRole === POSE_DEPTH_IMAGE_ROLE
  } catch {
    return false
  }
}

/** buildRecipePrompt 的附加选项：根据当前服务商与工作流推断 */
export function recipePromptOptions(config: ApiConfig): RecipePromptOptions {
  return {
    poseDepthControl: config.activeProvider === 'comfyui' && isPoseDepthControlWorkflow(config.comfyuiParams.workflowJson, config.comfyuiParams.poseNodeId),
  }
}

export interface ComfyParsedNodes {
  valid: boolean
  isUiFormat: boolean
  error?: string
  imageNodes: Array<{ id: string; title: string; classType: string; currentImage: string; emptyValue?: string; role?: 'character_sheet' }>
  promptNodes: Array<{ id: string; title: string; classType: string; field: string }>
}

export function parseComfyWorkflowNodes(workflowJson: string): ComfyParsedNodes {
  if (!workflowJson.trim()) {
    return { valid: false, isUiFormat: false, error: '工作流 JSON 为空', imageNodes: [], promptNodes: [] }
  }
  try {
    const parsed = JSON.parse(workflowJson)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, isUiFormat: false, error: '无效的 JSON 对象', imageNodes: [], promptNodes: [] }
    }
    if (Array.isArray(parsed.nodes) && Array.isArray(parsed.links)) {
      return {
        valid: false,
        isUiFormat: true,
        error: '检测到普通画布格式 JSON，请在 ComfyUI 中使用「工作流 → 导出 (API)」得到 API 格式 JSON',
        imageNodes: [],
        promptNodes: [],
      }
    }

    const imageNodes: ComfyParsedNodes['imageNodes'] = []
    const promptNodes: ComfyParsedNodes['promptNodes'] = []

    for (const [id, node] of Object.entries<any>(parsed)) {
      if (!node || typeof node !== 'object' || !node.class_type) continue
      const classType = String(node.class_type)
      const title = String(node._meta?.title || classType)
      const inputs = node.inputs || {}

      if (classType === 'LoadImage' || typeof inputs.image === 'string') {
        imageNodes.push({ id, title, classType, currentImage: String(inputs.image || ''), ...(classType === 'LoadImageGoohai' ? { emptyValue: '无' } : {}), ...(node._meta?.studio?.imageRole === 'character_sheet' ? { role: 'character_sheet' as const } : {}) })
      }

      for (const field of ['prompt', 'text', 'string', 'positive']) {
        if (Array.isArray(node._meta?.studio?.hiddenInputs) && node._meta.studio.hiddenInputs.includes(field)) continue
        if (typeof inputs[field] === 'string') {
          promptNodes.push({ id, title, classType, field })
          break
        }
      }
    }

    if (imageNodes.length === 0 && promptNodes.length === 0) {
      return { valid: false, isUiFormat: false, error: '未在 JSON 中找到任何 ComfyUI 节点', imageNodes, promptNodes }
    }
    return { valid: true, isUiFormat: false, imageNodes, promptNodes }
  } catch (err: any) {
    return {
      valid: false,
      isUiFormat: false,
      error: `JSON 解析失败: ${err?.message || '语法错误'}`,
      imageNodes: [],
      promptNodes: [],
    }
  }
}

export function autoDetectComfyMappings(workflowJson: string): ComfyNodeMappings {
  const parsed = parseComfyWorkflowNodes(workflowJson)
  let promptNodeId = 'none'
  let portraitNodeId = 'none'
  let costumeNodeId = 'none'
  let poseNodeId = 'none'
  let stitchedNodeId = 'none'

  const posPrompt =
    parsed.promptNodes.find((n) => !/negative|反向|负面/i.test(n.title)) || parsed.promptNodes[0]
  if (posPrompt) promptNodeId = posPrompt.id

  const usedIds = new Set<string>()
  const slotImages = parsed.imageNodes.filter((node) => node.role !== 'character_sheet')
  for (const n of slotImages) {
    if (/人像|脸|人物|portrait|face|person/i.test(n.title) && portraitNodeId === 'none') {
      portraitNodeId = n.id
      usedIds.add(n.id)
    } else if (/服装|衣|穿搭|costume|cloth|outfit/i.test(n.title) && costumeNodeId === 'none') {
      costumeNodeId = n.id
      usedIds.add(n.id)
    } else if (/姿势|动作|骨架|pose/i.test(n.title) && poseNodeId === 'none') {
      poseNodeId = n.id
      usedIds.add(n.id)
    } else if (/拼图|合成|stitch/i.test(n.title) && stitchedNodeId === 'none') {
      stitchedNodeId = n.id
      usedIds.add(n.id)
    }
  }

  const remaining = slotImages.filter((n) => !usedIds.has(n.id))
  if (portraitNodeId === 'none' && remaining[0]) portraitNodeId = remaining.shift()!.id
  if (costumeNodeId === 'none' && remaining[0]) costumeNodeId = remaining.shift()!.id
  if (poseNodeId === 'none' && remaining[0]) poseNodeId = remaining.shift()!.id

  return { promptNodeId, portraitNodeId, costumeNodeId, poseNodeId, stitchedNodeId }
}

// ---------------------------------------------------------------------------
// 网络请求与中文错误
// ---------------------------------------------------------------------------

export function normalizeComfyBase(baseUrl: string): string {
  return (baseUrl.trim() || defaultComfyBaseUrl()).replace(/\/+$/, '')
}

function describeComfyNetworkError(baseUrl: string, timedOut: boolean): string {
  if (timedOut) {
    return `[ComfyUI] 请求 ${baseUrl} 超时：ComfyUI 可能正忙或无响应，请查看 ComfyUI 终端日志。`
  }
  if (baseUrl.startsWith('/')) {
    return `[ComfyUI] 本地代理 ${baseUrl} 无法连通 ComfyUI：请确认 ComfyUI 已启动，且端口与启动网页时的 COMFYUI_URL 一致（默认 http://127.0.0.1:8188）。`
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const reasons = [
    `① ComfyUI 未启动，或地址/端口不对（Desktop 版默认 8000，便携版默认 8188）`,
    `② 跨域 (CORS) 被拦截：ComfyUI 启动参数需包含 --enable-cors-header "${origin}"（该参数只能填一个来源）`,
  ]
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    reasons.push('③ 浏览器「本地网络访问」权限被拒绝：请点击地址栏左侧图标允许访问本地设备')
    if (/^http:/i.test(baseUrl) && !/\/\/(127\.0\.0\.1|localhost|\[::1\])/i.test(baseUrl)) {
      reasons.push('④ HTTPS 页面不能访问局域网 HTTP 地址（混合内容限制），请改用 127.0.0.1 或本地运行本站')
    }
  }
  return `[ComfyUI] 无法连接 ${baseUrl}。可能原因：\n${reasons.join('\n')}`
}

export async function comfyFetch(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  apiKey = '',
  timeoutMs = 30000
): Promise<Response> {
  const headers = new Headers(init.headers)
  if (apiKey.trim()) headers.set('Authorization', `Bearer ${apiKey.trim()}`)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  let res: Response
  try {
    const signal = init.signal ? AbortSignal.any([ctrl.signal, init.signal]) : ctrl.signal
    res = await fetch(`${baseUrl}${path}`, { ...init, headers, signal })
  } catch (e: any) {
    throw new Error(describeComfyNetworkError(baseUrl, e?.name === 'AbortError'))
  } finally {
    clearTimeout(timer)
  }
  // 开发代理连不上后端时会返回非 JSON 的 5xx
  if (
    baseUrl.startsWith('/') &&
    res.status >= 500 &&
    !(res.headers.get('content-type') || '').includes('json')
  ) {
    throw new Error(describeComfyNetworkError(baseUrl, false))
  }
  return res
}

async function readJsonSafe(res: Response): Promise<any> {
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return { _raw: text.slice(0, 300) }
  }
}

export async function testComfyConnection(baseUrl: string, apiKey = ''): Promise<string> {
  const cleanUrl = normalizeComfyBase(baseUrl)
  const res = await comfyFetch(cleanUrl, '/system_stats', {}, apiKey, 8000)
  if (res.status === 401 || res.status === 403) {
    throw new Error(`[ComfyUI] ${cleanUrl} 拒绝访问 (HTTP ${res.status})，请检查 API Key / 鉴权设置`)
  }
  if (!res.ok) throw new Error(`[ComfyUI] ${cleanUrl}/system_stats 返回 HTTP ${res.status}，该地址可能不是 ComfyUI`)
  const data = await readJsonSafe(res)
  if (!data?.system) throw new Error(`[ComfyUI] ${cleanUrl} 的响应不是 ComfyUI 格式，请检查地址`)
  const ver = data.system.comfyui_version || '未知版本'
  const dev = data.devices?.[0]
  const gpu = dev?.name ? String(dev.name).replace(/^cuda:\d+\s*/, '').replace(/\s*:\s*\w+$/, '') : '本地设备'
  const vram = dev?.vram_total ? ` · 显存 ${(dev.vram_total / 1024 ** 3).toFixed(1)} GB` : ''
  return `ComfyUI ${ver} · ${gpu}${vram}`
}

/** 依次尝试候选地址，返回第一个可用的 ComfyUI 地址 */
export async function detectComfyUi(
  current = '',
  apiKey = ''
): Promise<{ baseUrl: string; info: string } | null> {
  for (const url of comfyCandidateUrls(current)) {
    try {
      const info = await testComfyConnection(url, apiKey)
      return { baseUrl: url, info }
    } catch {
      /* try next */
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// 工作流与本机模型/节点匹配检测（基于 /object_info）
// ---------------------------------------------------------------------------

export interface ComfyCheckResult {
  ok: boolean
  errors: string[]
  warnings: string[]
  fixes: string[]
  /** 自动修正模型路径后的工作流 JSON（无修正时为 undefined） */
  fixedJson?: string
}

function comboOptions(spec: any): string[] | null {
  if (!Array.isArray(spec)) return null
  if (Array.isArray(spec[0])) return spec[0].map(String)
  if (spec[0] === 'COMBO' && Array.isArray(spec[1]?.options)) return spec[1].options.map(String)
  return null
}

const baseName = (s: string) => s.split(/[\\/]/).pop()!.toLowerCase()

export async function fetchComfyObjectInfo(baseUrl: string, apiKey: string, workflowJson: string): Promise<ComfyObjectInfo> {
  const parsed = parseComfyWorkflowNodes(workflowJson)
  if (!parsed.valid) throw new Error(parsed.error || '工作流 JSON 无效')
  const workflow: ComfyWorkflow = JSON.parse(workflowJson)
  const base = normalizeComfyBase(baseUrl)
  const classes = Array.from(new Set(Object.values(workflow).map((node) => node.class_type).filter(Boolean)))
  const entries = await Promise.all(classes.map(async (cls) => {
    const res = await comfyFetch(base, `/object_info/${encodeURIComponent(cls)}`, {}, apiKey, 15000)
    if (!res.ok) throw new Error(`[ComfyUI] 无法读取节点「${cls}」的定义（HTTP ${res.status}），请检查连接地址、访问令牌和网关接口权限。`)
    const json = await readJsonSafe(res)
    return [cls, json?.[cls]] as const
  }))
  return Object.fromEntries(entries.filter(([, definition]) => definition))
}

export async function checkComfyWorkflow(
  baseUrl: string,
  apiKey: string,
  workflowJson: string,
  mappedImageNodeIds: string[] = [],
  objectInfo?: ComfyObjectInfo
): Promise<ComfyCheckResult> {
  const parsedInfo = parseComfyWorkflowNodes(workflowJson)
  if (!parsedInfo.valid) {
    return { ok: false, errors: [parsedInfo.error || '工作流 JSON 无效'], warnings: [], fixes: [] }
  }
  const wf: ComfyWorkflow = JSON.parse(workflowJson)
  const info = objectInfo ?? await fetchComfyObjectInfo(baseUrl, apiKey, workflowJson)

  const errors: string[] = []
  const warnings: string[] = []
  const fixes: string[] = []
  const mapped = new Set(mappedImageNodeIds.filter((x) => x && x !== 'none'))
  const imageLoaders = new Set(getWorkflowImages(workflowJson, [], info).map((node) => node.nodeId))

  for (const [id, node] of Object.entries(wf)) {
    if (!node?.class_type) continue
    const title = node._meta?.title || node.class_type
    const def = info[node.class_type]
    if (!def) {
      errors.push(
        `缺少节点「${node.class_type}」（节点 ${id}：${title}）。请在 ComfyUI Manager 安装对应的自定义节点，或升级 ComfyUI。`
      )
      continue
    }
    const required = def.input?.required || {}
    const optional = def.input?.optional || {}
    const inputs = node.inputs || {}

    for (const [name, spec] of Object.entries<any>(required)) {
      // V3 自动扩展组使用 images.image_1 等扁平输入，组名本身不参与执行。
      if (spec?.[0] === 'COMFY_AUTOGROW_V3') {
        const template = spec[1]?.template
        if (template?.input?.required) {
          for (let i = 0; i < (template.min ?? 0); i++) {
            const child = template.names?.[i] ?? `${template.prefix}${i}`
            if (!(`${name}.${child}` in inputs)) {
              errors.push(`节点 ${id}「${title}」缺少必填输入 ${name}.${child}`)
            }
          }
        }
        continue
      }
      if (!(name in inputs)) errors.push(`节点 ${id}「${title}」缺少必填输入 ${name}`)
    }

    for (const [name, value] of Object.entries(inputs)) {
      if (Array.isArray(value)) continue // 节点连线
      const spec = required[name] ?? optional[name]
      const options = comboOptions(spec)
      if (!options || typeof value !== 'string') continue
      if (name === 'image' && mapped.has(id) && imageLoaders.has(id)) continue
      if (node.class_type === 'LoadImage' && name === 'image') {
        if (!mapped.has(id) && !options.includes(value)) {
          warnings.push(`节点 ${id}「${title}」引用的图片 ${value} 不在 ComfyUI input 目录中，且未映射到人像/服装/姿势槽位`)
        }
        continue
      }
      if (options.includes(value)) continue
      const sameFile = options.find((o) => baseName(o) === baseName(value))
      if (sameFile) {
        inputs[name] = sameFile
        fixes.push(`节点 ${id}「${title}」${name}：${value} → ${sameFile}（自动修正路径）`)
        continue
      }
      const sample = options.slice(0, 12).join('、')
      errors.push(
        `节点 ${id}「${title}」的 ${name} = ${value} 在本机不存在（通常是模型文件未安装或路径不同）。本机可选：${sample || '（空）'}${options.length > 12 ? ' …' : ''}`
      )
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    fixes,
    fixedJson: fixes.length ? JSON.stringify(wf, null, 2) : undefined,
  }
}

function translateNodeError(er: any): string {
  const detail = er?.details ? `（${er.details}）` : ''
  switch (er?.type) {
    case 'value_not_in_list':
      return `${er.extra_info?.input_name ?? '输入'} 的值不在本机可选列表中${detail}——通常是模型文件不存在或路径不同`
    case 'required_input_missing':
      return `缺少必填输入 ${er.extra_info?.input_name ?? ''}`
    case 'invalid_input_type':
    case 'return_type_mismatch':
      return `节点连线类型不匹配${detail}`
    case 'value_bigger_than_max':
    case 'value_smaller_than_min':
      return `参数超出范围${detail}`
    case 'image_not_found':
    case 'custom_validation_failed':
      return `${er.message || '校验失败'}${detail}`
    default:
      return `${er?.message || '校验失败'}${detail}`
  }
}

function formatComfyPromptError(json: any, wf: ComfyWorkflow, status: number): string {
  const parts: string[] = []
  const e = json?.error
  if (e) {
    if (e.type === 'missing_node_type' || /does not exist|not found/i.test(String(e.message))) {
      parts.push(`缺少节点类型：${e.details || e.message}。请在 ComfyUI Manager 安装缺失的自定义节点或升级 ComfyUI`)
    } else if (e.type === 'prompt_no_outputs') {
      parts.push('工作流没有输出节点（SaveImage / PreviewImage）')
    } else if (e.type !== 'prompt_outputs_failed_validation') {
      parts.push(`${e.message || e.type}${e.details ? `：${e.details}` : ''}`)
    }
  }
  for (const [id, ne] of Object.entries<any>(json?.node_errors || {})) {
    const title = wf[id]?._meta?.title || ne?.class_type || id
    for (const er of ne?.errors || []) {
      parts.push(`节点 ${id}「${title}」：${translateNodeError(er)}`)
    }
  }
  if (!parts.length) parts.push(json?._raw || `HTTP ${status}`)
  return `[ComfyUI] 提交工作流失败：\n${parts.join('\n')}`
}

function formatExecutionError(messages: any[], wf: ComfyWorkflow): { text: string; oom: boolean } {
  const errMsg = (messages || []).find((m) => m?.[0] === 'execution_error')?.[1]
  if (errMsg) {
    const title = wf[errMsg.node_id]?._meta?.title || errMsg.node_type || errMsg.node_id
    const raw = `${errMsg.exception_type || ''} ${errMsg.exception_message || ''}`
    if (/out of memory|OutOfMemory|CUDA error: out of memory|allocat/i.test(raw)) {
      return {
        oom: true,
        text:
          `[ComfyUI] 显存不足（节点 ${errMsg.node_id}「${title}」）。已请求 ComfyUI 释放显存。\n` +
          '建议：关闭其他占用显卡的程序；在工作流中把「按姿势图比例确定输出尺寸」节点的 megapixels 从 1.0 调低到 0.6；然后重试。',
      }
    }
    return {
      oom: false,
      text: `[ComfyUI] 执行出错（节点 ${errMsg.node_id}「${title}」）：${String(errMsg.exception_message || raw).trim().slice(0, 400)}`,
    }
  }
  if ((messages || []).some((m) => m?.[0] === 'execution_interrupted')) {
    return { oom: false, text: '[ComfyUI] 任务已被中断（可能在 ComfyUI 界面中点击了取消）' }
  }
  return { oom: false, text: `[ComfyUI] 工作流执行出错：${JSON.stringify(messages || '').slice(0, 300)}` }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取生成结果失败'))
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(blob)
  })
}

async function uploadImageToComfy(
  baseUrl: string,
  src: string,
  filenamePrefix: string,
  apiKey: string
): Promise<string> {
  let dataUrl: string
  try {
    dataUrl = await srcToPngDataUrl(src)
  } catch {
    throw new Error(`读取参考图失败：${src.slice(0, 80)}`)
  }
  const form = new FormData()
  form.append('image', dataUrlToBlob(dataUrl), `${filenamePrefix}_${Date.now()}.png`)
  form.append('subfolder', 'pose_studio')
  form.append('overwrite', 'true')

  const res = await comfyFetch(baseUrl, '/upload/image', { method: 'POST', body: form }, apiKey, 60000)
  if (!res.ok) {
    throw new Error(`[ComfyUI] 上传参考图失败 (HTTP ${res.status})：${(await res.text()).slice(0, 200)}`)
  }
  const json = await res.json()
  return json.subfolder ? `${json.subfolder}/${json.name}` : json.name
}

export interface ComfyTaskHandle {
  provider?: 'comfyui'
  promptId: string
  clientId: string
  baseUrl: string
  submittedAt: number
}

export class ComfyTaskError extends Error {
  readonly task: ComfyTaskHandle
  readonly reason: 'auth' | 'failed' | 'timeout' | 'tracking' | 'storage'
  constructor(message: string, task: ComfyTaskHandle, reason: ComfyTaskError['reason'] = 'tracking') {
    super(message)
    this.task = task
    this.reason = reason
    this.name = 'ComfyTaskError'
  }
}

export class ComfySubmissionRejectedError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ComfySubmissionRejectedError'
    this.status = status
  }
}

export class ComfySubmissionUnknownError extends Error {
  constructor() {
    super('[ComfyUI] 提交结果未知：服务端可能已接受任务，请先检查队列与历史记录，勿直接重复提交。')
    this.name = 'ComfySubmissionUnknownError'
  }
}

export interface GenerationProgress {
  stage: 'check' | 'upload' | 'queue' | 'running' | 'download'
  message: string
  /** 当前节点 0-100，并非整个工作流百分比。 */
  percent?: number
  connection?: 'connecting' | 'connected' | 'reconnecting' | 'degraded'
}

type GenerationResult = { imageUrl: string; modelUsed: string; providerUsed: ImageProviderId }

function checkTrackingSignal(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('已停止跟踪，后台任务继续执行', 'AbortError')
}

interface ComfySocketSession {
  connection: NonNullable<GenerationProgress['connection']>
  onMessage: (msg: any) => void
  onConnection: (state: NonNullable<GenerationProgress['connection']>) => void
  close: () => void
}

function openComfySocket(
  task: Pick<ComfyTaskHandle, 'baseUrl' | 'clientId'>, apiKey: string,
): ComfySocketSession {
  let socket: WebSocket | undefined
  let stopped = false
  let failures = 0
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let handshakeTimer: ReturnType<typeof setTimeout> | undefined
  const session: ComfySocketSession = {
    connection: 'connecting', onMessage: () => {}, onConnection: () => {},
    close: () => { stopped = true; clearTimeout(reconnectTimer); disconnect() },
  }
  const connection = (state: ComfySocketSession['connection']) => {
    session.connection = state
    session.onConnection(state)
  }
  const disconnect = () => {
    clearTimeout(handshakeTimer)
    if (socket) {
      socket.onopen = socket.onclose = socket.onerror = socket.onmessage = null
      socket.close()
      socket = undefined
    }
  }
  const reconnect = () => {
    disconnect()
    if (stopped) return
    failures++
    connection(failures >= 3 ? 'degraded' : 'reconnecting')
    reconnectTimer = setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(failures - 1, 5)))
  }
  const connect = () => {
    if (stopped) return
    connection(failures ? 'reconnecting' : 'connecting')
    try {
      const u = new URL(task.baseUrl, window.location.href)
      u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
      u.pathname = `${u.pathname.replace(/\/+$/, '')}/ws`
      u.search = new URLSearchParams({ clientId: task.clientId }).toString()
      u.hash = ''
      socket = apiKey.trim()
        ? new WebSocket(u.toString(), ['comfyui', `comfyui-auth.${apiKey.trim()}`])
        : new WebSocket(u.toString())
      handshakeTimer = setTimeout(reconnect, 8000)
      socket.onopen = () => { clearTimeout(handshakeTimer); failures = 0; connection('connected') }
      socket.onclose = reconnect
      socket.onerror = reconnect
      socket.onmessage = (e) => {
        if (typeof e.data !== 'string') return
        let msg: any
        try { msg = JSON.parse(e.data) } catch { return }
        session.onMessage(msg)
      }
    } catch { reconnect() }
  }
  connect()
  return session
}

export async function resumeComfyTask(params: {
  task: ComfyTaskHandle
  apiKey: string
  timeoutSec: number
  onProgress?: (p: GenerationProgress) => void
  signal?: AbortSignal
}): Promise<GenerationResult> {
  return trackComfyTask(params)
}

// WS drives updates; history confirms results and recovers missed events.
async function trackComfyTask(params: {
  task: ComfyTaskHandle
  apiKey: string
  timeoutSec: number
  onProgress?: (p: GenerationProgress) => void
  signal?: AbortSignal
}, workflow: Record<string, any> = {}, existingSocket?: ComfySocketSession): Promise<GenerationResult> {
  const { task, apiKey, signal } = params
  const ctrl = new AbortController()
  const abort = () => ctrl.abort()
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) abort()
  const deadline = setTimeout(abort, Math.max(1, params.timeoutSec || 600) * 1000)
  let progress: GenerationProgress = { stage: 'queue', message: '正在确认 ComfyUI 任务状态…', connection: 'connecting' }
  const report = (next: Partial<GenerationProgress>) => {
    progress = { ...progress, ...next }
    params.onProgress?.(progress)
  }
  let socket = existingSocket
  let nextHistoryAt = 0
  let nextQueueAt = 0
  let queueRequested = true
  let terminalRetries = 0
  let terminalFailure: any[] | undefined
  let wakePending = false
  let wakeWait: (() => void) | undefined
  const wake = () => { wakePending = true; wakeWait?.() }
  const reconcile = () => { nextHistoryAt = 0; queueRequested = true; wake() }
  const activate = () => { if (document.visibilityState === 'visible') reconcile() }
  const interval = () => socket?.connection === 'connected' ? 30000 : 3000
  const wait = (ms: number): Promise<void> => {
    if (wakePending) { wakePending = false; return Promise.resolve() }
    return new Promise((resolve, reject) => {
      const done = () => { clearTimeout(timer); ctrl.signal.removeEventListener('abort', stop); wakeWait = undefined }
      const finish = () => { done(); wakePending = false; resolve() }
      const stop = () => { done(); reject(new DOMException('已停止跟踪', 'AbortError')) }
      const timer = setTimeout(finish, Math.max(0, ms))
      wakeWait = finish
      ctrl.signal.addEventListener('abort', stop, { once: true })
      if (ctrl.signal.aborted) stop()
    })
  }
  // Both per-request and tracking deadlines cover body reads, not only response headers.
  async function read(path: string, image = false): Promise<any> {
    const request = new AbortController()
    const stop = () => request.abort()
    ctrl.signal.addEventListener('abort', stop, { once: true })
    if (ctrl.signal.aborted) stop()
    const timer = setTimeout(stop, image ? 60000 : 15000)
    try {
      const headers = new Headers()
      if (apiKey.trim()) headers.set('Authorization', `Bearer ${apiKey.trim()}`)
      const res = await fetch(`${task.baseUrl}${path}`, { headers, signal: request.signal })
      if (res.status === 401 || res.status === 403) throw new ComfyTaskError(`[ComfyUI] 访问被拒绝 (HTTP ${res.status})，请检查凭据和来源后恢复任务。`, task, 'auth')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return image ? await res.blob() : await res.json()
    } finally { clearTimeout(timer); ctrl.signal.removeEventListener('abort', stop) }
  }
  try {
    checkTrackingSignal(ctrl.signal)
    socket ??= openComfySocket(task, apiKey)
    socket.onMessage = (msg) => {
      const d = msg?.data
      if (msg?.type === 'status') {
        queueRequested = true
        wake()
        return
      }
      if (!d || d.prompt_id !== task.promptId) return
      if (msg.type === 'executing' && d.node) {
        const title = workflow[d.node]?._meta?.title || workflow[d.node]?.class_type || d.node
        report({ stage: 'running', message: `正在执行：${title}`, percent: undefined })
      } else if (msg.type === 'progress' && d.max > 0) {
        report({ stage: 'running', message: `当前节点（${d.value}/${d.max}）`, percent: Math.round(d.value / d.max * 100) })
      } else if (msg.type === 'execution_start' || msg.type === 'execution_cached' || msg.type === 'executed') {
        report({ stage: 'running', message: msg.type === 'execution_cached' ? '正在复用已缓存节点…' : msg.type === 'executed' ? '节点已完成，继续执行工作流…' : 'ComfyUI 开始执行任务…', percent: undefined })
      }
      if (['execution_success', 'execution_error', 'execution_interrupted'].includes(msg.type) || (msg.type === 'executing' && d.node === null)) {
        if (msg.type === 'execution_error' || msg.type === 'execution_interrupted') terminalFailure = [[msg.type, d]]
        // execution_success precedes the history write; retry briefly while it lands.
        terminalRetries = 6
        reconcile()
      }
    }
    socket.onConnection = (connection) => {
      const wasConnected = progress.connection === 'connected'
      report({ connection })
      if (connection === 'connected' || wasConnected) reconcile()
      else { nextHistoryAt = Math.min(nextHistoryAt, Date.now() + 3000); wake() }
    }
    report({ connection: socket.connection })
    window.addEventListener('online', reconcile)
    document.addEventListener('visibilitychange', activate)
    for (;;) {
      checkTrackingSignal(ctrl.signal)
      if (Date.now() >= nextHistoryAt) {
        nextHistoryAt = Date.now() + interval()
        let item: any
        try { item = (await read(`/history/${encodeURIComponent(task.promptId)}`))?.[task.promptId] } catch (error) {
          if (error instanceof ComfyTaskError) throw error
          checkTrackingSignal(ctrl.signal)
          report({ message: '任务状态查询暂时失败，正在重试…' })
          nextHistoryAt = Math.min(nextHistoryAt, Date.now() + 3000)
        }
        if (item?.status?.status_str === 'error') throw new ComfyTaskError(formatExecutionError(item.status.messages, workflow).text, task, 'failed')
        if (!item || (item.status && item.status.completed === false && item.status.status_str !== 'success')) {
          if (terminalRetries > 0) {
            terminalRetries--
            nextHistoryAt = Math.min(nextHistoryAt, Date.now() + 500)
          } else if (terminalFailure) {
            throw new ComfyTaskError(formatExecutionError(terminalFailure, workflow).text, task, 'failed')
          }
          queueRequested = true
        } else {
          let outImg: { filename: string; subfolder?: string; type?: string } | undefined
          for (const nodeOut of Object.values<any>(item.outputs || {})) {
            for (const im of nodeOut?.images || []) {
              if (im?.filename && (!outImg || (im.type === 'output' && outImg.type !== 'output'))) outImg = im
            }
          }
          if (!outImg) {
            if (item.status?.completed) throw new ComfyTaskError('[ComfyUI] 工作流完成但没有输出图片，请检查 SaveImage 节点。', task, 'failed')
            nextHistoryAt = Math.min(nextHistoryAt, Date.now() + 3000)
          } else {
            report({ stage: 'download', message: '正在获取生成结果…', percent: undefined })
            const qs = new URLSearchParams({ filename: outImg.filename, subfolder: outImg.subfolder || '', type: outImg.type || 'output' })
            let blob: Blob | undefined
            try { blob = await read(`/view?${qs.toString()}`, true) } catch (error) {
              if (error instanceof ComfyTaskError) throw error
              checkTrackingSignal(ctrl.signal)
              report({ message: '图片下载暂时失败，正在重试…' })
              nextHistoryAt = Math.min(nextHistoryAt, Date.now() + 3000)
            }
            if (blob) {
              if (!blob.size || !blob.type.startsWith('image/')) throw new ComfyTaskError('[ComfyUI] 生成结果不是有效图片，可恢复后重新下载。', task)
              const imageUrl = await blobToDataUrl(blob)
              checkTrackingSignal(ctrl.signal)
              return { imageUrl, modelUsed: 'ComfyUI 工作流', providerUsed: 'comfyui' }
            }
          }
        }
      }
      if (queueRequested && Date.now() >= nextQueueAt) {
        queueRequested = false
        nextQueueAt = Date.now() + 3000
        try {
          const q = await read('/queue')
          const pending = (q?.queue_pending || []).findIndex((x: any) => x?.[1] === task.promptId)
          if (pending >= 0) report({ stage: 'queue', message: `排队中，前方还有 ${pending + (q.queue_running?.length || 0)} 个任务`, percent: undefined })
          else if ((q?.queue_running || []).some((x: any) => x?.[1] === task.promptId)) {
            if (progress.stage !== 'running') report({ stage: 'running', message: 'ComfyUI 正在执行任务…', percent: undefined })
          } else report({ message: '暂未在队列或历史中找到任务，继续确认…', percent: undefined })
        } catch (error) {
          if (error instanceof ComfyTaskError) throw error
          checkTrackingSignal(ctrl.signal)
          report({ message: '队列查询暂时失败，正在等待任务状态…' })
        }
      }
      await wait(Math.min(nextHistoryAt, queueRequested ? nextQueueAt : Infinity) - Date.now())
    }
  } catch (error) {
    if (error instanceof ComfyTaskError) throw error
    const message = ctrl.signal.aborted
      ? signal?.aborted ? '[ComfyUI] 已停止跟踪，后台任务继续执行，可恢复查看。' : '[ComfyUI] 等待结果超时，后台任务继续执行，可恢复查看。'
      : error instanceof Error ? error.message : '[ComfyUI] 跟踪任务失败，可恢复查看。'
    throw new ComfyTaskError(message, task, ctrl.signal.aborted && !signal?.aborted ? 'timeout' : 'tracking')
  } finally {
    socket?.close()
    clearTimeout(deadline)
    signal?.removeEventListener('abort', abort)
    window.removeEventListener('online', reconcile)
    document.removeEventListener('visibilitychange', activate)
  }
}

async function generateWithComfyUi(params: {
  recipe: RecipeState
  prompt: string
  config: ApiConfig
  baseUrl: string
  apiKey: string
  onProgress?: (p: GenerationProgress) => void
  onSubmitting?: (prepared?: PreparedComfyGeneration) => Promise<void>
  onSubmitted?: (task: ComfyTaskHandle) => Promise<void>
  signal?: AbortSignal
}): Promise<{ imageUrl: string; modelUsed: string; providerUsed: ImageProviderId }> {
  const { recipe, prompt, config, baseUrl, apiKey } = params
  const report = params.onProgress ?? (() => {})
  const cp = config.comfyuiParams
  const timeoutSec = Math.max(60, cp.timeoutSec || 600)
  const parsedInfo = parseComfyWorkflowNodes(cp.workflowJson)
  if (!parsedInfo.valid) {
    throw new Error(`[ComfyUI] ${parsedInfo.error || '工作流 JSON 无效'}`)
  }

  // 0. 预检：服务在线 + 节点/模型与本机匹配
  report({ stage: 'check', message: '正在检查 ComfyUI 服务与模型…' })
  await testComfyConnection(baseUrl, apiKey)
  const schemas = await fetchComfyObjectInfo(baseUrl, apiKey, cp.workflowJson)
  const extraImageNodes = getWorkflowImages(cp.workflowJson, [cp.portraitNodeId, cp.costumeNodeId, cp.poseNodeId, cp.stitchedNodeId], schemas)
  const extraImages = recipe.workflowImagesIdentity === workflowIdentity(cp.workflowJson) ? recipe.workflowImages || {} : {}
  const selectedJson = pruneOptionalImageNodes(
    applyWorkflowOverrides(cp.workflowJson, cp.parameterOverrides, schemas),
    extraImageNodes.filter((node) => extraImages[node.nodeId]?.url).map((node) => node.nodeId),
  )
  const check = await checkComfyWorkflow(baseUrl, apiKey, selectedJson, [
    cp.portraitNodeId,
    cp.costumeNodeId,
    cp.poseNodeId,
    cp.stitchedNodeId,
    ...extraImageNodes.filter((node) => extraImages[node.nodeId]?.url || (node.optional && node.role === 'character_sheet')).map((node) => node.nodeId),
  ], schemas)
  if (!check.ok) {
    throw new Error(`[ComfyUI] 工作流与本机不匹配：\n${check.errors.join('\n')}`)
  }
  const workflow: ComfyWorkflow = JSON.parse(check.fixedJson ?? selectedJson)
  const poseDepthControl = isPoseDepthControlWorkflow(cp.workflowJson, cp.poseNodeId)
  if (poseDepthControl && recipe.pose?.source === 'upload') {
    throw new Error('[ComfyUI] 深度图控制预设只支持图库姿势（自带深度图）；上传的姿势照片请改用多图编辑预设。')
  }

  // 1. 按映射槽位上传参考图并注入节点
  const slotUploads: Array<{ nodeId: string; src: string | null; prefix: string; label: string }> = [
    {
      nodeId: cp.portraitNodeId,
      src: recipe.portrait ? recipe.portrait.原图 || recipe.portrait.缩略图 : null,
      prefix: 'studio_portrait',
      label: '人像',
    },
    {
      nodeId: cp.costumeNodeId,
      src: recipe.costume ? recipe.costume.预览图 || recipe.costume.原图 || recipe.costume.缩略图 : null,
      prefix: 'studio_costume',
      label: '服装',
    },
    {
      nodeId: cp.poseNodeId,
      src: recipe.pose ? poseImagePath(recipe.pose, poseDepthControl || undefined) : null,
      prefix: poseDepthControl ? 'studio_pose_depth' : 'studio_pose',
      label: '姿势',
    },
  ]
  const combinationError = validateReferenceCombinations(cp.workflowJson, [
    ...slotUploads.filter((slot) => slot.src && slot.nodeId && slot.nodeId !== 'none').map((slot) => slot.nodeId),
    ...extraImageNodes.filter((node) => extraImages[node.nodeId]?.url).map((node) => node.nodeId),
  ])
  if (combinationError) throw new Error(`[ComfyUI] ${combinationError}`)

  const invalidSlots = slotUploads.filter((slot) => slot.nodeId && slot.nodeId !== 'none' && !parsedInfo.imageNodes.some((node) => node.id === slot.nodeId))
  if (invalidSlots.length) {
    throw new Error(`[ComfyUI] ${invalidSlots.map((slot) => slot.label).join('、')}节点映射已失效，请重新识别或选择节点`)
  }
  const missingSlots = slotUploads.filter((slot) => slot.nodeId && slot.nodeId !== 'none' && !slot.src && parsedInfo.imageNodes.find((node) => node.id === slot.nodeId)?.emptyValue === undefined)
  if (missingSlots.length) {
    throw new Error(`[ComfyUI] 请先选择或上传：${missingSlots.map((slot) => slot.label).join('、')}`)
  }

  for (const slot of slotUploads) {
    if (!slot.nodeId || slot.nodeId === 'none' || !workflow[slot.nodeId]?.inputs) continue
    if (!slot.src) {
      const emptyValue = parsedInfo.imageNodes.find((node) => node.id === slot.nodeId)?.emptyValue
      if (emptyValue !== undefined) {
        workflow[slot.nodeId].inputs.image = emptyValue
        continue
      }
      throw new Error(`当前工作流需要「${slot.label}」参考图（节点 ${slot.nodeId}），请先在图库中选择`)
    }
    report({ stage: 'upload', message: `正在上传${slot.label}参考图…` })
    workflow[slot.nodeId].inputs.image = await uploadImageToComfy(baseUrl, slot.src, slot.prefix, apiKey)
  }

  for (const node of extraImageNodes) {
    if (!workflow[node.nodeId]) continue
    const image = extraImages[node.nodeId]
    if (!image?.url) {
      if (node.optional && node.role === 'character_sheet') workflow[node.nodeId].inputs.image = '无'
      continue
    }
    report({ stage: 'upload', message: `正在上传${node.label}…` })
    workflow[node.nodeId].inputs.image = await uploadImageToComfy(baseUrl, image.url, 'studio_reference', apiKey)
  }

  if (cp.stitchedNodeId && cp.stitchedNodeId !== 'none' && workflow[cp.stitchedNodeId]?.inputs) {
    report({ stage: 'upload', message: '正在上传参考拼图…' })
    const stitchedDataUrl = await stitchRecipeCanvas(recipe)
    workflow[cp.stitchedNodeId].inputs.image = await uploadImageToComfy(baseUrl, stitchedDataUrl, 'studio_stitched', apiKey)
  }

  // 2. 注入提示词节点
  if (cp.promptNodeId && cp.promptNodeId !== 'none' && workflow[cp.promptNodeId]?.inputs) {
    const inputs = workflow[cp.promptNodeId].inputs
    const comfyPrompt = cp.workflowPreset === 'qwen21_multiref' || cp.workflowPreset === 'qwen21_multiref_w4a8' || cp.workflowPreset === 'qwen21_multiref_4img' || cp.workflowPreset === 'qwen21_depth'
      ? prompt.replace(/图([1-9]\d*)/g, '<image$1>').replace(/图一/g, '<image1>')
      : prompt
    for (const field of ['prompt', 'text', 'string', 'positive']) {
      if (typeof inputs[field] === 'string') {
        inputs[field] = comfyPrompt
        break
      }
    }
  }

  // 3. 随机化种子
  if (cp.randomizeSeed) {
    const nextSeed = Math.floor(Math.random() * 90000000000000) + 1000000
    for (const node of Object.values<any>(workflow)) {
      if (!node?.inputs) continue
      if (typeof node.inputs.seed === 'number') node.inputs.seed = nextSeed
      if (typeof node.inputs.noise_seed === 'number') node.inputs.noise_seed = nextSeed
    }
  }

  return submitAndTrackComfy(workflow, { baseUrl, apiKey, timeoutSec, onProgress: report, onSubmitting: params.onSubmitting, onSubmitted: params.onSubmitted, signal: params.signal })
}

/** 提交 ComfyUI 工作流并跟踪到出图（/prompt 不是幂等的，提交结果不明时不会自动重试）。 */
async function submitAndTrackComfy(
  workflow: ComfyWorkflow,
  params: {
    baseUrl: string
    apiKey: string
    timeoutSec: number
    onProgress: (p: GenerationProgress) => void
    onSubmitting?: (prepared?: PreparedComfyGeneration) => Promise<void>
    onSubmitted?: (task: ComfyTaskHandle) => Promise<void>
    signal?: AbortSignal
  },
): Promise<GenerationResult> {
  const { baseUrl, apiKey, timeoutSec } = params
  const report = params.onProgress
  // /prompt is not idempotent: never retry an ambiguous submission.
  checkTrackingSignal(params.signal)
  await params.onSubmitting?.({ workflow: JSON.parse(JSON.stringify(workflow)) })
  checkTrackingSignal(params.signal)
  const clientId = `pose_studio_${crypto.randomUUID()}`
  const submittedAt = Date.now()
  report({ stage: 'queue', message: '正在提交工作流…' })
  // Subscribe before submission; HTTP reconciliation covers events received before prompt_id is known.
  const socket = openComfySocket({ baseUrl, clientId }, apiKey)
  try {
    let promptRes: Response
    let promptJson: any
    const submission = new AbortController()
    const abortSubmission = () => submission.abort()
    params.signal?.addEventListener('abort', abortSubmission, { once: true })
    if (params.signal?.aborted) abortSubmission()
    const submissionTimer = setTimeout(abortSubmission, 60000)
    try {
      const headers = new Headers({ 'Content-Type': 'application/json' })
      if (apiKey.trim()) headers.set('Authorization', `Bearer ${apiKey.trim()}`)
      promptRes = await fetch(`${baseUrl}/prompt`, {
        method: 'POST', headers,
        body: JSON.stringify({ prompt: workflow, client_id: clientId }),
        signal: submission.signal,
      })
      promptJson = await readJsonSafe(promptRes)
    } catch { throw new ComfySubmissionUnknownError() } finally {
      clearTimeout(submissionTimer)
      params.signal?.removeEventListener('abort', abortSubmission)
    }
    if (!promptRes.ok) {
      if (promptRes.status >= 500) throw new ComfySubmissionUnknownError()
      throw new ComfySubmissionRejectedError(formatComfyPromptError(promptJson, workflow, promptRes.status), promptRes.status)
    }
    if (typeof promptJson?.prompt_id !== 'string' || !promptJson.prompt_id) throw new ComfySubmissionUnknownError()
    const task: ComfyTaskHandle = { provider: 'comfyui', promptId: promptJson.prompt_id, clientId, baseUrl, submittedAt }
    try { await params.onSubmitted?.(task) } catch {
      throw new ComfyTaskError('[ComfyUI] 任务已提交，但保存恢复记录失败。请保留任务编号后恢复，勿重复提交。', task, 'storage')
    }
    return await trackComfyTask({ task, apiKey, timeoutSec, onProgress: params.onProgress, signal: params.signal }, workflow, socket)
  } finally { socket.close() }
}

export async function generateCharacterImage(params: {
  recipe: RecipeState
  prompt: string
  config: ApiConfig
  onProgress?: (p: GenerationProgress) => void
  onSubmitting?: (prepared?: PreparedComfyGeneration) => Promise<void>
  onSubmitted?: (task: ComfyTaskHandle) => Promise<void>
  signal?: AbortSignal
}): Promise<{ imageUrl: string; modelUsed: string; providerUsed: ImageProviderId }> {
  const { recipe, prompt, config, onProgress } = params
  const provider = config.activeProvider
  const pCfg = config.providers[provider]
  const apiKey = pCfg.apiKey.trim()

  if (provider !== 'comfyui' && !apiKey) {
    throw new Error(`请先配置 ${PROVIDER_META[provider].name} 的 API Key`)
  }

  const rawSources = [
    recipe.portrait && (recipe.portrait.原图 || recipe.portrait.缩略图),
    recipe.costume && (recipe.costume.预览图 || recipe.costume.原图 || recipe.costume.缩略图),
    recipe.pose && poseImagePath(recipe.pose),
    ...(recipe.extraImages || []).map((x) => x.url),
    ...(provider === 'comfyui' && recipe.workflowImagesIdentity === workflowIdentity(config.comfyuiParams.workflowJson)
      ? Object.values(recipe.workflowImages || {}).map((image) => image.url) : []),
  ].filter(Boolean) as string[]

  if (!rawSources.length) {
    throw new Error('请先选择或上传至少 1 张参考图')
  }

  const model = pCfg.model === 'custom' ? pCfg.customModel.trim() : pCfg.model
  if (provider !== 'comfyui' && !model) {
    throw new Error('请选择或填写有效的模型名称')
  }

  const baseUrl = (pCfg.baseUrl.trim() || PROVIDER_META[provider].defaultBaseUrl).replace(/\/+$/, '')

  if (provider === 'comfyui') {
    return generateWithComfyUi({ recipe, prompt, config, baseUrl, apiKey, onProgress, onSubmitting: params.onSubmitting, onSubmitted: params.onSubmitted, signal: params.signal })
  }

  // ModelScope：服务器拉不到 workers.dev 等境外地址（返回 400 invalid or inaccessible image URL），
  // 实测接受 Base64 data URL，因此统一转成 JPEG data URL 发送，本地上传图与三合一合成图也可用。
  if (provider === 'modelscope') {
    const urlRefs = [
      ...(await Promise.all(rawSources.map((src) => srcToJpegDataUrl(src).catch(() => toPublicHttpsUrl(src))))),
      ...(config.sendStitchedSheet ? [await stitchRecipeCanvas(recipe)] : []),
    ]
    const unavailable = async (): Promise<{ imageUrl: string; modelUsed: string }> => {
      throw new Error(`${PROVIDER_META[provider].name} 不支持该协议路径`)
    }
    const context: ProviderGenerationContext = {
      provider, config, recipe, prompt, model, baseUrl, apiKey,
      imageRefs: urlRefs,
      allImageRefs: urlRefs,
      onProgress,
      runLegacyProtocol: unavailable,
      runComfyUi: unavailable,
    }
    const adapter = IMAGE_PROVIDER_ADAPTERS[provider]
    const result = await adapter.generate(context)
    return { ...result, providerUsed: provider }
  }

  // 判断当前请求是否需要转换为本地 Base64：
  // 1) 用户显式选择了 base64 模式
  // 2) 或者勾选了「附带三合一 Canvas 合成图」（本地动态绘制无公网 URL）
  // 3) 或者使用 OpenAI multipart/form-data 模式
  const needBase64 =
    config.imagePassMode === 'base64' ||
    config.sendStitchedSheet ||
    config.gptParams.endpointMode === 'images_edits'

  const imageRefs: string[] = needBase64
    ? await Promise.all(rawSources.map(srcToPngDataUrl))
    : rawSources.map(toPublicHttpsUrl)

  const allImageRefs: string[] = config.sendStitchedSheet
    ? [...imageRefs, await stitchRecipeCanvas(recipe)]
    : imageRefs

  let res: Response
  let json: any

  // =========================================================================
  // OpenAI 兼容接口（GPT Image 及其他兼容 /v1 协议的服务）
  // =========================================================================
  {
    const g = config.gptParams
    const inputFidelity = getGptInputFidelity(model, g.inputFidelity)
    const v1 = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl}/v1`

    if (g.endpointMode === 'images_edits_json') {
      // OpenAI 最新 /v1/images/edits JSON 协议：直接传 images: [{ image_url: "https://..." }]，无需上传文件流！
      const payload: Record<string, any> = {
        model,
        prompt,
        images: allImageRefs.map((ref) => ({ image_url: ref })),
      }
      if (g.size !== 'auto') payload.size = g.size
      if (g.quality !== 'auto') payload.quality = g.quality
      if (inputFidelity) payload.input_fidelity = inputFidelity
      if (g.background !== 'auto') payload.background = g.background
      if (g.outputFormat) payload.output_format = g.outputFormat
      if (g.moderation !== 'auto') payload.moderation = g.moderation

      res = await smartFetch(
        `${v1}/images/edits`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
        },
        config.useProxy
      )
      json = await res.json()
    } else if (g.endpointMode === 'images_edits') {
      // 传统 /v1/images/edits (multipart/form-data 二进制文件上传)
      const fd = new FormData()
      fd.append('model', model)
      fd.append('prompt', prompt)
      allImageRefs.forEach((du, i) => {
        fd.append('image[]', dataUrlToBlob(du), `ref_${i + 1}.png`)
      })
      if (g.size !== 'auto') fd.append('size', g.size)
      if (g.quality !== 'auto') fd.append('quality', g.quality)
      if (inputFidelity) fd.append('input_fidelity', inputFidelity)
      if (g.background !== 'auto') fd.append('background', g.background)
      if (g.outputFormat) fd.append('output_format', g.outputFormat)
      if (g.moderation !== 'auto') fd.append('moderation', g.moderation)

      res = await smartFetch(
        `${v1}/images/edits`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: fd,
        },
        config.useProxy
      )
      json = await res.json()
    } else if (g.endpointMode === 'responses') {
      // OpenAI Responses API (/v1/responses) 支持直接传 HTTPS image_url 或 Base64
      const inputContent = [
        ...allImageRefs.map((ref) => ({ type: 'input_image', image_url: ref })),
        { type: 'input_text', text: prompt },
      ]
      const toolCfg: Record<string, any> = { type: 'image_generation' }
      if (g.size !== 'auto') toolCfg.size = g.size
      if (g.quality !== 'auto') toolCfg.quality = g.quality
      if (g.background !== 'auto') toolCfg.background = g.background
      if (inputFidelity) toolCfg.input_fidelity = inputFidelity
      if (g.outputFormat) toolCfg.output_format = g.outputFormat

      res = await smartFetch(
        `${v1}/responses`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            input: [{ role: 'user', content: inputContent }],
            tools: [toolCfg],
          }),
        },
        config.useProxy
      )
      json = await res.json()
    } else {
      // 兼容中转站 Chat Completions，支持直接传 HTTPS URL
      const content = [
        { type: 'text', text: prompt },
        ...allImageRefs.map((ref) => ({ type: 'image_url', image_url: { url: ref } })),
      ]
      res = await smartFetch(
        `${v1}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content }],
            modalities: ['text', 'image'],
          }),
        },
        config.useProxy
      )
      json = await res.json()
    }
  }

  if (!res.ok) {
    const errMsg =
      json?.error?.message ||
      json?.message ||
      json?.code ||
      `请求失败 (HTTP ${res.status})`
    throw new Error(`[${PROVIDER_META[provider].shortName}] ${errMsg}`)
  }

  const imageUrl = extractUniversalImage(json)
  if (!imageUrl) {
    const fallbackText =
      json?.choices?.[0]?.message?.content ||
      json?.output?.choices?.[0]?.message?.content?.[0]?.text ||
      JSON.stringify(json).slice(0, 260)
    throw new Error(`接口已响应但未解析到图片输出：${fallbackText}`)
  }

  return { imageUrl, modelUsed: model, providerUsed: provider }
}


// =========================================================================
// 角色卡创作台：生成 3:2 / 16:9 / 4:3 角色设定卡
// 与合成台共用 API 配置；支持 OpenAI 兼容接口、魔搭和本机 ComfyUI，0~4 张参考图。
// =========================================================================

export interface GenerateCharacterSheetParams {
  provider: ImageProviderId
  prompt: string
  referenceUrls: string[]
  /** 输出尺寸，如 1536x1024 */
  size: '1536x1024' | '1536x864' | '1536x1152'
  config: ApiConfig
  onProgress?: (p: GenerationProgress) => void
  signal?: AbortSignal
}

export async function generateCharacterSheetImage(params: GenerateCharacterSheetParams): Promise<GenerationResult> {
  const { provider, prompt, referenceUrls, size, config } = params
  const pCfg = config.providers[provider]
  const apiKey = pCfg.apiKey.trim()
  const baseUrl = (pCfg.baseUrl.trim() || PROVIDER_META[provider].defaultBaseUrl).replace(/\/+$/, '')
  const report = params.onProgress ?? (() => {})

  if (provider === 'comfyui') return generateSheetWithComfyUi({ prompt, referenceUrls, size, config, baseUrl, apiKey, report, signal: params.signal })

  if (!apiKey) throw new Error(`请先在 API 接口配置中填写 ${PROVIDER_META[provider].name} 的 API Key`)
  let model = pCfg.model === 'custom' ? pCfg.customModel.trim() : pCfg.model
  if (!model) throw new Error('请先在 API 接口配置中选择或填写有效的模型名称')
  const hasRefs = referenceUrls.length > 0

  if (provider === 'modelscope') {
    // 没有参考图时，图像编辑模型无法出图，改用同系列的文生图模型
    if (!hasRefs && /edit/i.test(model)) model = 'Qwen/Qwen-Image'
    const refs = await Promise.all(referenceUrls.map((src) => srcToJpegDataUrl(src).catch(() => toPublicHttpsUrl(src))))
    const unavailable = async (): Promise<{ imageUrl: string; modelUsed: string }> => {
      throw new Error('ModelScope 不支持该协议路径')
    }
    const result = await IMAGE_PROVIDER_ADAPTERS.modelscope.generate({
      provider, config, prompt, model, baseUrl, apiKey, size,
      recipe: { portrait: null, costume: null, pose: null, extraImages: [] },
      imageRefs: refs,
      allImageRefs: refs,
      onProgress: report,
      runLegacyProtocol: unavailable,
      runComfyUi: unavailable,
    })
    return { ...result, providerUsed: provider }
  }

  // OpenAI 兼容接口
  const g = config.gptParams
  const v1 = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl}/v1`
  const isLegacyGpt1 = /^gpt-image-1(?:\.5)?(?:$|-)/.test(model.toLowerCase())
  const effectiveSize = isLegacyGpt1 ? '1536x1024' : size
  const jsonHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
  const needBase64 = hasRefs && (config.imagePassMode === 'base64' || g.endpointMode === 'images_edits')
  const refs = hasRefs
    ? needBase64 ? await Promise.all(referenceUrls.map(srcToPngDataUrl)) : referenceUrls.map(toPublicHttpsUrl)
    : []

  report({ stage: 'queue', message: '正在请求生成角色卡…' })
  let res: Response
  if (!hasRefs) {
    const payload: Record<string, unknown> = { model, prompt, size: effectiveSize, n: 1 }
    if (g.quality !== 'auto') payload.quality = g.quality
    if (g.background !== 'auto') payload.background = g.background
    res = await smartFetch(`${v1}/images/generations`, { method: 'POST', headers: jsonHeaders, body: JSON.stringify(payload) }, config.useProxy)
  } else if (g.endpointMode === 'images_edits') {
    const fd = new FormData()
    fd.append('model', model)
    fd.append('prompt', prompt)
    refs.forEach((du, i) => fd.append('image[]', dataUrlToBlob(du), `ref_${i + 1}.png`))
    fd.append('size', effectiveSize)
    if (g.quality !== 'auto') fd.append('quality', g.quality)
    const inputFidelity = getGptInputFidelity(model, g.inputFidelity)
    if (inputFidelity) fd.append('input_fidelity', inputFidelity)
    res = await smartFetch(`${v1}/images/edits`, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: fd }, config.useProxy)
  } else if (g.endpointMode === 'responses') {
    const content = [...refs.map((ref) => ({ type: 'input_image', image_url: ref })), { type: 'input_text', text: prompt }]
    res = await smartFetch(`${v1}/responses`, {
      method: 'POST', headers: jsonHeaders,
      body: JSON.stringify({ model, input: [{ role: 'user', content }], tools: [{ type: 'image_generation', size: effectiveSize }] }),
    }, config.useProxy)
  } else if (g.endpointMode === 'chat') {
    const content = [{ type: 'text', text: prompt }, ...refs.map((ref) => ({ type: 'image_url', image_url: { url: ref } }))]
    res = await smartFetch(`${v1}/chat/completions`, {
      method: 'POST', headers: jsonHeaders,
      body: JSON.stringify({ model, messages: [{ role: 'user', content }], modalities: ['text', 'image'] }),
    }, config.useProxy)
  } else {
    const payload: Record<string, unknown> = { model, prompt, images: refs.map((ref) => ({ image_url: ref })), size: effectiveSize }
    if (g.quality !== 'auto') payload.quality = g.quality
    const inputFidelity = getGptInputFidelity(model, g.inputFidelity)
    if (inputFidelity) payload.input_fidelity = inputFidelity
    res = await smartFetch(`${v1}/images/edits`, { method: 'POST', headers: jsonHeaders, body: JSON.stringify(payload) }, config.useProxy)
  }
  const json = await readJsonSafe(res)
  if (!res.ok) {
    const errMsg = json?.error?.message || json?.message || json?.code || `请求失败 (HTTP ${res.status})`
    throw new Error(`[${PROVIDER_META[provider].shortName}] ${errMsg}`)
  }
  const imageUrl = extractUniversalImage(json)
  if (!imageUrl) {
    const fallbackText = json?.choices?.[0]?.message?.content || JSON.stringify(json).slice(0, 260)
    throw new Error(`接口已响应但未解析到图片输出：${fallbackText}`)
  }
  return { imageUrl, modelUsed: model, providerUsed: provider }
}

/**
 * ComfyUI 生成角色卡：以当前 Qwen Image 2.1 工作流（找不到时用内置 qwen21_multiref 模板）为底，
 * 去掉人像/服装/姿势三个固定参考图节点，按创作台的参考图重新挂到 images.image_N（最多 4 张，可为 0），
 * 并把潜空间改成角色卡尺寸。模型与采样设置沿用工作流本身。
 */
async function generateSheetWithComfyUi(params: {
  prompt: string
  referenceUrls: string[]
  size: GenerateCharacterSheetParams['size']
  config: ApiConfig
  baseUrl: string
  apiKey: string
  report: (p: GenerationProgress) => void
  signal?: AbortSignal
}): Promise<GenerationResult> {
  const { prompt, referenceUrls, size, config, baseUrl, apiKey, report } = params
  if (referenceUrls.length > 4) throw new Error('[ComfyUI] 角色卡最多使用 4 张参考图')
  report({ stage: 'check', message: '正在检查 ComfyUI 服务…' })
  await testComfyConnection(baseUrl, apiKey)

  const isQwen21 = (wf: ComfyWorkflow) => Object.values<any>(wf).some((node) => node?.class_type === 'TextEncodeQwenImage21')
  let workflow: ComfyWorkflow
  try {
    workflow = JSON.parse(config.comfyuiParams.workflowJson)
  } catch {
    workflow = {}
  }
  if (!isQwen21(workflow)) workflow = JSON.parse(JSON.stringify(qwen21MultiReferenceWorkflow))
  const encoderId = Object.keys(workflow).find((id) => workflow[id]?.class_type === 'TextEncodeQwenImage21')!
  const encoder = workflow[encoderId].inputs

  // 1. 去掉原有参考图连接与只服务于它们的 LoadImage 节点
  for (const key of Object.keys(encoder)) {
    if (!key.startsWith('images.')) continue
    const link = encoder[key]
    delete encoder[key]
    if (Array.isArray(link) && workflow[link[0]]?.class_type?.startsWith('LoadImage')) delete workflow[link[0]]
  }

  // 2. 上传创作台参考图并挂到 images.image_N
  for (let i = 0; i < referenceUrls.length; i++) {
    report({ stage: 'upload', message: `正在上传参考图 ${i + 1}/${referenceUrls.length}…` })
    const nodeId = `sheet_ref_${i + 1}`
    workflow[nodeId] = {
      class_type: 'LoadImage',
      inputs: { image: await uploadImageToComfy(baseUrl, referenceUrls[i], 'character_sheet_ref', apiKey) },
      _meta: { title: `角色卡参考图 ${i + 1}` },
    }
    encoder[`images.image_${i + 1}`] = [nodeId, 0]
  }

  // 3. 潜空间固定为角色卡尺寸
  const [width, height] = size.split('x').map(Number)
  const samplerId = Object.keys(workflow).find((id) => workflow[id]?.class_type === 'KSampler')
  if (!samplerId) throw new Error('[ComfyUI] 工作流里没有 KSampler 节点')
  workflow.sheet_latent = { class_type: 'EmptyLatentImage', inputs: { width, height, batch_size: 1 }, _meta: { title: '角色卡尺寸' } }
  workflow[samplerId].inputs.latent_image = ['sheet_latent', 0]
  if ('resolution' in encoder) encoder.resolution = 0

  // 只保留通向输出节点的部分，去掉不再使用的旧尺寸/开关节点
  const reachable = new Set<string>()
  const visit = (id: string) => {
    if (reachable.has(id) || !workflow[id]) return
    reachable.add(id)
    for (const value of Object.values<any>(workflow[id].inputs || {})) if (Array.isArray(value) && typeof value[0] === 'string') visit(value[0])
  }
  for (const [id, node] of Object.entries<any>(workflow)) if (/^(SaveImage|PreviewImage)/.test(node?.class_type || '')) visit(id)
  for (const id of Object.keys(workflow)) if (!reachable.has(id)) delete workflow[id]

  // 4. 提示词与随机种子
  encoder.prompt = prompt.replace(/图([1-9]\d*)/g, '<image$1>')
  if (config.comfyuiParams.randomizeSeed) {
    const nextSeed = Math.floor(Math.random() * 90000000000000) + 1000000
    for (const node of Object.values<any>(workflow)) {
      if (typeof node?.inputs?.seed === 'number') node.inputs.seed = nextSeed
      if (typeof node?.inputs?.noise_seed === 'number') node.inputs.noise_seed = nextSeed
    }
  }

  return submitAndTrackComfy(workflow, {
    baseUrl, apiKey,
    timeoutSec: Math.max(60, config.comfyuiParams.timeoutSec || 600),
    onProgress: report,
    signal: params.signal,
  })
}

// =========================================================================
// 360 全景台：Qwen Image 2.1 + pano360 编辑 LoRA（本机 ComfyUI）
// 1~3 张同一位置转动镜头拍的照片 + 一句场景描述 → 2:1 等距柱状全景图
// =========================================================================

export const PANO360_DEFAULT_LORA = 'pano360_qwen21_edit_v1.safetensors'
export const PANO360_PROMPT_PREFIX = 'Transform this set of images into an equirectangular 360 panorama. Scene: '

export async function generatePanoramaImage(params: {
  views: string[]
  scene: string
  size: '1536x768' | '2048x1024'
  loraName: string
  config: ApiConfig
  onProgress?: (p: GenerationProgress) => void
  signal?: AbortSignal
}): Promise<GenerationResult> {
  const { views, scene, size, config } = params
  if (!views.length) throw new Error('请至少上传 1 张照片（第 1 张会放在全景正中）')
  if (views.length > 3) throw new Error('全景最多使用 3 张照片')
  if (!scene.trim()) throw new Error('请填写一句场景描述')
  const pCfg = config.providers.comfyui
  const baseUrl = (pCfg.baseUrl.trim() || PROVIDER_META.comfyui.defaultBaseUrl).replace(/\/+$/, '')
  const apiKey = pCfg.apiKey.trim()
  const report = params.onProgress ?? (() => {})

  report({ stage: 'check', message: '正在检查 ComfyUI 服务…' })
  await testComfyConnection(baseUrl, apiKey)

  // 沿用当前 Qwen Image 2.1 工作流里的模型文件（例如 int8 版本），找不到时用内置多图模板
  let base: ComfyWorkflow
  try {
    base = JSON.parse(config.comfyuiParams.workflowJson)
  } catch {
    base = {}
  }
  if (!Object.values<any>(base).some((node) => node?.class_type === 'TextEncodeQwenImage21')) {
    base = JSON.parse(JSON.stringify(qwen21MultiReferenceWorkflow))
  }
  const pick = (type: string) => Object.values<any>(base).find((node) => node?.class_type === type)?.inputs
  const unet = pick('UNETLoader')
  const clip = pick('CLIPLoader')
  const vae = pick('VAELoader')
  const sampler = pick('KSampler')
  if (!unet || !clip || !vae) throw new Error('[ComfyUI] 当前工作流里找不到 Qwen Image 2.1 的模型加载节点')
  const cache = pick('QwenImage21Cache')
  const [width, height] = size.split('x').map(Number)

  const workflow: ComfyWorkflow = {
    unet: { class_type: 'UNETLoader', inputs: { unet_name: unet.unet_name, weight_dtype: unet.weight_dtype ?? 'default' } },
    lora: { class_type: 'LoraLoaderModelOnly', inputs: { model: ['unet', 0], lora_name: params.loraName.trim() || PANO360_DEFAULT_LORA, strength_model: 1 }, _meta: { title: '360 全景 LoRA' } },
    clip: { class_type: 'CLIPLoader', inputs: { clip_name: clip.clip_name, type: clip.type ?? 'qwen_image', device: clip.device ?? 'default' } },
    vae: { class_type: 'VAELoader', inputs: { vae_name: vae.vae_name } },
    encode: {
      class_type: 'TextEncodeQwenImage21',
      inputs: { clip: ['clip', 0], vae: ['vae', 0], prompt: PANO360_PROMPT_PREFIX + scene.trim(), negative_prompt: '', resolution: 1088 },
    },
    latent: { class_type: 'EmptyLatentImage', inputs: { width, height, batch_size: 1 } },
    sample: {
      class_type: 'KSampler',
      inputs: {
        model: cache ? ['cache', 0] : ['lora', 0],
        positive: ['encode', 0], negative: ['encode', 1], latent_image: ['latent', 0],
        seed: typeof sampler?.seed === 'number' ? sampler.seed : 7,
        steps: 25, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1,
      },
    },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['vae', 0] } },
    save: { class_type: 'SaveImage', inputs: { images: ['decode', 0], filename_prefix: 'PoseForge_pano360' } },
  }
  if (cache) workflow.cache = { class_type: 'QwenImage21Cache', inputs: { ...cache, model: ['lora', 0] } }

  for (let i = 0; i < views.length; i++) {
    report({ stage: 'upload', message: `正在上传照片 ${i + 1}/${views.length}…` })
    const id = `view_${i + 1}`
    workflow[id] = { class_type: 'LoadImage', inputs: { image: await uploadImageToComfy(baseUrl, views[i], 'pano_view', apiKey) } }
    workflow.encode.inputs[`images.image_${i + 1}`] = [id, 0]
  }
  if (config.comfyuiParams.randomizeSeed) workflow.sample.inputs.seed = Math.floor(Math.random() * 90000000000000) + 1000000

  return submitAndTrackComfy(workflow, {
    baseUrl, apiKey,
    timeoutSec: Math.max(60, config.comfyuiParams.timeoutSec || 600),
    onProgress: report,
    signal: params.signal,
  })
}
