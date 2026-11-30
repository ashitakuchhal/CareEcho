FROM node:24-slim

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci || npm install

COPY tsconfig.server.json ./
COPY shared ./shared
COPY database ./database
COPY server ./server
COPY client ./client

RUN npm run build

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/careecho.db

EXPOSE 3000

CMD ["node", "dist-server/server/index.js"]
