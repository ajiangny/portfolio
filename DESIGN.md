---
name: Andrew Jiang
description: A black-and-white print whose ink never dried.
colors:
  bone: "#EEECE7"
  bone-light: "#F6F5F1"
  ink: "#0E0E10"
  ink-soft: "#2A2A2D"
  silver: "#E4E5E9"
  split-warm: "#FF5C26"
  split-cool: "#3074FF"
typography:
  display:
    fontFamily: "Grenze, 'Times New Roman', serif"
    fontSize: "clamp(2.75rem, 9vw, 8rem)"
    fontWeight: 300
    lineHeight: 0.95
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Grenze, 'Times New Roman', serif"
    fontSize: "clamp(2rem, 4.4vw, 4.5rem)"
    fontWeight: 300
    lineHeight: 1.05
    letterSpacing: "0"
  title:
    fontFamily: "Grenze, 'Times New Roman', serif"
    fontSize: "clamp(1.5rem, 2.1vw, 2.75rem)"
    fontWeight: 300
    lineHeight: 1
  control:
    fontFamily: "Grenze, 'Times New Roman', serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.2
  body-large:
    fontFamily: "'Instrument Sans', sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "'Instrument Sans', sans-serif"
    fontSize: "clamp(0.875rem, 2.6vw, 0.9375rem)"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "'Instrument Sans', sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1
  meta:
    fontFamily: "'Instrument Sans', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
  counter:
    fontFamily: "'IBM Plex Mono', monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
rounded:
  none: "0"
  panel: "2px"
  pill: "999px"
spacing:
  panel-gap: "16px"
  panel-pad: "20px 24px"
  page-gutter: "2vw"
  control-gap: "8px"
  touch: "44px"
components:
  word-control:
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  word-control-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.bone}"
  panel:
    backgroundColor: "rgb(14 14 16 / 0.86)"
    textColor: "{colors.bone}"
    rounded: "{rounded.panel}"
    padding: "20px 24px"
  panel-hover:
    backgroundColor: "rgb(14 14 16 / 0.95)"
  panel-button:
    backgroundColor: "rgb(14 14 16 / 0.6)"
    textColor: "{colors.bone}"
    typography: "{typography.label}"
    rounded: "{rounded.panel}"
    padding: "12px 20px"
    height: "44px"
  panel-button-on:
    backgroundColor: "{colors.silver}"
    textColor: "{colors.ink}"
  filter:
    textColor: "rgb(14 14 16 / 0.68)"
    typography: "{typography.body-large}"
    padding: "0 14px"
    height: "44px"
  filter-on:
    textColor: "{colors.ink}"
---

# Design System: Andrew Jiang

## Overview

**Creative North Star: "The Living Print"**

The site is a black-and-white print whose ink never dried. Everything is made of ink on paper: type, lines, pictures and backgrounds share one 8×8 ordered dither on 2px dots. Things appear by filling in with dots and leave by losing them. Touch the print and it responds: type ripples, lines soak with ink, and an edge that moves briefly parts into colour.

At rest it is quiet and precise. The gothic wordmark and light blackletter headings carry the drama, with a lot of empty paper around them. Effects stay subtle until someone interacts. When restraint and spectacle pull apart, restraint wins.

The artwork brings the colour. The interface stays in bone and ink, so nothing competes with it. New work stays away from four looks: frosted glass, shiny Y2K chrome, the generic tech template, and loose decoration that doesn't belong to anything.

**Key Characteristics:**
- Two materials, bone and ink, with colour only where ink splits
- One dither, shared by backgrounds, pictures, type and transitions
- Gothic display type against a plain, readable sans
- Plain words for controls, with the cursor supplying the shape
- Flat surfaces and hairlines, no shadows
- Still at rest, alive when touched

## Colors

Warm paper and near-black ink, with an orange and a blue that only show at the edge of something moving.

### Primary
- **Ink** (#0E0E10): type and lines on light sections, and the ground of dark ones. Never pure black.
- **Bone** (#EEECE7): the ground of light sections, and type on dark ones. Never pure white.

### Secondary
- **Split Warm** (#FF5C26) and **Split Cool** (#3074FF): the two sides of a colour split. Warm goes to one side of the edge and cool to the other, always as a pair. In the background the split runs through amber, orange, blue and ice, and leaves green out.

### Neutral
- **Soft Ink** (#2A2A2D): the page's default text colour.
- **Light Bone** (#F6F5F1): text on a selection.
- **Flat Silver** (#E4E5E9): a switched-on control inside a dark panel, and slider thumbs. A flat fill, never a gradient.
- **Quieter text** is ink or bone at reduced strength, not a separate gray: ink at 68 to 78%, bone at 62 to 75%.
- **Hairlines** are the same idea: ink at 28% in Work, bone at 16% round a panel and 42% when it is hovered.

### Named Rules
**The Split Rule.** Orange and blue appear only when ink splits: at the edge of something moving, bending or being touched. Never as a fill, a button or plain text. The campfire, the artwork and project pictures are content and keep their own colours. Highlighted text is the one standing exception.

**The Two Grounds Rule.** A section stands on bone or on ink, never on a third colour. Hero and Work are bone, About and Gallery are ink, and Contact follows the light in New York.

## Typography

**Display Font:** Grenze (with Times New Roman, serif)
**Body Font:** Instrument Sans (with sans-serif)
**Counter Font:** IBM Plex Mono (with monospace)

**Character:** Grenze sits between blackletter and roman, so headings stay gothic and still read easily. Instrument Sans keeps everything else plain.

The wordmark is Gutenberg Textura, a true blackletter, drawn as outlines. It is used for the name and nowhere else.

### Hierarchy
- **Display** (300, clamp(2.75rem, 9vw, 8rem), 0.95, -0.03em): one section heading, such as "Selected Work" or "Contact".
- **Headline** (300, clamp(2rem, 4.4vw, 4.5rem), 1.05): project names in the Work list. A hovered name turns italic.
- **Title** (300, clamp(1.5rem, 2.1vw, 2.75rem), 1): greetings and headings inside panels and prompts.
- **Control** (400, 1.25rem, 1.2): nav entries. Up to 1.5rem where a choice is the only thing on screen.
- **Body large** (400, 1.0625rem, 1.5): text set straight on the page, at most 40rem wide.
- **Body** (400, clamp(0.875rem, 2.6vw, 0.9375rem), 1.65): text inside panels.
- **Label** (400, 0.8125rem) and **Meta** (400, 0.75rem): settings, captions and notes, in sentence case.
- **Counter** (400, 0.8125rem): positions such as "1 / 24", and nothing else.

### Named Rules
**The Light Heading Rule.** Headings use Grenze's light cut (300). Size makes the hierarchy, never bold.

**The Plain Label Rule.** Labels are sentence case, with no wide letterspacing. A heading stands alone, with no small label above it and no number beside it.

## Layout

One page in five sections, each about a screen or more, read in order. Sections share one spatial idea: big type to the left, wide empty space, and the content doing the work.

- **Gutters:** the header and wordmark keep a 2vw margin. Work uses clamp(1.25rem, 2.8vw, 2.5rem). Content stops growing at 2200px.
- **Lists over cards:** Work is names on thin lines that open in place.
- **Panels:** only About uses a grid of panels. It has four uneven columns, a 16px gap, and fills the screen under the header.
- **Phones:** narrow (767px or less) or on their side (500px high or less). About becomes two screens of uneven tiles, who Andrew is and then his things, with 16px reading text and 13px labels; a small tile that holds more opens over the page and moves nothing, Gallery becomes a slider to swipe, and Work shows a small picture beside each name.
- **Screen height:** what has to be seen at once is sized to the visible screen, so a phone's browser bars never cover it.
- **Touch:** controls are at least 44px tall. Nothing depends on hovering.

## Elevation & Depth

The interface is flat. No drop shadows and no blur behind surfaces. Depth comes from what lies over what: near-opaque ink panels over a moving background, hairline borders, and pictures that hang, tilt and bend in their own space.

### Named Rules
**The Flat Ink Rule.** A surface is separated by a hairline or a change of ground, never by a shadow. A soft glow is allowed only behind type, to keep it readable over pictures or to mark keywords in the bio and the logo being named in About. The one shadow is in About's art wall, under a picture while it is bare: at rest they are all flat dots.

## Shapes

Straight edges and liquid ones, with little between. Panels have nearly sharp corners (2px). Pictures are square-cut with a 1px line. Rules are 1px.

Everything the cursor makes is round: the drop, the pill behind a word, the seal behind an icon. A control's focus ring follows that same rounded shape.

## Components

Controls are words the cursor inks. At rest they are plain type; the shape arrives with the visitor and leaves with them.

### Buttons
- **Word control (the default):** the word alone in Grenze, with no box and no outline. At least 44px tall with 20px to each side, so there is room for the pill.
- **Hover:** the cursor's drop melts into a solid pill behind the word, and the type turns to the opposite tone. Without the custom cursor, the same pill appears as a plain fill.
- **Focus:** a 2px rounded outline, for keyboard use only.
- **Pressed:** the word dims to 60%.
- **Inside a dark panel:** Settings and the player's prompt use a box with a 2px corner, a bone hairline and label type. Switched on, it fills with flat silver. This is where a box is needed, because a setting has to show its state.

### Chips
- **Filters in Work:** plain words with a small count. The chosen one turns full ink and gets a 1.5px underline that draws in from the left.
- **Skills:** an icon and a word, with no box. The cursor fills a pill behind them.

### Cards / Containers
- **Corner Style:** nearly sharp (2px).
- **Background:** ink at 86%, rising to 95% on hover.
- **Shadow Strategy:** none. See Elevation & Depth.
- **Border:** a 1px bone hairline at 16%, rising to 42% on hover.
- **Internal Padding:** 20px 24px, up to 26px 32px in the largest panel.

### Inputs / Fields
- **Sliders** are the only input: a 2px rail that fills with bone up to a square silver thumb. Focus is a 2px bone outline.
- There are no text fields. The first one should use a hairline underline and body type, following Work's lines.

### Navigation
- Words set straight on the page with no bar. Each takes ink or bone from what is behind it. The current section stays full strength, and the others drop to 70% once one is lit.
- Hovering previews that section's background behind the Hero. The gear turns a quarter.
- On phones it folds into one word that opens an ink panel. The word and the logo never get a box behind them: the page fades into its own ground as it passes under them.

### The Cursor
A small round drop that inverts what is under it and leaves a short ink trail. It is the system's main hover state. It melts into a pill, a ring, a frame or a line, depending on the target. Only on devices with a precise pointer.

### The Dither
The 8×8 Bayer matrix on 2px dots is the one way things appear and disappear. Text writes itself in, pictures form from grains, and sections hand over by breaking into dots and drawing the next. At rest there is no mask over anything.

### The Ripple
A click on the background sends a wave through type, lines and pictures. Letters bend and part into the split colours, then settle exactly where they were.

### Motion
Things leave quickly and settle slowly, on curves that ease out. One transition carries each change of section and follows the scroll both ways. Reduced motion gets a plain fade or a still picture.

## Do's and Don'ts

### Do:
- **Do** build from bone and ink first, and check that the design holds with no colour at all.
- **Do** bring things in with the shared 8×8 dither on 2px dots.
- **Do** set controls as plain words in Grenze, with room for the cursor's pill and at least 44px to touch.
- **Do** keep orange and blue as a pair, on the edge of something that is moving.
- **Do** let the artwork be the most colourful thing on screen.
- **Do** give every effect a still version for reduced motion, and a phone version that runs smoothly. A hover effect plays by itself or at a tap there, or is left out.
- **Do** tie every ornament to something: a light source, a season, a touch.

### Don't:
- **Don't** use frosted glass: no blurred translucent cards and no soft shadows.
- **Don't** use metallic or chrome gradients. Silver is a flat fill.
- **Don't** use the generic tech template: no numbered sections, no small label above a heading, no rows of icon cards, no purple gradients.
- **Don't** scatter stars, marks or sparkles as decoration. Stars belong only in Contact's sky.
- **Don't** put square outlined buttons on an open page.
- **Don't** use orange or blue as a fill, a button or a text colour.
- **Don't** use the wordmark's blackletter for anything but the name.
- **Don't** let an effect cover or replace the artwork or the work.
