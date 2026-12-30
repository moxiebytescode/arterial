# Inside Arterial

[Film 01](https://github.com/moxiebytescode/arterial/releases/tag/reel-1) contains the finished 58-second film and its stereo mix. The README links directly to that MP4. Keep the link pinned to this release until a new cut is public.

Run these commands from the repository root. The render scripts use `uv` and fetch the fonts on first use. Headless Ubuntu needs `libegl1` and `libgl1`.

```sh
uv run film/hero.py
uv run film/render.py --poster
uv run film/render.py --preview
```

The first two commands write the animated and still SVGs and the poster to `assets/`. The preview is a contact sheet at `/tmp/film-preview.jpg`.

To render the 4K picture and reuse the published mix with the same timing, run the following commands with FFmpeg installed.

```sh
uv run film/render.py film/picture.mp4
curl -fL https://github.com/moxiebytescode/arterial/releases/download/reel-1/arterial.mp4 -o film/reel-1.mp4
ffmpeg -i film/picture.mp4 -i film/reel-1.mp4 -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart film/remux.mp4
```

The original music and effects stems are outside the repository. If you change the scene timing, retime the mix before publishing.
