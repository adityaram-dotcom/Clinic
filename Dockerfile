FROM node:22.23.2-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY public/ ./public/
COPY server/ ./server/
RUN npm run build

ENV NODE_ENV=production \
    PORT=8080
USER node
EXPOSE 8080
CMD ["npm", "start"]
