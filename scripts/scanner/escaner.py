"""
Prototipo del escáner de documentos de PyroHorns (algoritmo propio, escrito desde cero con OpenCV, Apache-2.0).
Se valida aquí con fotos sintéticas y se pasa 1:1 a Kotlin (`PyroHornsScanner.kt`, misma versión de OpenCV: 4.12).
Técnicas conocidas de los escáneres (detección por bordes y por brillo, ajuste a un cuadrilátero, enderezado por homografía,
normalización del fondo para quitar sombras y manchas, umbral adaptativo); la combinación y los umbrales son propios.
"""
import cv2
import numpy as np

DETECT_SIDE = 640  # los bordes se buscan en una copia chica: rápido y sin ruido fino


def order_points(pts):
    """Esquinas en el orden arriba-izq, arriba-der, abajo-der, abajo-izq."""
    pts = np.array(pts, dtype=np.float32).reshape(4, 2)
    s = pts.sum(axis=1)
    d = np.diff(pts, axis=1).ravel()
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)], pts[np.argmax(s)], pts[np.argmax(d)]], dtype=np.float32)


def _angle_score(quad):
    """1 si los cuatro ángulos son rectos; baja a 0 al deformarse (perspectiva fuerte o figura rara)."""
    score = 1.0
    for i in range(4):
        a, b, c = quad[i - 1], quad[i], quad[(i + 1) % 4]
        v1, v2 = a - b, c - b
        cos = abs(np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-9))
        score = min(score, 1.0 - min(1.0, cos / 0.8))
    return max(0.0, score)


def _candidates(mask, area_min, area_max):
    out = []
    contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    for c in sorted(contours, key=cv2.contourArea, reverse=True)[:8]:
        area = cv2.contourArea(c)
        if area < area_min or area > area_max:
            continue
        hull = cv2.convexHull(c)
        peri = cv2.arcLength(hull, True)
        for eps in (0.02, 0.03, 0.045):
            approx = cv2.approxPolyDP(hull, eps * peri, True)
            if len(approx) == 4 and cv2.isContourConvex(approx):
                out.append(approx.reshape(4, 2).astype(np.float32))
                break
        else:
            # Sin cuadrilátero limpio (esquina doblada, mano encima): el rectángulo mínimo que lo contiene.
            out.append(cv2.boxPoints(cv2.minAreaRect(hull)).astype(np.float32))
    return out


def _support(edge_map, quad):
    """Qué parte del contorno propuesto cae sobre bordes nítidos: el canto de un papel los tiene; el límite de una sombra, no."""
    h, w = edge_map.shape
    hit = total = 0
    for i in range(4):
        a, b = quad[i], quad[(i + 1) % 4]
        for t in np.linspace(0.05, 0.95, 40):
            x, y = a + (b - a) * t
            xi, yi = int(round(min(w - 1, max(0, x)))), int(round(min(h - 1, max(0, y))))
            total += 1
            hit += 1 if edge_map[yi, xi] else 0
    return hit / max(1, total)


def detect(img, min_area=0.06):
    """Devuelve (esquinas ordenadas en píxeles de la imagen, encontrado, confianza 0..1). `min_area`: lo mínimo que ocupa el papel (una credencial: 0,03)."""
    h, w = img.shape[:2]
    k = DETECT_SIDE / max(h, w)
    small = cv2.resize(img, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA) if k < 1 else img.copy()
    k = small.shape[1] / w
    sh, sw = small.shape[:2]
    area = sh * sw
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    masks = []
    # 1) bordes: umbrales sacados de la fuerza de los bordes de esta foto (sirve con luz fuerte o tenue y papel claro sobre mesa clara)
    gx = cv2.Sobel(blur, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(blur, cv2.CV_32F, 0, 1, ksize=3)
    mag = cv2.magnitude(gx, gy)
    hi = float(max(30.0, np.percentile(mag, 93)))
    edges = cv2.Canny(blur, 0.4 * hi / 4, hi / 4)
    edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5)), iterations=2)
    sharp = cv2.dilate(cv2.Canny(blur, 0.5 * hi / 4, hi / 4), np.ones((5, 5), np.uint8))
    masks.append(edges)
    # 1b) lo que no se parece a lo que hay en el borde de la foto (la mesa): el papel suele estar al centro
    lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB).astype(np.float32)
    band = max(3, int(0.04 * min(sh, sw)))
    ring = np.concatenate([lab[:band].reshape(-1, 3), lab[-band:].reshape(-1, 3), lab[:, :band].reshape(-1, 3), lab[:, -band:].reshape(-1, 3)])
    table = np.median(ring, axis=0)
    dist = np.linalg.norm(lab - table, axis=2)
    dist8 = np.clip(dist * (255.0 / max(30.0, float(np.percentile(dist, 99)))), 0, 255).astype(np.uint8)
    _, far = cv2.threshold(cv2.GaussianBlur(dist8, (7, 7), 0), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    masks.append(cv2.morphologyEx(far, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9)), iterations=2))
    # 2) el papel es más claro que lo que lo rodea (Otsu y también la versión local)
    _, otsu = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    masks.append(cv2.morphologyEx(otsu, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9)), iterations=2))
    # 3) poca saturación y mucho brillo (papel blanco sobre mesa de color)
    hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
    pale = cv2.inRange(hsv, (0, 0, 120), (180, 70, 255))
    masks.append(cv2.morphologyEx(pale, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)))
    # Primero solo los contornos con bordes nítidos (un papel); si no hay ninguno, se acepta lo mejor que haya.
    best, best_score = None, 0.0
    for need in (0.4, 0.0):
        for m in masks:
            for quad in _candidates(m, min_area * area, 0.92 * area):
                quad = order_points(quad)
                a = cv2.contourArea(quad) / area
                rect = _angle_score(quad)
                support = _support(sharp, quad)
                # Lo que toca el borde de la foto vale menos (el papel suele quedar entero dentro); la foto entera no es un papel.
                margin = 3
                touching = sum(1 for p in quad if p[0] < margin or p[1] < margin or p[0] > sw - 1 - margin or p[1] > sh - 1 - margin)
                if touching >= 3 or support < need:
                    continue
                score = a * (0.35 + 0.65 * rect) * (1.0 - 0.15 * touching) * (0.25 + 0.75 * support)
                if score > best_score:
                    best, best_score = quad, score
        if best is not None:
            break
    if best is None or best_score < min_area * 0.8:
        inset = 0.04
        quad = np.array([[inset * w, inset * h], [(1 - inset) * w, inset * h], [(1 - inset) * w, (1 - inset) * h], [inset * w, (1 - inset) * h]], dtype=np.float32)
        return quad, False, 0.0
    quad = order_points(best / k)
    # Afinar cada esquina en la imagen grande.
    return quad, True, float(min(1.0, best_score * 1.6))


def target_size(quad, max_side=2400):
    tl, tr, br, bl = quad
    w = max(np.linalg.norm(tr - tl), np.linalg.norm(br - bl))
    h = max(np.linalg.norm(bl - tl), np.linalg.norm(br - tr))
    k = min(1.0, max_side / max(w, h))
    return max(32, int(round(w * k))), max(32, int(round(h * k)))


def warp(img, quad):
    w, h = target_size(quad)
    dst = np.array([[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]], dtype=np.float32)
    M = cv2.getPerspectiveTransform(np.array(quad, dtype=np.float32), dst)
    return cv2.warpPerspective(img, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def _background(channel):
    """El «papel sin tinta»: se borra el texto con un cierre grande y se alisa. Se calcula en chico (rápido) y se estira."""
    h, w = channel.shape
    k = 1.0 / max(1, round(max(h, w) / 480))
    small = cv2.resize(channel, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    size = max(5, int(round(min(small.shape) / 14)) | 1)
    bg = cv2.dilate(small, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size)))
    bg = cv2.medianBlur(bg, 2 * (size // 2) + 1)
    bg = cv2.GaussianBlur(bg, (0, 0), size / 2)
    return cv2.resize(bg, (w, h), interpolation=cv2.INTER_LINEAR)


def flatten(img):
    """Quita sombras y manchas del fondo dividiendo por el papel estimado (por canal para conservar el color)."""
    out = np.empty_like(img)
    for i in range(3):
        bg = _background(img[:, :, i]).astype(np.float32)
        out[:, :, i] = np.clip(img[:, :, i].astype(np.float32) / np.maximum(bg, 1) * 255.0, 0, 255).astype(np.uint8)
    return out


def _stretch(img, lo=1.0, hi=99.0, floor=0.0):
    """Blanco bien blanco y tinta bien oscura: se estira entre dos percentiles."""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    a, b = np.percentile(g[:: max(1, g.shape[0] // 400), :: max(1, g.shape[1] // 400)], [lo, hi])
    b = max(b, a + 40)
    f = np.clip((img.astype(np.float32) - a) * (255.0 / (b - a)), 0, 255)
    return f.astype(np.uint8)


def _sharpen(img, amount=0.6):
    blur = cv2.GaussianBlur(img, (0, 0), 1.2)
    return cv2.addWeighted(img, 1 + amount, blur, -amount, 0)


def enhance(img, mode):
    """Filtros: original, magic (color limpio, como «Mágico»), vivid (color intenso), gray, bw (blanco y negro), recibo (alto contraste)."""
    if mode == 'original':
        return img
    flat = flatten(img)
    if mode == 'magic':
        out = _sharpen(_stretch(flat, 0.5, 97.0), 0.5)
        hsv = cv2.cvtColor(out, cv2.COLOR_BGR2HSV).astype(np.float32)
        hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 1.15, 0, 255)
        return cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)
    if mode == 'vivid':
        out = _sharpen(_stretch(flat, 1.0, 96.0), 0.4)
        hsv = cv2.cvtColor(out, cv2.COLOR_BGR2HSV).astype(np.float32)
        hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 1.4, 0, 255)
        return cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)
    gray = cv2.cvtColor(flat, cv2.COLOR_BGR2GRAY)
    if mode == 'gray':
        g = _sharpen(_stretch(cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR), 0.5, 97.0), 0.5)
        return cv2.cvtColor(cv2.cvtColor(g, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
    if mode in ('bw', 'recibo'):
        g = cv2.GaussianBlur(gray, (0, 0), 0.8)
        block = max(15, int(min(gray.shape) / 24) | 1)
        c = 12 if mode == 'bw' else 8
        bw = cv2.adaptiveThreshold(g, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, block, c)
        if mode == 'bw':
            bw = cv2.morphologyEx(bw, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))  # puntitos de ruido
        return cv2.cvtColor(bw, cv2.COLOR_GRAY2BGR)
    return img


# ---- Firmas y huellas: la tinta de una foto, sin fondo (PNG transparente) ----

TINTS = {'negro': (25, 25, 30), 'azul': (150, 55, 15)}  # BGR


def extract_seal(img, tint='original', sensitivity=1.0):
    """Foto de una firma o una huella entintada sobre papel → BGRA recortado a la tinta. `tint`: original, negro o azul."""
    flat = flatten(img)
    g = cv2.GaussianBlur(cv2.cvtColor(flat, cv2.COLOR_BGR2GRAY), (0, 0), 0.7)
    dark = (255 - g).astype(np.float32)
    # El «ruido de fondo» se mide en lo que no es tinta; desde ahí empieza a verse y se llega a opaco con la tinta más oscura.
    med = float(np.median(dark))
    mad = float(np.median(np.abs(dark - med))) + 1e-3
    t0 = max(10.0, med + 4.0 * mad) / max(0.25, sensitivity)
    t1 = max(t0 + 35.0, float(np.percentile(dark, 99.6)))
    alpha = np.clip((dark - t0) / (t1 - t0), 0, 1)
    # Se quitan puntitos sueltos (polvo del papel) que no forman un trazo.
    mask = (alpha > 0.3).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    keep = np.zeros(n, bool)
    min_area = max(6, int(0.00002 * mask.size))
    for i in range(1, n):
        keep[i] = stats[i, cv2.CC_STAT_AREA] >= min_area
    alpha = alpha * cv2.dilate(keep[labels].astype(np.uint8), np.ones((3, 3), np.uint8))
    if alpha.max() <= 0:
        return None
    if tint in TINTS:
        color = np.array(TINTS[tint], np.float32)
    else:
        strong = alpha > 0.7
        color = np.median(flat[strong].reshape(-1, 3), axis=0).astype(np.float32) if strong.any() else np.array(TINTS['negro'], np.float32)
        color = np.minimum(color, 170)  # la tinta no queda lavada
    out = np.zeros((*alpha.shape, 4), np.uint8)
    out[..., :3] = color.astype(np.uint8)
    out[..., 3] = (alpha * 255).astype(np.uint8)
    ys, xs = np.where(alpha > 0.15)
    pad = int(0.04 * max(out.shape[:2]))
    y0, y1 = max(0, ys.min() - pad), min(out.shape[0], ys.max() + pad + 1)
    x0, x1 = max(0, xs.min() - pad), min(out.shape[1], xs.max() + pad + 1)
    return out[y0:y1, x0:x1]


def stamp(page, seal, x, y, width):
    """Pega el sello (BGRA) en la página: `x`,`y` = centro y `width` = ancho, los tres como fracción de la página."""
    h, w = page.shape[:2]
    sw = max(4, int(round(width * w)))
    sh = max(4, int(round(seal.shape[0] * sw / seal.shape[1])))
    s = cv2.resize(seal, (sw, sh), interpolation=cv2.INTER_AREA)
    cx, cy = int(round(x * w)), int(round(y * h))
    x0, y0 = cx - sw // 2, cy - sh // 2
    X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(w, x0 + sw), min(h, y0 + sh)
    if X0 >= X1 or Y0 >= Y1:
        return page
    s = s[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]
    a = s[..., 3:4].astype(np.float32) / 255.0
    roi = page[Y0:Y1, X0:X1].astype(np.float32)
    page = page.copy()
    page[Y0:Y1, X0:X1] = np.clip(s[..., :3] * a + roi * (1 - a), 0, 255).astype(np.uint8)
    return page
