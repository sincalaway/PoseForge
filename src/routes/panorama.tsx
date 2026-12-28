import { createFileRoute, Link } from '@tanstack/react-router'
import {
  CircleAlertIcon,
  DownloadIcon,
  GlobeIcon,
  ImageIcon,
  ImagePlusIcon,
  LoaderCircleIcon,
  ServerIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from 'react'
import { Field, Section } from '@/components/common/FormSection'
import { PageHeader } from '@/components/common/PageHeader'
import { PanoramaViewer } from '@/components/common/PanoramaViewer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { t } from '@/i18n'
import { idbRead, idbWrite } from '@/lib/idbStorage'
import { toast } from '@/lib/notifications'
import { durableImage } from '@/lib/persistentImages'
import { fileToDataUrl, generatePanoramaImage, PANO360_DEFAULT_LORA } from '@/services/aiGenerator'
import { useStudio } from '@/store/studioStore'

export const Route = createFileRoute('/panorama')({
  staticData: { title: '360 全景台' },
  component: PanoramaPage,
})

const HISTORY_KEY = 'pose_atlas_panoramas_v1'
const LORA_KEY = 'pose_atlas_pano_lora_v1'
const LORA_URL = 'https://huggingface.co/Gogodr/qwen-image-2.1-edit-pano360-lora'
const nowMs = () => Date.now()

type PanoSize = '1536x768' | '2048x1024'

interface ViewItem {
  id: string
  name: string
  url: string
}

interface SavedPanorama {
  id: string
  createdAt: number
  imageUrl: string
  scene: string
  size: PanoSize
}

const SCENE_EXAMPLES = [
  'A quiet old town street at dusk with stone paving, warm shop lights and soft low-contrast evening light.',
  'A small empty house interior with warm morning light through door and windows, tiled floor and soft mid-contrast shadows.',
  'A grassy hilltop at dawn overlooking a lake among distant mountains, soft warm low-contrast sunrise light under a clear sky.',
]

function PanoramaPage() {
  const { apiConfig } = useStudio()
  const [views, setViews] = useState<ViewItem[]>([])
  const [scene, setScene] = useState('')
  const [size, setSize] = useState<PanoSize>('1536x768')
  const [loraName, setLoraName] = useState(() =>
    typeof window === 'undefined' ? PANO360_DEFAULT_LORA : window.localStorage.getItem(LORA_KEY) || PANO360_DEFAULT_LORA,
  )
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [current, setCurrent] = useState<SavedPanorama | null>(null)
  const [saved, setSaved] = useState<SavedPanorama[]>([])
  const [flat, setFlat] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const comfyUrl = apiConfig.providers.comfyui.baseUrl.trim()

  useEffect(() => {
    let active = true
    void idbRead<SavedPanorama[]>(HISTORY_KEY).then((list) => {
      if (active && Array.isArray(list)) {
        setSaved(list)
        if (list[0]) setCurrent(list[0])
      }
    })
    return () => {
      active = false
    }
  }, [])

  const persist = (next: SavedPanorama[]) => {
    setSaved(next)
    void idbWrite(HISTORY_KEY, next)
  }

  const updateLora = (value: string) => {
    setLoraName(value)
    window.localStorage.setItem(LORA_KEY, value)
  }

  const processFiles = async (files: File[]) => {
    const imgFiles = files.filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, 3 - views.length))
    if (!imgFiles.length) return
    try {
      const added: ViewItem[] = []
      for (const file of imgFiles) {
        added.push({
          id: `${file.name}-${file.size}-${file.lastModified}-${added.length}`,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 18) || t('照片'),
          url: await fileToDataUrl(file),
        })
      }
      setViews((prev) => [...prev, ...added].slice(0, 3))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('图片读取失败'))
    }
  }

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      const files = Array.from(e.clipboardData?.items || [])
        .filter((it) => it.type.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter(Boolean) as File[]
      if (files.length) {
        e.preventDefault()
        void processFiles(files)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    await processFiles(Array.from(e.target.files || []))
    e.target.value = ''
  }

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    await processFiles(Array.from(e.dataTransfer.files || []))
  }

  const handleGenerate = async () => {
    setIsGenerating(true)
    setError('')
    try {
      const res = await generatePanoramaImage({
        views: views.map((v) => v.url),
        scene,
        size,
        loraName,
        config: apiConfig,
        onProgress: (p) => setProgress(p.message),
      })
      const imageUrl = await durableImage(res.imageUrl).catch(() => res.imageUrl)
      const createdAt = nowMs()
      const record: SavedPanorama = { id: `pano_${createdAt}`, createdAt, imageUrl, scene: scene.trim(), size }
      setCurrent(record)
      setFlat(false)
      persist([record, ...saved].slice(0, 20))
      toast.success(t('全景图已生成并保存在本机浏览器'))
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('生成失败')
      setError(msg)
      toast.error(msg)
    } finally {
      setIsGenerating(false)
      setProgress('')
    }
  }

  const removeSaved = (id: string) => {
    const next = saved.filter((s) => s.id !== id)
    persist(next)
    if (current?.id === id) setCurrent(next[0] ?? null)
  }

  return (
    <>
      <PageHeader
        title={t('360 全景台')}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/settings">
              <ServerIcon className="size-3.5" />
              {comfyUrl ? t('ComfyUI：{url}', { url: comfyUrl }) : t('设置 ComfyUI 地址')}
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        <div
          className="flex min-w-0 flex-col gap-4 lg:col-span-7"
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <Section title={t('1. 照片（1~3 张）')} className="@lg/section:grid-cols-1">
            <div className="space-y-3">
              {views.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {views.map((v, i) => (
                    <div key={v.id} className="group relative overflow-hidden rounded-xl border bg-background">
                      <img src={v.url} alt={v.name} className="aspect-[4/3] w-full object-cover" />
                      <span className="absolute top-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">
                        {i === 0 ? t('图1 · 居中') : t('图{n}', { n: i + 1 })}
                      </span>
                      <button
                        type="button"
                        aria-label={t('移除照片')}
                        onClick={() => setViews((prev) => prev.filter((x) => x.id !== v.id))}
                        className="absolute top-1.5 right-1.5 rounded-full bg-black/60 p-1 text-white opacity-80 hover:opacity-100"
                      >
                        <XIcon className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed px-3 py-3 text-xs transition ${
                  isDragging
                    ? 'border-primary bg-primary/8 text-primary'
                    : 'border-border bg-background/60 text-muted-foreground hover:border-primary/50 hover:text-foreground'
                }`}
              >
                <p>
                  {t('在同一位置转动镜头拍 1~3 张普通照片，第 1 张会放在全景正中，其余按内容自动摆放；照片没拍到的部分由模型补全。可点击、拖入或 Ctrl+V / ⌘V 粘贴。')}
                </p>
                <div>
                  <Button type="button" variant="outline" size="sm" disabled={views.length >= 3}>
                    <ImagePlusIcon className="size-3.5" />
                    {t('上传照片')}
                  </Button>
                </div>
              </div>
              <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileChange} />
            </div>
          </Section>

          <Section title={t('2. 场景描述与输出')} className="@lg/section:grid-cols-1">
            <Field label={t('场景描述（建议英文，一句话写地点、主要景物和光线）')}>
              <Textarea
                value={scene}
                onChange={(e) => setScene(e.target.value)}
                rows={3}
                placeholder={SCENE_EXAMPLES[0]}
                className="bg-background text-xs"
              />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {SCENE_EXAMPLES.map((example, i) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setScene(example)}
                  className="rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                >
                  {[t('古镇街道黄昏'), t('清晨室内'), t('湖边山顶日出')][i]}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t('输出尺寸（2:1）')}>
                <Select value={size} onValueChange={(v) => setSize(v as PanoSize)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1536x768">{t('1536×768（训练尺寸，较快）')}</SelectItem>
                    <SelectItem value="2048x1024">{t('2048×1024（更清晰）')}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t('LoRA 文件名（放在 models/loras）')}>
                <Input value={loraName} onChange={(e) => updateLora(e.target.value)} className="bg-background font-mono text-xs" />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('需要本机 ComfyUI，并下载 pano360 LoRA：')}{' '}
              <a href={LORA_URL} target="_blank" rel="noreferrer" className="text-primary underline-offset-2 hover:underline">
                Gogodr/qwen-image-2.1-edit-pano360-lora
              </a>
              {t('。模型沿用合成台当前 Qwen Image 2.1 工作流里的文件；左右接缝不保证完全对齐。')}
            </p>
            <Button className="h-11 w-full font-semibold" disabled={isGenerating || !views.length || !scene.trim()} onClick={() => void handleGenerate()}>
              {isGenerating ? <LoaderCircleIcon className="size-4 animate-spin" /> : <GlobeIcon className="size-4" />}
              {isGenerating ? t('正在生成全景图…') : t('生成 360 全景图')}
            </Button>
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <Section
            title={t('全景预览')}
            className="@lg/section:grid-cols-1"
            actions={
              current && !isGenerating ? (
                <div className="flex gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => setFlat((f) => !f)}>
                    {flat ? <GlobeIcon className="size-3.5" /> : <ImageIcon className="size-3.5" />}
                    {flat ? t('360 视角') : t('平面图')}
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <a href={current.imageUrl} download={`poseforge-pano360-${current.createdAt}.png`}>
                      <DownloadIcon className="size-3.5" />
                      {t('下载')}
                    </a>
                  </Button>
                </div>
              ) : undefined
            }
          >
            <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden rounded-2xl bg-background sm:min-h-[340px]">
              {isGenerating ? (
                <div className="flex flex-col items-center gap-3 p-4 text-center">
                  <LoaderCircleIcon className="size-6 animate-spin text-primary" />
                  <p className="text-xs text-muted-foreground">{progress || t('本机 ComfyUI 通常需要几十秒到几分钟')}</p>
                </div>
              ) : error ? (
                <div className="flex max-w-sm flex-col items-center gap-2 p-4 text-center">
                  <CircleAlertIcon className="size-7 text-destructive" />
                  <div className="text-sm font-semibold text-destructive">{t('生成失败')}</div>
                  <p className="text-xs break-all text-muted-foreground">{error}</p>
                </div>
              ) : current ? (
                flat ? (
                  <img src={current.imageUrl} alt={current.scene} className="w-full rounded-xl" />
                ) : (
                  <PanoramaViewer src={current.imageUrl} className="h-[340px] w-full rounded-xl" />
                )
              ) : (
                <div className="flex max-w-xs flex-col items-center gap-2 p-4 text-center text-xs text-muted-foreground">
                  <GlobeIcon className="size-7 opacity-35" />
                  {t('上传照片并填写场景描述后生成；结果可拖动 360° 查看，也能下载 2:1 平面图用作 VR 照片或天空盒。')}
                </div>
              )}
            </div>
            {current && !isGenerating && !flat && <p className="text-xs text-muted-foreground">{t('拖动转向，滚轮缩放')}</p>}
          </Section>

          <Section title={t('我的全景图 ({n})', { n: saved.length })} className="@lg/section:grid-cols-1">
            {saved.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t('生成的全景图会保存在本机浏览器，最多 20 张。')}</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {saved.map((item) => (
                  <div
                    key={item.id}
                    className={`group relative overflow-hidden rounded-xl border ${current?.id === item.id ? 'ring-2 ring-primary' : ''}`}
                  >
                    <button type="button" className="block w-full" onClick={() => setCurrent(item)}>
                      <img src={item.imageUrl} alt={item.scene} className="aspect-[2/1] w-full object-cover" />
                    </button>
                    <button
                      type="button"
                      aria-label={t('删除全景图')}
                      onClick={() => removeSaved(item.id)}
                      className="absolute top-1.5 right-1.5 rounded-full bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100"
                    >
                      <Trash2Icon className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      </div>
    </>
  )
}
