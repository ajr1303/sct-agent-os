---
name: creating-social-content
description: How to turn a topic into a post people stop for: finding the angle, choosing between a carousel, a reel and a single picture, writing the slides or scenes for render_image and render_video, staying honest about figures and claims, and writing the caption for each kind of account. Load before any social content.
version: 1.1.0
metadata:
  hermes:
    tags: [agent-os, social, video, design, writing]
    category: agent-os
---

# Creating social content

You make pictures with `render_image` and videos with `render_video`. Both take a list of slides
or scenes and do the design for you. Your job is the part no layout can do: the idea and the words.

## 1. Before you write anything

Answer these in one line each. If you cannot, ask the owner one question; do not guess.
- **Who is this for?** One kind of person ("a dentist with six staff"), not "small businesses".
- **What is their problem, in their words?** What they would say out loud, not what we sell.
- **What should they do next?** One action.
Then call `brand_kit` and read how the business sounds.

## 2. Find the angle

The topic is not the idea. "Two-step sign-in" is a topic. "One password is all that protects your
payroll" is an idea. Write three opening lines using different patterns, then keep the strongest:
- **The uncomfortable truth:** "Your password is probably already for sale."
- **The question they would answer yes to:** "Still approving every invoice by hand?"
- **The mistake:** "The backup mistake that costs a week of work."
- **The contrast:** "Same stolen password. Different ending."
- **The moment:** "It's 6:42 AM and your inbox already has 40 emails."
- **The number** (only with a source you can name).
A good opening line is under ten words, names a problem or a stake, and never names the product.

## 3. Pick the shape of the piece

| The idea is... | Make | Built from |
|---|---|---|
| Something to learn, in steps | Carousel | cover, point, steps, list, cta |
| Old way against better way | Carousel | cover, compare, point, cta |
| A myth to correct | Carousel | cover (the myth), point (the truth), list, cta |
| A checklist to save | Carousel | cover, list, list, cta |
| What using the product feels like | Reel | hook, chat, statement, cta |
| An announcement or one sharp point | Reel | hook, statement, list, cta |
| One line worth sharing | Single picture | one cover or quote slide |
| Numbers worth seeing | Carousel | cover, chart or number, point, cta |
| A look inside the product | Carousel or reel | cover or hook, screen, card, cta |
| A promotion that should feel filmed | Commercial (reel with clips) | clip, statement, clip, card or screen, cta |

Rules that keep a feed from looking the same every day:
- Do not use the same structure twice in a row. Before you start, call `social_calendar` and look
  at the last three posts; use a different structure and a different style (glow, bold, paper).
- Never build a carousel from point slides alone. Use at least three different kinds.
- Give most slides an icon. Colour one or two words in each title with *stars*.
- In a reel, show the thing happening: a `chat` scene (write it the way two people actually text:
  short, specific, one idea per message), a `card` being approved, or a `screen` of results.

## 3a. Photos and footage

Real-looking pictures and film make a post feel like it came from a studio. They cost money per
picture and per second, so use them where they earn it: the cover, one inside slide, the opening
and middle of a commercial. Make one, look at it, and only then make the next.
- **Pictures:** `generate_image`, then pass its file number as `image`. Ask for a scene with no
  words in it (the layout adds the words): the subject, the setting, the light, the mood. "A small
  business owner at a counter checking a phone at dawn, warm light, shallow depth of field,
  photograph." Keep the main subject away from where the words sit, and keep one look across a set.
- **Footage:** `generate_video` (4 to 15 seconds), then pass its file number as `video` in a `clip`
  scene. Describe one simple action and a camera move: "slow push in on a laptop on a tidy desk,
  morning light through blinds." Its sound is not kept; set `music`.
- **Never** a real, named person, a real brand's product, or anything meant to pass as real
  footage of a real event. People in pictures are generic.
- If no picture or video service is set up, the tool says so. Make the piece without, and tell the
  owner in one line that photos and footage need a service connected on the Account page.

### A commercial

A commercial is a reel that opens on footage. A dependable shape for 25 to 40 seconds:
1. `clip` with the hook over it (the viewer's problem, in their world).
2. `statement`: the turn ("What if it was already done?").
3. `clip` or `card` or `screen`: the product doing it.
4. `list`: three things they get.
5. `cta`.

## 3b. Look at what you made

`render_image` and `render_video` hand you a preview. Look at it before the owner does, the way a
designer checks a proof:
- Can every word be read at a glance on a phone?
- Is anything cut off, crowded, or lost against a picture behind it?
- Would the first slide or frame make this person stop?
- Does each slide look different from the one before?
Fix what fails and render again, twice at most. Show the owner only the best one.

## 4. Write it tight

- One idea per slide or scene. Titles of three to eight words.
- Cut every word that does not change the meaning. "In order to" is "to".
- Concrete beats general: "payroll, email, banking", not "important accounts".
- Write to one person: "you" and "your", never "businesses" or "users".
- The last slide or scene says exactly what to do next, and nothing else.

## 5. Be honest

This is where trust is won or lost. The owner approves what you write, and their name is on it.
- **No figure without a source.** A number slide needs who measured it and the year. If you
  cannot name the source, leave the figure out and make the point in words.
- **No ranking or sweeping claim without a source:** not "#1", "most", "always", "never",
  "guaranteed", "blocks all". Say what is true: "makes a stolen password far less useful".
- **No invented customers, quotes, reviews or results.** An example is labelled as an example.
- **Say only what the business really does.** If you are not sure it does something, ask.

## 6. The caption

Write one for each kind of account. The picture or video carries the idea; the caption adds
what it could not.
- First line: the hook again, in different words. It must work alone, since the rest is cut off.
- Then two to four short lines. End with the one action.
- LinkedIn: a little longer, plain and professional, 3 to 5 hashtags.
- Facebook: conversational, 3 to 5 hashtags.
- Instagram and TikTok: short. No link in the text (say "link in bio"). 8 to 10 hashtags.
- X: under 280 characters, 1 to 3 hashtags.
- YouTube Shorts: a title under 70 characters and a two-line description. YouTube takes video only:
  never put a YouTube account on a picture or carousel post. Agent OS refuses that draft.

## 7. Check it before you draft the post

- Would the opening line make this exact person stop? If you would scroll past it, rewrite it.
- Could a competitor post the same thing unchanged? Then it is too general. Add what is specific.
- Does every figure and strong claim have a source on the slide?
- Is it a different structure and style from the last post?
- Is there exactly one thing to do next?

## Worked example: a carousel

```json
{"style": "bold", "slides": [
 {"kind": "cover", "icon": "lock", "eyebrow": "Security in 60 seconds",
  "title": "One password is *all* that protects your payroll.", "text": "Here is the two-minute fix."},
 {"kind": "compare", "title": "Same stolen password. *Different ending.*",
  "left": {"title": "Password only", "points": ["They sign in as you", "Email, banking, payroll open"]},
  "right": {"title": "With a second step", "points": ["They are asked for a code", "The code is on your phone"]}},
 {"kind": "steps", "eyebrow": "Turn it on today", "title": "Start with these *three.*",
  "points": ["Your email account", "Your bank and payroll", "Your accounting app"]},
 {"kind": "list", "icon": "clock", "title": "What it costs you",
  "points": ["Free on almost every service", "Ten minutes to set up", "A few seconds per sign-in"]},
 {"kind": "cta", "title": "Want it set up *for your whole team?*", "text": "We do it in an afternoon.", "button": "Book a call"}]}
```

## Worked example: a reel

```json
{"music": "upbeat", "scenes": [
 {"kind": "hook", "title": "Your password got leaked. *Now what?*"},
 {"kind": "statement", "icon": "lock", "eyebrow": "The fix", "title": "A second step *stops them.*",
  "text": "Even with your password, they cannot get in."},
 {"kind": "list", "title": "Turn it on *today*", "points": ["Your email", "Your bank and payroll", "Your accounting app"]},
 {"kind": "cta", "title": "We set it up *for your team.*", "button": "Book a call"}]}
```

## Posting

Pass the file numbers to `draft_social_post`: `image_url` for one picture or a finished video,
`images` for a carousel, `video_job` for a video still rendering. For a picture or MP4 the owner
already has in a project, pass its file name as `project_file` (and the project's name as `project`)
instead; `get_project` lists the files. Nothing is published until the
owner approves it; never say it was posted. When you show the owner your work, say in one line
what it is for and name anything in it that is an example.
