# The guest book, the rings and the garden

OpenAI Sound supplied 13 independent takes with default sampling, two for each cue and a third for the lake. I listened to all takes and the decoded exports, including the joins at increased listening level. The existing page, veil, gold, petal and shimmer effects informed the texture. No audio from the site or song is in these files.

## Decoded measurements

| File | Seconds | Bytes | LUFS integrated | Sample peak dBFS | kb/s |
|---|---:|---:|---:|---:|---:|
| sfx-book.mp3 | 3.200 | 39227 | −36.0 | −27.11 | 96 |
| sfx-leaf.mp3 | 1.300 | 16344 | −37.0 | −27.77 | 96 |
| sfx-rings.mp3 | 3.600 | 43929 | −36.0 | −26.39 | 96 |
| bed-morning.mp3 | 24.000 | 192513 | −47.0 | −35.35 | 64 |
| bed-water.mp3 | 24.000 | 192513 | −47.0 | −33.91 | 64 |
| bed-evening.mp3 | 24.000 | 192513 | −47.0 | −35.34 | 64 |

FFprobe verified mono MP3, 44,100 Hz and the listed bitrates. FFmpeg decoded the files to float PCM. Durations come from decoded sample counts. Each first and last 441 samples is exactly zero. Integrated loudness uses FFmpeg ebur128 in mono with no dual-mono adjustment. Peak is the largest absolute sample in the decoded stream.

## Loop playback

Each ambience file contains 1,058,400 samples. A four-second equal-power crossfade blends seconds 25–29 of the original with seconds 1–5. The edit places the boundary in the middle of the blend. The final 400 ms and first 400 ms have complementary cosine and sine fades with short silent margins.

**Start a new copy every 23.600 seconds, overlapping by 400 ms at unchanged gain.** The fades are already in the files. Straight end-to-start repeat has an audible lull in isolation because of the silent edges. I heard no click or level break at the overlapped join. These are offline checks. I did not change the invitation player or test the live mix.

| Decoded bed | Previous 400 ms RMS dBFS | Overlap RMS dBFS | Following 400 ms RMS dBFS |
|---|---:|---:|---:|
| Morning | −47.20 | −46.21 | −46.36 |
| Water | −45.63 | −45.27 | −44.82 |
| Evening | −45.94 | −45.65 | −46.34 |

## Chosen prompts and edits

### Book · book2 · 3.6 s · seed 72532

> Intimate dry studio foley, a clothbound wedding guestbook being gently opened by hand on velvet. From 0.1 to 1 second the linen cover lifts with a soft woven friction, from 1 to 2.1 seconds three thick cotton rag sheets follow in a staggered flutter, from 2.3 to 2.9 seconds paper relaxes against paper and fades to stillness. All feather light, very subdued, warm organic detail. No knocks, thumps, clicks, crackle, wind, hiss, voices or music.

Take 1 had a coarse scrape and hard contacts. Take 2 gave a softer linen grain and several separate paper sounds before the knock at 1.96 s. I omitted the knock, stretched the cover movement and staggered three page strokes. A quiet brush cut from after the knock settles the pages.

### Leaf · leaf2 · 1.8 s · seed 72542

> A single thick cotton rag page slowly turned by hand in a guestbook. One continuous delicate papery bending rustle, a soft long arc from 0.15 to 1.4 seconds with the faint brush of one edge settling on paper. Close, dry studio foley, warm and velvety, almost weightless, isolated on silence. No flap, slap, knock, tearing, clicks, whoosh, hiss, speech or music.

Take 1 was dominated by a single slap. Take 2 had enough continuous friction before the sharp fold to stretch into one arc. I softened the short peaks and let a quieter section of the same recording settle underneath the end.

### Rings · rings1 and rings2 · 4.3 s each · seeds 72551 and 72552

> An extremely delicate sound of two gold rings meeting. A tiny soft brush of fine silk at the start. Then just two warm rounded sustained glass harmonica notes, like a fingertip gently rubbing a crystal rim through felt. A4 at 440 Hz blooming at 0.55 seconds followed by D5 at 587 Hz at 1.45 seconds. Both notes resonate together with a long smooth fading tail into silence. Pianissimo, pure and intimate. No percussion, mallet attack, bright bells, clicks, whoosh, hiss, accompaniment or voices.

Take 1 gave a clean sustained tone near 878 Hz with a long decay. Take 2 was shorter and had a wiry attack, but its opening had a fine silk brush. I used that brush and retuned two overlapping copies of the first tone. The decoded 10% amplitude crossings were 0.485 and 1.385 s, measured with 50 ms Hann windows at 10 ms hops. The tail from 2.85 to 3.35 s contains both 439.9 and 587.3 Hz.

### Morning · morning1 · 30 s · seed 72561

> Quiet natural field recording in an open meadow at dawn, sheltered listening position. Fine grass moving very gently in the lightest breeze, one or two very soft, very distant songbird phrases far across the field. Wide still space, warm and unobtrusive. Continuous even ambience already present at the start, identical texture at both ends for looping. No nearby birds, gusts, microphone wind, traffic, hiss, clicks, voices or music.

Take 1 had two separated songbird phrases. Take 2 had a more obtrusive low swell. I softened the high band on the first take, reduced bird peaks and patched two tiny ticks with nearby grass texture.

### Water · water3 · 30 s · seed 72573

> A natural shoreline field recording. A small sheltered lake gently washing back and forth over flat smooth pebbles in very slow little wavelets. An audible delicate swash, then a quiet retreat, many overlapping low soft laps. Listener seated on the shore well back from the water, soft warm air. Even continuous sound from start to finish at the same level and texture for looping. Only the little waves. No individual droplets, gurgles, bubbles, splashes, birds, people, speech, music, hiss, rumble or microphone wind.

Take 1 had a low drone and isolated drops. Take 2 had distinct foreground plops and bird calls. Take 3 had a more continuous wash over stone. I softened the brighter ripples separately and blended neighbouring water across the sharpest small contacts.

### Evening · evening2 · 30 s · seed 72582

> Quiet warm garden ambience at dusk, natural distant field recording. A very soft diffuse chorus of faraway crickets murmuring in irregular overlapping pulses, tiny movement in leaves in a light breeze underneath. Serene, even and very distant, the same continuous texture from first instant to last for looping. No foreground insect, piercing tones, birds, gusts, hiss, clicks, people or music.

Take 1 had a single conspicuous insect and a low gust. The second had more diffuse crickets and a steadier background. I rolled away the low wind and reduced the narrow insect band around 3.2 kHz.

## Inspection notes

The nhap folder contains the original takes and working material. The images actions.png, morning.png, water.png, water3.png, evening.png and decoded.png pair each waveform with a logarithmic spectrogram from 50 Hz to 15 kHz using 2,048-sample Hann windows and a 70 dB display range. The per-file display scale is independent. The edit scripts use FFmpeg for trimming, resampling, gain, encoding and decoding, with NumPy for envelopes, filtering and crossfades. The listening copies of the joins are amplified for inspection.
