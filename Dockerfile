# Stage 1: Build React Frontend
FROM node:18-alpine AS frontend-builder
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# Stage 2: Serve via FastAPI Python app
FROM python:3.11-slim
WORKDIR /workspace

# Install requirements
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy python app
COPY app/ ./app

# Copy built frontend assets to app/frontend/dist
COPY --from=frontend-builder /frontend/dist ./app/frontend/dist

# Set working directory to app
WORKDIR /workspace/app

# Hugging Face Spaces port is 7860 by default
EXPOSE 7860

# Run FastAPI app via uvicorn (supports Render's dynamic PORT variable)
CMD ["sh", "-c", "python -m uvicorn api:app --host 0.0.0.0 --port ${PORT:-7860}"]