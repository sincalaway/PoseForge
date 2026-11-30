# ComfyUI 工作流（API 格式）

与「AI 角色合成台 → 本地 ComfyUI → 工作流模板」下拉中的内置预设一一对应，可直接在 ComfyUI 中导入（Workflow → Open / 拖入），或在合成台里「导入 .json」。

| 文件 | 预设 id | 下拉名称 | 人像节点 | 服装节点 | 姿势节点 | 提示词节点 | 主要模型 / LoRA |
|---|---|---|---|---|---|---|---|
| `qwen_image_2_1_multiref.api.json` | `qwen21_multiref` | Qwen Image 2.1 多图编辑（人像+服装+姿势）· **默认，已实测跑通** | #1 | #2 | #3 | #8 | qwen_image_2.1_int8_convrot、qwen3vl_8b_int8_convrot、qwen_image_2.1_vae_bf16（无 LoRA，25 步） |
| `qwen_image_2_1_int8_3img.api.json` | `qwen21_int8_3img` | Qwen Image 2.1 三图合成（人像+服装+姿势）· 本机 int8 · Turbo 4步 | #1 | #2 | #3 | #9 | 同上 + VNCCS PoseStudioV3 LoRA（#5）+ viggle Turbo 4step r64 LoRA（#13），4 步 / cfg 1 |
| `qwen_image_2_1_int8_2img.api.json` | `qwen21_int8_2img` | Qwen Image 2.1 双图姿态迁移（人像+姿势）· 本机 int8 · Turbo 4步 | #1 | — | #2 | #9 | 同上 |

模型文件（均直接放在对应目录根下，无子文件夹）：

| 用途 | 文件 | 目录 |
|---|---|---|
| 扩散模型 | `qwen_image_2.1_int8_convrot.safetensors` | `models/diffusion_models` |
| 文本/视觉编码器 | `qwen3vl_8b_int8_convrot.safetensors`（CLIPLoader，type `qwen_image`） | `models/text_encoders` |
| VAE | `qwen_image_2.1_vae_bf16.safetensors` | `models/vae` |
| 姿态 LoRA（仅 int8 三图/双图） | `VNCCS_QI2_PoseStudioV3.safetensors` | `models/loras/`（根目录） |
| 加速 LoRA（仅 int8 三图/双图） | `Qwen-Image-2.1-viggle-turbo-4step-lora-r64.safetensors` | `models/loras/Qwen/` |

int8 三图 / 双图预设的模型链：`UNETLoader(#4) → LoraLoaderModelOnly PoseStudioV3(#5, 1.0) → LoraLoaderModelOnly Turbo 4step r64(#13, 1.0) → QwenImage21Cache(#6) → KSampler(#10, 4 步, cfg 1.0, euler / simple)`。

说明：
- **VNCCS PoseStudioV3 LoRA 需自行下载**，放到 `models/loras/` 根目录并命名为 `VNCCS_QI2_PoseStudioV3.safetensors`；若文件名或位置不同，请修改节点 #5 的 `lora_name`。
- Turbo LoRA 的 `lora_name` 为 `Qwen\Qwen-Image-2.1-viggle-turbo-4step-lora-r64.safetensors`（Windows 路径分隔符；JSON 中写作 `Qwen\\...`）。Linux / macOS 上的 ComfyUI 请改为 `Qwen/...`。
- 想要更高质量可改用 6 步版 Turbo LoRA：把节点 #13 的 `lora_name` 换成 `Qwen\Qwen-Image-2.1-viggle-turbo-v0.2.1-6step-lora-r128.safetensors` 或 `Qwen\Qwen-Image-2.1-viggle-turbo-v0.2.1-6step-lora-r256.safetensors`，并把节点 #10 的 `steps` 改为 6。
- `qwen21_int8_3img` / `qwen21_int8_2img` **尚未实测**（PoseStudio LoRA 与 Turbo LoRA 叠加、配合 `QwenImage21Cache` 的效果未验证）；如出现问题可先把节点 #5 的 `strength_model` 调低，或改用默认的多图编辑预设。
- 原 Qwen Image Edit 2509 三图/双图预设（`qwen2509_3img` / `qwen2509_2img`）已移除；浏览器里保存的旧预设（含旧 id `qwen21_3img` / `qwen21_2img`）会自动切回默认的 `qwen21_multiref`。
- LoadImage 节点里的图片名只是占位，合成台运行时会自动上传并替换为当前选中的参考图。
- 源码中的模板定义见 `src/services/aiGenerator.ts`（`COMFYUI_WORKFLOW_TEMPLATES`），本目录的 int8 文件由模板导出，`tests/comfy-presets.test.ts` 会校验两者一致。
