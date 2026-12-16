// Single-probe GPU capability detection and software-WebGL pacing so CPU renderers
// (SwiftShader / llvmpipe) render cleanly without starving the main thread or leaking contexts.

export const gpuRendererString: string = (() => {
  if (typeof document === 'undefined') return ''
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return 'software-fallback'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER
    const gpu = String(gl.getParameter(param) || '')
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return gpu
  } catch {
    return ''
  }
})()

export const isSoftwareGl: boolean =
  gpuRendererString === 'software-fallback' ||
  /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuRendererString)

export function afterDraw(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined,
  cb: () => void,
): number {
  if (!gl || typeof (gl as WebGL2RenderingContext).fenceSync !== 'function') {
    return window.setTimeout(cb, 80)
  }
  const gl2 = gl as WebGL2RenderingContext
  const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!sync) return window.setTimeout(cb, 80)
  gl2.flush()
  const poll = () => {
    const state = gl2.getSyncParameter(sync, gl2.SYNC_STATUS)
    if (state === gl2.UNSIGNALED) {
      window.setTimeout(poll, 5)
    } else {
      gl2.deleteSync(sync)
      window.setTimeout(cb, 80)
    }
  }
  return window.setTimeout(poll, 5)
}
