FROM node:alpine
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npm run build
CMD ["npm", "run", "start:prod"]
