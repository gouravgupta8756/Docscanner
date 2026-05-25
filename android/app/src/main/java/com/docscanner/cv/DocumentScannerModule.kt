package com.docscanner.cv

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.PointF
import android.graphics.RectF
import android.os.SystemClock
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ViewManager
import com.mrousavy.camera.frameprocessors.Frame
import com.mrousavy.camera.frameprocessors.FrameProcessorPlugin
import com.mrousavy.camera.frameprocessors.FrameProcessorPluginRegistry
import com.mrousavy.camera.frameprocessors.VisionCameraProxy
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

private const val PLUGIN_NAME = "documentScanner"

data class DetectionCorners(
  val topLeft: PointF,
  val topRight: PointF,
  val bottomRight: PointF,
  val bottomLeft: PointF,
)

data class DetectionReport(
  val detected: Boolean,
  val confidence: Float,
  val blurScore: Float,
  val brightness: Float,
  val stability: Float,
  val locked: Boolean,
  val width: Int,
  val height: Int,
  val bounds: RectF?,
  val corners: DetectionCorners?,
)

data class ScannerOptions(
  val enhancementMode: String = "high-contrast",
  val maxFrameDimension: Int = 480,
  val minConfidence: Float = 0.54f,
  val stableFramesToLock: Int = 4,
  val autoCaptureStability: Float = 0.86f,
)

private class DocumentScannerState {
  var lastCorners: DetectionCorners? = null
  var stableFrames: Int = 0
  var lastAutoCaptureAt: Long = 0L
}

private fun normalizePath(path: String): String {
  return if (path.startsWith("file://")) path.removePrefix("file://") else path
}

private fun clamp(value: Float, minValue: Float, maxValue: Float): Float {
  return max(minValue, min(maxValue, value))
}

private fun toReadableMode(value: String?): String {
  return when (value?.lowercase(Locale.US)) {
    "original" -> "original"
    "grayscale" -> "grayscale"
    "black-white", "blackwhite", "bw" -> "bw"
    "magic-color", "magiccolor" -> "magic-color"
    "high-contrast", "highcontrast" -> "high-contrast"
    else -> "high-contrast"
  }
}

private fun createOptions(raw: Map<String, Any>?): ScannerOptions {
  val mode = raw?.get("enhancementMode")?.toString() ?: "high-contrast"
  val maxFrameDimension = when (val rawDimension = raw?.get("maxFrameDimension")) {
    is Number -> rawDimension.toInt()
    else -> 480
  }
  val minConfidence = when (val rawConfidence = raw?.get("minConfidence")) {
    is Number -> rawConfidence.toFloat()
    else -> 0.54f
  }
  val stableFrames = when (val rawStable = raw?.get("stableFramesToLock")) {
    is Number -> rawStable.toInt()
    else -> 4
  }
  val stability = when (val rawStability = raw?.get("autoCaptureStability")) {
    is Number -> rawStability.toFloat()
    else -> 0.86f
  }

  return ScannerOptions(
    enhancementMode = toReadableMode(mode),
    maxFrameDimension = max(240, maxFrameDimension),
    minConfidence = clamp(minConfidence, 0.1f, 0.95f),
    stableFramesToLock = max(2, stableFrames),
    autoCaptureStability = clamp(stability, 0.5f, 0.99f),
  )
}

private fun sampleGrayPlane(frame: Frame, maxDimension: Int): Pair<IntArray, Pair<Int, Int>> {
  val image = frame.imageProxy
  val width = image.width
  val height = image.height
  val scale = max(1, max(width, height) / maxDimension)
  val sampleWidth = max(32, width / scale)
  val sampleHeight = max(32, height / scale)
  val pixels = IntArray(sampleWidth * sampleHeight)
  val plane = image.planes[0]
  val buffer = plane.buffer.duplicate()
  val rowStride = plane.rowStride
  val pixelStride = plane.pixelStride

  for (y in 0 until sampleHeight) {
    val sourceY = min(height - 1, y * scale)
    val rowBase = sourceY * rowStride
    for (x in 0 until sampleWidth) {
      val sourceX = min(width - 1, x * scale)
      val index = rowBase + sourceX * pixelStride
      pixels[y * sampleWidth + x] = buffer.get(index).toInt() and 0xFF
    }
  }

  return pixels to (sampleWidth to sampleHeight)
}

private fun blur3x3(source: IntArray, width: Int, height: Int): IntArray {
  val output = IntArray(source.size)
  for (y in 0 until height) {
    for (x in 0 until width) {
      var sum = 0
      var count = 0
      for (dy in -1..1) {
        val yy = y + dy
        if (yy !in 0 until height) continue
        for (dx in -1..1) {
          val xx = x + dx
          if (xx !in 0 until width) continue
          sum += source[yy * width + xx]
          count++
        }
      }
      output[y * width + x] = if (count == 0) source[y * width + x] else sum / count
    }
  }
  return output
}

private fun laplacianVariance(source: IntArray, width: Int, height: Int): Float {
  var sum = 0.0
  var sumSquares = 0.0
  var count = 0
  for (y in 1 until height - 1) {
    for (x in 1 until width - 1) {
      val center = source[y * width + x] * 4
      val laplacian = kotlin.math.abs(
        (source[(y - 1) * width + x] + source[(y + 1) * width + x] +
          source[y * width + x - 1] + source[y * width + x + 1]) - center,
      )
      sum += laplacian.toDouble()
      sumSquares += (laplacian * laplacian).toDouble()
      count++
    }
  }

  if (count == 0) return 0f
  val mean = sum / count
  return ((sumSquares / count) - (mean * mean)).toFloat().coerceAtLeast(0f)
}

private fun meanBrightness(source: IntArray): Float {
  if (source.isEmpty()) return 0f
  var total = 0L
  source.forEach { total += it }
  return total.toFloat() / source.size.toFloat()
}

private fun sobelEdges(source: IntArray, width: Int, height: Int): Pair<IntArray, Float> {
  val output = IntArray(source.size)
  var total = 0L
  for (y in 1 until height - 1) {
    for (x in 1 until width - 1) {
      val tl = source[(y - 1) * width + x - 1]
      val tc = source[(y - 1) * width + x]
      val tr = source[(y - 1) * width + x + 1]
      val ml = source[y * width + x - 1]
      val mr = source[y * width + x + 1]
      val bl = source[(y + 1) * width + x - 1]
      val bc = source[(y + 1) * width + x]
      val br = source[(y + 1) * width + x + 1]

      val gx = (-tl - 2 * ml - bl) + (tr + 2 * mr + br)
      val gy = (-tl - 2 * tc - tr) + (bl + 2 * bc + br)
      val magnitude = sqrt((gx * gx + gy * gy).toDouble()).toInt().coerceAtMost(255)
      output[y * width + x] = magnitude
      total += magnitude
    }
  }

  val mean = if (width * height == 0) 0f else total.toFloat() / (width * height).toFloat()
  return output to mean
}

private fun thresholdEdges(source: IntArray, threshold: Int): BooleanArray {
  return BooleanArray(source.size) { index -> source[index] >= threshold }
}

private fun dilate(source: BooleanArray, width: Int, height: Int): BooleanArray {
  val output = BooleanArray(source.size)
  for (y in 0 until height) {
    for (x in 0 until width) {
      var active = false
      for (dy in -1..1) {
        val yy = y + dy
        if (yy !in 0 until height) continue
        for (dx in -1..1) {
          val xx = x + dx
          if (xx !in 0 until width && dx != 0 && dy != 0) continue
          if (xx in 0 until width && source[yy * width + xx]) {
            active = true
            break
          }
        }
        if (active) break
      }
      output[y * width + x] = active
    }
  }
  return output
}

private fun erode(source: BooleanArray, width: Int, height: Int): BooleanArray {
  val output = BooleanArray(source.size)
  for (y in 0 until height) {
    for (x in 0 until width) {
      var active = true
      for (dy in -1..1) {
        val yy = y + dy
        if (yy !in 0 until height) {
          active = false
          break
        }
        for (dx in -1..1) {
          val xx = x + dx
          if (xx !in 0 until width) {
            active = false
            break
          }
          if (!source[yy * width + xx]) {
            active = false
            break
          }
        }
        if (!active) break
      }
      output[y * width + x] = active
    }
  }
  return output
}

private data class ComponentResult(
  val area: Int,
  val bounds: RectF,
  val corners: DetectionCorners,
  val rectangularity: Float,
  val aspectScore: Float,
)

private fun detectLargestDocument(edgeMap: BooleanArray, width: Int, height: Int): ComponentResult? {
  val visited = BooleanArray(edgeMap.size)
  var best: ComponentResult? = null

  fun buildCorner(pointX: Int, pointY: Int) = PointF(pointX.toFloat(), pointY.toFloat())

  for (index in edgeMap.indices) {
    if (!edgeMap[index] || visited[index]) continue

    val queue = IntArray(edgeMap.size)
    var head = 0
    var tail = 0
    queue[tail++] = index
    visited[index] = true

    var minX = width
    var minY = height
    var maxX = 0
    var maxY = 0
    var area = 0

    var tlScore = Float.POSITIVE_INFINITY
    var trScore = Float.POSITIVE_INFINITY
    var brScore = Float.NEGATIVE_INFINITY
    var blScore = Float.POSITIVE_INFINITY
    var tl = buildCorner(0, 0)
    var tr = buildCorner(width - 1, 0)
    var br = buildCorner(width - 1, height - 1)
    var bl = buildCorner(0, height - 1)

    while (head < tail) {
      val current = queue[head++]
      val x = current % width
      val y = current / width
      area++

      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y

      val sum = x + y.toFloat()
      val trCandidate = -x + y.toFloat()
      val brCandidate = x + y.toFloat()
      val blCandidate = x - y.toFloat()

      if (sum < tlScore) {
        tlScore = sum
        tl = buildCorner(x, y)
      }
      if (trCandidate < trScore) {
        trScore = trCandidate
        tr = buildCorner(x, y)
      }
      if (brCandidate > brScore) {
        brScore = brCandidate
        br = buildCorner(x, y)
      }
      if (blCandidate < blScore) {
        blScore = blCandidate
        bl = buildCorner(x, y)
      }

      val neighbors = intArrayOf(
        current - 1,
        current + 1,
        current - width,
        current + width,
      )

      for (neighbor in neighbors) {
        if (neighbor !in edgeMap.indices || visited[neighbor] || !edgeMap[neighbor]) continue
        visited[neighbor] = true
        queue[tail++] = neighbor
      }
    }

    val boundsWidth = (maxX - minX + 1).toFloat()
    val boundsHeight = (maxY - minY + 1).toFloat()
    val boundsArea = max(1f, boundsWidth * boundsHeight)
    val rectangularity = area.toFloat() / boundsArea
    val aspect = boundsWidth / max(1f, boundsHeight)
    val aspectTargets = floatArrayOf(1.0f, 1.3f, 1.414f, 1.6f)
    var bestAspectDelta = Float.POSITIVE_INFINITY
    for (target in aspectTargets) {
      bestAspectDelta = min(bestAspectDelta, abs(aspect - target))
    }
    val aspectScore = (1f - clamp(bestAspectDelta / 1.6f, 0f, 1f)).coerceAtLeast(0f)

    val result = ComponentResult(
      area = area,
      bounds = RectF(minX.toFloat(), minY.toFloat(), maxX.toFloat(), maxY.toFloat()),
      corners = DetectionCorners(tl, tr, br, bl),
      rectangularity = rectangularity.coerceIn(0f, 1.5f),
      aspectScore = aspectScore,
    )

    if (best == null) {
      best = result
    } else {
      val bestScore = best!!.rectangularity * 0.55f + best!!.aspectScore * 0.25f + (best!!.area.toFloat() / (width * height).toFloat()).coerceAtMost(1f) * 0.20f
      val candidateScore = result.rectangularity * 0.55f + result.aspectScore * 0.25f + (result.area.toFloat() / (width * height).toFloat()).coerceAtMost(1f) * 0.20f
      if (candidateScore > bestScore) {
        best = result
      }
    }
  }

  return best
}

private fun scaleCorners(corners: DetectionCorners, sampleWidth: Int, sampleHeight: Int, fullWidth: Int, fullHeight: Int): DetectionCorners {
  val scaleX = fullWidth.toFloat() / sampleWidth.toFloat()
  val scaleY = fullHeight.toFloat() / sampleHeight.toFloat()
  fun scale(point: PointF) = PointF(point.x * scaleX, point.y * scaleY)
  return DetectionCorners(scale(corners.topLeft), scale(corners.topRight), scale(corners.bottomRight), scale(corners.bottomLeft))
}

private fun computeStability(current: DetectionCorners?, state: DocumentScannerState): Float {
  if (current == null) {
    state.stableFrames = 0
    state.lastCorners = null
    return 0f
  }

  val previous = state.lastCorners
  state.lastCorners = current
  if (previous == null) {
    state.stableFrames = 1
    return 0.5f
  }

  fun distance(a: PointF, b: PointF): Float {
    val dx = a.x - b.x
    val dy = a.y - b.y
    return sqrt((dx * dx + dy * dy).toDouble()).toFloat()
  }

  val diag = max(
    distance(current.topLeft, current.bottomRight),
    distance(current.topRight, current.bottomLeft),
  ).coerceAtLeast(1f)
  val averageShift = (
    distance(current.topLeft, previous.topLeft) +
      distance(current.topRight, previous.topRight) +
      distance(current.bottomRight, previous.bottomRight) +
      distance(current.bottomLeft, previous.bottomLeft)
    ) / 4f

  val normalizedShift = averageShift / diag
  if (normalizedShift < 0.03f) {
    state.stableFrames += 1
  } else {
    state.stableFrames = 0
  }

  return (1f - clamp(normalizedShift * 9f, 0f, 1f)).coerceAtLeast(0f)
}

private fun cornersToWritableArray(corners: DetectionCorners?, fullWidth: Int, fullHeight: Int): WritableArray {
  val array = Arguments.createArray()
  if (corners == null || fullWidth <= 0 || fullHeight <= 0) return array

  fun append(point: PointF) {
    val item = Arguments.createMap()
    item.putDouble("x", point.x.toDouble())
    item.putDouble("y", point.y.toDouble())
    array.pushMap(item)
  }

  append(corners.topLeft)
  append(corners.topRight)
  append(corners.bottomRight)
  append(corners.bottomLeft)
  return array
}

private fun cornersToBounds(corners: DetectionCorners?, fullWidth: Int, fullHeight: Int): RectF? {
  if (corners == null) return null
  val xs = floatArrayOf(corners.topLeft.x, corners.topRight.x, corners.bottomRight.x, corners.bottomLeft.x)
  val ys = floatArrayOf(corners.topLeft.y, corners.topRight.y, corners.bottomRight.y, corners.bottomLeft.y)
  val left = xs.minOrNull() ?: 0f
  val right = xs.maxOrNull() ?: fullWidth.toFloat()
  val top = ys.minOrNull() ?: 0f
  val bottom = ys.maxOrNull() ?: fullHeight.toFloat()
  return RectF(left, top, right, bottom)
}

private fun detectDocumentFromFrame(frame: Frame, options: ScannerOptions, state: DocumentScannerState): DetectionReport {
  val image = frame.imageProxy
  val fullWidth = image.width
  val fullHeight = image.height
  val (sample, size) = sampleGrayPlane(frame, options.maxFrameDimension)
  val sampleWidth = size.first
  val sampleHeight = size.second
  val blurred = blur3x3(sample, sampleWidth, sampleHeight)
  val (edgeMagnitudes, averageMagnitude) = sobelEdges(blurred, sampleWidth, sampleHeight)
  val threshold = max(42f, averageMagnitude * 1.35f).roundToInt()
  var edgeMask = thresholdEdges(edgeMagnitudes, threshold)
  edgeMask = erode(dilate(edgeMask, sampleWidth, sampleHeight), sampleWidth, sampleHeight)
  edgeMask = dilate(erode(edgeMask, sampleWidth, sampleHeight), sampleWidth, sampleHeight)

  val component = detectLargestDocument(edgeMask, sampleWidth, sampleHeight)
  val brightness = meanBrightness(sample)
  val blurScore = laplacianVariance(blurred, sampleWidth, sampleHeight)
  val corners = component?.corners?.let { scaleCorners(it, sampleWidth, sampleHeight, fullWidth, fullHeight) }
  val bounds = component?.bounds?.let {
    RectF(
      it.left * fullWidth.toFloat() / sampleWidth.toFloat(),
      it.top * fullHeight.toFloat() / sampleHeight.toFloat(),
      it.right * fullWidth.toFloat() / sampleWidth.toFloat(),
      it.bottom * fullHeight.toFloat() / sampleHeight.toFloat(),
    )
  } ?: cornersToBounds(corners, fullWidth, fullHeight)
  val stability = computeStability(corners, state)
  val confidenceBase = component?.let {
    (it.rectangularity * 0.56f + it.aspectScore * 0.22f + (it.area.toFloat() / (sampleWidth * sampleHeight).toFloat()).coerceAtMost(1f) * 0.22f)
      .coerceIn(0f, 1f)
  } ?: 0f
  val lightingBoost = when {
    brightness < 72f -> 0.86f
    brightness > 220f -> 0.9f
    else -> 1f
  }
  val confidence = (confidenceBase * lightingBoost * (0.65f + stability * 0.35f)).coerceIn(0f, 1f)
  val detected = confidence >= options.minConfidence && corners != null
  val locked = detected && state.stableFrames >= options.stableFramesToLock

  return DetectionReport(
    detected = detected,
    confidence = confidence,
    blurScore = blurScore,
    brightness = brightness,
    stability = stability,
    locked = locked,
    width = fullWidth,
    height = fullHeight,
    bounds = bounds,
    corners = corners,
  )
}

private fun mapOfDetection(report: DetectionReport): WritableMap {
  val map = Arguments.createMap()
  map.putBoolean("detected", report.detected)
  map.putDouble("confidence", report.confidence.toDouble())
  map.putDouble("blurScore", report.blurScore.toDouble())
  map.putDouble("brightness", report.brightness.toDouble())
  map.putDouble("stability", report.stability.toDouble())
  map.putBoolean("locked", report.locked)
  map.putBoolean("autoCaptureReady", report.detected && report.locked && report.blurScore > 22f && report.brightness in 35f..225f)
  map.putInt("frameWidth", report.width)
  map.putInt("frameHeight", report.height)

  val boundsMap = Arguments.createMap()
  val bounds = report.bounds
  if (bounds != null) {
    boundsMap.putDouble("left", bounds.left.toDouble())
    boundsMap.putDouble("top", bounds.top.toDouble())
    boundsMap.putDouble("width", bounds.width().toDouble())
    boundsMap.putDouble("height", bounds.height().toDouble())
    map.putMap("bounds", boundsMap)
  }

  map.putArray("points", cornersToWritableArray(report.corners, report.width, report.height))
  return map
}

private fun createOutputBitmapDimension(bitmap: Bitmap, corners: DetectionCorners?): Pair<Int, Int> {
  if (corners == null) {
    return bitmap.width to bitmap.height
  }
  fun distance(a: PointF, b: PointF): Float {
    val dx = a.x - b.x
    val dy = a.y - b.y
    return sqrt((dx * dx + dy * dy).toDouble()).toFloat()
  }

  val widthA = distance(corners.topLeft, corners.topRight)
  val widthB = distance(corners.bottomLeft, corners.bottomRight)
  val heightA = distance(corners.topLeft, corners.bottomLeft)
  val heightB = distance(corners.topRight, corners.bottomRight)
  val width = max(1f, max(widthA, widthB))
  val height = max(1f, max(heightA, heightB))
  val aspect = if (height == 0f) 1f else width / height
  val maxSide = 2200f
  var outWidth = width
  var outHeight = height
  val scale = when {
    outWidth > maxSide -> maxSide / outWidth
    outHeight > maxSide -> maxSide / outHeight
    else -> 1f
  }
  outWidth *= scale
  outHeight *= scale
  if (aspect > 1f && outWidth < outHeight) {
    val temp = outWidth
    outWidth = outHeight
    outHeight = temp
  }
  return outWidth.roundToInt().coerceAtLeast(1) to outHeight.roundToInt().coerceAtLeast(1)
}

private fun warpDocument(bitmap: Bitmap, corners: DetectionCorners?): Bitmap {
  if (corners == null) {
    return bitmap.copy(Bitmap.Config.ARGB_8888, true)
  }

  val (outWidth, outHeight) = createOutputBitmapDimension(bitmap, corners)
  val output = Bitmap.createBitmap(outWidth, outHeight, Bitmap.Config.ARGB_8888)
  val matrix = Matrix()
  val src = floatArrayOf(
    corners.topLeft.x, corners.topLeft.y,
    corners.topRight.x, corners.topRight.y,
    corners.bottomRight.x, corners.bottomRight.y,
    corners.bottomLeft.x, corners.bottomLeft.y,
  )
  val dst = floatArrayOf(
    0f, 0f,
    outWidth.toFloat(), 0f,
    outWidth.toFloat(), outHeight.toFloat(),
    0f, outHeight.toFloat(),
  )
  matrix.setPolyToPoly(src, 0, dst, 0, 4)
  Canvas(output).drawBitmap(bitmap, matrix, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
  return output
}

private fun histogramThreshold(grayscale: IntArray): Int {
  val histogram = IntArray(256)
  grayscale.forEach { value -> histogram[value.coerceIn(0, 255)]++ }
  var total = grayscale.size
  var sum = 0L
  for (index in 0..255) sum += index * histogram[index].toLong()

  var sumB = 0L
  var wB = 0
  var maximum = 0.0
  var threshold = 128
  for (index in 0..255) {
    wB += histogram[index]
    if (wB == 0) continue
    val wF = total - wB
    if (wF == 0) break

    sumB += index * histogram[index].toLong()
    val mB = sumB.toDouble() / wB.toDouble()
    val mF = (sum - sumB).toDouble() / wF.toDouble()
    val between = wB.toDouble() * wF.toDouble() * (mB - mF).pow(2.0)
    if (between > maximum) {
      maximum = between
      threshold = index
    }
  }
  return threshold
}

private fun applyEnhancement(bitmap: Bitmap, mode: String): Bitmap {
  val source = bitmap.copy(Bitmap.Config.ARGB_8888, true)
  if (mode == "original") return source

  val width = source.width
  val height = source.height
  val pixels = IntArray(width * height)
  source.getPixels(pixels, 0, width, 0, 0, width, height)
  val grayscale = IntArray(pixels.size)

  for (index in pixels.indices) {
    val color = pixels[index]
    val red = Color.red(color)
    val green = Color.green(color)
    val blue = Color.blue(color)
    grayscale[index] = ((0.299f * red) + (0.587f * green) + (0.114f * blue)).roundToInt().coerceIn(0, 255)
  }

  val contrast = when (mode) {
    "grayscale" -> 1.08f
    "bw" -> 1f
    "magic-color" -> 1.18f
    "high-contrast" -> 1.45f
    else -> 1.2f
  }

  if (mode == "bw") {
    val threshold = histogramThreshold(grayscale)
    for (index in pixels.indices) {
      val value = if (grayscale[index] >= threshold) 255 else 0
      pixels[index] = Color.argb(255, value, value, value)
    }
  } else if (mode == "magic-color") {
    for (index in pixels.indices) {
      val color = pixels[index]
      val red = Color.red(color)
      val green = Color.green(color)
      val blue = Color.blue(color)
      val boostedRed = clamp(((red - 128f) * contrast) + 128f, 0f, 255f).roundToInt()
      val boostedGreen = clamp(((green - 128f) * contrast) + 128f, 0f, 255f).roundToInt()
      val boostedBlue = clamp(((blue - 128f) * contrast) + 128f, 0f, 255f).roundToInt()
      pixels[index] = Color.argb(255, boostedRed, boostedGreen, boostedBlue)
    }
  } else {
    for (index in pixels.indices) {
      val value = clamp(((grayscale[index] - 128f) * contrast) + 128f, 0f, 255f).roundToInt()
      pixels[index] = Color.argb(255, value, value, value)
    }
  }

  source.setPixels(pixels, 0, width, 0, 0, width, height)
  return source
}

private fun saveBitmap(bitmap: Bitmap, directory: File, fileName: String): String {
  if (!directory.exists()) {
    directory.mkdirs()
  }
  val outputFile = File(directory, fileName)
  FileOutputStream(outputFile).use { stream ->
    bitmap.compress(Bitmap.CompressFormat.JPEG, 95, stream)
    stream.flush()
  }
  return outputFile.absolutePath
}

private fun decodeBitmap(path: String): Bitmap {
  val options = BitmapFactory.Options().apply {
    inPreferredConfig = Bitmap.Config.ARGB_8888
    inMutable = true
  }
  return BitmapFactory.decodeFile(normalizePath(path), options)
    ?: throw IllegalArgumentException("Unable to decode image: $path")
}

private fun buildProcessReport(bitmap: Bitmap, detection: DetectionReport, outputPath: String): WritableMap {
  val map = Arguments.createMap()
  map.putString("processedPath", outputPath)
  map.putBoolean("detected", detection.detected)
  map.putDouble("confidence", detection.confidence.toDouble())
  map.putDouble("blurScore", detection.blurScore.toDouble())
  map.putDouble("brightness", detection.brightness.toDouble())
  map.putDouble("stability", detection.stability.toDouble())
  map.putBoolean("locked", detection.locked)
  map.putInt("width", bitmap.width)
  map.putInt("height", bitmap.height)
  map.putArray("points", cornersToWritableArray(detection.corners, detection.width, detection.height))
  return map
}

class DocumentScannerFrameProcessorPlugin(
  private val proxy: VisionCameraProxy,
  private val initialOptions: Map<String, Any>?,
) : FrameProcessorPlugin() {
  private val state = DocumentScannerState()
  private val options = createOptions(initialOptions)

  override fun callback(frame: Frame, params: Map<String, Any>?): Any? {
    val mergedOptions = createOptions(initialOptions.orEmpty() + (params.orEmpty()))
    val report = detectDocumentFromFrame(frame, mergedOptions, state)
    return mapOfDetection(report)
  }
}

class DocumentScannerModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "DocumentScannerModule"

  @ReactMethod
  fun processDocumentImage(imagePath: String, options: ReadableMap?, promise: Promise) {
    try {
      val rawOptions = mutableMapOf<String, Any>()
      if (options != null) {
        val iterator = options.entryIterator
        while (iterator.hasNext()) {
          val entry = iterator.next()
          when (entry.value) {
            is Int, is Double, is Float, is Boolean, is String -> rawOptions[entry.key] = entry.value as Any
          }
        }
      }

      val scannerOptions = createOptions(rawOptions)
      val inputBitmap = decodeBitmap(imagePath)
      val sample = sampleGrayPlaneFromBitmap(inputBitmap, scannerOptions.maxFrameDimension)
      val detection = detectBitmap(sample.first, sample.second.first, sample.second.second, scannerOptions)
      val warped = warpDocument(inputBitmap, detection.corners)
      val enhanced = applyEnhancement(warped, scannerOptions.enhancementMode)
      val outputDir = File(reactContext.cacheDir, "docscanner")
      val outputName = "scan-${SystemClock.elapsedRealtime()}.jpg"
      val outputPath = saveBitmap(enhanced, outputDir, outputName)
      promise.resolve(buildProcessReport(enhanced, detection.copy(width = enhanced.width, height = enhanced.height), outputPath))
    } catch (error: Throwable) {
      promise.reject("document_scanner_failed", error)
    }
  }

  private fun sampleGrayPlaneFromBitmap(bitmap: Bitmap, maxDimension: Int): Pair<IntArray, Pair<Int, Int>> {
    val width = bitmap.width
    val height = bitmap.height
    val scale = max(1, max(width, height) / maxDimension)
    val sampleWidth = max(32, width / scale)
    val sampleHeight = max(32, height / scale)
    val pixels = IntArray(sampleWidth * sampleHeight)
    val sourcePixels = IntArray(width * height)
    bitmap.getPixels(sourcePixels, 0, width, 0, 0, width, height)
    for (y in 0 until sampleHeight) {
      for (x in 0 until sampleWidth) {
        val sourceX = min(width - 1, x * scale)
        val sourceY = min(height - 1, y * scale)
        val color = sourcePixels[sourceY * width + sourceX]
        pixels[y * sampleWidth + x] = ((0.299f * Color.red(color)) + (0.587f * Color.green(color)) + (0.114f * Color.blue(color))).roundToInt().coerceIn(0, 255)
      }
    }
    return pixels to (sampleWidth to sampleHeight)
  }

  private fun detectBitmap(sample: IntArray, width: Int, height: Int, options: ScannerOptions): DetectionReport {
    val blurred = blur3x3(sample, width, height)
    val (edgeMagnitudes, averageMagnitude) = sobelEdges(blurred, width, height)
    val threshold = max(42f, averageMagnitude * 1.35f).roundToInt()
    var edgeMask = thresholdEdges(edgeMagnitudes, threshold)
    edgeMask = erode(dilate(edgeMask, width, height), width, height)
    edgeMask = dilate(erode(edgeMask, width, height), width, height)
    val component = detectLargestDocument(edgeMask, width, height)
    val brightness = meanBrightness(sample)
    val blurScore = laplacianVariance(blurred, width, height)
    val corners = component?.corners
    val confidenceBase = component?.let {
      (it.rectangularity * 0.56f + it.aspectScore * 0.22f + (it.area.toFloat() / (width * height).toFloat()).coerceAtMost(1f) * 0.22f)
        .coerceIn(0f, 1f)
    } ?: 0f
    val confidence = confidenceBase.coerceIn(0f, 1f)
    val detected = confidence >= options.minConfidence && corners != null
    return DetectionReport(
      detected = detected,
      confidence = confidence,
      blurScore = blurScore,
      brightness = brightness,
      stability = if (corners != null) 1f else 0f,
      locked = detected,
      width = width,
      height = height,
      bounds = component?.bounds,
      corners = corners,
    )
  }
}

class DocumentScannerPackage : ReactPackage {
  companion object {
    @Volatile private var registered = false
  }

  override fun createNativeModules(reactContext: ReactApplicationContext): List<com.facebook.react.bridge.NativeModule> {
    if (!registered) {
      registered = true
      FrameProcessorPluginRegistry.addFrameProcessorPlugin(PLUGIN_NAME) { proxy, options ->
        DocumentScannerFrameProcessorPlugin(proxy, options)
      }
    }
    return listOf(DocumentScannerModule(reactContext))
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
