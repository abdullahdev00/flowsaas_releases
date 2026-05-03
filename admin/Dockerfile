# Stage 1: Build the Vite App using pnpm
FROM node:20-alpine AS builder

# Set working directory
WORKDIR /app

# Install pnpm (following the global rule to strictly use pnpm)
RUN npm install -g pnpm

# Copy package management files first for caching
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml* ./

# Install dependencies (ignoring native build scripts for Electron/USB)
RUN pnpm install --frozen-lockfile --ignore-scripts

# Copy the rest of the application
COPY . .

# Build the project for production
RUN pnpm run build

# Stage 2: Serve the app with Nginx
FROM nginx:alpine

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy the built assets from Stage 1 to Nginx's serving directory
COPY --from=builder /app/dist /usr/share/nginx/html

# Cloud Run defaults to exposing port 8080
EXPOSE 8080

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]
