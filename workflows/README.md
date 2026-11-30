# ComfyUI 工作流（API 格式）

与「AI 角色合成台 → 本地 ComfyUI → 工作流模板」下拉中的内置预设一一对应，可直接在 ComfyUI 中导入（Workflow → Open / 拖入），或在合成台里「导入 .json」。

| 文件 | 预设 | 人像节点 | 服装节点 | 姿势节点 | 提示词节点 | 主要模型 |
|---|---|---|---|---|---|---|
| `qwen_image_2_1_multiref.api.json` | Qwen Image 2.1 多图编辑（人像+服装+姿势）· **默认，已实测跑通** | #1 | #2 | #3 | #8 | qwen_image_2.1_int8_convrot、qwen3vl_8b_int8_convrot、qwen_image_2.1_vae_bf16 |
| `qwen_image_edit_2509_3img.api.json` | Qwen Image Edit 2509 三图合成（人像+服装+姿势） | #1 | #2 | #3 | #12 | qwen_image_edit_2509_fp8_e4m3fn + Lightning-4steps LoRA、qwen_2.5_vl_7b_fp8_scaled、qwen_image_vae |
| `qwen_image_edit_2509_2img.api.json` | Qwen Image Edit 2509 双图姿态迁移（人物+姿势） | #1 | — | #3 | #12 | 同上 |
| `qwen_image_2_1_3img.api.json` | Qwen-Image 2.1 三图合成 | #1 | #2 | #3 | #9 | qwen_image_2.1_bf16 + VNCCS PoseStudioV2 LoRA、qwen3vl_8b_bf16、qwen_image_2.1_vae_bf16 |
| `qwen_image_2_1_2img.api.json` | Qwen-Image 2.1 双图姿态迁移 | #1 | — | #2 | #9 | 同上 |

说明：
- 除 `qwen_image_2_1_multiref` 外，其余四个由合成台内置模板导出，尚未在本仓库环境实测；模型文件名/子目录请按你本机 `models/` 实际路径调整。
- LoadImage 节点里的图片名只是占位，合成台运行时会自动上传并替换为当前选中的参考图。
- 源码中的模板定义见 `src/services/aiGenerator.ts`（`COMFYUI_WORKFLOW_TEMPLATES`）。
