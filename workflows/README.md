# ComfyUI 工作流（API 格式）

与「AI 角色合成台 → 本地 ComfyUI → 工作流模板」下拉中的内置预设一一对应，可直接在 ComfyUI 中导入（Workflow → Open / 拖入），或在合成台里「导入 .json」。

| 文件 | 预设 id | 下拉名称 | 人像节点 | 服装节点 | 姿势节点 | 提示词节点 | 主要模型 / LoRA |
|---|---|---|---|---|---|---|---|
| `qwen_image_2_1_multiref.api.json` | `qwen21_multiref` | Qwen Image 2.1 多图编辑（人像+服装+姿势）· **默认，已实测跑通** | #1 | #2 | #3 | #8 | qwen_image_2.1_int8_convrot、qwen3vl_8b_int8_convrot、qwen_image_2.1_vae_bf16（无 LoRA，25 步） |
| `qwen_image_2_1_multiref_w4a8.api.json` | `qwen21_multiref_w4a8` | Qwen Image 2.1 多图编辑（人像+服装+姿势）· W4A8 编码器 · 省约 2.9 GB（可选） | #1 | #2 | #3 | #8 | 与默认多图编辑完全相同，只把 CLIPLoader #6 换成 `qwen3vl_8b_w4a8.safetensors`（6.31 GB，int8 版 9.35 GB） |
| `qwen_image_2_1_multiref_4img.api.json` | `qwen21_multiref_4img` | Qwen Image 2.1 四图编辑（人像/发型+服装+姿势+人脸） | #1 | #2 | #3 | #8 | 与默认多图编辑完全相同；另有 #15 图4 人脸参考（可选，接 `images.image_4`），尚未实测 |
| `qwen_image_2_1_int8_3img.api.json` | `qwen21_int8_3img` | Qwen Image 2.1 三图合成（人像+服装+姿势）· 本机 int8 · Turbo 4步 | #1 | #2 | #3 | #9 | 同上 + VNCCS PoseStudioV3 LoRA（#5）+ viggle Turbo 4step r64 LoRA（#13），4 步 / cfg 1 |
| `qwen_image_2_1_int8_2img.api.json` | `qwen21_int8_2img` | Qwen Image 2.1 双图姿态迁移（人像+姿势）· 本机 int8 · Turbo 4步 | #1 | — | #2 | #9 | 同上 |
| `qwen_image_2_1_depth_controlnet.api.json` | `qwen21_depth` | Qwen Image 2.1 深度图控制姿势（人像+服装+T8 深度图）· Fun ControlNet | #1 | #2 | #3（深度图） | #8 | 与默认多图编辑相同的三个模型 + Fun ControlNet Union int8（#18），强度 0.8，25 步 |
| `qwen_image_2_1_pano360.api.json` | —（「360 全景台」页面专用） | Qwen Image 2.1 360 全景 | — | — | — | #8 | 与默认多图编辑相同的三个模型 + [pano360 LoRA](https://huggingface.co/Gogodr/qwen-image-2.1-edit-pano360-lora)（#15，`pano360_qwen21_edit_v1.safetensors`，强度 1.0）；照片 #1 接 `images.image_1`（可再加 image_2、image_3），`resolution` 1088，空潜空间 1536×768，25 步 / cfg 1 / euler simple。尚未实测 |

模型文件（均直接放在对应目录根下，无子文件夹）：

| 用途 | 文件 | 目录 |
|---|---|---|
| 扩散模型 | `qwen_image_2.1_int8_convrot.safetensors` | `models/diffusion_models` |
| 文本/视觉编码器 | `qwen3vl_8b_int8_convrot.safetensors`（CLIPLoader，type `qwen_image`） | `models/text_encoders` |
| 文本/视觉编码器 W4A8（仅 `qwen21_multiref_w4a8`，可选） | `qwen3vl_8b_w4a8.safetensors`（6.31 GB，[Comfy-Org/Qwen-Image-2.1](https://huggingface.co/Comfy-Org/Qwen-Image-2.1/blob/main/text_encoders/qwen3vl_8b_w4a8.safetensors)） | `models/text_encoders` |
| VAE | `qwen_image_2.1_vae_bf16.safetensors` | `models/vae` |
| 姿态 LoRA（仅 int8 三图/双图） | `VNCCS_QI2_PoseStudioV3.safetensors` | `models/loras/`（根目录） |
| 深度 ControlNet（仅 `qwen21_depth`） | `qwen_image_2.1_fun_controlnet_union_int8_convrot.safetensors`（3.78 GB，[Comfy-Org/Qwen-Image-2.1](https://huggingface.co/Comfy-Org/Qwen-Image-2.1/blob/main/model_patches/qwen_image_2.1_fun_controlnet_union_int8_convrot.safetensors)，也可从 ModelScope 同名仓库下载） | `models/model_patches` |
| 360 全景 LoRA（仅全景） | `pano360_qwen21_edit_v1.safetensors`（[Gogodr/qwen-image-2.1-edit-pano360-lora](https://huggingface.co/Gogodr/qwen-image-2.1-edit-pano360-lora)，页面未声明许可证） | `models/loras/`（根目录） |
| 加速 LoRA（仅 int8 三图/双图） | `Qwen-Image-2.1-viggle-turbo-4step-lora-r64.safetensors` | `models/loras/Qwen/` |

int8 三图 / 双图预设的模型链：`UNETLoader(#4) → LoraLoaderModelOnly PoseStudioV3(#5, 1.0) → LoraLoaderModelOnly Turbo 4step r64(#13, 1.0) → QwenImage21Cache(#6) → KSampler(#10, 4 步, cfg 1.0, euler / simple)`。

深度图预设的模型链：`UNETLoader(#4) → QwenImageDiffsynthControlnet(#19, 深度图, 强度 0.8) → QwenImage21Cache(#5) → KSampler(#9, 25 步, cfg 1)`；深度图 `LoadImage(#3) → ImageScaleToTotalPixels(#15, 约 1MP, 32 对齐) → GetImageSize(#16) → EmptyLatentImage(#17)`，画布比例跟随深度图。

说明：
- **深度图预设（`qwen21_depth`）** 需要 ComfyUI v0.38.0 或更新（核心节点 `ModelPatchLoader`、`QwenImageDiffsynthControlnet`，无需装插件）。合成台会自动把所选图库姿势换成它的深度图上传（T8 姿势用 `img/depth/poses/t8/`），深度图不计入提示词里的「图N」编号，人像、服装仍是 `<image1>`、`<image2>`。上传的姿势照片没有深度图，此预设会提示改用多图编辑预设。姿势不够贴合可调高 #19 的 `strength`（最高约 1.0），手部扭曲可调低到 0.6～0.7。**尚未实测。**
- **VNCCS PoseStudioV3 LoRA 需自行下载**，放到 `models/loras/` 根目录并命名为 `VNCCS_QI2_PoseStudioV3.safetensors`；若文件名或位置不同，请修改节点 #5 的 `lora_name`。
- Turbo LoRA 的 `lora_name` 为 `Qwen\Qwen-Image-2.1-viggle-turbo-4step-lora-r64.safetensors`（Windows 路径分隔符；JSON 中写作 `Qwen\\...`）。Linux / macOS 上的 ComfyUI 请改为 `Qwen/...`。
- 想要更高质量可改用 6 步版 Turbo LoRA：把节点 #13 的 `lora_name` 换成 `Qwen\Qwen-Image-2.1-viggle-turbo-v0.2.1-6step-lora-r128.safetensors` 或 `Qwen\Qwen-Image-2.1-viggle-turbo-v0.2.1-6step-lora-r256.safetensors`，并把节点 #10 的 `steps` 改为 6。
- `qwen21_int8_3img` / `qwen21_int8_2img` **尚未实测**（PoseStudio LoRA 与 Turbo LoRA 叠加、配合 `QwenImage21Cache` 的效果未验证）；如出现问题可先把节点 #5 的 `strength_model` 调低，或改用默认的多图编辑预设。
- **W4A8 预设（`qwen21_multiref_w4a8`）** 与默认 `qwen21_multiref` 节点、参数完全相同，只换编码器：把 `qwen3vl_8b_w4a8.safetensors` 放进 `models/text_encoders` 后在下拉里选它即可，加载少约 2.9 GB，适合显存/内存紧张的机器。默认预设不变。
- **四图预设（`qwen21_multiref_4img`）** 与默认 `qwen21_multiref` 用同一套模型与参数，只多一个可选的图4 人脸参考：在合成台「工作流高级参数」里上传一张清晰正脸照，人物的脸按它生成，发型/头饰仍按图1（适合汉服发型、头饰这类没有人脸的素材）。不上传时提交前自动去掉 #15，等同三图。参考图越多，显存占用和耗时略增。**尚未实测。**
- 原 Qwen Image Edit 2509 三图/双图预设（`qwen2509_3img` / `qwen2509_2img`）已移除；浏览器里保存的旧预设（含旧 id `qwen21_3img` / `qwen21_2img`）会自动切回默认的 `qwen21_multiref`。
- LoadImage 节点里的图片名只是占位，合成台运行时会自动上传并替换为当前选中的参考图。
- 源码中的模板定义见 `src/services/aiGenerator.ts`（`COMFYUI_WORKFLOW_TEMPLATES`），本目录的 int8 文件由模板导出，`tests/comfy-presets.test.ts` 会校验两者一致。
