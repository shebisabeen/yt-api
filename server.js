const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');

const app = express();

app.use(cors());
app.use(express.json());

// API Key protection
const API_KEY = process.env.API_KEY;

function requireApiKey(req, res, next) {
    if (!API_KEY) {
        // If no API_KEY is set, skip auth (useful for local dev)
        return next();
    }

    const providedKey = req.headers['x-api-key'];

    if (!providedKey || providedKey !== API_KEY) {
        return res.status(401).json({
            error: 'Unauthorized'
        });
    }

    next();
}

app.get('/', (req, res) => {
    res.json({
        status: 'running',
        service: 'yt-dlp extraction API'
    });
});

app.post('/extract', requireApiKey, async (req, res) => {
    try {
        const url = req.body.url;

        if (!url) {
            return res.status(400).json({
                error: 'URL is required'
            });
        }

        // Validate it's a YouTube URL
        if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
            return res.status(400).json({
                error: 'Only YouTube URLs are supported'
            });
        }

        // Use yt-dlp to get the best audio stream URL.
        // --extractor-args "youtube:player_client=web" bypasses bot detection
        // by using the web player client which doesn't require sign-in.
        // --add-headers sets a realistic browser User-Agent.
        const command = [
            'yt-dlp',
            '-f "bestaudio[ext=m4a]/bestaudio/best"',
            '-g',
            '--no-playlist',
            '--no-warnings',
            '--extractor-args "youtube:player_client=web,default"',
            '--add-header "User-Agent:Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"',
            '--add-header "Accept-Language:en-US,en;q=0.9"',
            `"${url}"`
        ].join(' ');

        exec(command, {
            maxBuffer: 1024 * 1024 * 10,
            timeout: 60000
        }, (error, stdout, stderr) => {

            if (error) {
                console.error('yt-dlp error:', stderr || error.message);
                return res.status(500).json({
                    error: stderr || error.message
                });
            }

            const streamUrl = stdout.trim();

            if (!streamUrl || !streamUrl.startsWith('http')) {
                return res.status(500).json({
                    error: 'yt-dlp returned an invalid stream URL'
                });
            }

            return res.json({
                stream_url: streamUrl
            });
        });

    } catch (e) {
        console.error('Exception:', e.message);
        return res.status(500).json({
            error: e.message
        });
    }
});

const PORT = process.env.PORT || 10000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`yt-dlp extraction API running on port ${PORT}`);
});
