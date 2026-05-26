FROM node:20-slim

# Install Python, pip, ffmpeg, curl
RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    ffmpeg \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install latest yt-dlp (always pull latest to stay ahead of YouTube bot patches)
RUN pip3 install --break-system-packages -U yt-dlp

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

EXPOSE 10000

# Update yt-dlp to latest before starting the server (catches patches since image build)
CMD pip3 install --break-system-packages -U yt-dlp --quiet && npm start
