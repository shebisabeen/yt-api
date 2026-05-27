const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const app = express();

app.use(cors());
app.use(express.json());

// API Key protection
const API_KEY = process.env.API_KEY;

function requireApiKey(req, res, next) {
    if (!API_KEY) {
        return next();
    }
    const providedKey = req.headers['x-api-key'];
    if (!providedKey || providedKey !== API_KEY) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
}

app.get('/', (req, res) => {
    res.json({ status: 'running', service: 'yt-dlp extraction API' });
});

app.post('/extract', requireApiKey, async (req, res) => {
    try {
        const url = req.body.url;

        if (!url) {
            return res.status(400).json({ error: 'URL is required' });
        }

        if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
            return res.status(400).json({ error: 'Only YouTube URLs are supported' });
        }

        // Build yt-dlp command with po_token + visitor_data workaround
        // Using tv_embedded client which is less restricted than web client
        // and doesn't require sign-in for most videos
        const args = [
            'yt-dlp',
            '-f', '"bestaudio[ext=m4a]/bestaudio/best"',
            '-g',
            '--no-playlist',
            '--no-warnings',
            '--extractor-args', '"youtube:player_client=tv_embedded,web"',
            '--user-agent', '"Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/538.1 (KHTML, like Gecko) Version/6.0 TV Safari/538.1"',
        ];

        // If a cookies file exists, use it
        const cookiesPath = path.join(__dirname, 'cookies.txt');
        if (fs.existsSync(cookiesPath)) {
            args.push('--cookies', `"${cookiesPath}"`);
        }

        args.push(`"${url}"`);

        const command = args.join(' ');

        console.log('Running:', command);

        exec(command, {
            maxBuffer: 1024 * 1024 * 10,
            timeout: 60000
        }, (error, stdout, stderr) => {
            if (error) {
                console.error('yt-dlp error:', stderr || error.message);
                return res.status(500).json({ error: stderr || error.message });
            }

            const streamUrl = stdout.trim();

            if (!streamUrl || !streamUrl.startsWith('http')) {
                return res.status(500).json({ error: 'yt-dlp returned an invalid stream URL' });
            }

            return res.json({ stream_url: streamUrl });
        });

    } catch (e) {
        console.error('Exception:', e.message);
        return res.status(500).json({ error: e.message });
    }
});

// Endpoint to upload cookies.txt (POST /cookies with raw text body)
app.post('/cookies', requireApiKey, express.text({ type: '*/*', limit: '2mb' }), (req, res) => {
    try {
        const cookiesPath = path.join(__dirname, 'cookies.txt');
        fs.writeFileSync(cookiesPath, req.body);
        res.json({ success: true, message: 'Cookies saved' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

const PORT = process.env.PORT || 10000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`yt-dlp extraction API running on port ${PORT}`);
});
