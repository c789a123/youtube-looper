from flask import Flask, request, jsonify, render_template
import sqlite3
import os

app = Flask(__name__)
DB_PATH = 'looper.db'

def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS videos (
            id TEXT PRIMARY KEY,
            title TEXT,
            last_played TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS loops (
            id TEXT PRIMARY KEY,
            video_id TEXT,
            start_time REAL,
            end_time REAL,
            FOREIGN KEY(video_id) REFERENCES videos(id)
        )
    ''')
    conn.commit()
    conn.close()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/history', methods=['GET', 'POST'])
def history():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    if request.method == 'POST':
        data = request.json
        video_id = data.get('id')
        title = data.get('title')
        if not video_id or not title:
            return jsonify({'error': 'Missing data'}), 400
        
        c.execute('''
            INSERT INTO videos (id, title, last_played)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(id) DO UPDATE SET
            title=excluded.title,
            last_played=CURRENT_TIMESTAMP
        ''', (video_id, title))
        conn.commit()
        conn.close()
        return jsonify({'success': True})
        
    else:
        c.execute('SELECT id, title FROM videos ORDER BY last_played DESC LIMIT 15')
        videos = [{'id': row[0], 'title': row[1]} for row in c.fetchall()]
        conn.close()
        return jsonify(videos)

@app.route('/api/loops/<video_id>', methods=['GET', 'POST'])
def handle_loops(video_id):
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    if request.method == 'POST':
        loops_data = request.json
        c.execute('DELETE FROM loops WHERE video_id = ?', (video_id,))
        for loop in loops_data:
            c.execute('''
                INSERT INTO loops (id, video_id, start_time, end_time)
                VALUES (?, ?, ?, ?)
            ''', (loop['id'], video_id, loop['start'], loop['end']))
        conn.commit()
        conn.close()
        return jsonify({'success': True})
        
    else:
        c.execute('SELECT id, start_time, end_time FROM loops WHERE video_id = ? ORDER BY start_time ASC', (video_id,))
        loops = [{'id': row[0], 'start': row[1], 'end': row[2]} for row in c.fetchall()]
        conn.close()
        return jsonify(loops)

if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description="Start the YouTube Looper backend.")
    parser.add_argument('--host', type=str, default='127.0.0.1', help='The host interface to bind to.')
    parser.add_argument('--port', type=int, default=9832, help='The port to bind to.')
    args = parser.parse_args()

    init_db()
    app.run(host=args.host, port=args.port, debug=True)
