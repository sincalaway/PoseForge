import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { COMFYUI_WORKFLOW_TEMPLATES, DEFAULT_COMFY_PRESET, LEGACY_COMFY_PRESET_IDS, buildRecipePrompt, costumeAccessoryPlacements, pruneOptionalImageNodes, isPoseDepthControlWorkflow } from '../src/services/aiGenerator'

const root = join(import.meta.dirname, '..')

// 每个节点的输出个数（仅覆盖内置模板用到的类型）
const OUTPUTS: Record<string, number> = {
  LoadImage: 2, UNETLoader: 1, LoraLoaderModelOnly: 1, QwenImage21Cache: 1, CLIPLoader: 1, VAELoader: 1,
  TextEncodeQwenImage21: 3, KSampler: 1, VAEDecode: 1, SaveImage: 0, ResolutionSelector: 2, EmptyLatentImage: 1,
  ComfySwitchNode: 1, ImageScaleToTotalPixels: 1, GetImageSize: 3, ModelPatchLoader: 1, QwenImageDiffsynthControlnet: 1,
}

test('every built-in ComfyUI preset links only to existing nodes and outputs', () => {
  for (const [id, tpl] of Object.entries(COMFYUI_WORKFLOW_TEMPLATES)) {
    const wf = tpl.workflow as Record<string, { class_type: string; inputs: Record<string, unknown> }>
    for (const [nodeId, node] of Object.entries(wf)) {
      assert.ok(node.class_type in OUTPUTS, `${id}#${nodeId}: unknown class ${node.class_type}`)
      for (const [name, value] of Object.entries(node.inputs)) {
        if (!Array.isArray(value)) continue
        const [src, idx] = value as [string, number]
        assert.ok(wf[src], `${id}#${nodeId}.${name} -> missing node ${src}`)
        assert.ok(idx < OUTPUTS[wf[src].class_type], `${id}#${nodeId}.${name} -> ${src}[${idx}] out of range`)
      }
    }
    for (const [key, nodeId] of Object.entries(tpl.defaults)) {
      if (nodeId !== 'none') assert.ok(wf[nodeId], `${id}: ${key} ${nodeId} missing`)
    }
  }
})

test('exported workflow files match the built-in templates', () => {
  const files = {
    qwen21_multiref: 'workflows/qwen_image_2_1_multiref.api.json',
    qwen21_multiref_w4a8: 'workflows/qwen_image_2_1_multiref_w4a8.api.json',
    qwen21_multiref_4img: 'workflows/qwen_image_2_1_multiref_4img.api.json',
    qwen21_int8_3img: 'workflows/qwen_image_2_1_int8_3img.api.json',
    qwen21_int8_2img: 'workflows/qwen_image_2_1_int8_2img.api.json',
    qwen21_depth: 'workflows/qwen_image_2_1_depth_controlnet.api.json',
  } as const
  assert.deepEqual(Object.keys(COMFYUI_WORKFLOW_TEMPLATES).sort(), Object.keys(files).sort())
  for (const [id, file] of Object.entries(files)) {
    const onDisk = JSON.parse(readFileSync(join(root, file), 'utf8'))
    assert.deepEqual(onDisk, COMFYUI_WORKFLOW_TEMPLATES[id as keyof typeof files].workflow, file)
  }
})

test('int8 presets chain PoseStudio and Turbo 4-step LoRAs before the sampler', () => {
  for (const id of ['qwen21_int8_3img', 'qwen21_int8_2img'] as const) {
    const wf = COMFYUI_WORKFLOW_TEMPLATES[id].workflow as Record<string, { inputs: Record<string, any> }>
    assert.equal(wf['4'].inputs.unet_name, 'qwen_image_2.1_int8_convrot.safetensors')
    assert.equal(wf['5'].inputs.lora_name, 'VNCCS_QI2_PoseStudioV3.safetensors')
    assert.deepEqual(wf['13'].inputs.model, ['5', 0])
    assert.equal(wf['13'].inputs.lora_name, 'Qwen\\Qwen-Image-2.1-viggle-turbo-4step-lora-r64.safetensors')
    assert.deepEqual(wf['6'].inputs.model, ['13', 0])
    assert.equal(wf['10'].inputs.steps, 4)
    assert.equal(wf['10'].inputs.cfg, 1)
  }
})

test('stored configs using removed or renamed presets fall back to the default multiref preset', async () => {
  const { mergeStoredConfig } = await import('../src/store/studioConfig')
  for (const legacy of LEGACY_COMFY_PRESET_IDS) {
    const cfg = mergeStoredConfig({
      providers: { comfyui: { model: 'qwen_image_edit_2509' } },
      comfyuiParams: { workflowPreset: legacy, workflowJson: '{"old":true}', promptNodeId: '12', configVersion: 4 },
    })
    assert.equal(cfg.comfyuiParams.workflowPreset, DEFAULT_COMFY_PRESET)
    assert.equal(cfg.comfyuiParams.promptNodeId, '8')
    assert.equal(cfg.comfyuiParams.workflowJson, JSON.stringify(COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].workflow, null, 2))
    assert.equal(cfg.comfyuiParams.configVersion, 6)
    assert.equal(cfg.providers.comfyui.model, 'qwen_image_2.1')
  }
  const custom = mergeStoredConfig({ comfyuiParams: { workflowPreset: 'custom', workflowJson: '{"mine":true}', configVersion: 4 } })
  assert.equal(custom.comfyuiParams.workflowPreset, 'custom')
  assert.equal(custom.comfyuiParams.workflowJson, '{"mine":true}')
})

test('v6 migration moves the old default ComfyUI port 8000 to 8188 but keeps custom addresses', async () => {
  const { mergeStoredConfig } = await import('../src/store/studioConfig')
  const moved = mergeStoredConfig({ providers: { comfyui: { baseUrl: 'http://127.0.0.1:8000' } }, comfyuiParams: { workflowPreset: 'qwen21_multiref', configVersion: 5 } })
  assert.equal(moved.providers.comfyui.baseUrl, 'http://127.0.0.1:8188')
  const kept = mergeStoredConfig({ providers: { comfyui: { baseUrl: 'http://192.168.1.5:9000' } }, comfyuiParams: { workflowPreset: 'qwen21_multiref', configVersion: 5 } })
  assert.equal(kept.providers.comfyui.baseUrl, 'http://192.168.1.5:9000')
  const user8188 = mergeStoredConfig({ providers: { comfyui: { baseUrl: 'http://127.0.0.1:8188' } }, comfyuiParams: { workflowPreset: 'qwen21_multiref', configVersion: 5 } })
  assert.equal(user8188.providers.comfyui.baseUrl, 'http://127.0.0.1:8188')
})

test('depth preset keeps the multiref models and routes the pose slot only into the Fun ControlNet', () => {
  const multi = COMFYUI_WORKFLOW_TEMPLATES.qwen21_multiref.workflow as Record<string, { inputs: Record<string, any> }>
  const tpl = COMFYUI_WORKFLOW_TEMPLATES.qwen21_depth
  const wf = tpl.workflow as Record<string, { class_type: string; inputs: Record<string, any> }>
  for (const id of ['4', '6', '7']) assert.deepEqual(wf[id].inputs, multi[id].inputs)
  assert.equal(wf['18'].inputs.name, 'qwen_image_2.1_fun_controlnet_union_int8_convrot.safetensors')
  assert.deepEqual(wf['19'].inputs.model, ['4', 0])
  assert.deepEqual(wf['5'].inputs.model, ['19', 0])
  assert.deepEqual(wf['9'].inputs.latent_image, ['17', 0])
  assert.equal(wf['8'].inputs['images.image_3'], undefined)
  assert.ok(isPoseDepthControlWorkflow(JSON.stringify(wf), tpl.defaults.poseNodeId))
  assert.ok(!isPoseDepthControlWorkflow(JSON.stringify(multi), '3'))
})

test('depth-control prompt numbers only portrait and costume as reference images', () => {
  const recipe = {
    portrait: { id: 'p', source: 'upload', 标题: '人像', 发型名称: '', 发长: '' },
    costume: { id: 'c', source: 'upload', 服装名称: '服装', 分类: '' },
    pose: { id: 'x', source: 't8', 姿势名称: '踏台回望', 角度: '正面', 原图: 'img/poses/t8/a.png', 缩略图: '' },
    extraImages: [],
  } as any
  const text = buildRecipePrompt(recipe, 'realistic', [], { poseDepthControl: true })
  assert.match(text, /提供的 2 张参考图/)
  assert.match(text, /姿势深度图控制（踏台回望，正面）/)
  assert.doesNotMatch(text, /图3/)
  assert.match(text, /不得改变深度图的姿势/)
})

test('costume accessories get explicit wearing positions in the prompt', () => {
  assert.deepEqual(costumeAccessoryPlacements('木棉扇褶｜木棉橙横展折扇纱衫・赭黄三角围裹中裙・枣橙方跟鞋・琥珀扇贝耳饰'), ['琥珀扇贝耳饰戴在双耳耳垂上'])
  assert.deepEqual(costumeAccessoryPlacements('冰白轮迹｜冰白立领三阶斜摆短裙・镂空弧底跑鞋・亮银双环手镯'), ['亮银双环手镯戴在手腕上'])
  assert.deepEqual(costumeAccessoryPlacements('藕粉断檐｜藕粉三阶肩线无袖翻毛革上衣・灰粉露跟包头鞋・半圆绒面手提包'), ['半圆绒面手提包提在一只手中，手握提手'])
  assert.deepEqual(costumeAccessoryPlacements('祖母绿扇甲｜祖母绿珐琅扇骨抹胸・墨绿灯笼短裤・古铜T带鞋・漆面折扇'), ['漆面折扇拿在一只手中，手握扇柄，扇面展开'])
  assert.deepEqual(costumeAccessoryPlacements('黑色立领工装马甲（带大口袋）'), [])
  const recipe = {
    costume: { id: 'c', source: 't8', 服装名称: '冰钴流片｜钴蓝单肩金属网短上衣・银色穆勒鞋・新月包', 分类: '' },
    extraImages: [],
  } as any
  assert.match(buildRecipePrompt(recipe, 'realistic'), /• 配饰：新月包拿在一只手中，手握提手或包身.*真实地握住.*挎在小臂或肩上/)
})

test('four-image preset adds an optional face slot as image_4 and drops it when no face is uploaded', () => {
  const wf = COMFYUI_WORKFLOW_TEMPLATES.qwen21_multiref_4img.workflow as Record<string, { inputs: Record<string, any> }>
  assert.deepEqual(wf['8'].inputs['images.image_4'], ['15', 0])
  const base = COMFYUI_WORKFLOW_TEMPLATES.qwen21_multiref.workflow as Record<string, { inputs: Record<string, any> }>
  assert.deepEqual(wf['9'].inputs, base['9'].inputs)
  const pruned = JSON.parse(pruneOptionalImageNodes(JSON.stringify(wf), []))
  assert.equal(pruned['15'], undefined)
  assert.equal(pruned['8'].inputs['images.image_4'], undefined)
  assert.ok(JSON.parse(pruneOptionalImageNodes(JSON.stringify(wf), ['15']))['15'])
  const prompt = buildRecipePrompt({
    portrait: { id: 'p', 原图: 'a', 缩略图: 'a', 标题: '发型', 发型名称: '唐风女式·高盘髻', 发长: '古风发髻', 分区: '汉服发型', source: 'hanfu', 无脸: true, 性别: '女' } as any,
    costume: { id: 'c', 服装名称: '襦裙', 原图: 'b', 缩略图: 'b' } as any,
    pose: { id: 'x', 姿势名称: '站立', 角度: '正面' } as any,
  }, 'realistic', [{ id: 'f', name: 'face.jpg', url: 'data:', role: 'face' }])
  assert.match(prompt, /提供的 4 张参考图/)
  assert.match(prompt, /脸型、五官与肤色以图4的人脸为准/)
  assert.match(prompt, /• 人脸：图4是人脸参考/)
})

test('W4A8 preset only swaps the text encoder of the tested multiref preset', () => {
  const base = JSON.parse(JSON.stringify(COMFYUI_WORKFLOW_TEMPLATES.qwen21_multiref.workflow))
  const wf = JSON.parse(JSON.stringify(COMFYUI_WORKFLOW_TEMPLATES.qwen21_multiref_w4a8.workflow))
  assert.equal(wf['6'].inputs.clip_name, 'qwen3vl_8b_w4a8.safetensors')
  assert.equal(base['6'].inputs.clip_name, 'qwen3vl_8b_int8_convrot.safetensors')
  for (const w of [base, wf]) { delete w['6'].inputs.clip_name; delete w['6']._meta; delete w['11'].inputs.filename_prefix }
  assert.deepEqual(wf, base)
})
