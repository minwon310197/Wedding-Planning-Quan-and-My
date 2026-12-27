# The envelope and the garden

The wax medallion lifts intact. The fingertip and the low, cushioned release share a small strip of supple leather friction. The six-second opening already includes the seal and ribbon. Play it once on its own over the unchanged song. Use the smaller files for independent interactions.

The musical colors come from D major pentatonic. The title rises through A4, D5 and E5. Three glass-felt lanterns rise through D5, E5 and A5. The middle lantern reuses the first strike raised by two semitones. The bloom layers a soft D with quieter major third and fifth voices. All sound sources came from OpenAI Sound. No song sample is present.

## Audition and selection

I listened to the four reference effects. Their stereo EBU R128 readings were −30.9 LUFS for the needle (2.0 s), −28.3 for the letter (2.5 s), −31.6 for the page (0.8 s) and −28.3 for the chime (3.0 s). These exports are mono. Browser playback level and the current part of the song will affect the perceived balance.

I listened to three intact-seal opening mixes and three takes each of the seal, veil and shimmer. The spectrograms use a logarithmic 70 Hz–10 kHz axis, a 2048-sample Hann window, a 220-sample hop and a 65 dB display range. I reviewed the time envelopes, levels, edge samples and clipping counts alongside them. The measurements below refer to those PCM auditions before final timing and balance edits.

| Cue | Take | Peak dBFS | LUFS | First / last 3 ms peak dBFS | Clipped samples |
|---|---|---:|---:|---:|---:|
| opening | A | -6.0 | -33.3 | -73.0 / -180.0 | 0 |
| opening | B | -6.0 | -33.1 | -73.3 / -180.0 | 0 |
| opening | C | -6.0 | -33.7 | -73.2 / -180.0 | 0 |
| seal | A | -9.0 | -33.3 | -76.3 / -180.0 | 0 |
| seal | B | -9.0 | -33.4 | -76.5 / -180.0 | 0 |
| seal | C | -9.0 | -33.5 | -76.3 / -180.0 | 0 |
| veil | A | -22.66 | -34.0 | -180.0 / -180.0 | 0 |
| veil | B | -14.57 | -34.0 | -180.0 / -180.0 | 0 |
| veil | C | -9.97 | -34.0 | -180.0 / -180.0 | 0 |
| shimmer | A | -12.0 | -30.0 | -180.0 / -180.0 | 0 |
| shimmer | B | -17.75 | -30.0 | -180.0 / -180.0 | 0 |
| shimmer | C | -12.7 | -30.0 | -180.0 / -180.0 | 0 |

Opening B paired the rounded release with the softest spaced phrase. Seal B had a single padded low contact and less treble than A. C had a second distinct tick. I trimmed B to place the contact at about 0.35 s. Veil A had the lowest peak at matched loudness and an even band of air. B had a low bump and C a late transient. Shimmer B retained three distinct notes at a softer peak than A. C clustered its attacks too early, so only its tail supports the press. The flap uses paper texture before the harder contact. The second page recording supplies the fine rustle over muted page weight.

## Decoded MP3 checks

| File | Seconds | Bytes | Sample peak dBFS | Integrated LUFS | First / last 3 ms peak dBFS |
|---|---:|---:|---:|---:|---:|
| sfx-opening.mp3 | 6.000 | 72768 | -6.45 | -32.6 | -68.2 / -180.0 |
| sfx-seal.mp3 | 0.690 | 9134 | -9.45 | -32.4 | -73.1 / -180.0 |
| sfx-ribbon.mp3 | 1.000 | 12896 | -13.27 | -31.5 | -180.0 / -180.0 |
| sfx-veil.mp3 | 1.500 | 18852 | -23.48 | -35.4 | -180.0 / -180.0 |
| sfx-shimmer.mp3 | 1.870 | 23240 | -18.23 | -30.5 | -78.7 / -180.0 |
| sfx-lights.mp3 | 1.960 | 24494 | -21.24 | -31.5 | -154.3 / -180.0 |
| sfx-page-soft.mp3 | 0.780 | 10075 | -10.33 | -31.5 | -101.8 / -180.0 |

The lantern file decodes with 11 extra silent samples (0.25 ms) after its 1.960 s master. The opening has 264,600 decoded samples. Cross-correlation with its PCM master found zero samples of lag. For each event I subtracted the other aligned master stems from the decoded signal, scaling them by the least-squares MP3 gain of 0.9494835. I measured the first 176-sample RMS window reaching −30 dB relative to that event’s maximum window level. The aligned stem must also reach 80% of the threshold to exclude codec noise. Resolution is about 4 ms. The end is the decoded file boundary, including the fade to silence. The release key identifies the seal lifting.

| Event | Measured onset in seconds |
|---|---:|
| press | 0.0080 |
| glow | 0.0080 |
| release | 0.3512 |
| ribbon | 0.7543 |
| flap | 1.4527 |
| shimmer | 1.5964 |
| card | 2.2988 |
| bloom | 3.7036 |
| veil | 4.1945 |
| end | 6.0000 |

## Sound prompts

Each source is a separate generate_audio render with default sampling. The labels match the original WAV basenames in nhap.

### press · 1.2 s · seed 54371

Professional close microphone foley of a single fingertip pressing a warm wax medallion against a padded cotton envelope. A small muted, weighty contact followed by the faint leathery give of wax, very soft, dry, intimate and still. One gesture only, then silence. Isolated in a quiet booth, no room noise, no voices, no music, no hard click.

### ribbon · 1.6 s · seed 56669

One satin ribbon pulled slowly free from a loose bow. A silky fine sliding friction swells for one second, subtly catches, releases then falls away, like satin against satin. No impacts. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### flap · 2 s · seed 56692

The broad flap of a thick cotton paper envelope is lifted and gently folded back, one deliberate gesture over 1.35 seconds. Low papery flex and a textured crease, muted landing. No ripping. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### card · 2 s · seed 56715

One large thick fine art card sliding slowly out of a silk lined envelope. A warm continuous papery brushing friction for 1.3 seconds with a soft release, gentle low grain, no slap, no tearing. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### page · 1.4 s · seed 56738

A single thick cotton rag page in a guest book turning tenderly. One soft bending rustle and a muted little landing within seven tenths of a second, close and velvety. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### veilA · 2 s · seed 56761

A sheer silk veil lightly brushes past the microphone in one slow graceful motion. Whisper soft airy fabric friction grows then vanishes over a second and a half. Very fine grain, no flapping or wind. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### veilC · 2 s · seed 56807

Fine translucent silk floating softly down across a velvet cushion. One light and very quiet continuous sigh of airy fabric with a soft taper. Subtle cloth texture in the foreground for 1.4 seconds. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### glow · 2.2 s · seed 56830

Single hushed felt mallet touching a warm resonant celesta A4 key once, rounded pillowy onset, lingering mellow golden tone fading away. One note only. Intimate acoustic miniature with a loose 74 bpm pulse in D major pentatonic, distant warm room decay. No drums, backing, vocals, piercing highs, digital beeps or notification sound.

### shimmerA · 2.5 s · seed 56853

Three extremely delicate rising plucks of small gut string harp doubled quietly by felted celesta, D5 F sharp 5 A5, spaced about 0.4 seconds apart, melting together in a breath of natural resonance. Fade into silence. Intimate acoustic miniature with a loose 74 bpm pulse in D major pentatonic, distant warm room decay. No drums, backing, vocals, piercing highs, digital beeps or notification sound.

### shimmerB · 2.6 s · seed 56876

A faraway celesta with a very soft harp in unison sounds four gentle ascending notes A4 D5 E5 A5, slowly cascading upwards like light across gold leaf. Fleeting, dusty and tender, letting the last note fade. Intimate acoustic miniature with a loose 74 bpm pulse in D major pentatonic, distant warm room decay. No drums, backing, vocals, piercing highs, digital beeps or notification sound.

### shimmerC · 2.5 s · seed 56899

A tiny ascending broken D major chord, three distinct pale notes of felted celesta and delicate concert harp played pianissimo, with round attacks and space between each note. Short soft natural trail, serene and still. Intimate acoustic miniature with a loose 74 bpm pulse in D major pentatonic, distant warm room decay. No drums, backing, vocals, piercing highs, digital beeps or notification sound.

### bloom · 3.3 s · seed 56922

A single luminous D major chord quietly blooms from silence, long soft attack of breathy bowed strings and the soft resonance of a harp, D4 F sharp 4 A4. Spacious, tender, weightless, held together, dissolving gently, no rhythm, no crescendo hit, no change of chord. Intimate acoustic miniature with a loose 74 bpm pulse in D major pentatonic, distant warm room decay. No drums, backing, vocals, piercing highs, digital beeps or notification sound.

### lights · 2.6 s · seed 56945

Three separate hand blown glass bells touched one by one with a soft felt mallet, rising in pitch D5 E5 A5. Rounded mellow attacks, natural resonances overlap a little then fade softly. Restrained and glowing, almost like a soft glass marimba. Intimate acoustic miniature with a loose 74 bpm pulse in D major pentatonic, distant warm room decay. No drums, backing, vocals, piercing highs, digital beeps or notification sound.

### pageB · 1.8 s · seed 34925

Crisp tactile foley of turning one page of a large fine art sketchbook. A close, clear continuous rustle of thick paper curling up, flipping over and settling flat in one relaxed movement. Soft rich papery crackling texture throughout, small scale and natural. No finger taps or thuds, no wind, no voices, no music. Isolated on silence.

### releaseB · 1.4 s · seed 85154

A fingertip gently eases one soft leather tab away from a heavy cotton envelope. A tiny supple peel ends in one cushioned low tock as the tab comes free. Very close, tactile, mellow and brief. Soft felt underneath. Professional isolated intimate studio foley, warm dry quiet room. No sharp attacks or hard materials, no tearing, no music, no voices.

### peel · 1.4 s · seed 85192

A very small supple leather strip slowly and smoothly peeling away from dense pressed cotton paper. A close, continuous, short soft rubbing texture with a tiny warm tacky release then silence. Restrained, fine and subtle. Professional isolated intimate studio foley, warm dry quiet room. No sharp attacks or hard materials, no tearing, no music, no voices.

## Exact mix

Each source is stereo at 48 kHz. FFmpeg folds it to mono with 0.5 left plus 0.5 right, assigns the listed playback rate with asetrate, then resamples to 44,100 Hz. The source in point is in original seconds. The trim starts at round(in × 48000 / rate × 44100) samples and keeps round(length × 44100) samples. All other time columns use output seconds rounded to the nearest sample. Reset timestamps, apply one FFmpeg highpass and two successive lowpass filters at the listed frequencies with default settings, then half-cosine hsin fades at the two trim boundaries. Apply the listed volume in dB with double precision, return float32, and sum at the offsets in float64 with no automatic normalization. Empty samples are zero.

The master filter below each table uses FFmpeg sample positions and lengths, with float32 input and output. Each export uses libmp3lame at 96 kbps CBR, mono 44.1 kHz with Xing gapless metadata. The opening master fades over the last 26,460 samples. The working scripts in nhap reproduce the render with python -B nhap/final.py from this directory.

### sfx-opening.mp3 · 6 s

| Event | Sound take | Offset s | In s | Length s | Fade in s | Fade out s | HP Hz | LP Hz | Rate Hz | Gain dB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| press | press | 0 | 0.531 | 0.202 | 0.006 | 0.105 | 76 | 3700 | 48000 | -2.74777 |
| glow | glow | 0 | 0.026 | 1.355 | 0.071 | 0.55 | 210 | 2400 | 48000 | -15.53454 |
| glow | shimmerC | 0 | 0.17 | 1.513 | 0.063 | 0.621 | 190 | 2640 | 48000 | 2.32353 |
| release | releaseB | 0.34 | 0.357 | 0.241 | 0.006 | 0.113 | 100 | 3010 | 49536 | -0.73301 |
| release | peel | 0.339 | 0.072 | 0.302 | 0.061 | 0.095 | 185 | 3560 | 34944 | 10.31144 |
| ribbon | ribbon | 0.709 | 0.379 | 0.961 | 0.071 | 0.269 | 195 | 4790 | 27360 | 26.85467 |
| ribbon | veilA | 0.723 | 0.236 | 0.96 | 0.181 | 0.347 | 432 | 4350 | 30720 | 28.34524 |
| flap | flap | 1.416 | 0.57 | 0.846 | 0.057 | 0.13 | 145 | 4600 | 35520 | 13.26039 |
| flap | pageB | 1.407 | 0.274 | 1.34 | 0.079 | 0.253 | 164 | 4300 | 34080 | 10.24834 |
| shimmer | shimmerB | 1.588 | 0.145 | 0.776 | 0.025 | 0.234 | 215 | 3900 | 48000 | 14.65985 |
| shimmer | shimmerB | 2.305 | 0.94 | 0.785 | 0.028 | 0.241 | 215 | 3900 | 48000 | 21.73393 |
| shimmer | shimmerB | 2.997 | 1.758 | 0.831 | 0.02 | 0.338 | 220 | 3900 | 48000 | 21.49801 |
| card | card | 2.262 | 0.35 | 1.312 | 0.076 | 0.31 | 315 | 5200 | 35280 | 25.85076 |
| card | veilC | 2.284 | 0.311 | 1.25 | 0.24 | 0.463 | 460 | 4300 | 35760 | 43.22415 |
| bloom | bloom | 3.615 | 0.426 | 2.305 | 0.134 | 0.6 | 165 | 3400 | 48000 | 23.03165 |
| bloom | bloom | 3.646 | 0.322 | 2.257 | 0.202 | 0.61 | 189 | 2460 | 60476 | 13.1164 |
| bloom | bloom | 3.689 | 0.351 | 1.915 | 0.246 | 0.713 | 202 | 2440 | 71919 | 12.07392 |
| veil | veilA | 4.159 | 0.155 | 1.246 | 0.16 | 0.425 | 765 | 5100 | 34752 | 23.89196 |
| veil | shimmerA | 4.169 | 1.477 | 1.18 | 0.271 | 0.61 | 740 | 2900 | 40176 | 7.50236 |

Master filter

`volume=0.0172dB:precision=double,afade=t=in:ss=0:ns=132:curve=hsin,afade=t=out:ss=238140:ns=26460:curve=hsin`

### sfx-seal.mp3 · 0.69 s

| Event | Sound take | Offset s | In s | Length s | Fade in s | Fade out s | HP Hz | LP Hz | Rate Hz | Gain dB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| press | press | 0 | 0.531 | 0.202 | 0.006 | 0.105 | 76 | 3700 | 48000 | -2.74777 |
| release | releaseB | 0.34 | 0.357 | 0.241 | 0.006 | 0.113 | 100 | 3010 | 49536 | -0.73301 |
| release | peel | 0.339 | 0.072 | 0.302 | 0.061 | 0.095 | 185 | 3560 | 34944 | 10.31144 |

Master filter

`volume=-2.9983dB:precision=double,afade=t=in:ss=0:ns=132:curve=hsin,afade=t=out:ss=29327:ns=1102:curve=hsin`

### sfx-ribbon.mp3 · 1.0 s

| Event | Sound take | Offset s | In s | Length s | Fade in s | Fade out s | HP Hz | LP Hz | Rate Hz | Gain dB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ribbon | ribbon | 0 | 0.379 | 0.961 | 0.071 | 0.269 | 195 | 4790 | 27360 | 27.85467 |
| ribbon | veilA | 0.014 | 0.236 | 0.96 | 0.181 | 0.347 | 432 | 4350 | 30720 | 29.34524 |

Master filter

`volume=4.3dB:precision=double,afade=t=in:ss=0:ns=132:curve=hsin,afade=t=out:ss=42998:ns=1102:curve=hsin`

### sfx-veil.mp3 · 1.5 s

| Event | Sound take | Offset s | In s | Length s | Fade in s | Fade out s | HP Hz | LP Hz | Rate Hz | Gain dB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| veil | veilA | 0 | 0.155 | 1.466 | 0.26 | 0.61 | 765 | 5100 | 34752 | 30.89196 |
| veil | shimmerA | 0.174 | 1.477 | 1.18 | 0.271 | 0.61 | 740 | 2900 | 40176 | 11.50236 |

Master filter

`volume=0.3dB:precision=double,afade=t=in:ss=0:ns=132:curve=hsin,afade=t=out:ss=65048:ns=1102:curve=hsin`

### sfx-shimmer.mp3 · 1.87 s

| Event | Sound take | Offset s | In s | Length s | Fade in s | Fade out s | HP Hz | LP Hz | Rate Hz | Gain dB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| shimmer | shimmerB | 0 | 0.145 | 0.776 | 0.025 | 0.234 | 215 | 3900 | 48000 | 15.65985 |
| shimmer | shimmerB | 0.493 | 0.94 | 0.785 | 0.028 | 0.241 | 215 | 3900 | 48000 | 22.73393 |
| shimmer | shimmerB | 0.982 | 1.758 | 0.831 | 0.02 | 0.338 | 220 | 3900 | 48000 | 22.49801 |

Master filter

`volume=3.6dB:precision=double,afade=t=in:ss=0:ns=132:curve=hsin,afade=t=out:ss=81365:ns=1102:curve=hsin`

### sfx-lights.mp3 · 1.96 s

| Event | Sound take | Offset s | In s | Length s | Fade in s | Fade out s | HP Hz | LP Hz | Rate Hz | Gain dB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| lights | lights | 0 | 0.195 | 0.947 | 0.041 | 0.318 | 230 | 3300 | 48000 | 19.82467 |
| lights | lights | 0.455 | 0.195 | 0.826 | 0.044 | 0.319 | 230 | 3300 | 53878 | 18.76657 |
| lights | lights | 0.955 | 1.186 | 0.964 | 0.041 | 0.378 | 240 | 3200 | 48000 | 10.03065 |

Master filter

`volume=-1.5dB:precision=double,afade=t=in:ss=0:ns=132:curve=hsin,afade=t=out:ss=85334:ns=1102:curve=hsin`

### sfx-page-soft.mp3 · 0.78 s

| Event | Sound take | Offset s | In s | Length s | Fade in s | Fade out s | HP Hz | LP Hz | Rate Hz | Gain dB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| page | pageB | 0 | 0.837 | 0.762 | 0.049 | 0.166 | 230 | 4400 | 44544 | 8.82122 |
| page | page | 0.432 | 0.48 | 0.29 | 0.046 | 0.115 | 153 | 2550 | 48000 | -3.48736 |
| page | card | 0 | 0.41 | 0.731 | 0.062 | 0.232 | 235 | 4600 | 49440 | 23.18848 |

Master filter

`volume=5.7dB:precision=double,afade=t=in:ss=0:ns=132:curve=hsin,afade=t=out:ss=33296:ns=1102:curve=hsin`

## Unused auditions

These prompts document rejected sources for provenance. The first wax studies predate the intact seal direction. None of these recordings enter any delivered mix.

### crackA · 1.2 s · seed 56600

One small snap of a brittle beeswax seal splitting neatly into two. Soft dry crunch, then a few tiny grains of wax settle immediately on thick paper. Only one delicate fracture. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### crackB · 1.1 s · seed 56623

A thumb gently breaks a thin disc of cool sealing wax on a cloth pillow. A single low soft tick with a sandy crackle lasting a fraction of a second. Hushed, delicate detail followed by stillness. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### crackC · 1.2 s · seed 56646

One short controlled crack of a tiny piece of soft wax between two fingers, lightly crumbling at the edge. Mellow and distinct, quick release, very small scale, no second snap. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### veilB · 2 s · seed 56784

A gossamer layer of fine silk drifts across another silk layer. One gentle, even, airy swell of soft shushing fabric over 1.4 seconds, then stillness. Feather light, even, no scrape or thumps. Studio foley, macro microphone, isolated on silence. Very gentle, realistic and dry. No music, voices, background noise, sharp treble or exaggerated effects.

### releaseA · 1.4 s · seed 85135

A small, smooth disc of warm sealing wax lifts intact from cotton stationery. A single low, rounded, softly padded tock with the tiniest leather-like peel underneath. Gentle, satisfying and delicate, half a second of action then quiet. Professional isolated intimate studio foley, warm dry quiet room. No sharp attacks or hard materials, no tearing, no music, no voices.

### releaseC · 1.4 s · seed 85173

An intact wax seal lifting lightly from a velvet lined surface. One muted round little tock like a soft fingertip leaving smooth leather, a trace of pliant paper friction trailing away. Very small and gentle. Professional isolated intimate studio foley, warm dry quiet room. No sharp attacks or hard materials, no tearing, no music, no voices.
