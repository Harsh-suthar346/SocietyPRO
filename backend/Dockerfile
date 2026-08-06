FROM public.ecr.aws/docker/library/node:20-alpine AS base
WORKDIR /app

# Install dependencies
COPY package.json ./
RUN npm install --omit=dev

# Copy source
COPY src ./src
COPY config ./config

# Create upload and log dirs
RUN mkdir -p uploads/receipts uploads/documents logs

EXPOSE 5000
CMD ["node", "src/server.js"]
