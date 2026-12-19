import "server-only";

import { access, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SAMPLE_RATE = 22050;
const DURATION_SECONDS = 18;
const CACHE_FILENAME = "brandforge-hyperframes-bgm-v1.wav";

/**
 * Synthesizes a clean, warm, royalty-free ambient major-7th chord progression
 * WAV buffer (16-bit mono PCM) so Hyperframes branded reels always include
 * pleasant background music without external URL dependencies.
 */
function buildWarmAmbientBgmWav(): Buffer {
  const numSamples = SAMPLE_RATE * DURATION_SECONDS;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF / WAVE header
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // AudioFormat = PCM
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // ByteRate
  buffer.writeUInt16LE(2, 32); // BlockAlign
  buffer.writeUInt16LE(16, 34); // BitsPerSample
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  // 4-chord warm progression (Cadd9 -> Gmaj7 -> Am7 -> Fmaj7), 4.5s each
  const chords = [
    [261.63, 329.63, 392.0, 587.33],
    [196.0, 246.94, 293.66, 369.99],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
  ];
  const chordDuration = DURATION_SECONDS / chords.length;

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const chordIdx = Math.min(
      chords.length - 1,
      Math.floor(t / chordDuration),
    );
    const localT = t - chordIdx * chordDuration;
    const freqs = chords[chordIdx]!;

    // Smooth chord envelope + gentle rhythmic pulse (100 BPM = 0.6s/beat)
    const chordEnv =
      Math.min(1, localT / 0.35) *
      Math.min(1, (chordDuration - localT) / 0.35);
    const pulse = 0.78 + 0.22 * Math.sin(2 * Math.PI * (t / 0.6));
    const globalEnv =
      Math.min(1, t / 0.4) * Math.min(1, (DURATION_SECONDS - t) / 0.8);

    let sample = 0;
    for (let f = 0; f < freqs.length; f++) {
      const freq = freqs[f]!;
      const weight = f === 0 ? 0.32 : 0.22;
      sample +=
        weight *
        (Math.sin(2 * Math.PI * freq * t) +
          0.18 * Math.sin(2 * Math.PI * freq * 2 * t));
    }

    const scaled = Math.max(
      -1,
      Math.min(1, sample * chordEnv * pulse * globalEnv * 0.42),
    );
    buffer.writeInt16LE(Math.round(scaled * 32767), 44 + i * 2);
  }

  return buffer;
}

/**
 * Returns a usable URL (`https://` from HYPERFRAMES_DEFAULT_AUDIO_URL if set,
 * otherwise a cached `file://` WAV track in the OS temp directory) for
 * Hyperframes background music.
 */
export async function ensureDefaultReelAudioUrl(): Promise<string> {
  const configured = process.env.HYPERFRAMES_DEFAULT_AUDIO_URL?.trim();
  if (configured) return configured;

  const filePath = path.join(os.tmpdir(), CACHE_FILENAME);
  try {
    await access(filePath);
  } catch {
    await writeFile(filePath, buildWarmAmbientBgmWav());
  }
  return pathToFileURL(filePath).toString();
}
