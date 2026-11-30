FROM node:20-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Hugging Face Spaces uses 7860, Render/Railway/VPS inject PORT automatically
ENV NODE_ENV=production
EXPOSE 3000 7860

CMD ["node", "server/index.js"]
