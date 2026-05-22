#!/bin/bash
cd "$(dirname "$0")"

echo "Setting up Python environment..."
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

echo "Starting Flask Server for YouTube Looper..."
echo "Opening your default browser..."

# Open browser to localhost in the background
(sleep 2 && open "http://localhost:9832") &

# Start Flask app
python3 app.py "$@"
