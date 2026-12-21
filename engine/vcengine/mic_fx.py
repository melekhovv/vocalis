"""Stateful local microphone effects, independent of the model pipeline."""
import numpy as np
from scipy.signal import butter, sosfilt

EFFECTS = ("off", "demon", "gramophone", "high", "robot", "radio")


class MicFX:
    def __init__(self, sr, mode):
        if mode not in EFFECTS:
            raise ValueError("Неизвестный эффект микрофона")
        self.sr, self.mode = sr, mode
        self.pos = 0
        self.rng = np.random.default_rng(42)
        self.width = round(.048 * sr)
        self.lead = round(.003 * sr)
        self.history = np.zeros(self.width + self.lead + 2, np.float32)
        self.echo = np.zeros(round(.37 * sr), np.float32)
        lo, hi = {"demon": (65, 4900), "gramophone": (380, 2350), "high": (100, 6700),
                  "robot": (160, 5100), "radio": (380, 3050)}.get(mode, (65, 6000))
        self.sos = butter(2, (lo, hi), btype="bandpass", fs=sr, output="sos")
        self.zi = np.zeros((len(self.sos), 2))

    def _shift(self, x, semitones):
        # Two moving read heads; one fades out as the other resets. The
        # delay line carries state across blocks, preserving stream length.
        n = len(self.history)
        source = np.concatenate((self.history, x))
        dst = np.arange(len(x), dtype=np.float64)
        drift = 1 - 2 ** (semitones / 12)
        phase = np.remainder((self.pos + dst) * drift / self.width, 1)
        other = np.remainder(phase + .5, 1)
        weight = np.sin(np.pi * phase) ** 2

        def read(p):
            coordinate = n + dst - self.lead - p * self.width
            i = coordinate.astype(np.intp)
            f = coordinate - i
            return source[i] * (1 - f) + source[i + 1] * f

        self.history = source[-n:].copy()
        return weight * read(phase) + (1 - weight) * read(other)

    def process(self, x):
        x = np.asarray(x, dtype=np.float32)
        if self.mode == "off" or not len(x):
            return x
        z = self._shift(x, -8 if self.mode == "demon" else 7) if self.mode in ("demon", "high") else x
        y, self.zi = sosfilt(self.sos, z, zi=self.zi)
        if self.mode == "demon":
            y = .68 * np.tanh(2.4 * y) + .13 * x
            n = len(self.echo)
            z = np.concatenate((self.echo, y))
            y = y + .44 * z[n-round(.144*self.sr):n-round(.144*self.sr)+len(y)] + .22 * z[:len(y)]
            self.echo = z[-n:].copy()
        elif self.mode == "gramophone":
            noise = self.rng.uniform(-1, 1, len(x))
            # Only add needle noise while there is speech.
            y = .72 * np.tanh(2.1*y) + np.clip(np.abs(y)*12, 0, 1) * np.where(abs(noise)>.985, .038*noise, .003*noise)
        elif self.mode == "robot":
            phase = (np.arange(len(x)) + self.pos) * (2*np.pi*71/self.sr)
            y = .83 * np.tanh(y * (1.3 + 2.6*np.sin(phase)))
        elif self.mode == "radio":
            y = .65 * np.tanh(3.4*y)
        self.pos += len(x)
        return np.clip(y, -.97, .97).astype(np.float32)
