const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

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

/**
 * Write cookies from YOUTUBE_COOKIES env var to a temp file.
 * The env var should contain the full Netscape-format cookies.txt content.
 * Returns the temp file path, or null if no cookies are configured.
 */
function writeCookiesToTempFile() {
    const cookiesContent = process.env.YOUTUBE_COOKIES;
    if (!cookiesContent) {
        return null;
    }
    try {
        const tmpPath = path.join(os.tmpdir(), 'yt_cookies.txt');
        fs.writeFileSync(tmpPath, cookiesContent, 'utf8');
        return tmpPath;
    } catch (e) {
        console.error('Failed to write cookies temp file:', e.message);
        return null;
    }
}

app.get('/', (req, res) => {
    const hasCookies = !!process.env.YOUTUBE_COOKIES;
    res.json({
        status: 'running',
        service: 'yt-dlp extraction API',
        cookies_configured: hasCookies
    });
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

        // Write cookies from env var to a temp file for this request
        const cookiesPath = writeCookiesToTempFile();

        const args = [
            'yt-dlp',
            '-f', '"bestaudio[ext=m4a]/bestaudio/best"',
            '-g',
            '--no-playlist',
            '--no-warnings',
            '--extractor-args', '"youtube:player_client=tv_embedded,web"',
        ];

        if (cookiesPath) {
            args.push('--cookies', `"${cookiesPath}"`);
            console.log('Using cookies from YOUTUBE_COOKIES env var');
        } else {
            console.log('No cookies configured, proceeding without authentication');
        }

        args.push(`"${url}"`);

        const command = args.join(' ');
        console.log('Running yt-dlp for:', url);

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

const PORT = process.env.PORT || 10000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`yt-dlp extraction API running on port ${PORT}`);
    console.log(`Cookies configured: ${!!process.env.YOUTUBE_COOKIES}`);
});
