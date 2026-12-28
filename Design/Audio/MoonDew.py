"""花笺 6.0 · 月露。离线生成 12 个立体声水晶音效，不访问音频设备。"""

import argparse
import wave
from pathlib import Path

import numpy as np

RATE = 44100

# 每段按时长（毫秒）、K 加权目标、音符排列。短于 400 毫秒的片段补零再测。
# 每个音符按起点（毫秒）、相对 A4 的半音数、力度、衰减常数（毫秒）、声像排列。
SCORE = {
    "bloom": (1020, -23.5, [(0, -7, .78, 201, -.13), (69, 0, .66, 160, -.08), (140, 7, .44, 158, .03),
                            (236, 9, .78, 135, .13), (323, 5, .62, 168, .07), (338, 0, .48, 163, -.11),
                            (407, 12, .48, 148, -.12), (490, 17, .28, 115, .19)]),
    "paper": (206, -30.7, [(0, -3, .84, 42, -.25), (29, 0, .58, 55, -.02), (57, 5, .37, 46, .20)]),
    "wax": (142, -31.2, [(0, -14, .62, 27, -.05), (9, -7, .84, 33, .02), (12, 5, .25, 34, .09)]),
    "star": (460, -27.7, [(0, 5, .81, 92, -.20), (45, 12, .67, 83, .05), (124, 17, .43, 94, .23),
                          (159, 9, .41, 80, -.10)]),
    "close": (277, -29.2, [(0, 5, .48, 55, .13), (35, 0, .52, 54, -.05), (67, -7, .88, 63, -.12)]),
    "mark": (325, -28.0, [(0, -7, .84, 71, .03), (20, 5, .55, 72, -.14), (101, 9, .58, 59, .15)]),
    "pageLive": (164, -31.3, [(0, 0, .80, 39, -.17), (28, 7, .71, 38, .17), (45, 12, .21, 24, .10)]),
    "page": (154, -32.1, [(0, -2, .91, 43, -.11), (16, 5, .52, 38, .14), (40, 10, .12, 29, .06)]),
    "pageSoft": (177, -33.5, [(0, -7, .86, 53, .05), (12, 0, .39, 46, -.11), (30, 5, .15, 39, .09)]),
    "hello": (296, -26.7, [(0, -7, .79, 66, -.17), (36, 0, .61, 79, -.07), (82, 9, .76, 75, .15), (95, 5, .28, 97, .07)]),
    "done": (680, -22.7, [(0, 9, .76, 94, -.16), (83, 5, .66, 125, .14), (182, 0, .60, 165, .03),
                        (186, -7, .71, 148, -.12), (196, 5, .43, 147, .16), (225, 12, .17, 113, .22)]),
    "attention": (1600, -16.0, [(0, 5, .80, 145, -.08), (134, 9, .86, 174, -.01), (282, 12, .92, 164, .10),
                                (744, 5, .84, 155, -.09), (879, 12, .89, 177, .02), (1032, 14, .95, 180, .14)]),
}

# 每一层给出频率比、相对力度、相对衰减时间、延迟与起音时间（毫秒）。
MODES = [
    (1, 1, 1, 0, 6.5), (2.002, .46, .76, .7, 5.3),
    (3.012, .22, .38, .1, 3.9), (5.13, .104, .23, 0, 2.8),
    (4.003, .10, .30, 1, 3.5), (1.003, .28, 1.15, 4, 12),
    (1.50, .25, .88, 9, 11), (2.98, .084, .80, 17, 10),
]


def frames(ms):
    return round(ms * RATE / 1000)


def ease(x):
    return np.sin(.5 * np.pi * np.clip(x, 0., 1.)) ** 2


def crystal(samples, sustain, rise, pitch, strength, decay, pan):
    frequency = 440 * 2 ** (pitch / 12)
    for i, (ratio, weight, tail, onset, attack) in enumerate(MODES):
        start = frames(rise + onset)
        idx = np.arange(len(samples) - start)
        t = idx / (RATE * .001)
        # 压低高次泛音。不同分音的声像稍有错开，主音留在中央附近。
        hz = frequency * ratio
        weight *= (1 + (hz / 2290) ** 4) ** (-.8)
        spread = np.sin(i * 2.11) * (.19 + i * .032)
        left, right = np.sqrt([1 - pan - spread, 1 + pan + spread])
        envelope = ease(t / (attack + .09 * sustain)) * np.exp(-np.maximum(0., t - sustain) / (decay * tail))
        phase = t * (.002 * np.pi * hz) + i * 1.12 + .08 * pitch
        s = strength * weight * envelope * np.sin(phase)
        samples[start:, 0] += left * s
        samples[start:, 1] += right * s


def render(key):
    duration, target, notes = SCORE[key]
    samples = np.zeros((frames(duration), 2))
    for note in notes:
        crystal(samples, 72 if key == "attention" else 0, *note)
    # 左右声道独立模拟七次早期反射。
    direct = samples.copy()
    for i, delay in enumerate((12.1, 18.4, 24.5, 33.7, 46.9, 58.2, 72.4)):
        k = frames(delay)
        wet = direct[:-k, ::-1] * .092 * .77 ** i
        samples[k:] += wet * ([1, -.45] if i % 2 else [-.55, 1])
    samples *= ease(np.arange(len(samples))[::-1] / frames(min(duration * .28, 160)))[:, None]
    samples *= 10 ** ((target - loudness(samples)) / 20)
    return samples


def loudness(samples):
    """与 VoicePack 相同的 44.1 kHz 双二阶滤波器，补零后在频域计算。"""
    window, hop = frames(400), frames(100)
    n = 1 << (max(len(samples), window) + RATE // 2).bit_length()
    z = np.exp(-2j * np.pi * np.arange(n // 2 + 1) / n)
    shelf = (1.5308412300503478 - 2.6509799951547297 * z + 1.169079079921587 * z**2) / (
        1 - 1.6636551132560204 * z + 0.7125954280732254 * z**2)
    hp = (1 - z)**2 / (1 - 1.989169673629796 * z + 0.9891990357870393 * z**2)
    spectrum = np.fft.rfft(samples, n=n, axis=0) * (hp * shelf)[:, None]
    energy = np.square(np.fft.irfft(spectrum, axis=0)).sum(axis=1)
    blocks = np.array([energy[i:i+window].mean() for i in range(0, max(1, len(samples) - window + 1), hop)])
    blocks = blocks[blocks > 10 ** ((-70 + .691) / 10)]
    return -.691 + 10 * np.log10(blocks[blocks > .1 * blocks.mean()].mean())


def write(path, signal):
    if not np.max(np.abs(signal)) < .8:
        raise ValueError(f"峰值超出范围 {path.name}")
    with wave.open(str(path), "wb") as f:
        f.setparams((2, 2, RATE, 0, "NONE", ""))
        f.writeframes(np.rint(signal * 32768).astype("<i2").tobytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="输出目录，将覆盖其中的同名 WAV")
    out = parser.parse_args().output
    out.mkdir(parents=True, exist_ok=True)
    for name in SCORE:
        write(out / f"{name}.wav", render(name))


if __name__ == "__main__":
    main()
