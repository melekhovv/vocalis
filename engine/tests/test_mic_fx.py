import unittest
from unittest.mock import Mock, patch

import numpy as np
from vcengine import audio
from vcengine.mic_fx import EFFECTS, MicFX

SR = audio.SR


class MicFXTests(unittest.TestCase):
    def setUp(self):
        self.x = (.3 * np.sin(2 * np.pi * 220 * np.arange(SR) / SR)).astype(np.float32)

    def test_stream_matches_whole_clip(self):
        for mode in EFFECTS:
            with self.subTest(mode=mode):
                effect = MicFX(SR, mode)
                chunks = np.concatenate([effect.process(self.x[i:i+631]) for i in range(0, SR, 631)])
                whole = MicFX(SR, mode).process(self.x)
                np.testing.assert_allclose(chunks, whole, atol=2e-6)
                self.assertEqual(chunks.shape, self.x.shape)
                self.assertTrue(np.all(np.isfinite(chunks)))
                self.assertLessEqual(np.max(abs(chunks)), .98)
                if mode != 'off':
                    self.assertGreater(np.std(chunks-self.x), .02)

    def test_pitch_direction(self):
        def peak(x):
            x = x[10000:40000]
            return np.argmax(abs(np.fft.rfft(x * np.hanning(len(x))))) * SR / len(x)
        self.assertLess(peak(MicFX(SR, 'demon').process(self.x)), 180)
        self.assertGreater(peak(MicFX(SR, 'high').process(self.x)), 280)

    def test_demon_echo_survives_block_boundary(self):
        processor = MicFX(SR, 'demon')
        processor.process(self.x[:4800])
        tail = processor.process(np.zeros(18000, np.float32))
        self.assertGreater(np.max(abs(tail[6000:16000])), .01)

    def test_silence_and_bypass(self):
        for mode in EFFECTS:
            self.assertFalse(np.any(MicFX(SR, mode).process(np.zeros(7000, np.float32))))
        np.testing.assert_array_equal(audio.convert_clip(Mock(), None, self.x, {'bypass': True, 'mic_effect': 'demon'}), self.x)

    def test_start_dsp_without_model_assets(self):
        engine = audio.AudioEngine(Mock())
        engine.devices.update(input=0, output=1)
        engine.update_params({'mic_effect': 'demon'})
        with patch.object(audio.threading, 'Thread') as thread:
            engine.start()
        self.assertEqual(thread.call_args.kwargs['args'], (True,))
        engine.models.voice_paths.assert_not_called()
        engine.models.base_assets_status.assert_not_called()
        with self.assertRaises(ValueError):
            engine.update_params({'mic_effect': 'unknown'})
        self.assertEqual(engine.params['mic_effect'], 'demon')
        self.assertEqual(audio.convert_clip(engine.models, None, self.x, {'mic_effect':'high'}).shape, self.x.shape)

    def test_dsp_flows_through_live_worker_and_monitor(self):
        engine = audio.AudioEngine(Mock())
        engine.params.update(mic_effect='radio', monitor=True, noise_filter=False)
        engine.out_fifo = Mock(size=0, underruns=0)
        engine.mon_fifo = Mock()
        x = self.x[:9600]
        engine.in_q.put(x)
        engine.out_fifo.push.side_effect = lambda _: engine.stop_evt.set()
        with patch.object(engine, '_open_streams'), patch.object(engine, '_build_vc') as model:
            engine._process(dsp_only=True)
        model.assert_not_called()
        output = engine.out_fifo.push.call_args.args[0]
        np.testing.assert_array_equal(output, engine.mon_fifo.push.call_args.args[0])
        self.assertGreater(np.std(output-x), .02)
