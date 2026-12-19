"""Offline signature film. Build from the original paintings and score, without the animal layers."""
import argparse
from pathlib import Path
import subprocess
import moderngl as gl
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PLATES = ROOT / "film/plates"
OUT = ROOT / "previews.local"
GATES = {"desktop": (1920, 1080), "mobile": (1080, 2400)}
SHOTS = [0, 24, 36, 58, 73, 81, 86, 93, 106, 136, 157, 175, 194, 213, 234, 240]


def renderer(width, height):
    context = gl.create_standalone_context()
    prog = context.program(vertex_shader="""#version 330
        void main() {
            vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
            gl_Position = vec4(p * 2. - 1., 0., 1.);
        }
    """, fragment_shader=Path(__file__).with_name("orrery.frag").read_text())
    vao = context.vertex_array(prog, [])
    buffer = context.simple_framebuffer((width, height), components=3)
    buffer.use()
    prog["size"].value = width, height
    textures = []
    for unit, (key, path) in enumerate([
        ("paper", PLATES / "silk.png"),
        ("night", PLATES / ("night-portrait.png" if width < height else "night.png")),
        ("ink", PLATES / "signature.png"),
    ]):
        with Image.open(path) as source:
            plane = source.getchannel("A") if key == "ink" else source.convert("RGB")
            tex = context.texture(plane.size, len(plane.getbands()), plane.tobytes())
        tex.build_mipmaps()
        tex.repeat_x = tex.repeat_y = False
        tex.use(unit)
        prog[key].value = unit
        textures.append(tex)
    # Framebuffer rows are read bottom first. The shader uses that as the top of the picture.
    def draw(frame):
        prog["f"].value = frame
        vao.render(gl.TRIANGLES, vertices=3)
        return buffer.read(components=3, alignment=1)
    return draw


def preview(layout):
    w, h = GATES[layout]
    w, h = w // 4, h // 4
    draw = renderer(w, h)
    sheet = Image.new("RGB", (w * 4, h * 4))
    for index, frame in enumerate(SHOTS):
        sheet.paste(Image.frombytes("RGB", (w, h), draw(frame)), (index % 4 * w, index // 4 * h))
    sheet.save(OUT / (layout + "-frames.jpg"), quality=95)


def render(layout):
    w, h = GATES[layout]
    mobile = layout == "mobile"
    tablet = "tablet-portrait" if mobile else "tablet-landscape"
    crop = "1080:1584" if mobile else "1616:1080"
    draw = renderer(w, h)
    # Encode both native crops from the same RGB frames. No resizing or recompression.
    args = ["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{w}x{h}", "-r", "30", "-i", "pipe:0", "-i",
            str(PLATES / "signature-score.wav"), "-filter_threads", "2"]
    for variant in (layout, tablet):
        vf = f"crop={crop}," if variant == tablet else ""
        args.extend(["-map", "0:v", "-map", "1:a", "-vf",
                     vf + "tpad=stop_mode=clone:stop=59,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
                     "-c:v", "libx264", "-threads", "3", "-preset", "medium", "-crf", "15",
                     "-maxrate", "18000k", "-bufsize", "16000k", "-refs", "3", "-bf", "3",
                     "-x264-params", "slices=2:psy-rd=0.7,0.1:aq-strength=0.95",
                     "-profile:v", "high", "-level:v", "5.0" if variant == "mobile" else "4.1",
                     "-g", "48", "-force_key_frames", "0,1.2,2.4,3.2,4.8,5.6,6.4,8",
                     "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                     "-c:a", "aac", "-b:a", "224k", "-ar", "48000", "-movflags", "+faststart",
                     str(OUT / f"intro-{variant}.mp4")])
    with subprocess.Popen(args, stdin=subprocess.PIPE) as encoder:
        for frame in range(241):
            encoder.stdin.write(draw(frame))
            if frame % 60 == 0:
                print(layout, frame, flush=True)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Film encode failed")


if __name__ == "__main__":
    options = argparse.ArgumentParser()
    options.add_argument("--preview", action="store_true")
    args = options.parse_args()
    OUT.mkdir(exist_ok=True)
    for layout in GATES:
        (preview if args.preview else render)(layout)
