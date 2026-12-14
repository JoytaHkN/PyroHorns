"""Fotos sintéticas (papel con texto, manchas, sombra, perspectiva, mesa de madera o clara) para validar `escaner.py`."""
import sys
import cv2
import numpy as np
import escaner

rng = np.random.default_rng(7)
WORDS = ['Contrato', 'redes', 'Seguridad', 'informe', 'Factura', 'total', 'cliente', 'firewall', 'Examen', 'unidad', 'DNS', 'Servidor', 'clave', 'acceso']


def paper(w=1100, h=1500, id_card=False):
    if id_card:
        w, h = 1000, 630
    img = np.full((h, w, 3), (238, 240, 242), np.uint8)
    for y in range(80, h - 60, 46 if not id_card else 52):
        x = 70
        while x < w - 200:
            word = WORDS[rng.integers(len(WORDS))]
            (tw, _), _ = cv2.getTextSize(word, cv2.FONT_HERSHEY_SIMPLEX, 0.9, 2)
            cv2.putText(img, word, (x, y), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (40, 40, 45), 2, cv2.LINE_AA)
            x += tw + 28
    for _ in range(5):  # manchas de café / dedos
        cv2.circle(img, (int(rng.integers(100, w - 100)), int(rng.integers(100, h - 100))), int(rng.integers(30, 90)), (200, 210, 215), -1)
    img = cv2.GaussianBlur(img, (0, 0), 1.0)
    return img


def scene(kind='madera', id_card=False, shadow=True, tilt=0.12):
    doc = paper(id_card=id_card)
    H, W = 1600, 1200
    if kind == 'madera':
        bg = np.full((H, W, 3), (40, 70, 110), np.uint8)
        for i in range(0, H, 9):
            cv2.line(bg, (0, i), (W, i + int(rng.integers(-3, 3))), (35 + int(rng.integers(0, 25)), 62 + int(rng.integers(0, 25)), 100 + int(rng.integers(0, 25))), 3)
    elif kind == 'clara':  # papel blanco sobre mesa clara: lo difícil
        bg = np.full((H, W, 3), (205, 208, 212), np.uint8)
    else:
        bg = np.full((H, W, 3), (35, 35, 38), np.uint8)
    dh, dw = doc.shape[:2]
    sx = 0.62 if not id_card else 0.5
    src = np.float32([[0, 0], [dw, 0], [dw, dh], [0, dh]])
    cx, cy = W / 2, H / 2
    ww, hh = W * sx, (W * sx) * dh / dw
    jitter = lambda: rng.uniform(-tilt, tilt) * W * 0.25
    dst = np.float32([[cx - ww / 2 + jitter(), cy - hh / 2 + jitter()], [cx + ww / 2 + jitter(), cy - hh / 2 + jitter()], [cx + ww / 2 + jitter(), cy + hh / 2 + jitter()], [cx - ww / 2 + jitter(), cy + hh / 2 + jitter()]])
    M = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(doc, M, (W, H), borderMode=cv2.BORDER_TRANSPARENT, dst=bg.copy())
    mask = cv2.warpPerspective(np.full((dh, dw), 255, np.uint8), M, (W, H))
    photo = bg.copy()
    photo[mask > 0] = warped[mask > 0]
    if shadow:  # luz que cae de un lado y una sombra de la mano
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        light = 0.55 + 0.45 * (1 - xx / W) * (0.7 + 0.3 * (1 - yy / H))
        band = np.exp(-(((xx - 0.6 * W) + 0.5 * (yy - 0.4 * H)) ** 2) / (2 * 120 ** 2))
        light = light * (1 - 0.45 * band)
        photo = np.clip(photo.astype(np.float32) * light[..., None], 0, 255).astype(np.uint8)
    noise = rng.normal(0, 4, photo.shape)
    photo = np.clip(photo + noise, 0, 255).astype(np.uint8)
    return photo, dst


def corner_error(found, truth):
    f = escaner.order_points(found)
    t = escaner.order_points(truth)
    return float(np.max(np.linalg.norm(f - t, axis=1)))


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/scan-out'
    import os
    os.makedirs(out, exist_ok=True)
    bad = 0
    for kind in ('madera', 'clara', 'oscura'):
        for id_card in (False, True):
            for shadow in (True, False):
                photo, truth = scene(kind, id_card, shadow)
                quad, ok, conf = escaner.detect(photo, 0.03 if id_card else 0.06)
                err = corner_error(quad, truth)
                flag = 'OK ' if (ok and err < 25) else 'MAL'
                if flag == 'MAL':
                    bad += 1
                print(f'{flag} {kind:7} {"ID " if id_card else "doc"} sombra={int(shadow)} error_esquina={err:6.1f}px confianza={conf:.2f}')
                name = f'{kind}-{"id" if id_card else "doc"}-{int(shadow)}'
                vis = photo.copy()
                cv2.polylines(vis, [quad.astype(np.int32)], True, (0, 255, 0), 6)
                cv2.imwrite(f'{out}/{name}-detect.jpg', cv2.resize(vis, None, fx=0.4, fy=0.4))
                if shadow and kind != 'oscura':
                    page = escaner.warp(photo, quad)
                    for mode in ('original', 'magic', 'gray', 'bw'):
                        cv2.imwrite(f'{out}/{name}-{mode}.jpg', cv2.resize(escaner.enhance(page, mode), None, fx=0.5, fy=0.5))
    print('fallos:', bad)
