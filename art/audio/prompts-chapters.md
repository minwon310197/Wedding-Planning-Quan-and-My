# Three quiet chapter cues

All nine independent takes came from OpenAI Sound, with default sampling and no reference audio. Each row below identifies the source by the local basename in `nhap/`. Each original WAV has a matching private continuation file. `nhap/descriptions.json` contains all nine descriptions. The song is used only for listening checks. There is no song audio in the three MP3s.

## Decoded exports

| MP3 | Seconds | Samples | Bytes | Sample peak dBFS | Integrated LUFS | Attack ms |
|---|---:|---:|---:|---:|---:|---:|
| sfx-veil.mp3 | 0.730 | 32193 | 9448 | −30.98 | −42.6 | 146.7 |
| sfx-gold.mp3 | 0.850 | 37485 | 11015 | −26.72 | −38.8 | 74.8 |
| sfx-petal.mp3 | 0.760 | 33516 | 10075 | −28.82 | −42.4 | 25.9 |

FFprobe confirmed mono, 44,100 Hz, MP3 at 96 kb/s for each. FFmpeg 9.0.2 decoded each file to float PCM, preserving the master sample count. Each first and last 441 samples is zero. Peak is the absolute sample maximum in dBFS. Loudness is FFmpeg ebur128 integrated on the decoded mono signal with the default gate and no dual-mono compensation. Attack measures the first 10% to 90% crossing of a 10 ms RMS window at 44-sample hops, using the first touch for petal. The veil is 7.1 LU quieter and 0.77 s shorter than the supplied reference.

| Decoded energy | Below 900 Hz | 500–1500 Hz | 1.5–4 kHz | 4–8 kHz | Above 8 kHz |
|---|---:|---:|---:|---:|---:|
| Veil | 0.0043% | 0.101% | 45.86% | 53.79% | 0.244% |
| Gold | 95.86% | 99.93% | 0.024% | <0.001% | <0.001% |
| Petal | 0.0235% | 2.592% | 82.01% | 14.86% | 0.532% |

These are sums of squared real FFT magnitudes over the full decoded clip. The first two columns overlap. Gold carries the fundamentals of A5 and D5. For petal, the midrange is concentrated in three brief strokes separated by silent gaps.

## Sources and listening decisions

### Veil · veil2 · 1.4 s

> A few filaments of weightless silk gauze release slowly from one another. Very soft dry diffuse textile sound, a delicate uneven whisper of fibers, heard at a slight distance. One gentle slow gesture between 0.2 and 1.1 seconds, trailing to silence. No thump, sweeping movement, wind, hiss, breath, speech or music.

Take 1 began with a tick and had a low, steady bed. Take 3 had one conspicuous puff at 0.68 s. Take 2 had fine threads of friction after the spike at 0.523 s. I kept that trailing movement, softened the crest and left two uneven dips in it.

### Gold · gold3 · 1.6 s

> Two faraway soft celesta grains through velvet, like flecks of gold on glass. Pianissimo. A faint A5 drifting into a quieter D5 after a small irregular pause, warm pillowy edges, no hammer sound. Dry isolated detail fading to complete silence. No bright bell ping, jingle, alert, accompaniment or voices.

Take 1 only gave a clipped little tone at the very end. Take 2 had one distinct sustained tone over a noisy floor. Take 3 provided two clean soft decays. I brought them within 76 ms of each other to take away the two-step alert rhythm. The strongest decoded spectral lines are at 880 and 587.5 Hz on a 0.5 Hz grid.

### Petal · petal2 · 1.4 s

> Three tiny separated brushes from papery flower petals glancing off soft uncoated paper. At 0.18, 0.43, 0.84 seconds, each softer and shorter. Fleeting dry textures, very quiet and organic, silent gaps. No hard impacts, crumpling, crackles, air noise, music or speech.

Take 1 had a scratch followed by a hard tap. Take 3 sounded like paper being folded with several sharp snaps. Take 2 had small early brushes before a loud click at 0.710 s. All three excerpts end before that click.

I listened to the complete nine raw takes in peak-matched groups of three and checked the spectrograms and RMS traces in `nhap/takes.png`. The final comparison is in `nhap/decoded.png`. The spectrograms use a 1536-sample Hann window, 110-sample hop, 4096-point FFT, logarithmic 130 Hz–14 kHz vertical scale and a relative 64 dB display range. The lower trace is RMS over 864 equal time intervals per file. The displays are normalized separately for inspection.

## Exact edit recipe

The executable recipe is in `nhap/render.py` with `nhap/analysis.py`. Run `python -B nhap/render.py` in this folder to recreate the three exports from the saved WAVs, then `python -B nhap/check.py` for checks. These scripts use Python, NumPy, Pillow, FFmpeg and FFprobe. Rendering overwrites the three exports and derived auditions here.

All times below are seconds. Each row cuts the source after a mono 44.1 kHz decode, using nearest sample boundaries and an exclusive end. Reinterpret the rate as round(44100 × speed) and resample to 44100 with FFmpeg. Pad each end with 4410 zero samples and apply zero-phase magnitude 1 / sqrt((1 + (HP/f)^12) × (1 + (f/LP)^8)) by FFT, with f floored to 1 Hz. Remove padding. For exponent p above zero, divide by (e + 0.12 × max(e))^p where e is the centered RMS with a normalized 18 ms Hann window. Apply squared sine and squared cosine fades. Normalize each piece to unit maximum centered 25 ms rectangular RMS before multiplying by the listed relative amplitude and adding at the offset.

| Source | Cut | Speed | HP / LP Hz | p | In / out | Offset | Amplitude |
|---|---|---:|---|---:|---|---:|---:|
| veil2 | .590–1.010 | .662 | 1770 / 5030 | .65 | .184 / .362 | .044 | 1 |
| gold3 A5 | .081–.649 | 880/883 | 430 / 2330 | 0 | .118 / .314 | .042 | 1 |
| gold3 D5 | .880–1.554 | 587.33/588.25 | 410 / 2040 | 0 | .141 / .379 | .118 | .51 |
| petal2 | .215–.284 | .70 | 1600 / 6280 | .44 | .042 / .048 | .048 | .53 |
| petal2 | .283–.438 | .81 | 1480 / 6300 | .50 | .066 / .090 | .193 | 1 |
| petal2 | .468–.648 | .94 | 1740 / 5410 | .58 | .057 / .100 | .515 | .57 |

Use the output lengths in the first table with zero fill. Multiply veil by `1 − .48 exp(−((t−.325)/.051)²) − .20 exp(−((t−.199)/.025)²)` with t in seconds. For veil and petal apply `2.5 tanh(x/2.5)` to round isolated peaks. Final gains were −37.983502630 dB for veil, −32.711724246 dB for gold and −36.225744695 dB for petal. Write float32 mono WAV masters and encode each using `ffmpeg -i MASTER.wav -map_metadata -1 -c:a libmp3lame -b:a 96k -ar 44100 -ac 1 OUTPUT.mp3`. The script derives the gains by measuring the encoded results against −42.65, −38.85 and −42.35 LUFS respectively.

## Listening with the song

Each test mixed a mono fold-down of the supplied song at linear gain 0.55 and the decoded cues at unity. No ducking, compression or normalization was applied to the mix. The sparse and full runs begin at song positions 3.2 and 26.4 s, with veil, gold and petal added at local offsets 0.57, 2.71 and 4.95 s. I listened through a 380 Hz high-pass and 7.5 kHz low-pass approximation of a small speaker, plus full-band checks at ten placements spaced 1.59 s apart in two five-cue passages starting at 7.4 and 31 s. I also compared the opening with and without gold.

The veil is an airy trace between piano notes. The gold pair merges into the piano and can disappear under singing. Petal is the easiest to recognize because of the spaces between touches. In the ten-placement check I heard no repeated heavy rush or abrupt edges. This was a software listening check. Physical phone playback at a calibrated normal volume remains unverified.

## Balance with the other chapter chimes

`sfx-lights.mp3` and `sfx-shimmer.mp3` keep their takes from `prompts.md`. Both were encoded again from their WAV masters, 5.5 dB and 5 dB lower, so they no longer stand out next to these three cues.
