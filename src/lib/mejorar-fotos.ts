/**
 * «Mejorar fotos» (dentro de Fotos pro): luz y color, quitar ruido (SCUNet), más nitidez (Real-ESRGAN ×4 reducido de vuelta al
 * tamaño original, o sea «×1») y restaurar caras (GFPGAN v1.4 con detección de facexlib). Todo local; los pesos se verifican con SHA-256.
 * Lo que hace el modelo con caras y detalle es una reconstrucción: puede cambiar rasgos finos. Versiones y licencias: THIRD_PARTY_NOTICES.md.
 */
export type MejorarPaso = 'luz' | 'ruido' | 'nitidez' | 'caras';

export const MEJORAR_PASOS: { id: MejorarPaso; label: string; what: string }[] = [
  { id: 'luz', label: 'Luz y color', what: 'Estira el contraste, aclara sombras y equilibra el color (rápido).' },
  { id: 'ruido', label: 'Quitar ruido', what: 'Limpia el grano con SCUNet (más lento).' },
  { id: 'nitidez', label: 'Más nitidez', what: 'Real-ESRGAN: recupera detalle sin agrandar la foto (lento).' },
  { id: 'caras', label: 'Restaurar caras', what: 'GFPGAN rehace caras borrosas; puede cambiar rasgos finos.' },
];

/** Qué viene marcado de entrada. */
export const MEJORAR_DEFAULT: MejorarPaso[] = ['luz', 'ruido', 'nitidez', 'caras'];

export const SCUNET_URL = 'https://github.com/cszn/KAIR/releases/download/v1.0/scunet_color_real_psnr.pth';
export const SCUNET_SHA256 = 'fa78899ba2caec9d235a900e91d96c689da71c42029230c2028b00f09f809c2e';
export const GFPGAN_URL = 'https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth';
export const GFPGAN_SHA256 = 'e2cd4703ab14f4d01fd1383a8a8b266f9a5833dacee8e6a79d3bf21a1b6be5ad';
export const FACEXLIB_VERSION = '0.3.0';

/** Solo los pasos conocidos, en el orden en que se aplican; sin ninguno, ninguna mejora. */
export function pasosArg(pasos: readonly string[] | undefined): string {
  const want = new Set(pasos ?? MEJORAR_DEFAULT);
  return MEJORAR_PASOS.filter((p) => want.has(p.id)).map((p) => p.id).join(',');
}

/** Programa que mejora una carpeta de fotos. Argumentos: entrada salida pesos_scunet pesos_esrgan pesos_gfpgan pasos. */
export const MEJORAR_SCRIPT = `import sys, os, glob
import numpy as np
from PIL import Image

src, dst, w_scunet, w_esrgan, w_gfpgan, pasos = sys.argv[1:7]
pasos = set(p for p in pasos.split(',') if p)
TILE, PAD = 256, 16
_models = {}
_torch = None


def torch_():
    global _torch
    if _torch is None:
        import torch
        _torch = torch
    return _torch


def device():
    return 'cuda' if torch_().cuda.is_available() else 'cpu'


def model_of(path):
    if path not in _models:
        from spandrel import ModelLoader
        _models[path] = ModelLoader().load_from_file(path).to(device()).eval()
    return _models[path]


def luz(img):
    a = np.asarray(img.convert('RGB'), dtype=np.float32)
    lo = np.percentile(a, 0.5, axis=(0, 1))
    hi = np.percentile(a, 99.5, axis=(0, 1))
    stretched = (a - lo) / np.maximum(hi - lo, 1) * 255
    a = np.clip(a * 0.3 + stretched * 0.7, 0, 255)
    mean = a.reshape(-1, 3).mean(0)
    a = np.clip(a * np.clip(mean.mean() / np.maximum(mean, 1), 0.92, 1.08), 0, 255)
    bright = max(float(a.mean()) / 255, 0.05)
    gamma = min(1.0, max(0.7, float(np.log(0.45) / np.log(bright))))
    a = 255 * (a / 255) ** gamma
    return Image.fromarray(a.round().astype(np.uint8))


def tiled(model, img, back=False):
    """Pasa la foto por el modelo por teselas. Con back=True, cada tesela vuelve al tamaño original (nitidez sin agrandar)."""
    torch = torch_()
    dev = device()
    scale = int(model.scale)
    x = torch.from_numpy(np.asarray(img.convert('RGB'), dtype=np.float32) / 255).permute(2, 0, 1)[None].to(dev)
    h, w = x.shape[2], x.shape[3]
    k = 1 if back else scale
    out = torch.zeros(1, 3, h * k, w * k)
    with torch.no_grad():
        for y in range(0, h, TILE):
            for xx in range(0, w, TILE):
                y0, x0 = max(y - PAD, 0), max(xx - PAD, 0)
                y1, x1 = min(y + TILE + PAD, h), min(xx + TILE + PAD, w)
                t = model(x[:, :, y0:y1, x0:x1]).clamp(0, 1)
                if back and scale > 1:
                    t = torch.nn.functional.interpolate(t, size=(y1 - y0, x1 - x0), mode='area')
                t = t.cpu()
                cy, cx = (y - y0) * k, (xx - x0) * k
                ch, cw = min(TILE, h - y) * k, min(TILE, w - xx) * k
                out[:, :, y * k:y * k + ch, xx * k:xx * k + cw] = t[:, :, cy:cy + ch, cx:cx + cw]
    arr = (out[0].permute(1, 2, 0).numpy() * 255).round().astype(np.uint8)
    return Image.fromarray(arr)


_helper = None


def caras(img):
    """Restaura las caras con GFPGAN (facexlib las detecta, alinea y pega de vuelta). Sin caras, la foto queda igual."""
    global _helper
    torch = torch_()
    dev = device()
    from facexlib.utils.face_restoration_helper import FaceRestoreHelper
    if _helper is None:
        _helper = FaceRestoreHelper(1, face_size=512, crop_ratio=(1, 1), det_model='retinaface_resnet50', save_ext='png', use_parse=True, device=dev)
    model = model_of(w_gfpgan)
    bgr = np.asarray(img.convert('RGB'))[:, :, ::-1].copy()
    _helper.clean_all()
    _helper.read_image(bgr)
    if _helper.get_face_landmarks_5(only_center_face=False, eye_dist_threshold=5) == 0:
        return img
    _helper.align_warp_face()
    with torch.no_grad():
        for face in _helper.cropped_faces:
            t = torch.from_numpy(face[:, :, ::-1].copy()).float().div(255).permute(2, 0, 1)[None].to(dev)
            out = model(t).clamp(0, 1)[0].permute(1, 2, 0).cpu().numpy()
            _helper.add_restored_face((out * 255).round().astype(np.uint8)[:, :, ::-1].copy())
    _helper.get_inverse_affine(None)
    res = _helper.paste_faces_to_input_image()
    return Image.fromarray(res[:, :, ::-1].copy())


os.makedirs(dst, exist_ok=True)
for path in sorted(glob.glob(os.path.join(src, '*'))):
    if not path.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
        continue
    img = Image.open(path).convert('RGB')
    if 'luz' in pasos:
        img = luz(img)
    if 'ruido' in pasos:
        img = tiled(model_of(w_scunet), img)
    if 'caras' in pasos:
        try:
            img = caras(img)
        except Exception as e:
            print('@@aviso No se pudieron restaurar las caras: %s' % e, flush=True)
    if 'nitidez' in pasos:
        img = tiled(model_of(w_esrgan), img, back=True)
    name = os.path.splitext(os.path.basename(path))[0]
    img.save(os.path.join(dst, '%s_mejorada.png' % name))
    print('hecha', path, flush=True)
`;

/** Líneas de instalación (la primera vez); `uvenv`, `upip`, `$TORCH` y `$BASE` vienen del preludio. */
export function mejorarInstall(esrganUrl: string, esrganSha: string, spandrel: string): string[] {
  const get = (file: string, url: string, sha: string) => [
    `  [ -f "$BASE/modelos/${file}" ] || curl -fL --retry 8 -C - -o "$BASE/modelos/${file}" ${url}`,
    `  echo "${sha}  $BASE/modelos/${file}" | sha256sum -c - || { rm -f "$BASE/modelos/${file}"; exit 1; }`,
  ];
  return [
    'if [ ! -f "$BASE/mejorar/.listo" ]; then echo "@@instalando Mejorar fotos"',
    '  uvenv mejorar-env; upip mejorar-env $TORCH; upip mejorar-env spandrel==' + spandrel + ' pillow numpy',
    // Las caras son opcionales: si facexlib no se instala, las demás mejoras siguen funcionando.
    `  upip mejorar-env opencv-python-headless facexlib==${FACEXLIB_VERSION} || echo "@@aviso facexlib no se instaló: sin restaurar caras"`,
    '  mkdir -p "$BASE/mejorar" "$BASE/modelos"',
    ...get('scunet_color_real_psnr.pth', SCUNET_URL, SCUNET_SHA256),
    ...get('RealESRGAN_x4plus.pth', esrganUrl, esrganSha),
    ...get('GFPGANv1.4.pth', GFPGAN_URL, GFPGAN_SHA256),
    "  cat > \"$BASE/mejorar/mejorar.py\" <<'PYEOF'",
    ...MEJORAR_SCRIPT.split('\n'),
    'PYEOF',
    '  touch "$BASE/mejorar/.listo"; fi',
  ];
}

/** La orden que procesa la carpeta (el directorio de trabajo guarda los pesos que facexlib baja solo). */
export const mejorarExec = (entrada: string, salida: string, pasos: string): string =>
  `cd "$BASE/mejorar" && exec "$BASE/mejorar-env/bin/python" "$BASE/mejorar/mejorar.py" ${entrada} ${salida} "$BASE/modelos/scunet_color_real_psnr.pth" "$BASE/modelos/RealESRGAN_x4plus.pth" "$BASE/modelos/GFPGANv1.4.pth" ${pasos}`;
