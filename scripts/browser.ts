import { chromium, type Browser } from '@playwright/test'

/**
 * Software WebGPU and WebGL2, so pictures and tests are the same with and without a graphics card.
 * All of these are needed: with fewer, headless Chromium runs WebGPU but never shows its canvas.
 */
export const launchArgs = [
  '--enable-unsafe-webgpu',
  '--enable-features=Vulkan',
  '--use-vulkan=swiftshader',
  '--use-angle=swiftshader',
  '--use-webgpu-adapter=swiftshader',
  '--enable-unsafe-swiftshader',
  // As people's browsers do: no sound before a click or a key.
  '--autoplay-policy=document-user-activation-required',
]

export const launch = (): Promise<Browser> => chromium.launch({ channel: 'chromium', args: launchArgs })
