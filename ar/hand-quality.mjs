// Sparse local hand quality analysis for MediaPipe 21-point hand tracking workers.
//
// Performance and memory guarantees:
// - Strictly bounded work: <= 319 pixel reads per call (25 palm interior samples
//   + 14 finger segments * 3 axial stations * 7 normal-profile samples = 294).
// - Zero per-pixel allocations and zero per-frame heap arrays (tiny fixed
//   module-level scratch buffers only; safe in single-threaded worker execution).
// - No external dependencies, no network access, and no landmark data returned.
//
// Local boundary evidence uses luminance and chroma, not a skin colour
// classifier. The score is relative. Calibration across subjects, lighting
// and phones is still needed. See hand-guard.mjs for current trial limits.
const INV_255 = 1 / 255
const THIRD = 1 / 3

// Chromaticity normalization floor (in 0..255 channel units) prevents dark
// sensor noise amplification while keeping chroma contrast balanced across
// very dark through very light skin tones.
const CHROMA_FLOOR = 48
const CHROMA_WEIGHT_SQ = 0.3025 // 0.55^2 relative to luma delta

// Hand-interior exposure clipping thresholds.
// Dark crush sits below usable dark-skin luma; glare catches full-luma blowouts
// and near-ceiling channel saturation on bright highlights.
const DARK_CLIP_LUMA = 0.06
const GLARE_CLIP_LUMA = 0.94
const SOFT_GLARE_LUMA = 0.86
const CHANNEL_CLIP = 252

// Contour alignment contrast & SNR shaping constants.
const EDGE_NOISE_DEADZONE = 0.015
const EDGE_SNR_HALF = 0.045
const INNER_COMPETE_WEIGHT = 0.65

// Scale and coverage reliability floors (in pixels / valid edge sides).
const MIN_PALM_SPAN_PX = 4
const FULL_RELIABILITY_PALM_PX = 20
const MIN_SEG_LEN_PX = 3
const MIN_HALF_WIDTH_PX = 2
const FULL_RELIABILITY_SIDES = 12

// MediaPipe palm polygon anchor indices (wrist + 5 base joints).
const PALM_ANCHORS = new Uint8Array([0, 1, 5, 9, 13, 17])

// 14 phalangeal finger segments covering all 5 digits: pairs of landmark indices.
const SEG_A = new Uint8Array([2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19])
const SEG_B = new Uint8Array([3, 4, 6, 7, 8, 10, 11, 12, 14, 15, 16, 18, 19, 20])

// Anthropometric half-width ratios relative to palm span (wrist-to-middle-MCP scale).
const SEG_HALF_WIDTH = new Float32Array([
  0.105, 0.092,        // Thumb: MCP-IP, IP-TIP
  0.100, 0.088, 0.076, // Index: MCP-PIP, PIP-DIP, DIP-TIP
  0.102, 0.090, 0.078, // Middle: MCP-PIP, PIP-DIP, DIP-TIP
  0.094, 0.082, 0.072, // Ring: MCP-PIP, PIP-DIP, DIP-TIP
  0.080, 0.070, 0.062  // Pinky: MCP-PIP, PIP-DIP, DIP-TIP
])

// Three axial stations along each segment, avoiding crease-heavy joint endpoints.
const AXIAL_STATIONS = new Float32Array([0.28, 0.50, 0.72])

// Uniformly spaced normal offsets in units of predicted finger half-width.
// Equal 0.5r spacing ensures outer edge steps (-1.5..-0.5, +0.5..+1.5) and
// inner steps (-0.5..+0.5) are identically scaled on linear shading ramps and noise.
const NORMAL_OFFSETS = new Float32Array([-1.5, -1.0, -0.5, 0.0, 0.5, 1.0, 1.5])

// Fixed-size scratch buffers (no per-call allocations).
const px = new Float64Array(21)
const py = new Float64Array(21)
const stencilY = new Float32Array(7)
const stencilRg = new Float32Array(7)
const stencilBy = new Float32Array(7)

const clamp01 = v => (v <= 0 ? 0 : v >= 1 ? 1 : v)

function colorDist(i, j) {
  const dy = stencilY[i] - stencilY[j]
  const drg = stencilRg[i] - stencilRg[j]
  const dby = stencilBy[i] - stencilBy[j]
  return Math.sqrt(dy * dy + CHROMA_WEIGHT_SQ * (drg * drg + dby * dby))
}

function edgeConfidence(edgeGrad, innerGrad) {
  const excess = edgeGrad - innerGrad
  if (excess <= EDGE_NOISE_DEADZONE) return 0
  const net = excess - EDGE_NOISE_DEADZONE
  const snr = net / (net + EDGE_SNR_HALF)
  const dom = excess / (excess + INNER_COMPETE_WEIGHT * innerGrad)
  return snr * dom
}

export function handSignal(points, frame) {
  if (!Array.isArray(points) || points.length < 21 || !frame || !frame.data) {
    return null
  }
  const { data, width, height } = frame
  if (!(width > 0) || !(height > 0) || data.length < width * height * 4) {
    return null
  }

  const wMax = width - 1
  const hMax = height - 1
  let inFrame = 0

  for (let i = 0; i < 21; i++) {
    const pt = points[i]
    if (!pt) return null
    const x = pt.x
    const y = pt.y
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) inFrame++
    px[i] = x * wMax
    py[i] = y * hMax
  }

  const visible = inFrame / 21
  if (inFrame === 0) {
    return { light: 0, clipped: 0, alignment: 0, visible: 0 }
  }

  let lightSum = 0
  let clippedCount = 0
  let lightCount = 0

  // Helper to sample a single interior point for luminance and clipping stats.
  const accumulateInterior = (sx, sy) => {
    const ix = Math.round(sx)
    const iy = Math.round(sy)
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) return
    const off = (iy * width + ix) * 4
    const r = data[off]
    const g = data[off + 1]
    const b = data[off + 2]
    const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) * INV_255
    lightSum += luma
    lightCount++
    if (
      luma < DARK_CLIP_LUMA ||
      luma > GLARE_CLIP_LUMA ||
      (luma > SOFT_GLARE_LUMA && (r >= CHANNEL_CLIP || g >= CHANNEL_CLIP || b >= CHANNEL_CLIP))
    ) {
      clippedCount++
    }
  }

  // Pass 1: Sparse palm interior sampling (25 samples max).
  let palmCx = 0
  let palmCy = 0
  for (let i = 0; i < 6; i++) {
    const idx = PALM_ANCHORS[i]
    palmCx += px[idx]
    palmCy += py[idx]
  }
  palmCx /= 6
  palmCy /= 6

  accumulateInterior(palmCx, palmCy)
  for (let i = 0; i < 6; i++) {
    const a = PALM_ANCHORS[i]
    const b = PALM_ANCHORS[i === 5 ? 0 : i + 1]
    const ax = px[a]
    const ay = py[a]
    const mx = 0.5 * (ax + px[b])
    const my = 0.5 * (ay + py[b])
    accumulateInterior(palmCx + 0.35 * (ax - palmCx), palmCy + 0.35 * (ay - palmCy))
    accumulateInterior(palmCx + 0.68 * (ax - palmCx), palmCy + 0.68 * (ay - palmCy))
    accumulateInterior(palmCx + 0.42 * (mx - palmCx), palmCy + 0.42 * (my - palmCy))
    accumulateInterior(palmCx + 0.72 * (mx - palmCx), palmCy + 0.72 * (my - palmCy))
  }

  // Estimate aspect-correct palm span in pixels; max across orthogonal palm axes
  // stays stable under pitch and yaw foreshortening.
  const palmLen = Math.hypot(px[0] - px[9], py[0] - py[9])
  const knuckleSpan = Math.hypot(px[5] - px[17], py[5] - py[17])
  const adjMcp = Math.hypot(px[5] - px[9], py[5] - py[9])
  const palmSpan = Math.max(palmLen, knuckleSpan * 1.2, adjMcp * 3.0)

  // Pass 2: Sparse finger segment normal-profile contour analysis (<= 294 samples).
  let alignSum = 0
  let alignWeight = 0
  let validSides = 0

  if (palmSpan >= MIN_PALM_SPAN_PX) {
    const minSegLen = Math.max(MIN_SEG_LEN_PX, 0.05 * palmSpan)
    const refSegLen = 0.18 * palmSpan

    for (let s = 0; s < 14; s++) {
      const a = SEG_A[s]
      const b = SEG_B[s]
      const ax = px[a]
      const ay = py[a]
      const dx = px[b] - ax
      const dy = py[b] - ay
      const segLen = Math.hypot(dx, dy)
      if (segLen < minSegLen) continue

      const invLen = 1 / segLen
      const nx = -dy * invLen
      const ny = dx * invLen
      const rawHalfW = palmSpan * SEG_HALF_WIDTH[s]
      const halfW = rawHalfW < MIN_HALF_WIDTH_PX ? MIN_HALF_WIDTH_PX : rawHalfW
      const segRatio = segLen / refSegLen
      const segWeight = segRatio < 0.35 ? 0.35 : segRatio > 1 ? 1 : segRatio

      for (let st = 0; st < 3; st++) {
        const t = AXIAL_STATIONS[st]
        const cx = ax + dx * t
        const cy = ay + dy * t
        let mask = 0

        for (let k = 0; k < 7; k++) {
          const dist = NORMAL_OFFSETS[k] * halfW
          const ix = Math.round(cx + nx * dist)
          const iy = Math.round(cy + ny * dist)
          if (ix < 0 || ix >= width || iy < 0 || iy >= height) continue

          const off = (iy * width + ix) * 4
          const r = data[off]
          const g = data[off + 1]
          const bVal = data[off + 2]
          const luma = (0.2126 * r + 0.7152 * g + 0.0722 * bVal) * INV_255
          const denom = (r + g + bVal) * THIRD + CHROMA_FLOOR

          stencilY[k] = luma
          stencilRg[k] = (r - g) / denom
          stencilBy[k] = (0.5 * (r + g) - bVal) / denom
          mask |= 1 << k

          // Reuse centerline pixel (offset 0, k === 3) for hand exposure stats.
          if (k === 3) {
            lightSum += luma
            lightCount++
            if (
              luma < DARK_CLIP_LUMA ||
              luma > GLARE_CLIP_LUMA ||
              (luma > SOFT_GLARE_LUMA && (r >= CHANNEL_CLIP || g >= CHANNEL_CLIP || bVal >= CHANNEL_CLIP))
            ) {
              clippedCount++
            }
          }
        }

        // Require all three interior points (-0.5r, 0, +0.5r) in bounds.
        if ((mask & 0x1c) !== 0x1c) continue

        const gI0 = colorDist(2, 3)
        const gI1 = colorDist(3, 4)
        const gI = gI0 > gI1 ? gI0 : gI1

        // Left predicted boundary (-1.5r, -1.0r, -0.5r).
        if ((mask & 0x07) === 0x07) {
          const gL0 = colorDist(0, 1)
          const gL1 = colorDist(1, 2)
          const gL = gL0 > gL1 ? gL0 : gL1
          alignSum += edgeConfidence(gL, gI) * segWeight
          alignWeight += segWeight
          validSides++
        }

        // Right predicted boundary (+0.5r, +1.0r, +1.5r).
        if ((mask & 0x70) === 0x70) {
          const gR0 = colorDist(4, 5)
          const gR1 = colorDist(5, 6)
          const gR = gR0 > gR1 ? gR0 : gR1
          alignSum += edgeConfidence(gR, gI) * segWeight
          alignWeight += segWeight
          validSides++
        }
      }
    }
  }

  const light = lightCount > 0 ? clamp01(lightSum / lightCount) : 0
  const clipped = lightCount > 0 ? clamp01(clippedCount / lightCount) : 0

  let alignment = 0
  if (alignWeight > 0) {
    const rawAlign = alignSum / alignWeight
    const coverageReliability = validSides >= FULL_RELIABILITY_SIDES ? 1 : validSides / FULL_RELIABILITY_SIDES
    const scaleReliability = clamp01((palmSpan - 6) / (FULL_RELIABILITY_PALM_PX - 6))
    alignment = clamp01(rawAlign * coverageReliability * scaleReliability)
  }

  return {
    light,
    clipped,
    alignment,
    visible: clamp01(visible)
  }
}
