# 本地 ComfyUI 三图合成（Qwen Image 2.1）

人像（图1：脸与身份）+ 服装（图2：款式、材质、颜色）+ 姿势（图3：动作与构图）→ 一张合成人物图。

## 内置预设

| 预设 | 说明 |
| --- | --- |
| `qwen21_multiref`（默认） | Qwen Image 2.1 多图编辑，已实测跑通；`src/workflows/qwen_image_2_1_multiref.api.json` |
| `qwen21_int8_3img` | 三图合成，叠加 VNCCS PoseStudioV3 姿态 LoRA + viggle Turbo 4 步 LoRA（尚未实测） |
| `qwen21_int8_2img` | 双图姿态迁移（人像+姿势），模型链同上（尚未实测） |
| `qwen21_depth` | 深度图控制姿势：人像+服装作参考，所选姿势的深度图（T8 等）经 Fun ControlNet Union int8 控制姿态（需 ComfyUI ≥ v0.38，尚未实测） |

## 所需模型

| 用途 | 文件 | 目录 |
| --- | --- | --- |
| 扩散模型 | `qwen_image_2.1_int8_convrot.safetensors` | `models/diffusion_models` |
| 文本/视觉编码器 | `qwen3vl_8b_int8_convrot.safetensors` | `models/text_encoders` |
| VAE | `qwen_image_2.1_vae_bf16.safetensors` | `models/vae` |
| 姿态 LoRA（仅 int8 三图/双图） | `VNCCS_QI2_PoseStudioV3.safetensors` | `models/loras/` |
| 4 步加速 LoRA（仅 int8 三图/双图） | `Qwen-Image-2.1-viggle-turbo-4step-lora-r64.safetensors` | `models/loras/Qwen/` |

工作流还需要提供 `TextEncodeQwenImage21`、`QwenImage21Cache` 等 Qwen Image 2.1 节点的 ComfyUI 版本 / 节点包。
各预设的文件、节点编号与 LoRA 替换方法见 [`workflows/README.md`](../workflows/README.md)。合成台在提交前会检测并列出缺失的模型文件。

- cfg=1 时反向提示词不生效，「不要文字/水印」等要求写在正向提示词里。

## 本地运行

```bash
corepack pnpm install
corepack pnpm dev
```

打开 http://localhost:5173/studio，接口协议选「本地 ComfyUI」。
本地运行时 ComfyUI 地址填 `/comfy`（默认值）：Vite 把 `/comfy/*` 同源代理到 `http://127.0.0.1:8000`，
因此不需要修改 ComfyUI 的 `--enable-cors-header`。ComfyUI 在其他端口时：

```bash
COMFYUI_URL=http://127.0.0.1:8188 corepack pnpm dev
```

直连（不经代理）时，ComfyUI 启动参数需要 `--enable-cors-header "<网页的来源>"`，该参数只能填一个来源。

## 已知限制

- 个别随机种子会在角落生成无意义的“标志”文字，换一个种子重新生成即可。
- 服装名称与图片不一致时（如名称写“牛仔”但图中是粉色），以图片为准，但不能保证每次都正确。
