import { useEffect, useRef, useState } from 'react'
import { t } from '@/i18n'

const VERT = `attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0.0, 1.0); }`
const FRAG = `precision highp float;
varying vec2 v;
uniform sampler2D tex;
uniform float yaw, pitch, fov, aspect;
const float PI = 3.141592653589793;
void main(){
  float f = tan(fov * 0.5);
  vec3 d = normalize(vec3(v.x * f * aspect, v.y * f, -1.0));
  float cp = cos(pitch), sp = sin(pitch);
  d = vec3(d.x, d.y * cp + d.z * sp, -d.y * sp + d.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  d = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  float u = atan(d.x, -d.z) / (2.0 * PI) + 0.5;
  float w = 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI;
  gl_FragColor = texture2D(tex, vec2(u, w));
}`

/** 等距柱状（2:1）全景图查看器：拖动转向，滚轮缩放。纯 WebGL，无第三方依赖。 */
export function PanoramaViewer({ src, className }: { src: string; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas?.getContext('webgl')
    if (!canvas || !gl) {
      setFailed(true)
      return
    }
    setFailed(false)
    const shader = (type: number, code: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, code)
      gl.compileShader(s)
      return s
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const u = (name: string) => gl.getUniformLocation(prog, name)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

    const view = { yaw: 0, pitch: 0, fov: (75 * Math.PI) / 180 }
    let ready = false
    let frame = 0
    const draw = () => {
      frame = 0
      if (!ready) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, w, h)
      gl.uniform1f(u('yaw'), view.yaw)
      gl.uniform1f(u('pitch'), view.pitch)
      gl.uniform1f(u('fov'), view.fov)
      gl.uniform1f(u('aspect'), w / h)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }

    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
      ready = true
      schedule()
    }
    img.onerror = () => setFailed(true)
    img.src = src

    let drag: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY }
      canvas.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      if (!drag) return
      const k = view.fov / canvas.clientHeight
      view.yaw -= (e.clientX - drag.x) * k
      view.pitch = Math.max(-1.5, Math.min(1.5, view.pitch - (e.clientY - drag.y) * k))
      drag = { x: e.clientX, y: e.clientY }
      schedule()
    }
    const onUp = () => {
      drag = null
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      view.fov = Math.max(0.5, Math.min(2.0, view.fov * Math.exp(e.deltaY * 0.001)))
      schedule()
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(canvas)
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      resize.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('wheel', onWheel)
      if (frame) cancelAnimationFrame(frame)
      gl.deleteTexture(tex)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    }
  }, [src])

  if (failed) {
    return (
      <div className={`flex items-center justify-center text-xs text-muted-foreground ${className ?? ''}`}>
        {t('当前浏览器无法显示 360 预览，可下载后用全景查看器打开')}
      </div>
    )
  }
  return <canvas ref={canvasRef} className={`touch-none cursor-grab active:cursor-grabbing ${className ?? ''}`} />
}
