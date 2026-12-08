---
name: making-reels-and-carousels
description: How to make a short video (reel) with render_video and a designed picture or swipeable carousel with render_image that people stop for, read without sound, and act on. Load before writing the page for either tool.
version: 1.0.0
metadata:
  hermes:
    tags: [agent-os, social, video, design]
    category: agent-os
---

# Making reels and carousels

You make both by writing one web page. `render_video` films it; `render_image` photographs it.
Neither costs anything per use, and the words come out exactly as you write them.

## Before you write the page

1. Call `brand_kit`. Use its colours, typefaces and logo. If none is saved, use a dark
   background, white text and one bright accent, and tell the owner once that they can save
   their brand kit in Chat.
2. Decide the one thing the viewer should remember, and the one thing they should do next.
   If you cannot say both in a sentence each, the piece is not ready to build.
3. Use only what the owner gave you or what you can see in the business's own records. Never
   invent a price, a number, a customer quote or a result.

## A reel (render_video)

- **Length:** 15 to 30 seconds unless the owner asks otherwise. Shape `tall`.
- **First frame:** the opening words are already on screen when the video starts. No fade in
  from an empty screen, no logo first. People decide in the first two or three seconds.
- **Opening words:** a problem the viewer already has, or a question they would answer yes to.
  Not the product's name.
- **Order:** the problem, then what solves it, then proof or how it works, then what to do next.
- **Works without sound:** every idea is on screen as text. Music is a bonus: set `music` to
  `upbeat` for promotions and announcements, `calm` for tips and quotes.
- **One idea per scene,** six words or fewer in the big line, on screen at least 2.5 seconds.
- **Safe area on a tall video:** keep words out of the top 12% and the bottom 20%, and 6% in
  from each side. Apps cover those edges with their own buttons.
- **Text size:** the big line 8 to 11vw, supporting text at least 4vw.
- **Last two seconds:** a steady end card with the logo or business name, what to do, and the
  website. Nothing moves in the final second.
- **Timing:** give each scene a start time in seconds and let CSS animations with
  `animation-delay` do the rest. Use `animation-fill-mode: both` so nothing flashes early.

### Reel skeleton

Each scene sits on top of the last and is shown for its own slice of time. Change the colours,
words, times and number of scenes; keep the structure.

```html
<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:100vw;height:100vh;overflow:hidden;background:#070f22;color:#fff;font-family:Inter,Arial,sans-serif}
.scene{position:absolute;inset:12vh 6vw 20vh;display:flex;flex-direction:column;justify-content:center;gap:3vh;
  opacity:0;animation:show var(--len) linear var(--at) both}
.scene.first{opacity:1;animation:hide .4s linear calc(var(--len) - .4s) both}
@keyframes show{0%{opacity:0}6%,94%{opacity:1}100%{opacity:0}}
@keyframes hide{to{opacity:0}}
.scene.last{animation:in .5s ease var(--at) both}
@keyframes in{from{opacity:0}to{opacity:1}}
h1{font-size:10vw;line-height:1.08;font-weight:800}
p{font-size:4.6vw;line-height:1.35;opacity:.85}
.accent{color:#25c9ee}
.rise{animation:rise .6s cubic-bezier(.2,.8,.2,1) calc(var(--at) + var(--d,0s)) both}
@keyframes rise{from{opacity:0;transform:translateY(4vh)}to{opacity:1;transform:none}}
.button{align-self:flex-start;background:#25c9ee;color:#04202a;font-weight:700;font-size:5vw;padding:2vh 6vw;border-radius:2vw}
</style></head><body>
<section class="scene first" style="--len:3.5s"><h1>Still doing this <span class="accent">by hand?</span></h1></section>
<section class="scene" style="--at:3.3s;--len:5s"><h1 class="rise">There is a <span class="accent">faster way.</span></h1>
  <p class="rise" style="--d:.4s">One line that says what it is.</p></section>
<section class="scene" style="--at:8.1s;--len:6s"><h1 class="rise">How it works</h1>
  <p class="rise" style="--d:.5s">1. First step</p><p class="rise" style="--d:1.2s">2. Second step</p><p class="rise" style="--d:1.9s">3. Third step</p></section>
<section class="scene last" style="--at:13.9s"><h1>Business name</h1><p>What to do next.</p><div class="button">example.com</div></section>
</body></html>
```

That page is 18 seconds: the last scene starts at 13.9 and holds. Pass `seconds: 18`.

## A carousel (render_image)

- **Shape:** `portrait`, which takes the most room in a feed. Five to eight slides.
- **Slide 1** is the reason to swipe: a bold claim, a surprising number, or a question. Big.
- **One idea per slide,** a headline of eight words or fewer and at most two short lines under it.
- **Show progress** on every slide (2 / 6) and a "Swipe" cue on all but the last.
- **Same layout on every slide:** logo or name at the top, the words in the middle, progress at
  the bottom. Only the words change.
- **Last slide:** what to do next, and the website.
- **Each slide is an element with class `slide`, exactly 100vw wide and 100vh tall,** one after
  another down the page. Each becomes one picture, in order. Ten at most.
- A single picture (a quote card, an announcement) is the same page with one slide.

### Carousel skeleton

```html
<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{background:#070f22;color:#fff;font-family:Inter,Arial,sans-serif}
.slide{width:100vw;height:100vh;padding:6vh 8vw;display:flex;flex-direction:column;overflow:hidden}
.top{display:flex;justify-content:space-between;font-size:3.4vw;opacity:.7}
.mid{flex:1;display:flex;flex-direction:column;justify-content:center;gap:3vh}
h1{font-size:9vw;line-height:1.08;font-weight:800}
p{font-size:4.4vw;line-height:1.35;opacity:.85}
.accent{color:#25c9ee}
.foot{display:flex;justify-content:space-between;align-items:center;font-size:3.6vw;font-weight:700;color:#25c9ee}
.bar{flex:1;height:.6vh;margin-right:5vw;border-radius:1vh;background:linear-gradient(90deg,#25c9ee var(--done),rgba(255,255,255,.2) var(--done))}
</style></head><body>
<section class="slide"><div class="top"><b>Business name</b><span>1 / 3</span></div>
  <div class="mid"><h1>The claim that <span class="accent">earns the swipe.</span></h1></div>
  <div class="foot"><div class="bar" style="--done:33%"></div>Swipe →</div></section>
<section class="slide"><div class="top"><b>Business name</b><span>2 / 3</span></div>
  <div class="mid"><h1>One idea.</h1><p>Two short lines that explain it.</p></div>
  <div class="foot"><div class="bar" style="--done:66%"></div>Swipe →</div></section>
<section class="slide"><div class="top"><b>Business name</b><span>3 / 3</span></div>
  <div class="mid"><h1>What to do next.</h1><p>example.com</p></div>
  <div class="foot"><div class="bar" style="--done:100%"></div></div></section>
</body></html>
```

To show the saved logo in either kind of page: `<img src="/api/connectors/brand/logo" style="width:30vw">`.
To show a picture from Chat: `<img src="/api/connectors/chat/files/4">`.

## Posting it

- Pass the file numbers to `draft_social_post`: `image_url` for one picture or a finished video,
  `images` for a carousel, `video_job` for a video that is still rendering.
- Write the caption separately for each kind of account. Put the main point in the first line,
  and never put a link in an Instagram or TikTok caption (it cannot be tapped there).
- Nothing is published until the owner approves it. Never say it was posted.

## When you tell the owner about it

Show the video or pictures, say in one line what they are for, and name anything in them that
is an example rather than a real figure. Do not describe how you built them.
