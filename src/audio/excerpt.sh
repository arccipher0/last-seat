#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p private/audio public/music
if [ ! -f private/audio/source.ogg ]; then
  curl -fsSL https://upload.wikimedia.org/wikipedia/commons/9/95/Francisco_T%C3%A1rrega_-_Gran_Vals.ogg -o private/audio/source.ogg
fi
echo "be15ff0c04fe37220b1a65bfb8c9be0b932f5f45  private/audio/source.ogg" | shasum -c -
ffmpeg -y -hide_banner -loglevel error -i private/audio/source.ogg -ss 14.302 -t 58.86 \
  -af "asetpts=PTS-STARTPTS,atrim=start=0" -ac 1 -ar 44100 \
  -map_metadata -1 -c:a pcm_f32le private/audio/cue.wav
ffmpeg -y -hide_banner -loglevel error -i private/audio/cue.wav \
  -af "volume=-2dB,afade=t=in:d=0.027,afade=t=out:st=58.35:d=0.50" \
  -codec:a libmp3lame -b:a 128k -metadata artist="Joni Ikäläinen" -metadata composer="Francisco Tárrega" \
  -metadata title="Gran Vals (excerpt)" -metadata comment="CC0 1.0 • Wikimedia Commons" public/music/gran-vals.mp3
