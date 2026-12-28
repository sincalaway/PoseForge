# PoseForge · 灵姿图鉴

基于 [anhao/ai-pose-gallery-zh](https://github.com/anhao/ai-pose-gallery-zh) 的中文 AI 角色参考与合成工作台。包含姿势、服装、人像图库、AI 合成台与 ComfyUI 自定义节点插件。

**本站：** <https://ai-pose-gallery-zh.sincalwow-361.workers.dev/> · **本仓库：** [sincalaway/PoseForge](https://github.com/sincalaway/PoseForge)

## 品牌标识

展开侧栏使用横向 PoseForge · 灵姿图鉴完整字标；折叠侧栏与移动端顶栏使用竖版紫金人像图标，浏览器标签页使用高对比度紫金渐变人像线稿图标。以下图片均完整保留原图，不裁切。

<p align="center"><a href="src/assets/brand/poseforge-wordmark.jpg"><img src="src/assets/brand/poseforge-wordmark.jpg" width="320" alt="PoseForge · 灵姿图鉴横向完整字标"></a> <a href="src/assets/brand/poseforge-icon.jpg"><img src="src/assets/brand/poseforge-icon.jpg" width="144" alt="PoseForge 竖版紫金人像图标"></a></p>

## 与上游原仓库的完整差异

以已同步的上游提交 [`4889391`](https://github.com/anhao/ai-pose-gallery-zh/commit/488939139c69acfe078372b39d4bd0c457dc060e) 为基线，本仓库额外保留以下改动。完整行为、限制及文件索引见 [PoseForge 差异说明](docs/poseforge-differences.md)。

- **Qwen Image 2.1 多参考工作流：** 新增 `qwen21_multiref` ComfyUI API 预设，绑定人像、服装、姿势三个参考图槽位与提示词节点，并支持 Qwen 2.1 的 `<imageN>` 引用格式。这是本地 ComfyUI 工作流，须另行安装对应模型和节点，不等同于云端 Qwen 接口。
- **只保留三种生图接口：** OpenAI 兼容接口（OpenAI 官方或任何兼容 `/v1/images`、`/v1/chat/completions` 的服务，可改 Base URL 和自定义模型）、ModelScope（魔搭，异步任务，参考图转 Base64 发送）和本机 ComfyUI。原有的 Gemini、百炼 Qwen、火山 Doubao、Pollinations、PixAI 已移除，旧配置里选了这些接口的会自动切回魔搭。
- **可扩展的 provider 适配层：** 把统一生成入口与厂商协议拆分为 facade、adapter 注册表、请求上下文和公共 HTTP 工具；OpenAI 兼容协议通过兼容 adapter 保留，方便后续接入服务。
- **ComfyUI 界面重构：** 从合成台提取独立的 `ComfyWorkflowBindings` 组件，集中维护人像/服装/姿势图片节点、提示词节点和工作流校验反馈；这是维护性重构，不另算新增生图能力。
- **PoseForge 品牌与虹彩玻璃主题：** 更新侧栏品牌和仓库链接，调整浅色/深色配色、渐变背景、玻璃顶栏、统计卡、图库入口及人像卡片；补充键盘焦点和减少动态效果支持。
- **生产静态资源补全：** `pnpm build` 在 Vite 构建后自动复制图库数据、原图、缩略图和站点元文件至 `dist/`，并校验必需文件与 Cloudflare 的 25 MiB 单文件限制，避免只有前端页面、没有图库素材的发布结果。
- **生产与开发代理扩展：** 默认白名单只保留 OpenAI 与 ModelScope 的精确 HTTPS 域名，支持 GET 状态查询和 POST 提交，转发所需 ModelScope 请求头；保留请求体大小限制和可配置目标规则。
- **不再同步上游：** 自动同步上游的工作流和脚本已全部移除，本仓库独立维护。
- **项目文档与部署口径：** 补充适配器开发指南、ComfyUI Desktop CORS 说明；区分代码许可和素材授权，明确本站使用独立 Worker，不替换旧站。

### 已同步的上游更新，不是 PoseForge 独有差异

此前摘要中的 PR #32–#41 相关改进已属于上述上游基线：通知队列与显示时长、ComfyUI WebSocket/HTTP 任务跟踪与刷新恢复、参考图缩放和平移、单槽位重抽样、生成时参考图快照、过期异步读取隔离，以及新增动漫和中国历代服饰数据。这些能力继续保留，但不应与本仓库独有改动混为一谈。

**当前规模：8,428 条参考数据、17,610 张本地图片（原图与缩略图合计），另有 1,760 张远程来源参考图。** 其中新增《形与衣》汉服素材 1,306 条（289 套服装、20 件内搭、115 款发型、67 件头饰配饰、163 组姿势 × 5 角度）、2,612 张图片。 其中新增 T8 素材 712 条（101 组姿势 × 5 角度及深度图、105 张人像、102 套服装）、2,434 张图片，均已与现有图库去重。 其中新增 50 套 PoseForge 用户授权服饰及 73 张原图/73 张缩略图；其余上游图库数据与已同步基线一致。深度图与素体姿势共享 ID，不重复计算参考条目。

![画廊总览预览](docs/preview.jpg)
![AI 角色合成台预览](docs/studio-2026-11.jpg)

<details>
<summary>手机端预览</summary>

![手机端预览](docs/mobile.jpg)
</details>

**图库原站：** [姿势库（素体白模）](https://ai-pose-gallery.pages.dev/) · [姿势深度图库（Depth）](https://ai-pose-depth-gallery.pages.dev/) · [服装库](https://ai-costume-gallery.pages.dev/) · [人像库](https://ai-portrait-gallery.pages.dev/)

**原有图库作者：** ギア（@giaaibusi）　**中文版维护：** Anhao · [X @anhao_ai](https://x.com/anhao_ai)。动漫服装、历代服饰的来源快照与授权信息见 `data/charadb/source.json`、`data/gia-anime/source.json` 和 `data/shisei/`；本仓库新增的 50 套服饰由 `sincalaway` 提供，授权记录见 `data/poseforge/source.json`。

> **使用提示：** 图库含有部分 18+ 成人向素体姿势与性感穿搭参考。应用默认开启安全模式以隐藏相关分类；未成年人不得关闭安全模式或访问成人内容。请遵守当地法律、尊重肖像权与隐私权，并确认你有权使用上传的图片。
>
> **来源与授权：** 图片和原始数据来自各来源公开图库，具体授权以其声明为准。本仓库的代码许可不自动扩展到图片、缩略图和原始数据；请勿擅自再分发或用于未经授权的商业用途。新增的 PoseForge 服饰仅获准在本仓库公开展示与分发，不构成通用开放许可；原图来源 URL 未提供。

### T8 素材收录

从 [T8mars/AI-Pose-Workbench-T8](https://github.com/T8mars/AI-Pose-Workbench-T8)（提交 `c7c385a`）采集其系统原创素材：P080「踏台回望」及 P081–P180 共 101 组姿势（每组 5 个角度，含素体白模与深度图）、105 张正脸人像、102 套穿搭。导入脚本 `scripts/import_t8_assets.py` 按 ID、SHA-256 与 dHash 感知哈希逐一与现有图库比对，未发现重复，全部收录。数据位于 `data/pose-t8-zh.json`、`data/portrait-t8-zh.json`、`data/costume-t8-zh.json`，图片位于各图库的 `t8/` 子目录，来源与授权见 [`data/t8/source.json`](data/t8/source.json)。T8 未对这批图片声明开放许可，著作权归原作者，请勿商用或另行再分发。

## 项目包含什么

- **姿势库：** 中文检索与分类、按组或单张浏览、多角度切换、高清预览和下载；可在素体白模与深度图之间切换。
- **服装库：** 现实服装、CharaDB 动漫服装、GIA 动漫服装及中国历代服饰；按来源、分类和标签筛选，查看中文描述与提示词。
- **人像库：** 按分区、发长、发型、精选题集和热门榜单筛选。
- **360 全景台（`/panorama`）：** 上传 1~3 张在同一位置转动镜头拍的照片，加一句场景描述，用本机 ComfyUI 的 Qwen Image 2.1 + [pano360 全景 LoRA](https://huggingface.co/Gogodr/qwen-image-2.1-edit-pano360-lora)（`pano360_qwen21_edit_v1.safetensors`，放进 `models/loras/`）生成 2:1 等距柱状全景图（1536×768 或 2048×1024），页面内可拖动 360° 查看并下载。模型沿用合成台当前 Qwen Image 2.1 工作流里的文件；照片没拍到的部分由模型补全，左右接缝不保证完全对齐。该 LoRA 页面未声明许可证，商用前请自行确认。工作流 JSON 见 [`workflows/qwen_image_2_1_pano360.api.json`](workflows/qwen_image_2_1_pano360.api.json)。**尚未在本机实测。**
- **角色卡创作台：** 选版式（套装参考卡 3:2、白底六格 16:9、灰棚四格 3:2、经典设定表 4:3），填写角色与穿搭设定，可选 0~4 张参考图，用合成台同一份接口配置（OpenAI 兼容接口、魔搭或本机 ComfyUI）生成角色设定卡；结果保存在本机浏览器，一键送去合成台作为角色参考。
- **原创角色卡库：** 1,000 张 3:2 角色设定卡（左侧正/侧/背三视图，右侧服装拆解与色卡），单独一个栏目；按 13 个分类、画风和性别筛选，可一键加入合成台作为角色参考。
- **AI 合成台：** 将人像、服装、姿势和自定义附加参考图组合成配方；支持参考拼图、结构化提示词、图片生成记录及本地历史，姿势槽位支持素体白模/深度图切换。
- **图像生成接口：** OpenAI 兼容接口、ModelScope（魔搭）和本机 ComfyUI。服务可用性、模型权限和额度以各提供方为准；代码内提供选项不代表已对外部服务逐一实测。
- **扩展接口：** 新增 provider 的类型、配置、适配器和代理注册步骤见 [图片生成 provider 适配器开发指南](docs/image-provider-adapters.md)。
- **ComfyUI 插件：** 在画布中通过姿势、服装、人像和三合一配方节点浏览图库、输出参考图与提示词；姿势和配方节点支持深度图，可用于 ControlNet Depth 工作流。

## 数据规模

| 图库 | 参考条目 | 本地图片（原图 + 缩略图） | 远程参考图 |
| --- | ---: | ---: | ---: |
| 姿势（素体白模） | 1,439 | 2,878 | — |
| 姿势深度图（与姿势共享 ID，不重复计条） | — | 2,878 | — |
| 现实服装（含新增 PoseForge 50 套） | 1,457 | 2,960 | — |
| CharaDB 动漫服装 | 440 | — | 440 |
| GIA 动漫服装 | 1,320 | — | 1,320 |
| 中国历代服饰（57 套、227 个视角） | 57 | 454 | — |
| 人像 | 1,499 | 2,998 | — |
| T8 姿势（101 组 × 5 角度，素体白模） | 505 | 1,010 | — |
| T8 姿势深度图（与 T8 姿势共享 ID） | — | 1,010 | — |
| T8 人像 | 105 | 210 | — |
| T8 服装 | 102 | 204 | — |
| 证件照服装（goohai，512×720） | 168 | 336 | — |
| 证件照发型（goohai，512×720） | 30 | 60 | — |
| 汉服服装与内搭（形与衣，900×1600） | 309 | 618 | — |
| 汉服发型与头饰配饰（形与衣，900×1600） | 182 | 364 | — |
| 汉服姿势（形与衣，163 组 × 5 角度，无深度图） | 815 | 1,630 | — |
| 原创角色卡（1536×1024） | 1,000 | 2,000 | — |
| **合计** | **9,428** | **19,610** | **1,760** |

本地 `img/` 与 `thumbs/` 各有 9,805 张文件（含 T8 新增 1,217 张、goohai 证件照 198 张、形与衣汉服 1,306 张、原创角色卡 1,000 张）。新增的 PoseForge 集包含 73 张 900×1200 WebP 原图和对应缩略图；其中 PF-C-0007 正面图同时作为主图与视角图引用，只按一张图片计数。远程参考图依赖来源站点可用性，不属于本地镜像文件。

新增服饰集由 `sincalaway` 提供，共 50 套、24 个视角、73 张唯一 WebP 原图（另含 73 张缩略图）。30 个文件名中原有的换行符已规范化，来源及授权记录见 [`data/poseforge/source.json`](data/poseforge/source.json)；授权仅限在 PoseForge 仓库内公开展示与分发，不构成通用开放许可。

### 证件照服装与发型收录

从 [goohai/Goohaitools-comfyui](https://github.com/goohai/Goohaitools-comfyui)（提交 `2a87be1`）的 `image/ID_Photo` 收录 168 套证件照服装（女士 48、男士 40、女童 24、男童 32、老年 24）和 30 款发型（女士 27、男士 3），在服装库「证件照」按钮和人像库「证件照发型」标签下单独分类。两张「蓬松通用」文字占位卡未收录。源图只有 128×180，已用 Real-ESRGAN x4plus 放大到 512×720（脚本 `scripts/upscale_goohai.py`，属于源图的衍生图）；每条素材附带源项目的中文描述，生图时会写进提示词补充细节（已删去描述里的身材措辞）。数据位于 `data/costume-goohai-zh.json`、`data/portrait-goohai-zh.json`，图片位于 `img|thumbs/{costumes,portraits}/goohai/`，导入脚本 `scripts/import_goohai_idphoto.py`，来源记录见 [`data/goohai/source.json`](data/goohai/source.json)。源仓库采用 GPL-3.0 许可，再分发这批图片时请保留来源与许可说明。

### 汉服服装、发型、配饰与姿势收录（形与衣）

从 [ban-ge/hanfu-pose](https://github.com/ban-ge/hanfu-pose)《形与衣》汉服人物参考图库（提交 `ad30a9c`）收录 289 套服装、20 件内搭、115 款发型、67 件头饰配饰和 163 组姿势（每组正面、斜侧、侧面、俯视、仰视 5 个角度），全部单独分类：服装库「汉服」按钮（按朝代分为 汉服・秦/汉/唐/宋/元/明/清/民国 等，另有「汉服内搭」），人像库「汉服发型」「汉服配饰」两个标签，姿势库「汉服・形与衣」体系。发型和头饰图只有头发与饰物、没有人脸，选用时提示词会改为「梳此发型 / 戴此头饰，脸部自然生成」；每条服装、发型、配饰和姿势都附带源项目的中文描述，生图时写进提示词。汉服姿势没有深度图，深度模式下仍使用原图。导入时已按 SHA-256 与 dHash 和现有图库逐一比对，没有重复。

图片版权归作者 ban-ge，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权，可商用，使用和再分发时须注明作者与来源。本仓库的改动：服装与发型 PNG 转为 WebP（质量 88，尺寸不变），生成 300px 宽缩略图，重命名文件，删去描述里的影视配色参考说明；示例照片未收录。许可原文见 [`data/hanfu/LICENSE-images`](data/hanfu/LICENSE-images)，来源记录见 [`data/hanfu/source.json`](data/hanfu/source.json)，导入脚本 `scripts/import_hanfu_pose.py`。数据位于 `data/{costume,portrait,pose}-hanfu-zh.json`，图片位于 `img|thumbs/{costumes,portraits,poses}/hanfu/`。素材为 AI 辅助创作，形制与礼制细节请结合史料核对。

### 原创角色卡收录

从上游 [anhao/ai-pose-gallery-zh](https://github.com/anhao/ai-pose-gallery-zh)（MIT，提交 `b32ad4d`）引入 1,000 张原创角色卡，独立放在侧边栏「原创角色卡库」（`/characters`），不混入人像或服装库。共 13 个分类（纯欲辣妹、泳装度假、甜美少女、礼服派对、国风雅韵、都市职场、街头潮酷、甜美哥特、幻想立绘、法式复古、日韩日常、学院制服、运动休闲），写实 919 张、二次元 81 张，提供中文和英文名称。加入合成台后作为「角色卡」附加参考图，提示词会要求保持同一角色、只生成一个人，不复制设定卡的多视图排版。角色卡创作台按上游改写，只接 OpenAI 兼容接口、魔搭和本机 ComfyUI；上游 MCP 等其他代码没有同步。来源记录见 [`data/character/source.json`](data/character/source.json)。

## ComfyUI 使用方式

> 全部内置工作流的 API 格式 JSON 见 [`workflows/`](workflows/)：默认模板为已实测跑通的 Qwen Image 2.1 多图编辑（`qwen21_multiref`），另有只把编码器换成 Comfy-Org 官方 W4A8 版的轻量多图编辑（`qwen21_multiref_w4a8`，`models/text_encoders/qwen3vl_8b_w4a8.safetensors`，6.31 GB，加载少约 2.9 GB）、多一个可选人脸参考图的四图编辑（`qwen21_multiref_4img`，尚未实测）、本机 int8 + Turbo 4 步的三图合成 / 双图姿态迁移预设（`qwen21_int8_3img` / `qwen21_int8_2img`，尚未实测），以及用 T8 深度图经 Qwen Image 2.1 Fun ControlNet Union 控制姿势的 `qwen21_depth` 预设（需 `models/model_patches/qwen_image_2.1_fun_controlnet_union_int8_convrot.safetensors`，尚未实测）。原 Qwen Image Edit 2509 预设已移除。

### 在 ComfyUI 画布中使用图库节点

将整个仓库克隆到 ComfyUI 的 `custom_nodes` 目录。插件会从仓库根目录读取图片和数据，因此不要只复制 `comfyui_plugin/` 子目录。

```bash
cd /path/to/ComfyUI/custom_nodes
git clone --depth 1 https://github.com/sincalaway/PoseForge.git PoseForge
```

重启 ComfyUI 后，在画布空白处右键打开 **「AI角色三合一参考图集」** 节点分类。插件提供姿势、服装、人像和三合一配方节点，以及证件照排版节点；姿势与配方节点可切换素体白模或深度图，配方节点可组合参考图并输出图片张量与提示词。

插件文件位置：

| 路径 | 作用 |
|---|---|
| `__init__.py`（仓库根目录） | ComfyUI 节点入口，注册节点、路由和前端扩展 |
| `comfyui_plugin/nodes.py` | 四个节点：`PoseGalleryNode`（AI 姿势参考图）、`CostumeGalleryNode`（AI 服装参考图）、`PortraitGalleryNode`（AI 人像参考图）、`CharacterRecipeNode`（AI 角色三合一合成配方） |
| `comfyui_plugin/id_photo_layout.py` | `PoseForgeIdPhotoLayout`（证件照排版）：把输入图按一寸、二寸、护照等规格裁好，平铺到 5 寸、6 寸、A5、A4 或自定义相纸上，可设 DPI、间距、边距、裁切线、描边和最多张数，输出排版图、单张证件照与张数；节点在「AI角色三合一参考图集/证件照」分类下 |
| `comfyui_plugin/routes.py` | 节点读取图库数据的后端接口（含 T8 等扩展数据文件） |
| `comfyui_plugin/web/` | 画布端扩展脚本和样式 |
| `workflows/` | 合成台内置预设的 API 格式工作流 JSON |

### 从网页合成台调用本机 ComfyUI

- **本地开发与预览：** Vite 已配置 `/comfy` 同源代理，默认转发到 ComfyUI Desktop 的 `http://127.0.0.1:8000`。服务地址不同时，可设置 `COMFYUI_URL`：

  ```bash
  COMFYUI_URL=http://127.0.0.1:8188 pnpm dev
  ```

- **线上网页：** 浏览器会直接访问配置的 ComfyUI 地址。请按 ComfyUI 的部署方式开放服务，并仅将实际网页来源加入 CORS 允许列表；不要为了方便使用通配来源公开服务。

#### ComfyUI Desktop 启动参数

从本站调用 ComfyUI Desktop 时，配置以下启动参数：

```bash
--enable-manager --enable-cors-header https://ai-pose-gallery-zh.sincalwow-361.workers.dev
```

`--enable-manager` 用于开启 Manager（推荐）；`--enable-cors-header` 用于允许当前前端来源跨域访问（线上直连所需）。在 Desktop 的 **实例管理 → 当前实例 → 启动参数** 中填写，随后点击 **Restart to apply changes** 重启实例。

如果使用其他前端域名，必须替换为其准确来源；本示例不再指向旧站 `ai-pose-361.workers.dev`。

在应用「接口配置」中选择 **本地 ComfyUI**，即可检测连接、导入 API 工作流 JSON、绑定图片/提示词节点并设置参数。Qwen Image 2.1 多参考预设仍依赖本机对应模型和节点。详见 [ComfyUI 本地指南](docs/comfyui-local.md) 与 [工作流参数指南](docs/comfyui-workflow-parameters.md)。

### 修改 ComfyUI 端口

日常换端口不用改代码：在「API 接口配置 → 本地 ComfyUI」或合成台里把地址改成 `http://127.0.0.1:<端口>`（例如 `http://127.0.0.1:8188`），点「检测连接」即可，设置保存在当前浏览器。

ComfyUI 端口和跨域由**启动参数**决定，改法：

- **ComfyUI Desktop**：实例管理 → 当前实例 → **启动参数**，改完点 **Restart to apply changes** 重启。
- **便携版**：编辑 `run_nvidia_gpu.bat`（或 `run_cpu.bat`），把参数加在 `main.py` 后面。
- **源码版**：`python main.py <参数>`。

常用参数：

```bash
# 指定端口 8188，并只允许本站跨域访问（推荐）
--enable-manager --port 8188 --enable-cors-header https://ai-pose-gallery-zh.sincalwow-361.workers.dev

# 允许任意来源跨域（仅本机自用，不要暴露到公网）
--enable-manager --port 8188 --enable-cors-header *

# 局域网其他设备访问时再加
--listen 0.0.0.0
```

`--port` 改了之后，网页里的 ComfyUI 地址也要改成同一个端口。`--enable-cors-header` 只能填一个来源，换了前端域名要同步改。

需要改**默认端口**时，改这几处：

| 位置 | 作用 |
|---|---|
| `src/services/aiGenerator.ts` → `defaultComfyBaseUrl()` | 线上站点的默认 ComfyUI 地址（当前 `http://127.0.0.1:8188`） |
| `src/services/aiGenerator.ts` → `comfyCandidateUrls()` | 「检测连接」失败后自动尝试的地址列表（当前 8188、8000） |
| `vite.config.ts` → `COMFYUI_URL` | 本地 `pnpm dev` 时 `/comfy` 代理指向的地址（当前 8188）；也可用环境变量 `COMFYUI_URL=http://127.0.0.1:8188 pnpm dev` 覆盖 |
| `src/store/studioConfig.ts` → `LEGACY_COMFY_BASE_URLS` | 仅用于 v1 旧配置迁移；不要把自己常用的端口加进去，否则可能被重置 |
| `src/routes/settings.tsx`、`src/routes/studio.tsx`、`src/i18n/locales/*.ts` | 提示文案里写到的端口（改默认端口时一并更新，en 键需与中文一致） |

改完运行 `pnpm test` 和 `npx tsc -b`，推送 main 后自动部署。

## 本地开发

需要 **Node.js `^20.19.0` 或 `>=22.12.0`**（Vite 8 要求）和 pnpm。仓库包含大量图片素材，克隆和构建会占用较多磁盘空间。

```bash
pnpm install --frozen-lockfile
pnpm dev                 # 本地开发服务器：http://localhost:5173
pnpm build               # TypeScript 检查、生产构建并复制完整静态素材
pnpm lint                # Oxlint 代码检查
pnpm preview             # 本地预览已构建的网站
```

本地数据维护脚本使用 Python 3：

```bash
python3 scripts/download.py
DATASET=depth python3 scripts/download.py
python3 scripts/apply_translation.py
python3 scripts/verify.py
```

## 部署

### 当前独立 Cloudflare Worker

本站的 Worker 名称为 **`ai-pose-gallery-zh`**，发布地址为 <https://ai-pose-gallery-zh.sincalwow-361.workers.dev/>。`worker.ts` 提供 API/静态资源入口，`wrangler.jsonc` 指向 `dist/`。这是独立部署目标，不替换旧站 `https://ai-pose-361.workers.dev/`。

```bash
pnpm install --frozen-lockfile
pnpm build
npx wrangler deploy
```

### GitHub 更新后自动部署

在上述 **现有 Worker** 的 **Settings → Builds → Git repository → Connect** 中，授权并选择 `sincalaway/PoseForge`，使用以下设置：

| 设置 | 值 |
| --- | --- |
| 生产分支 | `main` |
| 根目录 | 仓库根目录 `/` |
| 构建命令 | `pnpm build` |
| 部署命令 | `npx wrangler deploy` |
| 构建开关 | 启用生产构建 |

Cloudflare 安装依赖后，构建命令会带上图库素材。**只有完成仓库授权和 Worker 的 Git 连接后，`main` 的提交才会触发自动部署；仅推送源码并不等于页面已更新。** 如仓库未出现在选择列表，需先在 GitHub 的 Cloudflare 应用授权中加入该仓库。部署状态以 Cloudflare 的构建与部署结果为准，不在仓库中保存登录凭据或 API Key。

### 其他部署方式

`bash scripts/build.sh` 同样可准备完整 `dist/`。若另建 Cloudflare Pages 项目，将其构建命令设为 `bash scripts/build.sh`、输出目录设为 `dist`；`functions/api/proxy.ts` 提供 Pages Functions 的 `/api/proxy` 代理入口。不要为了接入 Git 而误建替代当前 Worker 的同名站点。

## 致谢与来源

PoseForge 基于 [anhao/ai-pose-gallery-zh](https://github.com/anhao/ai-pose-gallery-zh)（MIT 协议，Copyright (c) 2026 Anhao）二次开发，原版权声明保留在 [LICENSE](LICENSE) 中。为保持仓库简洁，本仓库提交历史已整理为单一初始提交；上游的完整开发历史请查看原仓库。感谢上游作者及贡献者：anhao（Alone88）、H-Bole、jasoncai0、Angel-Gril、sanaung199635-jpg 等。

T8 素材来自 [T8mars/AI-Pose-Workbench-T8](https://github.com/T8mars/AI-Pose-Workbench-T8)，详见上文「T8 素材收录」。证件照服装与发型来自 [goohai/Goohaitools-comfyui](https://github.com/goohai/Goohaitools-comfyui)（GPL-3.0），详见上文「证件照服装与发型收录」。原创角色卡来自上游 anhao/ai-pose-gallery-zh，详见上文「原创角色卡收录」。汉服服装、内搭、发型、头饰配饰与姿势来自 ban-ge 的 [《形与衣》汉服人物参考图库](https://github.com/ban-ge/hanfu-pose)（图片 CC BY 4.0），详见上文「汉服服装、发型、配饰与姿势收录（形与衣）」。

本仓库已不再自动同步上游，相关工作流与脚本均已移除。

## 主要目录

```text
.
├── comfyui_plugin/       # ComfyUI 节点、路由和画布端扩展
├── data/                 # 图库原始/中文数据及来源记录
├── docs/                 # 差异说明、ComfyUI 与 provider 指南、预览图
├── functions/api/        # Cloudflare Pages Functions API 代理
├── img/                  # 原图（含 depth/ 与历代服饰视角）
├── thumbs/               # 对应缩略图
├── scripts/              # 数据、图片、构建与受控同步脚本
├── skills/               # 面向 Agent 的图库检索技能
├── src/                  # 前端、provider 适配层与工作流预设
├── worker.ts             # Cloudflare Workers 入口
├── wrangler.jsonc        # 独立 Worker 配置
└── README.md
```

**主要技术栈：** React 19、TypeScript 7、Vite 8、TanStack Router/Query、Tailwind CSS 4、Radix UI。ComfyUI 插件使用 Python 与 ComfyUI 自带运行环境。

## Agent 技能

`skills/` 包含姿势、服装和人像图库检索技能，图片索引使用相对路径引用仓库素材；安装时请保留仓库目录结构。具体说明见各自的 `SKILL.md`。

## 许可与责任

代码许可见 [LICENSE](LICENSE)。图库图片、缩略图及数据的权利和授权条件以各原站点声明为准，不因代码许可而改变。使用者需自行确认素材、生成结果及相关操作符合适用法律，并对上传内容和生成内容负责。
