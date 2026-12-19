# Frontend image, in two stages.

# Stage 1: build the React app into plain HTML/CSS/JS files (dist/).
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite puts VITE_* values into the files at build time, so it is a build argument.
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Stage 2: serve those files with nginx. Node is not needed any more,
# so the final image is small.
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
