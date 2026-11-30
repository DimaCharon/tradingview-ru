FROM node:20-slim

# Non-root user UID 1000 (required by Hugging Face Spaces; also best practice for Render / VPS)
RUN useradd -m -u 1000 appuser

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build && chown -R appuser:appuser /app

USER appuser

# Hugging Face Spaces listens on 7860 (auto-detected via SPACE_ID); Render / Railway / VPS inject PORT
ENV NODE_ENV=production
EXPOSE 3000 7860

CMD ["node", "server/index.js"]
