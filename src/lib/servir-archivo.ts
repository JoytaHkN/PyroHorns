/**
 * P130: prestar UN archivo del teléfono a la tele por la red local. Un proceso de Python (uno solo, cuenta como un proceso) que
 * responde únicamente a una dirección con clave al azar, con soporte de rangos para que el reproductor pueda adelantar, y se apaga
 * solo a los N minutos. Nada más de la carpeta es visible. La tele lo abre con su reproductor (`abrirVideoTvScript`).
 */
export const PUERTO_SERVIDOR = 8899;
export const MINUTOS_SERVIDOR = 180;

const PY = String.raw`import http.server, socketserver, sys, os, socket, urllib.parse, threading, mimetypes
ruta, token, puerto, minutos = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
nombre = os.path.basename(ruta)
tam = os.path.getsize(ruta)
mime = mimetypes.guess_type(ruta)[0] or 'application/octet-stream'
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_HEAD(self): self.enviar(False)
    def do_GET(self): self.enviar(True)
    def enviar(self, cuerpo):
        if urllib.parse.unquote(self.path.split('?')[0]) != '/%s/%s' % (token, nombre):
            self.send_error(404); return
        ini, fin, code = 0, tam - 1, 200
        r = self.headers.get('Range')
        if r and r.startswith('bytes='):
            a, _, b = r[6:].partition('-')
            try:
                if a == '': ini = max(0, tam - int(b))
                else:
                    ini = int(a)
                    if b: fin = int(b)
            except ValueError:
                self.send_error(416); return
            fin = min(fin, tam - 1)
            if ini > fin or ini >= tam:
                self.send_response(416); self.send_header('Content-Range', 'bytes */%d' % tam); self.end_headers(); return
            code = 206
        self.send_response(code)
        self.send_header('Content-Type', mime)
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(fin - ini + 1))
        if code == 206: self.send_header('Content-Range', 'bytes %d-%d/%d' % (ini, fin, tam))
        self.end_headers()
        if not cuerpo: return
        with open(ruta, 'rb') as f:
            f.seek(ini); resto = fin - ini + 1
            while resto > 0:
                b = f.read(min(65536, resto))
                if not b: break
                try: self.wfile.write(b)
                except (BrokenPipeError, ConnectionResetError): return
                resto -= len(b)
class S(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True
def mi_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1)); return s.getsockname()[0]
    except Exception:
        return '127.0.0.1'
    finally:
        s.close()
srv = S(('0.0.0.0', puerto), H)
print('URL:http://%s:%d/%s/%s' % (mi_ip(), puerto, token, urllib.parse.quote(nombre)), flush=True)
threading.Timer(minutos * 60, lambda: os._exit(0)).start()
srv.serve_forever()
`;

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export const tokenValido = (t: string): boolean => /^[a-f0-9]{16,64}$/.test(t);
export const rutaServibleValida = (r: string): boolean => r.startsWith('/') && !r.includes('\0') && !r.includes('/../') && r.length < 600;

/** Deja el servidor andando en primer plano de su trabajo (se detiene cancelándolo). Imprime `URL:http://ip:puerto/clave/archivo`. */
export function servirArchivoScript(ruta: string, token: string, puerto = PUERTO_SERVIDOR, minutos = MINUTOS_SERVIDOR): string {
  if (!rutaServibleValida(ruta)) throw new Error('Ruta de archivo no válida.');
  if (!tokenValido(token)) throw new Error('Clave no válida.');
  if (!(puerto >= 1024 && puerto <= 65535) || !(minutos >= 1 && minutos <= 1440)) throw new Error('Puerto o duración no válidos.');
  return [
    'command -v python3 >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq python3-minimal >/dev/null 2>&1; }',
    // El nombre nunca aparece entero en el texto del script: así `pkill -f` no encuentra al propio shell que lo contiene.
    'F=/tmp/ph-servir',
    'pkill -f "[p]h-servir[.]py" 2>/dev/null; sleep 0.3',
    `cat > "$F.py" <<'PH_PY'\n${PY}PH_PY`,
    `exec python3 "$F.py" ${q(ruta)} ${token} ${puerto} ${minutos}`,
  ].join('\n');
}

/** La dirección que imprimió el servidor. */
export const leerUrlServidor = (out: string): string | null => /^URL:(http:\/\/[\d.]+:\d+\/[a-f0-9]+\/\S+)\s*$/m.exec(out)?.[1] ?? null;

/** Hay que detener el servidor de antes (otro archivo o ya no se quiere). */
export const pararServidorScript = (): string => 'pkill -f "[p]h-servir[.]py" 2>/dev/null; echo PARADO';
