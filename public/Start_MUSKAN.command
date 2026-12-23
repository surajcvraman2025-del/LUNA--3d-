#!/bin/bash
cd "$(dirname "$0")"
PORT=4173
echo "Starting MUSKAN — Music & Starlight at http://127.0.0.1:$PORT/"
echo "Keep this window open while listening. Press Ctrl+C to stop."
(sleep 1 && open "http://127.0.0.1:$PORT/") &
python3 -m http.server "$PORT" --bind 127.0.0.1
