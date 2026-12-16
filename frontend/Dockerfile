# Stage 1: Build Vue 3 App & OTA Patch Bundle
FROM node:20-alpine AS build

WORKDIR /app

ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build && node scripts/make-ota-zip.mjs

# Stage 2: Serve with Nginx Alpine
FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/dist-ota /usr/share/nginx/html/updates
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
