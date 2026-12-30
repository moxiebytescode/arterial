# Inside Arterial

The 4K master contains the finished 58-second film and its stereo mix. The README poster opens the [browser edition](https://moxiebytescode.github.io/arterial/inside-arterial.mp4) on GitHub Pages. Keep `inside-arterial.mp4` at the root of `gh-pages` when publishing the desktop.

Run these commands from the repository root. The render scripts use `uv` and fetch the fonts on first use. Headless Ubuntu needs `libegl1` and `libgl1`.

```sh
uv run film/hero.py
uv run film/render.py --poster
uv run film/render.py --preview
```

The first two commands write the animated and still SVGs and the poster to `assets/`. The preview is a contact sheet at `/tmp/film-preview.jpg`.

To render the 4K picture and reuse the existing mix with the same timing, save the original film as `film/published.mp4` and run these commands with FFmpeg installed.

```sh
uv run film/render.py film/picture.mp4
ffmpeg -i film/picture.mp4 -i film/published.mp4 -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart film/remux.mp4
```

The original music and effects stems are outside the repository. If you change the scene timing, retime the mix before publishing.

To make the smaller copy for browser playback from the published film, run

```sh
ffmpeg -i film/published.mp4 -vf 'fps=30,scale=1280:720:flags=lanczos' -c:v libx264 -preset slow -crf 18 -c:a aac -b:a 128k -movflags +faststart film/inside-arterial.mp4
```
