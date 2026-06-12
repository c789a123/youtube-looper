# YouTube Looper

This app is developped with antigravity. I use it to help me learn French.

YouTube Looper is a locally hosted web application designed to help you study foreign languages (or anything else) by isolating and endlessly looping specific sections of YouTube videos.

## Features
- **Precise Looping**: Mark start and end points of a video and watch it repeat seamlessly.
- **Fine-Tuning**: Built-in edit mode allows you to nudge your loop points by exactly 0.1 seconds for perfect cuts.
- **Video History**: Automatically remembers the videos you watch and stores their official YouTube titles.
- **Persistent Storage**: All your loops and video histories are saved instantly to a local SQLite database.
- **Keyboard Shortcuts**: Control everything without touching your mouse (`Space` to Play/Pause, `M` to mark, `Esc` to stop).

## Installation & Running

1. Clone this repository.
2. Ensure you have Python 3 installed.
3. Run the startup script:

   ```bash
   ./run.sh
   ```

This script will automatically set up a Python virtual environment, install the required dependencies (Flask), launch the backend server, and open the app in your default browser.

### Remote Access
By default, the server only listens on `localhost`. To access the app from another device on your local network (e.g., your phone), run:
```bash
./run.sh --host 0.0.0.0
```
Then navigate to `http://<your-computer-ip>:9832` on your remote device.

## Architecture
- **Frontend**: Vanilla HTML, CSS, and Javascript leveraging the YouTube IFrame Player API.
- **Backend**: Python Flask server.
- **Database**: SQLite.
