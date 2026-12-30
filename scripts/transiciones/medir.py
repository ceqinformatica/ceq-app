"""Lee cada video y escribe, cuadro por cuadro, cuánto cambió la imagen. Resume demora, duración y huecos."""
import subprocess, glob, json
AN, AL = 108, 240
for v in sorted(glob.glob('salida/*.mp4')):
    t = [float(x) for x in subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', v], capture_output=True, text=True).stdout.replace(',', '').split()]
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', v, '-fps_mode', 'passthrough', '-vf', f'scale={AN}:{AL}', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
    n = AN * AL; c = [r[i:i + n] for i in range(0, len(r) - n + 1, n)]
    d = [0] + [sum(1 for a, b in zip(c[i - 1][::3], c[i][::3]) if abs(a - b) > 6) / (n / 3) * 100 for i in range(1, len(c))]
    m = [(t[i], d[i]) for i in range(min(len(t), len(d))) if d[i] > .15]
    if not m: print(v, 'sin movimiento'); continue
    huecos = [round((m[i][0] - m[i - 1][0]) * 1000) for i in range(1, len(m))]
    print('VIDEO', v.split('/')[1][:-4], 'cambios', len(m), 'ms', round((m[-1][0] - m[0][0]) * 1000), 'hueco mayor', max(huecos or [0]))
    print('   ', ' '.join(f'{round((a - m[0][0]) * 1000)}:{b:.0f}' if b >= 1 else f'{round((a - m[0][0]) * 1000)}:.' for a, b in m))
