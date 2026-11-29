# Icono de vidrio (P42): el ibex dentro de una esfera de cristal, con canto brillante, reflejo y un resplandor fuego.
# Uso: python3 scripts/make-icon.py (desde la raíz del repo; necesita Pillow).
from PIL import Image, ImageDraw, ImageFilter, ImageChops
S = 1024
# El dibujo entero, algo más pequeño y fundido con el color de su propio fondo para que el aro no lo corte.
src = Image.open('assets/brand/ibex-dark.jpg').convert('RGB').crop((34, 30, 312, 308))
tile = src.getpixel((250, 245))
W = 720
piece = src.resize((W, W), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2, percent=70))
soft = Image.new('L', (W, W), 0)
ImageDraw.Draw(soft).rounded_rectangle([56, 56, W - 56, W - 56], radius=220, fill=255)
soft = soft.filter(ImageFilter.GaussianBlur(34))
art = Image.new('RGB', (S, S), tile)
art.paste(piece, ((S - W) // 2 - 6, (S - W) // 2 + 6), soft)

def disc(radius, blur=0):
    m = Image.new('L', (S * 2, S * 2), 0)
    ImageDraw.Draw(m).ellipse([S - radius * 2, S - radius * 2, S + radius * 2, S + radius * 2], fill=255)
    m = m.resize((S, S), Image.LANCZOS)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m

def layer(color, mask, alpha=1.0):
    out = Image.new('RGBA', (S, S), color + (0,))
    out.putalpha(mask.point(lambda v: int(v * alpha)))
    return out

R = 430
canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
# resplandor fuego, abajo
glow = ImageChops.offset(disc(R + 6, 38), 0, 22)
canvas.alpha_composite(layer((255, 96, 40), ImageChops.subtract(glow, disc(R)), 0.75))
inside = disc(R)
canvas.paste(art, (0, 0), inside)
# sombra interior: grosor del cristal
canvas.alpha_composite(layer((0, 0, 0), ImageChops.multiply(ImageChops.invert(disc(R - 70, 40)), inside), 0.55))
# canto: línea fina clara y un segundo aro
ring = ImageChops.subtract(disc(R), disc(R - 7))
grad = Image.linear_gradient('L').resize((S, S))
canvas.alpha_composite(layer((255, 255, 255), ImageChops.multiply(ring, ImageChops.invert(grad).point(lambda v: 70 + v * 185 // 255))))
canvas.alpha_composite(layer((255, 170, 90), ImageChops.multiply(ring, grad), 0.9))
canvas.alpha_composite(layer((255, 255, 255), ImageChops.subtract(disc(R - 34, 2), disc(R - 39, 2)), 0.16))
# reflejo de ventana arriba a la izquierda y un punto
win = Image.new('L', (S, S), 0)
ImageDraw.Draw(win).ellipse([230, 150, 530, 232], fill=255)
win = win.rotate(34, center=(380, 191), resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(20))
canvas.alpha_composite(layer((255, 255, 255), ImageChops.multiply(win, inside), 0.42))
dot = Image.new('L', (S, S), 0)
ImageDraw.Draw(dot).ellipse([214, 292, 240, 318], fill=255)
canvas.alpha_composite(layer((255, 255, 255), dot.filter(ImageFilter.GaussianBlur(3)), 0.85))

canvas.save('assets/brand/orb-icon.png', optimize=True)
full = Image.new('RGBA', (S, S), (14, 14, 16, 255)); full.alpha_composite(canvas)
full.convert('RGB').save('assets/brand/app-icon.png', optimize=True)
# Icono adaptable de Android: el dibujo debe caber en el 66 % central.
small = canvas.resize((760, 760), Image.LANCZOS)
fg = Image.new('RGBA', (S, S), (0, 0, 0, 0)); fg.alpha_composite(small, (132, 132))
fg.save('assets/brand/adaptive-icon.png', optimize=True)
