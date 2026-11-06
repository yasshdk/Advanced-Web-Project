FROM node:20-alpine

WORKDIR /app

# Copy package files first so npm install can be cached
COPY package*.json ./

# Install dependencies inside the image
RUN npm install

# Copy the rest of the backend source code
COPY . .

EXPOSE 5000
EXPOSE 9229

CMD ["node", "--inspect=0.0.0.0:9229", "server.js"]